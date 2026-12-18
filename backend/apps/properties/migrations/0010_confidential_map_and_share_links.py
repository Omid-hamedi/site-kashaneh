"""Add confidential map registration fields on PropertyConfidential and ConfidentialMapShareLink model."""
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
        ("properties", "0009_property_registration_and_neshan_meta"),
    ]

    operations = [
        migrations.AddField(
            model_name="propertyconfidential",
            name="map_address",
            field=models.CharField(blank=True, default="", max_length=500),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="map_notes",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="map_updated_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="postal_code",
            field=models.CharField(blank=True, default="", max_length=32),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="registry_section",
            field=models.CharField(blank=True, default="", max_length=160),
        ),
        migrations.CreateModel(
            name="ConfidentialMapShareLink",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("token_hash", models.CharField(db_index=True, max_length=64, unique=True)),
                ("token_encrypted", models.TextField(blank=True, default="")),
                (
                    "access_mode",
                    models.CharField(
                        choices=[
                            ("authorized_admin", "فقط مدیران مجاز"),
                            ("passcode_protected", "لینک رمزدار با کد دسترسی"),
                        ],
                        default="authorized_admin",
                        max_length=32,
                    ),
                ),
                ("passcode_hash", models.CharField(blank=True, default="", max_length=255)),
                ("label", models.CharField(blank=True, default="", max_length=140)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("expires_at", models.DateTimeField(blank=True, null=True)),
                ("view_count", models.PositiveIntegerField(default=0)),
                ("last_accessed_at", models.DateTimeField(blank=True, null=True)),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("created_by_name", models.CharField(blank=True, default="", max_length=120)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="confidential_map_shares",
                        to="accounts.adminuser",
                    ),
                ),
                (
                    "property",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="confidential_map_shares",
                        to="properties.property",
                    ),
                ),
            ],
            options={
                "verbose_name": "لینک اشتراک نقشه محرمانه",
                "verbose_name_plural": "لینک های اشتراک نقشه محرمانه",
                "db_table": "kashaneh_confidential_map_shares",
                "ordering": ["-created_at"],
            },
        ),
    ]
