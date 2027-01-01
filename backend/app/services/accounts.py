import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, or_, select, true
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    hash_password,
    new_refresh_token,
    token_digest,
    verify_password,
)
from app.core.validation import reject_null_patch
from app.models.entities import Organization, RefreshToken, StockLocation, User
from app.schemas.api import AuthOut, UserOut
from app.services.audit import record_audit

_DUMMY_PASSWORD_HASH = hash_password("invalid-login-placeholder")


def _issue_tokens(db: Session, user: User) -> tuple[AuthOut, str]:
    settings = get_settings()
    raw = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=token_digest(raw),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
        )
    )
    db.commit()
    return AuthOut(
        access_token=create_access_token(user.id, user.organization_id, user.role),
        user=UserOut.model_validate(user),
    ), raw


def register(db: Session, payload) -> tuple[AuthOut, str]:
    org = Organization(
        name=payload.organization_name,
        business_type=payload.business_type,
        country=payload.country,
        currency=payload.currency.upper(),
    )
    user = User(
        organization=org,
        email=payload.email.lower(),
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role="admin",
    )
    db.add_all([org, user])
    db.flush()
    db.add(StockLocation(organization_id=org.id, name="Main location"))
    record_audit(db, org.id, user.id, "organization.registered", "organization", org.id)
    db.flush()
    return _issue_tokens(db, user)


def login(db: Session, identifier: str, password: str) -> tuple[AuthOut, str]:
    normalized = identifier.strip().lower()
    candidates = db.scalars(
        select(User).where(
            User.is_active,
            or_(func.lower(User.email) == normalized, func.lower(User.full_name) == normalized),
        )
    ).all()
    if not candidates:
        verify_password(password, _DUMMY_PASSWORD_HASH)
        raise HTTPException(401, "Invalid email, username, or password")
    matches = [member for member in candidates if verify_password(password, member.password_hash)]
    if len(matches) != 1:
        raise HTTPException(401, "Invalid email, username, or password")
    user = matches[0]
    record_audit(db, user.organization_id, user.id, "auth.login", "user", user.id)
    return _issue_tokens(db, user)


