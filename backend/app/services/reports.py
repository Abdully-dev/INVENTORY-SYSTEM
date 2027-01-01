from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from sqlalchemy import case, func, select, true
from sqlalchemy.orm import Session

from app.models.entities import (
    Expense,
    Inventory,
    Payment,
    Product,
    Purchase,
    Return,
    ReturnItem,
    Sale,
    SaleItem,
)


def sales_trend(db: Session, org_id: UUID, days: int, today_date: date | None):
    today = today_date or datetime.now(UTC).date()
    start = today - timedelta(days=days - 1)
    previous_start = start - timedelta(days=days)
    refunds = (
        select(Return.sale_id, func.sum(Return.total).label("refund_total"))
        .where(Return.organization_id == org_id)
        .group_by(Return.sale_id)
        .subquery()
    )
    rows = db.execute(
        select(
            Sale.sale_date.label("day"),
            func.sum(Sale.total - func.coalesce(refunds.c.refund_total, 0)).label("total"),
            func.count(Sale.id).label("count"),
        )
        .outerjoin(refunds, refunds.c.sale_id == Sale.id)
        .where(
            Sale.organization_id == org_id,
            Sale.status == "completed",
            Sale.sale_date >= previous_start,
            Sale.sale_date <= today,
        )
        .group_by(Sale.sale_date)
        .order_by(Sale.sale_date)
    ).all()
    current = sum((row.total for row in rows if row.day >= start), Decimal("0"))
    previous = sum((row.total for row in rows if row.day < start), Decimal("0"))
    return {
        "items": [{"date": row.day, "total": row.total, "count": row.count} for row in rows],
        "total": current,
        "previous_total": previous,
    }


