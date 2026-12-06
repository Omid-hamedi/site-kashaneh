"""Selectors returning real East Azerbaijan cities and districts with active properties."""
from __future__ import annotations

from typing import Any

from django.core.cache import cache
from django.db.models import Count, Q

from apps.core.constants import DEFAULT_CITY, DEFAULT_PROVINCE
from apps.properties.models import Property

from .models import City, District

LOCATIONS_META_CACHE_KEY = "kashaneh:locations_meta:v1"


def get_available_locations_metadata() -> dict[str, Any]:
    """Return only cities and districts in East Azerbaijan that have active properties."""
    cached = cache.get(LOCATIONS_META_CACHE_KEY)
    if cached is not None:
        return cached

    active_props = Property.objects.filter(
        status=Property.Status.ACTIVE,
        city__province__name=DEFAULT_PROVINCE,
        city__is_active=True,
    ).select_related("city", "district")

    cities_set: list[str] = []
    districts_by_city: dict[str, list[str]] = {}

    for prop in active_props:
        city_name = prop.city.name
        if city_name not in cities_set:
            cities_set.append(city_name)
            districts_by_city[city_name] = []
        if prop.district and prop.district.is_active:
            d_name = prop.district.name
            if d_name not in districts_by_city[city_name]:
                districts_by_city[city_name].append(d_name)

    if DEFAULT_CITY in cities_set:
        cities_set.remove(DEFAULT_CITY)
        cities_set.insert(0, DEFAULT_CITY)

    payload = {
        "province": DEFAULT_PROVINCE,
        "default_city": DEFAULT_CITY,
        "cities": cities_set,
        "districts_by_city": districts_by_city,
    }
    cache.set(LOCATIONS_META_CACHE_KEY, payload, timeout=300)
    return payload


def get_featured_districts_with_counts():
    return (
        District.objects.filter(
            is_active=True,
            city__is_active=True,
            city__province__name=DEFAULT_PROVINCE,
        )
        .select_related("city", "city__province")
        .annotate(
            property_count=Count(
                "properties",
                filter=Q(properties__status=Property.Status.ACTIVE),
            )
        )
        .filter(Q(is_featured=True) | Q(property_count__gt=0))
        .order_by("-property_count", "name")
    )


def get_active_cities_with_counts():
    return (
        City.objects.filter(is_active=True, province__name=DEFAULT_PROVINCE)
        .select_related("province")
        .annotate(
            property_count=Count(
                "properties",
                filter=Q(properties__status=Property.Status.ACTIVE),
            )
        )
        .filter(Q(is_default=True) | Q(property_count__gt=0))
        .order_by("-is_default", "-property_count", "name")
    )
