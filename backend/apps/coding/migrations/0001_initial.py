# Generated initial migration for apps.coding
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):
    initial = True

    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="PropertyPrefixConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("prefix", models.CharField(max_length=12, unique=True)),
                ("category_slug", models.CharField(max_length=40, unique=True)),
                ("title_fa", models.CharField(max_length=80)),
                ("digits_count", models.PositiveSmallIntegerField(default=4)),
                ("next_sequence", models.PositiveIntegerField(default=1001)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={"db_table": "kashaneh_property_prefix_configs", "verbose_name": "تنظیم پیشوند کد", "verbose_name_plural": "تنظیمات پیشوند کد"},
        ),
        migrations.CreateModel(
            name="PropertyCodeRegistry",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("code", models.CharField(db_index=True, max_length=32, unique=True)),
                ("prefix", models.CharField(db_index=True, max_length=12)),
                ("sequence_number", models.PositiveIntegerField()),
                ("property_id", models.UUIDField(blank=True, db_index=True, null=True)),
                ("property_title_snapshot", models.CharField(max_length=220)),
                ("allocated_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="allocated_property_codes", to="accounts.adminuser")),
                ("prefix_config", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="allocated_codes", to="coding.propertyprefixconfig")),
            ],
            options={"db_table": "kashaneh_property_code_registry", "verbose_name": "سابقه کد ملک", "verbose_name_plural": "سوابق کد ملک"},
        ),
        migrations.AddConstraint(
            model_name="propertyprefixconfig",
            constraint=models.CheckConstraint(condition=Q(digits_count__gte=3) & Q(digits_count__lte=8), name="chk_prefix_digits_range"),
        ),
        migrations.AddConstraint(
            model_name="propertyprefixconfig",
            constraint=models.CheckConstraint(condition=Q(next_sequence__gte=1), name="chk_prefix_next_seq_positive"),
        ),
        migrations.AddConstraint(
            model_name="propertycoderegistry",
            constraint=models.UniqueConstraint(fields=("prefix", "sequence_number"), name="uniq_prefix_sequence_code"),
        ),
    ]
