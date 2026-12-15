"""Pure-Python file validation for property images and videos (magic bytes, MIME, extension, size, count)."""
from __future__ import annotations

from dataclasses import dataclass

HARD_MAX_IMAGES_PER_PROPERTY = 30
HARD_MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB per image
HARD_MAX_FAVICON_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB per favicon

IMAGE_EXTENSIONS: frozenset[str] = frozenset({"jpg", "jpeg", "png", "webp"})
FAVICON_EXTENSIONS: frozenset[str] = frozenset({"ico", "png", "webp"})
VIDEO_EXTENSIONS: frozenset[str] = frozenset({"mp4", "webm"})

EXTENSION_TO_MIME: dict[str, str] = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "ico": "image/x-icon",
    "mp4": "video/mp4",
    "webm": "video/webm",
}

MIME_TO_MEDIA_TYPE: dict[str, str] = {
    "image/jpeg": "image",
    "image/png": "image",
    "image/webp": "image",
    "image/x-icon": "image",
    "video/mp4": "video",
    "video/webm": "video",
}


class MediaValidationError(ValueError):
    """Domain validation error for invalid or malicious media uploads."""


@dataclass(frozen=True)
class ValidatedMediaInfo:
    media_type: str
    detected_mime: str
    safe_extension: str
    file_size_bytes: int


def detect_magic_mime(header: bytes) -> str:
    """Detect real image/video container signature directly from leading file bytes."""
    if len(header) < 12:
        raise MediaValidationError("فایل ارسالی خالی یا نامعتبر است.")

    if header.startswith(b"\x00\x00\x01\x00"):
        return "image/x-icon"
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"
    if header[4:8] == b"ftyp":
        return "video/mp4"
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        # Matroska/WebM EBML container
        if b"webm" in header[:64].lower():
            return "video/webm"
        return "video/webm"

    raise MediaValidationError("محتوای واقعی فایل با فرمت های مجاز تصویر یا ویدئو مطابقت ندارد.")


def validate_media_upload(
    *,
    filename: str,
    declared_mime: str,
    file_size_bytes: int,
    header_bytes: bytes,
    existing_image_count: int = 0,
    max_images_limit: int = HARD_MAX_IMAGES_PER_PROPERTY,
    max_video_size_mb: int = 100,
    magic_detected_mime: str | None = None,
    replacing_existing_image: bool = False,
    scope: str = "property",
) -> ValidatedMediaInfo:
    """Validate extension, declared MIME, binary magic header, size limits, and 30-image cap."""
    ext = filename.rsplit(".", 1)[-1].lower().strip() if "." in filename else ""
    if scope == "favicon":
        if ext not in FAVICON_EXTENSIONS:
            raise MediaValidationError(
                "فرمت آیکون سایت مجاز نیست. فرمت های مجاز برای Favicon: ICO، PNG یا WebP."
            )
    elif ext not in IMAGE_EXTENSIONS and ext not in VIDEO_EXTENSIONS:
        raise MediaValidationError(
            "پسوند فایل مجاز نیست. فرمت های مجاز: JPG, PNG, WebP, MP4, WebM."
        )

    if file_size_bytes <= 0:
        raise MediaValidationError("حجم فایل نمی تواند صفر باشد.")

    detected_mime = detect_magic_mime(header_bytes)
    expected_mime = EXTENSION_TO_MIME[ext]
    if detected_mime != expected_mime:
        raise MediaValidationError("پسوند فایل با ساختار باینری واقعی فایل مطابقت ندارد.")

    normalized_declared = (declared_mime or "").split(";")[0].strip().lower()
    if normalized_declared and normalized_declared not in {expected_mime, "application/octet-stream"}:
        # Allow image/jpg alias for JPEG and image/vnd.microsoft.icon for ICO
        is_jpg_alias = expected_mime == "image/jpeg" and normalized_declared == "image/jpg"
        is_ico_alias = expected_mime == "image/x-icon" and normalized_declared in {
            "image/vnd.microsoft.icon",
            "image/ico",
            "application/ico",
        }
        if not is_jpg_alias and not is_ico_alias:
            raise MediaValidationError("نوع MIME ارسالی با محتوای فایل همخوانی ندارد.")

    if magic_detected_mime:
        norm_magic = magic_detected_mime.split(";")[0].strip().lower()
        is_ico_magic = expected_mime == "image/x-icon" and norm_magic in {
            "image/x-icon",
            "image/vnd.microsoft.icon",
        }
        is_webm_magic = expected_mime == "video/webm" and norm_magic == "video/x-matroska"
        if norm_magic != expected_mime and not is_ico_magic and not is_webm_magic:
            raise MediaValidationError("بررسی عمیق محتوای فایل (libmagic) فرمت فایل را رد کرد.")

    media_type = MIME_TO_MEDIA_TYPE[detected_mime]
    if scope == "favicon":
        if media_type != "image":
            raise MediaValidationError("آیکون سایت باید فایل تصویری ICO، PNG یا WebP باشد.")
        if file_size_bytes > HARD_MAX_FAVICON_SIZE_BYTES:
            raise MediaValidationError("حجم فایل آیکون سایت (Favicon) نباید بیشتر از ۲ مگابایت باشد.")
    elif media_type == "image":
        if file_size_bytes > HARD_MAX_IMAGE_SIZE_BYTES:
            raise MediaValidationError("حجم هر تصویر نباید بیشتر از ۱۵ مگابایت باشد.")
        enforced_cap = min(HARD_MAX_IMAGES_PER_PROPERTY, max(1, int(max_images_limit)))
        if not replacing_existing_image and existing_image_count >= enforced_cap:
            raise MediaValidationError(
                f"سقف مجاز تصاویر برای هر ملک ({enforced_cap} تصویر) تکمیل شده است."
            )
    else:
        max_video_bytes = max(1, int(max_video_size_mb)) * 1024 * 1024
        if file_size_bytes > max_video_bytes:
            raise MediaValidationError(
                f"حجم ویدئو از سقف مجاز ({max_video_size_mb} مگابایت) بیشتر است."
            )

    safe_ext = "jpg" if ext == "jpeg" else ext
    return ValidatedMediaInfo(
        media_type=media_type,
        detected_mime=detected_mime,
        safe_extension=safe_ext,
        file_size_bytes=file_size_bytes,
    )
