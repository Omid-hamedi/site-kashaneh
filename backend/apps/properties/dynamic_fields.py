"""Dynamic field validation, preservation across category changes, and public projection."""
from __future__ import annotations

from typing import Any


def validate_dynamic_field_input_key(
    *,
    field_key: str,
    category_slug: str,
    allowed_category_slugs: set[str],
    is_active: bool,
) -> None:
    if not is_active:
        raise ValueError(f"فیلد «{field_key}» غیرفعال است و در ثبت جدید قابل مقداردهی نیست.")
    if category_slug not in allowed_category_slugs:
        raise ValueError(
            f"فیلد «{field_key}» برای دسته «{category_slug}» مجاز نیست."
        )


def serialize_public_dynamic_values(property_obj) -> list[dict[str, Any]]:
    """
    Return ONLY dynamic values that are:
    1) is_active=True and is_public=True,
    2) linked to the property's current category, and
    3) actually populated with a non-null/non-empty value.
    Prior values for disabled or other-category fields stay safely in DB without leaking publicly.
    """
    category_id = property_obj.category_id
    category_slug = getattr(getattr(property_obj, "category", None), "slug", "")
    values = list(
        property_obj.dynamic_values.select_related("field", "selected_option").prefetch_related(
            "field__categories"
        )
    )
    has_villa_val: bool | None = None
    if category_slug == "villa_garden":
        for dv in values:
            if dv.field.key == "has_villa" and dv.value_bool is not None:
                has_villa_val = bool(dv.value_bool)
                break

    output: list[dict[str, Any]] = []
    for dv in values:
        fdef = dv.field
        if not fdef.is_active or not fdef.is_public:
            continue
        if not fdef.categories.filter(id=category_id).exists():
            continue
        if category_slug == "villa_garden":
            if fdef.key == "floor":
                continue
            if has_villa_val is True and fdef.key in {"fruit_garden", "plantable_land"}:
                continue
            if has_villa_val is False and fdef.key in {"total_floors", "bedrooms", "bathrooms", "year_built"}:
                continue

        resolved_val: Any = None
        display_val: str = ""
        if fdef.field_type == "integer" and dv.value_int is not None:
            resolved_val = dv.value_int
            display_val = str(dv.value_int)
        elif fdef.field_type == "boolean" and dv.value_bool is not None:
            resolved_val = dv.value_bool
            if fdef.key == "has_villa":
                display_val = "بله" if dv.value_bool else "خیر"
            else:
                display_val = "دارد" if dv.value_bool else "ندارد"
        elif fdef.field_type == "select" and dv.selected_option_id and dv.selected_option.is_active:
            resolved_val = dv.selected_option.value
            display_val = dv.selected_option.label_fa
        elif fdef.field_type == "text" and dv.value_text.strip():
            resolved_val = dv.value_text.strip()
            display_val = resolved_val

        if resolved_val is None:
            continue

        output.append(
            {
                "key": fdef.key,
                "label": fdef.label_fa,
                "field_type": fdef.field_type,
                "value": resolved_val,
                "display": display_val,
            }
        )
    output.sort(key=lambda item: item["key"])
    return output
