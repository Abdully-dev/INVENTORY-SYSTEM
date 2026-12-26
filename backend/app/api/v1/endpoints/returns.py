from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.models.entities import Payment, Return, ReturnItem, Sale, SaleItem
from app.schemas.api import SaleReturnIn
from app.services.audit import record_audit
from app.services.inventory import change_stock

router = APIRouter(prefix="/sales", tags=["returns"])


@router.get("/{sale_id}/returns")
def list_returns(sale_id: UUID, offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    sale = db.scalar(select(Sale).where(Sale.id == sale_id, Sale.organization_id == user.organization_id))
    if not sale:
        raise HTTPException(404, "Sale not found")
    rows = db.scalars(select(Return).where(Return.sale_id == sale.id, Return.organization_id == user.organization_id).order_by(Return.created_at.desc()).offset(offset).limit(limit)).all()
    return serialize({"items": rows, "offset": offset, "limit": limit})


@router.post("/{sale_id}/returns", status_code=201)
def create_return(sale_id: UUID, payload: SaleReturnIn, user: CurrentUser = Depends(require_roles("admin", "manager", "cashier")), db: Session = Depends(get_db)):
    sale = db.scalar(select(Sale).where(Sale.id == sale_id, Sale.organization_id == user.organization_id).with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Returns can only be recorded against a completed sale")
    returned = Return(organization_id=user.organization_id, sale_id=sale.id, created_by_id=user.id, reference=f"R-{uuid4().hex[:12].upper()}", total=Decimal("0"), reason=payload.reason)
    db.add(returned)
    db.flush()
    total_refund = Decimal("0")
    requested: dict[UUID, Decimal] = {}
    previously_returned_by_item: dict[UUID, Decimal] = {}
    for line in payload.items:
        item = db.scalar(select(SaleItem).where(SaleItem.id == line.sale_item_id, SaleItem.sale_id == sale.id).with_hint(SaleItem, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
        if not item:
            raise HTTPException(404, "Sale item not found")
        # Cache the DB total on first sight of an item: after db.flush() below
        # the SUM would already include lines from this request, so re-querying
        # plus the Python accumulation would double-count them.
        if item.id not in previously_returned_by_item:
            previously_returned_by_item[item.id] = db.scalar(select(func.coalesce(func.sum(ReturnItem.quantity), 0)).where(ReturnItem.sale_item_id == item.id)) or Decimal("0")
        previously_returned = previously_returned_by_item[item.id]
        already_requested = requested.get(item.id, Decimal("0"))
        if previously_returned + already_requested + line.quantity > item.quantity:
            raise HTTPException(409, "Return quantity exceeds quantity sold")
        requested[item.id] = already_requested + line.quantity
        net_unit_price = (item.unit_price * sale.total / sale.subtotal) if sale.subtotal else Decimal("0")
        amount = (line.quantity * net_unit_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        total_refund += amount
        db.add(ReturnItem(return_id=returned.id, sale_item_id=item.id, quantity=line.quantity, refund_amount=amount, restocked=line.restock))
        db.flush()
        if line.restock:
            change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=item.product_id, location_id=item.location_id, delta=line.quantity, movement_type="sales_return", reference=returned.reference, allow_inactive=True)
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.sale_id == sale.id, Payment.payment_type == "payment")) or Decimal("0")
    refunded = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.sale_id == sale.id, Payment.payment_type == "refund")) or Decimal("0")
    if total_refund > paid - refunded:
        raise HTTPException(409, "Refund exceeds the amount paid on this sale")
    returned.total = total_refund
    if total_refund > 0:
        db.add(Payment(organization_id=user.organization_id, sale_id=sale.id, amount=total_refund, method=payload.refund_method, payment_type="refund", reference=returned.reference, created_by_id=user.id))
    record_audit(db, user.organization_id, user.id, "sale.returned", "return", returned.id)
    db.commit()
    return serialize({"id": returned.id, "reference": returned.reference, "total": returned.total})
