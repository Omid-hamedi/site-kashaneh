"""Modular Telethon (MTProto) service, credential security, proxy resolution, and BaseBotAdapter implementation."""
from __future__ import annotations

import asyncio
import logging
import re
import threading
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from config.central_config import TelethonPlatformConfig, load_central_config
from config.env import is_placeholder_value

from .proxy_manager import (
    decrypt_proxy_password,
    mask_secret,
    sanitize_proxy_error,
    select_failover_candidates,
    verify_proxy_host_ssrf,
)

logger = logging.getLogger(__name__)

TELETHON_AUTH_MODES = ("bot_token", "user_session")
TELETHON_PROXY_MODES = ("central", "mtproto_first", "direct")
_API_HASH_RE = re.compile(r"^[0-9a-fA-F]{32}$")
_PHONE_RE = re.compile(r"^\+?[0-9]{7,18}$")


class TelethonValidationError(ValueError):
    """Raised when Telethon configuration or credential fields fail strict validation."""

    def __init__(self, field: str, message: str) -> None:
        self.field = field
        self.message = message
        super().__init__(message)


def normalize_telethon_auth_mode(value: str | None) -> str:
    clean = str(value or "").strip().lower()
    return clean if clean in TELETHON_AUTH_MODES else "bot_token"


def normalize_telethon_proxy_mode(value: str | None) -> str:
    clean = str(value or "").strip().lower()
    return clean if clean in TELETHON_PROXY_MODES else "central"


def mask_telethon_api_id(api_id: str | int | None) -> str:
    clean = str(api_id or "").strip()
    if not clean or is_placeholder_value(clean):
        return ""
    if len(clean) <= 3:
        return "*" * len(clean)
    return f"{clean[:2]}***{clean[-2:]}"


def sanitize_telethon_error(
    raw_message: str,
    *,
    api_id: str = "",
    api_hash: str = "",
    bot_token: str = "",
    session_string: str = "",
    phone_number: str = "",
    proxy_password: str = "",
    proxy_username: str = "",
) -> str:
    text = sanitize_proxy_error(
        str(raw_message or "").strip() or "خطا در ارتباط با سرور تلگرام (Telethon MTProto).",
        password=proxy_password,
        username=proxy_username,
        bot_token=bot_token,
    )
    for label, secret in (
        ("***API_HASH***", api_hash),
        ("***SESSION***", session_string),
        ("***PHONE***", phone_number),
    ):
        clean = str(secret or "").strip()
        if clean and len(clean) >= 4:
            text = text.replace(clean, label)
    clean_id = str(api_id or "").strip()
    if clean_id and len(clean_id) >= 5:
        text = text.replace(clean_id, "***API_ID***")
    return text[:450]


def validate_telethon_credentials_input(
    *,
    auth_mode: str | None = None,
    proxy_mode: str | None = None,
    api_id: str | int | None = None,
    api_hash: str | None = None,
    bot_token: str | None = None,
    session_string: str | None = None,
    phone_number: str | None = None,
    flood_sleep_threshold: int | None = None,
) -> dict[str, Any]:
    normalized_auth = normalize_telethon_auth_mode(auth_mode)
    normalized_proxy = normalize_telethon_proxy_mode(proxy_mode)

    clean_api_id = str(api_id or "").strip()
    if clean_api_id and not is_placeholder_value(clean_api_id):
        if not clean_api_id.isdigit() or int(clean_api_id) <= 0:
            raise TelethonValidationError("api_id", "شناسه API ID تلگرام باید یک عدد صحیح مثبت باشد.")

    clean_api_hash = str(api_hash or "").strip()
    if clean_api_hash and not is_placeholder_value(clean_api_hash):
        if not _API_HASH_RE.match(clean_api_hash):
            raise TelethonValidationError(
                "api_hash",
                "مقدار API Hash تلگرام باید یک رشته هگز ۳۲ کاراکتری معتبر باشد.",
            )

    clean_bot_token = str(bot_token or "").strip()
    if clean_bot_token and not is_placeholder_value(clean_bot_token):
        if ":" not in clean_bot_token or len(clean_bot_token) < 16 or " " in clean_bot_token:
            raise TelethonValidationError(
                "bot_token",
                "فرمت Bot Token تلگرام نامعتبر است.",
            )

    clean_session = str(session_string or "").strip()
    if clean_session and not is_placeholder_value(clean_session):
        if len(clean_session) < 20 or " " in clean_session:
            raise TelethonValidationError(
                "session_string",
                "فرمت StringSession نامعتبر است.",
            )

    clean_phone = str(phone_number or "").strip()
    if clean_phone and not is_placeholder_value(clean_phone):
        compact_phone = clean_phone.replace(" ", "").replace("-", "")
        if not _PHONE_RE.match(compact_phone):
            raise TelethonValidationError(
                "phone_number",
                "شماره تلفن حساب Telethon نامعتبر است (مثال: +989140000000).",
            )
        clean_phone = compact_phone

    threshold = 60
    if flood_sleep_threshold is not None:
        try:
            threshold = int(flood_sleep_threshold)
        except (TypeError, ValueError) as exc:
            raise TelethonValidationError(
                "flood_sleep_threshold",
                "آستانه توقف FloodWait باید عدد صحیح باشد.",
            ) from exc
        if threshold < 0 or threshold > 300:
            raise TelethonValidationError(
                "flood_sleep_threshold",
                "آستانه توقف FloodWait باید بین ۰ تا ۳۰۰ ثانیه باشد.",
            )

    return {
        "auth_mode": normalized_auth,
        "proxy_mode": normalized_proxy,
        "api_id": "" if is_placeholder_value(clean_api_id) else clean_api_id,
        "api_hash": "" if is_placeholder_value(clean_api_hash) else clean_api_hash,
        "bot_token": "" if is_placeholder_value(clean_bot_token) else clean_bot_token,
        "session_string": "" if is_placeholder_value(clean_session) else clean_session,
        "phone_number": "" if is_placeholder_value(clean_phone) else clean_phone,
        "flood_sleep_threshold": threshold,
    }


