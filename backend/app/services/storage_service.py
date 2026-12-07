from io import BytesIO
from pathlib import Path
import uuid
from fastapi import UploadFile, status
from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings
from app.core.exceptions import AppException

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov"}
MAX_VIDEO_MB = 50


async def save_uploaded_media(file: UploadFile, subdir: str = "community") -> dict[str, str]:
    settings = get_settings()
    if not file.filename:
        raise AppException("Missing filename", status_code=status.HTTP_400_BAD_REQUEST)

    ext = Path(file.filename).suffix.lower()
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        url, _, _ = await save_uploaded_image(file, subdir=subdir)
        return {"media_url": url, "media_type": "IMAGE"}

    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise AppException(
            "Unsupported media format. Allowed images: jpg, jpeg, png, webp; videos: mp4, webm, mov",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    raw_bytes = await file.read()
    max_bytes = MAX_VIDEO_MB * 1024 * 1024
    if not raw_bytes or len(raw_bytes) > max_bytes:
        raise AppException(
            f"Video must be between 1 byte and {MAX_VIDEO_MB} MB",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    target_dir = Path(settings.UPLOAD_DIR) / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{uuid.uuid4().hex}{ext}"
    (target_dir / unique_name).write_bytes(raw_bytes)
    return {"media_url": f"/uploads/{subdir}/{unique_name}", "media_type": "VIDEO"}


async def save_uploaded_image(file: UploadFile, subdir: str = "images") -> tuple[str, bytes, str]:
    settings = get_settings()
    if not file.filename:
        raise AppException("Missing filename", status_code=status.HTTP_400_BAD_REQUEST)

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise AppException(
            "Unsupported image format. Allowed: jpg, jpeg, png, webp",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors=[{"field": "image", "message": "Unsupported file extension"}],
        )

    raw_bytes = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if not raw_bytes or len(raw_bytes) > max_bytes:
        raise AppException(
            f"Image must be between 1 byte and {settings.MAX_UPLOAD_MB} MB",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors=[{"field": "image", "message": "Invalid file size"}],
        )

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise AppException(
            "Uploaded file is not a valid image",
            status_code=status.HTTP_400_BAD_REQUEST,
            errors=[{"field": "image", "message": "Corrupted or invalid image"}],
        ) from exc

    target_dir = Path(settings.UPLOAD_DIR) / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{uuid.uuid4().hex}{ext}"
    target_path = target_dir / unique_name
    target_path.write_bytes(raw_bytes)

    return f"/uploads/{subdir}/{unique_name}", raw_bytes, file.filename
