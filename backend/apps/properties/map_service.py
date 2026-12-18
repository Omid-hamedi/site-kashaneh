"""OpenFreeMap + MapLibre GL JS backend service, Nominatim/Photon geocoding, OSRM routing, and geodesic math."""
from __future__ import annotations

import ipaddress
import math
import re
import socket
from typing import Any
from urllib.parse import urlparse

import requests

try:
    from django.core.cache import cache  # type: ignore
except Exception:
    cache = None  # type: ignore

OPENFREEMAP_DEFAULT_STYLES: tuple[dict[str, Any], ...] = (
    {
        "id": "liberty",
        "name": "OpenFreeMap Liberty (پیش فرض)",
        "description": "سبک استاندارد برداری با نام معابر، محله ها، پلاک ها و پشتیبانی از لایه سه بعدی ساختمان ها",
        "styleUrl": "https://tiles.openfreemap.org/styles/liberty",
        "supports3dBuildings": True,
    },
    {
        "id": "bright",
        "name": "OpenFreeMap Bright",
        "description": "سبک روشن و پرکنتراست مناسب نمایش دقیق مرزها و آدرس های شهری",
        "styleUrl": "https://tiles.openfreemap.org/styles/bright",
        "supports3dBuildings": False,
    },
    {
        "id": "positron",
        "name": "OpenFreeMap Positron",
        "description": "سبک مینیمال روشن برای تمرکز بر نشانگرهای املاک و محدوده های جستجو",
        "styleUrl": "https://tiles.openfreemap.org/styles/positron",
        "supports3dBuildings": False,
    },
    {
        "id": "dark",
        "name": "OpenFreeMap Dark",
        "description": "سبک تیره با کنتراست بالا برای پایش نقشه و تحلیل املاک",
        "styleUrl": "https://tiles.openfreemap.org/styles/dark",
        "supports3dBuildings": False,
    },
    {
        "id": "fiord",
        "name": "OpenFreeMap Fiord",
        "description": "سبک آبی تیره مدرن مناسب داشبوردهای مدیریتی و نمایش شبانه",
        "styleUrl": "https://tiles.openfreemap.org/styles/fiord",
        "supports3dBuildings": False,
    },
)