def resolve_telethon_runtime_secrets(
    telethon_cfg: Any | None = None,
    central_platform: TelethonPlatformConfig | None = None,
) -> dict[str, Any]:
    """
    Resolve effective Telethon credentials safely without leaking plaintext upstream.
    Prefers encrypted panel-saved TelethonAccountConfig values and falls back to env config.
    """
    if central_platform is None:
        central_platform = load_central_config().telegram_supplemental

    db_api_id = ""
    db_api_hash = ""
    db_bot_token = ""
    db_session_string = ""
    db_phone = ""
    has_db_any = False

    if telethon_cfg is not None:
        db_api_id = decrypt_proxy_password(getattr(telethon_cfg, "api_id_encrypted", ""))
        db_api_hash = decrypt_proxy_password(getattr(telethon_cfg, "api_hash_encrypted", ""))
        db_bot_token = decrypt_proxy_password(getattr(telethon_cfg, "bot_token_encrypted", ""))
        db_session_string = decrypt_proxy_password(
            getattr(telethon_cfg, "session_string_encrypted", "")
        )
        db_phone = decrypt_proxy_password(getattr(telethon_cfg, "phone_number_encrypted", ""))
        has_db_any = any((db_api_id, db_api_hash, db_bot_token, db_session_string, db_phone))

    env_api_id = "" if is_placeholder_value(central_platform.api_id) else central_platform.api_id.strip()
    env_api_hash = (
        "" if is_placeholder_value(central_platform.api_hash) else central_platform.api_hash.strip()
    )
    env_bot_token = (
        "" if is_placeholder_value(central_platform.bot_token) else central_platform.bot_token.strip()
    )
    env_session_string = (
        ""
        if is_placeholder_value(central_platform.session_string)
        else central_platform.session_string.strip()
    )
    env_phone = (
        ""
        if is_placeholder_value(central_platform.phone_number)
        else central_platform.phone_number.strip()
    )
    has_env_any = any((env_api_id, env_api_hash, env_bot_token, env_session_string, env_phone))

    api_id = db_api_id or env_api_id
    api_hash = db_api_hash or env_api_hash
    bot_token = db_bot_token or env_bot_token
    session_string = db_session_string or env_session_string
    phone_number = db_phone or env_phone

    auth_mode = normalize_telethon_auth_mode(
        getattr(telethon_cfg, "auth_mode", "") or central_platform.auth_mode
    )
    proxy_mode = normalize_telethon_proxy_mode(
        getattr(telethon_cfg, "proxy_mode", "") or central_platform.proxy_mode
    )
    session_name = (
        str(getattr(telethon_cfg, "session_name", "") or "kashaneh_supplemental").strip()
        or "kashaneh_supplemental"
    )
    session_dir = str(central_platform.session_dir or "").strip()
    session_file_exists = False
    if session_dir:
        candidate_session_file = Path(session_dir) / f"{session_name}.session"
        session_file_exists = candidate_session_file.exists()

    active_secret = bot_token if auth_mode == "bot_token" else session_string
    has_active_auth = bool(active_secret) or (auth_mode == "user_session" and session_file_exists)
    credentials_ready = bool(api_id and api_id.isdigit() and api_hash and has_active_auth)

    credential_source = "panel" if has_db_any else ("env" if has_env_any else "none")
    return {
        "auth_mode": auth_mode,
        "proxy_mode": proxy_mode,
        "api_id": api_id,
        "api_hash": api_hash,
        "bot_token": bot_token,
        "session_string": session_string,
        "phone_number": phone_number,
        "active_secret": active_secret,
        "session_name": session_name,
        "session_dir": session_dir,
        "session_file_exists": session_file_exists,
        "device_model": str(getattr(telethon_cfg, "device_model", "") or "Kashaneh Server MTProto"),
        "system_version": str(getattr(telethon_cfg, "system_version", "") or "Linux"),
        "app_version": str(getattr(telethon_cfg, "app_version", "") or "7.0"),
        "use_large_media_upload": bool(getattr(telethon_cfg, "use_large_media_upload", True)),
        "auto_reconnect": bool(getattr(telethon_cfg, "auto_reconnect", True)),
        "flood_sleep_threshold": int(getattr(telethon_cfg, "flood_sleep_threshold", 60) or 60),
        "last_dc_id": getattr(telethon_cfg, "last_dc_id", None),
        "credential_source": credential_source,
        "credentials_ready": credentials_ready,
    }


