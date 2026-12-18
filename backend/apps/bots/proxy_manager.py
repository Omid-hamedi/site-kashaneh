"""Centralized Telegram Proxy Manager, SSRF validation, credential security, and controlled failover."""
from __future__ import annotations

import ipaddress
import logging
import re
import socket
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone as dt_timezone
from typing import Any, Callable
from urllib.parse import quote, urlparse

try:
    from django.conf import settings as django_settings
    from django.db import transaction
    from django.utils import timezone
except ImportError:  # pragma: no cover - allows standalone unit tests without Django
    django_settings = None  # type: ignore[assignment]
    transaction = None  # type: ignore[assignment]

    class _FallbackTimezone:
        @staticmethod
        def now() -> datetime:
            return datetime.now(dt_timezone.utc)

    timezone = _FallbackTimezone()  # type: ignore[assignment]

from config.central_config import load_central_config
from config.env import is_placeholder_value

logger = logging.getLogger(__name__)

ALLOWED_PROXY_PROTOCOLS = ("socks5", "socks5h", "http", "https")

_HOST_CHAR_RE = re.compile(r"^[A-Za-z0-9._:\-]+$")
_FORBIDDEN_SERVICE_NAMES = frozenset(
    {
        "db",
        "postgres",
        "postgresql",
        "redis",
        "web",
        "nginx",
        "frontend",
        "celery",
        "celery_worker",
        "celery_beat",
        "telegram_bot",
        "telegram_supplemental_bot",
        "rubika_bot",
        "metadata",
        "metadata.google.internal",
        "169.254.169.254",
    }
)
_FORBIDDEN_SUFFIXES = (".internal", ".local", ".localhost", ".localdomain", ".invalid", ".arpa")
_CREDENTIAL_URL_RE = re.compile(r"(https?|socks5h?|socks4a?)://[^:@/\s]+:[^@/\s]+@", re.IGNORECASE)

MTPROTO_COMPATIBILITY_INFO: dict[str, Any] = {
    "protocol": "mtproto",
    "supported": False,
    "telethon_supported": True,
    "label": "MTProto",
    "reason": (
        "سرویس ربات اصلی تلگرام از ارتباط HTTPS به Bot API و کتابخانه pyTelegramBotAPI استفاده می کند و با پروکسی MTProto سازگار نیست؛ "
        "بنابراین برای ربات اصلی تنها پروتکل های SOCKS5 و HTTP/HTTPS مجاز هستند. "
        "توجه: ربات جدید «تلگرام مکمل (Telethon)» به صورت کامل از پروکسی MTProto نیز پشتیبانی می کند."
    ),
}

PROTOCOL_CAPABILITIES: dict[str, dict[str, Any]] = {
    "socks5": {
        "protocol": "socks5",
        "label": "SOCKS5",
        "supported": True,
        "supports_auth": True,
        "note": "پشتیبانی کامل با کتابخانه requests + PySocks و حل DNS سمت پروکسی (socks5h).",
    },
    "socks5h": {
        "protocol": "socks5h",
        "label": "SOCKS5 (DNS سمت پروکسی)",
        "supported": True,
        "supports_auth": True,
        "note": "بهترین گزینه برای VPS ایران؛ درخواست DNS نیز از تونل پروکسی عبور می کند.",
    },
    "http": {
        "protocol": "http",
        "label": "HTTP Proxy",
        "supported": True,
        "supports_auth": True,
        "note": "پشتیبانی کامل تونل HTTPS CONNECT از طریق requests و pyTelegramBotAPI.",
    },
    "https": {
        "protocol": "https",
        "label": "HTTPS Proxy",
        "supported": True,
        "supports_auth": True,
        "note": "اتصال امن TLS به سرور پروکسی واسط با پشتیبانی کامل احراز هویت.",
    },
    "mtproto": MTPROTO_COMPATIBILITY_INFO,
}

FUTURE_EXTERNAL_SERVICES_CATALOG: tuple[dict[str, str], ...] = (
    {
        "service_key": "ai_providers",
        "display_name": "APIهای هوش مصنوعی (Gemini / OpenAI / OpenRouter)",
        "category": "ai",
        "status_note": "در این مرحله بدون تغییر از مسیر فعلی سرور استفاده می کند و آماده اتصال به مدیریت پروکسی در فاز بعد است.",
    },
    {
        "service_key": "maps",
        "display_name": "سرویس نقشه و مسیریابی (OpenFreeMap / Nominatim / OSRM)",
        "category": "maps",
        "status_note": "مسیر مستقیم سمت سرور با OpenFreeMap و MapLibre GL JS فعال است و کنترل کامل آن در بخش مدیریت نقشه انجام می شود.",
    },
    {
        "service_key": "other_messengers",
        "display_name": "سایر پیام رسان ها (روبیکا و خدمات مشابه)",
        "category": "messenger",
        "status_note": "مسیر مستقل و مستقیم روبیکا بدون هیچ گونه تغییر حفظ شده است.",
    },
    {
        "service_key": "external_apis",
        "display_name": "سایر APIهای خارجی (پیامک و وب سرویس ها)",
        "category": "external_api",
        "status_note": "آماده ثبت ارائه دهندگان و مسیرهای خارجی جدید در ساختار مرکزی بدون بازنویسی هسته.",
    },
)


