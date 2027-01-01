from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.services.catalog import create_customer as service_create_customer
from app.services.catalog import get_customer as service_get_customer
from app.services.catalog import list_customers as service_list_customers

router = APIRouter(prefix="/customers", tags=["customers"])


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=300)


@router.get("")
def list_customers(
    q: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service_list_customers(db, user.organization_id, q, offset, limit)


@router.post("", status_code=201)
def create_customer(
    payload: CustomerIn,
    user: CurrentUser = Depends(require_roles("admin", "manager", "cashier")),
    db: Session = Depends(get_db),
):
    return service_create_customer(db, user.organization_id, payload.model_dump())


@router.get("/{customer_id}")
def get_customer(
    customer_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
):
    try:
        cid = UUID(customer_id)
    except ValueError:
        raise HTTPException(404, "Customer not found") from None
    return service_get_customer(db, user.organization_id, cid)
