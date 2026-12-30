from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, true
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.models.entities import Customer, Payment, Product, Sale, SaleItem
from app.schemas.api import PaymentIn, SaleCreate, SaleOut
from app.services.audit import record_audit
from app.services.inventory import change_stock

router = APIRouter(prefix="/sales", tags=["sales"])
CENT = Decimal("0.01")


@router.get("")
def list_sales(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Sale).where(Sale.organization_id == user.organization_id).order_by(Sale.created_at.desc()).offset(offset).limit(limit)
    return serialize({"items": db.scalars(stmt).all(), "offset": offset, "limit": limit})


@router.get("/{sale_id}")
def get_sale(sale_id: str, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        sid = UUID(sale_id)
    except ValueError:
        raise HTTPException(404, "Sale not found") from None
    sale = db.scalar(select(Sale).where(Sale.id == sid, Sale.organization_id == user.organization_id))
    if not sale:
        raise HTTPException(404, "Sale not found")
    items = db.scalars(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
    payments = db.scalars(select(Payment).where(Payment.sale_id == sale.id).order_by(Payment.created_at)).all()
    return serialize({"id": sale.id, "reference": sale.reference, "status": sale.status, "subtotal": sale.subtotal, "discount": sale.discount, "tax": sale.tax, "total": sale.total, "items": items, "payments": payments})


@router.post("/{sale_id}/payments", status_code=201)
def record_payment(sale_id: str, payload: PaymentIn, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    from uuid import UUID
    try:
        sid = UUID(sale_id)
    except ValueError:
        raise HTTPException(404, "Sale not found") from None
    sale = db.scalar(select(Sale).where(Sale.id == sid, Sale.organization_id == user.organization_id).with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Payments can only be recorded against a completed sale")
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.sale_id == sale.id, Payment.payment_type == "payment")) or Decimal("0")
    if paid + payload.amount > sale.total:
        raise HTTPException(409, "Payment exceeds outstanding sale balance")
    payment = Payment(organization_id=user.organization_id, sale_id=sale.id, amount=payload.amount, method=payload.method, reference=payload.reference, created_by_id=user.id)
    db.add(payment)
    db.flush()
    record_audit(db, user.organization_id, user.id, "payment.recorded", "payment", payment.id)
    db.commit()
    return serialize({"id": payment.id, "sale_id": payment.sale_id, "amount": payment.amount, "method": payment.method})


@router.post("", response_model=SaleOut, status_code=201)
def create_sale(payload: SaleCreate, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = db.scalar(select(Sale).where(Sale.organization_id == user.organization_id, Sale.idempotency_key == payload.idempotency_key))
    if existing:
        return existing
    product_ids = {line.product_id for line in payload.items}
    customer = None
    if payload.customer_id:
        customer = db.scalar(select(Customer).where(Customer.id == payload.customer_id, Customer.organization_id == user.organization_id, Customer.is_active == true()))
        if not customer:
            raise HTTPException(404, "Customer not found")
    elif payload.customer_name and payload.customer_name.strip():
        name = payload.customer_name.strip()
        customer = db.scalar(select(Customer).where(Customer.organization_id == user.organization_id, func.lower(func.trim(Customer.name)) == name.casefold()))
    products = {p.id: p for p in db.scalars(select(Product).where(Product.organization_id == user.organization_id, Product.id.in_(product_ids), Product.is_active == true())).all()}
    if len(products) != len(product_ids):
        raise HTTPException(404, "One or more products were not found")
    subtotal = sum((products[line.product_id].selling_price * line.quantity for line in payload.items), Decimal("0")).quantize(CENT, rounding=ROUND_HALF_UP)
    total = subtotal - payload.discount + payload.tax
    if total < 0 or payload.discount > subtotal:
        raise HTTPException(422, "Discount cannot exceed subtotal")
    if payload.payment_amount > total:
        raise HTTPException(422, "Payment cannot exceed sale total")
    try:
        if not customer and payload.customer_name and payload.customer_name.strip():
            customer = Customer(organization_id=user.organization_id, name=payload.customer_name.strip())
            db.add(customer)
            db.flush()
        sale = Sale(organization_id=user.organization_id, created_by_id=user.id, customer_id=customer.id if customer else None, reference=f"S-{uuid4().hex[:12].upper()}", idempotency_key=payload.idempotency_key, customer_name=customer.name if customer else payload.customer_name, status="completed", subtotal=subtotal, discount=payload.discount, tax=payload.tax, total=total)
        db.add(sale)
        db.flush()
        for line in payload.items:
            change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=line.product_id, location_id=line.location_id, delta=-line.quantity, movement_type="sale", reference=sale.reference)
            unit_price = products[line.product_id].selling_price
            db.add(SaleItem(sale_id=sale.id, product_id=line.product_id, location_id=line.location_id, quantity=line.quantity, unit_price=unit_price, line_total=(unit_price * line.quantity).quantize(CENT, rounding=ROUND_HALF_UP)))
        if payload.payment_amount > 0:
            if not payload.payment_method:
                raise HTTPException(422, "Payment method is required when recording a payment")
            db.add(Payment(organization_id=user.organization_id, sale_id=sale.id, amount=payload.payment_amount, method=payload.payment_method, created_by_id=user.id))
        record_audit(db, user.organization_id, user.id, "sale.created", "sale", sale.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(Sale).where(Sale.organization_id == user.organization_id, Sale.idempotency_key == payload.idempotency_key))
        if existing:
            return existing
        raise HTTPException(409, "Sale conflicts with existing data") from None
    except Exception:
        db.rollback()
        raise
    db.refresh(sale)
    return sale


@router.post("/{sale_id}/cancel", response_model=SaleOut)
def cancel_sale(sale_id: str, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    try:
        from uuid import UUID
        sid = UUID(sale_id)
    except ValueError:
        raise HTTPException(404, "Sale not found") from None
    sale = db.scalar(select(Sale).where(Sale.id == sid, Sale.organization_id == user.organization_id).with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Sale cannot be cancelled")
    if db.scalar(select(Payment.id).where(Payment.sale_id == sale.id, Payment.payment_type == "payment").limit(1)):
        raise HTTPException(409, "A sale with payments must be returned and refunded")
    items = db.scalars(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
    for item in items:
        change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=item.product_id, location_id=item.location_id, delta=item.quantity, movement_type="sale_cancel", reference=sale.reference, allow_inactive=True)
    sale.status = "cancelled"
    record_audit(db, user.organization_id, user.id, "sale.cancelled", "sale", sale.id)
    db.commit()
    db.refresh(sale)
    return sale
