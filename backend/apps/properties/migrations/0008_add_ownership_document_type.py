"""Add 'مالکیت' (ownership) option to property document_type dynamic field."""
from __future__ import annotations

from django.db import migrations


def add_ownership_document_option(apps, schema_editor):
    DynamicFieldDefinition = apps.get_model("properties", "DynamicFieldDefinition")
    DynamicFieldOption = apps.get_model("properties", "DynamicFieldOption")
    field = DynamicFieldDefinition.objects.filter(key="document_type").first()
    if field is None:
        return
    DynamicFieldOption.objects.update_or_create(
        field=field,
        value="ownership",
        defaults={
            "label_fa": "مالکیت",
            "sort_order": 6,
            "is_active": True,
        },
    )


class Migration(migrations.Migration):
    dependencies = [("properties", "0007_property_version_video_and_soft_delete")]

    operations = [
        migrations.RunPython(
            add_ownership_document_option,
            reverse_code=migrations.RunPython.noop,
        )
    ]
