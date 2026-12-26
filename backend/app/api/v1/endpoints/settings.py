from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.validation import reject_null_patch
from app.models.entities import Organization
from app.services.audit import record_audit

router = APIRouter(prefix="/settings", tags=["settings"])


class OrganizationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    business_type: str | None = Field(default=None, max_length=80)
    country: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, min_length=3, max_length=3)


@router.patch("/organization")
def update_organization(payload: OrganizationUpdate, user: CurrentUser = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    org = db.get(Organization, user.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found")
    changes = payload.model_dump(exclude_unset=True)
    reject_null_patch(changes)
    for field, value in changes.items():
        setattr(org, field, value.upper() if field == "currency" and value else value)
    record_audit(db, user.organization_id, user.id, "organization.settings_updated", "organization", org.id)
    db.commit()
    return {"id": org.id, "name": org.name, "business_type": org.business_type, "country": org.country, "currency": org.currency}
