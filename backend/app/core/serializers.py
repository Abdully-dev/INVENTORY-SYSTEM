from decimal import Decimal
from typing import Any

from pydantic import BaseModel
from sqlalchemy import inspect


def serialize(value: Any) -> Any:
    """Recursively convert Decimals to strings.

    Endpoints without a response_model are passed through jsonable_encoder,
    which encodes Decimal as float (losing trailing zeros). Converting here
    first keeps the JSON contract identical to response_model endpoints:
    Decimal values are strings (e.g. "3.000", "20.00").
    """
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, BaseModel):
        return serialize(value.model_dump(mode="json"))
    if isinstance(value, dict):
        return {key: serialize(item) for key, item in value.items()}
    # SQLAlchemy Row objects expose _mapping; check before tuple handling.
    mapping = getattr(value, "_mapping", None)
    if mapping is not None:
        return {str(key): serialize(item) for key, item in mapping.items()}
    if isinstance(value, (list, tuple, set, frozenset)):
        return [serialize(item) for item in value]
    # ORM instances: serialize column attributes only (avoids relationships).
    state = getattr(value, "__dict__", None)
    if state is not None and hasattr(value, "__table__"):
        try:
            columns = [column.key for column in inspect(value).mapper.column_attrs]
        except Exception:
            columns = [key for key in state if not key.startswith("_sa_")]
        return {key: serialize(getattr(value, key, None)) for key in columns}
    return value
