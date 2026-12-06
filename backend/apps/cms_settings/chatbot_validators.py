"""Pure-Python validators, SSRF guards, and encryption helpers for AI Chatbot settings."""
from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urlparse

from apps.accounts.crypto import decrypt_totp_secret, encrypt_totp_secret

ALLOWED_CHATBOT_PROVIDERS = ("openai", "openrouter", "gemini", "custom")

_CONTROL_OR_SPACE_RE = re.compile(r"[\s\x00-\x1f\x7f<>\"'`]")
_FORBIDDEN_HOSTS = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "127.0.0.1",
        "0.0.0.0",
        "::1",
        "metadata.google.internal",
        "169.254.169.254",
    }
)
_FORBIDDEN_SUFFIXES = (".local", ".internal", ".localhost", ".localdomain", ".invalid", ".arpa")
_KEY_LEAK_RE = re.compile(r"(?:sk-[A-Za-z0-9_\-]{10,}|AIza[0-9A-Za-z_\-]{15,})")


class ChatbotValidationError(ValueError):
    """Domain validation error decoupled from DRF."""

    def __init__(self, field: str, message: str) -> None:
        self.field = field
        self.message = message
        super().__init__(message)


def _is_forbidden_ip(ip_text: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_text)
    except ValueError:
        return False
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_reserved
        or ip_obj.is_multicast
        or ip_obj.is_unspecified
    )


def validate_chatbot_provider(raw_provider: str | None) -> str:
    provider = (raw_provider or "openai").strip().lower()
    if provider not in ALLOWED_CHATBOT_PROVIDERS:
        raise ChatbotValidationError(
            "provider",
            "سرویس دهنده هوش مصنوعی باید یکی از گزینه های openai، openrouter، gemini یا custom باشد.",
        )
    return provider


def validate_chatbot_api_base_url(raw_url: str | None, *, required: bool = False) -> str:
    url = (raw_url or "").strip()
    if not url:
        if required:
            raise ChatbotValidationError(
                "api_base_url", "آدرس وب سرویس هوش مصنوعی الزامی است."
            )
        return ""

    if _CONTROL_OR_SPACE_RE.search(url):
        raise ChatbotValidationError(
            "api_base_url", "آدرس وب سرویس نباید شامل فاصله یا کاراکترهای نامعتبر باشد."
        )

    parsed = urlparse(url)
    if parsed.scheme.lower() != "https":
        raise ChatbotValidationError(
            "api_base_url", "آدرس وب سرویس هوش مصنوعی باید با پروتکل امن HTTPS آغاز شود."
        )
    if parsed.username or parsed.password:
        raise ChatbotValidationError(
            "api_base_url", "قرار دادن نام کاربری یا رمز در آدرس وب سرویس مجاز نیست."
        )

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname or "." not in hostname:
        raise ChatbotValidationError(
            "api_base_url", "نام دامنه آدرس وب سرویس هوش مصنوعی معتبر نیست."
        )
    if hostname in _FORBIDDEN_HOSTS or any(hostname.endswith(sfx) for sfx in _FORBIDDEN_SUFFIXES):
        raise ChatbotValidationError(
            "api_base_url", "استفاده از آدرس های محلی یا داخلی شبکه مجاز نیست."
        )
    if _is_forbidden_ip(hostname):
        raise ChatbotValidationError(
            "api_base_url", "استفاده از نشانی IP خصوصی یا لوکال برای وب سرویس مجاز نیست."
        )

    return url.rstrip("/")


def verify_resolved_host_not_private(url: str) -> None:
    """Resolve hostname via DNS right before outbound request and block private/internal IPs."""
    parsed = urlparse(url)
    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ChatbotValidationError("api_base_url", "میزبان وب سرویس نامعتبر است.")
    if hostname in _FORBIDDEN_HOSTS or _is_forbidden_ip(hostname):
        raise ChatbotValidationError("api_base_url", "اتصال به آدرس داخلی یا خصوصی مسدود شد.")

    try:
        infos = socket.getaddrinfo(hostname, parsed.port or 443, type=socket.SOCK_STREAM)
    except OSError:
        # DNS failure will be reported cleanly by the HTTP client as connection error
        return

    for info in infos:
        sockaddr = info[4]
        if sockaddr and isinstance(sockaddr[0], str) and _is_forbidden_ip(sockaddr[0]):
            raise ChatbotValidationError(
                "api_base_url", "دامنه انتخاب شده به آدرس شبکه داخلی اشاره دارد و مسدود شد."
            )


def normalize_chat_completions_url(base_url: str) -> str:
    clean = (base_url or "").strip().rstrip("/")
    if not clean:
        return ""
    if clean.endswith("/chat/completions"):
        return clean
    return f"{clean}/chat/completions"


def encrypt_chatbot_api_key(plain_key: str, encryption_key: str) -> str:
    clean = (plain_key or "").strip()
    if not clean:
        return ""
    return encrypt_totp_secret(clean, encryption_key)


def decrypt_chatbot_api_key(encrypted_token: str, encryption_key: str) -> str:
    if not encrypted_token:
        return ""
    return decrypt_totp_secret(encrypted_token, encryption_key)


def mask_chatbot_api_key(plain_key: str | None) -> str:
    val = (plain_key or "").strip()
    if not val:
        return ""
    if len(val) <= 8:
        return "*" * len(val)
    return f"{val[:4]}...{val[-4:]}"


def sanitize_provider_error(raw_message: str, api_key: str = "") -> str:
    msg = (raw_message or "خطای نامشخص در ارتباط با سرویس هوش مصنوعی").strip()
    if api_key and api_key in msg:
        msg = msg.replace(api_key, "***")
    msg = _KEY_LEAK_RE.sub("***", msg)
    if len(msg) > 240:
        msg = msg[:237] + "..."
    return msg
