"""Platform adapters for Telegram (pyTelegramBotAPI) and Rubika (Bot API v3 / rubiko)."""
from __future__ import annotations

import logging
from dataclasses import asdict, dataclass
from typing import Any

from config.central_config import BotPlatformConfig, load_central_config
from config.env import is_placeholder_value

from .proxy_manager import (
    ProxyFailoverExhaustedError,
    TelegramProxyManager,
    _install_telebot_custom_sender_once,
    sanitize_proxy_error,
)

logger = logging.getLogger(__name__)

RUBIKA_API_BASE = "https://botapi.rubika.ir/v3"


@dataclass(frozen=True)
class PlatformCapabilities:
    platform: str
    library_name: str
    supports_text: bool
    supports_photo: bool
    supports_video: bool
    supports_edit: bool
    supports_remote_delete: bool
    supports_polling: bool
    supports_inline_buttons: bool
    limitation_note: str


PLATFORM_CAPABILITIES: dict[str, PlatformCapabilities] = {
    "telegram": PlatformCapabilities(
        platform="telegram",
        library_name="pyTelegramBotAPI",
        supports_text=True,
        supports_photo=True,
        supports_video=True,
        supports_edit=True,
        supports_remote_delete=True,
        supports_polling=True,
        supports_inline_buttons=True,
        limitation_note="دریافت پیام با Long Polling (getUpdates)، ویرایش و حذف پیام در تلگرام با دسترسی کامل پشتیبانی می شود.",
    ),
    "rubika": PlatformCapabilities(
        platform="rubika",
        library_name="rubiko",
        supports_text=True,
        supports_photo=True,
        supports_video=True,
        supports_edit=False,
        supports_remote_delete=False,
        supports_polling=True,
        supports_inline_buttons=True,
        limitation_note=(
            "دریافت پیام و دکمه ها از طریق Rubika Bot API v3 (getUpdates/sendMessage) و همگام با rubiko==2.0.2 انجام می شود. "
            "نسخه 1.0.x پکیج rubiko فاقد ماژول کد است و نسخه 2.0.3 خطای نحوی دارد؛ همچنین حذف یا ویرایش پیام منتشرشده کانال در این لایه غیرفعال است."
        ),
    ),
    "telegram_supplemental": PlatformCapabilities(
        platform="telegram_supplemental",
        library_name="Telethon",
        supports_text=True,
        supports_photo=True,
        supports_video=True,
        supports_edit=True,
        supports_remote_delete=True,
        supports_polling=True,
        supports_inline_buttons=True,
        limitation_note=(
            "مبتنی بر پروتکل MTProto (کتابخانه Telethon): فعالیت مستقل در کنار ربات اصلی، "
            "پشتیبانی از حالت ربات و نشست کاربری، آپلود آلبوم و رسانه حجیم و سازگاری کامل با پروکسی MTProto و SOCKS5/HTTP."
        ),
    ),
}


class BotAdapterError(RuntimeError):
    """Base error for bot configuration, API, or network failures."""

    error_kind: str = "adapter"


class BotConfigurationError(BotAdapterError):
    """Raised when bot token, destination, or SDK package is not configured."""

    error_kind = "config"


class BotAuthenticationError(BotAdapterError):
    """Raised when the platform API rejects the configured bot token."""

    error_kind = "auth"


class BotConflictError(BotAdapterError):
    """Raised when another poller or active webhook conflicts with getUpdates."""

    error_kind = "conflict"


class BotNetworkError(BotAdapterError):
    """Raised when a transport, DNS, connection, or timeout error occurs."""

    error_kind = "network"

    def __init__(self, message: str, *, is_timeout: bool = False) -> None:
        super().__init__(message)
        self.is_timeout = is_timeout
        self.error_kind = "timeout" if is_timeout else "network"


class BotApiError(BotAdapterError):
    """Raised when the messaging platform API rejects a request or returns non-OK status."""

    error_kind = "api"

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        api_status: str = "",
        detail: str = "",
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.api_status = api_status
        self.detail = detail or message


class BotRateLimitError(BotApiError):
    """Raised when the platform API returns HTTP 429 or TOO_REQUESTS throttling."""

    error_kind = "rate_limit"

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = 429,
        api_status: str = "TOO_REQUESTS",
        detail: str = "",
        retry_after: int = 5,
    ) -> None:
        super().__init__(
            message,
            status_code=status_code,
            api_status=api_status,
            detail=detail or message,
        )
        self.retry_after = max(1, min(120, int(retry_after or 5)))


class BotUnsupportedOperationError(BotAdapterError):
    """Raised honestly when the messaging platform does not support edit/delete."""

    error_kind = "unsupported"


def sanitize_bot_error_message(raw_message: str, token: str = "") -> str:
    """Remove bot token and proxy credential substrings from error messages before logging or persisting."""
    text = sanitize_proxy_error(str(raw_message or ""), bot_token=token)
    return text[:500]


def _extract_button_id_from_dict(container: Any) -> str:
    if not isinstance(container, dict):
        return ""
    aux = container.get("aux_data")
    if isinstance(aux, dict):
        for key in ("button_id", "buttonId", "callback_data", "callbackData"):
            val = aux.get(key)
            if val is not None and str(val).strip():
                return str(val).strip()
    for key in ("button_id", "buttonId", "callback_data", "callbackData"):
        val = container.get(key)
        if val is not None and str(val).strip():
            return str(val).strip()
    return ""


