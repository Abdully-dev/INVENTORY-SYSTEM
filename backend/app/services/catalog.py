from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.core.validation import reject_null_patch
from app.models.entities import Category, Customer, Product, Supplier
from app.services.audit import record_audit


def list_categories(db: Session, org_id: UUID):
    return db.scalars(
        select(Category).where(Category.organization_id == org_id).order_by(Category.name)
    ).all()


def create_category(db: Session, org_id: UUID, values: dict):
    row = Category(organization_id=org_id, **values)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def list_customers(db: Session, org_id: UUID, q: str | None, offset: int, limit: int):
    stmt = (
        select(Customer)
        .where(Customer.organization_id == org_id, Customer.is_active == true())
        .order_by(Customer.name)
        .offset(offset)
        .limit(limit)
    )
    if q:
        stmt = stmt.where(Customer.name.ilike(f"%{q}%") | Customer.email.ilike(f"%{q}%"))
    return {"items": db.scalars(stmt).all(), "offset": offset, "limit": limit}


def create_customer(db: Session, org_id: UUID, values: dict):
    if values.get("email"):
        values["email"] = str(values["email"]).lower()
    row = Customer(organization_id=org_id, **values)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_customer(db: Session, org_id: UUID, customer_id: UUID):
    row = db.scalar(
        select(Customer).where(
            Customer.id == customer_id,
            Customer.organization_id == org_id,
            Customer.is_active == true(),
        )
    )
    if not row:
        raise HTTPException(404, "Customer not found")
    return row


def list_products(db: Session, org_id: UUID, q: str | None, offset: int, limit: int):
    stmt = (
        select(Product)
        .where(Product.organization_id == org_id, Product.is_active == true())
        .order_by(Product.name)
        .offset(offset)
        .limit(limit)
    )
    if q:
        stmt = stmt.where(Product.name.ilike(f"%{q}%") | Product.sku.ilike(f"%{q}%"))
    return db.scalars(stmt).all()


def create_product(db: Session, org_id: UUID, user_id: UUID, values: dict):
    if values.get("category_id") and not db.scalar(
        select(Category).where(
            Category.id == values["category_id"], Category.organization_id == org_id
        )
    ):
        raise HTTPException(404, "Category not found")
    if values.get("image_url"):
        values["image_url"] = str(values["image_url"])
    row = Product(organization_id=org_id, **values)
    db.add(row)
    db.flush()
    record_audit(db, org_id, user_id, "product.created", "product", row.id)
    db.commit()
    db.refresh(row)
    return row


def get_product(db: Session, org_id: UUID, product_id: UUID):
    row = db.scalar(
        select(Product).where(
            Product.id == product_id, Product.organization_id == org_id, Product.is_active == true()
        )
    )
    if not row:
        raise HTTPException(404, "Product not found")
    return row


def update_product(db: Session, org_id: UUID, user_id: UUID, product_id: UUID, changes: dict):
    row = db.scalar(
        select(Product).where(Product.id == product_id, Product.organization_id == org_id)
    )
    if not row:
        raise HTTPException(404, "Product not found")
    reject_null_patch(changes, nullable=("description", "category_id", "barcode", "image_url"))
    if changes.get("category_id") and not db.scalar(
        select(Category).where(
            Category.id == changes["category_id"], Category.organization_id == org_id
        )
    ):
        raise HTTPException(404, "Category not found")
    if changes.get("image_url"):
        changes["image_url"] = str(changes["image_url"])
    for key, value in changes.items():
        setattr(row, key, value)
    record_audit(db, org_id, user_id, "product.updated", "product", row.id)
    db.commit()
    db.refresh(row)
    return row


def archive_product(db: Session, org_id: UUID, user_id: UUID, product_id: UUID):
    row = db.scalar(
        select(Product).where(Product.id == product_id, Product.organization_id == org_id)
    )
    if not row:
        raise HTTPException(404, "Product not found")
    row.is_active = False
    record_audit(db, org_id, user_id, "product.archived", "product", row.id)
    db.commit()


def list_suppliers(db: Session, org_id: UUID, offset: int, limit: int):
    return db.scalars(
        select(Supplier)
        .where(Supplier.organization_id == org_id, Supplier.is_active == true())
        .order_by(Supplier.name)
        .offset(offset)
        .limit(limit)
    ).all()


def create_supplier(db: Session, org_id: UUID, values: dict):
    row = Supplier(organization_id=org_id, **values)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row
