from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.services.catalog import create_category as service_create_category
from app.services.catalog import list_categories as service_list_categories

router = APIRouter(prefix="/categories", tags=["categories"])


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


@router.get("")
def list_categories(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return service_list_categories(db, user.organization_id)


@router.post("", status_code=201)
def create_category(
    payload: CategoryIn,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return service_create_category(db, user.organization_id, payload.model_dump())