def build_rubika_inline_keypad(buttons: list[list[dict[str, Any]]] | None) -> dict[str, Any] | None:
    """
    Build and strictly validate a Rubika Bot API v3 inline_keypad payload.
    Guarantees unique button ids across the entire keypad and valid Simple or Link button objects.
    """
    if not buttons:
        return None
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    link_counter = 0
    for row in buttons:
        if not isinstance(row, list):
            continue
        btn_row: list[dict[str, str]] = []
        for b in row:
            if not isinstance(b, dict):
                continue
            btn_text = str(b.get("text") or b.get("button_text") or "").strip()
            btn_url = str(b.get("url") or "").strip()
            btn_id = str(b.get("id") or b.get("callback_data") or "").strip()
            if not btn_text:
                continue
            if btn_url:
                if not btn_url.lower().startswith(("https://", "http://")):
                    continue
                if not btn_id:
                    link_counter += 1
                    btn_id = f"link_{link_counter}"
                    while btn_id in seen_ids:
                        link_counter += 1
                        btn_id = f"link_{link_counter}"
                if btn_id in seen_ids:
                    raise BotApiError(
                        f"شناسه دکمه تکراری در ساخت منوی روبیکا یافت شد: {btn_id}",
                        detail=f"duplicate_button_id:{btn_id}",
                    )
                seen_ids.add(btn_id)
                btn_row.append(
                    {
                        "id": btn_id,
                        "type": "Link",
                        "button_text": btn_text,
                        "url": btn_url,
                    }
                )
                continue
            if not btn_id:
                continue
            if btn_id in seen_ids:
                raise BotApiError(
                    f"شناسه دکمه تکراری در ساخت منوی روبیکا یافت شد: {btn_id}",
                    detail=f"duplicate_button_id:{btn_id}",
                )
            seen_ids.add(btn_id)
            btn_row.append(
                {
                    "id": btn_id,
                    "type": "Simple",
                    "button_text": btn_text,
                }
            )
        if btn_row:
            rows.append({"buttons": btn_row})
    return {"rows": rows} if rows else None


def _is_direct_command_text(text: str) -> bool:
    cleaned = str(text or "").strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return (
        cleaned.startswith("/")
        or lowered.startswith("menu:")
        or lowered.startswith("cmd:")
        or lowered.startswith("nav:")
    )


class BaseBotAdapter:
    platform: str = ""

    def __init__(self, platform_cfg: BotPlatformConfig) -> None:
        self.cfg = platform_cfg

    def _require_token(self) -> None:
        if is_placeholder_value(self.cfg.token_or_secret):
            raise BotConfigurationError(
                f"توکن ربات {self.platform} در پیکربندی مرکزی تنظیم نشده یا مقدار نمونه است."
            )

    def _require_configured(self, destination: str) -> None:
        self._require_token()
        if not (destination or "").strip():
            raise BotConfigurationError(f"شناسه مقصد برای ربات {self.platform} خالی است.")

    def check_connection(self) -> dict[str, Any]:
        raise NotImplementedError

    def clear_webhook(self, *, drop_pending_updates: bool = False) -> bool:
        return False

    def set_commands(self, commands: list[dict[str, str]]) -> None:
        return None

    def get_updates(
        self, *, offset: str | int | None = None, timeout: int = 25, limit: int = 50
    ) -> dict[str, Any]:
        raise NotImplementedError

    def send_reply(
        self,
        *,
        chat_id: str | int,
        text: str,
        buttons: list[list[dict[str, str]]] | None = None,
        reply_to_message_id: str | int | None = None,
    ) -> str:
        raise NotImplementedError

    def send_post(
        self, *, destination: str, caption: str, media_file_paths: list[dict[str, str]] | None = None
    ) -> str:
        raise NotImplementedError

    def edit_post(self, *, destination: str, external_message_id: str, caption: str) -> None:
        raise BotUnsupportedOperationError(
            PLATFORM_CAPABILITIES[self.platform].limitation_note
        )

    def delete_post(self, *, destination: str, external_message_id: str) -> None:
        raise BotUnsupportedOperationError(
            PLATFORM_CAPABILITIES[self.platform].limitation_note
        )


