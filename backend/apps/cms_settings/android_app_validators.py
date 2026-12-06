"""Strict URL and security validation for Kashaneh Android app download settings."""
from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlparse

_FORBIDDEN_PLACEHOLDERS = ("change_me", "example.com", "example.invalid", "localhost.localdomain")
_CONTROL_OR_SPACE_RE = re.compile(r"[\s\x00-\x1f\x7f<>\"'`]")
_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")
_BAZAAR_HOSTS = frozenset({"cafebazaar.ir", "www.cafebazaar.ir"})


class AndroidDownloadValidationError(ValueError):
    """Domain validation error decoupled from DRF so unit tests can import directly."""

    def __init__(self, field: str, message: str) -> None:
        self.field = field
        self.message = message
        super().__init__(message)


def _is_forbidden_ip_or_local(hostname: str) -> bool:
    host = hostname.strip().lower()
    if not host:
        return True
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
        return True
    try:
        ip_obj = ipaddress.ip_address(host)
    except ValueError:
        return False
    return ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved


def validate_apk_download_url(raw_url: str | None) -> str:
    """
    Validate direct APK download URL.
    Empty string is allowed (meaning link not configured yet -> "به زودی").
    Rejects non-HTTPS external URLs, dangerous schemes, placeholders, private IPs, and non-APK paths.
    """
    url = (raw_url or "").strip()
    if not url:
        return ""
    if _CONTROL_OR_SPACE_RE.search(url):
        raise AndroidDownloadValidationError(
            "apk_download_url", "آدرس فایل APK نباید شامل فاصله یا کاراکترهای نامعتبر باشد."
        )
    lower = url.lower()
    if any(token in lower for token in _FORBIDDEN_PLACEHOLDERS):
        raise AndroidDownloadValidationError(
            "apk_download_url", "استفاده از آدرس آزمایشی یا پیش فرض به عنوان لینک واقعی مجاز نیست."
        )

    # Allow clean server-relative protected download/media paths ending in .apk
    if url.startswith("/"):
        if url.startswith("//"):
            raise AndroidDownloadValidationError("apk_download_url", "آدرس نسبی نامعتبر است.")
        path_only = url.split("?", 1)[0].lower()
        if not path_only.endswith(".apk"):
            raise AndroidDownloadValidationError(
                "apk_download_url", "مسیر دانلود مستقیم باید به فایل با پسوند .apk منتهی شود."
            )
        return url

    parsed = urlparse(url)
    if parsed.scheme.lower() != "https":
        raise AndroidDownloadValidationError(
            "apk_download_url", "آدرس دانلود مستقیم فایل APK باید از پروتکل امن HTTPS استفاده کند."
        )
    hostname = parsed.hostname or ""
    if not hostname or "." not in hostname or _is_forbidden_ip_or_local(hostname):
        raise AndroidDownloadValidationError(
            "apk_download_url", "دامنه آدرس دانلود فایل APK معتبر نیست."
        )
    if not parsed.path.lower().endswith(".apk"):
        raise AndroidDownloadValidationError(
            "apk_download_url", "آدرس دانلود مستقیم باید به فایل با پسوند .apk منتهی شود."
        )
    return url


def validate_bazaar_url(raw_url: str | None) -> str:
    """
    Validate Cafe Bazaar app listing URL.
    Empty string is allowed (meaning link not configured yet -> "به زودی").
    Must use HTTPS and an official cafebazaar.ir hostname.
    """
    url = (raw_url or "").strip()
    if not url:
        return ""
    if _CONTROL_OR_SPACE_RE.search(url):
        raise AndroidDownloadValidationError(
            "bazaar_url", "لینک کافه بازار نباید شامل فاصله یا کاراکترهای نامعتبر باشد."
        )
    lower = url.lower()
    if any(token in lower for token in _FORBIDDEN_PLACEHOLDERS):
        raise AndroidDownloadValidationError(
            "bazaar_url", "استفاده از لینک آزمایشی یا پیش فرض مجاز نیست."
        )

    parsed = urlparse(url)
    if parsed.scheme.lower() != "https":
        raise AndroidDownloadValidationError(
            "bazaar_url", "لینک کافه بازار باید با HTTPS آغاز شود."
        )
    hostname = (parsed.hostname or "").lower()
    if hostname not in _BAZAAR_HOSTS:
        raise AndroidDownloadValidationError(
            "bazaar_url", "لینک کافه بازار باید متعلق به دامنه رسمی cafebazaar.ir باشد."
        )
    if not parsed.path or parsed.path == "/":
        raise AndroidDownloadValidationError(
            "bazaar_url", "مسیر صفحه اپلیکیشن در کافه بازار باید مشخص باشد."
        )
    return url


def validate_sha256_checksum(raw_checksum: str | None) -> str:
    val = (raw_checksum or "").strip().lower()
    if not val:
        return ""
    if not _SHA256_RE.match(val):
        raise AndroidDownloadValidationError(
            "sha256_checksum", "مقدار SHA-256 باید دقیقا ۶۴ کاراکتر هگزادسیمال باشد."
        )
    return val


def is_safe_apk_url_silent(raw_url: str | None) -> str:
    """Return validated APK URL or empty string if invalid/empty (defense in depth on public read)."""
    try:
        return validate_apk_download_url(raw_url)
    except AndroidDownloadValidationError:
        return ""


def is_safe_bazaar_url_silent(raw_url: str | None) -> str:
    """Return validated Cafe Bazaar URL or empty string if invalid/empty (defense in depth on public read)."""
    try:
        return validate_bazaar_url(raw_url)
    except AndroidDownloadValidationError:
        return ""
