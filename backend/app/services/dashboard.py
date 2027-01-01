from datetime import UTC, date, datetime
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from app.models.entities import (
    Expense,
    Inventory,
    Product,
    Purchase,
    Return,
    ReturnItem,
    Sale,
    SaleItem,
)


def get_summary(db: Session, org_id: UUID, today_date: date | None):
    today = today_date or datetime.now(UTC).date()
    month_start = today.replace(day=1)
    products = (
        db.scalar(
            select(func.count(Product.id)).where(
                Product.organization_id == org_id, Product.is_active == true()
            )
        )
        or 0
    )
    stock = db.scalar(
        select(func.coalesce(func.sum(Inventory.quantity), 0)).where(
            Inventory.organization_id == org_id
        )
    ) or Decimal("0")
    valuation = db.scalar(
        select(func.coalesce(func.sum(Inventory.quantity * Product.purchase_price), 0))
        .join(Product, Product.id == Inventory.product_id)
        .where(Inventory.organization_id == org_id)
    ) or Decimal("0")
    refunds_by_sale = (
        select(Return.sale_id, func.sum(Return.total).label("refund_total"))
        .where(Return.organization_id == org_id)
        .group_by(Return.sale_id)
        .subquery()
    )
    net_sale_amount = Sale.total - func.coalesce(refunds_by_sale.c.refund_total, 0)
    daily_sales = db.scalar(
        select(func.coalesce(func.sum(net_sale_amount), 0))
        .outerjoin(refunds_by_sale, refunds_by_sale.c.sale_id == Sale.id)
        .where(Sale.organization_id == org_id, Sale.status == "completed", Sale.sale_date == today)
    ) or Decimal("0")
    monthly_sales = db.scalar(
        select(func.coalesce(func.sum(net_sale_amount), 0))
        .outerjoin(refunds_by_sale, refunds_by_sale.c.sale_id == Sale.id)
        .where(
            Sale.organization_id == org_id,
            Sale.status == "completed",
            Sale.sale_date >= month_start,
            Sale.sale_date <= today,
        )
    ) or Decimal("0")
    gross_revenue = db.scalar(
        select(func.coalesce(func.sum(Sale.total), 0)).where(
            Sale.organization_id == org_id, Sale.status == "completed"
        )
    ) or Decimal("0")
    revenue = db.scalar(
        select(func.coalesce(func.sum(net_sale_amount), 0))
        .outerjoin(refunds_by_sale, refunds_by_sale.c.sale_id == Sale.id)
        .where(Sale.organization_id == org_id, Sale.status == "completed")
    ) or Decimal("0")
    sold_cogs = db.scalar(
        select(func.coalesce(func.sum(SaleItem.quantity * SaleItem.unit_cost), 0))
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.organization_id == org_id, Sale.status == "completed")
    ) or Decimal("0")
    returned_cogs = db.scalar(
        select(func.coalesce(func.sum(ReturnItem.quantity * SaleItem.unit_cost), 0))
        .join(SaleItem, SaleItem.id == ReturnItem.sale_item_id)
        .join(Return, Return.id == ReturnItem.return_id)
        .where(Return.organization_id == org_id, ReturnItem.restocked == true())
    ) or Decimal("0")
    cogs = (sold_cogs - returned_cogs).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    purchases = db.scalar(
        select(func.coalesce(func.sum(Purchase.total), 0)).where(
            Purchase.organization_id == org_id, Purchase.status != "cancelled"
        )
    ) or Decimal("0")
    expenses = db.scalar(
        select(func.coalesce(func.sum(Expense.amount), 0)).where(Expense.organization_id == org_id)
    ) or Decimal("0")
    low_stock = db.execute(
        select(
            Product.id,
            Product.name,
            Product.sku,
            func.coalesce(func.sum(Inventory.quantity), 0).label("quantity"),
            Product.minimum_stock,
        )
        .outerjoin(Inventory, Inventory.product_id == Product.id)
        .where(
            Product.organization_id == org_id,
            Product.is_active == true(),
            Product.minimum_stock > 0,
        )
        .group_by(Product.id, Product.name, Product.sku, Product.minimum_stock)
        .having(func.coalesce(func.sum(Inventory.quantity), 0) <= Product.minimum_stock)
        .limit(20)
    ).all()
    recent_sales = db.scalars(
        select(Sale)
        .where(Sale.organization_id == org_id)
        .order_by(Sale.created_at.desc())
        .limit(10)
    ).all()
    return {
        "total_products": products,
        "total_stock_quantity": stock,
        "inventory_valuation": valuation,
        "daily_sales": daily_sales,
        "monthly_sales": monthly_sales,
        "total_gross_revenue": gross_revenue,
        "total_revenue": revenue,
        "total_refunds": gross_revenue - revenue,
        "total_cogs": cogs,
        "total_purchases": purchases,
        "total_expenses": expenses,
        "net_profit": revenue - cogs - expenses,
        "low_stock_products": [
            {
                "id": r.id,
                "name": r.name,
                "sku": r.sku,
                "quantity": r.quantity,
                "minimum_stock": r.minimum_stock,
            }
            for r in low_stock
        ],
        "recent_sales": recent_sales,
    }
