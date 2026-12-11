# Generated migration for coding structure extensions, templates, and safe deletion FK
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):
    dependencies = [("coding", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="PropertyCodingTemplate",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("key", models.CharField(max_length=64, unique=True)),
                ("name", models.CharField(max_length=120, unique=True)),
                ("description", models.TextField(blank=True)),
                ("prefix_suggestion", models.CharField(blank=True, default="OFC", max_length=12)),
                ("category_slug", models.CharField(blank=True, default="", max_length=40)),
                ("title_suggestion", models.CharField(blank=True, default="", max_length=80)),
                ("separator", models.CharField(blank=True, default="-", max_length=4)),
                ("pattern", models.CharField(default="{PREFIX}{SEP}{SEQ}", max_length=80)),
                ("digits_count", models.PositiveSmallIntegerField(default=4)),
                ("start_sequence", models.PositiveIntegerField(default=1001)),
                ("suffix", models.CharField(blank=True, default="", max_length=16)),
                ("include_year", models.BooleanField(default=False)),
                ("is_system_default", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={
                "db_table": "kashaneh_property_coding_templates",
                "verbose_name": "قالب کدگذاری ملک",
                "verbose_name_plural": "قالب های کدگذاری ملک",
                "ordering": ["-is_system_default", "created_at"],
            },
        ),
        migrations.AddConstraint(
            model_name="propertycodingtemplate",
            constraint=models.CheckConstraint(
                condition=Q(digits_count__gte=3) & Q(digits_count__lte=8),
                name="chk_coding_tmpl_digits_range",
            ),
        ),
        migrations.AddConstraint(
            model_name="propertycodingtemplate",
            constraint=models.CheckConstraint(
                condition=Q(start_sequence__gte=1),
                name="chk_coding_tmpl_start_seq_positive",
            ),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="separator",
            field=models.CharField(blank=True, default="-", max_length=4),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="pattern",
            field=models.CharField(default="{PREFIX}{SEP}{SEQ}", max_length=80),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="suffix",
            field=models.CharField(blank=True, default="", max_length=16),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="include_year",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="description",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="template_id",
            field=models.UUIDField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="propertycoderegistry",
            name="prefix_config",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="allocated_codes",
                to="coding.propertyprefixconfig",
            ),
        ),
    ]