def refresh(
    db: Session, raw_token: str, csrf_cookie: str | None, csrf_header: str | None
) -> tuple[AuthOut, str]:
    if not csrf_cookie or not secrets.compare_digest(csrf_cookie, csrf_header or ""):
        raise HTTPException(403, "CSRF validation failed")
    row = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == token_digest(raw_token))
        .with_hint(RefreshToken, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    now = datetime.now(UTC)
    if not row or row.revoked_at or row.expires_at <= now:
        if row and row.revoked_at is not None:
            db.execute(
                RefreshToken.__table__.update()
                .where(RefreshToken.user_id == row.user_id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            db.commit()
        raise HTTPException(401, "Invalid or expired refresh token")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Invalid or expired refresh token")
    row.revoked_at = now
    result, replacement_raw = _issue_tokens(db, user)
    replacement = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == token_digest(replacement_raw))
    )
    row.replaced_by_id = replacement.id if replacement else None
    db.commit()
    return result, replacement_raw


def logout(
    db: Session, refresh_token: str | None, csrf_cookie: str | None, csrf_header: str | None
) -> None:
    if not csrf_cookie or not secrets.compare_digest(csrf_cookie, csrf_header or ""):
        raise HTTPException(403, "CSRF validation failed")
    if refresh_token:
        row = db.scalar(
            select(RefreshToken).where(RefreshToken.token_hash == token_digest(refresh_token))
        )
        if row and row.revoked_at is None:
            row.revoked_at = datetime.now(UTC)
            db.commit()


def get_user(db: Session, user_id: UUID):
    return db.get(User, user_id)


def get_organization(db: Session, org_id: UUID):
    org = db.get(Organization, org_id)
    return {
        "id": org.id,
        "name": org.name,
        "business_type": org.business_type,
        "country": org.country,
        "currency": org.currency,
    }


def update_profile(db: Session, org_id: UUID, user_id: UUID, changes: dict):
    record = db.get(User, user_id)
    reject_null_patch(changes)
    if changes.get("email"):
        email = str(changes["email"]).lower()
        if db.scalar(
            select(User.id).where(
                User.organization_id == org_id, User.email == email, User.id != user_id
            )
        ):
            raise HTTPException(409, "That email is already used in this organization")
        changes["email"] = email
    for key, value in changes.items():
        setattr(record, key, value)
    record_audit(db, org_id, user_id, "user.profile_updated", "user", user_id)
    db.commit()
    db.refresh(record)
    return record


def change_password(
    db: Session, org_id: UUID, user_id: UUID, current_password: str, new_password: str
):
    record = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_hint(User, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not verify_password(current_password, record.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    record.password_hash = hash_password(new_password)
    now = datetime.now(UTC)
    db.execute(
        RefreshToken.__table__.update()
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    record_audit(db, org_id, user_id, "user.password_changed", "user", user_id)
    db.commit()


def update_organization(db: Session, org_id: UUID, user_id: UUID, changes: dict):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found")
    reject_null_patch(changes)
    for field, value in changes.items():
        setattr(org, field, value.upper() if field == "currency" and value else value)
    record_audit(db, org_id, user_id, "organization.settings_updated", "organization", org.id)
    db.commit()
    return {
        "id": org.id,
        "name": org.name,
        "business_type": org.business_type,
        "country": org.country,
        "currency": org.currency,
    }


def list_users(db: Session, org_id: UUID, offset: int, limit: int):
    stmt = (
        select(User)
        .where(User.organization_id == org_id)
        .order_by(User.created_at)
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [
            {
                "id": m.id,
                "email": m.email,
                "full_name": m.full_name,
                "role": m.role,
                "is_active": m.is_active,
            }
            for m in db.scalars(stmt).all()
        ],
        "offset": offset,
        "limit": limit,
    }


def add_user(
    db: Session, org_id: UUID, actor_id: UUID, email: str, full_name: str, password: str, role: str
):
    email = email.lower()
    if db.scalar(select(User.id).where(User.organization_id == org_id, User.email == email)):
        raise HTTPException(409, "A user with this email already belongs to the organization")
    member = User(
        organization_id=org_id,
        email=email,
        full_name=full_name,
        password_hash=hash_password(password),
        role=role,
    )
    db.add(member)
    db.flush()
    record_audit(db, org_id, actor_id, "user.created", "user", member.id)
    db.commit()
    return {
        "id": member.id,
        "email": member.email,
        "full_name": member.full_name,
        "role": member.role,
        "is_active": member.is_active,
    }


def update_user(db: Session, org_id: UUID, actor_id: UUID, member_id: UUID, changes: dict):
    member = db.scalar(
        select(User)
        .where(User.id == member_id, User.organization_id == org_id)
        .with_hint(User, "WITH (UPDLOCK, ROWLOCK)", dialect_name="mssql")
    )
    if not member:
        raise HTTPException(404, "User not found")
    reject_null_patch(changes)
    if member.id == actor_id and changes.get("is_active") is False:
        raise HTTPException(409, "An administrator cannot deactivate their own account")
    if member.id == actor_id and "role" in changes and changes["role"] != member.role:
        raise HTTPException(409, "An administrator cannot change their own role")
    demoting_admin = (
        member.role == "admin"
        and member.is_active
        and (
            ("role" in changes and changes["role"] != "admin") or changes.get("is_active") is False
        )
    )
    if demoting_admin:
        remaining = (
            db.scalar(
                select(func.count(User.id)).where(
                    User.organization_id == org_id,
                    User.role == "admin",
                    User.is_active == true(),
                    User.id != member.id,
                )
            )
            or 0
        )
        if remaining < 1:
            raise HTTPException(
                409, "The organization must retain at least one active administrator"
            )
    for key, value in changes.items():
        setattr(member, key, value)
    record_audit(db, org_id, actor_id, "user.updated", "user", member.id)
    db.commit()
    return {
        "id": member.id,
        "email": member.email,
        "full_name": member.full_name,
        "role": member.role,
        "is_active": member.is_active,
    }
