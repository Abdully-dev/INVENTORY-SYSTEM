from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import PaymentIn, PurchaseCreate, ReceivePurchaseIn
from app.services.purchases import create_purchase as service_create_purchase
from app.services.purchases import get_purchase as service_get_purchase
from app.services.purchases import list_purchases as service_list_purchases
from app.services.purchases import receive_purchase as service_receive_purchase
from app.services.purchases import record_purchase_payment as service_record_purchase_payment

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.get("")
def list_purchases(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        {
            "items": service_list_purchases(db, user.organization_id, offset, limit),
            "offset": offset,
            "limit": limit,
        }
    )


@router.get("/{purchase_id}")
def get_purchase(
    purchase_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
):
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    return serialize(service_get_purchase(db, user.organization_id, pid))


@router.post("", status_code=201)
def create_purchase(
    payload: PurchaseCreate,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return serialize(service_create_purchase(db, user.organization_id, user.id, payload))


@router.post("/{purchase_id}/receive")
def receive_purchase(
    purchase_id: str,
    payload: ReceivePurchaseIn,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    return service_receive_purchase(db, user.organization_id, user.id, pid, payload)


@router.post("/{purchase_id}/payments", status_code=201)
def record_purchase_payment(
    purchase_id: str,
    payload: PaymentIn,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    return serialize(
        service_record_purchase_payment(db, user.organization_id, user.id, pid, payload)
    )