def mask_telethon_config_for_admin(
    telethon_cfg: Any | None = None,
    central_platform: TelethonPlatformConfig | None = None,
) -> dict[str, Any]:
    """Build masked metadata safe for Admin REST responses (zero plaintext secrets)."""
    resolved = resolve_telethon_runtime_secrets(telethon_cfg, central_platform)
    return {
        "runtime_engine": "telethon_mtproto",
        "auth_mode": resolved["auth_mode"],
        "proxy_mode": resolved["proxy_mode"],
        "credential_source": resolved["credential_source"],
        "credentials_ready": resolved["credentials_ready"],
        "has_api_id": bool(resolved["api_id"]),
        "api_id_masked": mask_telethon_api_id(resolved["api_id"]),
        "has_api_hash": bool(resolved["api_hash"]),
        "api_hash_masked": mask_secret(resolved["api_hash"]),
        "has_bot_token": bool(resolved["bot_token"]),
        "bot_token_masked": mask_secret(resolved["bot_token"]),
        "has_session_string": bool(resolved["session_string"]) or bool(resolved["session_file_exists"]),
        "session_string_masked": mask_secret(resolved["session_string"]),
        "has_phone_number": bool(resolved["phone_number"]),
        "phone_number_masked": mask_secret(resolved["phone_number"]),
        "session_name": resolved["session_name"],
        "device_model": resolved["device_model"],
        "system_version": resolved["system_version"],
        "app_version": resolved["app_version"],
        "use_large_media_upload": resolved["use_large_media_upload"],
        "auto_reconnect": resolved["auto_reconnect"],
        "flood_sleep_threshold": resolved["flood_sleep_threshold"],
        "last_dc_id": resolved["last_dc_id"],
    }


def build_telethon_proxy_spec(
    *,
    protocol: str,
    host: str,
    port: int,
    username: str = "",
    password_or_secret: str = "",
    name: str = "",
    allow_localhost: bool = False,
) -> dict[str, Any]:
    """Convert a SOCKS5 / HTTP / HTTPS / MTProto endpoint into a Telethon connection spec."""
    proto = str(protocol or "").strip().lower()
    clean_host = str(host or "").strip().strip("[]").lower()
    port_num = int(port)
    verify_proxy_host_ssrf(clean_host, port_num, allow_localhost=allow_localhost)

    if proto == "mtproto":
        secret = str(password_or_secret or "").strip()
        if not secret:
            raise ValueError("کلید Secret برای پروکسی MTProto خالی است.")
        return {
            "kind": "mtproto",
            "protocol": "mtproto",
            "host": clean_host,
            "port": port_num,
            "secret": secret,
            "name": name or f"MTProto {clean_host}:{port_num}",
            "endpoint_label": f"mtproto://{clean_host}:{port_num}",
            "username": "",
            "password": "",
        }

    if proto not in {"socks5", "socks5h", "http", "https"}:
        raise ValueError(f"پروتکل پروکسی در Telethon پشتیبانی نمی شود: {proto}")

    proxy_type = "socks5" if proto in {"socks5", "socks5h"} else "http"
    return {
        "kind": "pysocks",
        "protocol": proto,
        "proxy_type": proxy_type,
        "host": clean_host,
        "port": port_num,
        "rdns": proto != "http",
        "username": (username or "").strip(),
        "password": password_or_secret or "",
        "name": name or f"{proto.upper()} {clean_host}:{port_num}",
        "endpoint_label": f"{proto}://{clean_host}:{port_num}",
    }


