from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.schemas.api import StockAdjustIn, StockLocationCreate, StockLocationOut, StockTransferIn
from app.services.inventory import adjust_stock as service_adjust_stock
from app.services.inventory import list_balances as service_list_balances
from app.services.inventory import list_movements as service_list_movements
from app.services.inventory import transfer_stock as service_transfer_stock
from app.services.operations import create_location as service_create_location
from app.services.operations import list_locations as service_list_locations

router = APIRouter(tags=["inventory"])


@router.get("/stock-locations", response_model=list[StockLocationOut])
def list_locations(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return service_list_locations(db, user.organization_id)


@router.post("/stock-locations", response_model=StockLocationOut, status_code=201)
def create_location(
    payload: StockLocationCreate,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    return service_create_location(db, user.organization_id, user.id, payload.model_dump())


@router.get("/inventory")
def inventory_balances(
    user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
):
    return serialize({"items": service_list_balances(db, user.organization_id)})


@router.post("/inventory/adjustments", status_code=201)
def adjust_stock(
    payload: StockAdjustIn,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    balance = service_adjust_stock(
        db,
        org_id=user.organization_id,
        user_id=user.id,
        product_id=payload.product_id,
        location_id=payload.location_id,
        delta=payload.quantity_delta,
        note=payload.note,
    )
    return serialize(
        {
            "product_id": balance.product_id,
            "location_id": balance.location_id,
            "quantity": balance.quantity,
        }
    )


@router.post("/inventory/transfers", status_code=201)
def transfer_stock(
    payload: StockTransferIn,
    user: CurrentUser = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    destination = service_transfer_stock(
        db,
        org_id=user.organization_id,
        user_id=user.id,
        product_id=payload.product_id,
        source_location_id=payload.source_location_id,
        destination_location_id=payload.destination_location_id,
        quantity=payload.quantity,
    )
    return serialize({"product_id": destination.product_id, "quantity": destination.quantity})


@router.get("/stock-movements")
def stock_movements(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return serialize(
        {
            "items": service_list_movements(db, user.organization_id, offset, limit),
            "offset": offset,
            "limit": limit,
        }
    )
