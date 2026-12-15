"""Honest runtime status computation and active API connection checks for bots."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from config.central_config import BotPlatformConfig, TelethonPlatformConfig
from config.env import is_placeholder_value


def evaluate_bot_runtime_status(
    *,
    enabled: bool,
    env_enabled: bool,
    token_or_secret: str,
    stored_connection_status: str,
    polling_active: bool,
    last_heartbeat_at: datetime | None,
    last_successful_api_at: datetime | None,
    last_error_at: datetime | None,
    last_error_message: str,
    heartbeat_ttl_seconds: int = 60,
    now: datetime | None = None,
    token_configured_override: bool | None = None,
    missing_credentials_reason: str = "",
) -> dict[str, Any]:
    """
    Compute honest connection status from Heartbeat freshness + API verification.
    A token alone NEVER yields `connected`; the polling listener heartbeat must be fresh.
    """
    current_time = now
    if current_time is None:
        from django.utils import timezone

        current_time = timezone.now()

    token_configured = (
        bool(token_configured_override)
        if token_configured_override is not None
        else not is_placeholder_value(token_or_secret)
    )
    effective_enabled = bool(enabled or env_enabled)

    heartbeat_age_seconds: int | None = None
    heartbeat_fresh = False
    if last_heartbeat_at is not None:
        delta = (current_time - last_heartbeat_at).total_seconds()
        heartbeat_age_seconds = max(0, int(delta))
        heartbeat_fresh = heartbeat_age_seconds <= max(10, heartbeat_ttl_seconds)

    if not effective_enabled:
        return {
            "connection_status": "disconnected",
            "status_reason": "ربات در تنظیمات پنل یا پیکربندی محیط غیرفعال است.",
            "token_configured": token_configured,
            "env_enabled": env_enabled,
            "listener_active": False,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    if not token_configured:
        return {
            "connection_status": "error",
            "status_reason": missing_credentials_reason
            or "توکن ربات در فایل env تنظیم نشده یا دارای مقدار نمونه است.",
            "token_configured": False,
            "env_enabled": env_enabled,
            "listener_active": False,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    has_recent_error = bool(last_error_message.strip()) and (
        last_error_at is not None
        and (last_heartbeat_at is None or last_error_at >= last_heartbeat_at)
    )
    if stored_connection_status == "error" and has_recent_error:
        return {
            "connection_status": "error",
            "status_reason": last_error_message.strip(),
            "token_configured": True,
            "env_enabled": env_enabled,
            "listener_active": False,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    if stored_connection_status == "connecting" and heartbeat_fresh:
        return {
            "connection_status": "connecting",
            "status_reason": "سرویس دریافت پیام در حال برقراری اتصال اولیه با سرور پیام رسان است.",
            "token_configured": True,
            "env_enabled": env_enabled,
            "listener_active": False,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    if polling_active and heartbeat_fresh and last_successful_api_at is not None:
        return {
            "connection_status": "connected",
            "status_reason": "سرویس دریافت پیام (Long Polling / MTProto) فعال و پاسخگویی برقرار است.",
            "token_configured": True,
            "env_enabled": env_enabled,
            "listener_active": True,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    if last_successful_api_at is not None:
        return {
            "connection_status": "disconnected",
            "status_reason": "اتصال API تایید شده است، اما سرویس دریافت پیام (Listener) فعال نیست یا Heartbeat منقضی شده است.",
            "token_configured": True,
            "env_enabled": env_enabled,
            "listener_active": False,
            "heartbeat_age_seconds": heartbeat_age_seconds,
        }

    return {
        "connection_status": "disconnected",
        "status_reason": "اطلاعات احراز هویت ثبت شده است، اما سرویس دریافت پیام هنوز راه اندازی نشده است.",
        "token_configured": True,
        "env_enabled": env_enabled,
        "listener_active": False,
        "heartbeat_age_seconds": heartbeat_age_seconds,
    }


def resolve_bot_runtime_token(
    cfg: Any | None,
    central_platform: BotPlatformConfig | TelethonPlatformConfig | None,
) -> dict[str, Any]:
    """
    Resolve effective runtime token for any bot platform (`telegram`, `rubika`, `telegram_supplemental`).
    Database-stored encrypted token from the Admin panel always overrides `.env` fallback.
    """
    from .proxy_manager import decrypt_proxy_password, mask_secret

    platform = str(getattr(cfg, "platform", "") or "")
    if platform == "telegram_supplemental":
        from .telethon_service import resolve_telethon_runtime_secrets

        telethon_cfg = getattr(cfg, "telethon_config", None) if cfg is not None else None
        resolved = resolve_telethon_runtime_secrets(telethon_cfg, central_platform)  # type: ignore[arg-type]
        raw_env_token = (
            str(getattr(central_platform, "bot_token", "") or "").strip()
            if central_platform
            else ""
        )
        env_token = "" if is_placeholder_value(raw_env_token) else raw_env_token
        effective_token = str(resolved.get("bot_token") or "")
        return {
            "token": effective_token,
            "db_token": effective_token if resolved.get("credential_source") == "panel" else "",
            "env_token": env_token,
            "has_token": bool(resolved.get("credentials_ready")),
            "token_masked": mask_secret(effective_token) if effective_token else "",
            "credential_source": str(resolved.get("credential_source") or "none"),
            "env_token_configured": bool(env_token),
            "credentials_ready": bool(resolved.get("credentials_ready")),
        }

    raw_db_encrypted = str(getattr(cfg, "bot_token_encrypted", "") or "").strip() if cfg else ""
    db_token = decrypt_proxy_password(raw_db_encrypted) if raw_db_encrypted else ""
    if is_placeholder_value(db_token):
        db_token = ""
    raw_env_token = (
        str(getattr(central_platform, "token_or_secret", "") or "").strip()
        if central_platform
        else ""
    )
    env_token = "" if is_placeholder_value(raw_env_token) else raw_env_token
    effective_token = db_token or env_token
    credential_source = "panel" if db_token else ("env" if env_token else "none")
    return {
        "token": effective_token,
        "db_token": db_token,
        "env_token": env_token,
        "has_token": bool(effective_token),
        "token_masked": mask_secret(effective_token) if effective_token else "",
        "credential_source": credential_source,
        "env_token_configured": bool(env_token),
        "credentials_ready": bool(effective_token),
    }


def evaluate_config_model(
    cfg: Any,
    central_platform: BotPlatformConfig | TelethonPlatformConfig,
    heartbeat_ttl_seconds: int = 60,
) -> dict[str, Any]:
    token_info = resolve_bot_runtime_token(cfg, central_platform)
    platform = str(getattr(cfg, "platform", "") or "")
    missing_reason = (
        "اطلاعات احراز هویت Telethon (API ID، API Hash و Bot Token یا StringSession) کامل نیست."
        if platform == "telegram_supplemental"
        else "توکن ربات در پنل مدیریت یا فایل env تنظیم نشده است."
    )

    result = evaluate_bot_runtime_status(
        enabled=bool(cfg.enabled),
        env_enabled=bool(central_platform.enabled),
        token_or_secret=str(token_info["token"] or central_platform.token_or_secret),
        stored_connection_status=str(cfg.connection_status or "disconnected"),
        polling_active=bool(cfg.polling_active),
        last_heartbeat_at=cfg.last_heartbeat_at,
        last_successful_api_at=cfg.last_successful_api_at,
        last_error_at=cfg.last_error_at,
        last_error_message=str(cfg.last_error_message or ""),
        heartbeat_ttl_seconds=heartbeat_ttl_seconds,
        token_configured_override=bool(token_info["credentials_ready"]),
        missing_credentials_reason=missing_reason,
    )
    result.update(
        {
            "has_token": bool(token_info["has_token"]),
            "token_masked": str(token_info["token_masked"] or ""),
            "credential_source": str(token_info["credential_source"] or "none"),
            "env_token_configured": bool(token_info["env_token_configured"]),
        }
    )
    return result
