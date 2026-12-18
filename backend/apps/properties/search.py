"""Advanced server-side property search, filter validation, and Redis-cached dynamic ranges."""
from __future__ import annotations

from typing import Any

from django.core.cache import cache
from django.db.models import BigIntegerField, Case, Exists, F, IntegerField, Max, Min, OuterRef, Q, Value, When
from django.db.models.functions import Coalesce
from rest_framework.exceptions import ValidationError

from apps.core.constants import DEFAULT_PROVINCE, ORDERED_CATEGORY_DEFINITIONS

from .map_service import haversine_meters, is_point_in_bbox, is_point_in_polygon
from .search_filters import (
    CATEGORY_SPECIFIC_FACILITIES,
    VALID_SORT_OPTIONS,
    CleanedSearchFilters,
    SearchFilterValidationError,
    validate_search_params,
)

FILTER_RANGES_CACHE_KEY = "kashaneh:filter_ranges:v1"

__all__ = [
    "CATEGORY_SPECIFIC_FACILITIES",
    "CleanedSearchFilters",
    "FILTER_RANGES_CACHE_KEY",
    "VALID_SORT_OPTIONS",
    "build_public_property_queryset",
    "compute_dynamic_filter_ranges",
    "validate_search_filters",
]


def validate_search_filters(
    params: dict[str, Any], *, valid_document_types: set[str] | None = None
) -> CleanedSearchFilters:
    """Validate query parameters centrally and convert domain errors to DRF ValidationError."""
    try:
        return validate_search_params(params, valid_document_types=valid_document_types)
    except SearchFilterValidationError as exc:
        raise ValidationError({exc.field: exc.message}) from exc