def resolve_telethon_proxy_candidates(
    *,
    proxy_mode: str,
    profile: Any | None = None,
    endpoints: list[Any] | None = None,
    central_proxy_url: str = "",
    allow_localhost: bool = False,
    now: Any | None = None,
) -> list[dict[str, Any]]:
    """
    Determine ordered transport candidates for Telethon according to proxy_mode:
    - direct: direct MTProto connection only
    - mtproto_first: MTProto proxies first, then SOCKS5/HTTP(S) proxies, then env fallback / direct
    - central: active/standby SOCKS5/HTTP(S) proxies first, then MTProto proxies, then env fallback / direct
    """
    normalized_mode = normalize_telethon_proxy_mode(proxy_mode)
    direct_spec = {
        "kind": "direct",
        "protocol": "direct",
        "name": "اتصال مستقیم (Direct MTProto)",
        "endpoint_label": "direct",
        "username": "",
        "password": "",
    }
    if normalized_mode == "direct":
        return [direct_spec]

    proxy_enabled = bool(getattr(profile, "proxy_enabled", False)) if profile is not None else False
    fallback_to_direct = bool(getattr(profile, "fallback_to_direct", True)) if profile is not None else True
    items = list(endpoints or [])

    mtproto_specs: list[dict[str, Any]] = []
    for item in sorted(items, key=lambda p: (int(getattr(p, "priority", 10)), str(getattr(p, "id", "")))):
        if str(getattr(item, "protocol", "")).strip().lower() != "mtproto":
            continue
        pwd = (
            getattr(item, "password", None)
            or decrypt_proxy_password(getattr(item, "password_encrypted", ""))
        )
        if not pwd:
            continue
        try:
            mtproto_specs.append(
                build_telethon_proxy_spec(
                    protocol="mtproto",
                    host=str(getattr(item, "host", "")),
                    port=int(getattr(item, "port", 443)),
                    password_or_secret=str(pwd),
                    name=str(getattr(item, "name", "")),
                    allow_localhost=allow_localhost,
                )
            )
        except Exception:
            continue

    socks_http_ordered: list[Any] = []
    active_proxy = getattr(profile, "active_proxy", None) if profile is not None else None
    exclude_ids: set[str] = set()
    if (
        active_proxy is not None
        and bool(getattr(active_proxy, "is_enabled", True))
        and str(getattr(active_proxy, "protocol", "")).lower() != "mtproto"
    ):
        socks_http_ordered.append(active_proxy)
        exclude_ids.add(str(getattr(active_proxy, "id", "")))

    socks_http_ordered.extend(
        select_failover_candidates(items, exclude_ids=exclude_ids, now=now)
    )

    socks_http_specs: list[dict[str, Any]] = []
    for item in socks_http_ordered:
        pwd = (
            getattr(item, "password", None)
            or decrypt_proxy_password(getattr(item, "password_encrypted", ""))
        )
        try:
            socks_http_specs.append(
                build_telethon_proxy_spec(
                    protocol=str(getattr(item, "protocol", "socks5")),
                    host=str(getattr(item, "host", "")),
                    port=int(getattr(item, "port", 1080)),
                    username=str(getattr(item, "username", "")),
                    password_or_secret=str(pwd or ""),
                    name=str(getattr(item, "name", "")),
                    allow_localhost=allow_localhost,
                )
            )
        except Exception:
            continue

    env_specs: list[dict[str, Any]] = []
    if central_proxy_url:
        parsed = urlparse(central_proxy_url)
        if parsed.scheme and parsed.hostname and parsed.port:
            try:
                env_specs.append(
                    build_telethon_proxy_spec(
                        protocol=parsed.scheme,
                        host=parsed.hostname,
                        port=int(parsed.port),
                        username=parsed.username or "",
                        password_or_secret=parsed.password or "",
                        name="پروکسی فایل env",
                        allow_localhost=allow_localhost,
                    )
                )
            except Exception:
                pass

    candidates: list[dict[str, Any]] = []
    if normalized_mode == "mtproto_first":
        candidates.extend(mtproto_specs)
        candidates.extend(socks_http_specs)
        candidates.extend(env_specs)
    else:
        if proxy_enabled or env_specs:
            candidates.extend(socks_http_specs)
            candidates.extend(env_specs)
            candidates.extend(mtproto_specs)
        else:
            candidates.append(direct_spec)
            candidates.extend(mtproto_specs)
            candidates.extend(socks_http_specs)
            return candidates

    if fallback_to_direct or not candidates:
        candidates.append(direct_spec)
    return candidates


