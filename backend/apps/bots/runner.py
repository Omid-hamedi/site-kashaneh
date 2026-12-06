"""Persistent Long Polling runners with distributed single-instance lock and Heartbeat tracking."""
from __future__ import annotations

import fcntl
import logging
import os
import signal
import socket
import tempfile
import threading
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from django.db import connections
from django.utils import timezone

from config.central_config import load_central_config
from config.env import env_str, is_placeholder_value

from .adapters import (
    BotAdapterError,
    BotAuthenticationError,
    BotConfigurationError,
    BotConflictError,
    get_adapter_for_platform,
    sanitize_bot_error_message,
)
from .command_handler import handle_incoming_bot_event
from .models import BotChannelConfig
from .templates import CUSTOMER_BOT_MENU

logger = logging.getLogger(__name__)


class BotInstanceLock:
    """
    Single-instance distributed lock per platform.
    Prefers Redis atomic lock (shared across containers) and falls back to fcntl file lock.
    """

    def __init__(self, platform: str, instance_id: str, ttl_seconds: int = 90) -> None:
        self.platform = platform
        self.instance_id = instance_id
        self.ttl_seconds = max(30, ttl_seconds)
        self.redis_key = f"kashaneh:bot:poller_lock:{platform}"
        self._redis_client: Any = None
        self._file_handle: Any = None
        self._lock_path = Path(tempfile.gettempdir()) / f"kashaneh_bot_{platform}.lock"
        self.acquired = False

    def acquire(self) -> bool:
        redis_url = env_str("REDIS_URL", "")
        if redis_url:
            try:
                import redis

                client = redis.Redis.from_url(
                    redis_url, socket_connect_timeout=2, socket_timeout=2
                )
                ok = client.set(self.redis_key, self.instance_id, nx=True, ex=self.ttl_seconds)
                if ok:
                    self._redis_client = client
                    self.acquired = True
                    return True
                holder = client.get(self.redis_key)
                if holder and holder.decode("utf-8", errors="ignore") == self.instance_id:
                    self._redis_client = client
                    self.acquired = True
                    return True
                return False
            except Exception as exc:
                logger.warning(
                    "Redis lock unavailable for %s bot, falling back to local file lock: %s",
                    self.platform,
                    exc,
                )

        try:
            self._file_handle = open(self._lock_path, "w", encoding="utf-8")
            fcntl.flock(self._file_handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            self._file_handle.write(self.instance_id)
            self._file_handle.flush()
            self.acquired = True
            return True
        except OSError:
            if self._file_handle:
                self._file_handle.close()
                self._file_handle = None
            return False

    def renew(self) -> bool:
        if not self.acquired:
            return False
        if self._redis_client is not None:
            script = (
                'if redis.call("get", KEYS[1]) == ARGV[1] then '
                'return redis.call("expire", KEYS[1], ARGV[2]) else return 0 end'
            )
            try:
                res = self._redis_client.eval(script, 1, self.redis_key, self.instance_id, self.ttl_seconds)
                return bool(res)
            except Exception:
                return False
        return True

    def release(self) -> None:
        if self._redis_client is not None:
            script = (
                'if redis.call("get", KEYS[1]) == ARGV[1] then '
                'return redis.call("del", KEYS[1]) else return 0 end'
            )
            try:
                self._redis_client.eval(script, 1, self.redis_key, self.instance_id)
            except Exception:
                pass
            self._redis_client = None
        if self._file_handle is not None:
            try:
                fcntl.flock(self._file_handle.fileno(), fcntl.LOCK_UN)
                self._file_handle.close()
            except Exception:
                pass
            self._file_handle = None
        self.acquired = False


class BotPollingRunner:
    """Persistent polling loop for Telegram or Rubika with Heartbeat & crash resilience."""

    def __init__(self, platform: str, *, run_once: bool = False) -> None:
        if platform not in {"telegram", "rubika"}:
            raise ValueError(f"Unsupported bot platform: {platform}")
        self.platform = platform
        self.run_once = run_once
        self.instance_id = f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:8]}"
        self._stop_requested = False
        self._seen_event_keys: dict[str, float] = {}

    def request_stop(self, *_args: Any) -> None:
        logger.info("Stop signal received for %s bot runner (%s).", self.platform, self.instance_id)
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
        if event_key in self._seen_event_keys:
            return True
        self._seen_event_keys[event_key] = now_ts
        return False

    def _ensure_config_row(self) -> BotChannelConfig:
        display_name = "ربات تلگرام کاشانه" if self.platform == "telegram" else "ربات روبیکا کاشانه"
        obj, _ = BotChannelConfig.objects.get_or_create(
            platform=self.platform,
            defaults={"name": display_name},
        )
        return obj

    def _mark_disconnected(self, reason: str, *, is_error: bool = False) -> None:
        now = timezone.now()
        cfg = self._ensure_config_row()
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

    def _run_startup_handshake(self, central_cfg) -> tuple[Any, BotChannelConfig]:
        central_platform = getattr(central_cfg, self.platform)
        adapter = get_adapter_for_platform(self.platform)
        now = timezone.now()

        cfg = self._ensure_config_row()
        cfg.connection_status = BotChannelConfig.ConnectionStatus.CONNECTING
        cfg.worker_instance_id = self.instance_id
        cfg.last_heartbeat_at = now
        cfg.last_report = f"در حال اتصال اولیه به سرویس {self.platform}..."
        cfg.save(
            update_fields=[
                "connection_status",
                "worker_instance_id",
                "last_heartbeat_at",
                "last_report",
                "updated_at",
            ]
        )

        # Clear any active webhook first on Telegram to guarantee zero 409 Webhook conflict
        if self.platform == "telegram":
            adapter.clear_webhook(drop_pending_updates=False)

        info = adapter.check_connection()
        adapter.set_commands(
            [{"command": "/start", "description": "شروع و نمایش منوی اصلی"}, *CUSTOMER_BOT_MENU]
        )

        now_ok = timezone.now()
        cfg.polling_active = True
        cfg.connection_status = BotChannelConfig.ConnectionStatus.CONNECTED
        cfg.last_heartbeat_at = now_ok
        cfg.last_successful_api_at = now_ok
        cfg.last_error_message = ""
        if info.get("username"):
            cfg.bot_username = str(info["username"])[:120]
        cfg.last_report = f"سرویس دریافت پیام فعال و متصل است ({cfg.bot_username or self.platform})."
        cfg.save(
            update_fields=[
                "polling_active",
                "connection_status",
                "last_heartbeat_at",
                "last_successful_api_at",
                "last_error_message",
                "bot_username",
                "last_report",
                "updated_at",
            ]
        )
        logger.info(
            "Bot polling handshake succeeded for %s (%s)",
            self.platform,
            cfg.bot_username or self.instance_id,
        )
        return adapter, cfg

    @contextmanager
    def _poll_heartbeat_keepalive(self, cfg_id: Any, lock: BotInstanceLock | None, interval_seconds: int):
        stop_event = threading.Event()
        sleep_step = min(15, max(5, int(interval_seconds or 15)))

        def _beat() -> None:
            try:
                while not stop_event.wait(sleep_step):
                    if self._stop_requested:
                        break
                    try:
                        BotChannelConfig.objects.filter(id=cfg_id).update(
                            last_heartbeat_at=timezone.now(),
                            polling_active=True,
                        )
                    except Exception:
                        pass
                    if lock is not None:
                        try:
                            lock.renew()
                        except Exception:
                            pass
            finally:
                try:
                    connections.close_all()
                except Exception:
                    pass

        worker = threading.Thread(
            target=_beat,
            name=f"bot-hb-{self.platform}",
            daemon=True,
        )
        worker.start()
        try:
            yield
        finally:
            stop_event.set()
            worker.join(timeout=1.5)

    def process_poll_cycle(
        self,
        adapter: Any,
        cfg: BotChannelConfig,
        central_cfg,
        lock: BotInstanceLock | None = None,
    ) -> BotChannelConfig:
        central_platform = getattr(central_cfg, self.platform)
        poll_timeout = central_cfg.bot_long_poll_timeout_seconds if self.platform == "telegram" else 10
        with self._poll_heartbeat_keepalive(cfg.id, lock, central_cfg.bot_heartbeat_interval_seconds):
            resp = adapter.get_updates(offset=cfg.update_offset or None, timeout=poll_timeout, limit=50)
        updates = resp.get("updates") or []
        next_offset = str(resp.get("next_offset") or "").strip()

        now = timezone.now()
        cfg.last_heartbeat_at = now
        cfg.last_successful_api_at = now
        cfg.polling_active = True
        cfg.connection_status = BotChannelConfig.ConnectionStatus.CONNECTED
        cfg.last_error_message = ""

        handled_any = False
        for ev in updates:
            is_callback = ev.get("kind") == "callback_query"
            raw_dedup = str(ev.get("update_id") or ev.get("message_id") or "")
            dedup_id = f"{raw_dedup}:{ev.get('text') or ''}" if is_callback and raw_dedup else raw_dedup
            dedup_ttl = 2 if is_callback else 300
            if dedup_id and self._is_duplicate_event(dedup_id, ttl_sec=dedup_ttl):
                continue

            cfg.last_message_received_at = timezone.now()
            chat_id = str(ev.get("chat_id") or "").strip()
            cb_id = str(ev.get("callback_query_id") or "").strip()
            if cb_id and hasattr(adapter, "answer_callback_query"):
                adapter.answer_callback_query(cb_id)

            if not chat_id:
                continue

            handled = handle_incoming_bot_event(platform=self.platform, event=ev)
            adapter.send_reply(
                chat_id=chat_id,
                text=handled["reply_text"],
                buttons=handled.get("buttons"),
                reply_to_message_id=ev.get("message_id") or None,
            )
            cfg.last_message_replied_at = timezone.now()
            handled_any = True

        if next_offset:
            cfg.update_offset = next_offset
        if handled_any:
            cfg.last_report = f"آخرین پیام کاربر پاسخ داده شد ({cfg.bot_username or self.platform})."

        cfg.save(
            update_fields=[
                "last_heartbeat_at",
                "last_successful_api_at",
                "polling_active",
                "connection_status",
                "last_error_message",
                "last_message_received_at",
                "last_message_replied_at",
                "update_offset",
                "last_report",
                "updated_at",
            ]
        )
        _ = central_platform
        return cfg

    def run_forever(self) -> int:
        self._install_signal_handlers()
        central_cfg = load_central_config()
        lock = BotInstanceLock(
            self.platform,
            self.instance_id,
            ttl_seconds=max(90, central_cfg.bot_heartbeat_ttl_seconds + 30, central_cfg.bot_long_poll_timeout_seconds * 2 + 30),
        )
        if not lock.acquire():
            logger.warning(
                "Duplicate %s bot poller prevented by distributed lock; exiting cleanly.",
                self.platform,
            )
            return 0

        adapter: Any = None
        cfg = self._ensure_config_row()
        backoff_seconds = 2
        last_heartbeat_persist = 0.0

        try:
            while not self._stop_requested:
                central_cfg = load_central_config()
                central_platform = getattr(central_cfg, self.platform)
                cfg.refresh_from_db()

                effective_enabled = bool(cfg.enabled or central_platform.enabled)
                if not effective_enabled:
                    adapter = None
                    self._mark_disconnected("ربات در تنظیمات پنل یا محیط غیرفعال است.", is_error=False)
                    if self.run_once:
                        break
                    lock.renew()
                    time.sleep(min(15, max(5, central_cfg.bot_heartbeat_interval_seconds)))
                    continue

                if is_placeholder_value(central_platform.token_or_secret):
                    adapter = None
                    self._mark_disconnected(
                        f"توکن ربات {self.platform} در فایل .env تنظیم نشده یا placeholder است.",
                        is_error=True,
                    )
                    if self.run_once:
                        break
                    lock.renew()
                    time.sleep(min(20, max(5, central_cfg.bot_heartbeat_interval_seconds)))
                    continue

                try:
                    if adapter is None:
                        adapter, cfg = self._run_startup_handshake(central_cfg)
                        last_heartbeat_persist = time.monotonic()
                        backoff_seconds = 2

                    cfg = self.process_poll_cycle(adapter, cfg, central_cfg, lock=lock)
                    last_heartbeat_persist = time.monotonic()
                    lock.renew()
                    backoff_seconds = 2

                    if self.run_once:
                        break
                    if self.platform == "rubika":
                        time.sleep(central_cfg.bot_polling_interval_seconds)

                except (BotConfigurationError, BotAuthenticationError) as exc:
                    adapter = None
                    msg = sanitize_bot_error_message(str(exc), central_platform.token_or_secret)
                    logger.error("Configuration/auth error in %s bot: %s", self.platform, msg)
                    self._mark_disconnected(msg, is_error=True)
                    if self.run_once:
                        return 1
                    lock.renew()
                    time.sleep(min(60, max(10, backoff_seconds)))
                    backoff_seconds = min(60, backoff_seconds * 2)

                except BotConflictError as exc:
                    adapter = None
                    msg = sanitize_bot_error_message(str(exc), central_platform.token_or_secret)
                    logger.warning("Conflict in %s bot: %s", self.platform, msg)
                    self._mark_disconnected(msg, is_error=True)
                    if self.run_once:
                        return 1
                    lock.renew()
                    time.sleep(min(30, max(5, backoff_seconds)))
                    backoff_seconds = min(30, backoff_seconds * 2)

                except (BotAdapterError, Exception) as exc:
                    msg = sanitize_bot_error_message(str(exc), central_platform.token_or_secret)
                    logger.warning("Transient error in %s polling loop: %s", self.platform, msg)
                    self._mark_disconnected(msg, is_error=True)
                    if self.run_once:
                        return 1
                    lock.renew()
                    time.sleep(backoff_seconds)
                    backoff_seconds = min(45, backoff_seconds * 2)

                if (
                    not self._stop_requested
                    and time.monotonic() - last_heartbeat_persist >= central_cfg.bot_heartbeat_interval_seconds
                ):
                    lock.renew()
                    last_heartbeat_persist = time.monotonic()

        finally:
            if not self.run_once:
                self._mark_disconnected("سرویس دریافت پیام متوقف شد.", is_error=False)
            lock.release()

        return 0
