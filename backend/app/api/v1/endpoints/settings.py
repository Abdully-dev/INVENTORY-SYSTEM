from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser
from app.core.database import get_db
from app.core.permissions import require_roles
from app.services.accounts import update_organization as service_update_organization

router = APIRouter(prefix="/settings", tags=["settings"])


class OrganizationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    business_type: str | None = Field(default=None, max_length=80)
    country: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, min_length=3, max_length=3)


@router.patch("/organization")
def update_organization(
    payload: OrganizationUpdate,
    user: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return service_update_organization(
        db, user.organization_id, user.id, payload.model_dump(exclude_unset=True)
    )