def _to_telethon_client_transport_kwargs(spec: dict[str, Any]) -> dict[str, Any]:
    kind = spec.get("kind")
    if kind == "mtproto":
        from telethon.network.connection import ConnectionTcpMTProxyRandomizedIntermediate

        return {
            "connection": ConnectionTcpMTProxyRandomizedIntermediate,
            "proxy": (spec["host"], int(spec["port"]), spec["secret"]),
        }
    if kind == "pysocks":
        import socks

        sock_type = socks.SOCKS5 if spec.get("proxy_type") == "socks5" else socks.HTTP
        proxy_tuple: tuple[Any, ...] = (
            sock_type,
            spec["host"],
            int(spec["port"]),
            bool(spec.get("rdns", True)),
            spec.get("username") or None,
            spec.get("password") or None,
        )
        return {"proxy": proxy_tuple}
    return {}


def _resolve_telethon_destination(destination: str) -> Any:
    clean = str(destination or "").strip()
    if not clean:
        return clean
    if clean.lstrip("-").isdigit():
        return int(clean)
    return clean


def _build_telethon_inline_buttons(buttons: list[list[dict[str, str]]] | None):
    if not buttons:
        return None
    from telethon import Button

    rows: list[list[Any]] = []
    for row in buttons:
        row_items: list[Any] = []
        for btn in row:
            text = str(btn.get("text") or "").strip()
            if not text:
                continue
            if btn.get("url"):
                row_items.append(Button.url(text, str(btn["url"])))
                continue
            cb_id = str(btn.get("id") or btn.get("callback_data") or "").strip()
            if not cb_id:
                continue
            row_items.append(Button.inline(text, data=cb_id.encode("utf-8")[:64]))
        if row_items:
            rows.append(row_items)
    return rows or None


