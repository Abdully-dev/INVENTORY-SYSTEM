from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import cast, func, select, true
from sqlalchemy.dialects.mssql import DATE as MSSQL_DATE
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.serializers import serialize
from app.models.entities import Inventory, Product, Sale

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
def summary(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    org = user.organization_id
    today = datetime.now(UTC).date()
    month_start = today.replace(day=1)
    products = db.scalar(select(func.count(Product.id)).where(Product.organization_id == org, Product.is_active == true())) or 0
    stock = db.scalar(select(func.coalesce(func.sum(Inventory.quantity), 0)).where(Inventory.organization_id == org)) or Decimal("0")
    valuation = db.scalar(select(func.coalesce(func.sum(Inventory.quantity * Product.purchase_price), 0)).join(Product, Product.id == Inventory.product_id).where(Inventory.organization_id == org)) or Decimal("0")
    # CAST(... AS DATE): SQL Server has no DATE() function; MSSQL DATE type renders the real DATE.
    sale_day = cast(Sale.created_at, MSSQL_DATE)
    daily_sales = db.scalar(select(func.coalesce(func.sum(Sale.total), 0)).where(Sale.organization_id == org, Sale.status == "completed", sale_day == today)) or Decimal("0")
    monthly_sales = db.scalar(select(func.coalesce(func.sum(Sale.total), 0)).where(Sale.organization_id == org, Sale.status == "completed", sale_day >= month_start)) or Decimal("0")
    # SQL Server requires every selected non-aggregated column in GROUP BY (no PK functional-dependency shortcut).
    low_stock = db.execute(select(Product.id, Product.name, Product.sku, func.coalesce(func.sum(Inventory.quantity), 0).label("quantity"), Product.minimum_stock).outerjoin(Inventory, Inventory.product_id == Product.id).where(Product.organization_id == org, Product.is_active == true(), Product.minimum_stock > 0).group_by(Product.id, Product.name, Product.sku, Product.minimum_stock).having(func.coalesce(func.sum(Inventory.quantity), 0) <= Product.minimum_stock).limit(20)).all()
    recent_sales = db.scalars(select(Sale).where(Sale.organization_id == org).order_by(Sale.created_at.desc()).limit(10)).all()
    return serialize({"total_products": products, "total_stock_quantity": stock, "inventory_valuation": valuation, "daily_sales": daily_sales, "monthly_sales": monthly_sales, "low_stock_products": [{"id": r.id, "name": r.name, "sku": r.sku, "quantity": r.quantity, "minimum_stock": r.minimum_stock} for r in low_stock], "recent_sales": recent_sales})
