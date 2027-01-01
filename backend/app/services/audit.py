from uuid import UUID

from sqlalchemy.orm import Session

from app.models.entities import AuditLog


def record_audit(
    db: Session,
    org_id: UUID,
    user_id: UUID | None,
    action: str,
    entity: str,
    entity_id: UUID | None = None,
) -> None:
    db.add(
        AuditLog(
            organization_id=org_id,
            user_id=user_id,
            action=action,
            entity_type=entity,
            entity_id=entity_id,
        )
    )
