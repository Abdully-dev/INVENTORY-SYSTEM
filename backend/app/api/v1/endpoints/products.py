from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import ProductCreate, ProductOut, ProductUpdate
from app.services.catalog import archive_product as service_archive_product
from app.services.catalog import create_product as service_create_product
from app.services.catalog import get_product as service_get_product
from app.services.catalog import list_products as service_list_products
from app.services.catalog import update_product as service_update_product

router = APIRouter(prefix="/products", tags=["products"])


@router.get("")
def list_products(
    q: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        {
            "items": service_list_products(db, user.organization_id, q, offset, limit),
            "offset": offset,
            "limit": limit,
        }
    )


@router.post("", response_model=ProductOut, status_code=201)
def create_product(
    payload: ProductCreate,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return service_create_product(db, user.organization_id, user.id, payload.model_dump())


@router.get("/{product_id}", response_model=ProductOut)
def get_product(
    product_id: UUID, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
):
    return service_get_product(db, user.organization_id, product_id)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: UUID,
    payload: ProductUpdate,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return service_update_product(
        db, user.organization_id, user.id, product_id, payload.model_dump(exclude_unset=True)
    )


@router.delete("/{product_id}", status_code=204)
def archive_product(
    product_id: UUID,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    service_archive_product(db, user.organization_id, user.id, product_id)
