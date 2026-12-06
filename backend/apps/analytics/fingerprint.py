"""Pure-Python view fingerprinting, date range validation, and CSV sanitization helpers."""
from __future__ import annotations

import hashlib
import hmac
from datetime import date, timedelta
from typing import Any

from apps.core.jalali import parse_date_flexible


def compute_viewer_fingerprint_hash(
    *, ip_address: str, user_agent: str, pepper: str = ""
) -> str:
    """Compute irreversible daily-dedup HMAC digest (never stores raw visitor IP)."""
    normalized = f"{(ip_address or 'unknown').strip()}|{(user_agent or '').strip()[:256]}"
    key = (pepper or "kashaneh-view-fingerprint").encode("utf-8")
    return hmac.new(key, normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def parse_analytics_date_range(
    *,
    days_raw: Any = None,
    start_date_raw: Any = None,
    end_date_raw: Any = None,
    today: date | None = None,
) -> tuple[date, date]:
    """Validate and resolve inclusive (start_date, end_date) analytics window (ISO or Jalali)."""
    ref_today = today or date.today()
    s_raw = str(start_date_raw or "").strip()
    e_raw = str(end_date_raw or "").strip()

    if s_raw or e_raw:
        try:
            end_d = parse_date_flexible(e_raw) if e_raw else ref_today
            start_d = parse_date_flexible(s_raw) if s_raw else (end_d - timedelta(days=29))
        except ValueError as exc:
            raise ValueError("فرمت تاریخ باید شمسی یا YYYY-MM-DD معتبر باشد.") from exc
        if start_d > end_d:
            raise ValueError("تاریخ شروع نمی تواند بعد از تاریخ پایان باشد.")
        if (end_d - start_d).days > 3650:
            raise ValueError("بازه گزارش نمی تواند بیش از ۱۰ سال باشد.")
        return start_d, end_d

    if days_raw is not None and str(days_raw).strip() != "":
        try:
            days = int(str(days_raw).strip())
        except ValueError as exc:
            raise ValueError("تعداد روز گزارش باید عدد صحیح باشد.") from exc
        if days < 1 or days > 3650:
            raise ValueError("تعداد روز گزارش باید بین ۱ تا ۳۶۵۰ باشد.")
        return ref_today - timedelta(days=days - 1), ref_today

    return ref_today - timedelta(days=29), ref_today


def sanitize_csv_cell(value: Any) -> str:
    """Neutralize spreadsheet formula injection while keeping UTF-8 Persian text clean."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text
