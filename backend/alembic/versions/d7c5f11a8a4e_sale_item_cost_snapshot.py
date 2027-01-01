"""Store the product cost captured when each sale line is recorded.

Revision ID: d7c5f11a8a4e
Revises: 2c26d52be0b8
Create Date: 2026-12-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d7c5f11a8a4e"
down_revision: Union[str, Sequence[str], None] = "2c26d52be0b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("sales", sa.Column("sale_date", sa.Date(), nullable=True))
    op.execute("UPDATE sales SET sale_date = CAST(created_at AS DATE) WHERE sale_date IS NULL")
    op.alter_column("sales", "sale_date", existing_type=sa.Date(), nullable=False)
    op.add_column("sale_items", sa.Column("unit_cost", sa.Numeric(14, 2), nullable=True))
    # Existing rows can only be backfilled from the current product cost.
    op.execute("UPDATE si SET unit_cost = p.purchase_price FROM sale_items AS si INNER JOIN products AS p ON p.id = si.product_id")
    op.alter_column("sale_items", "unit_cost", existing_type=sa.Numeric(14, 2), nullable=False)
    op.create_table(
        "expenses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=True),
        sa.Column("description", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=80), nullable=False),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("incurred_on", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="NO ACTION"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="NO ACTION"),
        sa.CheckConstraint("amount > 0", name="ck_expenses_positive"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_expenses_org_date", "expenses", ["organization_id", "incurred_on"], unique=False)
    op.create_index(op.f("ix_expenses_organization_id"), "expenses", ["organization_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_expenses_organization_id"), table_name="expenses")
    op.drop_index("ix_expenses_org_date", table_name="expenses")
    op.drop_table("expenses")
    op.drop_column("sale_items", "unit_cost")
    op.drop_column("sales", "sale_date")