class TelegramAdapter(BaseBotAdapter):
    platform = "telegram"

    def _client(self):
        self._require_token()
        _install_telebot_custom_sender_once()
        try:
            import telebot
        except ImportError as exc:
            raise BotConfigurationError("کتابخانه pyTelegramBotAPI نصب نیست.") from exc
        return telebot.TeleBot(self.cfg.token_or_secret, parse_mode=None, threaded=False)

    def _wrap_telegram_error(self, exc: Exception) -> BotAdapterError:
        if isinstance(exc, BotAdapterError):
            return exc
        msg = sanitize_bot_error_message(str(exc), self.cfg.token_or_secret)
        if isinstance(exc, ProxyFailoverExhaustedError):
            return BotAdapterError(msg or "تمام پروکسی های تلگرام در دسترس نیستند.")
        lowered = msg.lower()
        if "401" in lowered or "unauthorized" in lowered or "not found" in lowered:
            return BotAuthenticationError(f"توکن ربات تلگرام نامعتبر است یا منقضی شده است: {msg}")
        if "409" in lowered or "conflict" in lowered or "terminated by other getupdates" in lowered:
            return BotConflictError(
                "تداخل در دریافت پیام تلگرام (Webhook فعال یا نمونه دیگری در حال اجرا است)."
            )
        return BotAdapterError(msg or "خطا در ارتباط با سرویس تلگرام.")

    def check_connection(self) -> dict[str, Any]:
        bot = self._client()

        def _op() -> dict[str, Any]:
            me = bot.get_me()
            webhook_url = ""
            try:
                wh = bot.get_webhook_info()
                webhook_url = str(getattr(wh, "url", "") or "")
            except Exception:
                webhook_url = ""
            username = str(getattr(me, "username", "") or "")
            return {
                "ok": True,
                "bot_id": str(getattr(me, "id", "") or ""),
                "username": f"@{username}" if username else "",
                "first_name": str(getattr(me, "first_name", "") or ""),
                "webhook_url": webhook_url,
            }

        try:
            return TelegramProxyManager.execute_telegram_call(
                "check_connection", _op, idempotent=True
            )
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def clear_webhook(self, *, drop_pending_updates: bool = False) -> bool:
        bot = self._client()

        def _op() -> bool:
            return bool(bot.delete_webhook(drop_pending_updates=drop_pending_updates))

        try:
            return TelegramProxyManager.execute_telegram_call(
                "clear_webhook", _op, idempotent=True
            )
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def set_commands(self, commands: list[dict[str, str]]) -> None:
        bot = self._client()
        try:
            from telebot.types import BotCommand

            tg_commands = [
                BotCommand(command=cmd["command"].lstrip("/"), description=cmd["description"][:256])
                for cmd in commands
                if cmd.get("command") and cmd.get("description")
            ]
            if tg_commands:
                TelegramProxyManager.execute_telegram_call(
                    "set_commands", lambda: bot.set_my_commands(tg_commands), idempotent=True
                )
        except Exception:
            # Command menu registration failure should not prevent polling
            return None

    def get_updates(
        self, *, offset: str | int | None = None, timeout: int = 25, limit: int = 50
    ) -> dict[str, Any]:
        bot = self._client()
        numeric_offset: int | None = None
        if offset is not None and str(offset).strip():
            try:
                numeric_offset = int(str(offset).strip())
            except ValueError:
                numeric_offset = None

        def _op():
            return bot.get_updates(
                offset=numeric_offset,
                limit=limit,
                timeout=timeout,
                allowed_updates=["message", "callback_query", "my_chat_member"],
            )

        try:
            updates = TelegramProxyManager.execute_telegram_call("get_updates", _op, idempotent=True)
            max_update_id: int | None = None
            normalized: list[dict[str, Any]] = []
            for upd in updates or []:
                uid = getattr(upd, "update_id", None)
                if isinstance(uid, int):
                    max_update_id = uid if max_update_id is None else max(max_update_id, uid)
                cb = getattr(upd, "callback_query", None)
                msg = getattr(upd, "message", None)
                mcm = getattr(upd, "my_chat_member", None)
                if cb is not None:
                    cb_msg = getattr(cb, "message", None)
                    cb_chat = getattr(cb_msg, "chat", None)
                    cb_from = getattr(cb, "from_user", None)
                    normalized.append(
                        {
                            "update_id": str(uid or ""),
                            "kind": "callback_query",
                            "callback_query_id": str(getattr(cb, "id", "") or ""),
                            "chat_id": str(getattr(cb_chat, "id", "") or ""),
                            "sender_id": str(getattr(cb_from, "id", "") or ""),
                            "message_id": str(getattr(cb_msg, "message_id", "") or ""),
                            "text": str(getattr(cb, "data", "") or ""),
                        }
                    )
                elif mcm is not None:
                    mcm_chat = getattr(mcm, "chat", None)
                    mcm_from = getattr(mcm, "from_user", None)
                    new_member = getattr(mcm, "new_chat_member", None)
                    uname = str(getattr(mcm_chat, "username", "") or "").strip()
                    normalized.append(
                        {
                            "update_id": str(uid or ""),
                            "kind": "my_chat_member",
                            "chat_id": str(getattr(mcm_chat, "id", "") or ""),
                            "chat_type": str(getattr(mcm_chat, "type", "") or ""),
                            "chat_title": str(getattr(mcm_chat, "title", "") or ""),
                            "chat_username": f"@{uname.lstrip('@')}" if uname else "",
                            "sender_id": str(getattr(mcm_from, "id", "") or ""),
                            "new_status": str(getattr(new_member, "status", "") or ""),
                            "can_post_messages": getattr(new_member, "can_post_messages", None),
                            "can_edit_messages": getattr(new_member, "can_edit_messages", None),
                            "can_delete_messages": getattr(new_member, "can_delete_messages", None),
                            "can_manage_chat": getattr(new_member, "can_manage_chat", None),
                        }
                    )
                elif msg is not None:
                    m_chat = getattr(msg, "chat", None)
                    m_from = getattr(msg, "from_user", None)
                    normalized.append(
                        {
                            "update_id": str(uid or ""),
                            "kind": "message",
                            "chat_id": str(getattr(m_chat, "id", "") or ""),
                            "sender_id": str(getattr(m_from, "id", "") or ""),
                            "message_id": str(getattr(msg, "message_id", "") or ""),
                            "text": str(getattr(msg, "text", "") or ""),
                        }
                    )
            next_offset = str(max_update_id + 1) if max_update_id is not None else (
                str(numeric_offset) if numeric_offset is not None else ""
            )
            return {"updates": normalized, "next_offset": next_offset}
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def answer_callback_query(self, callback_query_id: str, text: str = "") -> None:
        if not callback_query_id:
            return
        try:
            bot = self._client()
            TelegramProxyManager.execute_telegram_call(
                "answer_callback_query",
                lambda: bot.answer_callback_query(callback_query_id, text=text[:200] if text else None),
                idempotent=True,
            )
        except Exception:
            return

    def send_reply(
        self,
        *,
        chat_id: str | int,
        text: str,
        buttons: list[list[dict[str, str]]] | None = None,
        reply_to_message_id: str | int | None = None,
    ) -> str:
        bot = self._client()
        markup = None
        if buttons:
            from telebot.types import InlineKeyboardButton, InlineKeyboardMarkup

            markup = InlineKeyboardMarkup()
            for row in buttons:
                row_btns = []
                for b in row:
                    btn_text = str(b.get("text") or "").strip()
                    if not btn_text:
                        continue
                    if b.get("url"):
                        row_btns.append(InlineKeyboardButton(text=btn_text, url=str(b["url"])))
                    else:
                        cb_val = str(b.get("id") or b.get("callback_data") or "").strip()
                        if cb_val:
                            row_btns.append(InlineKeyboardButton(text=btn_text, callback_data=cb_val))
                if row_btns:
                    markup.row(*row_btns)
        reply_id: int | None = None
        if reply_to_message_id is not None and str(reply_to_message_id).isdigit():
            reply_id = int(str(reply_to_message_id))

        def _op() -> str:
            msg = bot.send_message(
                chat_id,
                text[:4096],
                reply_markup=markup,
                reply_to_message_id=reply_id,
            )
            return str(getattr(msg, "message_id", "") or "")

        try:
            # Non-idempotent send: only retries on pure pre-connect/proxy failure
            return TelegramProxyManager.execute_telegram_call("send_reply", _op, idempotent=False)
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def send_post(
        self, *, destination: str, caption: str, media_file_paths: list[dict[str, str]] | None = None
    ) -> str:
        self._require_configured(destination)
        bot = self._client()
        valid_media = [
            m for m in (media_file_paths or []) if isinstance(m, dict) and m.get("path")
        ][:10]

        def _op() -> str:
            if len(valid_media) > 1:
                from telebot.types import InputMediaPhoto, InputMediaVideo

                handles = []
                media_group = []
                try:
                    for idx, m in enumerate(valid_media):
                        fh = open(m["path"], "rb")
                        handles.append(fh)
                        cap = caption[:1024] if idx == 0 else None
                        if m.get("media_type") == "video":
                            media_group.append(InputMediaVideo(fh, caption=cap))
                        else:
                            media_group.append(InputMediaPhoto(fh, caption=cap))
                    msgs = bot.send_media_group(destination, media_group)
                    first_msg = msgs[0] if isinstance(msgs, list) and msgs else msgs
                    return str(getattr(first_msg, "message_id", "") or "")
                finally:
                    for fh in handles:
                        try:
                            fh.close()
                        except Exception:
                            pass
            if len(valid_media) == 1:
                only = valid_media[0]
                with open(only["path"], "rb") as fh:
                    if only.get("media_type") == "video":
                        msg = bot.send_video(destination, fh, caption=caption[:1024])
                    else:
                        msg = bot.send_photo(destination, fh, caption=caption[:1024])
                return str(msg.message_id)
            msg = bot.send_message(destination, caption[:4096])
            return str(msg.message_id)

        try:
            return TelegramProxyManager.execute_telegram_call("send_post", _op, idempotent=False)
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def edit_post(self, *, destination: str, external_message_id: str, caption: str) -> None:
        self._require_configured(destination)
        bot = self._client()

        def _op() -> None:
            try:
                bot.edit_message_caption(
                    chat_id=destination, message_id=int(external_message_id), caption=caption[:1024]
                )
            except Exception as inner_exc:
                # Only fall back to edit_message_text if the message wasn't a caption post
                inner_msg = str(inner_exc).lower()
                if "there is no caption" in inner_msg or "message has no caption" in inner_msg:
                    bot.edit_message_text(
                        text=caption[:4096], chat_id=destination, message_id=int(external_message_id)
                    )
                    return
                raise

        try:
            TelegramProxyManager.execute_telegram_call("edit_post", _op, idempotent=True)
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def delete_post(self, *, destination: str, external_message_id: str) -> None:
        self._require_configured(destination)
        bot = self._client()
        try:
            TelegramProxyManager.execute_telegram_call(
                "delete_post",
                lambda: bot.delete_message(chat_id=destination, message_id=int(external_message_id)),
                idempotent=True,
            )
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def send_location_pin(self, *, destination: str, latitude: float, longitude: float) -> str:
        self._require_configured(destination)
        bot = self._client()
        try:
            msg = TelegramProxyManager.execute_telegram_call(
                "send_location",
                lambda: bot.send_location(
                    chat_id=destination,
                    latitude=float(latitude),
                    longitude=float(longitude),
                ),
                idempotent=False,
            )
            return str(getattr(msg, "message_id", ""))
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def verify_channel_access(self, channel_ref: str) -> dict[str, Any]:
        self._require_token()
        clean = str(channel_ref or "").strip()
        if "t.me/" in clean:
            slug = clean.split("t.me/", 1)[1].strip("/").split("/")[0]
            if slug and not slug.startswith("+"):
                clean = f"@{slug.lstrip('@')}"
        if not clean:
            raise BotConfigurationError("شناسه یا نام کاربری کانال تلگرام را وارد کنید.")
        bot = self._client()

        def _op() -> dict[str, Any]:
            me = bot.get_me()
            chat = bot.get_chat(clean)
            chat_id = str(getattr(chat, "id", "") or clean)
            title = str(getattr(chat, "title", "") or getattr(chat, "first_name", "") or clean)
            uname = str(getattr(chat, "username", "") or "").strip()
            username = f"@{uname.lstrip('@')}" if uname else ""
            chat_type = str(getattr(chat, "type", "") or "").lower()
            if chat_type and chat_type not in {"channel", "supergroup", "group"}:
                return {
                    "chat_id": chat_id,
                    "title": title,
                    "username": username,
                    "status": "error",
                    "permissions": {},
                    "error": "شناسه وارد شده متعلق به کانال یا گروه تلگرامی نیست.",
                }

            member = bot.get_chat_member(chat.id, me.id)
            m_status = str(getattr(member, "status", "") or "").lower()
            is_admin = m_status in {"administrator", "creator"}
            can_post = bool(
                m_status == "creator"
                or (
                    is_admin
                    and (getattr(member, "can_post_messages", None) is not False)
                )
            )
            permissions = {
                "canPostMessages": can_post,
                "canEditMessages": bool(
                    m_status == "creator" or getattr(member, "can_edit_messages", False)
                ),
                "canDeleteMessages": bool(
                    m_status == "creator" or getattr(member, "can_delete_messages", False)
                ),
                "canManageChat": bool(
                    m_status == "creator" or getattr(member, "can_manage_chat", False)
                ),
            }
            if not is_admin:
                return {
                    "chat_id": chat_id,
                    "title": title,
                    "username": username,
                    "status": "missing_permissions",
                    "permissions": permissions,
                    "error": "ربات هنوز به عنوان مدیر (Admin) به این کانال اضافه نشده است.",
                }
            if chat_type == "channel" and not can_post:
                return {
                    "chat_id": chat_id,
                    "title": title,
                    "username": username,
                    "status": "missing_permissions",
                    "permissions": permissions,
                    "error": "ربات مدیر کانال است اما دسترسی ارسال پیام (Post Messages) برای آن فعال نیست.",
                }
            return {
                "chat_id": chat_id,
                "title": title,
                "username": username,
                "status": "connected",
                "permissions": permissions,
                "error": "",
            }

        try:
            return TelegramProxyManager.execute_telegram_call(
                "verify_channel_access", _op, idempotent=True
            )
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc


