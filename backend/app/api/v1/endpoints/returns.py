from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import SaleReturnIn
from app.services.sales import create_return as service_create_return
from app.services.sales import list_returns as service_list_returns

router = APIRouter(prefix="/sales", tags=["returns"])


@router.get("/{sale_id}/returns")
def list_returns(
    sale_id: UUID,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = service_list_returns(db, user.organization_id, sale_id, offset, limit)
    return serialize({"items": rows, "offset": offset, "limit": limit})


@router.post("/{sale_id}/returns", status_code=201)
def create_return(
    sale_id: UUID,
    payload: SaleReturnIn,
    user: CurrentUser = Depends(require_roles("admin", "manager", "cashier")),
    db: Session = Depends(get_db),
):
    return serialize(service_create_return(db, user.organization_id, user.id, sale_id, payload))
