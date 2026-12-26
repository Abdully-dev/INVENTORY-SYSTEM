from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select, true
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.entities import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    organization_id: UUID
    role: str
    email: str


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> CurrentUser:
    try:
        claims = decode_access_token(token)
        if claims.get("typ") != "access":
            raise ValueError("Wrong token type")
        user_id, org_id = UUID(claims["sub"]), UUID(claims["org"])
    except (jwt.PyJWTError, ValueError, KeyError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid or expired access token") from None
    user = db.scalar(select(User).where(User.id == user_id, User.organization_id == org_id, User.is_active == true()))
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired access token")
    return CurrentUser(user.id, user.organization_id, user.role, user.email)

