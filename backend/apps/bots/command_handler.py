"""Unified incoming message & button callback dispatcher for Telegram and Rubika bots."""
from __future__ import annotations

import logging
import threading
import time
from typing import Any

from .services import execute_bot_menu_command

logger = logging.getLogger(__name__)

BOT_INLINE_MENU_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "menu:/latest", "text": "جدیدترین املاک"},
        {"id": "menu:/search", "text": "جستجوی ملک"},
    ],
    [
        {"id": "menu:/sale_menu", "text": "فروش و خرید"},
        {"id": "menu:/rent_menu", "text": "رهن و اجاره"},
    ],
    [
        {"id": "menu:/categories", "text": "دسته بندی املاک"},
        {"id": "menu:/help", "text": "راهنما"},
    ],
    [
        {"id": "menu:/contact", "text": "تماس با دفتر"},
        {"id": "menu:/about", "text": "درباره کاشانه"},
    ],
]

BOT_ADD_CHANNEL_ROW: list[dict[str, str]] = [
    {"id": "menu:/add_channel", "text": "افزودن به کانال"},
]

BOT_ADMIN_ROW_BUTTONS: list[dict[str, str]] = [
    {"id": "menu:/admin_status", "text": "وضعیت ربات (مدیریت)"},
    {"id": "menu:/admin_pending", "text": "در انتظار حذف"},
]

BOT_SALE_SUBMENU_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "cmd:sale:all", "text": "همه فایل های فروش"},
        {"id": "cmd:sale:apartment", "text": "فروش آپارتمان"},
    ],
    [
        {"id": "cmd:sale:villa", "text": "فروش خانه و ویلایی"},
        {"id": "cmd:sale:land", "text": "زمین و کلنگی"},
    ],
    [
        {"id": "cmd:sale:presale", "text": "فایل های پیش فروش"},
        {"id": "nav:main", "text": "بازگشت به منوی اصلی"},
    ],
]

BOT_RENT_SUBMENU_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "cmd:rent:all", "text": "همه فایل های رهن و اجاره"},
        {"id": "cmd:rent:apartment", "text": "اجاره آپارتمان"},
    ],
    [
        {"id": "cmd:rent:commercial", "text": "مغازه و تجاری"},
        {"id": "cmd:rent:mortgage", "text": "رهن کامل"},
    ],
    [
        {"id": "nav:main", "text": "بازگشت به منوی اصلی"},
    ],
]

BOT_CATEGORIES_SUBMENU_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "cmd:cat:apartment", "text": "آپارتمان"},
        {"id": "cmd:cat:villa", "text": "خانه و ویلایی"},
    ],
    [
        {"id": "cmd:cat:land", "text": "زمین و کلنگی"},
        {"id": "cmd:cat:commercial", "text": "تجاری و اداری"},
    ],
    [
        {"id": "cmd:cat:garden", "text": "باغ و ویلا"},
        {"id": "nav:main", "text": "بازگشت به منوی اصلی"},
    ],
]

BOT_SEARCH_PROMPT_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "cmd:search_q:ولیعصر", "text": "جستجو در ولیعصر"},
        {"id": "cmd:search_q:زعفرانیه", "text": "جستجو در زعفرانیه"},
    ],
    [
        {"id": "cmd:search_q:ائل گلی", "text": "جستجو در ائل گلی"},
        {"id": "nav:main", "text": "بازگشت به منوی اصلی"},
    ],
]

BOT_RESULT_ACTION_BUTTONS: list[list[dict[str, str]]] = [
    [
        {"id": "menu:/search", "text": "جستجوی جدید"},
        {"id": "menu:/latest", "text": "جدیدترین املاک"},
    ],
    [
        {"id": "menu:/sale_menu", "text": "فروش و خرید"},
        {"id": "menu:/rent_menu", "text": "رهن و اجاره"},
    ],
    [
        {"id": "nav:main", "text": "بازگشت به منوی اصلی"},
    ],
]

TEXT_ALIAS_TO_COMMAND: dict[str, str] = {
    "شروع": "/start",
    "سلام": "/start",
    "درود": "/start",
    "منو": "/start",
    "منوی اصلی": "/start",
    "بازگشت": "/start",
    "بازگشت به منو": "/start",
    "بازگشت به منوی اصلی": "/start",
    "راهنما": "/help",
    "جدیدترین املاک": "/latest",
    "جدیدترین": "/latest",
    "فروش و خرید": "/sale_menu",
    "خرید و فروش": "/sale_menu",
    "همه فایل های فروش": "/sale",
    "خرید": "/sale",
    "فروش": "/sale",
    "رهن و اجاره": "/rent_menu",
    "همه فایل های رهن و اجاره": "/rent",
    "اجاره": "/rent",
    "رهن": "/rent",
    "دسته بندی املاک": "/categories",
    "دسته بندی ملک ها": "/categories",
    "دسته بندی": "/categories",
    "جستجوی ملک": "/search",
    "جستجوی جدید": "/search",
    "جستجو": "/search",
    "تماس با ما": "/contact",
    "تماس با دفتر": "/contact",
    "تماس": "/contact",
    "درباره ما": "/about",
    "درباره کاشانه": "/about",
    "درباره": "/about",
    "افزودن به کانال": "/add_channel",
    "اتصال کانال": "/add_channel",
    "افزودن ربات به کانال": "/add_channel",
}

