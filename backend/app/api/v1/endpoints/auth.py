import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.dependencies import CurrentUser, get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, new_refresh_token, token_digest, verify_password
from app.core.validation import reject_null_patch
from app.models.entities import Organization, RefreshToken, StockLocation, User
from app.schemas.api import AuthOut, LoginIn, RegisterIn, UserOut
from app.services.audit import record_audit

router = APIRouter(prefix="/auth", tags=["authentication"])

# Precomputed once so unknown-user logins don't pay a fresh Argon2 hash each time.
_DUMMY_PASSWORD_HASH = hash_password("invalid-login-placeholder")


def set_refresh_cookies(response: Response, raw: str) -> None:
    settings = get_settings()
    csrf = secrets.token_urlsafe(24)
    response.set_cookie("refresh_token", raw, httponly=True, secure=settings.cookie_secure, samesite="lax", max_age=settings.refresh_token_days * 86400, path="/api/v1/auth")
    # Path="/" so the SPA (served from /) can read document.cookie and echo it back.
    response.set_cookie("csrf_token", csrf, httponly=False, secure=settings.cookie_secure, samesite="lax", max_age=settings.refresh_token_days * 86400, path="/")


def issue_tokens(response: Response, db: Session, user: User) -> AuthOut:
    settings = get_settings()
    raw = new_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=token_digest(raw), expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days)))
    db.commit()
    set_refresh_cookies(response, raw)
    return AuthOut(access_token=create_access_token(user.id, user.organization_id, user.role), user=UserOut.model_validate(user))


@router.post("/register", response_model=AuthOut, status_code=201)
def register(payload: RegisterIn, response: Response, db: Session = Depends(get_db)):
    org = Organization(name=payload.organization_name, business_type=payload.business_type, country=payload.country, currency=payload.currency.upper())
    user = User(organization=org, email=payload.email.lower(), full_name=payload.full_name, password_hash=hash_password(payload.password), role="admin")
    db.add_all([org, user])
    db.flush()
    db.add(StockLocation(organization_id=org.id, name="Main location"))
    record_audit(db, org.id, user.id, "organization.registered", "organization", org.id)
    db.flush()
    return issue_tokens(response, db, user)


@router.post("/login", response_model=AuthOut)
def login(payload: LoginIn, response: Response, db: Session = Depends(get_db)):
    identifier = payload.identifier.strip().lower()
    candidates = db.scalars(select(User).where(
        User.is_active.is_(True),
        or_(func.lower(User.email) == identifier, func.lower(User.full_name) == identifier),
    )).all()
    # Match by the supplied credentials without exposing organization IDs. If
    # duplicate names exist, the password must identify exactly one account.
    if not candidates:
        verify_password(payload.password, _DUMMY_PASSWORD_HASH)
        raise HTTPException(401, "Invalid email, username, or password")
    matches = [user for user in candidates if verify_password(payload.password, user.password_hash)]
    if len(matches) != 1:
        raise HTTPException(401, "Invalid email, username, or password")
    user = matches[0]
    record_audit(db, user.organization_id, user.id, "auth.login", "user", user.id)
    return issue_tokens(response, db, user)


@router.post("/refresh", response_model=AuthOut)
def refresh(response: Response, db: Session = Depends(get_db), refresh_token: str | None = Cookie(default=None), csrf_token: str | None = Cookie(default=None), x_csrf_token: str | None = Header(default=None)):
    if not refresh_token or not csrf_token or not secrets.compare_digest(csrf_token, x_csrf_token or ""):
        raise HTTPException(403, "CSRF validation failed")
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_digest(refresh_token)).with_hint(RefreshToken, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    now = datetime.now(UTC)
    if not row or row.revoked_at or row.expires_at <= now:
        if row and row.revoked_at is not None:
            db.execute(RefreshToken.__table__.update().where(RefreshToken.user_id == row.user_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now))
            db.commit()
        raise HTTPException(401, "Invalid or expired refresh token")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Invalid or expired refresh token")
    row.revoked_at = now
    result = issue_tokens(response, db, user)
    replacement = db.scalar(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).order_by(RefreshToken.created_at.desc()))
    row.replaced_by_id = replacement.id if replacement else None
    db.commit()
    return result


@router.post("/logout", status_code=204)
def logout(response: Response, db: Session = Depends(get_db), refresh_token: str | None = Cookie(default=None), csrf_token: str | None = Cookie(default=None), x_csrf_token: str | None = Header(default=None)):
    if not csrf_token or not secrets.compare_digest(csrf_token, x_csrf_token or ""):
        raise HTTPException(403, "CSRF validation failed")
    if refresh_token:
        row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_digest(refresh_token)))
        if row and row.revoked_at is None:
            row.revoked_at = datetime.now(UTC)
            db.commit()
    response.delete_cookie("refresh_token", path="/api/v1/auth", httponly=True, samesite="lax", secure=get_settings().cookie_secure)
    response.delete_cookie("csrf_token", path="/", samesite="lax", secure=get_settings().cookie_secure)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.get(User, user.id)


@router.get("/organization")
def organization(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    org = db.get(Organization, user.organization_id)
    return {"id": org.id, "name": org.name, "business_type": org.business_type, "country": org.country, "currency": org.currency}


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


@router.patch("/profile", response_model=UserOut)
def update_profile(payload: ProfileUpdate, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.get(User, user.id)
    changes = payload.model_dump(exclude_unset=True)
    reject_null_patch(changes)
    if changes.get("email"):
        new_email = str(changes["email"]).lower()
        if db.scalar(select(User.id).where(User.organization_id == user.organization_id, User.email == new_email, User.id != user.id)):
            raise HTTPException(409, "That email is already used in this organization")
        changes["email"] = new_email
    for key, value in changes.items():
        setattr(record, key, value)
    record_audit(db, user.organization_id, user.id, "user.profile_updated", "user", user.id)
    db.commit()
    db.refresh(record)
    return record


@router.post("/password", status_code=204)
def change_password(payload: PasswordChange, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.scalar(select(User).where(User.id == user.id).with_hint(User, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql"))
    if not verify_password(payload.current_password, record.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    record.password_hash = hash_password(payload.new_password)
    now = datetime.now(UTC)
    db.execute(RefreshToken.__table__.update().where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now))
    record_audit(db, user.organization_id, user.id, "user.password_changed", "user", user.id)
    db.commit()
