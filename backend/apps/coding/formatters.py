"""Zero-dependency pure formatters and default template definitions for property coding."""
from __future__ import annotations

import datetime
import re

DEFAULT_CODING_TEMPLATES = [
    {
        "key": "standard_dash",
        "name": "کدگذاری استاندارد خط تیره",
        "description": "الگوی کلاسیک کاشانه با پیشوند انگلیسی، خط تیره و شمارنده ۴ رقمی.",
        "prefix_suggestion": "OFC",
        "category_slug": "office",
        "title_suggestion": "دفتر اداری",
        "separator": "-",
        "pattern": "{PREFIX}{SEP}{SEQ}",
        "digits_count": 4,
        "start_sequence": 1001,
        "suffix": "",
        "include_year": False,
        "is_system_default": True,
    },
    {
        "key": "jalali_year_coded",
        "name": "کدگذاری سال محور شمسی",
        "description": "درج خودکار سال شمسی بین پیشوند و شماره پرونده برای تفکیک سالانه فایل ها.",
        "prefix_suggestion": "APT",
        "category_slug": "apartment_vip",
        "title_suggestion": "آپارتمان ویژه",
        "separator": "-",
        "pattern": "{PREFIX}{SEP}{YEAR}{SEP}{SEQ}",
        "digits_count": 4,
        "start_sequence": 1001,
        "suffix": "",
        "include_year": True,
        "is_system_default": True,
    },
    {
        "key": "compact_three_digit",
        "name": "کدگذاری کوتاه ۳ رقمی",
        "description": "مناسب برای دسته های اختصاصی با تعداد فایل متوسط و خوانایی سریع تلفنی.",
        "prefix_suggestion": "TRD",
        "category_slug": "commercial_unit",
        "title_suggestion": "واحد تجاری",
        "separator": "-",
        "pattern": "{PREFIX}{SEP}{SEQ}",
        "digits_count": 3,
        "start_sequence": 101,
        "suffix": "",
        "include_year": False,
        "is_system_default": True,
    },
    {
        "key": "compact_no_sep",
        "name": "کدگذاری فشرده بدون خط تیره",
        "description": "اتصال مستقیم پیشوند به شماره برای پیامک، ربات ها و کدهای کوتاه.",
        "prefix_suggestion": "VIP",
        "category_slug": "vip_estate",
        "title_suggestion": "ملک کلیدی و ویژه",
        "separator": "",
        "pattern": "{PREFIX}{SEQ}",
        "digits_count": 3,
        "start_sequence": 101,
        "suffix": "",
        "include_year": False,
        "is_system_default": True,
    },
    {
        "key": "project_presale_suffix",
        "name": "کدگذاری پروژه با سال و پسوند",
        "description": "مناسب پروژه های ساختمانی و پیش فروش با سال شمسی و برچسب فاز در انتهای کد.",
        "prefix_suggestion": "PRJ",
        "category_slug": "presale_project",
        "title_suggestion": "پروژه پیش فروش",
        "separator": "-",
        "pattern": "{PREFIX}{SEP}{YEAR}{SEP}{SEQ}{SEP}{SUFFIX}",
        "digits_count": 3,
        "start_sequence": 101,
        "suffix": "A",
        "include_year": True,
        "is_system_default": True,
    },
]


def current_jalali_year() -> int:
    """Compute current Persian (Jalali) year in ASCII digits without external packages."""
    today = datetime.date.today()
    gy, gm, gd = today.year, today.month, today.day
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = (
        355666
        + (365 * gy)
        + ((gy2 + 3) // 4)
        - ((gy2 + 99) // 100)
        + ((gy2 + 399) // 400)
        + gd
        + g_d_m[gm - 1]
    )
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
    return jy


def normalize_template_name(value: str) -> str:
    return re.sub(r"\s+", " ", (value or "").strip()).lower()


def _sanitize_separator(sep: str | None) -> str:
    raw = (sep or "").strip()
    if raw in {"", "-", "_", "/", "."}:
        return raw
    return raw[:1] if raw[0] in {"-", "_", "/", "."} else "-"


def _sanitize_pattern(pattern: str | None, *, include_year: bool = False, suffix: str = "") -> str:
    raw = (pattern or "").strip().upper()
    if not raw:
        raw = "{PREFIX}{SEP}{YEAR}{SEP}{SEQ}" if include_year else "{PREFIX}{SEP}{SEQ}"
        if suffix:
            raw += "{SEP}{SUFFIX}"
    if "{SEQ}" not in raw:
        raw = f"{raw}{{SEP}}{{SEQ}}"
    return raw[:80]


def format_property_code(
    prefix: str,
    sequence_number: int,
    digits_count: int,
    *,
    separator: str = "-",
    pattern: str = "{PREFIX}{SEP}{SEQ}",
    suffix: str = "",
    include_year: bool = False,
    category_slug: str = "",
) -> str:
    clean_prefix = (prefix or "PRO").strip().upper()[:12]
    clean_sep = _sanitize_separator(separator)
    clean_suffix = (suffix or "").strip().upper()[:12]
    clean_pattern = _sanitize_pattern(pattern, include_year=include_year, suffix=clean_suffix)
    seq_text = str(max(1, int(sequence_number))).zfill(max(3, min(8, int(digits_count))))
    year_text = str(current_jalali_year()) if (include_year or "{YEAR}" in clean_pattern) else ""
    cat_token = re.sub(r"[^A-Z0-9]", "", (category_slug or "").upper())[:6]

    rendered = (
        clean_pattern.replace("{PREFIX}", clean_prefix)
        .replace("{SEQ}", seq_text)
        .replace("{YEAR}", year_text)
        .replace("{SUFFIX}", clean_suffix)
        .replace("{CAT}", cat_token)
        .replace("{SEP}", clean_sep)
    )
    if clean_sep:
        escaped = re.escape(clean_sep)
        rendered = re.sub(f"{escaped}{{2,}}", clean_sep, rendered)
        rendered = rendered.strip(clean_sep)
    else:
        rendered = re.sub(r"[-_/.]{2,}", "", rendered)
    return rendered[:32] or f"{clean_prefix}-{seq_text}"