CALLBACK_ACTION_MAP: dict[str, tuple[str, str]] = {
    "nav:main": ("/start", ""),
    "menu:/start": ("/start", ""),
    "menu:/menu": ("/start", ""),
    "menu:/help": ("/help", ""),
    "menu:/latest": ("/latest", ""),
    "menu:/sale": ("/sale", ""),
    "menu:/sale_menu": ("/sale_menu", ""),
    "menu:/rent": ("/rent", ""),
    "menu:/rent_menu": ("/rent_menu", ""),
    "menu:/categories": ("/categories", ""),
    "menu:/search": ("/search", ""),
    "menu:/contact": ("/contact", ""),
    "menu:/about": ("/about", ""),
    "menu:/add_channel": ("/add_channel", ""),
    "cmd:add_channel_manual": ("/add_channel_manual", ""),
    "menu:/admin_status": ("/admin_status", ""),
    "menu:/admin_pending": ("/admin_pending", ""),
    "cmd:sale:all": ("/sale", ""),
    "cmd:sale:apartment": ("/sale", "آپارتمان"),
    "cmd:sale:villa": ("/sale", "ویلا"),
    "cmd:sale:land": ("/sale", "زمین"),
    "cmd:sale:presale": ("/sale", "پیش فروش"),
    "cmd:rent:all": ("/rent", ""),
    "cmd:rent:apartment": ("/rent", "آپارتمان"),
    "cmd:rent:commercial": ("/rent", "تجاری"),
    "cmd:rent:mortgage": ("/rent", "رهن"),
    "cmd:cat:apartment": ("/search", "آپارتمان"),
    "cmd:cat:villa": ("/search", "ویلا"),
    "cmd:cat:land": ("/search", "زمین"),
    "cmd:cat:commercial": ("/search", "تجاری"),
    "cmd:cat:garden": ("/search", "باغ"),
}

_CHAT_STATE_LOCK = threading.Lock()
_CHAT_CONVERSATION_STATES: dict[str, tuple[str, float]] = {}
_CHAT_STATE_TTL_SECONDS = 300.0
_CHAT_STATE_MAX_ENTRIES = 2000


def _state_key(platform: str, chat_id: str, sender_id: str) -> str:
    return f"{platform}:{chat_id}:{sender_id or chat_id}"


def get_bot_conversation_state(platform: str, chat_id: str, sender_id: str) -> str:
    key = _state_key(platform, chat_id, sender_id)
    now = time.monotonic()
    with _CHAT_STATE_LOCK:
        entry = _CHAT_CONVERSATION_STATES.get(key)
        if not entry:
            return ""
        mode, expires_at = entry
        if expires_at <= now:
            _CHAT_CONVERSATION_STATES.pop(key, None)
            return ""
        return mode


def set_bot_conversation_state(platform: str, chat_id: str, sender_id: str, mode: str) -> None:
    key = _state_key(platform, chat_id, sender_id)
    now = time.monotonic()
    with _CHAT_STATE_LOCK:
        if not mode:
            _CHAT_CONVERSATION_STATES.pop(key, None)
            return
        if len(_CHAT_CONVERSATION_STATES) >= _CHAT_STATE_MAX_ENTRIES:
            expired = [k for k, (_, exp) in _CHAT_CONVERSATION_STATES.items() if exp <= now]
            for k in expired:
                _CHAT_CONVERSATION_STATES.pop(k, None)
            while len(_CHAT_CONVERSATION_STATES) >= _CHAT_STATE_MAX_ENTRIES:
                oldest_key = next(iter(_CHAT_CONVERSATION_STATES))
                _CHAT_CONVERSATION_STATES.pop(oldest_key, None)
        _CHAT_CONVERSATION_STATES[key] = (mode, now + _CHAT_STATE_TTL_SECONDS)


