"""Server-side Neshan Search & Reverse Geocoding proxy service (never exposes API keys to clients)."""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from config.central_config import load_central_config
from config.env import is_placeholder_value

from .geo import validate_coordinates

NESHAN_SEARCH_ENDPOINT = "https://api.neshan.org/v1/search"
NESHAN_REVERSE_ENDPOINT = "https://api.neshan.org/v5/reverse"


class NeshanConfigError(RuntimeError):
    """Raised when server-side Neshan search API key is missing or placeholder."""


class NeshanUpstreamError(RuntimeError):
    """Raised when Neshan upstream API fails or returns unexpected data."""


def _resolve_server_neshan_key() -> str:
    cfg = load_central_config()
    candidate = (cfg.neshan_search_api_key or cfg.map_api_key or "").strip()
    if not candidate or is_placeholder_value(candidate):
        raise NeshanConfigError(
            "کلید وب سرویس جستجوی نشان (NESHAN_SEARCH_API_KEY) در تنظیمات سرور ثبت نشده است."
        )
    return candidate


def _call_neshan_get(url: str, api_key: str, timeout: int = 8) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={
            "Api-Key": api_key,
            "Accept": "application/json",
            "User-Agent": "KashanehRealEstateServer/1.0",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            data = json.loads(raw) if raw else {}
            if not isinstance(data, dict):
                raise NeshanUpstreamError("ساختار پاسخ سرویس نشان معتبر نیست.")
            return data
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            raise NeshanUpstreamError(
                "کلید وب سرویس جستجوی نشان در سرور نامعتبر است یا مجوز این سرویس را ندارد."
            ) from exc
        if exc.code == 429:
            raise NeshanUpstreamError(
                "سقف موقت درخواست به سرویس جستجوی نشان پر شده است. کمی بعد تلاش کنید."
            ) from exc
        raise NeshanUpstreamError(
            f"سرویس جستجوی نشان پاسخ خطا ({exc.code}) بازگرداند."
        ) from exc
    except urllib.error.URLError as exc:
        raise NeshanUpstreamError(
            "امکان ارتباط با سرورهای سرویس نشان وجود ندارد. لطفا اتصال سرور را بررسی کنید."
        ) from exc
    except json.JSONDecodeError as exc:
        raise NeshanUpstreamError("پاسخ دریافتی از سرویس نشان قابل خواندن نیست.") from exc


def search_neshan_places(
    *,
    term: str,
    lat: float | str | None = None,
    lng: float | str | None = None,
) -> list[dict[str, Any]]:
    clean_term = (term or "").strip()
    if len(clean_term) < 2:
        raise ValueError("برای جستجوی مکان حداقل ۲ کاراکتر وارد کنید.")
    if len(clean_term) > 120:
        raise ValueError("عبارت جستجو نباید بیش از ۱۲۰ کاراکتر باشد.")

    cfg = load_central_config()
    if lat is not None and lng is not None and str(lat).strip() and str(lng).strip():
        lat_dec, lng_dec = validate_coordinates(lat, lng)
        bias_lat = float(lat_dec)
        bias_lng = float(lng_dec)
    else:
        bias_lat = cfg.default_map_center_lat
        bias_lng = cfg.default_map_center_lng

    api_key = _resolve_server_neshan_key()
    query = urllib.parse.urlencode(
        {
            "term": clean_term,
            "lat": f"{bias_lat:.6f}",
            "lng": f"{bias_lng:.6f}",
        }
    )
    payload = _call_neshan_get(f"{NESHAN_SEARCH_ENDPOINT}?{query}", api_key=api_key)
    raw_items = payload.get("items") or []
    results: list[dict[str, Any]] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        loc = item.get("location") or {}
        if not isinstance(loc, dict):
            continue
        try:
            item_lat_dec, item_lng_dec = validate_coordinates(loc.get("y"), loc.get("x"))
        except ValueError:
            continue
        results.append(
            {
                "title": str(item.get("title") or "").strip() or "مکان بدون عنوان",
                "address": str(item.get("address") or "").strip(),
                "neighbourhood": str(item.get("neighbourhood") or "").strip(),
                "region": str(item.get("region") or "").strip(),
                "type": str(item.get("type") or "").strip(),
                "category": str(item.get("category") or "").strip(),
                "lat": float(item_lat_dec),
                "lng": float(item_lng_dec),
            }
        )
    return results


def reverse_geocode_neshan(*, lat: float | str, lng: float | str) -> dict[str, Any]:
    lat_dec, lng_dec = validate_coordinates(lat, lng)
    api_key = _resolve_server_neshan_key()
    query = urllib.parse.urlencode(
        {
            "lat": f"{float(lat_dec):.6f}",
            "lng": f"{float(lng_dec):.6f}",
        }
    )
    payload = _call_neshan_get(f"{NESHAN_REVERSE_ENDPOINT}?{query}", api_key=api_key)
    return {
        "formattedAddress": str(payload.get("formatted_address") or "").strip(),
        "neighbourhood": str(payload.get("neighbourhood") or "").strip(),
        "routeName": str(payload.get("route_name") or "").strip(),
        "city": str(payload.get("city") or "").strip(),
        "state": str(payload.get("state") or "").strip(),
        "lat": float(lat_dec),
        "lng": float(lng_dec),
    }