class ProxyValidationError(ValueError):
    """Raised when proxy fields violate format, port, protocol, or SSRF policies."""

    def __init__(self, field: str, message: str) -> None:
        self.field = field
        self.message = message
        super().__init__(message)


class ProxyFailoverExhaustedError(RuntimeError):
    """Raised when all active/standby Telegram proxies fail or are in cooldown."""


def _encryption_key() -> str:
    if django_settings is None:
        return "standalone-fallback-key"
    return getattr(django_settings, "TOTP_ENCRYPTION_KEY", "") or django_settings.SECRET_KEY


def encrypt_proxy_password(raw_password: str) -> str:
    clean = (raw_password or "").strip()
    if not clean:
        return ""
    from apps.accounts.crypto import encrypt_totp_secret

    return encrypt_totp_secret(clean, _encryption_key())


def decrypt_proxy_password(encrypted: str) -> str:
    if not encrypted:
        return ""
    try:
        from apps.accounts.crypto import decrypt_totp_secret

        return decrypt_totp_secret(encrypted, _encryption_key())
    except Exception:
        return ""


def mask_username(username: str) -> str:
    clean = (username or "").strip()
    if not clean:
        return ""
    if len(clean) <= 3:
        return "*" * len(clean)
    return f"{clean[:2]}***{clean[-1]}"


def mask_secret(secret: str) -> str:
    clean = (secret or "").strip()
    if not clean:
        return ""
    if len(clean) <= 6:
        return "*" * len(clean)
    return f"{clean[:4]}***{clean[-4:]}"


def sanitize_proxy_error(
    raw_message: str,
    *,
    password: str = "",
    username: str = "",
    bot_token: str = "",
) -> str:
    msg = str(raw_message or "").strip() or "خطا در برقراری ارتباط با پروکسی تلگرام."
    if bot_token and bot_token.strip():
        msg = msg.replace(bot_token.strip(), "***BOT_TOKEN***")
    if password and password.strip():
        msg = msg.replace(password.strip(), "***")
        msg = msg.replace(quote(password.strip(), safe=""), "***")
    if username and username.strip():
        msg = msg.replace(username.strip(), "***")
    msg = _CREDENTIAL_URL_RE.sub(r"\1://***:***@", msg)
    if len(msg) > 400:
        msg = msg[:397] + "..."
    return msg


def _is_forbidden_ip_obj(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address, *, allow_loopback: bool) -> bool:
    if ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_unspecified or ip_obj.is_reserved:
        return True
    if ip_obj.is_loopback:
        return not allow_loopback
    if ip_obj.is_private:
        return True
    return False


def validate_proxy_inputs(
    *,
    name: str,
    protocol: str,
    host: str,
    port: int | str,
    username: str = "",
    allow_localhost: bool | None = None,
    allow_mtproto: bool = False,
) -> dict[str, Any]:
    clean_name = (name or "").strip()
    if not clean_name:
        raise ProxyValidationError("name", "نام پروکسی الزامی است.")
    if len(clean_name) > 120:
        raise ProxyValidationError("name", "نام پروکسی نباید بیش از ۱۲۰ کاراکتر باشد.")

    clean_proto = (protocol or "").strip().lower()
    if clean_proto == "mtproto":
        if not allow_mtproto:
            raise ProxyValidationError("protocol", MTPROTO_COMPATIBILITY_INFO["reason"])
    elif clean_proto not in ALLOWED_PROXY_PROTOCOLS:
        raise ProxyValidationError(
            "protocol",
            "پروتکل پروکسی باید یکی از گزینه های SOCKS5، SOCKS5h، HTTP یا HTTPS باشد.",
        )

    clean_host = (host or "").strip().strip("[]").lower()
    if not clean_host or "://" in clean_host or "/" in clean_host or "@" in clean_host:
        raise ProxyValidationError(
            "host", "نشانی میزبان پروکسی نامعتبر است (فقط نام دامنه یا IP را وارد کنید)."
        )
    if not _HOST_CHAR_RE.match(clean_host) or len(clean_host) > 253:
        raise ProxyValidationError("host", "فرمت میزبان پروکسی معتبر نیست.")

    if allow_localhost is None:
        allow_localhost = load_central_config().telegram_proxy.allow_localhost

    if clean_host in _FORBIDDEN_SERVICE_NAMES or any(
        clean_host.endswith(sfx) for sfx in _FORBIDDEN_SUFFIXES
    ):
        raise ProxyValidationError(
            "host", "استفاده از نام سرویس های داخلی Docker یا دامنه های محلی مجاز نیست."
        )

    if clean_host in {"localhost", "host.docker.internal"} and not allow_localhost:
        raise ProxyValidationError(
            "host",
            "استفاده از localhost بدون فعال سازی TELEGRAM_PROXY_ALLOW_LOCALHOST در محیط سرور مجاز نیست.",
        )

    try:
        ip_obj = ipaddress.ip_address(clean_host)
    except ValueError:
        ip_obj = None

    if ip_obj is not None:
        if _is_forbidden_ip_obj(ip_obj, allow_loopback=allow_localhost):
            raise ProxyValidationError(
                "host",
                "استفاده از آدرس IP داخلی شبکه، متادیتای ابری یا حلقه محلی مسدود شده است.",
            )
    else:
        if "." not in clean_host and clean_host not in {"localhost"}:
            raise ProxyValidationError("host", "نام دامنه میزبان پروکسی معتبر نیست.")

    try:
        port_num = int(port)
    except (TypeError, ValueError) as exc:
        raise ProxyValidationError("port", "شماره پورت پروکسی باید عدد صحیح باشد.") from exc
    if port_num < 1 or port_num > 65535:
        raise ProxyValidationError("port", "شماره پورت پروکسی باید بین ۱ تا ۶۵۵۳۵ باشد.")

    clean_user = (username or "").strip()
    if len(clean_user) > 120:
        raise ProxyValidationError("username", "نام کاربری پروکسی بسیار طولانی است.")

    return {
        "name": clean_name,
        "protocol": clean_proto,
        "host": clean_host,
        "port": port_num,
        "username": clean_user,
    }


