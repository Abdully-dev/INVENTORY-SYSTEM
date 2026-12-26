from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import cast, func, select
from sqlalchemy.dialects.mssql import DATE as MSSQL_DATE
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.serializers import serialize
from app.models.entities import Product, Purchase, Sale, SaleItem

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/sales-trend")
def sales_trend(days: int = Query(30, ge=1, le=366), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    start = datetime.now(UTC) - timedelta(days=days)
    # CAST(... AS DATE): SQL Server has no DATE() function; MSSQL DATE type renders the real DATE.
    sale_day = cast(Sale.created_at, MSSQL_DATE)
    rows = db.execute(select(sale_day.label("day"), func.sum(Sale.total).label("total"), func.count(Sale.id).label("count")).where(Sale.organization_id == user.organization_id, Sale.status == "completed", Sale.created_at >= start).group_by(sale_day).order_by(sale_day)).all()
    return serialize({"items": [{"date": row.day, "total": row.total, "count": row.count} for row in rows]})


@router.get("/best-selling")
def best_selling(limit: int = Query(10, ge=1, le=100), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Product.id, Product.name, Product.sku, func.sum(SaleItem.quantity).label("quantity_sold")).join(SaleItem, SaleItem.product_id == Product.id).join(Sale, Sale.id == SaleItem.sale_id).where(Product.organization_id == user.organization_id, Sale.organization_id == user.organization_id, Sale.status == "completed").group_by(Product.id, Product.name, Product.sku).order_by(func.sum(SaleItem.quantity).desc()).limit(limit)).all()
    return serialize({"items": [{"product_id": row.id, "name": row.name, "sku": row.sku, "quantity_sold": row.quantity_sold} for row in rows]})


@router.get("/purchases-summary")
def purchases_summary(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Purchase.status, func.count(Purchase.id).label("count"), func.coalesce(func.sum(Purchase.total), 0).label("total")).where(Purchase.organization_id == user.organization_id).group_by(Purchase.status)).all()
    return serialize({"items": [{"status": r.status, "count": r.count, "total": r.total} for r in rows]})
