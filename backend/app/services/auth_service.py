from datetime import timedelta, timezone
import secrets
import jwt
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.core.security import (
    create_access_token,
    create_refresh_token,
    create_reset_token,
    decode_token,
    hash_password,
    revoke_token,
    verify_password,
)
from app.models.auth import CollectorProfile, PasswordResetOTP, Role, User, UserRole
from app.models.base import utcnow
from app.models.chat import Notification
from app.models.wallet import Wallet
from app.schemas.auth import (
    ChangePasswordRequest,
    CollectorProfileOut,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserOut,
    UserUpdateRequest,
)
from app.services.otp_delivery_service import (
    mask_destination,
    normalize_phone,
    send_otp_via_email,
    send_otp_via_sms,
)


def serialize_user(user: User) -> dict:
    cp = (
        CollectorProfileOut.model_validate(user.collector_profile).model_dump()
        if user.collector_profile
        else None
    )
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        avatar_url=user.avatar_url,
        status=user.status,
        roles=user.role_names,
        collector_profile=cp,
        created_at=user.created_at,
    ).model_dump()


def _get_full_user(db: Session, user_id: int) -> User:
    stmt = (
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.collector_profile),
        )
        .where(User.id == user_id)
    )
    user = db.execute(stmt).scalar_one_or_none()
    if not user:
        raise AppException("User not found", status_code=status.HTTP_404_NOT_FOUND)
    return user


def register_user(db: Session, payload: RegisterRequest) -> dict:
    existing = db.execute(select(User).where(User.email == payload.email.lower())).scalar_one_or_none()
    if existing:
        raise AppException(
            "Email is already registered",
            status_code=status.HTTP_409_CONFLICT,
            errors=[{"field": "email", "message": "Email already exists"}],
        )

    role_user = db.execute(select(Role).where(Role.name == "USER")).scalar_one_or_none()
    if not role_user:
        role_user = Role(name="USER")
        db.add(role_user)
        db.flush()

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        phone=payload.phone,
        status="active",
    )
    db.add(user)
    db.flush()

    db.add(UserRole(user_id=user.id, role_id=role_user.id))

    if payload.role == "COLLECTOR":
        role_collector = db.execute(select(Role).where(Role.name == "COLLECTOR")).scalar_one_or_none()
        if not role_collector:
            role_collector = Role(name="COLLECTOR")
            db.add(role_collector)
            db.flush()
        db.add(UserRole(user_id=user.id, role_id=role_collector.id))
        db.add(
            CollectorProfile(
                user_id=user.id,
                organization_name=payload.organization_name or payload.full_name,
                business_license=payload.business_license,
                description=payload.description,
                verification_status="PENDING",
            )
        )

    db.add(Wallet(user_id=user.id, balance=0))
    db.add(
        Notification(
            user_id=user.id,
            type="SYSTEM",
            title="Chào mừng đến với GreenLoop!",
            content="Tài khoản của bạn đã sẵn sàng. Hãy quét rác bằng AI hoặc tìm điểm thu gom gần nhất để tích Xu Xanh.",
            reference_type="USER",
            reference_id=user.id,
        )
    )
    db.commit()

    full_user = _get_full_user(db, user.id)
    access_token = create_access_token(full_user.id, full_user.role_names)
    refresh_token = create_refresh_token(full_user.id)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user(full_user),
    }


def login_user(db: Session, payload: LoginRequest) -> dict:
    user = db.execute(
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.collector_profile),
        )
        .where(User.email == payload.email.lower())
    ).scalar_one_or_none()

    if not user or not verify_password(payload.password, user.password_hash):
        raise AppException("Invalid email or password", status_code=status.HTTP_401_UNAUTHORIZED)
    if user.status == "locked":
        raise AppException("Your account has been locked", status_code=status.HTTP_403_FORBIDDEN)

    access_token = create_access_token(user.id, user.role_names)
    refresh_token = create_refresh_token(user.id)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


def refresh_tokens(db: Session, refresh_token: str) -> dict:
    try:
        payload = decode_token(refresh_token)
    except jwt.PyJWTError as exc:
        raise AppException("Invalid or expired refresh token", status_code=status.HTTP_401_UNAUTHORIZED) from exc
    if payload.get("type") != "refresh":
        raise AppException("Invalid token type", status_code=status.HTTP_401_UNAUTHORIZED)

    user = _get_full_user(db, int(payload["sub"]))
    if user.status != "active":
        raise AppException("Account is not active", status_code=status.HTTP_403_FORBIDDEN)

    revoke_token(refresh_token)
    return {
        "access_token": create_access_token(user.id, user.role_names),
        "refresh_token": create_refresh_token(user.id),
        "token_type": "bearer",
        "user": serialize_user(user),
    }


def logout_user(access_token: str | None, refresh_token: str | None) -> None:
    if access_token:
        revoke_token(access_token)
    if refresh_token:
        revoke_token(refresh_token)


def _find_user_by_channel(db: Session, channel: str, target: str) -> User | None:
    if channel == "EMAIL":
        return db.execute(select(User).where(User.email == target.strip().lower())).scalar_one_or_none()
    norm_target = normalize_phone(target)
    if not norm_target:
        return None
    users = db.execute(select(User).where(User.phone.is_not(None))).scalars().all()
    for candidate in users:
        if normalize_phone(candidate.phone) == norm_target:
            return candidate
    return None


