from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.models.entities import Payment, Product, Purchase, PurchaseItem, Supplier
from app.schemas.api import PaymentIn, PurchaseCreate, ReceivePurchaseIn
from app.services.audit import record_audit
from app.services.inventory import change_stock

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.get("")
def list_purchases(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Purchase).where(Purchase.organization_id == user.organization_id).order_by(Purchase.created_at.desc()).offset(offset).limit(limit)
    return serialize({"items": db.scalars(stmt).all(), "offset": offset, "limit": limit})


@router.get("/{purchase_id}")
def get_purchase(purchase_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    purchase = db.scalar(select(Purchase).where(Purchase.id == pid, Purchase.organization_id == user.organization_id))
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    items = db.scalars(select(PurchaseItem).where(PurchaseItem.purchase_id == purchase.id)).all()
    return serialize({"id": purchase.id, "reference": purchase.reference, "status": purchase.status, "total": purchase.total, "items": items})


@router.post("", status_code=201)
def create_purchase(payload: PurchaseCreate, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    supplier = None
    if payload.supplier_id:
        supplier = db.scalar(select(Supplier).where(Supplier.id == payload.supplier_id, Supplier.organization_id == user.organization_id, Supplier.is_active == true()))
        if not supplier:
            raise HTTPException(404, "Supplier not found")
    elif payload.supplier_name and payload.supplier_name.strip():
        name = payload.supplier_name.strip()
        supplier = db.scalar(select(Supplier).where(Supplier.organization_id == user.organization_id, func.lower(func.trim(Supplier.name)) == name.casefold()))
    else:
        raise HTTPException(422, "Supplier is required")
    ids = {line.product_id for line in payload.items}
    products = db.scalars(select(Product).where(Product.organization_id == user.organization_id, Product.id.in_(ids), Product.is_active == true())).all()
    if len(products) != len(ids):
        raise HTTPException(404, "One or more products were not found")
    total = sum((line.quantity * line.unit_cost for line in payload.items), Decimal("0")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    try:
        if not supplier and payload.supplier_name and payload.supplier_name.strip():
            supplier = Supplier(organization_id=user.organization_id, name=payload.supplier_name.strip())
            db.add(supplier)
            db.flush()
        purchase = Purchase(organization_id=user.organization_id, supplier_id=supplier.id, created_by_id=user.id, reference=f"P-{uuid4().hex[:12].upper()}", status="ordered", total=total)
        db.add(purchase)
        db.flush()
        for line in payload.items:
            db.add(PurchaseItem(purchase_id=purchase.id, product_id=line.product_id, quantity=line.quantity, unit_cost=line.unit_cost))
        record_audit(db, user.organization_id, user.id, "purchase.created", "purchase", purchase.id)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return serialize({"id": purchase.id, "reference": purchase.reference, "status": purchase.status, "total": purchase.total})


@router.post("/{purchase_id}/receive")
def receive_purchase(purchase_id: str, payload: ReceivePurchaseIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    purchase = db.scalar(select(Purchase).where(Purchase.id == pid, Purchase.organization_id == user.organization_id).with_hint(Purchase, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    if purchase.status == "cancelled":
        raise HTTPException(409, "A cancelled purchase cannot be received")
    for entry in payload.items:
        item = db.scalar(select(PurchaseItem).where(PurchaseItem.id == entry.purchase_item_id, PurchaseItem.purchase_id == purchase.id).with_hint(PurchaseItem, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
        if not item or item.received_quantity + entry.quantity > item.quantity:
            raise HTTPException(409, "Received quantity exceeds the outstanding purchase quantity")
        change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=item.product_id, location_id=entry.location_id, delta=entry.quantity, movement_type="purchase_receipt", reference=purchase.reference, allow_inactive=True)
        item.received_quantity += entry.quantity
    all_items = db.scalars(select(PurchaseItem).where(PurchaseItem.purchase_id == purchase.id)).all()
    purchase.status = "received" if all(i.received_quantity == i.quantity for i in all_items) else "partially_received"
    record_audit(db, user.organization_id, user.id, "purchase.received", "purchase", purchase.id)
    db.commit()
    return {"id": purchase.id, "status": purchase.status}


@router.post("/{purchase_id}/payments", status_code=201)
def record_purchase_payment(purchase_id: str, payload: PaymentIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        pid = UUID(purchase_id)
    except ValueError:
        raise HTTPException(404, "Purchase not found") from None
    purchase = db.scalar(select(Purchase).where(Purchase.id == pid, Purchase.organization_id == user.organization_id).with_hint(Purchase, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    if purchase.status == "cancelled":
        raise HTTPException(409, "A cancelled purchase cannot receive payments")
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.purchase_id == purchase.id, Payment.payment_type == "payment")) or Decimal("0")
    if paid + payload.amount > purchase.total:
        raise HTTPException(409, "Payment exceeds outstanding purchase balance")
    payment = Payment(organization_id=user.organization_id, purchase_id=purchase.id, amount=payload.amount, method=payload.method, reference=payload.reference, created_by_id=user.id)
    db.add(payment)
    db.flush()
    record_audit(db, user.organization_id, user.id, "purchase.payment_recorded", "payment", payment.id)
    db.commit()
    return serialize({"id": payment.id, "purchase_id": payment.purchase_id, "amount": payment.amount, "method": payment.method})
