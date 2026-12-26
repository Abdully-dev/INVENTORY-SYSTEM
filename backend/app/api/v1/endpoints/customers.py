from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.models.entities import Customer

router = APIRouter(prefix="/customers", tags=["customers"])


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=300)


@router.get("")
def list_customers(q: str | None = None, offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Customer).where(Customer.organization_id == user.organization_id, Customer.is_active == true()).order_by(Customer.name).offset(offset).limit(limit)
    if q:
        stmt = stmt.where(Customer.name.ilike(f"%{q}%") | Customer.email.ilike(f"%{q}%"))
    return {"items": db.scalars(stmt).all(), "offset": offset, "limit": limit}


@router.post("", status_code=201)
def create_customer(payload: CustomerIn, user: CurrentUser = Depends(require_roles("admin", "manager", "cashier")), db: Session = Depends(get_db)):
    values = payload.model_dump()
    if values["email"]:
        values["email"] = str(values["email"]).lower()
    customer = Customer(organization_id=user.organization_id, **values)
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


@router.get("/{customer_id}")
def get_customer(customer_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        cid = UUID(customer_id)
    except ValueError:
        raise HTTPException(404, "Customer not found") from None
    customer = db.scalar(select(Customer).where(Customer.id == cid, Customer.organization_id == user.organization_id, Customer.is_active == true()))
    if not customer:
        raise HTTPException(404, "Customer not found")
    return customer
