from fastapi import APIRouter

from app.api.v1.endpoints import auth, categories, customers, dashboard, expenses, inventory, products, purchases, reports, returns, sales, settings, suppliers, users

router = APIRouter()
for module in (auth, categories, customers, dashboard, expenses, inventory, products, purchases, reports, returns, sales, settings, suppliers, users):
    router.include_router(module.router)