class RubikaAdapter(BaseBotAdapter):
    """
    Rubika Bot API v3 adapter compatible with rubiko==2.0.2 data contracts.
    Uses Rubika Bot API v3 endpoints directly over requests.Session so it never
    triggers rubiko.__init__ PyPI import blocking or rubiko 2.0.3 syntax issues.
    """

    platform = "rubika"

    def __init__(self, platform_cfg: BotPlatformConfig, timeout: int = 15) -> None:
        super().__init__(platform_cfg)
        self.timeout = timeout
        self._session = None

    def _get_session(self):
        if self._session is None:
            try:
                import requests
            except ImportError as exc:
                raise BotConfigurationError("کتابخانه requests برای اتصال به روبیکا نصب نیست.") from exc
            self._session = requests.Session()
        return self._session

    def _post(
        self,
        method: str,
        payload: dict[str, Any],
        *,
        timeout_override: int | None = None,
    ) -> dict[str, Any]:
        self._require_token()
        session = self._get_session()
        url = f"{RUBIKA_API_BASE}/{self.cfg.token_or_secret}/{method}"
        effective_timeout = max(self.timeout, int(timeout_override)) if timeout_override else self.timeout
        try:
            resp = session.post(url, json=payload, timeout=effective_timeout)
        except Exception as exc:
            msg = sanitize_bot_error_message(str(exc), self.cfg.token_or_secret)
            exc_name = exc.__class__.__name__.lower()
            is_timeout = "timeout" in exc_name or "timed out" in msg.lower()
            kind_label = "Timeout" if is_timeout else "شبکه"
            logger.error("Rubika %s error during %s: %s", kind_label, method, msg)
            raise BotNetworkError(
                f"خطای {kind_label} در ارتباط با روبیکا ({method}): {msg}",
                is_timeout=is_timeout,
            ) from exc

        if resp.status_code in (401, 403):
            raise BotAuthenticationError("توکن ربات روبیکا نامعتبر یا فاقد مجوز است.")
        if resp.status_code == 429:
            retry_raw = ""
            headers = getattr(resp, "headers", None)
            if isinstance(headers, dict):
                retry_raw = str(headers.get("Retry-After") or headers.get("retry-after") or "").strip()
            retry_after = int(retry_raw) if retry_raw.isdigit() else 5
            raise BotRateLimitError(
                f"محدودیت نرخ درخواست روبیکا (HTTP 429) در متد {method}. تلاش مجدد پس از {retry_after} ثانیه.",
                status_code=429,
                api_status="TOO_REQUESTS",
                detail="rate_limited",
                retry_after=retry_after,
            )
        if not resp.ok:
            msg = sanitize_bot_error_message(resp.text, self.cfg.token_or_secret)
            logger.error("Rubika HTTP API error (%s) during %s: %s", resp.status_code, method, msg)
            raise BotApiError(
                f"پاسخ ناموفق API روبیکا ({resp.status_code}): {msg}",
                status_code=resp.status_code,
                detail=msg,
            )

        try:
            data = resp.json()
        except ValueError as exc:
            raise BotApiError(
                "پاسخ API روبیکا در قالب JSON معتبر نبود.",
                status_code=resp.status_code,
                detail="invalid_json",
            ) from exc

        status_val = str(data.get("status") or "").upper()
        if status_val and status_val != "OK":
            detail = sanitize_bot_error_message(
                str(data.get("status_det") or data.get("message") or status_val),
                self.cfg.token_or_secret,
            )
            if "TOO_REQUEST" in status_val or "TOO_REQUEST" in detail.upper():
                raise BotRateLimitError(
                    f"محدودیت نرخ درخواست روبیکا ({status_val}): {detail}",
                    status_code=resp.status_code,
                    api_status=status_val,
                    detail=detail,
                    retry_after=5,
                )
            if (
                "INVALID_AUTH" in status_val
                or "INVALID_ACCESS" in status_val
                or "INVALID_TOKEN" in detail.upper()
                or "UNAUTH" in detail.upper()
            ):
                raise BotAuthenticationError(f"توکن ربات روبیکا تایید نشد: {detail}")
            if "TOKEN" in detail.upper() and "INVALID" in detail.upper():
                raise BotAuthenticationError(f"توکن ربات روبیکا تایید نشد: {detail}")
            logger.error("Rubika Bot API rejected %s (status=%s): %s", method, status_val, detail)
            raise BotApiError(
                f"خطای API روبیکا ({status_val}): {detail}",
                status_code=resp.status_code,
                api_status=status_val,
                detail=detail,
            )
        return data

    def check_connection(self) -> dict[str, Any]:
        res = self._post("getMe", {})
        bot_data = res.get("data", {}).get("bot") or res.get("data") or {}
        raw_username = str(bot_data.get("username") or "").strip().lstrip("@")
        # Never fall back Persian bot_title as @username because it breaks channel guides & deep links.
        clean_username = raw_username if raw_username and not any(ch.isspace() for ch in raw_username) else ""
        return {
            "ok": True,
            "bot_id": str(bot_data.get("bot_id") or ""),
            "username": f"@{clean_username}" if clean_username else "",
            "first_name": str(bot_data.get("bot_title") or ""),
        }

    def set_commands(self, commands: list[dict[str, str]]) -> None:
        bot_commands = [
            {"command": cmd["command"].lstrip("/"), "description": cmd["description"]}
            for cmd in commands
            if cmd.get("command") and cmd.get("description")
        ]
        if not bot_commands:
            return
        try:
            self._post("setCommands", {"bot_commands": bot_commands})
        except BotAdapterError as exc:
            logger.warning("Rubika setCommands non-fatal failure: %s", exc)
            return

    @staticmethod
    def parse_update_event(upd: dict[str, Any], idx: int = 0) -> dict[str, Any] | None:
        """
        Normalize a single raw Rubika Bot API v3 update object across ReceiveQuery,
        NewMessage, UpdatedMessage, StartedBot, and wrapped envelopes.
        """
        if not isinstance(upd, dict):
            logger.warning("Ignoring non-dict Rubika update item at index=%s", idx)
            return None

        if isinstance(upd.get("update"), dict):
            upd = upd["update"]

        upd_type = str(upd.get("type") or "").strip()
        upd_type_lower = upd_type.lower()
        chat_id = str(upd.get("chat_id") or "").strip()
        raw_uid = str(upd.get("update_id") or "").strip()

        if upd_type_lower == "stoppedbot":
            return None

        if upd_type_lower == "startedbot":
            started_msg = (
                upd.get("new_message")
                if isinstance(upd.get("new_message"), dict)
                else upd.get("message")
                if isinstance(upd.get("message"), dict)
                else {}
            )
            resolved_chat = str(chat_id or started_msg.get("chat_id") or "").strip()
            resolved_sender = str(
                upd.get("sender_id") or started_msg.get("sender_id") or resolved_chat
            ).strip()
            ev_id = raw_uid or str(started_msg.get("message_id") or f"start:{resolved_chat}:{idx}")
            return {
                "update_id": ev_id,
                "kind": "message",
                "is_callback": False,
                "button_id": "",
                "callback_query_id": "",
                "chat_id": resolved_chat,
                "sender_id": resolved_sender,
                "message_id": str(started_msg.get("message_id") or ""),
                "event_time": str(started_msg.get("time") or upd.get("time") or ""),
                "text": "/start",
                "malformed_callback": False,
            }

        is_receive_query = upd_type_lower in {"receivequery", "callbackquery", "callback_query"} or (
            isinstance(upd.get("inline_message"), dict) and not upd.get("new_message")
        )
        if is_receive_query:
            inline_msg = (
                upd.get("inline_message") if isinstance(upd.get("inline_message"), dict) else {}
            )
            query_obj = upd.get("query") if isinstance(upd.get("query"), dict) else {}
            data_obj = upd.get("data") if isinstance(upd.get("data"), dict) else {}
            new_msg = upd.get("new_message") if isinstance(upd.get("new_message"), dict) else {}

            btn_id = (
                _extract_button_id_from_dict(inline_msg)
                or _extract_button_id_from_dict(query_obj)
                or _extract_button_id_from_dict(data_obj)
                or _extract_button_id_from_dict(new_msg)
                or _extract_button_id_from_dict(upd)
            )
            msg_id = str(
                inline_msg.get("message_id")
                or query_obj.get("message_id")
                or upd.get("message_id")
                or ""
            ).strip()
            resolved_chat = str(
                inline_msg.get("chat_id")
                or query_obj.get("chat_id")
                or new_msg.get("chat_id")
                or chat_id
            ).strip()
            resolved_sender = str(
                inline_msg.get("sender_id")
                or query_obj.get("sender_id")
                or upd.get("sender_id")
                or new_msg.get("sender_id")
                or resolved_chat
            ).strip()
            event_time = str(
                inline_msg.get("time")
                or query_obj.get("time")
                or upd.get("time")
                or upd.get("timestamp")
                or ""
            ).strip()

            raw_inline_text = str(
                inline_msg.get("text") or query_obj.get("text") or upd.get("text") or ""
            ).strip()
            malformed_callback = False
            if btn_id:
                btn_payload = btn_id
            elif _is_direct_command_text(raw_inline_text):
                btn_payload = raw_inline_text
            else:
                malformed_callback = True
                btn_payload = "__invalid_callback__"
                logger.warning(
                    "Rubika ReceiveQuery callback missing aux_data.button_id (chat=%s, msg_id=%s, keys=%s)",
                    resolved_chat or "-",
                    msg_id or "-",
                    sorted(upd.keys()),
                )

            # ReceiveQuery reuses the bot's original inline_message.message_id across multiple clicks;
            # use canonical update_id / event_time / button_id without fragile batch index when available.
            if raw_uid:
                cb_uid = f"rbk_cb:{raw_uid}:{msg_id}:{resolved_sender}:{btn_payload}"
            elif event_time:
                cb_uid = f"rbk_cb:{msg_id}:{resolved_sender}:{btn_payload}:{event_time}"
            else:
                cb_uid = f"rbk_cb:{msg_id}:{resolved_sender}:{btn_payload}:{idx}"

            return {
                "update_id": cb_uid,
                "kind": "callback_query",
                "is_callback": True,
                "button_id": btn_id,
                "callback_query_id": "",
                "chat_id": resolved_chat,
                "sender_id": resolved_sender,
                "message_id": msg_id,
                "event_time": event_time,
                "text": btn_payload,
                "malformed_callback": malformed_callback,
            }

        if upd_type_lower in {"newmessage", "updatedmessage", "message"} or any(
            k in upd for k in ("new_message", "updated_message", "message", "text")
        ):
            msg_obj = (
                upd.get("new_message")
                if isinstance(upd.get("new_message"), dict)
                else upd.get("updated_message")
                if isinstance(upd.get("updated_message"), dict)
                else upd.get("message")
                if isinstance(upd.get("message"), dict)
                else {}
            )
            btn_id = _extract_button_id_from_dict(msg_obj) or _extract_button_id_from_dict(upd)
            text = str(msg_obj.get("text") or upd.get("text") or "").strip()
            msg_id = str(msg_obj.get("message_id") or upd.get("message_id") or "").strip()
            resolved_chat = str(chat_id or msg_obj.get("chat_id") or "").strip()
            resolved_sender = str(
                msg_obj.get("sender_id") or upd.get("sender_id") or resolved_chat
            ).strip()
            event_time = str(msg_obj.get("time") or upd.get("time") or "").strip()
            base_uid = raw_uid or msg_id or f"msg:{resolved_chat}:{event_time}:{idx}"
            cb_uid = f"rbk_cb:{base_uid}:{btn_id}" if (btn_id and (raw_uid or msg_id)) else (
                f"rbk_cb:{base_uid}:{btn_id}:{idx}" if btn_id else base_uid
            )
            return {
                "update_id": cb_uid,
                "kind": "callback_query" if btn_id else "message",
                "is_callback": bool(btn_id),
                "button_id": btn_id,
                "callback_query_id": "",
                "chat_id": resolved_chat,
                "sender_id": resolved_sender,
                "message_id": msg_id,
                "event_time": event_time,
                "text": btn_id or text,
                "malformed_callback": False,
            }

        logger.warning(
            "Unsupported Rubika update type=%r keys=%s",
            upd_type,
            sorted(upd.keys()),
        )
        return None

    def get_updates(
        self, *, offset: str | int | None = None, timeout: int = 25, limit: int = 50
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"limit": max(1, min(100, int(limit or 50)))}
        if offset is not None and str(offset).strip():
            payload["offset_id"] = str(offset).strip()

        res = self._post("getUpdates", payload, timeout_override=max(self.timeout, int(timeout) + 5))
        data = res.get("data") or {}
        raw_updates = data.get("updates") or []
        normalized: list[dict[str, Any]] = []
        for idx, upd in enumerate(raw_updates):
            parsed = self.parse_update_event(upd, idx=idx)
            if parsed is not None:
                normalized.append(parsed)
        next_offset = str(data.get("next_offset_id") or "").strip() or str(offset or "").strip()
        return {"updates": normalized, "next_offset": next_offset}

    @staticmethod
    def build_chat_keypad_payload(buttons: list[list[dict[str, Any]]] | None) -> dict[str, Any] | None:
        keypad = build_rubika_inline_keypad(buttons)
        if not keypad:
            return None
        return {
            "chat_keypad_type": "New",
            "chat_keypad": {
                "rows": keypad["rows"],
                "resize_keyboard": True,
                "on_time_keyboard": False,
            },
        }

    def _upload_media_file(self, *, file_path: str, file_type: str) -> str:
        """
        Execute Rubika Bot API v3 two-step upload:
        1) POST requestSendFile {"type": "Image"|"Video"|"File"} -> upload_url
        2) POST multipart/form-data file to upload_url -> file_id
        """
        from pathlib import Path

        path_obj = Path(file_path)
        if not path_obj.exists() or not path_obj.is_file():
            raise BotConfigurationError(f"فایل رسانه یافت نشد: {path_obj.name}")

        req_res = self._post("requestSendFile", {"type": file_type}, timeout_override=20)
        req_data = req_res.get("data") or {}
        upload_url = str(req_data.get("upload_url") or req_res.get("upload_url") or "").strip()
        if not upload_url or not upload_url.lower().startswith(("https://", "http://")):
            raise BotApiError(
                "آدرس آپلود رسانه (upload_url) از سرویس روبیکا دریافت نشد.",
                detail="missing_upload_url",
            )

        session = self._get_session()
        try:
            with path_obj.open("rb") as fh:
                upload_resp = session.post(
                    upload_url,
                    files={"file": (path_obj.name, fh)},
                    timeout=max(self.timeout, 60),
                )
        except Exception as exc:
            msg = sanitize_bot_error_message(str(exc), self.cfg.token_or_secret)
            is_timeout = "timeout" in exc.__class__.__name__.lower() or "timed out" in msg.lower()
            raise BotNetworkError(
                f"خطا در آپلود فایل رسانه به روبیکا: {msg}",
                is_timeout=is_timeout,
            ) from exc

        if not upload_resp.ok:
            msg = sanitize_bot_error_message(upload_resp.text, self.cfg.token_or_secret)
            raise BotApiError(
                f"آپلود فایل در روبیکا ناموفق بود ({upload_resp.status_code}): {msg}",
                status_code=upload_resp.status_code,
                detail=msg,
            )

        try:
            upload_json = upload_resp.json()
        except ValueError as exc:
            raise BotApiError(
                "پاسخ سرور آپلود روبیکا در قالب JSON معتبر نبود.",
                status_code=upload_resp.status_code,
                detail="invalid_upload_json",
            ) from exc

        u_data = upload_json.get("data") if isinstance(upload_json.get("data"), dict) else upload_json
        file_id = str(u_data.get("file_id") or upload_json.get("file_id") or "").strip()
        if not file_id:
            raise BotApiError(
                "شناسه فایل (file_id) پس از آپلود از روبیکا دریافت نشد.",
                detail="missing_file_id",
            )
        return file_id

    def send_reply(
        self,
        *,
        chat_id: str | int,
        text: str,
        buttons: list[list[dict[str, str]]] | None = None,
        reply_to_message_id: str | int | None = None,
        allow_degraded_fallback: bool = False,
    ) -> str:
        base_payload: dict[str, Any] = {
            "chat_id": str(chat_id),
            "text": text[:4096],
            "disable_notification": False,
        }
        if reply_to_message_id:
            base_payload["reply_to_message_id"] = str(reply_to_message_id)

        inline_keypad = build_rubika_inline_keypad(buttons)

        if inline_keypad:
            inline_payload = {**base_payload, "inline_keypad": inline_keypad}
            try:
                res = self._post("sendMessage", inline_payload)
            except (BotAuthenticationError, BotNetworkError, BotRateLimitError) as exc:
                logger.error(
                    "Rubika sendMessage with inline_keypad aborted (%s) for chat=%s: %s",
                    exc.error_kind,
                    chat_id,
                    exc,
                )
                raise
            except BotApiError as inline_exc:
                logger.error(
                    "Rubika API rejected inline_keypad for chat=%s (status=%s, api_status=%s): %s",
                    chat_id,
                    inline_exc.status_code,
                    inline_exc.api_status,
                    inline_exc.detail,
                )
                if not allow_degraded_fallback:
                    raise
                chat_keypad_extra = self.build_chat_keypad_payload(buttons)
                if not chat_keypad_extra:
                    raise
                logger.warning(
                    "Attempting explicit degraded chat_keypad fallback for chat=%s after logged inline_keypad error: %s",
                    chat_id,
                    inline_exc.detail,
                )
                res = self._post("sendMessage", {**base_payload, **chat_keypad_extra})
        else:
            res = self._post("sendMessage", base_payload)

        data = res.get("data") or {}
        msg_id = data.get("message_id") or res.get("message_id") or ""
        return str(msg_id)

    def send_location_pin(
        self,
        *,
        destination: str,
        latitude: float,
        longitude: float,
    ) -> str:
        """Send an approximate public location pin using Rubika Bot API v3 sendLocation."""
        self._require_configured(destination)
        res = self._post(
            "sendLocation",
            {
                "chat_id": str(destination),
                "latitude": str(round(float(latitude), 2)),
                "longitude": str(round(float(longitude), 2)),
            },
        )
        data = res.get("data") or {}
        msg_id = data.get("message_id") or res.get("message_id") or ""
        return str(msg_id)

    def send_post(
        self, *, destination: str, caption: str, media_file_paths: list[dict[str, str]] | None = None
    ) -> str:
        self._require_configured(destination)
        from pathlib import Path

        valid_media: list[tuple[str, str]] = []
        for item in media_file_paths or []:
            if not isinstance(item, dict):
                continue
            p = str(item.get("path") or "").strip()
            mtype = str(item.get("media_type") or "").strip().lower()
            if not p or not Path(p).exists():
                continue
            rubika_type = "Video" if mtype == "video" else "Image"
            valid_media.append((p, rubika_type))

        if valid_media:
            first_msg_id = ""
            # Send media files sequentially (Rubika v3 has no single-call media album endpoint).
            caption_sent = False
            caption_fits_media = len(caption) <= 1024
            for idx, (path_str, rubika_type) in enumerate(valid_media[:10]):
                file_id = self._upload_media_file(file_path=path_str, file_type=rubika_type)
                payload: dict[str, Any] = {
                    "chat_id": str(destination),
                    "file_id": file_id,
                    "type": rubika_type,
                    "disable_notification": False,
                }
                if idx == 0 and caption and caption_fits_media:
                    payload["caption"] = caption
                    caption_sent = True
                res = self._post("sendFile", payload, timeout_override=30)
                data = res.get("data") or {}
                mid = str(data.get("message_id") or res.get("message_id") or "").strip()
                if not first_msg_id and mid:
                    first_msg_id = mid
            if caption and not caption_sent:
                text_res = self._post(
                    "sendMessage",
                    {
                        "chat_id": str(destination),
                        "text": caption[:4096],
                        "disable_notification": False,
                    },
                )
                text_data = text_res.get("data") or {}
                text_mid = str(text_data.get("message_id") or text_res.get("message_id") or "").strip()
                if text_mid:
                    first_msg_id = first_msg_id or text_mid
            if not first_msg_id:
                raise BotAdapterError("شناسه پیام رسانه ای از سرویس روبیکا دریافت نشد.")
            return first_msg_id

        res = self._post(
            "sendMessage",
            {
                "chat_id": str(destination),
                "text": caption[:4096],
                "disable_notification": False,
            },
        )
        data = res.get("data") or {}
        msg_id = data.get("message_id") or res.get("message_id")
        if not msg_id:
            raise BotAdapterError("شناسه پیام از سرویس روبیکا دریافت نشد.")
        return str(msg_id)

    def verify_channel_access(self, channel_ref: str) -> dict[str, Any]:
        self._require_token()
        import re

        clean = str(channel_ref or "").strip()
        if re.match(r"^(?:https?://)?(?:www\.)?rubika\.ir/joinc/", clean, flags=re.IGNORECASE):
            raise BotConfigurationError(
                "لینک دعوت خصوصی روبیکا مستقیما قابل استعلام از API ربات نیست. "
                "لطفا ربات را به عنوان مدیر در کانال قرار دهید و نام کاربری (@channel) یا شناسه چت کانال را وارد کنید."
            )
        if "rubika.ir/" in clean:
            slug = clean.split("rubika.ir/", 1)[1].strip("/").split("?", 1)[0].split("#", 1)[0].split("/")[0].lstrip("@")
            if slug:
                clean = f"@{slug}"
        if not clean:
            raise BotConfigurationError("شناسه یا نام کاربری کانال روبیکا را وارد کنید.")
        res = self._post("getChat", {"chat_id": clean})
        data = res.get("data") or {}
        chat = data.get("chat") if isinstance(data.get("chat"), dict) else data
        chat_id = str(chat.get("chat_id") or chat.get("object_guid") or clean).strip()
        title = str(
            chat.get("title") or chat.get("chat_title") or chat.get("name") or clean
        ).strip()
        uname = str(chat.get("username") or chat.get("chat_username") or "").strip()
        username = f"@{uname.lstrip('@')}" if uname else ""
        # Rubika Bot API v3 getChat confirms chat visibility, not full admin post permission (unlike Telegram getChatMember).
        return {
            "chat_id": chat_id,
            "title": title,
            "username": username,
            "status": "connected",
            "permissions": {
                "canPostMessages": True,
                "canEditMessages": False,
                "canDeleteMessages": False,
                "canManageChat": False,
            },
            "error": "",
        }


