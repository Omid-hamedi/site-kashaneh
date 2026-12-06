# Generated initial migration for apps.analytics
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [("properties", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="PropertyViewEvent",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("viewer_fingerprint_hash", models.CharField(db_index=True, max_length=64)),
                ("view_date", models.DateField(db_index=True)),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="view_events", to="properties.property")),
            ],
            options={"db_table": "kashaneh_property_view_events"},
        ),
        migrations.AddConstraint(
            model_name="propertyviewevent",
            constraint=models.UniqueConstraint(fields=("property", "viewer_fingerprint_hash", "view_date"), name="uniq_daily_property_view_fingerprint"),
        ),
    ]