def get_bot_menu_buttons(
    menu_key: str = "main",
    *,
    is_admin: bool = False,
    add_to_channel_enabled: bool = True,
) -> list[list[dict[str, str]]]:
    if menu_key == "sale_menu":
        return [list(row) for row in BOT_SALE_SUBMENU_BUTTONS]
    if menu_key == "rent_menu":
        return [list(row) for row in BOT_RENT_SUBMENU_BUTTONS]
    if menu_key == "categories":
        return [list(row) for row in BOT_CATEGORIES_SUBMENU_BUTTONS]
    if menu_key == "search_prompt":
        return [list(row) for row in BOT_SEARCH_PROMPT_BUTTONS]
    if menu_key == "results":
        return [list(row) for row in BOT_RESULT_ACTION_BUTTONS]
    rows = [list(row) for row in BOT_INLINE_MENU_BUTTONS]
    if add_to_channel_enabled:
        rows.append(list(BOT_ADD_CHANNEL_ROW))
    if is_admin:
        rows.append(list(BOT_ADMIN_ROW_BUTTONS))
    return rows


_PERSIAN_ARABIC_TRANS = str.maketrans(
    {
        "ي": "ی",
        "ى": "ی",
        "ك": "ک",
        "ة": "ه",
        "ؤ": "و",
        "أ": "ا",
        "إ": "ا",
        "٠": "0",
        "١": "1",
        "٢": "2",
        "٣": "3",
        "٤": "4",
        "٥": "5",
        "٦": "6",
        "٧": "7",
        "٨": "8",
        "٩": "9",
        "۰": "0",
        "۱": "1",
        "۲": "2",
        "۳": "3",
        "۴": "4",
        "۵": "5",
        "۶": "6",
        "۷": "7",
        "۸": "8",
        "۹": "9",
        "\u200c": " ",
        "\u200b": "",
        "\ufeff": "",
    }
)


def normalize_persian_text(raw_text: str) -> str:
    """Normalize Arabic variants, Persian/Arabic digits, and whitespace without ZWNJ."""
    translated = str(raw_text or "").translate(_PERSIAN_ARABIC_TRANS)
    return " ".join(translated.strip().split())


def parse_incoming_text_to_command(
    raw_text: str,
    *,
    is_callback: bool = False,
    session_state: str = "",
) -> tuple[str, str]:
    """
    Map incoming slash commands, button callback IDs, or natural Persian user messages
    to a read-only command and optional search query without storing user personal data.
    """
    cleaned = normalize_persian_text(raw_text)
    if not cleaned:
        return ("/invalid_callback", "") if is_callback else ("/start", "")

    if cleaned == "__invalid_callback__":
        return "/invalid_callback", ""

    lowered = cleaned.lower()

    if lowered in CALLBACK_ACTION_MAP:
        return CALLBACK_ACTION_MAP[lowered]

    if lowered.startswith("cmd:search_q:"):
        term = cleaned[len("cmd:search_q:") :].strip()
        return ("/search", term) if term else ("/search", "")

    if lowered.startswith("cmd:detail:"):
        ref = cleaned[len("cmd:detail:") :].strip()
        return ("/detail", ref) if ref else ("/detail", "")

    if lowered.startswith("menu:"):
        sub = cleaned[len("menu:") :].strip()
        if sub.startswith("/"):
            return parse_incoming_text_to_command(sub, is_callback=False, session_state="")
        logger.warning("Unknown menu callback payload=%r", cleaned)
        return "/invalid_callback", cleaned

    if lowered.startswith(("cmd:", "nav:")):
        logger.warning("Unknown callback button_id=%r", cleaned)
        return "/invalid_callback", cleaned

    if cleaned.startswith("/"):
        parts = cleaned.split(maxsplit=1)
        cmd = parts[0].lower()
        if "@" in cmd:
            cmd = cmd.split("@", 1)[0]
        query = parts[1].strip() if len(parts) > 1 else ""
        return cmd, query

    if lowered in TEXT_ALIAS_TO_COMMAND:
        return TEXT_ALIAS_TO_COMMAND[lowered], ""

    if session_state == "awaiting_channel_connect":
        return "/connect_channel", cleaned

    if session_state == "awaiting_search":
        return "/search", cleaned

    if is_callback:
        logger.warning("Unrecognized Rubika callback payload=%r", cleaned)
        return "/invalid_callback", cleaned

    if lowered.startswith("جستجو "):
        return "/search", cleaned[len("جستجو ") :].strip()

    return "/search", cleaned


