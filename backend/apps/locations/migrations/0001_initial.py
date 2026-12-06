# Generated initial migration for apps.locations
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Province",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=80, unique=True)),
                ("slug", models.SlugField(allow_unicode=True, max_length=80, unique=True)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={"db_table": "kashaneh_provinces", "verbose_name": "استان", "verbose_name_plural": "استان ها"},
        ),
        migrations.CreateModel(
            name="City",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=80)),
                ("slug", models.SlugField(allow_unicode=True, max_length=80)),
                ("is_default", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
                ("province", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="cities", to="locations.province")),
            ],
            options={"db_table": "kashaneh_cities", "verbose_name": "شهر", "verbose_name_plural": "شهرها"},
        ),
        migrations.CreateModel(
            name="District",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=120)),
                ("slug", models.SlugField(allow_unicode=True, max_length=120)),
                ("description", models.TextField(blank=True)),
                ("center_approx_lat", models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True)),
                ("center_approx_lng", models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True)),
                ("is_featured", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
                ("city", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="districts", to="locations.city")),
            ],
            options={"db_table": "kashaneh_districts", "verbose_name": "محله", "verbose_name_plural": "محله ها"},
        ),
        migrations.AddConstraint(
            model_name="city",
            constraint=models.UniqueConstraint(fields=("province", "name"), name="uniq_city_in_province"),
        ),
        migrations.AddConstraint(
            model_name="city",
            constraint=models.UniqueConstraint(fields=("province", "slug"), name="uniq_city_slug_in_province"),
        ),
        migrations.AddConstraint(
            model_name="district",
            constraint=models.UniqueConstraint(fields=("city", "name"), name="uniq_district_in_city"),
        ),
        migrations.AddConstraint(
            model_name="district",
            constraint=models.UniqueConstraint(fields=("city", "slug"), name="uniq_district_slug_in_city"),
        ),
    ]
