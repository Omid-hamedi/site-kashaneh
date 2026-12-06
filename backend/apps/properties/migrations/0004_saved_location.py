# Migration adding independent SavedLocation model for administrative location bookmarks
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
        ("properties", "0003_neshan_property_locations"),
    ]

    operations = [
        migrations.CreateModel(
            name="SavedLocation",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("name", models.CharField(db_index=True, max_length=160)),
                ("latitude", models.DecimalField(decimal_places=6, max_digits=9)),
                ("longitude", models.DecimalField(decimal_places=6, max_digits=9)),
                ("description", models.TextField(blank=True)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="saved_locations",
                        to="accounts.adminuser",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_saved_locations",
                "ordering": ["-created_at"],
                "verbose_name": "مکان ذخیره شده",
                "verbose_name_plural": "مکان های ذخیره شده",
            },
        ),
    ]
