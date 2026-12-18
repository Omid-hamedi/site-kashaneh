"""Pure-Python query parameter validation and pagination helpers for Stage 6 search."""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from typing import Any

from .map_service import is_valid_lat_lng, sanitize_polygon_points

from apps.core.constants import (
    CATEGORY_BY_SLUG,
    DEAL_TYPE_LABELS_FA,
    validate_category_and_deal_type,
)

VALID_SORT_OPTIONS = frozenset({"newest", "price_asc", "price_desc"})
CATEGORY_SPECIFIC_FACILITIES: dict[str, set[str]] = {
    "has_elevator": {"apartment", "shop"},
    "has_balcony": {"apartment", "courtyard", "villa_garden"},
    "parking_count": {"apartment", "courtyard", "shop", "villa_garden", "industrial"},
    "storage_count": {"apartment", "courtyard", "shop", "villa_garden", "industrial"},
}


class SearchFilterValidationError(ValueError):
    """Structured field validation error decoupled from DRF so unit tests can import directly."""

    def __init__(self, field: str, message: str) -> None:
        self.field = field
        self.message = message
        super().__init__(message)


@dataclass(frozen=True)
class CleanedSearchFilters:
    q: str = ""
    code: str = ""
    category: str = ""
    deal_type: str = ""
    city: str = ""
    district: str = ""
    min_price: int | None = None
    max_price: int | None = None
    min_deposit: int | None = None
    max_deposit: int | None = None
    min_rent: int | None = None
    max_rent: int | None = None
    min_area: int | None = None
    max_area: int | None = None
    min_year: int | None = None
    max_year: int | None = None
    bedrooms: int | None = None
    floor: int | None = None
    document_type: str = ""
    facilities: tuple[str, ...] = ()
    has_photos: bool = False
    is_featured: bool | None = None
    ordering: str = "newest"
    bbox: tuple[float, float, float, float] | None = None
    near_lat: float | None = None
    near_lng: float | None = None
    radius_km: float | None = None
    polygon: tuple[tuple[float, float], ...] = ()


def compute_pagination_meta(total_count: int, page: int, page_size: int) -> dict[str, int]:
    safe_size = max(1, min(60, int(page_size)))
    total_pages = max(1, math.ceil(total_count / safe_size)) if total_count > 0 else 1
    safe_page = max(1, min(int(page), total_pages))
    return {
        "count": total_count,
        "page": safe_page,
        "pageSize": safe_size,
        "totalPages": total_pages,
    }


def _parse_nonneg_int(raw: Any, field_name: str) -> int | None:
    if raw is None or str(raw).strip() == "":
        return None
    try:
        val = int(str(raw).strip())
    except ValueError as exc:
        raise SearchFilterValidationError(field_name, "مقدار فیلتر باید عدد صحیح معتبر باشد.") from exc
    if val < 0:
        raise SearchFilterValidationError(field_name, "مقدار فیلتر نمی تواند منفی باشد.")
    return val