def create_password_reset(db: Session, payload: ForgotPasswordRequest) -> dict:
    channel = payload.channel
    raw_target = payload.email if channel == "EMAIL" else payload.phone
    if not raw_target:
        raw_target = payload.identifier or payload.email or payload.phone
    if not raw_target or not raw_target.strip():
        raise AppException(
            "Vui lòng nhập email hoặc số điện thoại để khôi phục mật khẩu",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    user = _find_user_by_channel(db, channel, raw_target)
    if not user:
        return {
            "message": "Không tìm thấy tài khoản phù hợp",
            "channel": channel,
            "masked_destination": None,
            "sent": False,
            "delivery_mode": None,
            "preview_otp": None,
            "reset_token": None,
            "expires_in_minutes": 10,
        }

    # Invalidate older unused OTPs for the same user & channel
    old_otps = db.execute(
        select(PasswordResetOTP).where(
            PasswordResetOTP.user_id == user.id,
            PasswordResetOTP.channel == channel,
            PasswordResetOTP.is_used.is_(False),
        )
    ).scalars().all()
    for item in old_otps:
        item.is_used = True

    destination = user.email if channel == "EMAIL" else (user.phone or normalize_phone(raw_target))
    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    otp_record = PasswordResetOTP(
        user_id=user.id,
        channel=channel,
        destination=destination,
        otp_code=otp_code,
        expires_at=utcnow() + timedelta(minutes=10),
    )
    db.add(otp_record)
    db.commit()

    if channel == "EMAIL":
        delivery = send_otp_via_email(user.email, user.full_name, otp_code)
    else:
        delivery = send_otp_via_sms(destination, user.full_name, otp_code)

    reset_token = None
    if delivery["delivery_mode"] == "dev_preview":
        reset_token = create_reset_token(user.id)

    return {
        "message": "Mã OTP đặt lại mật khẩu đã được tạo",
        "channel": channel,
        "masked_destination": mask_destination(channel, destination),
        "sent": delivery["sent"],
        "delivery_mode": delivery["delivery_mode"],
        "preview_otp": delivery["preview_otp"],
        "reset_token": reset_token,
        "expires_in_minutes": 10,
    }


def reset_password(db: Session, payload: ResetPasswordRequest) -> None:
    user: User | None = None
    if payload.otp_code:
        if not payload.identifier or not payload.identifier.strip():
            raise AppException(
                "Vui lòng nhập email hoặc số điện thoại gắn với mã OTP",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        inferred_channel = payload.channel or ("EMAIL" if "@" in payload.identifier else "PHONE")
        user = _find_user_by_channel(db, inferred_channel, payload.identifier)
        if not user:
            raise AppException("Mã OTP không hợp lệ hoặc tài khoản không tồn tại", status_code=status.HTTP_400_BAD_REQUEST)

        otp_record = db.execute(
            select(PasswordResetOTP)
            .where(
                PasswordResetOTP.user_id == user.id,
                PasswordResetOTP.channel == inferred_channel,
                PasswordResetOTP.is_used.is_(False),
            )
            .order_by(PasswordResetOTP.id.desc())
        ).scalars().first()
        if not otp_record:
            raise AppException("Không có mã OTP còn hiệu lực. Vui lòng yêu cầu mã mới.", status_code=status.HTTP_400_BAD_REQUEST)

        exp = otp_record.expires_at if otp_record.expires_at.tzinfo else otp_record.expires_at.replace(tzinfo=timezone.utc)
        if exp < utcnow():
            otp_record.is_used = True
            db.commit()
            raise AppException("Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.", status_code=status.HTTP_400_BAD_REQUEST)

        if otp_record.attempts >= 5:
            otp_record.is_used = True
            db.commit()
            raise AppException("Bạn đã nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới.", status_code=status.HTTP_400_BAD_REQUEST)

        if otp_record.otp_code != payload.otp_code.strip():
            otp_record.attempts += 1
            db.commit()
            raise AppException("Mã OTP không chính xác.", status_code=status.HTTP_400_BAD_REQUEST)

        otp_record.is_used = True
    elif payload.reset_token:
        try:
            claims = decode_token(payload.reset_token)
        except jwt.PyJWTError as exc:
            raise AppException("Invalid or expired reset token", status_code=status.HTTP_400_BAD_REQUEST) from exc
        if claims.get("type") != "reset":
            raise AppException("Invalid reset token", status_code=status.HTTP_400_BAD_REQUEST)
        user = db.execute(select(User).where(User.id == int(claims["sub"]))).scalar_one_or_none()
        if not user:
            raise AppException("User not found", status_code=status.HTTP_404_NOT_FOUND)
        revoke_token(payload.reset_token)
    else:
        raise AppException(
            "Vui lòng cung cấp mã OTP hoặc reset token",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    user.password_hash = hash_password(payload.new_password)
    db.add(
        Notification(
            user_id=user.id,
            type="SYSTEM",
            title="Mật khẩu đã được khôi phục",
            content="Bạn vừa đặt lại mật khẩu tài khoản GreenLoop thành công.",
            reference_type="USER",
            reference_id=user.id,
        )
    )
    db.commit()


def update_profile(db: Session, user: User, payload: UserUpdateRequest) -> dict:
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone
    if payload.avatar_url is not None:
        user.avatar_url = payload.avatar_url
    db.commit()
    return serialize_user(_get_full_user(db, user.id))


def change_password(db: Session, user: User, payload: ChangePasswordRequest) -> None:
    if not verify_password(payload.current_password, user.password_hash):
        raise AppException("Mật khẩu hiện tại không chính xác", status_code=status.HTTP_400_BAD_REQUEST)
    user.password_hash = hash_password(payload.new_password)
    db.add(
        Notification(
            user_id=user.id,
            type="SYSTEM",
            title="Mật khẩu đã được thay đổi",
            content="Mật khẩu tài khoản GreenLoop của bạn vừa được cập nhật thành công.",
            reference_type="USER",
            reference_id=user.id,
        )
    )
    db.commit()