class TelethonAdapter:
    """
    Independent MTProto adapter powered by Telethon for «تلگرام مکمل» (`telegram_supplemental`).
    Supports both Bot Token and User Session modes, MTProto/SOCKS5/HTTP(S) proxies,
    large/album media publishing, edit, remote delete, and event-driven messaging.
    """

    platform = "telegram_supplemental"

    def __init__(self, central_platform: TelethonPlatformConfig | None = None) -> None:
        self.cfg = central_platform or load_central_config().telegram_supplemental

    def load_runtime_bundle(self) -> dict[str, Any]:
        from .models import BotChannelConfig, ExternalServiceProfile, TelegramProxyEndpoint, TelethonAccountConfig
        from .proxy_manager import TelegramProxyManager

        central = load_central_config()
        channel_cfg = (
            BotChannelConfig.objects.select_related("telethon_config")
            .filter(platform=self.platform)
            .first()
        )
        telethon_cfg = None
        if channel_cfg is not None:
            telethon_cfg = getattr(channel_cfg, "telethon_config", None)
            if telethon_cfg is None:
                telethon_cfg, _ = TelethonAccountConfig.objects.get_or_create(channel=channel_cfg)

        secrets = resolve_telethon_runtime_secrets(telethon_cfg, central.telegram_supplemental)
        try:
            profile = TelegramProxyManager.ensure_service_registry()
            endpoints = list(
                TelegramProxyEndpoint.objects.filter(service=profile).order_by("priority", "created_at")
            )
        except Exception:
            profile = None
            endpoints = []

        proxy_candidates = resolve_telethon_proxy_candidates(
            proxy_mode=secrets["proxy_mode"],
            profile=profile,
            endpoints=endpoints,
            central_proxy_url=central.telegram_proxy.proxy_url,
            allow_localhost=central.telegram_proxy.allow_localhost,
        )
        return {
            "channel_cfg": channel_cfg,
            "telethon_cfg": telethon_cfg,
            "secrets": secrets,
            "proxy_candidates": proxy_candidates,
            "timeout_seconds": max(10, int(central.telegram_proxy.timeout_seconds or 15)),
        }

    def _require_ready_secrets(self, bundle: dict[str, Any]) -> dict[str, Any]:
        from .adapters import BotConfigurationError

        secrets = bundle["secrets"]
        if not secrets["api_id"] or not secrets["api_hash"]:
            raise BotConfigurationError(
                "اطلاعات API ID و API Hash برای ربات تلگرام مکمل (Telethon) تنظیم نشده است."
            )
        if secrets["auth_mode"] == "bot_token" and not secrets["bot_token"]:
            raise BotConfigurationError(
                "توکن ربات تلگرام مکمل برای حالت احراز هویت ربات (Bot Token) وارد نشده است."
            )
        if (
            secrets["auth_mode"] == "user_session"
            and not secrets["session_string"]
            and not secrets["session_file_exists"]
        ):
            raise BotConfigurationError(
                "StringSession یا فایل نشست فعال برای حالت حساب کاربری Telethon ثبت نشده است."
            )
        return secrets

    def _wrap_telethon_error(self, exc: Exception, secrets: dict[str, Any], spec: dict[str, Any] | None = None):
        from .adapters import (
            BotAdapterError,
            BotAuthenticationError,
            BotConfigurationError,
            BotNetworkError,
        )

        if isinstance(exc, BotAdapterError):
            return exc
        msg = sanitize_telethon_error(
            str(exc),
            api_id=secrets.get("api_id", ""),
            api_hash=secrets.get("api_hash", ""),
            bot_token=secrets.get("bot_token", ""),
            session_string=secrets.get("session_string", ""),
            phone_number=secrets.get("phone_number", ""),
            proxy_password=(spec or {}).get("password", ""),
            proxy_username=(spec or {}).get("username", ""),
        )
        lowered = msg.lower()
        cls_name = type(exc).__name__.lower()
        if any(
            token in cls_name or token in lowered
            for token in (
                "apiidinvalid",
                "accesstokeninvalid",
                "accesstokenexpired",
                "authkey",
                "unauthorized",
                "sessionrevoked",
                "sessionexpired",
                "userdeactivated",
            )
        ):
            return BotAuthenticationError(f"احراز هویت Telethon نامعتبر یا منقضی شده است: {msg}")
        if "timeout" in cls_name or "timed out" in lowered:
            return BotNetworkError(f"مهلت اتصال Telethon به پایان رسید: {msg}", is_timeout=True)
        if any(
            tok in cls_name or tok in lowered
            for tok in ("connection", "proxy", "socks", "oserror", "floodwait", "network")
        ):
            return BotNetworkError(f"خطای شبکه/پروکسی در Telethon: {msg}", is_timeout=False)
        if "telethon" in lowered and "install" in lowered:
            return BotConfigurationError(msg)
        return BotAdapterError(msg or "خطا در اجرای عملیات ربات تلگرام مکمل (Telethon).")

    def create_telethon_client(
        self,
        *,
        secrets: dict[str, Any],
        proxy_spec: dict[str, Any],
        timeout_seconds: int = 15,
    ):
        from .adapters import BotConfigurationError

        try:
            from telethon import TelegramClient
            from telethon.sessions import StringSession
        except ImportError as exc:
            raise BotConfigurationError(
                "کتابخانه Telethon در محیط پایتون نصب نیست."
            ) from exc

        if secrets["session_string"]:
            session_obj: Any = StringSession(secrets["session_string"])
        elif secrets["auth_mode"] == "bot_token":
            session_obj = StringSession()
        else:
            session_dir = Path(secrets["session_dir"] or "/app/telethon_sessions")
            session_dir.mkdir(parents=True, exist_ok=True)
            session_obj = str(session_dir / secrets["session_name"])

        transport_kwargs = _to_telethon_client_transport_kwargs(proxy_spec)
        return TelegramClient(
            session_obj,
            int(secrets["api_id"]),
            secrets["api_hash"],
            device_model=secrets["device_model"],
            system_version=secrets["system_version"],
            app_version=secrets["app_version"],
            flood_sleep_threshold=int(secrets["flood_sleep_threshold"]),
            timeout=timeout_seconds,
            connection_retries=2,
            request_retries=2,
            auto_reconnect=bool(secrets["auto_reconnect"]),
            **transport_kwargs,
        )

    async def start_client_with_spec(
        self,
        *,
        secrets: dict[str, Any],
        proxy_spec: dict[str, Any],
        timeout_seconds: int = 15,
    ):
        from .adapters import BotAuthenticationError

        client = self.create_telethon_client(
            secrets=secrets,
            proxy_spec=proxy_spec,
            timeout_seconds=timeout_seconds,
        )
        await client.connect()
        try:
            if not await client.is_user_authorized():
                if secrets["auth_mode"] == "bot_token" and secrets["bot_token"]:
                    await client.sign_in(bot_token=secrets["bot_token"])
                else:
                    raise BotAuthenticationError(
                        "نشست کاربری Telethon احراز هویت نشده است؛ لطفا StringSession معتبر وارد کنید."
                    )
            return client
        except Exception:
            await client.disconnect()
            raise

    def _run_async(self, coro_factory):
        try:
            asyncio.get_running_loop()
            in_running_loop = True
        except RuntimeError:
            in_running_loop = False

        if not in_running_loop:
            return asyncio.run(coro_factory())

        result_box: dict[str, Any] = {}
        err_box: dict[str, BaseException] = {}

        def _runner() -> None:
            try:
                result_box["value"] = asyncio.run(coro_factory())
            except BaseException as exc:  # pragma: no cover - defensive thread bridge
                err_box["exc"] = exc

        thread = threading.Thread(target=_runner, daemon=True)
        thread.start()
        thread.join()
        if "exc" in err_box:
            raise err_box["exc"]
        return result_box.get("value")

    def _execute_across_proxy_candidates(self, op_coro):
        from .adapters import BotAuthenticationError, BotConfigurationError

        bundle = self.load_runtime_bundle()
        secrets = self._require_ready_secrets(bundle)
        candidates = bundle["proxy_candidates"]
        timeout_seconds = bundle["timeout_seconds"]

        async def _runner():
            last_exc: Exception | None = None
            for spec in candidates:
                client = None
                try:
                    client = await self.start_client_with_spec(
                        secrets=secrets,
                        proxy_spec=spec,
                        timeout_seconds=timeout_seconds,
                    )
                    res = await op_coro(client, secrets, spec)
                    telethon_cfg = bundle.get("telethon_cfg")
                    dc_id = getattr(getattr(client, "session", None), "dc_id", None)
                    if telethon_cfg is not None and dc_id and telethon_cfg.last_dc_id != dc_id:
                        try:
                            telethon_cfg.last_dc_id = int(dc_id)
                            telethon_cfg.save(update_fields=["last_dc_id", "updated_at"])
                        except Exception:
                            pass
                    return res
                except Exception as exc:
                    wrapped = self._wrap_telethon_error(exc, secrets, spec)
                    if isinstance(wrapped, (BotAuthenticationError, BotConfigurationError)):
                        raise wrapped from exc
                    last_exc = wrapped
                    logger.warning(
                        "Telethon transport attempt failed (%s): %s",
                        spec.get("endpoint_label"),
                        wrapped,
                    )
                finally:
                    if client is not None:
                        try:
                            await client.disconnect()
                        except Exception:
                            pass
            if last_exc is not None:
                raise last_exc
            raise RuntimeError("هیچ مسیر اتصالی برای ربات تلگرام مکمل در دسترس نیست.")

        return self._run_async(_runner)

    def check_connection(self) -> dict[str, Any]:
        async def _op(client, _secrets, spec):
            me = await client.get_me()
            username = str(getattr(me, "username", "") or "").strip()
            dc_id = getattr(getattr(client, "session", None), "dc_id", None)
            first_name = str(getattr(me, "first_name", "") or "").strip()
            return {
                "ok": True,
                "bot_id": str(getattr(me, "id", "") or ""),
                "username": f"@{username}" if username else "",
                "first_name": first_name,
                "is_bot": bool(getattr(me, "bot", False)),
                "dc_id": dc_id,
                "transport": spec.get("endpoint_label", "direct"),
                "webhook_url": "",
            }

        return self._execute_across_proxy_candidates(_op)

    def send_reply(
        self,
        *,
        chat_id: str | int,
        text: str,
        buttons: list[list[dict[str, str]]] | None = None,
        reply_to_message_id: str | int | None = None,
    ) -> str:
        target = _resolve_telethon_destination(str(chat_id))
        telethon_buttons = _build_telethon_inline_buttons(buttons)
        reply_id: int | None = None
        if reply_to_message_id is not None and str(reply_to_message_id).isdigit():
            reply_id = int(str(reply_to_message_id))

        async def _op(client, _secrets, _spec):
            msg = await client.send_message(
                target,
                text[:4096],
                buttons=telethon_buttons,
                reply_to=reply_id,
                link_preview=False,
            )
            return str(getattr(msg, "id", "") or "")

        return self._execute_across_proxy_candidates(_op)

    def send_post(
        self,
        *,
        destination: str,
        caption: str,
        media_file_paths: list[dict[str, str]] | None = None,
    ) -> str:
        from .adapters import BotConfigurationError

        clean_dest = str(destination or "").strip()
        if not clean_dest:
            raise BotConfigurationError("شناسه مقصد برای ربات تلگرام مکمل خالی است.")
        target = _resolve_telethon_destination(clean_dest)
        media_list = [
            m for m in (media_file_paths or []) if isinstance(m, dict) and m.get("path")
        ]

        async def _op(client, secrets, _spec):
            entity = await client.get_input_entity(target)
            files = [str(m["path"]) for m in media_list[:10]]
            if files:
                if len(files) > 1 and secrets.get("use_large_media_upload", True):
                    sent = await client.send_file(
                        entity,
                        file=files,
                        caption=caption[:1024],
                        force_document=False,
                    )
                    first_msg = sent[0] if isinstance(sent, list) else sent
                    return str(getattr(first_msg, "id", "") or "")
                sent = await client.send_file(
                    entity,
                    file=files[0],
                    caption=caption[:1024],
                    force_document=False,
                )
                return str(getattr(sent, "id", "") or "")

            sent = await client.send_message(entity, caption[:4096], link_preview=False)
            return str(getattr(sent, "id", "") or "")

        return self._execute_across_proxy_candidates(_op)

    def edit_post(self, *, destination: str, external_message_id: str, caption: str) -> None:
        from .adapters import BotConfigurationError

        clean_dest = str(destination or "").strip()
        if not clean_dest:
            raise BotConfigurationError("شناسه مقصد برای ویرایش پیام ربات تلگرام مکمل خالی است.")
        target = _resolve_telethon_destination(clean_dest)
        msg_id = int(str(external_message_id))

        async def _op(client, _secrets, _spec):
            entity = await client.get_input_entity(target)
            await client.edit_message(entity, msg_id, text=caption[:1024], link_preview=False)

        self._execute_across_proxy_candidates(_op)

    def delete_post(self, *, destination: str, external_message_id: str) -> None:
        from .adapters import BotConfigurationError

        clean_dest = str(destination or "").strip()
        if not clean_dest:
            raise BotConfigurationError("شناسه مقصد برای حذف پیام ربات تلگرام مکمل خالی است.")
        target = _resolve_telethon_destination(clean_dest)
        msg_id = int(str(external_message_id))

        async def _op(client, _secrets, _spec):
            entity = await client.get_input_entity(target)
            await client.delete_messages(entity, [msg_id], revoke=True)

        self._execute_across_proxy_candidates(_op)

    def verify_channel_access(self, channel_ref: str) -> dict[str, Any]:
        from .adapters import BotConfigurationError

        clean_dest = str(channel_ref or "").strip()
        if not clean_dest:
            raise BotConfigurationError("شناسه یا نام کاربری کانال برای تلگرام مکمل خالی است.")
        target = _resolve_telethon_destination(clean_dest)

        async def _op(client, _secrets, _spec):
            entity = await client.get_entity(target)
            me = await client.get_me()
            perms = await client.get_permissions(entity, me)
            raw_id = getattr(entity, "id", "")
            chat_id = str(raw_id or clean_dest)
            if str(chat_id).isdigit() and not str(chat_id).startswith("-100"):
                chat_id = f"-100{chat_id}"
            title = str(getattr(entity, "title", "") or getattr(entity, "first_name", "") or clean_dest)
            uname = str(getattr(entity, "username", "") or "").strip()
            username = f"@{uname.lstrip('@')}" if uname else ""
            is_creator = bool(getattr(perms, "is_creator", False))
            is_admin = bool(is_creator or getattr(perms, "is_admin", False))
            can_post = bool(is_creator or getattr(perms, "post_messages", False))
            permissions = {
                "canPostMessages": can_post,
                "canEditMessages": bool(is_creator or getattr(perms, "edit_messages", False)),
                "canDeleteMessages": bool(is_creator or getattr(perms, "delete_messages", False)),
                "canManageChat": bool(is_admin),
            }
            if not is_admin:
                return {
                    "chat_id": chat_id,
                    "title": title,
                    "username": username,
                    "status": "missing_permissions",
                    "permissions": permissions,
                    "error": "حساب یا ربات تلگرام مکمل هنوز مدیر این کانال نیست.",
                }
            if not can_post:
                return {
                    "chat_id": chat_id,
                    "title": title,
                    "username": username,
                    "status": "missing_permissions",
                    "permissions": permissions,
                    "error": "دسترسی ارسال پست در این کانال برای تلگرام مکمل فعال نیست.",
                }
            return {
                "chat_id": chat_id,
                "title": title,
                "username": username,
                "status": "connected",
                "permissions": permissions,
                "error": "",
            }

        return self._execute_across_proxy_candidates(_op)