def _platform_config_with_db_token(platform: str, base_cfg: BotPlatformConfig) -> BotPlatformConfig:
    try:
        from .models import BotChannelConfig
        from .status_service import resolve_bot_runtime_token

        db_row = BotChannelConfig.objects.filter(platform=platform).first()
        resolved = resolve_bot_runtime_token(db_row, base_cfg)
        effective_token = str(resolved.get("token") or base_cfg.token_or_secret)
        return BotPlatformConfig(
            enabled=bool((db_row.enabled if db_row else False) or base_cfg.enabled),
            token_or_secret=effective_token,
            default_destination=base_cfg.default_destination,
            admin_ids=base_cfg.admin_ids,
        )
    except Exception:
        return base_cfg


def get_adapter_for_platform(platform: str) -> BaseBotAdapter:
    cfg = load_central_config()
    if platform == "telegram":
        return TelegramAdapter(_platform_config_with_db_token("telegram", cfg.telegram))
    if platform == "rubika":
        return RubikaAdapter(_platform_config_with_db_token("rubika", cfg.rubika))
    if platform == "telegram_supplemental":
        from .telethon_service import TelethonAdapter

        return TelethonAdapter(cfg.telegram_supplemental)  # type: ignore[return-value]
    raise ValueError(f"پلتفرم ربات نامعتبر است: {platform}")


def get_capabilities_matrix() -> dict[str, dict[str, Any]]:
    return {k: asdict(v) for k, v in PLATFORM_CAPABILITIES.items()}
