# Generated initial migration for apps.requests_flow
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("locations", "0001_initial"),
        ("properties", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="CustomerAdRequest",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("tracking_code", models.CharField(db_index=True, max_length=32, unique=True)),
                ("requester_name", models.CharField(max_length=140)),
                ("requester_phone", models.CharField(max_length=15)),
                ("deal_type", models.CharField(max_length=20)),
                ("district_name", models.CharField(blank=True, max_length=120)),
                ("area", models.PositiveIntegerField(blank=True, null=True)),
                ("proposed_price", models.BigIntegerField(default=0)),
                ("deposit", models.BigIntegerField(default=0)),
                ("monthly_rent", models.BigIntegerField(default=0)),
                ("year_built", models.PositiveSmallIntegerField(blank=True, null=True)),
                ("document_type_label", models.CharField(blank=True, max_length=80)),
                ("features", models.JSONField(blank=True, default=list)),
                ("additional_description", models.TextField(blank=True)),
                ("exact_address", models.TextField()),
                ("exact_lat", models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True)),
                ("exact_lng", models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True)),
                ("internal_notes", models.TextField(blank=True)),
                ("status", models.CharField(choices=[("pending_review", "در انتظار بررسی"), ("coordinating", "در حال هماهنگی"), ("needs_info", "نیازمند تکمیل اطلاعات"), ("approved", "تایید شده"), ("rejected", "رد شده"), ("converted", "تبدیل شده به آگهی")], db_index=True, default="pending_review", max_length=24)),
                ("status_reason_or_note", models.TextField(blank=True)),
                ("category", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="properties.propertycategory")),
                ("city", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="locations.city")),
                ("converted_property", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="source_requests", to="properties.property")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ad_requests", to="accounts.customeruser")),
            ],
            options={"db_table": "kashaneh_customer_ad_requests", "ordering": ["-created_at"]},
        ),
    ]
