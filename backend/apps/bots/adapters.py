"""Platform adapters for Telegram (pyTelegramBotAPI) and Rubika (Bot API v3 / rubiko)."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from config.central_config import BotPlatformConfig, load_central_config
from config.env import is_placeholder_value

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
}


class BotAdapterError(RuntimeError):
    """Base error for bot configuration or network failures."""


class BotConfigurationError(BotAdapterError):
    """Raised when bot token, destination, or SDK package is not configured."""


class BotAuthenticationError(BotAdapterError):
    """Raised when the platform API rejects the configured bot token."""


class BotConflictError(BotAdapterError):
    """Raised when another poller or active webhook conflicts with getUpdates."""


class BotUnsupportedOperationError(BotAdapterError):
    """Raised honestly when the messaging platform does not support edit/delete."""


def sanitize_bot_error_message(raw_message: str, token: str = "") -> str:
    """Remove bot token substrings from error messages before logging or persisting."""
    text = str(raw_message or "").strip()
    cleaned_token = (token or "").strip()
    if cleaned_token and cleaned_token in text:
        text = text.replace(cleaned_token, "***BOT_TOKEN***")
    return text[:500]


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
        try:
            import telebot
        except ImportError as exc:
            raise BotConfigurationError("کتابخانه pyTelegramBotAPI نصب نیست.") from exc
        return telebot.TeleBot(self.cfg.token_or_secret, parse_mode=None, threaded=False)

    def _wrap_telegram_error(self, exc: Exception) -> BotAdapterError:
        msg = sanitize_bot_error_message(str(exc), self.cfg.token_or_secret)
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
        try:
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
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def clear_webhook(self, *, drop_pending_updates: bool = False) -> bool:
        bot = self._client()
        try:
            result = bot.delete_webhook(drop_pending_updates=drop_pending_updates)
            return bool(result)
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
                bot.set_my_commands(tg_commands)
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
        try:
            updates = bot.get_updates(
                offset=numeric_offset,
                limit=limit,
                timeout=timeout,
                allowed_updates=["message", "callback_query"],
            )
            max_update_id: int | None = None
            normalized: list[dict[str, Any]] = []
            for upd in updates or []:
                uid = getattr(upd, "update_id", None)
                if isinstance(uid, int):
                    max_update_id = uid if max_update_id is None else max(max_update_id, uid)
                cb = getattr(upd, "callback_query", None)
                msg = getattr(upd, "message", None)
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
            bot.answer_callback_query(callback_query_id, text=text[:200] if text else None)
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
                row_btns = [
                    InlineKeyboardButton(text=b["text"], callback_data=b["id"])
                    for b in row
                    if b.get("text") and b.get("id")
                ]
                if row_btns:
                    markup.row(*row_btns)
        reply_id: int | None = None
        if reply_to_message_id is not None and str(reply_to_message_id).isdigit():
            reply_id = int(str(reply_to_message_id))
        try:
            msg = bot.send_message(
                chat_id,
                text[:4096],
                reply_markup=markup,
                reply_to_message_id=reply_id,
            )
            return str(getattr(msg, "message_id", "") or "")
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def send_post(
        self, *, destination: str, caption: str, media_file_paths: list[dict[str, str]] | None = None
    ) -> str:
        self._require_configured(destination)
        bot = self._client()
        media_list = media_file_paths or []
        first_image = next((m for m in media_list if m.get("media_type") == "image"), None)
        first_video = next((m for m in media_list if m.get("media_type") == "video"), None)

        try:
            if first_image and first_image.get("path"):
                with open(first_image["path"], "rb") as fh:
                    msg = bot.send_photo(destination, fh, caption=caption[:1024])
                return str(msg.message_id)
            if first_video and first_video.get("path"):
                with open(first_video["path"], "rb") as fh:
                    msg = bot.send_video(destination, fh, caption=caption[:1024])
                return str(msg.message_id)
            msg = bot.send_message(destination, caption[:4096])
            return str(msg.message_id)
        except Exception as exc:
            raise self._wrap_telegram_error(exc) from exc

    def edit_post(self, *, destination: str, external_message_id: str, caption: str) -> None:
        self._require_configured(destination)
        bot = self._client()
        try:
            bot.edit_message_caption(
                chat_id=destination, message_id=int(external_message_id), caption=caption[:1024]
            )
        except Exception:
            try:
                bot.edit_message_text(
                    text=caption[:4096], chat_id=destination, message_id=int(external_message_id)
                )
            except Exception as exc:
                raise self._wrap_telegram_error(exc) from exc

    def delete_post(self, *, destination: str, external_message_id: str) -> None:
        self._require_configured(destination)
        bot = self._client()
        try:
            bot.delete_message(chat_id=destination, message_id=int(external_message_id))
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

    def _post(self, method: str, payload: dict[str, Any]) -> dict[str, Any]:
        self._require_token()
        session = self._get_session()
        url = f"{RUBIKA_API_BASE}/{self.cfg.token_or_secret}/{method}"
        try:
            resp = session.post(url, json=payload, timeout=self.timeout)
        except Exception as exc:
            msg = sanitize_bot_error_message(str(exc), self.cfg.token_or_secret)
            raise BotAdapterError(f"خطای شبکه در ارتباط با روبیکا ({method}): {msg}") from exc

        if resp.status_code in (401, 403):
            raise BotAuthenticationError("توکن ربات روبیکا نامعتبر یا فاقد مجوز است.")
        if not resp.ok:
            msg = sanitize_bot_error_message(resp.text, self.cfg.token_or_secret)
            raise BotAdapterError(f"پاسخ ناموفق روبیکا ({resp.status_code}): {msg}")

        try:
            data = resp.json()
        except ValueError as exc:
            raise BotAdapterError("پاسخ روبیکا در قالب JSON معتبر نبود.") from exc

        status_val = str(data.get("status") or "").upper()
        if status_val and status_val != "OK":
            detail = sanitize_bot_error_message(
                str(data.get("status_det") or data.get("message") or status_val),
                self.cfg.token_or_secret,
            )
            if "INVALID" in detail.upper() or "TOKEN" in detail.upper() or "UNAUTH" in detail.upper():
                raise BotAuthenticationError(f"توکن ربات روبیکا تایید نشد: {detail}")
            raise BotAdapterError(f"خطای سرویس روبیکا: {detail}")
        return data

    def check_connection(self) -> dict[str, Any]:
        res = self._post("getMe", {})
        bot_data = res.get("data", {}).get("bot") or res.get("data") or {}
        username = str(bot_data.get("username") or bot_data.get("bot_title") or "")
        return {
            "ok": True,
            "bot_id": str(bot_data.get("bot_id") or ""),
            "username": f"@{username.lstrip('@')}" if username else "",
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
        except BotAdapterError:
            return

    def get_updates(
        self, *, offset: str | int | None = None, timeout: int = 25, limit: int = 50
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"limit": limit}
        if offset is not None and str(offset).strip():
            payload["offset_id"] = str(offset).strip()

        prev_timeout = self.timeout
        self.timeout = max(prev_timeout, int(timeout) + 5)
        try:
            res = self._post("getUpdates", payload)
        finally:
            self.timeout = prev_timeout
        data = res.get("data") or {}
        raw_updates = data.get("updates") or []
        normalized: list[dict[str, Any]] = []
        for idx, upd in enumerate(raw_updates):
            if not isinstance(upd, dict):
                continue
            upd_type = str(upd.get("type") or "")
            chat_id = str(upd.get("chat_id") or "")
            root_aux = upd.get("aux_data") if isinstance(upd.get("aux_data"), dict) else {}

            if upd_type == "StartedBot":
                started_msg = upd.get("new_message") or upd.get("message") or {}
                resolved_chat = str(chat_id or started_msg.get("chat_id") or "")
                resolved_sender = str(upd.get("sender_id") or started_msg.get("sender_id") or resolved_chat)
                ev_id = str(upd.get("update_id") or started_msg.get("message_id") or f"start:{resolved_chat}:{idx}")
                normalized.append(
                    {
                        "update_id": ev_id,
                        "kind": "message",
                        "callback_query_id": "",
                        "chat_id": resolved_chat,
                        "sender_id": resolved_sender,
                        "message_id": str(started_msg.get("message_id") or ""),
                        "text": "/start",
                    }
                )
            elif upd_type == "ReceiveQuery":
                inline_msg = upd.get("inline_message") or {}
                inline_aux = inline_msg.get("aux_data") if isinstance(inline_msg.get("aux_data"), dict) else {}
                btn_id = str(inline_aux.get("button_id") or root_aux.get("button_id") or "").strip()
                msg_id = str(inline_msg.get("message_id") or upd.get("message_id") or "")
                resolved_chat = str(inline_msg.get("chat_id") or chat_id)
                resolved_sender = str(inline_msg.get("sender_id") or upd.get("sender_id") or resolved_chat)
                btn_payload = btn_id or str(inline_msg.get("text") or upd.get("text") or "").strip()
                # ReceiveQuery reuses the bot's original inline_message.message_id across multiple clicks;
                # build a distinct composite event key so subsequent button clicks are never dropped.
                raw_uid = str(upd.get("update_id") or "").strip()
                cb_uid = (
                    f"rbk_cb:{raw_uid}:{msg_id}:{resolved_sender}:{btn_payload}:{idx}"
                    if raw_uid
                    else f"rbk_cb:{msg_id}:{resolved_sender}:{btn_payload}:{idx}"
                )
                normalized.append(
                    {
                        "update_id": cb_uid,
                        "kind": "callback_query",
                        "callback_query_id": "",
                        "chat_id": resolved_chat,
                        "sender_id": resolved_sender,
                        "message_id": msg_id,
                        "text": btn_payload,
                    }
                )
            elif upd_type in {"NewMessage", "UpdatedMessage"} or "new_message" in upd or "message" in upd:
                msg_obj = upd.get("new_message") or upd.get("updated_message") or upd.get("message") or {}
                msg_aux = msg_obj.get("aux_data") if isinstance(msg_obj.get("aux_data"), dict) else {}
                btn_id = str(msg_aux.get("button_id") or root_aux.get("button_id") or "").strip()
                text = str(msg_obj.get("text") or upd.get("text") or "").strip()
                msg_id = str(msg_obj.get("message_id") or upd.get("message_id") or "")
                resolved_chat = str(chat_id or msg_obj.get("chat_id") or "")
                resolved_sender = str(msg_obj.get("sender_id") or upd.get("sender_id") or resolved_chat)
                raw_uid = str(upd.get("update_id") or msg_id or f"msg:{resolved_chat}:{idx}")
                normalized.append(
                    {
                        "update_id": f"rbk_cb:{raw_uid}:{btn_id}:{idx}" if btn_id else raw_uid,
                        "kind": "callback_query" if btn_id else "message",
                        "callback_query_id": "",
                        "chat_id": resolved_chat,
                        "sender_id": resolved_sender,
                        "message_id": msg_id,
                        "text": btn_id or text,
                    }
                )
        next_offset = str(data.get("next_offset_id") or (offset or ""))
        return {"updates": normalized, "next_offset": next_offset}

    def send_reply(
        self,
        *,
        chat_id: str | int,
        text: str,
        buttons: list[list[dict[str, str]]] | None = None,
        reply_to_message_id: str | int | None = None,
    ) -> str:
        base_payload: dict[str, Any] = {
            "chat_id": str(chat_id),
            "text": text[:4096],
            "disable_notification": False,
        }
        if reply_to_message_id:
            base_payload["reply_to_message_id"] = str(reply_to_message_id)

        rows: list[dict[str, Any]] = []
        if buttons:
            for row in buttons:
                btn_row = [
                    {"id": b["id"], "type": "Simple", "button_text": b["text"]}
                    for b in row
                    if b.get("id") and b.get("text")
                ]
                if btn_row:
                    rows.append({"buttons": btn_row})

        if rows:
            inline_payload = {**base_payload, "inline_keypad": {"rows": rows}}
            try:
                res = self._post("sendMessage", inline_payload)
            except BotAuthenticationError:
                raise
            except BotAdapterError:
                # Fallback to Rubika persistent chat_keypad if inline_keypad is rejected
                chat_keypad_payload = {
                    **base_payload,
                    "chat_keypad_type": "New",
                    "chat_keypad": {
                        "rows": rows,
                        "resize_keyboard": True,
                        "on_time_keyboard": False,
                    },
                }
                try:
                    res = self._post("sendMessage", chat_keypad_payload)
                except BotAuthenticationError:
                    raise
                except BotAdapterError:
                    res = self._post("sendMessage", base_payload)
        else:
            res = self._post("sendMessage", base_payload)

        data = res.get("data") or {}
        msg_id = data.get("message_id") or res.get("message_id") or ""
        return str(msg_id)

    def send_post(
        self, *, destination: str, caption: str, media_file_paths: list[dict[str, str]] | None = None
    ) -> str:
        self._require_configured(destination)
        res = self._post(
            "sendMessage",
            {
                "chat_id": destination,
                "text": caption[:4096],
                "disable_notification": False,
            },
        )
        data = res.get("data") or {}
        msg_id = data.get("message_id") or res.get("message_id")
        if not msg_id:
            raise BotAdapterError("شناسه پیام از سرویس روبیکا دریافت نشد.")
        return str(msg_id)


def get_adapter_for_platform(platform: str) -> BaseBotAdapter:
    cfg = load_central_config()
    if platform == "telegram":
        return TelegramAdapter(cfg.telegram)
    if platform == "rubika":
        return RubikaAdapter(cfg.rubika)
    raise ValueError(f"پلتفرم ربات نامعتبر است: {platform}")


def get_capabilities_matrix() -> dict[str, dict[str, Any]]:
    return {k: asdict(v) for k, v in PLATFORM_CAPABILITIES.items()}
