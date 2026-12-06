# Generated initial migration for apps.media_files
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):
    initial = True

    dependencies = [("properties", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="PropertyMedia",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("media_type", models.CharField(choices=[("image", "تصویر"), ("video", "ویدئو")], max_length=12)),
                ("storage_key", models.CharField(max_length=255, unique=True)),
                ("optimized_key", models.CharField(blank=True, max_length=255)),
                ("thumbnail_key", models.CharField(blank=True, max_length=255)),
                ("mime_type", models.CharField(max_length=64)),
                ("file_size_bytes", models.BigIntegerField(default=0)),
                ("width", models.PositiveIntegerField(blank=True, null=True)),
                ("height", models.PositiveIntegerField(blank=True, null=True)),
                ("duration_sec", models.PositiveIntegerField(blank=True, null=True)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
                ("is_primary", models.BooleanField(default=False)),
                ("alt_text", models.CharField(blank=True, max_length=220)),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="media_items", to="properties.property")),
            ],
            options={"db_table": "kashaneh_property_media", "ordering": ["sort_order", "created_at"]},
        ),
        migrations.AddConstraint(
            model_name="propertymedia",
            constraint=models.CheckConstraint(condition=Q(file_size_bytes__gte=0), name="chk_media_size_nonneg"),
        ),
    ]
