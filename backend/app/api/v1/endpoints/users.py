from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser
from app.core.database import get_db
from app.core.permissions import require_roles
from app.services.accounts import add_user as service_add_user
from app.services.accounts import list_users as service_list_users
from app.services.accounts import update_user as service_update_user

router = APIRouter(prefix="/users", tags=["users"])


class UserCreate(BaseModel):
    email: EmailStr = Field(max_length=254)
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=12, max_length=128)
    role: str = Field(pattern="^(manager|cashier)$")


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    role: str | None = Field(default=None, pattern="^(admin|manager|cashier)$")
    is_active: bool | None = None


@router.get("")
def list_users(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return service_list_users(db, user.organization_id, offset, limit)


@router.post("", status_code=201)
def add_user(
    payload: UserCreate,
    user: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return service_add_user(
        db,
        user.organization_id,
        user.id,
        str(payload.email),
        payload.full_name,
        payload.password,
        payload.role,
    )


@router.patch("/{member_id}")
def update_user(
    member_id: UUID,
    payload: UserUpdate,
    user: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return service_update_user(
        db, user.organization_id, user.id, member_id, payload.model_dump(exclude_unset=True)
    )