IRAN_PROVINCES_AND_CITIES: tuple[dict[str, Any], ...] = (
    {
        "id": "3",
        "name": "آذربایجان شرقی",
        "lat": 38.0792,
        "lng": 46.2887,
        "cities": [
            {"id": "301", "name": "تبریز", "lat": 38.0792, "lng": 46.2887},
            {"id": "302", "name": "مراغه", "lat": 37.3921, "lng": 46.2391},
            {"id": "303", "name": "مرند", "lat": 38.4329, "lng": 45.7749},
            {"id": "304", "name": "میانه", "lat": 37.421, "lng": 47.715},
            {"id": "305", "name": "اهر", "lat": 38.4774, "lng": 47.0699},
            {"id": "306", "name": "بناب", "lat": 37.3404, "lng": 46.0561},
            {"id": "307", "name": "سراب", "lat": 37.9408, "lng": 47.5367},
            {"id": "308", "name": "آذرشهر", "lat": 37.759, "lng": 45.9783},
            {"id": "309", "name": "اسکو", "lat": 37.9158, "lng": 46.1235},
            {"id": "310", "name": "سهند", "lat": 37.9416, "lng": 46.1157},
            {"id": "311", "name": "شبستر", "lat": 38.1803, "lng": 45.7028},
            {"id": "312", "name": "جلفا", "lat": 38.934, "lng": 45.6308},
            {"id": "313", "name": "ملکان", "lat": 37.1458, "lng": 46.1028},
            {"id": "314", "name": "بستان آباد", "lat": 37.8463, "lng": 46.8354},
            {"id": "315", "name": "عجب شیر", "lat": 37.4775, "lng": 45.8942},
            {"id": "316", "name": "هریس", "lat": 38.2481, "lng": 47.1167},
            {"id": "317", "name": "کلیبر", "lat": 38.8669, "lng": 47.0372},
            {"id": "318", "name": "سردرود", "lat": 38.0278, "lng": 46.1436},
            {"id": "319", "name": "باسمنج", "lat": 37.9978, "lng": 46.4694},
        ],
    },
    {
        "id": "4",
        "name": "آذربایجان غربی",
        "lat": 37.5527,
        "lng": 45.0761,
        "cities": [
            {"id": "401", "name": "ارومیه", "lat": 37.5527, "lng": 45.0761},
            {"id": "402", "name": "خوی", "lat": 38.5503, "lng": 44.9521},
            {"id": "403", "name": "بوکان", "lat": 36.521, "lng": 46.2089},
            {"id": "404", "name": "مهاباد", "lat": 36.7631, "lng": 45.7222},
            {"id": "405", "name": "میاندوآب", "lat": 36.9694, "lng": 46.1027},
            {"id": "406", "name": "سلماس", "lat": 38.1973, "lng": 44.7653},
        ],
    },
    {
        "id": "24",
        "name": "اردبیل",
        "lat": 38.2498,
        "lng": 48.2933,
        "cities": [
            {"id": "2401", "name": "اردبیل", "lat": 38.2498, "lng": 48.2933},
            {"id": "2402", "name": "پارس آباد", "lat": 39.6482, "lng": 47.9174},
            {"id": "2403", "name": "مشگین شهر", "lat": 38.3989, "lng": 47.6819},
            {"id": "2404", "name": "خلخال", "lat": 37.6189, "lng": 48.5258},
        ],
    },
    {
        "id": "19",
        "name": "زنجان",
        "lat": 36.6736,
        "lng": 48.4787,
        "cities": [
            {"id": "1901", "name": "زنجان", "lat": 36.6736, "lng": 48.4787},
            {"id": "1902", "name": "ابهر", "lat": 36.1468, "lng": 49.218},
            {"id": "1903", "name": "خرمدره", "lat": 36.2031, "lng": 49.1869},
        ],
    },
    {
        "id": "23",
        "name": "تهران",
        "lat": 35.6892,
        "lng": 51.389,
        "cities": [
            {"id": "2301", "name": "تهران", "lat": 35.6892, "lng": 51.389},
            {"id": "2302", "name": "شهریار", "lat": 35.6596, "lng": 51.059},
            {"id": "2303", "name": "اسلامشهر", "lat": 35.5522, "lng": 51.235},
            {"id": "2304", "name": "پردیس", "lat": 35.747, "lng": 51.8053},
            {"id": "2305", "name": "ورامین", "lat": 35.3252, "lng": 51.6472},
        ],
    },
    {
        "id": "10",
        "name": "اصفهان",
        "lat": 32.6546,
        "lng": 51.668,
        "cities": [
            {"id": "1001", "name": "اصفهان", "lat": 32.6546, "lng": 51.668},
            {"id": "1002", "name": "کاشان", "lat": 33.985, "lng": 51.41},
            {"id": "1003", "name": "نجف آباد", "lat": 32.6344, "lng": 51.3668},
        ],
    },
    {
        "id": "7",
        "name": "فارس",
        "lat": 29.5918,
        "lng": 52.5837,
        "cities": [
            {"id": "701", "name": "شیراز", "lat": 29.5918, "lng": 52.5837},
            {"id": "702", "name": "مرودشت", "lat": 29.8742, "lng": 52.8025},
        ],
    },
    {
        "id": "9",
        "name": "خراسان رضوی",
        "lat": 36.2605,
        "lng": 59.6168,
        "cities": [
            {"id": "901", "name": "مشهد", "lat": 36.2605, "lng": 59.6168},
            {"id": "902", "name": "نیشابور", "lat": 36.2133, "lng": 58.7958},
        ],
    },
    {
        "id": "1",
        "name": "گیلان",
        "lat": 37.2808,
        "lng": 49.5832,
        "cities": [
            {"id": "101", "name": "رشت", "lat": 37.2808, "lng": 49.5832},
            {"id": "102", "name": "انزلی", "lat": 37.4716, "lng": 49.4622},
            {"id": "103", "name": "لاهیجان", "lat": 37.2071, "lng": 50.0034},
        ],
    },
    {
        "id": "2",
        "name": "مازندران",
        "lat": 36.5659,
        "lng": 53.0586,
        "cities": [
            {"id": "201", "name": "ساری", "lat": 36.5659, "lng": 53.0586},
            {"id": "202", "name": "بابل", "lat": 36.5513, "lng": 52.6789},
            {"id": "203", "name": "آمل", "lat": 36.4696, "lng": 52.3507},
            {"id": "204", "name": "رامسر", "lat": 36.9025, "lng": 50.6581},
        ],
    },
    {
        "id": "30",
        "name": "البرز",
        "lat": 35.84,
        "lng": 50.9391,
        "cities": [
            {"id": "3001", "name": "کرج", "lat": 35.84, "lng": 50.9391},
            {"id": "3002", "name": "فردیس", "lat": 35.724, "lng": 50.9885},
        ],
    },
)


