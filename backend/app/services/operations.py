from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import Expense, StockLocation
from app.services.audit import record_audit


def list_expenses(
    db: Session, org_id: UUID, from_date: date | None, to_date: date | None, offset: int, limit: int
):
    stmt = select(Expense).where(Expense.organization_id == org_id)
    if from_date:
        stmt = stmt.where(Expense.incurred_on >= from_date)
    if to_date:
        stmt = stmt.where(Expense.incurred_on <= to_date)
    stmt = (
        stmt.order_by(Expense.incurred_on.desc(), Expense.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    return db.scalars(stmt).all()


def create_expense(db: Session, org_id: UUID, user_id: UUID, values: dict):
    row = Expense(organization_id=org_id, created_by_id=user_id, **values)
    db.add(row)
    db.flush()
    record_audit(db, org_id, user_id, "expense.created", "expense", row.id)
    db.commit()
    db.refresh(row)
    return row


def list_locations(db: Session, org_id: UUID):
    from sqlalchemy import true

    return db.scalars(
        select(StockLocation)
        .where(StockLocation.organization_id == org_id, StockLocation.is_active == true())
        .order_by(StockLocation.name)
    ).all()


def create_location(db: Session, org_id: UUID, user_id: UUID, values: dict):
    row = StockLocation(organization_id=org_id, **values)
    db.add(row)
    db.flush()
    record_audit(db, org_id, user_id, "stock_location.created", "stock_location", row.id)
    db.commit()
    db.refresh(row)
    return row
