from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select, true
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.entities import Customer, Payment, Product, Return, ReturnItem, Sale, SaleItem
from app.services.audit import record_audit
from app.services.inventory import change_stock

CENT = Decimal("0.01")


def list_sales(db: Session, org_id: UUID, offset: int, limit: int):
    stmt = (
        select(Sale)
        .where(Sale.organization_id == org_id)
        .order_by(Sale.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    return db.scalars(stmt).all()


def get_sale(db: Session, org_id: UUID, sale_id: UUID):
    sale = db.scalar(select(Sale).where(Sale.id == sale_id, Sale.organization_id == org_id))
    if not sale:
        raise HTTPException(404, "Sale not found")
    items = db.scalars(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
    payments = db.scalars(
        select(Payment).where(Payment.sale_id == sale.id).order_by(Payment.created_at)
    ).all()
    return {
        "id": sale.id,
        "reference": sale.reference,
        "status": sale.status,
        "created_at": sale.created_at,
        "sale_date": sale.sale_date,
        "customer_id": sale.customer_id,
        "customer_name": sale.customer_name,
        "subtotal": sale.subtotal,
        "discount": sale.discount,
        "tax": sale.tax,
        "total": sale.total,
        "items": items,
        "payments": payments,
    }


def record_payment(db: Session, org_id: UUID, user_id: UUID, sale_id: UUID, payload):
    sale = db.scalar(
        select(Sale)
        .where(Sale.id == sale_id, Sale.organization_id == org_id)
        .with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Payments can only be recorded against a completed sale")
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.sale_id == sale.id, Payment.payment_type == "payment"
        )
    ) or Decimal("0")
    if paid + payload.amount > sale.total:
        raise HTTPException(409, "Payment exceeds outstanding sale balance")
    payment = Payment(
        organization_id=org_id,
        sale_id=sale.id,
        amount=payload.amount,
        method=payload.method,
        reference=payload.reference,
        created_by_id=user_id,
    )
    db.add(payment)
    db.flush()
    record_audit(db, org_id, user_id, "payment.recorded", "payment", payment.id)
    db.commit()
    return {
        "id": payment.id,
        "sale_id": payment.sale_id,
        "amount": payment.amount,
        "method": payment.method,
    }


def create_sale(db: Session, org_id: UUID, user_id: UUID, payload):
    existing = db.scalar(
        select(Sale).where(
            Sale.organization_id == org_id, Sale.idempotency_key == payload.idempotency_key
        )
    )
    if existing:
        return existing
    product_ids = {line.product_id for line in payload.items}
    customer = None
    if payload.customer_id:
        customer = db.scalar(
            select(Customer).where(
                Customer.id == payload.customer_id,
                Customer.organization_id == org_id,
                Customer.is_active == true(),
            )
        )
        if not customer:
            raise HTTPException(404, "Customer not found")
    elif payload.customer_name and payload.customer_name.strip():
        name = payload.customer_name.strip()
        customer = db.scalar(
            select(Customer).where(
                Customer.organization_id == org_id,
                func.lower(func.trim(Customer.name)) == name.casefold(),
            )
        )
    products = {
        p.id: p
        for p in db.scalars(
            select(Product).where(
                Product.organization_id == org_id,
                Product.id.in_(product_ids),
                Product.is_active == true(),
            )
        ).all()
    }
    if len(products) != len(product_ids):
        raise HTTPException(404, "One or more products were not found")
    subtotal = sum(
        (products[line.product_id].selling_price * line.quantity for line in payload.items),
        Decimal("0"),
    ).quantize(CENT, rounding=ROUND_HALF_UP)
    total = subtotal - payload.discount + payload.tax
    if total < 0 or payload.discount > subtotal:
        raise HTTPException(422, "Discount cannot exceed subtotal")
    if payload.payment_amount > total:
        raise HTTPException(422, "Payment cannot exceed sale total")
    try:
        if not customer and payload.customer_name and payload.customer_name.strip():
            customer = Customer(organization_id=org_id, name=payload.customer_name.strip())
            db.add(customer)
            db.flush()
        sale = Sale(
            organization_id=org_id,
            created_by_id=user_id,
            customer_id=customer.id if customer else None,
            reference=f"S-{uuid4().hex[:12].upper()}",
            idempotency_key=payload.idempotency_key,
            customer_name=customer.name if customer else payload.customer_name,
            sale_date=payload.sale_date or datetime.now(UTC).date(),
            status="completed",
            subtotal=subtotal,
            discount=payload.discount,
            tax=payload.tax,
            total=total,
        )
        db.add(sale)
        db.flush()
        for line in payload.items:
            change_stock(
                db,
                org_id=org_id,
                user_id=user_id,
                product_id=line.product_id,
                location_id=line.location_id,
                delta=-line.quantity,
                movement_type="sale",
                reference=sale.reference,
            )
            unit_price = products[line.product_id].selling_price
            unit_cost = products[line.product_id].purchase_price
            db.add(
                SaleItem(
                    sale_id=sale.id,
                    product_id=line.product_id,
                    location_id=line.location_id,
                    quantity=line.quantity,
                    unit_price=unit_price,
                    unit_cost=unit_cost,
                    line_total=(unit_price * line.quantity).quantize(CENT, rounding=ROUND_HALF_UP),
                )
            )
        if payload.payment_amount > 0:
            if not payload.payment_method:
                raise HTTPException(422, "Payment method is required when recording a payment")
            db.add(
                Payment(
                    organization_id=org_id,
                    sale_id=sale.id,
                    amount=payload.payment_amount,
                    method=payload.payment_method,
                    created_by_id=user_id,
                )
            )
        record_audit(db, org_id, user_id, "sale.created", "sale", sale.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(
            select(Sale).where(
                Sale.organization_id == org_id, Sale.idempotency_key == payload.idempotency_key
            )
        )
        if existing:
            return existing
        raise HTTPException(409, "Sale conflicts with existing data") from None
    except Exception:
        db.rollback()
        raise
    db.refresh(sale)
    return sale


def cancel_sale(db: Session, org_id: UUID, user_id: UUID, sale_id: UUID):
    sale = db.scalar(
        select(Sale)
        .where(Sale.id == sale_id, Sale.organization_id == org_id)
        .with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Sale cannot be cancelled")
    if db.scalar(
        select(Payment.id)
        .where(Payment.sale_id == sale.id, Payment.payment_type == "payment")
        .limit(1)
    ):
        raise HTTPException(409, "A sale with payments must be returned and refunded")
    items = db.scalars(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
    for item in items:
        change_stock(
            db,
            org_id=org_id,
            user_id=user_id,
            product_id=item.product_id,
            location_id=item.location_id,
            delta=item.quantity,
            movement_type="sale_cancel",
            reference=sale.reference,
            allow_inactive=True,
        )
    sale.status = "cancelled"
    record_audit(db, org_id, user_id, "sale.cancelled", "sale", sale.id)
    db.commit()
    db.refresh(sale)
    return sale


def list_returns(db: Session, org_id: UUID, sale_id: UUID, offset: int, limit: int):
    sale = db.scalar(select(Sale).where(Sale.id == sale_id, Sale.organization_id == org_id))
    if not sale:
        raise HTTPException(404, "Sale not found")
    rows = db.scalars(
        select(Return)
        .where(Return.sale_id == sale.id, Return.organization_id == org_id)
        .order_by(Return.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return rows


def create_return(db: Session, org_id: UUID, user_id: UUID, sale_id: UUID, payload):
    sale = db.scalar(
        select(Sale)
        .where(Sale.id == sale_id, Sale.organization_id == org_id)
        .with_hint(Sale, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not sale:
        raise HTTPException(404, "Sale not found")
    if sale.status != "completed":
        raise HTTPException(409, "Returns can only be recorded against a completed sale")
    returned = Return(
        organization_id=org_id,
        sale_id=sale.id,
        created_by_id=user_id,
        reference=f"R-{uuid4().hex[:12].upper()}",
        total=Decimal("0"),
        reason=payload.reason,
    )
    db.add(returned)
    db.flush()
    total_refund = Decimal("0")
    requested: dict[UUID, Decimal] = {}
    previously_returned_by_item: dict[UUID, Decimal] = {}
    for line in payload.items:
        item = db.scalar(
            select(SaleItem)
            .where(SaleItem.id == line.sale_item_id, SaleItem.sale_id == sale.id)
            .with_hint(SaleItem, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
        )
        if not item:
            raise HTTPException(404, "Sale item not found")
        if item.id not in previously_returned_by_item:
            previously_returned_by_item[item.id] = db.scalar(
                select(func.coalesce(func.sum(ReturnItem.quantity), 0)).where(
                    ReturnItem.sale_item_id == item.id
                )
            ) or Decimal("0")
        if (
            previously_returned_by_item[item.id]
            + requested.get(item.id, Decimal("0"))
            + line.quantity
            > item.quantity
        ):
            raise HTTPException(409, "Return quantity exceeds quantity sold")
        requested[item.id] = requested.get(item.id, Decimal("0")) + line.quantity
        net_unit_price = (
            (item.unit_price * sale.total / sale.subtotal) if sale.subtotal else Decimal("0")
        )
        amount = (line.quantity * net_unit_price).quantize(CENT, rounding=ROUND_HALF_UP)
        total_refund += amount
        db.add(
            ReturnItem(
                return_id=returned.id,
                sale_item_id=item.id,
                quantity=line.quantity,
                refund_amount=amount,
                restocked=line.restock,
            )
        )
        db.flush()
        if line.restock:
            change_stock(
                db,
                org_id=org_id,
                user_id=user_id,
                product_id=item.product_id,
                location_id=item.location_id,
                delta=line.quantity,
                movement_type="sales_return",
                reference=returned.reference,
                allow_inactive=True,
            )
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.sale_id == sale.id, Payment.payment_type == "payment"
        )
    ) or Decimal("0")
    refunded = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.sale_id == sale.id, Payment.payment_type == "refund"
        )
    ) or Decimal("0")
    if total_refund > paid - refunded:
        raise HTTPException(409, "Refund exceeds the amount paid on this sale")
    returned.total = total_refund
    if total_refund > 0:
        db.add(
            Payment(
                organization_id=org_id,
                sale_id=sale.id,
                amount=total_refund,
                method=payload.refund_method,
                payment_type="refund",
                reference=returned.reference,
                created_by_id=user_id,
            )
        )
    record_audit(db, org_id, user_id, "sale.returned", "return", returned.id)
    db.commit()
    return {"id": returned.id, "reference": returned.reference, "total": returned.total}