def validate_search_params(
    params: dict[str, Any], *, valid_document_types: set[str] | None = None
) -> CleanedSearchFilters:
    """Validate every query parameter centrally before querying ORM."""
    category = str(params.get("category") or "").strip()
    if category == "all":
        category = ""
    if category and category not in CATEGORY_BY_SLUG:
        raise SearchFilterValidationError("category", f"دسته ملک نامعتبر است: {category}")

    deal_type = str(params.get("deal_type") or "").strip()
    if deal_type == "all":
        deal_type = ""
    if deal_type:
        if category:
            try:
                validate_category_and_deal_type(category, deal_type)
            except ValueError as exc:
                raise SearchFilterValidationError("deal_type", str(exc)) from exc
        elif deal_type not in DEAL_TYPE_LABELS_FA:
            raise SearchFilterValidationError("deal_type", f"نوع معامله نامعتبر است: {deal_type}")

    ordering = str(params.get("ordering") or params.get("sort") or "newest").strip()
    if ordering not in VALID_SORT_OPTIONS:
        raise SearchFilterValidationError("ordering", "گزینه مرتب سازی معتبر نیست.")

    min_price = _parse_nonneg_int(params.get("min_price"), "min_price")
    max_price = _parse_nonneg_int(params.get("max_price"), "max_price")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise SearchFilterValidationError("max_price", "حداکثر قیمت نمی تواند کمتر از حداقل قیمت باشد.")

    min_deposit = _parse_nonneg_int(params.get("min_deposit"), "min_deposit")
    max_deposit = _parse_nonneg_int(params.get("max_deposit"), "max_deposit")
    if min_deposit is not None and max_deposit is not None and min_deposit > max_deposit:
        raise SearchFilterValidationError("max_deposit", "حداکثر ودیعه نمی تواند کمتر از حداقل ودیعه باشد.")

    min_rent = _parse_nonneg_int(params.get("min_rent"), "min_rent")
    max_rent = _parse_nonneg_int(params.get("max_rent"), "max_rent")
    if min_rent is not None and max_rent is not None and min_rent > max_rent:
        raise SearchFilterValidationError("max_rent", "حداکثر اجاره نمی تواند کمتر از حداقل اجاره باشد.")

    if deal_type in {"sale", "presale", "partnership"}:
        if min_deposit is not None or max_deposit is not None or min_rent is not None or max_rent is not None:
            raise SearchFilterValidationError(
                "deal_type", "فیلتر ودیعه یا اجاره برای نوع معامله انتخاب شده معتبر نیست."
            )
    elif deal_type == "mortgage":
        if min_rent is not None or max_rent is not None:
            raise SearchFilterValidationError("min_rent", "در معامله رهن کامل فیلتر اجاره ماهانه مجاز نیست.")
        if min_price is not None or max_price is not None:
            raise SearchFilterValidationError("min_price", "در معامله رهن کامل از فیلتر ودیعه استفاده کنید.")
    elif deal_type == "rent":
        if min_price is not None or max_price is not None:
            raise SearchFilterValidationError("min_price", "در رهن و اجاره از فیلتر ودیعه و اجاره استفاده کنید.")

    min_area = _parse_nonneg_int(params.get("min_area"), "min_area")
    max_area = _parse_nonneg_int(params.get("max_area"), "max_area")
    if min_area is not None and max_area is not None and min_area > max_area:
        raise SearchFilterValidationError("max_area", "حداکثر متراژ نمی تواند کمتر از حداقل متراژ باشد.")

    min_year = _parse_nonneg_int(params.get("min_year"), "min_year")
    max_year = _parse_nonneg_int(params.get("max_year"), "max_year")
    if min_year is not None and max_year is not None and min_year > max_year:
        raise SearchFilterValidationError("max_year", "حداکثر سال ساخت نمی تواند کمتر از حداقل سال ساخت باشد.")

    bedrooms = _parse_nonneg_int(params.get("bedrooms"), "bedrooms")
    if bedrooms is not None and category and not CATEGORY_BY_SLUG[category].supports_bedrooms:
        raise SearchFilterValidationError("bedrooms", "فیلتر تعداد اتاق خواب برای این دسته مجاز نیست.")

    floor = _parse_nonneg_int(params.get("floor"), "floor")
    if floor is not None and category and not CATEGORY_BY_SLUG[category].supports_floor:
        raise SearchFilterValidationError("floor", "فیلتر طبقه فقط برای دسته های مرتبط مجاز است.")

    document_type = str(params.get("document_type") or "").strip()
    if document_type and valid_document_types is not None and document_type not in valid_document_types:
        raise SearchFilterValidationError("document_type", "نوع سند انتخاب شده در گزینه های سامانه وجود ندارد.")

    raw_facilities = params.get("facilities") or ""
    if isinstance(raw_facilities, (list, tuple)):
        fac_list = [str(f).strip() for f in raw_facilities if str(f).strip()]
    else:
        fac_list = [f.strip() for f in str(raw_facilities).split(",") if f.strip()]

    for fac in fac_list:
        if fac not in CATEGORY_SPECIFIC_FACILITIES:
            raise SearchFilterValidationError("facilities", f"امکانات درخواستی معتبر نیست: {fac}")
        if category and category not in CATEGORY_SPECIFIC_FACILITIES[fac]:
            raise SearchFilterValidationError(
                "facilities", f"فیلتر {fac} برای دسته انتخاب شده مجاز نیست."
            )

    city = str(params.get("city") or "").strip()
    if city == "all":
        city = ""
    district = str(params.get("district") or "").strip()
    if district == "all":
        district = ""

    raw_is_featured = str(params.get("is_featured") or "").strip().lower()
    if raw_is_featured in {"1", "true", "yes"}:
        parsed_is_featured: bool | None = True
    elif raw_is_featured in {"0", "false", "no"}:
        parsed_is_featured = False
    else:
        parsed_is_featured = None

    bbox_raw = str(params.get("bbox") or "").strip()
    parsed_bbox: tuple[float, float, float, float] | None = None
    if bbox_raw:
        parts = [p.strip() for p in bbox_raw.split(",") if p.strip()]
        if len(parts) != 4:
            raise SearchFilterValidationError("bbox", "فرمت محدوده جغرافیایی bbox نامعتبر است.")
        try:
            min_lng, min_lat, max_lng, max_lat = (float(x) for x in parts)
        except ValueError as exc:
            raise SearchFilterValidationError("bbox", "مختصات محدوده bbox باید عددی باشد.") from exc
        if not is_valid_lat_lng(min_lat, min_lng) or not is_valid_lat_lng(max_lat, max_lng):
            raise SearchFilterValidationError("bbox", "مختصات محدوده bbox خارج از بازه مجاز است.")
        if min_lng > max_lng or min_lat > max_lat:
            raise SearchFilterValidationError("bbox", "ترتیب مختصات محدوده bbox معتبر نیست.")
        parsed_bbox = (min_lng, min_lat, max_lng, max_lat)

    near_lat_raw = params.get("near_lat") if params.get("near_lat") is not None else params.get("nearLat")
    near_lng_raw = params.get("near_lng") if params.get("near_lng") is not None else params.get("nearLng")
    radius_raw = params.get("radius_km") if params.get("radius_km") is not None else params.get("radiusKm")
    parsed_near_lat: float | None = None
    parsed_near_lng: float | None = None
    parsed_radius_km: float | None = None
    if near_lat_raw not in (None, "") or near_lng_raw not in (None, ""):
        if not is_valid_lat_lng(near_lat_raw, near_lng_raw):
            raise SearchFilterValidationError("near_lat", "مختصات مرکز جستجوی شعاعی نامعتبر است.")
        parsed_near_lat = float(near_lat_raw)
        parsed_near_lng = float(near_lng_raw)
        try:
            parsed_radius_km = float(radius_raw) if radius_raw not in (None, "") else 5.0
        except (TypeError, ValueError) as exc:
            raise SearchFilterValidationError("radius_km", "شعاع جستجو باید عددی باشد.") from exc
        if parsed_radius_km <= 0 or parsed_radius_km > 200:
            raise SearchFilterValidationError("radius_km", "شعاع جستجو باید بین ۰ تا ۲۰۰ کیلومتر باشد.")

    polygon_raw = params.get("polygon")
    parsed_polygon: tuple[tuple[float, float], ...] = ()
    if polygon_raw not in (None, ""):
        poly_obj = polygon_raw
        if isinstance(polygon_raw, str):
            try:
                poly_obj = json.loads(polygon_raw)
            except Exception as exc:
                raise SearchFilterValidationError("polygon", "ساختار JSON چندضلعی محدوده نامعتبر است.") from exc
        clean_poly = sanitize_polygon_points(poly_obj)
        if len(clean_poly) < 3:
            raise SearchFilterValidationError("polygon", "برای جستجو در محدوده چندضلعی حداقل ۳ نقطه معتبر لازم است.")
        parsed_polygon = tuple((p["lat"], p["lng"]) for p in clean_poly)

    return CleanedSearchFilters(
        q=str(params.get("search") or params.get("q") or "").strip(),
        code=str(params.get("code") or "").strip(),
        category=category,
        deal_type=deal_type,
        city=city,
        district=district,
        min_price=min_price,
        max_price=max_price,
        min_deposit=min_deposit,
        max_deposit=max_deposit,
        min_rent=min_rent,
        max_rent=max_rent,
        min_area=min_area,
        max_area=max_area,
        min_year=min_year,
        max_year=max_year,
        bedrooms=bedrooms,
        floor=floor,
        document_type=document_type,
        facilities=tuple(fac_list),
        has_photos=str(params.get("has_photos") or "").lower() in {"1", "true", "yes"},
        is_featured=parsed_is_featured,
        ordering=ordering,
        bbox=parsed_bbox,
        near_lat=parsed_near_lat,
        near_lng=parsed_near_lng,
        radius_km=parsed_radius_km,
        polygon=parsed_polygon,
    )