class MapConfigError(ValueError):
    """Raised when map configuration or URL validation fails."""


class MapServiceUnavailableError(RuntimeError):
    """Raised honestly when external geocoding or routing services are disabled or unreachable."""


class MapUpstreamError(RuntimeError):
    """Raised when an upstream map/geocoding/routing endpoint returns an HTTP error."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def clean_text(val: Any) -> str:
    if not isinstance(val, str):
        return ""
    cleaned = val.replace("\u200c", " ")
    return re.sub(r"\s+", " ", cleaned).strip()


def is_valid_lat_lng(lat: Any, lng: Any) -> bool:
    try:
        la = float(lat)
        ln = float(lng)
    except (TypeError, ValueError):
        return False
    return math.isfinite(la) and math.isfinite(ln) and -90.0 <= la <= 90.0 and -180.0 <= ln <= 180.0


def normalize_lat_lng(lat: float, lng: float, decimals: int = 6) -> tuple[float, float]:
    return round(float(lat), decimals), round(float(lng), decimals)


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth_r = 6371008.8
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    return 2.0 * earth_r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def polyline_length_meters(points: list[dict[str, float]]) -> float:
    if len(points) < 2:
        return 0.0
    total = 0.0
    for idx in range(1, len(points)):
        total += haversine_meters(
            points[idx - 1]["lat"],
            points[idx - 1]["lng"],
            points[idx]["lat"],
            points[idx]["lng"],
        )
    return total


def polygon_area_sq_meters(points: list[dict[str, float]]) -> float:
    """Spherical excess polygon area in square meters."""
    if len(points) < 3:
        return 0.0
    earth_r = 6371008.8
    n = len(points)
    total = 0.0
    for i in range(n):
        p1 = points[i]
        p2 = points[(i + 1) % n]
        lat1 = math.radians(p1["lat"])
        lng1 = math.radians(p1["lng"])
        lat2 = math.radians(p2["lat"])
        lng2 = math.radians(p2["lng"])
        total += (lng2 - lng1) * (2.0 + math.sin(lat1) + math.sin(lat2))
    return abs(total * earth_r * earth_r / 2.0)


def sanitize_polygon_points(raw_points: Any, *, max_points: int = 200) -> list[dict[str, float]]:
    if not isinstance(raw_points, list):
        return []
    out: list[dict[str, float]] = []
    for item in raw_points[:max_points]:
        if isinstance(item, dict):
            lat = item.get("lat", item.get("latitude"))
            lng = item.get("lng", item.get("longitude"))
        elif isinstance(item, (list, tuple)) and len(item) >= 2:
            # Accept [lat, lng] objects safely when unambiguous or dict inputs
            lat, lng = item[0], item[1]
        else:
            continue
        if is_valid_lat_lng(lat, lng):
            n_lat, n_lng = normalize_lat_lng(float(lat), float(lng), 6)
            out.append({"lat": n_lat, "lng": n_lng})
    return out


def is_point_in_polygon(lat: float, lng: float, polygon: list[dict[str, float]]) -> bool:
    if len(polygon) < 3:
        return False
    inside = False
    j = len(polygon) - 1
    for i in range(len(polygon)):
        xi, yi = polygon[i]["lat"], polygon[i]["lng"]
        xj, yj = polygon[j]["lat"], polygon[j]["lng"]
        intersect = ((yi > lng) != (yj > lng)) and (
            lat < (xj - xi) * (lng - yi) / ((yj - yi) if (yj - yi) != 0 else 1e-12) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside


def is_point_in_bbox(
    lat: float, lng: float, min_lng: float, min_lat: float, max_lng: float, max_lat: float
) -> bool:
    return min_lat <= lat <= max_lat and min_lng <= lng <= max_lng


def format_distance_fa(meters: float) -> str:
    if meters < 1000:
        return f"{round(meters)} متر"
    return f"{meters / 1000.0:.2f} کیلومتر"


def format_area_fa(sq_meters: float) -> str:
    if sq_meters < 10000:
        return f"{round(sq_meters)} متر مربع"
    return f"{sq_meters / 10000.0:.2f} هکتار ({round(sq_meters)} متر مربع)"


def _is_private_or_reserved_ip(ip_str: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return bool(
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_safe_external_https_url(raw_url: str) -> str:
    trimmed = str(raw_url or "").strip()
    if not trimmed:
        raise MapConfigError("آدرس URL نمی تواند خالی باشد.")
    parsed = urlparse(trimmed)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise MapConfigError(
            "برای امنیت و سازگاری با نقشه، آدرس استایل یا سرویس باید با https:// باشد."
        )
    host = (parsed.hostname or "").lower()
    if not host or host == "localhost" or host.endswith(".local") or host.endswith(".internal"):
        raise MapConfigError("استفاده از دامنه های محلی یا داخلی مجاز نیست.")
    try:
        ipaddress.ip_address(host)
        if _is_private_or_reserved_ip(host):
            raise MapConfigError("استفاده از IP داخلی در این بخش مجاز نیست.")
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
            for info in infos:
                resolved_ip = info[4][0]
                if _is_private_or_reserved_ip(resolved_ip):
                    raise MapConfigError("دامنه به آدرس شبکه داخلی اشاره می کند و مجاز نیست.")
        except socket.gaierror:
            pass
    return parsed.geturl()


def inspect_maplibre_style_url(style_url: str) -> dict[str, Any]:
    empty_caps = {
        "supports3dBuildings": False,
        "supportsStreetLabels": False,
        "supportsPlaceLabels": False,
        "layerCount": 0,
        "sourceCount": 0,
    }
    try:
        safe_url = validate_safe_external_https_url(style_url)
    except MapConfigError as exc:
        return {"ok": False, "statusCode": None, "error": str(exc), "capabilities": empty_caps}

    try:
        resp = requests.get(
            safe_url,
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-MapEngine/1.0"},
            timeout=8,
            allow_redirects=False,
        )
        if not resp.ok:
            return {
                "ok": False,
                "statusCode": resp.status_code,
                "error": f"پاسخ HTTP {resp.status_code} از سرور استایل دریافت شد.",
                "capabilities": empty_caps,
            }
        data = resp.json()
        if not isinstance(data, dict) or data.get("version") != 8 or not isinstance(data.get("layers"), list):
            return {
                "ok": False,
                "statusCode": resp.status_code,
                "error": "فایل دریافتی ساختار استاندارد MapLibre GL Style نسخه ۸ ندارد.",
                "capabilities": empty_caps,
            }
        layers = data["layers"]
        sources = data.get("sources") if isinstance(data.get("sources"), dict) else {}
        supports_3d = False
        supports_streets = False
        supports_places = False
        for layer in layers:
            if not isinstance(layer, dict):
                continue
            lid = str(layer.get("id") or "").lower()
            ltype = str(layer.get("type") or "").lower()
            src_layer = str(layer.get("source-layer") or "").lower()
            if ltype == "fill-extrusion" or "3d" in lid:
                supports_3d = True
            if ltype == "symbol" and (
                "transportation" in src_layer or "road" in lid or "street" in lid or "highway" in lid
            ):
                supports_streets = True
            if ltype == "symbol" and (
                "place" in src_layer or "place" in lid or "city" in lid or "town" in lid or "neighbourhood" in lid
            ):
                supports_places = True

        return {
            "ok": True,
            "statusCode": resp.status_code,
            "error": "",
            "capabilities": {
                "supports3dBuildings": supports_3d,
                "supportsStreetLabels": supports_streets,
                "supportsPlaceLabels": supports_places,
                "layerCount": len(layers),
                "sourceCount": len(sources),
            },
        }
    except Exception as exc:
        return {
            "ok": False,
            "statusCode": None,
            "error": str(exc) or "خطا در اتصال به سرور استایل نقشه.",
            "capabilities": empty_caps,
        }


def _cache_get(key: str) -> Any:
    if cache is None:
        return None
    try:
        return cache.get(key)
    except Exception:
        return None


def _cache_set(key: str, value: Any, timeout: int) -> None:
    if cache is None:
        return
    try:
        cache.set(key, value, timeout=timeout)
    except Exception:
        pass


def _normalize_nominatim_reverse(data: dict[str, Any], lat: float, lng: float) -> dict[str, Any]:
    addr = data.get("address") if isinstance(data.get("address"), dict) else {}
    n_lat, n_lng = normalize_lat_lng(lat, lng, 6)
    main_street = clean_text(addr.get("road") or addr.get("street") or addr.get("pedestrian") or addr.get("highway"))
    return {
        "formattedAddress": clean_text(data.get("display_name")),
        "country": clean_text(addr.get("country")),
        "state": clean_text(addr.get("state") or addr.get("province")),
        "county": clean_text(addr.get("county")),
        "city": clean_text(addr.get("city") or addr.get("town") or addr.get("village") or addr.get("municipality")),
        "municipalityZone": clean_text(addr.get("city_district") or addr.get("district") or addr.get("borough")),
        "neighbourhood": clean_text(addr.get("neighbourhood") or addr.get("suburb") or addr.get("quarter") or addr.get("residential")),
        "mainStreet": main_street,
        "secondaryStreet": clean_text(addr.get("footway") or addr.get("path")),
        "alley": clean_text(addr.get("alley")),
        "houseNumber": clean_text(addr.get("house_number")),
        "postalCode": clean_text(addr.get("postcode")),
        "placeName": clean_text(data.get("name") or addr.get("amenity") or addr.get("building") or addr.get("shop")),
        "routeName": main_street,
        "provider": "nominatim",
        "lat": n_lat,
        "lng": n_lng,
    }


def _normalize_photon_reverse(data: dict[str, Any], lat: float, lng: float) -> dict[str, Any]:
    features = data.get("features") if isinstance(data.get("features"), list) else []
    first = features[0] if features and isinstance(features[0], dict) else {}
    props = first.get("properties") if isinstance(first.get("properties"), dict) else {}
    n_lat, n_lng = normalize_lat_lng(lat, lng, 6)
    state = clean_text(props.get("state"))
    city = clean_text(props.get("city") or props.get("locality"))
    neighbourhood = clean_text(props.get("suburb") or props.get("district"))
    main_street = clean_text(props.get("street"))
    place_name = clean_text(props.get("name"))
    parts = [p for p in (state, city, neighbourhood, main_street, place_name) if p]
    return {
        "formattedAddress": "، ".join(parts),
        "country": clean_text(props.get("country")),
        "state": state,
        "county": clean_text(props.get("county")),
        "city": city,
        "municipalityZone": clean_text(props.get("district")),
        "neighbourhood": neighbourhood,
        "mainStreet": main_street,
        "secondaryStreet": "",
        "alley": "",
        "houseNumber": clean_text(props.get("housenumber")),
        "postalCode": clean_text(props.get("postcode")),
        "placeName": place_name,
        "routeName": main_street,
        "provider": "photon",
        "lat": n_lat,
        "lng": n_lng,
    }


def search_map_places(
    *,
    term: str,
    lat: Any = None,
    lng: Any = None,
    provider: str = "nominatim",
    custom_geocoding_url: str = "",
) -> dict[str, Any]:
    clean_q = clean_text(term)
    if len(clean_q) < 2:
        raise ValueError("حداقل ۲ کاراکتر برای جستجوی موقعیت وارد کنید.")

    bias_lat: float | None = None
    bias_lng: float | None = None
    if lat is not None and lng is not None and is_valid_lat_lng(lat, lng):
        bias_lat, bias_lng = normalize_lat_lng(float(lat), float(lng), 4)

    cache_key = f"map:search:{provider}:{clean_q}:{bias_lat}:{bias_lng}"
    cached = _cache_get(cache_key)
    if isinstance(cached, dict):
        return cached

    def _try_nominatim(base_url: str = "https://nominatim.openstreetmap.org/search") -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "q": clean_q,
            "format": "jsonv2",
            "addressdetails": "1",
            "limit": "10",
            "accept-language": "fa,en",
            "countrycodes": "ir",
        }
        if bias_lat is not None and bias_lng is not None:
            params["viewbox"] = f"{bias_lng - 0.6},{bias_lat + 0.6},{bias_lng + 0.6},{bias_lat - 0.6}"
        resp = requests.get(
            base_url,
            params=params,
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-RealEstate/1.0 (contact@kashaneh.ir)"},
            timeout=7,
            allow_redirects=False,
        )
        if not resp.ok:
            raise MapUpstreamError(f"خطا در سرویس جستجوی Nominatim (HTTP {resp.status_code})", resp.status_code)
        rows = resp.json()
        if not isinstance(rows, list):
            return []
        items: list[dict[str, Any]] = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            r_lat, r_lng = row.get("lat"), row.get("lon")
            if not is_valid_lat_lng(r_lat, r_lng):
                continue
            addr = row.get("address") if isinstance(row.get("address"), dict) else {}
            city = clean_text(addr.get("city") or addr.get("town") or addr.get("village"))
            state = clean_text(addr.get("state"))
            neighbourhood = clean_text(addr.get("neighbourhood") or addr.get("suburb") or addr.get("quarter"))
            display_name = clean_text(row.get("display_name"))
            title = clean_text(row.get("name")) or clean_text(addr.get("road")) or neighbourhood or city or display_name
            n_lat, n_lng = normalize_lat_lng(float(r_lat), float(r_lng), 6)
            items.append(
                {
                    "title": title,
                    "address": display_name,
                    "neighbourhood": neighbourhood,
                    "city": city,
                    "state": state,
                    "country": clean_text(addr.get("country")),
                    "category": clean_text(row.get("category")),
                    "type": clean_text(row.get("type")),
                    "provider": "nominatim",
                    "lat": n_lat,
                    "lng": n_lng,
                }
            )
        return items

    def _try_photon() -> list[dict[str, Any]]:
        params: dict[str, str] = {"q": clean_q, "limit": "10"}
        if bias_lat is not None and bias_lng is not None:
            params["lat"] = str(bias_lat)
            params["lon"] = str(bias_lng)
        resp = requests.get(
            "https://photon.komoot.io/api/",
            params=params,
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-RealEstate/1.0"},
            timeout=7,
            allow_redirects=False,
        )
        if not resp.ok:
            raise MapUpstreamError(f"خطا در سرویس جستجوی Photon (HTTP {resp.status_code})", resp.status_code)
        payload = resp.json()
        features = payload.get("features") if isinstance(payload, dict) and isinstance(payload.get("features"), list) else []
        items: list[dict[str, Any]] = []
        for feat in features:
            if not isinstance(feat, dict):
                continue
            geom = feat.get("geometry") if isinstance(feat.get("geometry"), dict) else {}
            coords = geom.get("coordinates") if isinstance(geom.get("coordinates"), list) else []
            if len(coords) < 2 or not is_valid_lat_lng(coords[1], coords[0]):
                continue
            props = feat.get("properties") if isinstance(feat.get("properties"), dict) else {}
            city = clean_text(props.get("city") or props.get("locality"))
            state = clean_text(props.get("state"))
            neighbourhood = clean_text(props.get("district") or props.get("suburb"))
            street = clean_text(props.get("street"))
            name = clean_text(props.get("name")) or street or neighbourhood or city
            n_lat, n_lng = normalize_lat_lng(float(coords[1]), float(coords[0]), 6)
            items.append(
                {
                    "title": name,
                    "address": "، ".join([p for p in (state, city, neighbourhood, street) if p]),
                    "neighbourhood": neighbourhood,
                    "city": city,
                    "state": state,
                    "country": clean_text(props.get("country")),
                    "category": clean_text(props.get("osm_key")),
                    "type": clean_text(props.get("osm_value")),
                    "provider": "photon",
                    "lat": n_lat,
                    "lng": n_lng,
                }
            )
        return items

    try:
        used_provider = provider
        if provider == "photon":
            items = _try_photon()
            if not items:
                items = _try_nominatim()
                used_provider = "nominatim"
        elif provider == "custom" and custom_geocoding_url:
            safe_url = validate_safe_external_https_url(custom_geocoding_url)
            items = _try_nominatim(safe_url)
            used_provider = "custom"
        else:
            try:
                items = _try_nominatim()
                used_provider = "nominatim"
            except Exception:
                items = _try_photon()
                used_provider = "photon"

        out = {"count": len(items), "provider": used_provider, "items": items}
        _cache_set(cache_key, out, timeout=300)
        return out
    except MapConfigError:
        raise
    except Exception as exc:
        raise MapServiceUnavailableError(
            "سرویس جستجوی مکانی در دسترس نیست. می توانید موقعیت را به صورت دستی روی نقشه انتخاب کنید."
        ) from exc


def reverse_geocode_map(
    *,
    lat: Any,
    lng: Any,
    provider: str = "nominatim",
) -> dict[str, Any]:
    if not is_valid_lat_lng(lat, lng):
        raise ValueError("مختصات جغرافیایی (lat/lng) نامعتبر است.")
    n_lat, n_lng = normalize_lat_lng(float(lat), float(lng), 5)
    cache_key = f"map:reverse:{provider}:{n_lat}:{n_lng}"
    cached = _cache_get(cache_key)
    if isinstance(cached, dict):
        return cached

    def _rev_nominatim() -> dict[str, Any]:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={
                "lat": str(n_lat),
                "lon": str(n_lng),
                "format": "jsonv2",
                "addressdetails": "1",
                "zoom": "18",
                "accept-language": "fa,en",
            },
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-RealEstate/1.0 (contact@kashaneh.ir)"},
            timeout=7,
            allow_redirects=False,
        )
        if not resp.ok:
            raise MapUpstreamError(f"خطای سرویس Nominatim (HTTP {resp.status_code})", resp.status_code)
        data = resp.json()
        return _normalize_nominatim_reverse(data if isinstance(data, dict) else {}, n_lat, n_lng)

    def _rev_photon() -> dict[str, Any]:
        resp = requests.get(
            "https://photon.komoot.io/reverse",
            params={"lat": str(n_lat), "lon": str(n_lng)},
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-RealEstate/1.0"},
            timeout=7,
            allow_redirects=False,
        )
        if not resp.ok:
            raise MapUpstreamError(f"خطای سرویس Photon (HTTP {resp.status_code})", resp.status_code)
        data = resp.json()
        return _normalize_photon_reverse(data if isinstance(data, dict) else {}, n_lat, n_lng)

    try:
        if provider == "photon":
            try:
                res = _rev_photon()
            except Exception:
                res = _rev_nominatim()
        else:
            try:
                res = _rev_nominatim()
            except Exception:
                res = _rev_photon()
        _cache_set(cache_key, res, timeout=900)
        return res
    except Exception as exc:
        raise MapServiceUnavailableError(
            "سرویس تبدیل مختصات به آدرس در حال حاضر پاسخگو نیست. آدرس را می توانید به صورت دستی وارد کنید."
        ) from exc


def geocode_map_address(
    *,
    address: str,
    province: str = "",
    city: str = "",
    provider: str = "nominatim",
    custom_geocoding_url: str = "",
) -> dict[str, Any]:
    parts = [p for p in (clean_text(address), clean_text(city), clean_text(province)) if p]
    query = "، ".join(parts)
    if len(query) < 3:
        raise ValueError("نشانی یا شهر معتبر برای تبدیل به مختصات وارد کنید.")
    res = search_map_places(
        term=query,
        provider=provider,
        custom_geocoding_url=custom_geocoding_url,
    )
    return {
        "count": res["count"],
        "provider": res["provider"],
        "items": [
            {
                "province": item["state"],
                "city": item["city"],
                "neighbourhood": item["neighbourhood"],
                "address": item["address"],
                "lat": item["lat"],
                "lng": item["lng"],
                "coordinates": {"lat": item["lat"], "lng": item["lng"]},
            }
            for item in res["items"]
        ],
    }


def compute_map_route(
    *,
    from_lat: Any,
    from_lng: Any,
    to_lat: Any,
    to_lng: Any,
    enable_routing: bool = True,
    routing_provider: str = "osrm",
    custom_routing_url: str = "",
) -> dict[str, Any]:
    if not enable_routing or routing_provider == "none":
        raise MapConfigError("ابزار مسیریابی در تنظیمات نقشه غیرفعال شده است.")
    if not is_valid_lat_lng(from_lat, from_lng) or not is_valid_lat_lng(to_lat, to_lng):
        raise ValueError("مختصات مبدا و مقصد معتبر نیست.")

    f_lat, f_lng = normalize_lat_lng(float(from_lat), float(from_lng), 6)
    t_lat, t_lng = normalize_lat_lng(float(to_lat), float(to_lng), 6)

    base_url = "https://router.project-osrm.org/route/v1/driving"
    if routing_provider == "custom" and custom_routing_url:
        base_url = validate_safe_external_https_url(custom_routing_url).rstrip("/")

    url = f"{base_url}/{f_lng:.6f},{f_lat:.6f};{t_lng:.6f},{t_lat:.6f}"
    try:
        resp = requests.get(
            url,
            params={"overview": "full", "geometries": "geojson"},
            headers={"Accept": "application/json", "User-Agent": "Kashaneh-RealEstate/1.0"},
            timeout=8,
            allow_redirects=False,
        )
        if not resp.ok:
            raise MapUpstreamError(f"سرویس مسیریابی پاسخ نامعتبر داد (HTTP {resp.status_code}).", resp.status_code)
        data = resp.json()
        routes = data.get("routes") if isinstance(data, dict) else None
        route = routes[0] if isinstance(routes, list) and routes else None
        if not isinstance(route, dict) or not isinstance(route.get("geometry"), dict):
            raise MapUpstreamError("مسیر رانندگی بین دو نقطه انتخابی یافت نشد.", 404)
        distance_meters = float(route.get("distance") or 0.0)
        duration_seconds = float(route.get("duration") or 0.0)
        return {
            "available": True,
            "provider": routing_provider,
            "distanceMeters": distance_meters,
            "distanceLabel": format_distance_fa(distance_meters),
            "durationSeconds": duration_seconds,
            "geometry": route["geometry"],
        }
    except (MapUpstreamError, MapConfigError):
        raise
    except Exception as exc:
        raise MapServiceUnavailableError(
            "سرویس مسیریابی موقتا در دسترس نیست. مسیر فرضی تولید نمی شود."
        ) from exc


def measure_map_geometry(*, mode: str, raw_points: Any) -> dict[str, Any]:
    clean_mode = str(mode or "distance").strip().lower()
    points = sanitize_polygon_points(raw_points, max_points=500)
    if clean_mode == "area":
        if len(points) < 3:
            raise ValueError("برای محاسبه مساحت حداقل ۳ نقطه لازم است.")
        sq_m = polygon_area_sq_meters(points)
        perimeter_m = polyline_length_meters([*points, points[0]])
        return {
            "mode": "area",
            "areaSqMeters": round(sq_m, 2),
            "areaLabel": format_area_fa(sq_m),
            "perimeterMeters": round(perimeter_m, 2),
            "perimeterLabel": format_distance_fa(perimeter_m),
        }

    if len(points) < 2:
        raise ValueError("برای محاسبه فاصله حداقل ۲ نقطه لازم است.")
    dist_m = (
        haversine_meters(points[0]["lat"], points[0]["lng"], points[1]["lat"], points[1]["lng"])
        if len(points) == 2
        else polyline_length_meters(points)
    )
    return {
        "mode": "distance",
        "distanceMeters": round(dist_m, 2),
        "distanceLabel": format_distance_fa(dist_m),
    }


def list_iran_provinces() -> dict[str, Any]:
    items = [
        {"id": p["id"], "name": p["name"], "lat": p["lat"], "lng": p["lng"]}
        for p in IRAN_PROVINCES_AND_CITIES
    ]
    return {"count": len(items), "items": items}


def list_iran_province_cities(province_id: str) -> dict[str, Any]:
    ref = clean_text(province_id)
    found = next(
        (p for p in IRAN_PROVINCES_AND_CITIES if p["id"] == ref or p["name"] == ref or ref in p["name"]),
        None,
    )
    if not found:
        return {"count": 0, "items": []}
    items = [
        {
            "id": c["id"],
            "name": c["name"],
            "parentId": found["id"],
            "lat": c["lat"],
            "lng": c["lng"],
        }
        for c in found["cities"]
    ]
    return {"count": len(items), "items": items}


def check_map_services_status(
    *,
    active_style_id: str,
    active_style_name: str,
    active_style_url: str,
    geocoding_provider: str = "nominatim",
    enable_routing: bool = True,
    routing_provider: str = "osrm",
) -> dict[str, Any]:
    style_check = inspect_maplibre_style_url(active_style_url)
    geocoding_ok = False
    try:
        r = requests.get(
            "https://nominatim.openstreetmap.org/status.php?format=json",
            headers={"User-Agent": "Kashaneh-RealEstate/1.0"},
            timeout=4.5,
            allow_redirects=False,
        )
        geocoding_ok = r.ok
    except Exception:
        geocoding_ok = False

    routing_ok = False
    if enable_routing and routing_provider != "none":
        try:
            r = requests.get(
                "https://router.project-osrm.org/route/v1/driving/46.2887,38.0792;46.3000,38.0800?overview=false",
                timeout=4.5,
                allow_redirects=False,
            )
            routing_ok = r.ok
        except Exception:
            routing_ok = False

    return {
        "engine": "openfreemap-maplibre",
        "activeStyleId": active_style_id,
        "activeStyleName": active_style_name,
        "styleReachable": style_check["ok"],
        "styleError": style_check["error"],
        "geocodingProvider": geocoding_provider,
        "geocodingReachable": geocoding_ok,
        "routingProvider": routing_provider,
        "routingReachable": routing_ok,
        "message": (
            "موتور نقشه OpenFreeMap و MapLibre GL JS آماده است."
            if style_check["ok"]
            else f"عدم دسترسی به استایل فعال نقشه: {style_check['error']}"
        ),
    }
