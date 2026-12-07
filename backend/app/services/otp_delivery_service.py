from email.message import EmailMessage
import re
import smtplib
import httpx
from fastapi import status

from app.core.config import get_settings
from app.core.exceptions import AppException
from app.core.logging import logger


def normalize_phone(phone: str | None) -> str:
    """Normalize Vietnamese/international phone strings for consistent matching."""
    if not phone:
        return ""
    cleaned = re.sub(r"[\s.\-()]", "", phone.strip())
    if cleaned.startswith("+84"):
        cleaned = "0" + cleaned[3:]
    elif cleaned.startswith("84") and len(cleaned) >= 10:
        cleaned = "0" + cleaned[2:]
    return cleaned


def mask_destination(channel: str, destination: str) -> str:
    """Mask email or phone for safe UI display."""
    if channel == "EMAIL" and "@" in destination:
        local, domain = destination.split("@", 1)
        prefix = local[:2] if len(local) > 2 else local[:1]
        return f"{prefix}***@{domain}"
    if len(destination) >= 4:
        return f"{'*' * max(4, len(destination) - 4)}{destination[-4:]}"
    return "****"


def send_otp_via_email(to_email: str, full_name: str, otp_code: str) -> dict:
    """Send 6-digit OTP to Gmail/Email via SMTP when configured, or dev preview locally."""
    settings = get_settings()
    if settings.SMTP_USER and settings.SMTP_PASSWORD:
        msg = EmailMessage()
        msg["Subject"] = f"[GreenLoop] Mã OTP khôi phục mật khẩu: {otp_code}"
        msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
        msg["To"] = to_email
        msg.set_content(
            f"Xin chào {full_name},\n\n"
            f"Mã OTP đặt lại mật khẩu GreenLoop của bạn là: {otp_code}\n"
            "Mã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.\n\n"
            "Trân trọng,\nGreenLoop"
        )
        msg.add_alternative(
            f"""
            <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #d1fae5;border-radius:16px">
              <h2 style="color:#059669;margin:0 0 12px">GreenLoop – Khôi phục mật khẩu</h2>
              <p>Xin chào <strong>{full_name}</strong>,</p>
              <p>Mã xác nhận (OTP) để đặt lại mật khẩu của bạn là:</p>
              <div style="font-size:28px;font-weight:700;letter-spacing:6px;text-align:center;background:#ecfdf5;color:#065f46;padding:14px;border-radius:12px;margin:16px 0">
                {otp_code}
              </div>
              <p style="color:#475569;font-size:13px">Mã có hiệu lực trong <strong>10 phút</strong>. Nếu bạn không yêu cầu khôi phục mật khẩu, vui lòng bỏ qua email này.</p>
            </div>
            """,
            subtype="html",
        )
        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            logger.info("Sent password reset OTP via Gmail SMTP to %s", to_email)
            return {
                "sent": True,
                "delivery_mode": "gmail_smtp",
                "preview_otp": None,
            }
        except (smtplib.SMTPException, OSError) as exc:
            logger.warning("Failed sending Gmail SMTP OTP to %s: %s", to_email, exc)
            raise AppException(
                "Không thể gửi email OTP qua SMTP. Vui lòng kiểm tra cấu hình SMTP_USER / App Password.",
                status_code=status.HTTP_502_BAD_GATEWAY,
            ) from exc

    logger.info("[DEV EMAIL OTP] To: %s (%s) | OTP: %s", to_email, full_name, otp_code)
    return {
        "sent": False,
        "delivery_mode": "dev_preview",
        "preview_otp": otp_code,
    }


def send_otp_via_sms(to_phone: str, full_name: str, otp_code: str) -> dict:
    """Send 6-digit OTP via SMS gateway webhook when configured, or dev preview locally."""
    settings = get_settings()
    if settings.SMS_WEBHOOK_URL:
        headers = {"Content-Type": "application/json"}
        if settings.SMS_API_KEY:
            headers["Authorization"] = f"Bearer {settings.SMS_API_KEY}"
        payload = {
            "phone": to_phone,
            "otp": otp_code,
            "message": f"[GreenLoop] Ma xac nhan dat lai mat khau cua {full_name} la: {otp_code} (hieu luc 10 phut).",
        }
        try:
            resp = httpx.post(settings.SMS_WEBHOOK_URL, json=payload, headers=headers, timeout=10.0)
            resp.raise_for_status()
            logger.info("Sent password reset OTP via SMS gateway to %s", to_phone)
            return {
                "sent": True,
                "delivery_mode": "sms_gateway",
                "preview_otp": None,
            }
        except httpx.HTTPError as exc:
            logger.warning("Failed sending SMS OTP to %s: %s", to_phone, exc)
            raise AppException(
                "Không thể gửi tin nhắn SMS OTP lúc này. Vui lòng thử lại hoặc dùng Gmail.",
                status_code=status.HTTP_502_BAD_GATEWAY,
            ) from exc

    logger.info("[DEV SMS OTP] To: %s (%s) | OTP: %s", to_phone, full_name, otp_code)
    return {
        "sent": False,
        "delivery_mode": "dev_preview",
        "preview_otp": otp_code,
    }
