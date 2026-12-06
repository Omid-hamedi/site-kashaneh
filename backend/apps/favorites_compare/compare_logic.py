"""Pure-Python comparison validation and structured matrix builder."""
from __future__ import annotations

import uuid
from typing import Any

MAX_COMPARE_ITEMS = 4


def validate_compare_property_ids(
    raw_ids: list[Any], *, max_items: int = MAX_COMPARE_ITEMS
) -> list[str]:
    """Validate 1..max_items unique property UUIDs while preserving selection order."""
    if not raw_ids:
        raise ValueError("حداقل یک ملک برای مقایسه باید انتخاب شود.")

    unique_ids: list[str] = []
    seen: set[str] = set()
    for item in raw_ids:
        raw_str = str(item).strip()
        if not raw_str:
            continue
        try:
            normalized = str(uuid.UUID(raw_str))
        except ValueError as exc:
            raise ValueError(f"شناسه ملک نامعتبر است: {raw_str}") from exc
        if normalized not in seen:
            seen.add(normalized)
            unique_ids.append(normalized)

    if not unique_ids:
        raise ValueError("حداقل یک ملک معتبر برای مقایسه انتخاب کنید.")
    if len(unique_ids) > max_items:
        raise ValueError(f"حداکثر {max_items} ملک همزمان قابل مقایسه هستند.")
    return unique_ids


def _format_pricing_summary(pricing: dict[str, Any]) -> str:
    if not isinstance(pricing, dict):
        return "-"
    if pricing.get("price"):
        return f"{pricing['price']:,} تومان"
    if pricing.get("deposit") and pricing.get("monthly_rent"):
        return f"ودیعه {pricing['deposit']:,} / اجاره {pricing['monthly_rent']:,} تومان"
    if pricing.get("deposit"):
        return f"رهن {pricing['deposit']:,} تومان"
    return "توافقی"


def build_comparison_rows(serialized_properties: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Build normalized comparison table rows across selected public properties."""
    rows: list[dict[str, Any]] = [
        {
            "key": "code",
            "label": "کد ملک",
            "values": [p.get("code", "-") for p in serialized_properties],
        },
        {
            "key": "category",
            "label": "دسته",
            "values": [p.get("category_title", "-") for p in serialized_properties],
        },
        {
            "key": "deal_type",
            "label": "نوع معامله",
            "values": [p.get("deal_type_label", "-") for p in serialized_properties],
        },
        {
            "key": "pricing",
            "label": "قیمت / شرایط مالی",
            "values": [_format_pricing_summary(p.get("pricing") or {}) for p in serialized_properties],
        },
        {
            "key": "area",
            "label": "زیربنا (متر مربع)",
            "values": [p.get("area") if p.get("area") is not None else "-" for p in serialized_properties],
        },
        {
            "key": "land_area",
            "label": "مساحت زمین (متر مربع)",
            "values": [
                p.get("land_area") if p.get("land_area") is not None else "-"
                for p in serialized_properties
            ],
        },
        {
            "key": "location",
            "label": "محدوده",
            "values": [
                f"{p.get('city', '')} - {p.get('district') or p.get('public_location_label', '')}".strip(" -")
                for p in serialized_properties
            ],
        },
    ]

    dynamic_labels: dict[str, str] = {}
    for prop in serialized_properties:
        for df in prop.get("dynamic_fields") or []:
            k = df.get("key")
            if k and k not in dynamic_labels:
                dynamic_labels[k] = df.get("label") or k

    for dkey, dlabel in dynamic_labels.items():
        vals: list[Any] = []
        for prop in serialized_properties:
            matched = next(
                (df.get("display") for df in (prop.get("dynamic_fields") or []) if df.get("key") == dkey),
                "-",
            )
            vals.append(matched)
        rows.append({"key": f"dyn_{dkey}", "label": dlabel, "values": vals})

    return rows
