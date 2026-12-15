# Data migration to register villa_garden conditional fields, total_floors on villa_garden, and general water_channels_count
from __future__ import annotations

from django.db import migrations


def seed_villa_garden_and_general_fields(apps, schema_editor):
    PropertyCategory = apps.get_model("properties", "PropertyCategory")
    DynamicFieldDefinition = apps.get_model("properties", "DynamicFieldDefinition")

    categories_by_slug = {
        cat.slug: cat for cat in PropertyCategory.objects.all()
    }
    if not categories_by_slug:
        return

    specs = (
        ("total_floors", "تعداد کل طبقات", "integer", False, 9, ("apartment", "courtyard", "shop", "villa_garden")),
        ("has_villa", "ویلا دارد؟", "boolean", True, 15, ("villa_garden",)),
        ("fruit_garden", "باغ میوه", "boolean", True, 16, ("villa_garden",)),
        ("plantable_land", "زمین خالی مناسب برای کاشت", "boolean", True, 17, ("villa_garden",)),
        (
            "water_channels_count",
            "تعداد راه آب",
            "integer",
            False,
            18,
            ("apartment", "courtyard", "shop", "villa_garden", "land", "industrial"),
        ),
    )

    for key, label_fa, field_type, is_filterable, sort_order, cat_slugs in specs:
        field_obj, _ = DynamicFieldDefinition.objects.get_or_create(
            key=key,
            defaults={
                "label_fa": label_fa,
                "field_type": field_type,
                "is_active": True,
                "is_filterable": is_filterable,
                "is_public": True,
                "sort_order": sort_order,
            },
        )
        matched_cats = [categories_by_slug[s] for s in cat_slugs if s in categories_by_slug]
        if matched_cats:
            field_obj.categories.add(*matched_cats)


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0005_property_seo_fields"),
    ]

    operations = [
        migrations.RunPython(
            seed_villa_garden_and_general_fields,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
