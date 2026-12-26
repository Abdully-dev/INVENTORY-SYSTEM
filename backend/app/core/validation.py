from typing import Any

from fastapi import HTTPException


def reject_null_patch(changes: dict[str, Any], *, nullable: tuple[str, ...] = ()) -> None:
    """Reject explicitly-nulled non-nullable PATCH fields with 422.

    PATCH schemas type most fields as ``T | None`` (so they can be omitted),
    but setting them to None would violate NOT NULL columns.
    """
    for field, value in changes.items():
        if value is None and field not in nullable:
            raise HTTPException(422, f"{field} must not be null")
