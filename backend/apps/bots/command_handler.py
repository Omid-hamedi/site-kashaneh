"""Unified incoming message & button callback dispatcher for Telegram and Rubika bots."""
from __future__ import annotations

from typing import Any

from .services import execute_bot_menu_command

BOT_INLINE_MENU_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "/latest", "text": "جدیدترین املاک"},
        {"id": "/sale", "text": "فروش و خرید"},
    ],
    [
        {"id": "/rent", "text": "رهن و اجاره"},
        {"id": "/search", "text": "جستجوی ملک"},
    ],
    [
        {"id": "/contact", "text": "تماس با ما"},
        {"id": "/about", "text": "درباره ما"},
    ],
]

TEXT_ALIAS_TO_COMMAND: dict[str, str] = {
    "شروع": "/start",
    "سلام": "/start",
    "درود": "/start",
    "منو": "/start",
    "راهنما": "/help",
    "جدیدترین املاک": "/latest",
    "جدیدترین": "/latest",
    "فروش و خرید": "/sale",
    "خرید": "/sale",
    "فروش": "/sale",
    "رهن و اجاره": "/rent",
    "اجاره": "/rent",
    "رهن": "/rent",
    "جستجوی ملک": "/search",
    "جستجو": "/search",
    "تماس با ما": "/contact",
    "تماس": "/contact",
    "درباره ما": "/about",
    "درباره": "/about",
}


def parse_incoming_text_to_command(raw_text: str) -> tuple[str, str]:
    """
    Map incoming slash commands, button callback payloads, or natural Persian user messages
    to a read-only command and optional search query without storing user personal data.
    """
    cleaned = " ".join(str(raw_text or "").strip().split())
    if not cleaned:
        return "/start", ""

    if cleaned.startswith("/"):
        parts = cleaned.split(maxsplit=1)
        cmd = parts[0].lower()
        if "@" in cmd:
            cmd = cmd.split("@", 1)[0]
        query = parts[1].strip() if len(parts) > 1 else ""
        return cmd, query

    normalized_key = cleaned.lower()
    if normalized_key in TEXT_ALIAS_TO_COMMAND:
        return TEXT_ALIAS_TO_COMMAND[normalized_key], ""

    if normalized_key.startswith("جستجو "):
        return "/search", cleaned[len("جستجو "):].strip()

    return "/search", cleaned


def handle_incoming_bot_event(*, platform: str, event: dict[str, Any]) -> dict[str, Any]:
    """
    Process a normalized incoming message/callback event and build a Persian response + menu buttons.
    """
    chat_id = str(event.get("chat_id") or "").strip()
    sender_id = str(event.get("sender_id") or chat_id).strip()
    raw_text = str(event.get("text") or "").strip()

    cmd, query_text = parse_incoming_text_to_command(raw_text)
    result = execute_bot_menu_command(
        platform=platform,
        sender_id=sender_id,
        command=cmd,
        query_text=query_text,
    )

    if cmd.startswith("/admin"):
        reply_text = str(result.get("message") or "درخواست مدیریتی پردازش شد.")
        buttons = BOT_INLINE_MENU_BUTTONS if result.get("authorized") else None
    elif result.get("disabled"):
        reply_text = str(result.get("message") or "")
        buttons = BOT_INLINE_MENU_BUTTONS
    elif "items" in result:
        items = result.get("items") or []
        if result.get("needs_query"):
            reply_text = str(result.get("message") or "")
        elif not items:
            if query_text:
                reply_text = (
                    f"مورد فعالی مطابق با عبارت «{query_text}» یافت نشد.\n"
                    "می توانید از دکمه های زیر یا عبارت دیگری استفاده کنید."
                )
            else:
                reply_text = "در حال حاضر ملک فعالی در این بخش ثبت نشده است."
        else:
            header = (
                f"نتایج جستجو برای «{query_text}» ({len(items)} مورد):"
                if cmd == "/search" and query_text
                else f"فهرست فایل های فعال ({len(items)} مورد):"
            )
            reply_text = f"{header}\n\n" + "\n\n━━━━━━━━━━\n\n".join(str(x) for x in items)
        buttons = BOT_INLINE_MENU_BUTTONS
    else:
        reply_text = str(result.get("message") or "")
        buttons = BOT_INLINE_MENU_BUTTONS

    return {
        "chat_id": chat_id,
        "sender_id": sender_id,
        "command": cmd,
        "reply_text": reply_text,
        "buttons": buttons,
        "raw_result": result,
    }
