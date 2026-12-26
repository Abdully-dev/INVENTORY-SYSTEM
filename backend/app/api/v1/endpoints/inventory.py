from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.database import get_db
from app.core.permissions import require_roles
from app.core.serializers import serialize
from app.models.entities import Inventory, StockLocation, StockMovement
from app.schemas.api import StockAdjustIn, StockLocationCreate, StockLocationOut, StockTransferIn
from app.services.audit import record_audit
from app.services.inventory import change_stock

router = APIRouter(tags=["inventory"])


@router.get("/stock-locations", response_model=list[StockLocationOut])
def list_locations(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(StockLocation).where(StockLocation.organization_id == user.organization_id, StockLocation.is_active == true()).order_by(StockLocation.name)).all()


@router.post("/stock-locations", response_model=StockLocationOut, status_code=201)
def create_location(payload: StockLocationCreate, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    location = StockLocation(organization_id=user.organization_id, **payload.model_dump())
    db.add(location)
    db.flush()
    record_audit(db, user.organization_id, user.id, "stock_location.created", "stock_location", location.id)
    db.commit()
    db.refresh(location)
    return location


@router.get("/inventory")
def inventory_balances(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Inventory).where(Inventory.organization_id == user.organization_id)).all()
    return serialize({"items": rows})


@router.post("/inventory/adjustments", status_code=201)
def adjust_stock(payload: StockAdjustIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    balance = change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=payload.product_id, location_id=payload.location_id, delta=payload.quantity_delta, movement_type="adjustment", note=payload.note)
    record_audit(db, user.organization_id, user.id, "inventory.adjusted", "inventory", balance.id)
    db.commit()
    return serialize({"product_id": balance.product_id, "location_id": balance.location_id, "quantity": balance.quantity})


@router.post("/inventory/transfers", status_code=201)
def transfer_stock(payload: StockTransferIn, user: CurrentUser = Depends(require_roles("admin", "manager")), db: Session = Depends(get_db)):
    if payload.source_location_id == payload.destination_location_id:
        raise HTTPException(422, "Source and destination locations must differ")
    change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=payload.product_id, location_id=payload.source_location_id, delta=-payload.quantity, movement_type="transfer_out")
    destination = change_stock(db, org_id=user.organization_id, user_id=user.id, product_id=payload.product_id, location_id=payload.destination_location_id, delta=payload.quantity, movement_type="transfer_in")
    record_audit(db, user.organization_id, user.id, "inventory.transferred", "inventory", destination.id)
    db.commit()
    return serialize({"product_id": destination.product_id, "quantity": destination.quantity})


@router.get("/stock-movements")
def stock_movements(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200), user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(StockMovement).where(StockMovement.organization_id == user.organization_id).order_by(StockMovement.created_at.desc()).offset(offset).limit(limit)
    return serialize({"items": db.scalars(stmt).all(), "offset": offset, "limit": limit})
