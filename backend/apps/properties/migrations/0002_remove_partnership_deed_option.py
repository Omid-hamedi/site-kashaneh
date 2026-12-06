# Migration to deactivate deprecated partnership_contract document option
from __future__ import annotations

from django.db import migrations


def deactivate_partnership_contract_option(apps, schema_editor):
    DynamicFieldOption = apps.get_model("properties", "DynamicFieldOption")
    DynamicFieldOption.objects.filter(
        field__key="document_type",
        value="partnership_contract",
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("properties", "0001_initial")]

    operations = [
        migrations.RunPython(
            deactivate_partnership_contract_option,
            reverse_code=migrations.RunPython.noop,
        )
    ]