def handle_incoming_bot_event(*, platform: str, event: dict[str, Any]) -> dict[str, Any]:
    """
    Process a normalized incoming message/callback event and build a Persian response + menu buttons.
    """
    chat_id = str(event.get("chat_id") or "").strip()
    sender_id = str(event.get("sender_id") or chat_id).strip()
    raw_text = str(event.get("button_id") or event.get("text") or "").strip()
    is_callback = bool(event.get("is_callback") or event.get("kind") == "callback_query")
    malformed_callback = bool(event.get("malformed_callback"))

    current_state = "" if is_callback else get_bot_conversation_state(platform, chat_id, sender_id)
    if malformed_callback:
        cmd, query_text = "/invalid_callback", raw_text
    else:
        cmd, query_text = parse_incoming_text_to_command(
            raw_text,
            is_callback=is_callback,
            session_state=current_state,
        )

    result = execute_bot_menu_command(
        platform=platform,
        sender_id=sender_id,
        command=cmd,
        query_text=query_text,
    )
    if result.get("awaiting_channel_ref"):
        set_bot_conversation_state(platform, chat_id, sender_id, "awaiting_channel_connect")
    elif cmd == "/search" and not query_text.strip() and not result.get("disabled"):
        set_bot_conversation_state(platform, chat_id, sender_id, "awaiting_search")
    else:
        set_bot_conversation_state(platform, chat_id, sender_id, "")

    is_admin = bool(result.get("is_admin") or result.get("authorized"))
    add_channel_enabled = bool(result.get("add_to_channel_enabled", True))

    if cmd == "/invalid_callback":
        reply_text = str(
            result.get("message")
            or "دکمه انتخاب شده نامعتبر یا منقضی شده است. لطفا از منوی زیر گزینه دیگری را انتخاب کنید."
        )
        buttons = get_bot_menu_buttons(
            "main", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
        )
    elif cmd.startswith("/admin"):
        reply_text = str(result.get("message") or "درخواست مدیریتی پردازش شد.")
        buttons = (
            get_bot_menu_buttons(
                "main", is_admin=True, add_to_channel_enabled=add_channel_enabled
            )
            if result.get("authorized")
            else None
        )
    elif result.get("disabled"):
        reply_text = str(result.get("message") or "")
        buttons = get_bot_menu_buttons(
            "main", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
        )
    elif cmd in {"/add_channel", "/add_channel_manual", "/connect_channel"}:
        reply_text = str(result.get("message") or "")
        guide = result.get("channel_guide") or {}
        if result.get("awaiting_channel_ref"):
            buttons = [[{"id": "nav:main", "text": "بازگشت به منوی اصلی"}]]
        elif cmd == "/add_channel" and guide.get("supports_direct_deep_link") and guide.get("deep_link_url"):
            buttons = [
                [{"text": "افزودن ربات به کانال تلگرام", "url": str(guide["deep_link_url"])}],
                [{"id": "cmd:add_channel_manual", "text": "ثبت دستی شناسه کانال"}],
                [{"id": "nav:main", "text": "بازگشت به منوی اصلی"}],
            ]
        elif cmd == "/connect_channel" and not result.get("channel_verified"):
            buttons = [
                [{"id": "cmd:add_channel_manual", "text": "تلاش مجدد ثبت کانال"}],
                [{"id": "nav:main", "text": "بازگشت به منوی اصلی"}],
            ]
        else:
            buttons = get_bot_menu_buttons(
                "main", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
            )
    elif cmd in {"/sale_menu", "/rent_menu", "/categories"}:
        reply_text = str(result.get("message") or "")
        submenu_key = cmd.lstrip("/")
        buttons = get_bot_menu_buttons(
            submenu_key, is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
        )
    elif "items" in result:
        items = result.get("items") or []
        if result.get("needs_query"):
            reply_text = str(result.get("message") or "")
            buttons = get_bot_menu_buttons(
                "search_prompt", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
            )
        elif not items:
            if query_text:
                reply_text = (
                    f"مورد فعالی مطابق با عبارت «{query_text}» یافت نشد.\n"
                    "می توانید از دکمه های زیر یا عبارت دیگری استفاده کنید."
                )
            else:
                reply_text = "در حال حاضر ملک فعالی در این بخش ثبت نشده است."
            buttons = get_bot_menu_buttons(
                "results", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
            )
        else:
            if cmd == "/search" and query_text:
                header = f"نتایج جستجو برای «{query_text}» ({len(items)} مورد):"
            elif cmd == "/sale" and query_text:
                header = f"فایل های فروش با فیلتر «{query_text}» ({len(items)} مورد):"
            elif cmd == "/rent" and query_text:
                header = f"فایل های رهن و اجاره با فیلتر «{query_text}» ({len(items)} مورد):"
            else:
                header = f"فهرست فایل های فعال ({len(items)} مورد):"
            reply_text = f"{header}\n\n" + "\n\n━━━━━━━━━━\n\n".join(str(x) for x in items)
            buttons = get_bot_menu_buttons(
                "results", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
            )
    else:
        reply_text = str(result.get("message") or "")
        buttons = get_bot_menu_buttons(
            "main", is_admin=is_admin, add_to_channel_enabled=add_channel_enabled
        )

    return {
        "chat_id": chat_id,
        "sender_id": sender_id,
        "command": cmd,
        "query_text": query_text,
        "reply_text": reply_text,
        "buttons": buttons,
        "raw_result": result,
    }
