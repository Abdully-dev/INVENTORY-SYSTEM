from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.models.entities import Category

router = APIRouter(prefix="/categories", tags=["categories"])


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


@router.get("")
def list_categories(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Category).where(Category.organization_id == user.organization_id).order_by(Category.name)).all()


@router.post("", status_code=201)
def create_category(payload: CategoryIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    category = Category(organization_id=user.organization_id, **payload.model_dump())
    db.add(category)
    db.commit()
    db.refresh(category)
    return category
