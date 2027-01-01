import secrets

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.schemas.api import AuthOut, LoginIn, PasswordChange, ProfileUpdate, RegisterIn, UserOut
from app.services.accounts import change_password as service_change_password
from app.services.accounts import get_organization as service_get_organization
from app.services.accounts import get_user as service_get_user
from app.services.accounts import login as service_login
from app.services.accounts import logout as service_logout
from app.services.accounts import refresh as service_refresh
from app.services.accounts import register as service_register
from app.services.accounts import update_profile as service_update_profile

router = APIRouter(prefix="/auth", tags=["authentication"])

# for the safe measures of token in the browser
def set_refresh_cookies(response: Response, raw: str) -> None:
    settings = get_settings()
    csrf = secrets.token_urlsafe(24)
    response.set_cookie(
        "refresh_token",
        raw,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.refresh_token_days * 86400,
        path="/api/v1/auth",
    )
    # Path="/" so the SPA (served from /) can read document.cookie and echo it back.
    response.set_cookie(
        "csrf_token",
        csrf,
        httponly=False,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.refresh_token_days * 86400,
        path="/",
    )


@router.post("/register", response_model=AuthOut, status_code=201)
def register(payload: RegisterIn, response: Response, db: Session = Depends(get_db)):
    result, raw = service_register(db, payload)
    set_refresh_cookies(response, raw)
    return result


@router.post("/login", response_model=AuthOut)
def login(payload: LoginIn, response: Response, db: Session = Depends(get_db)):
    result, raw = service_login(db, payload.identifier, payload.password)
    set_refresh_cookies(response, raw)
    return result


@router.post("/refresh", response_model=AuthOut)
def refresh(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None),
    csrf_token: str | None = Cookie(default=None),
    x_csrf_token: str | None = Header(default=None),
):
    if not refresh_token:
        raise HTTPException(403, "CSRF validation failed")
    result, raw = service_refresh(db, refresh_token, csrf_token, x_csrf_token)
    set_refresh_cookies(response, raw)
    return result


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None),
    csrf_token: str | None = Cookie(default=None),
    x_csrf_token: str | None = Header(default=None),
):
    service_logout(db, refresh_token, csrf_token, x_csrf_token)
    response.delete_cookie(
        "refresh_token",
        path="/api/v1/auth",
        httponly=True,
        samesite="lax",
        secure=get_settings().cookie_secure,
    )
    response.delete_cookie(
        "csrf_token", path="/", samesite="lax", secure=get_settings().cookie_secure
    )


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return service_get_user(db, user.id)


@router.get("/organization")
def organization(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return service_get_organization(db, user.organization_id)

@router.patch("/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service_update_profile(
        db, user.organization_id, user.id, payload.model_dump(exclude_unset=True)
    )


@router.post("/password", status_code=204)
def change_password(
    payload: PasswordChange,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service_change_password(
        db, user.organization_id, user.id, payload.current_password, payload.new_password
    )
