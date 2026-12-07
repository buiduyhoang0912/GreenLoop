from typing import Optional
from fastapi import APIRouter, Depends, File, Header, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserUpdateRequest,
)
from app.schemas.common import ok
from app.services import auth_service
from app.services.storage_service import save_uploaded_image, save_uploaded_media

router = APIRouter(tags=["Authentication & Users"])


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return ok(auth_service.register_user(db, payload), "Account registered successfully")


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return ok(auth_service.login_user(db, payload), "Login successful")


@router.post("/auth/refresh")
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    return ok(auth_service.refresh_tokens(db, payload.refresh_token), "Token refreshed")


@router.post("/auth/logout")
def logout(
    payload: Optional[LogoutRequest] = None,
    authorization: Optional[str] = Header(default=None),
):
    access_token = None
    if authorization and authorization.lower().startswith("bearer "):
        access_token = authorization.split(" ", 1)[1].strip()
    refresh_token = payload.refresh_token if payload else None
    auth_service.logout_user(access_token, refresh_token)
    return ok(None, "Logged out successfully")


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    return ok(auth_service.create_password_reset(db, payload), "Reset request processed")


@router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    auth_service.reset_password(db, payload)
    return ok(None, "Password has been reset")


@router.get("/users/me")
def get_me(current_user: User = Depends(get_current_user)):
    return ok(auth_service.serialize_user(current_user))


@router.patch("/users/me")
def update_me(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ok(auth_service.update_profile(db, current_user, payload), "Profile updated")


@router.post("/users/me/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.change_password(db, current_user, payload)
    return ok(None, "Đổi mật khẩu thành công")


@router.post("/uploads/image", status_code=status.HTTP_201_CREATED)
async def upload_image(
    image: UploadFile = File(...),
    _: User = Depends(get_current_user),
):
    url, _, _ = await save_uploaded_image(image, subdir="general")
    return ok({"image_url": url}, "Image uploaded")


@router.post("/uploads/media", status_code=status.HTTP_201_CREATED)
async def upload_media(
    file: UploadFile = File(...),
    _: User = Depends(get_current_user),
):
    result = await save_uploaded_media(file, subdir="community")
    return ok(result, "Media uploaded")
