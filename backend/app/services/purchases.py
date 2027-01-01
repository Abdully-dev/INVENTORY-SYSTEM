from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from app.models.entities import Payment, Product, Purchase, PurchaseItem, Supplier
from app.services.audit import record_audit
from app.services.inventory import change_stock


def list_purchases(db: Session, org_id: UUID, offset: int, limit: int):
    stmt = (
        select(Purchase)
        .where(Purchase.organization_id == org_id)
        .order_by(Purchase.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    return db.scalars(stmt).all()


def get_purchase(db: Session, org_id: UUID, purchase_id: UUID):
    purchase = db.scalar(
        select(Purchase).where(Purchase.id == purchase_id, Purchase.organization_id == org_id)
    )
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    items = db.scalars(select(PurchaseItem).where(PurchaseItem.purchase_id == purchase.id)).all()
    return {
        "id": purchase.id,
        "reference": purchase.reference,
        "supplier_id": purchase.supplier_id,
        "created_at": purchase.created_at,
        "status": purchase.status,
        "total": purchase.total,
        "items": items,
    }


def create_purchase(db: Session, org_id: UUID, user_id: UUID, payload):
    supplier = None
    if payload.supplier_id:
        supplier = db.scalar(
            select(Supplier).where(
                Supplier.id == payload.supplier_id,
                Supplier.organization_id == org_id,
                Supplier.is_active == true(),
            )
        )
        if not supplier:
            raise HTTPException(404, "Supplier not found")
    elif payload.supplier_name and payload.supplier_name.strip():
        name = payload.supplier_name.strip()
        supplier = db.scalar(
            select(Supplier).where(
                Supplier.organization_id == org_id,
                func.lower(func.trim(Supplier.name)) == name.casefold(),
            )
        )
    else:
        raise HTTPException(422, "Supplier is required")
    ids = {line.product_id for line in payload.items}
    products = db.scalars(
        select(Product).where(
            Product.organization_id == org_id, Product.id.in_(ids), Product.is_active == true()
        )
    ).all()
    if len(products) != len(ids):
        raise HTTPException(404, "One or more products were not found")
    total = sum((line.quantity * line.unit_cost for line in payload.items), Decimal("0")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    try:
        if not supplier and payload.supplier_name and payload.supplier_name.strip():
            supplier = Supplier(organization_id=org_id, name=payload.supplier_name.strip())
            db.add(supplier)
            db.flush()
        purchase = Purchase(
            organization_id=org_id,
            supplier_id=supplier.id,
            created_by_id=user_id,
            reference=f"P-{uuid4().hex[:12].upper()}",
            status="ordered",
            total=total,
        )
        db.add(purchase)
        db.flush()
        for line in payload.items:
            db.add(
                PurchaseItem(
                    purchase_id=purchase.id,
                    product_id=line.product_id,
                    quantity=line.quantity,
                    unit_cost=line.unit_cost,
                )
            )
        record_audit(db, org_id, user_id, "purchase.created", "purchase", purchase.id)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {
        "id": purchase.id,
        "reference": purchase.reference,
        "status": purchase.status,
        "total": purchase.total,
    }


def receive_purchase(db: Session, org_id: UUID, user_id: UUID, purchase_id: UUID, payload):
    purchase = db.scalar(
        select(Purchase)
        .where(Purchase.id == purchase_id, Purchase.organization_id == org_id)
        .with_hint(Purchase, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    if purchase.status == "cancelled":
        raise HTTPException(409, "A cancelled purchase cannot be received")
    for entry in payload.items:
        item = db.scalar(
            select(PurchaseItem)
            .where(
                PurchaseItem.id == entry.purchase_item_id, PurchaseItem.purchase_id == purchase.id
            )
            .with_hint(PurchaseItem, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
        )
        if not item or item.received_quantity + entry.quantity > item.quantity:
            raise HTTPException(409, "Received quantity exceeds the outstanding purchase quantity")
        change_stock(
            db,
            org_id=org_id,
            user_id=user_id,
            product_id=item.product_id,
            location_id=entry.location_id,
            delta=entry.quantity,
            movement_type="purchase_receipt",
            reference=purchase.reference,
            allow_inactive=True,
        )
        item.received_quantity += entry.quantity
    all_items = db.scalars(
        select(PurchaseItem).where(PurchaseItem.purchase_id == purchase.id)
    ).all()
    purchase.status = (
        "received"
        if all(i.received_quantity == i.quantity for i in all_items)
        else "partially_received"
    )
    record_audit(db, org_id, user_id, "purchase.received", "purchase", purchase.id)
    db.commit()
    return {"id": purchase.id, "status": purchase.status}


def record_purchase_payment(db: Session, org_id: UUID, user_id: UUID, purchase_id: UUID, payload):
    purchase = db.scalar(
        select(Purchase)
        .where(Purchase.id == purchase_id, Purchase.organization_id == org_id)
        .with_hint(Purchase, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not purchase:
        raise HTTPException(404, "Purchase not found")
    if purchase.status == "cancelled":
        raise HTTPException(409, "A cancelled purchase cannot receive payments")
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.purchase_id == purchase.id, Payment.payment_type == "payment"
        )
    ) or Decimal("0")
    if paid + payload.amount > purchase.total:
        raise HTTPException(409, "Payment exceeds outstanding purchase balance")
    payment = Payment(
        organization_id=org_id,
        purchase_id=purchase.id,
        amount=payload.amount,
        method=payload.method,
        reference=payload.reference,
        created_by_id=user_id,
    )
    db.add(payment)
    db.flush()
    record_audit(db, org_id, user_id, "purchase.payment_recorded", "payment", payment.id)
    db.commit()
    return {
        "id": payment.id,
        "purchase_id": payment.purchase_id,
        "amount": payment.amount,
        "method": payment.method,
    }
