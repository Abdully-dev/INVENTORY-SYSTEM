from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.security import hash_password
from app.core.validation import reject_null_patch
from app.models.entities import User
from app.services.audit import record_audit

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
def list_users(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    stmt = select(User).where(User.organization_id == user.organization_id).order_by(User.created_at).offset(offset).limit(limit)
    members = db.scalars(stmt).all()
    return {"items": [{"id": m.id, "email": m.email, "full_name": m.full_name, "role": m.role, "is_active": m.is_active} for m in members], "offset": offset, "limit": limit}


@router.post("", status_code=201)
def add_user(payload: UserCreate, user: CurrentUser = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.scalar(select(User.id).where(User.organization_id == user.organization_id, User.email == email)):
        raise HTTPException(409, "A user with this email already belongs to the organization")
    member = User(organization_id=user.organization_id, email=email, full_name=payload.full_name, password_hash=hash_password(payload.password), role=payload.role)
    db.add(member)
    db.flush()
    record_audit(db, user.organization_id, user.id, "user.created", "user", member.id)
    db.commit()
    return {"id": member.id, "email": member.email, "full_name": member.full_name, "role": member.role, "is_active": member.is_active}


@router.patch("/{member_id}")
def update_user(member_id: UUID, payload: UserUpdate, user: CurrentUser = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    member = db.scalar(select(User).where(User.id == member_id, User.organization_id == user.organization_id).with_hint(User, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not member:
        raise HTTPException(404, "User not found")
    changes = payload.model_dump(exclude_unset=True)
    reject_null_patch(changes)
    if member.id == user.id and changes.get("is_active") is False:
        raise HTTPException(409, "An administrator cannot deactivate their own account")
    if member.id == user.id and "role" in changes and changes["role"] != member.role:
        raise HTTPException(409, "An administrator cannot change their own role")
    demoting_admin = member.role == "admin" and member.is_active and (("role" in changes and changes["role"] != "admin") or changes.get("is_active") is False)
    if demoting_admin:
        remaining_admins = db.scalar(select(func.count(User.id)).where(User.organization_id == user.organization_id, User.role == "admin", User.is_active == true(), User.id != member.id)) or 0
        if remaining_admins < 1:
            raise HTTPException(409, "The organization must retain at least one active administrator")
    for field, value in changes.items():
        setattr(member, field, value)
    record_audit(db, user.organization_id, user.id, "user.updated", "user", member.id)
    db.commit()
    return {"id": member.id, "email": member.email, "full_name": member.full_name, "role": member.role, "is_active": member.is_active}
