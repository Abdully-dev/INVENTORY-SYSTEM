from fastapi import Depends

from app.api.dependencies import CurrentUser, get_current_user
from app.core.exceptions import forbidden


def require_roles(*roles: str):
    def dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise forbidden()
        return user
    return dependency
