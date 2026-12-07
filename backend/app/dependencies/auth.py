from typing import Optional
import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.exceptions import AppException
from app.core.security import decode_token
from app.models.auth import User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def _load_user_with_roles(db: Session, user_id: int) -> Optional[User]:
    stmt = (
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.collector_profile),
            selectinload(User.wallet),
        )
        .where(User.id == user_id)
    )
    return db.execute(stmt).scalar_one_or_none()


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise AppException("Authentication required", status_code=status.HTTP_401_UNAUTHORIZED)
    try:
        payload = decode_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise AppException("Invalid or expired token", status_code=status.HTTP_401_UNAUTHORIZED) from exc

    if payload.get("type") != "access":
        raise AppException("Invalid token type", status_code=status.HTTP_401_UNAUTHORIZED)

    user_id = int(payload["sub"])
    user = _load_user_with_roles(db, user_id)
    if not user:
        raise AppException("User not found", status_code=status.HTTP_401_UNAUTHORIZED)
    if user.status == "locked":
        raise AppException("Account is locked", status_code=status.HTTP_403_FORBIDDEN)
    if user.status != "active":
        raise AppException("Account is not active", status_code=status.HTTP_403_FORBIDDEN)
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("type") != "access":
            return None
        user = _load_user_with_roles(db, int(payload["sub"]))
        if user and user.status == "active":
            return user
    except (jwt.PyJWTError, ValueError):
        return None
    return None


def require_roles(*allowed_roles: str):
    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if not any(role in current_user.role_names for role in allowed_roles):
            raise AppException(
                "You do not have permission to perform this action",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency


def require_verified_collector(current_user: User = Depends(get_current_user)) -> User:
    if "COLLECTOR" not in current_user.role_names:
        raise AppException("Collector role required", status_code=status.HTTP_403_FORBIDDEN)
    if not current_user.collector_profile or current_user.collector_profile.verification_status != "VERIFIED":
        raise AppException(
            "Collector account must be verified by Admin before performing this action",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return current_user
