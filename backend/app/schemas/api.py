from decimal import Decimal
from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, StringConstraints, field_validator
from typing import Annotated


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterIn(BaseModel):
    organization_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
    business_type: str = Field(default="Retail", max_length=80)
    country: str = Field(default="Tanzania", max_length=80)
    currency: str = Field(default="TZS", min_length=3, max_length=3)
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
    email: EmailStr = Field(max_length=254)
    password: Annotated[str, StringConstraints(min_length=8, max_length=100)]


class LoginIn(BaseModel):
    identifier: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)]
    password: str = Field(min_length=1, max_length=128)


class UserOut(ORMModel):
    id: UUID
    organization_id: UUID
    email: EmailStr = Field(max_length=254)
    full_name: str
    role: str
    is_active: bool


class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    sku: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=5000)
    category_id: UUID | None = None
    barcode: str | None = Field(default=None, max_length=80)
    image_url: HttpUrl | None = Field(default=None, max_length=500)
    purchase_price: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    selling_price: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    minimum_stock: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=3)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=180)
    sku: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=5000)
    category_id: UUID | None = None
    barcode: str | None = Field(default=None, max_length=80)
    image_url: HttpUrl | None = Field(default=None, max_length=500)
    purchase_price: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    selling_price: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    minimum_stock: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=3)
    is_active: bool | None = None


class ProductOut(ORMModel):
    id: UUID
    organization_id: UUID
    name: str
    sku: str
    description: str | None
    category_id: UUID | None
    barcode: str | None
    image_url: str | None
    purchase_price: Decimal
    selling_price: Decimal
    minimum_stock: Decimal
    is_active: bool


class StockLocationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    address: str | None = Field(default=None, max_length=300)


class StockLocationOut(ORMModel):
    id: UUID
    organization_id: UUID
    name: str
    address: str | None
    is_active: bool


class StockAdjustIn(BaseModel):
    product_id: UUID
    location_id: UUID
    quantity_delta: Decimal = Field(max_digits=14, decimal_places=3)
    note: str = Field(min_length=3, max_length=500)

    @field_validator("quantity_delta")
    @classmethod
    def delta_must_not_be_zero(cls, value: Decimal) -> Decimal:
        if value == 0:
            raise ValueError("quantity_delta must not be zero")
        return value


class StockTransferIn(BaseModel):
    product_id: UUID
    source_location_id: UUID
    destination_location_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=14, decimal_places=3)


class StockOut(BaseModel):
    product_id: UUID
    location_id: UUID
    quantity: Decimal


class SaleLineIn(BaseModel):
    product_id: UUID
    location_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=14, decimal_places=3)


class SaleCreate(BaseModel):
    sale_date: date | None = None
    customer_name: str | None = Field(default=None, max_length=160)
    customer_id: UUID | None = None
    discount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    tax: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    payment_amount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    payment_method: str | None = Field(default=None, max_length=30)
    idempotency_key: str = Field(min_length=8, max_length=100)
    items: list[SaleLineIn] = Field(min_length=1, max_length=100)


class SaleOut(BaseModel):
    id: UUID
    reference: str
    status: str
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal


class PurchaseLineIn(BaseModel):
    product_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=14, decimal_places=3)
    unit_cost: Decimal = Field(ge=0, max_digits=14, decimal_places=2)


class PurchaseCreate(BaseModel):
    supplier_id: UUID | None = None
    supplier_name: str | None = Field(default=None, max_length=160)
    items: list[PurchaseLineIn] = Field(min_length=1, max_length=100)


class ReceiveLineIn(BaseModel):
    purchase_item_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=14, decimal_places=3)
    location_id: UUID


class ReceivePurchaseIn(BaseModel):
    items: list[ReceiveLineIn] = Field(min_length=1, max_length=100)


class ReturnLineIn(BaseModel):
    sale_item_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=14, decimal_places=3)
    restock: bool = True


class SaleReturnIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)
    refund_method: str = Field(min_length=2, max_length=30)
    items: list[ReturnLineIn] = Field(min_length=1, max_length=100)


class PaymentIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    method: str = Field(min_length=2, max_length=30)
    reference: str | None = Field(default=None, max_length=100)


class ExpenseCreate(BaseModel):
    description: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=80)
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    incurred_on: date




class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)