def build_public_property_queryset(cleaned: CleanedSearchFilters, *, force_featured: bool = False):
    """Build filtered, ordered queryset restricted strictly to active East Azerbaijan listings."""
    from apps.media_files.models import PropertyMedia
    from apps.properties.models import Property, PropertyDynamicValue

    qs = (
        Property.objects.filter(
            status=Property.Status.ACTIVE,
            is_deleted=False,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
        .annotate(
            effective_area=Coalesce("area", "land_area", Value(0), output_field=IntegerField()),
            sort_price_metric=Case(
                When(deal_type=Property.DealType.MORTGAGE, then=F("deposit")),
                When(
                    deal_type=Property.DealType.RENT,
                    then=F("deposit") + (F("monthly_rent") * 33),
                ),
                default=F("price"),
                output_field=BigIntegerField(),
            ),
        )
    )

    if force_featured or cleaned.is_featured is True:
        qs = qs.filter(is_featured=True)
    elif cleaned.is_featured is False:
        qs = qs.filter(is_featured=False)

    if cleaned.q:
        qs = qs.filter(
            Q(title__icontains=cleaned.q)
            | Q(code__icontains=cleaned.q)
            | Q(description__icontains=cleaned.q)
            | Q(city__name__icontains=cleaned.q)
            | Q(district__name__icontains=cleaned.q)
            | Q(public_location_label__icontains=cleaned.q)
        )

    if cleaned.code:
        qs = qs.filter(code__icontains=cleaned.code)
    if cleaned.category:
        qs = qs.filter(category__slug=cleaned.category)
    if cleaned.deal_type:
        qs = qs.filter(deal_type=cleaned.deal_type)
    if cleaned.city:
        qs = qs.filter(city__name=cleaned.city)
    if cleaned.district:
        qs = qs.filter(district__name__icontains=cleaned.district)

    if cleaned.min_price is not None:
        qs = qs.filter(price__gte=cleaned.min_price)
    if cleaned.max_price is not None:
        qs = qs.filter(price__lte=cleaned.max_price)
    if cleaned.min_deposit is not None:
        qs = qs.filter(deposit__gte=cleaned.min_deposit)
    if cleaned.max_deposit is not None:
        qs = qs.filter(deposit__lte=cleaned.max_deposit)
    if cleaned.min_rent is not None:
        qs = qs.filter(monthly_rent__gte=cleaned.min_rent)
    if cleaned.max_rent is not None:
        qs = qs.filter(monthly_rent__lte=cleaned.max_rent)

    if cleaned.min_area is not None:
        qs = qs.filter(effective_area__gte=cleaned.min_area)
    if cleaned.max_area is not None:
        qs = qs.filter(effective_area__lte=cleaned.max_area)

    if cleaned.bedrooms is not None:
        qs = qs.filter(
            Exists(
                PropertyDynamicValue.objects.filter(
                    property_id=OuterRef("pk"),
                    field__key="bedrooms",
                    field__is_active=True,
                    value_int__gte=cleaned.bedrooms,
                )
            )
        )
    if cleaned.floor is not None:
        qs = qs.filter(
            Exists(
                PropertyDynamicValue.objects.filter(
                    property_id=OuterRef("pk"),
                    field__key="floor",
                    field__is_active=True,
                    value_int=cleaned.floor,
                )
            )
        )
    if cleaned.min_year is not None or cleaned.max_year is not None:
        year_sub = PropertyDynamicValue.objects.filter(
            property_id=OuterRef("pk"),
            field__key="year_built",
            field__is_active=True,
        )
        if cleaned.min_year is not None:
            year_sub = year_sub.filter(value_int__gte=cleaned.min_year)
        if cleaned.max_year is not None:
            year_sub = year_sub.filter(value_int__lte=cleaned.max_year)
        qs = qs.filter(Exists(year_sub))

    if cleaned.document_type:
        qs = qs.filter(
            Exists(
                PropertyDynamicValue.objects.filter(
                    property_id=OuterRef("pk"),
                    field__key="document_type",
                    field__is_active=True,
                ).filter(
                    Q(selected_option__value=cleaned.document_type)
                    | Q(selected_option__label_fa=cleaned.document_type)
                )
            )
        )

    for fac in cleaned.facilities:
        if fac in {"has_elevator", "has_balcony"}:
            fac_sub = PropertyDynamicValue.objects.filter(
                property_id=OuterRef("pk"),
                field__key=fac,
                field__is_active=True,
                value_bool=True,
            )
        else:
            fac_sub = PropertyDynamicValue.objects.filter(
                property_id=OuterRef("pk"),
                field__key=fac,
                field__is_active=True,
                value_int__gte=1,
            )
        qs = qs.filter(Exists(fac_sub))

    if cleaned.has_photos:
        qs = qs.filter(
            Exists(
                PropertyMedia.objects.filter(
                    property_id=OuterRef("pk"),
                    media_type=PropertyMedia.MediaType.IMAGE,
                    is_deleted=False,
                )
            )
        )

    if cleaned.bbox or (cleaned.near_lat is not None and cleaned.near_lng is not None and cleaned.radius_km is not None) or cleaned.polygon:
        qs = qs.filter(location_selected=True).filter(
            Q(public_latitude__isnull=False, public_longitude__isnull=False)
            | Q(approx_lat__isnull=False, approx_lng__isnull=False)
        )
        if cleaned.bbox:
            min_lng, min_lat, max_lng, max_lat = cleaned.bbox
            qs = qs.filter(
                Q(public_latitude__gte=min_lat, public_latitude__lte=max_lat, public_longitude__gte=min_lng, public_longitude__lte=max_lng)
                | Q(approx_lat__gte=min_lat, approx_lat__lte=max_lat, approx_lng__gte=min_lng, approx_lng__lte=max_lng)
            )

    if cleaned.ordering == "price_asc":
        ordered_qs = qs.order_by("sort_price_metric", "-created_at")
    elif cleaned.ordering == "price_desc":
        ordered_qs = qs.order_by("-sort_price_metric", "-created_at")
    else:
        ordered_qs = qs.order_by("-created_at")

    if (cleaned.near_lat is not None and cleaned.near_lng is not None and cleaned.radius_km is not None) or cleaned.polygon:
        poly_dicts = [{"lat": p[0], "lng": p[1]} for p in cleaned.polygon]
        matched_ids: list[Any] = []
        for item in ordered_qs:
            p_lat = item.public_latitude if item.public_latitude is not None else item.approx_lat
            p_lng = item.public_longitude if item.public_longitude is not None else item.approx_lng
            if p_lat is None or p_lng is None:
                continue
            lat_f, lng_f = float(p_lat), float(p_lng)
            if cleaned.bbox:
                min_lng, min_lat, max_lng, max_lat = cleaned.bbox
                if not is_point_in_bbox(lat_f, lng_f, min_lng, min_lat, max_lng, max_lat):
                    continue
            if cleaned.near_lat is not None and cleaned.near_lng is not None and cleaned.radius_km is not None:
                if haversine_meters(cleaned.near_lat, cleaned.near_lng, lat_f, lng_f) > cleaned.radius_km * 1000.0:
                    continue
            if poly_dicts and not is_point_in_polygon(lat_f, lng_f, poly_dicts):
                continue
            matched_ids.append(item.id)
        if not matched_ids:
            return ordered_qs.none()
        return ordered_qs.filter(id__in=matched_ids)

    return ordered_qs


def compute_dynamic_filter_ranges() -> dict[str, Any]:
    """
    Compute real min/max price, deposit, rent, and area ranges directly from active
    PostgreSQL rows without any hardcoded static range numbers, cached in Redis.
    """
    cached = cache.get(FILTER_RANGES_CACHE_KEY)
    if cached is not None:
        return cached

    from apps.properties.models import DynamicFieldOption, Property

    active = Property.objects.filter(
        status=Property.Status.ACTIVE,
        is_deleted=False,
        city__province__name=DEFAULT_PROVINCE,
        city__is_active=True,
    ).annotate(effective_area=Coalesce("area", "land_area"))

    area_ranges_by_category: dict[str, dict[str, int | None]] = {}
    price_ranges_by_category_deal: dict[str, dict[str, dict[str, int | None]]] = {}

    for cat_def in ORDERED_CATEGORY_DEFINITIONS:
        cat_qs = active.filter(category__slug=cat_def.slug)
        area_agg = cat_qs.filter(effective_area__isnull=False).aggregate(
            min_area=Min("effective_area"),
            max_area=Max("effective_area"),
        )
        area_ranges_by_category[cat_def.slug] = {
            "min_area": area_agg["min_area"],
            "max_area": area_agg["max_area"],
        }

        deal_map: dict[str, dict[str, int | None]] = {}
        for deal in cat_def.allowed_deals:
            d_qs = cat_qs.filter(deal_type=deal)
            if deal in {"sale", "presale", "partnership"}:
                agg = d_qs.filter(price__gt=0).aggregate(min_price=Min("price"), max_price=Max("price"))
                deal_map[deal] = {"min_price": agg["min_price"], "max_price": agg["max_price"]}
            elif deal == "mortgage":
                agg = d_qs.filter(deposit__gt=0).aggregate(
                    min_deposit=Min("deposit"), max_deposit=Max("deposit")
                )
                deal_map[deal] = {
                    "min_deposit": agg["min_deposit"],
                    "max_deposit": agg["max_deposit"],
                }
            elif deal == "rent":
                agg = d_qs.aggregate(
                    min_deposit=Min("deposit"),
                    max_deposit=Max("deposit"),
                    min_rent=Min("monthly_rent", filter=Q(monthly_rent__gt=0)),
                    max_rent=Max("monthly_rent", filter=Q(monthly_rent__gt=0)),
                )
                deal_map[deal] = {
                    "min_deposit": agg["min_deposit"],
                    "max_deposit": agg["max_deposit"],
                    "min_rent": agg["min_rent"],
                    "max_rent": agg["max_rent"],
                }
        price_ranges_by_category_deal[cat_def.slug] = deal_map

    document_options = list(
        DynamicFieldOption.objects.filter(
            field__key="document_type", is_active=True
        )
        .order_by("sort_order")
        .values("value", "label_fa")
    )

    payload = {
        "area_ranges_by_category": area_ranges_by_category,
        "price_ranges_by_category_deal": price_ranges_by_category_deal,
        "document_type_options": document_options,
    }
    cache.set(FILTER_RANGES_CACHE_KEY, payload, timeout=300)
    return payload
