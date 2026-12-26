from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, true
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.entities import Inventory, Product, StockLocation, StockMovement


def get_or_create_balance(db: Session, org_id: UUID, product_id: UUID, location_id: UUID, *, lock: bool = True, allow_inactive: bool = False) -> Inventory:
    product_stmt = select(Product).where(Product.id == product_id, Product.organization_id == org_id)
    location_stmt = select(StockLocation).where(StockLocation.id == location_id, StockLocation.organization_id == org_id)
    if not allow_inactive:
        product_stmt = product_stmt.where(Product.is_active == true())
        location_stmt = location_stmt.where(StockLocation.is_active == true())
    product = db.scalar(product_stmt)
    location = db.scalar(location_stmt)
    if not product or not location:
        raise HTTPException(404, "Product or stock location not found")
    # SQL Server has no ON CONFLICT; insert-if-absent guarded by the unique
    # constraint, rolling back to a savepoint if a concurrent transaction won.
    existing = db.scalar(select(Inventory.id).where(Inventory.organization_id == org_id, Inventory.product_id == product_id, Inventory.location_id == location_id))
    if existing is None:
        try:
            with db.begin_nested():
                db.add(Inventory(organization_id=org_id, product_id=product_id, location_id=location_id, quantity=Decimal("0")))
                db.flush()
        except IntegrityError:
            pass
    stmt = select(Inventory).where(Inventory.organization_id == org_id, Inventory.product_id == product_id, Inventory.location_id == location_id)
    if lock:
        stmt = stmt.with_hint(Inventory, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    balance = db.scalar(stmt)
    return balance


def change_stock(db: Session, *, org_id: UUID, user_id: UUID, product_id: UUID, location_id: UUID, delta: Decimal, movement_type: str, reference: str | None = None, note: str | None = None, allow_inactive: bool = False) -> Inventory:
    balance = get_or_create_balance(db, org_id, product_id, location_id, allow_inactive=allow_inactive)
    if balance.quantity + delta < 0:
        raise HTTPException(409, "Insufficient stock")
    balance.quantity += delta
    db.add(StockMovement(organization_id=org_id, product_id=product_id, location_id=location_id, user_id=user_id, movement_type=movement_type, quantity_delta=delta, reference=reference, note=note))
    return balance
