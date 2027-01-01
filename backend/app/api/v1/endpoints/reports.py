from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.serializers import serialize
from app.services.reports import accounting_records as service_accounting_records
from app.services.reports import best_selling as service_best_selling
from app.services.reports import purchases_summary as service_purchases_summary
from app.services.reports import sales_trend as service_sales_trend

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/sales-trend")
def sales_trend(
    days: int = Query(30, ge=1, le=366),
    today_date: date | None = None,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(service_sales_trend(db, user.organization_id, days, today_date))


@router.get("/best-selling")
def best_selling(
    limit: int = Query(10, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(service_best_selling(db, user.organization_id, limit))


@router.get("/purchases-summary")
def purchases_summary(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize(service_purchases_summary(db, user.organization_id))


@router.get("/accounting")
def accounting_records(
    from_date: date | None = None,
    to_date: date | None = None,
    customer_id: UUID | None = None,
    product_id: UUID | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = service_accounting_records(
        db, user.organization_id, from_date, to_date, customer_id, product_id, offset, limit
    )
    return serialize(result)