def best_selling(db: Session, org_id: UUID, limit: int):
    rows = db.execute(
        select(
            Product.id,
            Product.name,
            Product.sku,
            func.sum(SaleItem.quantity).label("quantity_sold"),
            func.sum(SaleItem.line_total).label("revenue"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(
            Product.organization_id == org_id,
            Sale.organization_id == org_id,
            Sale.status == "completed",
        )
        .group_by(Product.id, Product.name, Product.sku)
        .order_by(func.sum(SaleItem.quantity).desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "product_id": row.id,
                "name": row.name,
                "sku": row.sku,
                "quantity_sold": row.quantity_sold,
                "revenue": row.revenue,
            }
            for row in rows
        ]
    }


def purchases_summary(db: Session, org_id: UUID):
    rows = db.execute(
        select(
            Purchase.status,
            func.count(Purchase.id).label("count"),
            func.coalesce(func.sum(Purchase.total), 0).label("total"),
        )
        .where(Purchase.organization_id == org_id)
        .group_by(Purchase.status)
    ).all()
    return {
        "items": [{"status": row.status, "count": row.count, "total": row.total} for row in rows]
    }


def accounting_records(
    db: Session,
    org_id: UUID,
    from_date: date | None,
    to_date: date | None,
    customer_id: UUID | None,
    product_id: UUID | None,
    offset: int,
    limit: int,
):
    stmt = select(Sale).where(Sale.organization_id == org_id, Sale.status == "completed")
    if from_date:
        stmt = stmt.where(Sale.sale_date >= from_date)
    if to_date:
        stmt = stmt.where(Sale.sale_date <= to_date)
    if customer_id:
        stmt = stmt.where(Sale.customer_id == customer_id)
    if product_id:
        stmt = stmt.where(
            Sale.id.in_(select(SaleItem.sale_id).where(SaleItem.product_id == product_id))
        )
    count = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    sales = db.scalars(stmt.order_by(Sale.created_at.desc()).offset(offset).limit(limit)).all()
    transactions = []
    for sale in sales:
        lines = db.execute(
            select(SaleItem, Product.name)
            .join(Product, Product.id == SaleItem.product_id)
            .where(SaleItem.sale_id == sale.id, Product.organization_id == org_id)
        ).all()
        gross_cogs = sum((line.quantity * line.unit_cost for line, _ in lines), Decimal("0"))
        returned_cogs = db.scalar(
            select(func.coalesce(func.sum(ReturnItem.quantity * SaleItem.unit_cost), 0))
            .join(SaleItem, SaleItem.id == ReturnItem.sale_item_id)
            .join(Return, Return.id == ReturnItem.return_id)
            .where(Return.sale_id == sale.id, ReturnItem.restocked == true())
        ) or Decimal("0")
        refund = db.scalar(
            select(func.coalesce(func.sum(Return.total), 0)).where(
                Return.sale_id == sale.id, Return.organization_id == org_id
            )
        ) or Decimal("0")
        cogs = (gross_cogs - returned_cogs).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        revenue = sale.total - refund
        transactions.append(
            {
                "id": sale.id,
                "reference": sale.reference,
                "date": sale.sale_date,
                "customer_id": sale.customer_id,
                "customer_name": sale.customer_name,
                "gross_revenue": sale.total,
                "revenue": revenue,
                "refunds": refund,
                "cogs": cogs,
                "profit": revenue - cogs,
                "items": [
                    {
                        "product_id": line.product_id,
                        "product_name": name,
                        "quantity": line.quantity,
                        "revenue": line.line_total,
                        "unit_cost": line.unit_cost,
                        "cost": (line.quantity * line.unit_cost).quantize(
                            Decimal("0.01"), rounding=ROUND_HALF_UP
                        ),
                    }
                    for line, name in lines
                ],
            }
        )
    scope_query = select(Sale.id, Sale.total).where(
        Sale.organization_id == org_id, Sale.status == "completed"
    )
    if from_date:
        scope_query = scope_query.where(Sale.sale_date >= from_date)
    if to_date:
        scope_query = scope_query.where(Sale.sale_date <= to_date)
    if customer_id:
        scope_query = scope_query.where(Sale.customer_id == customer_id)
    if product_id:
        scope_query = scope_query.where(
            Sale.id.in_(select(SaleItem.sale_id).where(SaleItem.product_id == product_id))
        )
    scope = scope_query.subquery()
    gross = db.scalar(select(func.coalesce(func.sum(scope.c.total), 0))) or Decimal("0")
    refunds = db.scalar(
        select(func.coalesce(func.sum(Return.total), 0))
        .join(scope, scope.c.id == Return.sale_id)
        .where(Return.organization_id == org_id)
    ) or Decimal("0")
    revenue = gross - refunds
    sold_cogs = db.scalar(
        select(func.coalesce(func.sum(SaleItem.quantity * SaleItem.unit_cost), 0)).join(
            scope, scope.c.id == SaleItem.sale_id
        )
    ) or Decimal("0")
    returned_cost = db.scalar(
        select(func.coalesce(func.sum(ReturnItem.quantity * SaleItem.unit_cost), 0))
        .join(SaleItem, SaleItem.id == ReturnItem.sale_item_id)
        .join(Return, Return.id == ReturnItem.return_id)
        .join(scope, scope.c.id == Return.sale_id)
        .where(Return.organization_id == org_id, ReturnItem.restocked == true())
    ) or Decimal("0")
    cogs = (sold_cogs - returned_cost).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    purchases_stmt = select(func.coalesce(func.sum(Purchase.total), 0)).where(
        Purchase.organization_id == org_id, Purchase.status != "cancelled"
    )
    if from_date:
        purchases_stmt = purchases_stmt.where(
            Purchase.created_at >= datetime.combine(from_date, datetime.min.time(), tzinfo=UTC)
        )
    if to_date:
        purchases_stmt = purchases_stmt.where(
            Purchase.created_at
            < datetime.combine(to_date + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
        )
    purchases = db.scalar(purchases_stmt) or Decimal("0")
    expense_stmt = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.organization_id == org_id
    )
    if from_date:
        expense_stmt = expense_stmt.where(Expense.incurred_on >= from_date)
    if to_date:
        expense_stmt = expense_stmt.where(Expense.incurred_on <= to_date)
    expenses = db.scalar(expense_stmt) or Decimal("0")
    cash_scope_query = select(Sale.id).where(
        Sale.organization_id == org_id, Sale.status == "completed"
    )
    if customer_id:
        cash_scope_query = cash_scope_query.where(Sale.customer_id == customer_id)
    if product_id:
        cash_scope_query = cash_scope_query.where(
            Sale.id.in_(select(SaleItem.sale_id).where(SaleItem.product_id == product_id))
        )
    cash_stmt = select(
        func.coalesce(
            func.sum(case((Payment.payment_type == "refund", -Payment.amount), else_=Payment.amount)),
            0,
        )
    ).where(Payment.organization_id == org_id, Payment.sale_id.in_(cash_scope_query))
    if from_date:
        cash_stmt = cash_stmt.where(
            Payment.created_at >= datetime.combine(from_date, datetime.min.time(), tzinfo=UTC)
        )
    if to_date:
        cash_stmt = cash_stmt.where(
            Payment.created_at
            < datetime.combine(to_date + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
        )
    cash_collected = db.scalar(cash_stmt) or Decimal("0")
    paid_by_sale = (
        select(Payment.sale_id, func.sum(Payment.amount).label("paid_total"))
        .where(Payment.organization_id == org_id, Payment.payment_type == "payment")
        .group_by(Payment.sale_id)
        .subquery()
    )
    outstanding = scope.c.total - func.coalesce(paid_by_sale.c.paid_total, 0)
    unpaid_stmt = select(
        func.coalesce(func.sum(case((outstanding > 0, outstanding), else_=0)), 0)
    ).select_from(scope.outerjoin(paid_by_sale, paid_by_sale.c.sale_id == scope.c.id))
    credit_unpaid = db.scalar(unpaid_stmt) or Decimal("0")
    valuation = db.scalar(
        select(func.coalesce(func.sum(Inventory.quantity * Product.purchase_price), 0))
        .join(Product, Product.id == Inventory.product_id)
        .where(Inventory.organization_id == org_id, Product.organization_id == org_id)
    ) or Decimal("0")
    return {
        "summary": {
            "gross_revenue": gross,
            "refunds": refunds,
            "revenue": revenue,
            "cogs": cogs,
            "gross_profit": revenue - cogs,
            "purchases": purchases,
            "operating_expenses": expenses,
            "cash_collected": cash_collected,
            "credit_unpaid": credit_unpaid,
            "net_profit": revenue - cogs - expenses,
            "stock_valuation": valuation,
        },
        "items": transactions,
        "total": count,
        "offset": offset,
        "limit": limit,
    }
