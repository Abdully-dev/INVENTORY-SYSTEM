from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.core.validation import reject_null_patch
from app.models.entities import Category, Product
from app.schemas.api import ProductCreate, ProductOut, ProductUpdate
from app.services.audit import record_audit

router = APIRouter(prefix="/products", tags=["products"])


@router.get("")
def list_products(q: str | None = None, offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Product).where(Product.organization_id == user.organization_id, Product.is_active == true()).order_by(Product.name).offset(offset).limit(limit)
    if q:
        stmt = stmt.where(Product.name.ilike(f"%{q}%") | Product.sku.ilike(f"%{q}%"))
    return serialize({"items": db.scalars(stmt).all(), "offset": offset, "limit": limit})


@router.post("", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    if payload.category_id and not db.scalar(select(Category).where(Category.id == payload.category_id, Category.organization_id == user.organization_id)):
        raise HTTPException(404, "Category not found")
    values = payload.model_dump()
    if values["image_url"]:
        values["image_url"] = str(values["image_url"])
    product = Product(organization_id=user.organization_id, **values)
    db.add(product)
    db.flush()
    record_audit(db, user.organization_id, user.id, "product.created", "product", product.id)
    db.commit()
    db.refresh(product)
    return product


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: UUID, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.organization_id == user.organization_id, Product.is_active == true()))
    if not product:
        raise HTTPException(404, "Product not found")
    return product


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(product_id: UUID, payload: ProductUpdate, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.organization_id == user.organization_id))
    if not product:
        raise HTTPException(404, "Product not found")
    changes = payload.model_dump(exclude_unset=True)
    reject_null_patch(changes, nullable=("description", "category_id", "barcode", "image_url"))
    if changes.get("category_id") and not db.scalar(select(Category).where(Category.id == changes["category_id"], Category.organization_id == user.organization_id)):
        raise HTTPException(404, "Category not found")
    if changes.get("image_url"):
        changes["image_url"] = str(changes["image_url"])
    for key, value in changes.items():
        setattr(product, key, value)
    record_audit(db, user.organization_id, user.id, "product.updated", "product", product.id)
    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}", status_code=204)
def archive_product(product_id: UUID, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.organization_id == user.organization_id))
    if not product:
        raise HTTPException(404, "Product not found")
    product.is_active = False
    record_audit(db, user.organization_id, user.id, "product.archived", "product", product.id)
    db.commit()
