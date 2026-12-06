# Generated initial migration for apps.properties
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("locations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="PropertyCategory",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("slug", models.CharField(max_length=32, unique=True)),
                ("title_fa", models.CharField(max_length=80)),
                ("subtitle_fa", models.CharField(blank=True, max_length=160)),
                ("description_fa", models.TextField(blank=True)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={"db_table": "kashaneh_property_categories", "ordering": ["sort_order", "title_fa"], "verbose_name": "دسته ملک", "verbose_name_plural": "دسته های ملک"},
        ),
        migrations.CreateModel(
            name="DynamicFieldDefinition",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("key", models.CharField(max_length=64, unique=True)),
                ("label_fa", models.CharField(max_length=120)),
                ("field_type", models.CharField(choices=[("integer", "عددی"), ("boolean", "بله / خیر"), ("select", "گزینه ای"), ("text", "متنی")], max_length=16)),
                ("is_active", models.BooleanField(default=True)),
                ("is_filterable", models.BooleanField(default=False)),
                ("is_public", models.BooleanField(default=True)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
                ("categories", models.ManyToManyField(blank=True, related_name="dynamic_fields", to="properties.propertycategory")),
            ],
            options={"db_table": "kashaneh_dynamic_field_definitions", "ordering": ["sort_order", "key"]},
        ),
        migrations.CreateModel(
            name="DynamicFieldOption",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("value", models.CharField(max_length=80)),
                ("label_fa", models.CharField(max_length=120)),
                ("is_active", models.BooleanField(default=True)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
                ("field", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="options", to="properties.dynamicfielddefinition")),
            ],
            options={"db_table": "kashaneh_dynamic_field_options", "ordering": ["sort_order", "label_fa"]},
        ),
        migrations.CreateModel(
            name="Property",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("code", models.CharField(db_index=True, max_length=32, unique=True)),
                ("prefix", models.CharField(db_index=True, max_length=12)),
                ("slug", models.SlugField(allow_unicode=True, max_length=180, unique=True)),
                ("title", models.CharField(max_length=220)),
                ("deal_type", models.CharField(choices=[("sale", "خرید"), ("presale", "پیش خرید"), ("mortgage", "رهن کامل"), ("rent", "رهن و اجاره"), ("partnership", "مشارکت")], db_index=True, max_length=20)),
                ("status", models.CharField(choices=[("active", "فعال"), ("inactive", "غیرفعال"), ("sold", "فروخته شده"), ("rented", "اجاره رفته"), ("archived", "آرشیوشده"), ("pending_deletion", "در انتظار حذف")], db_index=True, default="active", max_length=24)),
                ("previous_publish_status", models.CharField(blank=True, max_length=24)),
                ("is_featured", models.BooleanField(db_index=True, default=False)),
                ("price", models.BigIntegerField(default=0)),
                ("deposit", models.BigIntegerField(default=0)),
                ("monthly_rent", models.BigIntegerField(default=0)),
                ("price_per_meter", models.BigIntegerField(default=0)),
                ("partnership_terms", models.JSONField(blank=True, default=dict)),
                ("area", models.PositiveIntegerField(blank=True, null=True)),
                ("land_area", models.PositiveIntegerField(blank=True, null=True)),
                ("public_location_label", models.CharField(max_length=220)),
                ("approx_lat", models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True)),
                ("approx_lng", models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True)),
                ("description", models.TextField(blank=True)),
                ("views_count", models.PositiveIntegerField(default=0)),
                ("expires_at", models.DateField(blank=True, null=True)),
                ("pending_deletion_at", models.DateTimeField(blank=True, null=True)),
                ("scheduled_purge_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("assignee_admin", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="assigned_properties", to="accounts.adminuser")),
                ("category", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="properties", to="properties.propertycategory")),
                ("city", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="properties", to="locations.city")),
                ("created_by_admin", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_properties", to="accounts.adminuser")),
                ("district", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="properties", to="locations.district")),
            ],
            options={
                "db_table": "kashaneh_properties",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=("status", "is_featured", "-created_at"), name="kashaneh_pr_status_f1d2a1_idx"),
                    models.Index(fields=("category", "deal_type", "status"), name="kashaneh_pr_categor_a5a2c3_idx"),
                    models.Index(fields=("city", "district", "status"), name="kashaneh_pr_city_id_98e1b4_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="PropertyConfidential",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("owner_name", models.CharField(max_length=140)),
                ("owner_phone", models.CharField(max_length=32)),
                ("exact_address", models.TextField()),
                ("alley_plaque", models.CharField(blank=True, max_length=160)),
                ("exact_lat", models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True)),
                ("exact_lng", models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True)),
                ("internal_notes", models.TextField(blank=True)),
                ("property", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="confidential", to="properties.property")),
            ],
            options={"db_table": "kashaneh_property_confidential", "verbose_name": "اطلاعات محرمانه ملک", "verbose_name_plural": "اطلاعات محرمانه املاک"},
        ),
        migrations.CreateModel(
            name="PropertyNegotiationLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("summary", models.TextField()),
                ("recorded_at_label", models.CharField(blank=True, max_length=40)),
                ("actor_admin", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="accounts.adminuser")),
                ("confidential", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="negotiations", to="properties.propertyconfidential")),
            ],
            options={"db_table": "kashaneh_property_negotiations", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="PropertyDynamicValue",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("value_int", models.IntegerField(blank=True, null=True)),
                ("value_bool", models.BooleanField(blank=True, null=True)),
                ("value_text", models.TextField(blank=True)),
                ("field", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="property_values", to="properties.dynamicfielddefinition")),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="dynamic_values", to="properties.property")),
                ("selected_option", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, to="properties.dynamicfieldoption")),
            ],
            options={"db_table": "kashaneh_property_dynamic_values"},
        ),
        migrations.CreateModel(
            name="PropertyPriceHistory",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("previous_price", models.BigIntegerField(default=0)),
                ("new_price", models.BigIntegerField(default=0)),
                ("previous_deposit", models.BigIntegerField(default=0)),
                ("new_deposit", models.BigIntegerField(default=0)),
                ("previous_monthly_rent", models.BigIntegerField(default=0)),
                ("new_monthly_rent", models.BigIntegerField(default=0)),
                ("note", models.CharField(blank=True, max_length=255)),
                ("changed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="accounts.adminuser")),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="price_history", to="properties.property")),
            ],
            options={"db_table": "kashaneh_property_price_history", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="PropertyStatusHistory",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("previous_status", models.CharField(max_length=24)),
                ("new_status", models.CharField(max_length=24)),
                ("reason", models.CharField(blank=True, max_length=255)),
                ("changed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="accounts.adminuser")),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="status_history", to="properties.property")),
            ],
            options={"db_table": "kashaneh_property_status_history", "ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="dynamicfieldoption",
            constraint=models.UniqueConstraint(fields=("field", "value"), name="uniq_dynamic_option_value"),
        ),
        migrations.AddConstraint(
            model_name="property",
            constraint=models.CheckConstraint(condition=Q(price__gte=0), name="chk_prop_price_nonneg"),
        ),
        migrations.AddConstraint(
            model_name="property",
            constraint=models.CheckConstraint(condition=Q(deposit__gte=0), name="chk_prop_deposit_nonneg"),
        ),
        migrations.AddConstraint(
            model_name="property",
            constraint=models.CheckConstraint(condition=Q(monthly_rent__gte=0), name="chk_prop_monthly_rent_nonneg"),
        ),
        migrations.AddConstraint(
            model_name="property",
            constraint=models.CheckConstraint(condition=Q(price_per_meter__gte=0), name="chk_prop_ppm_nonneg"),
        ),
        migrations.AddConstraint(
            model_name="propertydynamicvalue",
            constraint=models.UniqueConstraint(fields=("property", "field"), name="uniq_property_dynamic_field"),
        ),
    ]
