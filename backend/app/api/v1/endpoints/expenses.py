from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import ExpenseCreate
from app.services.operations import create_expense as service_create_expense
from app.services.operations import list_expenses as service_list_expenses

router = APIRouter(prefix="/expenses", tags=["expenses"])


@router.get("")
def list_expenses(
    from_date: date | None = None,
    to_date: date | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        {
            "items": service_list_expenses(
                db, user.organization_id, from_date, to_date, offset, limit
            ),
            "offset": offset,
            "limit": limit,
        }
    )


@router.post("", status_code=201)
def create_expense(
    payload: ExpenseCreate,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return serialize(
        service_create_expense(db, user.organization_id, user.id, payload.model_dump())
    )