def verify_proxy_host_ssrf(host: str, port: int, *, allow_localhost: bool | None = None) -> None:
    """Resolve proxy hostname immediately before connecting and block private/metadata IPs."""
    if allow_localhost is None:
        allow_localhost = load_central_config().telegram_proxy.allow_localhost
    clean_host = (host or "").strip().strip("[]").lower()
    if not clean_host:
        raise ProxyValidationError("host", "میزبان پروکسی خالی است.")
    if clean_host in _FORBIDDEN_SERVICE_NAMES or any(
        clean_host.endswith(sfx) for sfx in _FORBIDDEN_SUFFIXES
    ):
        raise ProxyValidationError("host", "اتصال به سرویس های داخلی شبکه مسدود شد.")

    try:
        ip_obj = ipaddress.ip_address(clean_host)
        if _is_forbidden_ip_obj(ip_obj, allow_loopback=allow_localhost):
            raise ProxyValidationError("host", "اتصال به آدرس IP خصوصی یا غیرمجاز مسدود شد.")
        return
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(clean_host, port, type=socket.SOCK_STREAM)
    except OSError:
        # Network/DNS errors will surface clearly during connection attempt
        return

    for info in infos:
        sockaddr = info[4]
        if not sockaddr or not isinstance(sockaddr[0], str):
            continue
        try:
            resolved_ip = ipaddress.ip_address(sockaddr[0])
        except ValueError:
            continue
        if _is_forbidden_ip_obj(resolved_ip, allow_loopback=allow_localhost):
            raise ProxyValidationError(
                "host",
                "دامنه انتخاب شده به آدرس شبکه داخلی یا خصوصی اشاره دارد و مسدود شد.",
            )


def build_proxy_url(
    *,
    protocol: str,
    host: str,
    port: int,
    username: str = "",
    password: str = "",
) -> str:
    scheme = (protocol or "socks5").strip().lower()
    # Default socks5 to socks5h so DNS resolves on proxy side (crucial for Iran VPS)
    if scheme == "socks5":
        scheme = "socks5h"
    formatted_host = f"[{host}]" if ":" in host and not host.startswith("[") else host
    if username or password:
        auth = f"{quote(username or '', safe='')}:{quote(password or '', safe='')}@"
    else:
        auth = ""
    return f"{scheme}://{auth}{formatted_host}:{int(port)}"


def build_requests_proxies(proxy_url: str | None) -> dict[str, str] | None:
    if not proxy_url:
        return None
    return {"http": proxy_url, "https": proxy_url}


def is_transport_or_proxy_failure(exc: Exception) -> tuple[bool, bool]:
    """
    Classify error into (is_failover_eligible, safe_to_retry_non_idempotent_send).
    Only pure pre-transmission / connect / proxy handshake errors may retry a sendMessage
    automatically so message duplication never happens on ambiguous ReadTimeouts.
    """
    msg = str(exc or "").lower()
    type_name = type(exc).__name__.lower()

    # Proxy handshake / auth failures never reach Telegram upstream -> safe to failover & retry
    if (
        "proxyerror" in type_name
        or "proxyerror" in msg
        or "407" in msg
        or "proxy authentication required" in msg
        or "socks" in msg
        or "unable to connect to proxy" in msg
    ):
        return True, True

    # Permanent Telegram API auth/validation/conflict responses MUST NOT fail over proxies
    if any(
        code in msg
        for code in ("400", "401", "403", "404", "409", "bad request", "unauthorized", "conflict")
    ):
        return False, False

    if (
        "connecttimeout" in type_name
        or "connecttimeout" in msg
        or "connection refused" in msg
        or "name or service not known" in msg
        or "failed to resolve" in msg
        or "newconnectionerror" in msg
        or "failed to establish a new connection" in msg
    ):
        return True, True
    if (
        "readtimeout" in type_name
        or "readtimeout" in msg
        or "timed out" in msg
        or "timeout" in msg
    ):
        return True, False
    if "connectionerror" in type_name or "ssl" in type_name or "remote disconnected" in msg:
        return True, False
    return False, False


