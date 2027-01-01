from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import PaymentIn, SaleCreate, SaleOut
from app.services.sales import cancel_sale as service_cancel_sale
from app.services.sales import create_sale as service_create_sale
from app.services.sales import get_sale as service_get_sale
from app.services.sales import list_sales as service_list_sales
from app.services.sales import record_payment as service_record_payment

router = APIRouter(prefix="/sales", tags=["sales"])


def parse_sale_id(value: str) -> UUID:
    try:
        return UUID(value)
    except ValueError:
        raise HTTPException(404, "Sale not found") from None


@router.get("")
def list_sales(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        {
            "items": service_list_sales(db, user.organization_id, offset, limit),
            "offset": offset,
            "limit": limit,
        }
    )


@router.get("/{sale_id}")
def get_sale(
    sale_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
):
    return serialize(service_get_sale(db, user.organization_id, parse_sale_id(sale_id)))


@router.post("/{sale_id}/payments", status_code=201)
def record_payment(
    sale_id: str,
    payload: PaymentIn,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        service_record_payment(db, user.organization_id, user.id, parse_sale_id(sale_id), payload)
    )


@router.post("", response_model=SaleOut, status_code=201)
def create_sale(
    payload: SaleCreate,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service_create_sale(db, user.organization_id, user.id, payload)


@router.post("/{sale_id}/cancel", response_model=SaleOut)
def cancel_sale(
    sale_id: str,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return service_cancel_sale(db, user.organization_id, user.id, parse_sale_id(sale_id))
