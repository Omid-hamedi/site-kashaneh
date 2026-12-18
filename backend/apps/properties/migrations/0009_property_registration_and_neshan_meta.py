"""Add registration_date on Property and confidential-only neshan_metadata on PropertyConfidential."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0008_add_ownership_document_type"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="registration_date",
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="neshan_metadata",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