def select_failover_candidates(
    proxies: list[Any],
    *,
    exclude_ids: set[str] | None = None,
    now: datetime | None = None,
) -> list[Any]:
    """
    Order eligible standby proxies deterministically (default first, then lowest priority),
    skipping disabled proxies, excluded proxies, and proxies currently in cooldown.
    """
    current = now or timezone.now()
    excluded = exclude_ids or set()
    eligible: list[Any] = []
    for item in proxies:
        pid = str(getattr(item, "id", ""))
        if pid in excluded:
            continue
        if str(getattr(item, "protocol", "")).strip().lower() == "mtproto":
            continue
        if not bool(getattr(item, "is_enabled", True)):
            continue
        cooldown_until = getattr(item, "cooldown_until", None)
        if cooldown_until is not None and cooldown_until > current:
            continue
        eligible.append(item)

    eligible.sort(
        key=lambda p: (
            0 if bool(getattr(p, "is_default", False)) else 1,
            int(getattr(p, "priority", 10)),
            str(getattr(p, "id", "")),
        )
    )
    return eligible


_thread_proxy_state = threading.local()


def _install_telebot_custom_sender_once() -> None:
    try:
        from telebot import apihelper
    except ImportError:
        return
    if getattr(apihelper, "_kashaneh_proxy_sender_installed", False):
        return
    apihelper.CUSTOM_REQUEST_SENDER = TelegramProxyManager.telebot_request_sender
    setattr(apihelper, "_kashaneh_proxy_sender_installed", True)


