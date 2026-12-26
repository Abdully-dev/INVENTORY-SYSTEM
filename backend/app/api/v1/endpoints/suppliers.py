from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.models.entities import Supplier
from pydantic import BaseModel, Field, EmailStr

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


class SupplierIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    contact_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)


@router.get("")
def list_suppliers(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Supplier).where(Supplier.organization_id == user.organization_id, Supplier.is_active == true()).order_by(Supplier.name).offset(offset).limit(limit)
    return {"items": db.scalars(stmt).all(), "offset": offset, "limit": limit}


@router.post("", status_code=201)
def create_supplier(payload: SupplierIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    supplier = Supplier(organization_id=user.organization_id, **payload.model_dump())
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    return supplier
