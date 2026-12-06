"""Services for authenticated customer favorites and public/saved property comparisons."""
from __future__ import annotations

from typing import Any

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from apps.accounts.models import CustomerUser
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from apps.properties.serializers import PropertyPublicSerializer

from .compare_logic import MAX_COMPARE_ITEMS, build_comparison_rows, validate_compare_property_ids
from .models import CompareList, Favorite


def _active_public_properties_qs():
    return (
        Property.objects.filter(
            status=Property.Status.ACTIVE,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
    )


def get_user_favorite_properties(user: CustomerUser):
    return _active_public_properties_qs().filter(favorited_by__user=user).order_by(
        "-favorited_by__created_at"
    )


def add_user_favorite(*, user: CustomerUser, property_id: Any) -> tuple[bool, int]:
    prop = get_object_or_404(_active_public_properties_qs(), id=property_id)
    _, created = Favorite.objects.get_or_create(user=user, property=prop)
    total = get_user_favorite_properties(user).count()
    return created, total


def remove_user_favorite(*, user: CustomerUser, property_id: Any) -> int:
    Favorite.objects.filter(user=user, property_id=property_id).delete()
    return get_user_favorite_properties(user).count()


def toggle_user_favorite(*, user: CustomerUser, property_id: Any) -> tuple[bool, int]:
    existing = Favorite.objects.filter(user=user, property_id=property_id).first()
    if existing:
        existing.delete()
        return False, get_user_favorite_properties(user).count()
    add_user_favorite(user=user, property_id=property_id)
    return True, get_user_favorite_properties(user).count()


def compare_active_properties(raw_ids: list[Any]) -> dict[str, Any]:
    try:
        ordered_ids = validate_compare_property_ids(raw_ids, max_items=MAX_COMPARE_ITEMS)
    except ValueError as exc:
        raise ValidationError({"property_ids": str(exc)}) from exc

    found = {str(p.id): p for p in _active_public_properties_qs().filter(id__in=ordered_ids)}
    if len(found) != len(ordered_ids):
        raise ValidationError(
            {"property_ids": "یک یا چند ملک انتخاب شده یافت نشد یا قابل انتشار نیست."}
        )

    ordered_props = [found[pid] for pid in ordered_ids]
    serialized = PropertyPublicSerializer(ordered_props, many=True).data
    return {
        "max_compare_items": MAX_COMPARE_ITEMS,
        "count": len(serialized),
        "properties": serialized,
        "comparison_rows": build_comparison_rows(serialized),
    }


def save_user_compare_list(*, user: CustomerUser, raw_ids: list[Any]) -> dict[str, Any]:
    result = compare_active_properties(raw_ids)
    ordered_ids = [p["id"] for p in result["properties"]]
    with transaction.atomic():
        clist, _ = CompareList.objects.get_or_create(user=user)
        clist.properties.set(_active_public_properties_qs().filter(id__in=ordered_ids))
    return result
