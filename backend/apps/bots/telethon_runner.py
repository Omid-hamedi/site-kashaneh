"""Independent Telethon MTProto event-driven runner for «تلگرام مکمل» (`telegram_supplemental`)."""
from __future__ import annotations

import asyncio
import logging
import os
import signal
import socket
import time
import uuid
from typing import Any

from asgiref.sync import sync_to_async
from django.db import connections
from django.utils import timezone

from apps.audit.models import AuditLog
from config.central_config import load_central_config

from .adapters import BotAuthenticationError, BotConfigurationError
from .command_handler import handle_incoming_bot_event
from .models import BotChannelConfig, TelethonAccountConfig
from .runner import BotInstanceLock
from .telethon_service import (
    TelethonAdapter,
    _build_telethon_inline_buttons,
    sanitize_telethon_error,
)

logger = logging.getLogger(__name__)


class TelethonBotRunner:
    """
    Persistent event-driven MTProto listener for `telegram_supplemental`.
    Uses an independent distributed lock, supports MTProto/SOCKS5/HTTP(S) proxies,
    updates database Heartbeat fresh status, and handles commands/callbacks via
    the unified Kashaneh bot command handler.
    """

    platform = "telegram_supplemental"

    def __init__(self, *, run_once: bool = False) -> None:
        self.run_once = run_once
        self.instance_id = f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:8]}"
        self._stop_requested = False
        self._seen_event_keys: dict[str, float] = {}

    def request_stop(self, *_args: Any) -> None:
        logger.info("Stop signal received for Telethon runner (%s).", self.instance_id)
        self._stop_requested = True

    def _install_signal_handlers(self) -> None:
        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                signal.signal(sig, self.request_stop)
            except (ValueError, RuntimeError):
                pass

    def _is_duplicate_event(self, event_key: str, ttl_sec: int = 300) -> bool:
        if not event_key:
            return False
        now_ts = time.monotonic()
        expired = [k for k, ts in self._seen_event_keys.items() if now_ts - ts > ttl_sec]
        for k in expired:
            self._seen_event_keys.pop(k, None)
        if len(self._seen_event_keys) >= 2000:
            oldest = min(self._seen_event_keys.items(), key=lambda x: x[1])[0]
            self._seen_event_keys.pop(oldest, None)
        if event_key in self._seen_event_keys:
            return True
        self._seen_event_keys[event_key] = now_ts
        return False

    def _ensure_config_row(self) -> tuple[BotChannelConfig, TelethonAccountConfig]:
        cfg, _ = BotChannelConfig.objects.get_or_create(
            platform=self.platform,
            defaults={"name": "ربات تلگرام مکمل (Telethon)"},
        )
        telethon_cfg, _ = TelethonAccountConfig.objects.get_or_create(channel=cfg)
        return cfg, telethon_cfg

    def _mark_disconnected(self, reason: str, *, is_error: bool = False) -> None:
        now = timezone.now()
        cfg, _ = self._ensure_config_row()
        cfg.polling_active = False
        cfg.worker_instance_id = ""
        cfg.connection_status = (
            BotChannelConfig.ConnectionStatus.ERROR
            if is_error
            else BotChannelConfig.ConnectionStatus.DISCONNECTED
        )
        if is_error:
            cfg.last_error_at = now
            cfg.last_error_message = reason
        cfg.last_report = reason
        cfg.save(
            update_fields=[
                "polling_active",
                "worker_instance_id",
                "connection_status",
                "last_error_at",
                "last_error_message",
                "last_report",
                "updated_at",
            ]
        )

    def _persist_connected(
        self,
        *,
        username: str,
        dc_id: int | None,
        transport_label: str,
    ) -> BotChannelConfig:
        now = timezone.now()
        cfg, telethon_cfg = self._ensure_config_row()
        cfg.polling_active = True
        cfg.worker_instance_id = self.instance_id
        cfg.connection_status = BotChannelConfig.ConnectionStatus.CONNECTED
        cfg.last_heartbeat_at = now
        cfg.last_successful_api_at = now
        cfg.last_error_message = ""
        if username:
            cfg.bot_username = username[:120]
        cfg.last_report = (
            f"سرویس تلگرام مکمل (MTProto) فعال و متصل است ({cfg.bot_username or self.platform} / {transport_label})."
        )
        cfg.save(
            update_fields=[
                "polling_active",
                "worker_instance_id",
                "connection_status",
                "last_heartbeat_at",
                "last_successful_api_at",
                "last_error_message",
                "bot_username",
                "last_report",
                "updated_at",
            ]
        )
        if dc_id and telethon_cfg.last_dc_id != int(dc_id):
            telethon_cfg.last_dc_id = int(dc_id)
            telethon_cfg.save(update_fields=["last_dc_id", "updated_at"])
        return cfg

    def _touch_heartbeat(self, cfg_id: Any, *, received: bool = False, replied: bool = False) -> None:
        now = timezone.now()
        fields: dict[str, Any] = {
            "last_heartbeat_at": now,
            "last_successful_api_at": now,
            "polling_active": True,
            "connection_status": BotChannelConfig.ConnectionStatus.CONNECTED,
        }
        if received:
            fields["last_message_received_at"] = now
        if replied:
            fields["last_message_replied_at"] = now
        BotChannelConfig.objects.filter(id=cfg_id).update(**fields)

    def _record_reply_error(self, cfg_id: Any, message: str) -> None:
        now = timezone.now()
        BotChannelConfig.objects.filter(id=cfg_id).update(
            last_error_at=now,
            last_error_message=message[:500],
            last_report=f"خطا در ارسال پاسخ ربات تلگرام مکمل: {message[:380]}",
        )
        try:
            AuditLog.objects.create(
                level=AuditLog.Level.ERROR,
                module="bots",
                actor_type="system",
                actor_label=f"bot_runner:{self.platform}",
                action="خطا در پردازش یا ارسال پاسخ تلگرام مکمل (Telethon)",
                details=message[:1000],
            )
        except Exception:
            pass

    async def _run_async(self) -> int:
        central_cfg = load_central_config()
        adapter = TelethonAdapter(central_cfg.telegram_supplemental)
        bundle = await sync_to_async(adapter.load_runtime_bundle, thread_sensitive=True)()
        secrets = bundle["secrets"]

        lock = BotInstanceLock(
            self.platform,
            self.instance_id,
            ttl_seconds=max(90, central_cfg.bot_heartbeat_ttl_seconds + 30),
            token_or_secret=secrets.get("active_secret", ""),
        )
        if not await sync_to_async(lock.acquire, thread_sensitive=True)():
            logger.warning(
                "Duplicate telegram_supplemental Telethon worker prevented by lock; exiting cleanly."
            )
            return 0

        backoff_seconds = 2
        try:
            while not self._stop_requested:
                central_cfg = load_central_config()
                adapter = TelethonAdapter(central_cfg.telegram_supplemental)
                cfg, _ = await sync_to_async(self._ensure_config_row, thread_sensitive=True)()
                bundle = await sync_to_async(adapter.load_runtime_bundle, thread_sensitive=True)()
                secrets = bundle["secrets"]
                effective_enabled = bool(cfg.enabled or central_cfg.telegram_supplemental.enabled)

                if not effective_enabled:
                    await sync_to_async(self._mark_disconnected, thread_sensitive=True)(
                        "ربات تلگرام مکمل در تنظیمات پنل یا محیط غیرفعال است.",
                        is_error=False,
                    )
                    if self.run_once:
                        break
                    await sync_to_async(lock.renew, thread_sensitive=True)()
                    await asyncio.sleep(min(15, max(5, central_cfg.bot_heartbeat_interval_seconds)))
                    continue

                if not secrets["credentials_ready"]:
                    await sync_to_async(self._mark_disconnected, thread_sensitive=True)(
                        "اطلاعات احراز هویت Telethon (API ID / API Hash / توکن یا نشست) هنوز کامل تنظیم نشده است.",
                        is_error=True,
                    )
                    if self.run_once:
                        break
                    await sync_to_async(lock.renew, thread_sensitive=True)()
                    await asyncio.sleep(min(20, max(5, central_cfg.bot_heartbeat_interval_seconds)))
                    continue

                try:
                    from telethon import events
                except ImportError:
                    await sync_to_async(self._mark_disconnected, thread_sensitive=True)(
                        "کتابخانه Telethon در محیط سرور نصب نشده است.",
                        is_error=True,
                    )
                    if self.run_once:
                        return 1
                    await sync_to_async(lock.renew, thread_sensitive=True)()
                    await asyncio.sleep(30)
                    continue

                connected_once = False
                for spec in bundle["proxy_candidates"]:
                    if self._stop_requested:
                        break
                    client = None
                    heartbeat_task = None
                    try:
                        await sync_to_async(BotChannelConfig.objects.filter(id=cfg.id).update, thread_sensitive=True)(
                            connection_status=BotChannelConfig.ConnectionStatus.CONNECTING,
                            worker_instance_id=self.instance_id,
                            last_heartbeat_at=timezone.now(),
                            last_report=f"در حال اتصال MTProto از مسیر {spec.get('endpoint_label')}...",
                        )
                        client = await adapter.start_client_with_spec(
                            secrets=secrets,
                            proxy_spec=spec,
                            timeout_seconds=bundle["timeout_seconds"],
                        )
                        me = await client.get_me()
                        username = str(getattr(me, "username", "") or "").strip()
                        formatted_username = f"@{username}" if username else ""
                        dc_id = getattr(getattr(client, "session", None), "dc_id", None)
                        cfg = await sync_to_async(self._persist_connected, thread_sensitive=True)(
                            username=formatted_username,
                            dc_id=dc_id,
                            transport_label=str(spec.get("endpoint_label") or "direct"),
                        )
                        connected_once = True
                        backoff_seconds = 2

                        if self.run_once:
                            break

                        @client.on(events.NewMessage(incoming=True))
                        async def _on_new_message(event):
                            try:
                                if getattr(event, "out", False) or not event.is_private:
                                    return
                                text = str(getattr(event, "raw_text", "") or "").strip()
                                if not text:
                                    return
                                chat_id = str(getattr(event, "chat_id", "") or "")
                                sender_id = str(getattr(event, "sender_id", "") or chat_id)
                                msg_id = str(getattr(getattr(event, "message", None), "id", "") or "")
                                dedup_key = f"msg:{chat_id}:{msg_id}"
                                if self._is_duplicate_event(dedup_key, ttl_sec=300):
                                    return
                                ev_payload = {
                                    "update_id": dedup_key,
                                    "kind": "message",
                                    "chat_id": chat_id,
                                    "sender_id": sender_id,
                                    "message_id": msg_id,
                                    "text": text,
                                }
                                await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(
                                    cfg.id, received=True
                                )
                                from .command_handler import (
                                    get_bot_conversation_state,
                                    get_bot_menu_buttons,
                                    parse_incoming_text_to_command,
                                    set_bot_conversation_state,
                                )
                                from .services import (
                                    get_allowed_admin_ids_for_platform,
                                    upsert_connected_channel,
                                )
                                from .telethon_service import _resolve_telethon_destination

                                cur_state = get_bot_conversation_state(self.platform, chat_id, sender_id)
                                parsed_cmd, parsed_q = parse_incoming_text_to_command(
                                    text, is_callback=False, session_state=cur_state
                                )
                                if parsed_cmd == "/connect_channel" and parsed_q:
                                    set_bot_conversation_state(self.platform, chat_id, sender_id, "")
                                    allowed_admins = await sync_to_async(
                                        get_allowed_admin_ids_for_platform, thread_sensitive=True
                                    )(self.platform, cfg)
                                    is_sender_admin = sender_id.strip() in allowed_admins
                                    if allowed_admins and not is_sender_admin:
                                        reply_text = "فقط مدیران مجاز ربات می توانند کانال جدید را به صورت دستی ثبت کنند."
                                        buttons = _build_telethon_inline_buttons(
                                            get_bot_menu_buttons(
                                                "main",
                                                is_admin=is_sender_admin,
                                                add_to_channel_enabled=bool(getattr(cfg, "add_to_channel_enabled", True)),
                                            )
                                        )
                                    else:
                                        try:
                                            target = _resolve_telethon_destination(parsed_q)
                                            entity = await client.get_entity(target)
                                            perms = await client.get_permissions(entity, me)
                                            raw_cid = str(getattr(entity, "id", "") or parsed_q)
                                            if raw_cid.isdigit() and not raw_cid.startswith("-100"):
                                                raw_cid = f"-100{raw_cid}"
                                            ch_title = str(
                                                getattr(entity, "title", "") or getattr(entity, "first_name", "") or parsed_q
                                            )
                                            ch_uname = str(getattr(entity, "username", "") or "").strip()
                                            is_creator = bool(getattr(perms, "is_creator", False))
                                            ch_is_admin = bool(is_creator or getattr(perms, "is_admin", False))
                                            can_post = bool(is_creator or getattr(perms, "post_messages", False))
                                            rec_status = "connected" if (ch_is_admin and can_post) else "missing_permissions"
                                            rec_err = (
                                                ""
                                                if rec_status == "connected"
                                                else "حساب یا ربات تلگرام مکمل فاقد دسترسی مدیر/ارسال پیام در این کانال است."
                                            )
                                            saved = await sync_to_async(upsert_connected_channel, thread_sensitive=True)(
                                                cfg,
                                                {
                                                    "chat_id": raw_cid,
                                                    "title": ch_title,
                                                    "username": f"@{ch_uname.lstrip('@')}" if ch_uname else "",
                                                    "status": rec_status,
                                                    "permissions": {
                                                        "canPostMessages": can_post,
                                                        "canEditMessages": bool(is_creator or getattr(perms, "edit_messages", False)),
                                                        "canDeleteMessages": bool(is_creator or getattr(perms, "delete_messages", False)),
                                                        "canManageChat": ch_is_admin,
                                                    },
                                                    "added_via": "bot_command",
                                                    "error": rec_err,
                                                },
                                            )
                                            reply_text = (
                                                f"کانال «{saved['title']}» ({saved.get('username') or saved['chat_id']}) با موفقیت بررسی و متصل شد."
                                                if rec_status == "connected"
                                                else f"عدم تایید دسترسی در «{saved['title']}»:\n{rec_err}"
                                            )
                                        except Exception as v_exc:
                                            reply_text = f"بررسی کانال ناموفق بود: {sanitize_telethon_error(str(v_exc), api_id=secrets.get('api_id', ''), api_hash=secrets.get('api_hash', ''), bot_token=secrets.get('bot_token', ''), session_string=secrets.get('session_string', ''), phone_number=secrets.get('phone_number', ''))}"
                                        buttons = _build_telethon_inline_buttons(
                                            get_bot_menu_buttons(
                                                "main",
                                                is_admin=is_sender_admin,
                                                add_to_channel_enabled=bool(getattr(cfg, "add_to_channel_enabled", True)),
                                            )
                                        )
                                    await client.send_message(
                                        event.chat_id,
                                        reply_text[:4096],
                                        buttons=buttons,
                                        reply_to=event.message.id if getattr(event, "message", None) else None,
                                        link_preview=False,
                                    )
                                    await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(
                                        cfg.id, replied=True
                                    )
                                    return

                                handled = await sync_to_async(handle_incoming_bot_event, thread_sensitive=False)(
                                    platform=self.platform,
                                    event=ev_payload,
                                )
                                buttons = _build_telethon_inline_buttons(handled.get("buttons"))
                                await client.send_message(
                                    event.chat_id,
                                    str(handled["reply_text"])[:4096],
                                    buttons=buttons,
                                    reply_to=event.message.id if getattr(event, "message", None) else None,
                                    link_preview=False,
                                )
                                await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(
                                    cfg.id, replied=True
                                )
                            except Exception as msg_exc:
                                err_text = sanitize_telethon_error(
                                    str(msg_exc),
                                    api_id=secrets.get("api_id", ""),
                                    api_hash=secrets.get("api_hash", ""),
                                    bot_token=secrets.get("bot_token", ""),
                                    session_string=secrets.get("session_string", ""),
                                    phone_number=secrets.get("phone_number", ""),
                                    proxy_password=spec.get("password", ""),
                                    proxy_username=spec.get("username", ""),
                                )
                                await sync_to_async(self._record_reply_error, thread_sensitive=True)(
                                    cfg.id, err_text
                                )

                        @client.on(events.CallbackQuery())
                        async def _on_callback_query(event):
                            try:
                                raw_data = event.data.decode("utf-8", errors="ignore") if event.data else ""
                                chat_id = str(getattr(event, "chat_id", "") or "")
                                sender_id = str(getattr(event, "sender_id", "") or chat_id)
                                msg_id = str(getattr(event, "message_id", "") or "")
                                try:
                                    await event.answer()
                                except Exception:
                                    pass
                                ev_payload = {
                                    "update_id": f"cb:{getattr(event, 'query_id', msg_id)}:{raw_data}",
                                    "kind": "callback_query",
                                    "is_callback": True,
                                    "chat_id": chat_id,
                                    "sender_id": sender_id,
                                    "message_id": msg_id,
                                    "text": raw_data,
                                }
                                await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(
                                    cfg.id, received=True
                                )
                                handled = await sync_to_async(handle_incoming_bot_event, thread_sensitive=True)(
                                    platform=self.platform,
                                    event=ev_payload,
                                )
                                buttons = _build_telethon_inline_buttons(handled.get("buttons"))
                                await client.send_message(
                                    event.chat_id,
                                    str(handled["reply_text"])[:4096],
                                    buttons=buttons,
                                    link_preview=False,
                                )
                                await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(
                                    cfg.id, replied=True
                                )
                            except Exception as cb_exc:
                                err_text = sanitize_telethon_error(
                                    str(cb_exc),
                                    api_id=secrets.get("api_id", ""),
                                    api_hash=secrets.get("api_hash", ""),
                                    bot_token=secrets.get("bot_token", ""),
                                    session_string=secrets.get("session_string", ""),
                                    phone_number=secrets.get("phone_number", ""),
                                    proxy_password=spec.get("password", ""),
                                    proxy_username=spec.get("username", ""),
                                )
                                await sync_to_async(self._record_reply_error, thread_sensitive=True)(
                                    cfg.id, err_text
                                )

                        async def _heartbeat_loop() -> None:
                            step = min(20, max(5, int(central_cfg.bot_heartbeat_interval_seconds or 15)))
                            while not self._stop_requested:
                                await asyncio.sleep(step)
                                if self._stop_requested:
                                    break
                                current_row = await sync_to_async(
                                    BotChannelConfig.objects.filter(id=cfg.id).values("enabled").first,
                                    thread_sensitive=True,
                                )()
                                row_enabled = bool((current_row or {}).get("enabled", False))
                                if not (row_enabled or load_central_config().telegram_supplemental.enabled):
                                    self._stop_requested = True
                                    await client.disconnect()
                                    break
                                await sync_to_async(self._touch_heartbeat, thread_sensitive=True)(cfg.id)
                                await sync_to_async(lock.renew, thread_sensitive=True)()

                        heartbeat_task = asyncio.create_task(_heartbeat_loop())
                        await client.run_until_disconnected()
                        break

                    except Exception as exc:
                        wrapped = adapter._wrap_telethon_error(exc, secrets, spec)
                        err_msg = sanitize_telethon_error(
                            str(wrapped),
                            api_id=secrets.get("api_id", ""),
                            api_hash=secrets.get("api_hash", ""),
                            bot_token=secrets.get("bot_token", ""),
                            session_string=secrets.get("session_string", ""),
                            phone_number=secrets.get("phone_number", ""),
                            proxy_password=spec.get("password", ""),
                            proxy_username=spec.get("username", ""),
                        )
                        logger.warning(
                            "Telethon listener error on %s: %s",
                            spec.get("endpoint_label"),
                            err_msg,
                        )
                        await sync_to_async(self._mark_disconnected, thread_sensitive=True)(
                            err_msg,
                            is_error=True,
                        )
                        if isinstance(wrapped, (BotAuthenticationError, BotConfigurationError)):
                            break
                    finally:
                        if heartbeat_task is not None:
                            heartbeat_task.cancel()
                            try:
                                await heartbeat_task
                            except BaseException:
                                pass
                        if client is not None:
                            try:
                                await client.disconnect()
                            except Exception:
                                pass
                        await sync_to_async(connections.close_all, thread_sensitive=True)()

                if self.run_once:
                    return 0 if connected_once else 1

                if not self._stop_requested:
                    await sync_to_async(lock.renew, thread_sensitive=True)()
                    await asyncio.sleep(backoff_seconds)
                    backoff_seconds = min(60, backoff_seconds * 2)
        finally:
            if not self.run_once:
                await sync_to_async(self._mark_disconnected, thread_sensitive=True)(
                    "سرویس ربات تلگرام مکمل (Telethon) متوقف شد.",
                    is_error=False,
                )
            await sync_to_async(lock.release, thread_sensitive=True)()
        return 0

    def run_forever(self) -> int:
        self._install_signal_handlers()
        return asyncio.run(self._run_async())