class TelegramProxyManager:
    """Central authority for all Telegram outbound HTTP/SOCKS5 connections and failover."""

    @staticmethod
    @contextmanager
    def proxy_override_context(proxy_url: str | None, timeout_seconds: int | None = None):
        prev_url = getattr(_thread_proxy_state, "proxy_url", "__UNSET__")
        prev_timeout = getattr(_thread_proxy_state, "timeout_seconds", None)
        _thread_proxy_state.proxy_url = proxy_url
        if timeout_seconds is not None:
            _thread_proxy_state.timeout_seconds = timeout_seconds
        try:
            yield
        finally:
            if prev_url == "__UNSET__":
                if hasattr(_thread_proxy_state, "proxy_url"):
                    delattr(_thread_proxy_state, "proxy_url")
            else:
                _thread_proxy_state.proxy_url = prev_url
            _thread_proxy_state.timeout_seconds = prev_timeout

    @staticmethod
    def telebot_request_sender(method: str, url: str, params=None, files=None, **kwargs):
        """
        Thread-safe custom request sender for pyTelegramBotAPI (telebot).
        Respects thread-local proxy override first, otherwise resolves active proxy from DB/env.
        """
        import requests

        override_url = getattr(_thread_proxy_state, "proxy_url", "__UNSET__")
        if override_url != "__UNSET__":
            proxy_url = override_url
        else:
            proxy_url, _ = TelegramProxyManager.resolve_effective_proxy_url()

        timeout = kwargs.get("timeout") or getattr(_thread_proxy_state, "timeout_seconds", None)
        if timeout is None and isinstance(params, dict) and params.get("timeout"):
            try:
                timeout = max(15, int(params["timeout"]) + 10)
            except (TypeError, ValueError):
                timeout = None
        if timeout is None:
            timeout = max(12, load_central_config().telegram_proxy.timeout_seconds)

        proxies = build_requests_proxies(proxy_url)
        session = getattr(_thread_proxy_state, "session", None)
        if session is None:
            session = requests.Session()
            session.trust_env = False
            _thread_proxy_state.session = session

        req_kwargs: dict[str, Any] = {
            "timeout": timeout,
            "proxies": proxies,
        }
        if str(method).upper() == "GET":
            req_kwargs["params"] = params
        else:
            if files:
                req_kwargs["data"] = params
                req_kwargs["files"] = files
            else:
                req_kwargs["data"] = params
        return session.request(method=method, url=url, **req_kwargs)

    @staticmethod
    def ensure_service_registry() -> Any:
        from .models import ExternalServiceProfile

        tg_defaults = load_central_config().telegram_proxy
        tg_profile, _ = ExternalServiceProfile.objects.get_or_create(
            service_key=ExternalServiceProfile.ServiceKey.TELEGRAM,
            defaults={
                "display_name": "ربات تلگرام (Bot API)",
                "category": "messenger",
                "is_managed": True,
                "proxy_enabled": tg_defaults.enabled,
                "auto_failover_enabled": tg_defaults.auto_failover,
                "fallback_to_direct": tg_defaults.fallback_to_direct,
                "max_failover_attempts": 3,
                "cooldown_seconds": 90,
            },
        )
        for item in FUTURE_EXTERNAL_SERVICES_CATALOG:
            ExternalServiceProfile.objects.get_or_create(
                service_key=item["service_key"],
                defaults={
                    "display_name": item["display_name"],
                    "category": item["category"],
                    "is_managed": False,
                    "proxy_enabled": False,
                    "auto_failover_enabled": False,
                    "fallback_to_direct": True,
                    "extra_config": {"status_note": item["status_note"]},
                },
            )
        return tg_profile

    @staticmethod
    def resolve_effective_proxy_url() -> tuple[str | None, Any]:
        """Return (proxy_url_or_none, proxy_model_or_none) for current Telegram requests."""
        from .models import ExternalServiceProfile, TelegramProxyEndpoint

        cfg = load_central_config()
        try:
            profile = TelegramProxyManager.ensure_service_registry()
        except Exception:
            # DB may not be migrated yet in early startup or unit tests
            if cfg.telegram_proxy.enabled and cfg.telegram_proxy.proxy_url:
                return cfg.telegram_proxy.proxy_url, None
            return None, None

        if not profile.proxy_enabled:
            return None, None

        active = profile.active_proxy
        if active and active.is_enabled and str(active.protocol).lower() != "mtproto":
            pwd = decrypt_proxy_password(active.password_encrypted)
            verify_proxy_host_ssrf(
                active.host, active.port, allow_localhost=cfg.telegram_proxy.allow_localhost
            )
            return (
                build_proxy_url(
                    protocol=active.protocol,
                    host=active.host,
                    port=active.port,
                    username=active.username,
                    password=pwd,
                ),
                active,
            )

        # Pick highest-priority enabled non-cooldown proxy if active_proxy missing
        now = timezone.now()
        candidates = select_failover_candidates(
            list(TelegramProxyEndpoint.objects.filter(service=profile, is_enabled=True)),
            now=now,
        )
        if candidates:
            chosen = candidates[0]
            TelegramProxyManager._assign_active_proxy_row(profile, chosen)
            pwd = decrypt_proxy_password(chosen.password_encrypted)
            verify_proxy_host_ssrf(
                chosen.host, chosen.port, allow_localhost=cfg.telegram_proxy.allow_localhost
            )
            return (
                build_proxy_url(
                    protocol=chosen.protocol,
                    host=chosen.host,
                    port=chosen.port,
                    username=chosen.username,
                    password=pwd,
                ),
                chosen,
            )

        # Optional static fallback from env when DB pool has no active proxy
        if cfg.telegram_proxy.proxy_url:
            parsed = urlparse(cfg.telegram_proxy.proxy_url)
            if parsed.hostname and parsed.port:
                verify_proxy_host_ssrf(
                    parsed.hostname,
                    parsed.port,
                    allow_localhost=cfg.telegram_proxy.allow_localhost,
                )
            return cfg.telegram_proxy.proxy_url, None

        if profile.fallback_to_direct:
            return None, None
        raise ProxyFailoverExhaustedError(
            "حالت پروکسی تلگرام فعال است اما هیچ پروکسی سالم و فعالی در دسترس نیست."
        )

    @staticmethod
    def _assign_active_proxy_row(profile: Any, target_proxy: Any | None) -> None:
        from .models import TelegramProxyEndpoint

        with transaction.atomic():
            TelegramProxyEndpoint.objects.filter(service=profile, is_active=True).update(
                is_active=False
            )
            if target_proxy is not None:
                TelegramProxyEndpoint.objects.filter(id=target_proxy.id).update(is_active=True)
                profile.active_proxy = target_proxy
            else:
                profile.active_proxy = None
            profile.save(update_fields=["active_proxy", "updated_at"])

    @staticmethod
    def _audit(
        *,
        level: str,
        actor_type: str,
        actor_label: str,
        action: str,
        details: str,
    ) -> None:
        try:
            from apps.audit.models import AuditLog

            AuditLog.objects.create(
                level=level,
                module="bots",
                actor_type=actor_type,
                actor_label=actor_label,
                action=action[:200],
                details=details[:1000],
            )
        except Exception:
            logger.warning("Audit log write failed for action=%s", action)

    @staticmethod
    def probe_proxy_endpoint(
        *,
        protocol: str,
        host: str,
        port: int,
        username: str = "",
        password: str = "",
        timeout_seconds: int | None = None,
    ) -> dict[str, Any]:
        """Verify end-to-end reachability of https://api.telegram.org through a proxy."""
        import requests

        central = load_central_config()
        allow_local = central.telegram_proxy.allow_localhost
        timeout = timeout_seconds or central.telegram_proxy.timeout_seconds
        validated = validate_proxy_inputs(
            name="test",
            protocol=protocol,
            host=host,
            port=port,
            username=username,
            allow_localhost=allow_local,
        )
        verify_proxy_host_ssrf(validated["host"], validated["port"], allow_localhost=allow_local)

        proxy_url = build_proxy_url(
            protocol=validated["protocol"],
            host=validated["host"],
            port=validated["port"],
            username=validated["username"],
            password=password,
        )
        proxies = build_requests_proxies(proxy_url)

        bot_token = central.telegram.token_or_secret
        has_real_token = not is_placeholder_value(bot_token)
        probe_url = (
            f"https://api.telegram.org/bot{bot_token}/getMe"
            if has_real_token
            else "https://api.telegram.org/bot0:kashaneh_probe/getMe"
        )

        started = time.monotonic()
        try:
            resp = requests.get(probe_url, proxies=proxies, timeout=timeout)
            latency_ms = max(1, int((time.monotonic() - started) * 1000))
            payload = {}
            try:
                payload = resp.json()
            except ValueError:
                payload = {}

            if has_real_token:
                if resp.status_code == 200 and payload.get("ok"):
                    bot_user = ((payload.get("result") or {}).get("username") or "").strip()
                    return {
                        "ok": True,
                        "latency_ms": latency_ms,
                        "telegram_reachable": True,
                        "bot_verified": True,
                        "bot_username": f"@{bot_user}" if bot_user else "",
                        "error": "",
                    }
                detail = str(payload.get("description") or f"Telegram HTTP {resp.status_code}")
                if resp.status_code in (401, 404):
                    # Proxy successfully reached api.telegram.org, token itself was rejected
                    return {
                        "ok": True,
                        "latency_ms": latency_ms,
                        "telegram_reachable": True,
                        "bot_verified": False,
                        "bot_username": "",
                        "error": sanitize_proxy_error(detail, password=password, username=username, bot_token=bot_token),
                    }
                return {
                    "ok": False,
                    "latency_ms": latency_ms,
                    "telegram_reachable": False,
                    "bot_verified": False,
                    "error": sanitize_proxy_error(detail, password=password, username=username, bot_token=bot_token),
                }

            # Without configured bot token, Telegram API returns JSON 401/404 {"ok": false, ...}
            if isinstance(payload, dict) and "ok" in payload:
                return {
                    "ok": True,
                    "latency_ms": latency_ms,
                    "telegram_reachable": True,
                    "bot_verified": False,
                    "bot_username": "",
                    "error": "",
                }
            return {
                "ok": False,
                "latency_ms": latency_ms,
                "telegram_reachable": False,
                "bot_verified": False,
                "error": f"پاسخ نامعتبر از مسیر پروکسی (HTTP {resp.status_code}).",
            }
        except Exception as exc:
            latency_ms = max(1, int((time.monotonic() - started) * 1000))
            return {
                "ok": False,
                "latency_ms": latency_ms,
                "telegram_reachable": False,
                "bot_verified": False,
                "error": sanitize_proxy_error(
                    str(exc),
                    password=password,
                    username=username,
                    bot_token=bot_token if has_real_token else "",
                ),
            }

    @staticmethod
    def test_saved_proxy(proxy_obj: Any, *, actor_label: str = "admin") -> dict[str, Any]:
        if str(getattr(proxy_obj, "protocol", "")).lower() == "mtproto":
            raise ProxyValidationError("protocol", MTPROTO_COMPATIBILITY_INFO["reason"])

        from .models import TelegramProxyEndpoint

        pwd = decrypt_proxy_password(proxy_obj.password_encrypted)
        result = TelegramProxyManager.probe_proxy_endpoint(
            protocol=proxy_obj.protocol,
            host=proxy_obj.host,
            port=proxy_obj.port,
            username=proxy_obj.username,
            password=pwd,
        )
        now = timezone.now()
        proxy_obj.last_checked_at = now
        proxy_obj.last_latency_ms = result["latency_ms"]
        if result["ok"]:
            proxy_obj.health_status = (
                TelegramProxyEndpoint.HealthStatus.HEALTHY
                if proxy_obj.is_enabled
                else TelegramProxyEndpoint.HealthStatus.DISABLED
            )
            proxy_obj.last_error_message = ""
            proxy_obj.consecutive_failures = 0
            proxy_obj.cooldown_until = None
        else:
            proxy_obj.health_status = TelegramProxyEndpoint.HealthStatus.UNHEALTHY
            proxy_obj.last_error_message = result["error"]
            proxy_obj.consecutive_failures = min(20, (proxy_obj.consecutive_failures or 0) + 1)
        proxy_obj.save(
            update_fields=[
                "health_status",
                "last_latency_ms",
                "last_checked_at",
                "last_error_message",
                "consecutive_failures",
                "cooldown_until",
                "updated_at",
            ]
        )
        TelegramProxyManager._audit(
            level="info" if result["ok"] else "warning",
            actor_type="admin",
            actor_label=actor_label,
            action=f"تست اتصال پروکسی تلگرام ({proxy_obj.name})",
            details=f"host={proxy_obj.host}:{proxy_obj.port}; ok={result['ok']}; latency_ms={result['latency_ms']}",
        )
        return {**result, "checked_at": now.isoformat(), "proxy_id": str(proxy_obj.id)}

    @staticmethod
    def activate_proxy(proxy_obj: Any, *, actor_label: str = "admin") -> dict[str, Any]:
        if str(getattr(proxy_obj, "protocol", "")).lower() == "mtproto":
            raise ProxyValidationError("protocol", MTPROTO_COMPATIBILITY_INFO["reason"])
        if not proxy_obj.is_enabled:
            raise ProxyValidationError("is_enabled", "پروکسی غیرفعال قابل انتخاب به عنوان پروکسی فعال نیست.")
        probe = TelegramProxyManager.test_saved_proxy(proxy_obj, actor_label=actor_label)
        if not probe["ok"]:
            raise ProxyValidationError(
                "active_proxy",
                f"تست اتصال پروکسی پیش از فعال سازی ناموفق بود: {probe['error']}",
            )
        profile = proxy_obj.service
        TelegramProxyManager._assign_active_proxy_row(profile, proxy_obj)
        TelegramProxyManager._audit(
            level="info",
            actor_type="admin",
            actor_label=actor_label,
            action=f"فعال سازی پروکسی تلگرام ({proxy_obj.name})",
            details=f"protocol={proxy_obj.protocol}; endpoint={proxy_obj.host}:{proxy_obj.port}; latency_ms={probe['latency_ms']}",
        )
        return probe

    @staticmethod
    def _attempt_auto_failover(
        profile: Any,
        *,
        failed_proxy: Any | None,
        reason: str,
        actor_label: str = "system",
    ) -> Any | None:
        from .models import TelegramProxyEndpoint

        now = timezone.now()
        exclude_ids: set[str] = set()
        cooldown_base = max(15, int(profile.cooldown_seconds or 90))

        if failed_proxy is not None:
            exclude_ids.add(str(failed_proxy.id))
            failures = min(10, int(failed_proxy.consecutive_failures or 0) + 1)
            backoff = min(300, cooldown_base * (2 ** (failures - 1)))
            failed_proxy.consecutive_failures = failures
            failed_proxy.health_status = TelegramProxyEndpoint.HealthStatus.UNHEALTHY
            failed_proxy.last_checked_at = now
            failed_proxy.last_error_message = sanitize_proxy_error(reason)
            failed_proxy.cooldown_until = now + timedelta(seconds=backoff)
            failed_proxy.is_active = False
            failed_proxy.save(
                update_fields=[
                    "consecutive_failures",
                    "health_status",
                    "last_checked_at",
                    "last_error_message",
                    "cooldown_until",
                    "is_active",
                    "updated_at",
                ]
            )

        if not profile.auto_failover_enabled:
            return None

        all_proxies = list(TelegramProxyEndpoint.objects.filter(service=profile, is_enabled=True))
        candidates = select_failover_candidates(all_proxies, exclude_ids=exclude_ids, now=now)
        max_attempts = max(1, min(5, int(profile.max_failover_attempts or 3)))

        for candidate in candidates[:max_attempts]:
            pwd = decrypt_proxy_password(candidate.password_encrypted)
            res = TelegramProxyManager.probe_proxy_endpoint(
                protocol=candidate.protocol,
                host=candidate.host,
                port=candidate.port,
                username=candidate.username,
                password=pwd,
            )
            check_time = timezone.now()
            candidate.last_checked_at = check_time
            candidate.last_latency_ms = res["latency_ms"]
            if res["ok"]:
                candidate.health_status = TelegramProxyEndpoint.HealthStatus.HEALTHY
                candidate.last_error_message = ""
                candidate.consecutive_failures = 0
                candidate.cooldown_until = None
                candidate.save(
                    update_fields=[
                        "health_status",
                        "last_latency_ms",
                        "last_checked_at",
                        "last_error_message",
                        "consecutive_failures",
                        "cooldown_until",
                        "updated_at",
                    ]
                )
                TelegramProxyManager._assign_active_proxy_row(profile, candidate)
                profile.last_failover_at = check_time
                profile.last_error_message = ""
                profile.save(update_fields=["last_failover_at", "last_error_message", "updated_at"])
                TelegramProxyManager._audit(
                    level="warning",
                    actor_type="system",
                    actor_label=actor_label,
                    action="جایگزینی خودکار پروکسی تلگرام",
                    details=(
                        f"from={getattr(failed_proxy, 'name', 'none')} -> "
                        f"to={candidate.name} ({candidate.host}:{candidate.port}); "
                        f"latency_ms={res['latency_ms']}"
                    ),
                )
                return candidate

            cand_fail = min(10, int(candidate.consecutive_failures or 0) + 1)
            candidate.consecutive_failures = cand_fail
            candidate.health_status = TelegramProxyEndpoint.HealthStatus.UNHEALTHY
            candidate.last_error_message = res["error"]
            candidate.cooldown_until = check_time + timedelta(
                seconds=min(300, cooldown_base * (2 ** (cand_fail - 1)))
            )
            candidate.save(
                update_fields=[
                    "consecutive_failures",
                    "health_status",
                    "last_checked_at",
                    "last_latency_ms",
                    "last_error_message",
                    "cooldown_until",
                    "updated_at",
                ]
            )

        profile.active_proxy = None
        profile.last_error_message = sanitize_proxy_error(reason)
        profile.save(update_fields=["active_proxy", "last_error_message", "updated_at"])
        TelegramProxyManager._audit(
            level="error",
            actor_type="system",
            actor_label=actor_label,
            action="شکست جایگزینی خودکار پروکسی تلگرام",
            details=sanitize_proxy_error(reason),
        )
        return None

    @staticmethod
    def run_health_check_and_failover(*, actor_label: str = "admin") -> dict[str, Any]:
        from .models import TelegramProxyEndpoint

        profile = TelegramProxyManager.ensure_service_registry()
        proxies = list(TelegramProxyEndpoint.objects.filter(service=profile, is_enabled=True))
        results: list[dict[str, Any]] = []
        active_id = str(profile.active_proxy_id) if profile.active_proxy_id else ""
        active_failed = False

        for proxy_obj in proxies:
            res = TelegramProxyManager.test_saved_proxy(proxy_obj, actor_label=actor_label)
            results.append(res)
            if str(proxy_obj.id) == active_id and not res["ok"]:
                active_failed = True

        failover_to: str | None = None
        if profile.proxy_enabled and active_failed and profile.auto_failover_enabled:
            switched = TelegramProxyManager._attempt_auto_failover(
                profile,
                failed_proxy=profile.active_proxy,
                reason="بررسی دوره ای سلامت پروکسی فعال ناموفق بود.",
                actor_label=actor_label,
            )
            if switched is not None:
                failover_to = str(switched.id)

        profile.last_health_check_at = timezone.now()
        profile.save(update_fields=["last_health_check_at", "updated_at"])
        return {
            "checked_count": len(results),
            "results": results,
            "failover_to": failover_to,
            "checked_at": profile.last_health_check_at.isoformat(),
        }

    @staticmethod
    def execute_telegram_call(
        operation_name: str,
        fn: Callable[[], Any],
        *,
        idempotent: bool = True,
    ) -> Any:
        """
        Execute a TelegramAdapter operation through the central proxy manager.
        Handles failover cleanly while strictly preventing duplicate non-idempotent sends.
        """
        _install_telebot_custom_sender_once()
        central = load_central_config()
        timeout_s = central.telegram_proxy.timeout_seconds

        try:
            profile = TelegramProxyManager.ensure_service_registry()
        except Exception:
            proxy_url = (
                central.telegram_proxy.proxy_url
                if central.telegram_proxy.enabled and central.telegram_proxy.proxy_url
                else None
            )
            with TelegramProxyManager.proxy_override_context(proxy_url, timeout_s):
                return fn()

        try:
            proxy_url, active_proxy = TelegramProxyManager.resolve_effective_proxy_url()
        except ProxyFailoverExhaustedError:
            # Try automatic recovery from candidate proxies if pool exists
            recovered = TelegramProxyManager._attempt_auto_failover(
                profile,
                failed_proxy=profile.active_proxy,
                reason="هیچ پروکسی فعالی انتخاب نشده یا پروکسی فعلی در دوره انتظار بود.",
                actor_label="system",
            )
            if recovered is not None:
                pwd = decrypt_proxy_password(recovered.password_encrypted)
                proxy_url = build_proxy_url(
                    protocol=recovered.protocol,
                    host=recovered.host,
                    port=recovered.port,
                    username=recovered.username,
                    password=pwd,
                )
                active_proxy = recovered
            elif profile.fallback_to_direct:
                proxy_url = None
                active_proxy = None
            else:
                raise

        try:
            with TelegramProxyManager.proxy_override_context(proxy_url, timeout_s):
                return fn()
        except Exception as exc:
            if not profile.proxy_enabled:
                raise
            is_failover, safe_retry_send = is_transport_or_proxy_failure(exc)
            if not is_failover:
                raise

            # Record failure & try failover once to a healthy standby
            switched = TelegramProxyManager._attempt_auto_failover(
                profile,
                failed_proxy=active_proxy,
                reason=f"{operation_name}: {exc}",
                actor_label="system",
            )
            can_retry = idempotent or safe_retry_send
            if not can_retry:
                raise

            if switched is not None:
                pwd = decrypt_proxy_password(switched.password_encrypted)
                next_url = build_proxy_url(
                    protocol=switched.protocol,
                    host=switched.host,
                    port=switched.port,
                    username=switched.username,
                    password=pwd,
                )
                with TelegramProxyManager.proxy_override_context(next_url, timeout_s):
                    return fn()

            if profile.fallback_to_direct and active_proxy is not None:
                TelegramProxyManager._audit(
                    level="warning",
                    actor_type="system",
                    actor_label="system",
                    action="بازگشت موقت تلگرام به مسیر مستقیم",
                    details=f"operation={operation_name}",
                )
                with TelegramProxyManager.proxy_override_context(None, timeout_s):
                    return fn()

            raise
