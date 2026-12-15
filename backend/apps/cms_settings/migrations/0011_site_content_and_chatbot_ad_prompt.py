from __future__ import annotations

import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0010_cms_soft_delete"),
    ]

    operations = [
        migrations.AddField(
            model_name="chatbotsettings",
            name="ad_prompt_master",
            field=models.TextField(
                default=(
                    "متن آگهی ملک را با لحن حرفه ای، خوانا و منظم بازنویسی کن. "
                    "تمام اعداد، قیمت ها، متراژ، تعداد اتاق، طبقه، کد ملک، آدرس محدوده و شماره تماس را دقیقا بدون تغییر یا حذف حفظ کن."
                )
            ),
        ),
        migrations.AddField(
            model_name="chatbotsettings",
            name="ad_prompt_emoji_level",
            field=models.CharField(default="balanced", max_length=16),
        ),
        migrations.AddField(
            model_name="chatbotsettings",
            name="ad_prompt_paragraph_style",
            field=models.CharField(default="balanced", max_length=16),
        ),
        migrations.AddField(
            model_name="chatbotsettings",
            name="ad_prompt_tone_style",
            field=models.CharField(default="formal", max_length=24),
        ),
        migrations.AddField(
            model_name="chatbotsettings",
            name="ad_prompt_structure",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.CreateModel(
            name="FaqItem",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("category", models.CharField(default="عمومی", max_length=120)),
                ("question", models.CharField(max_length=320)),
                ("answer", models.TextField()),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=1)),
            ],
            options={
                "db_table": "kashaneh_faq_items",
                "ordering": ["sort_order", "created_at"],
            },
        ),
        migrations.CreateModel(
            name="LegalContentItem",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "doc_type",
                    models.CharField(
                        choices=[("privacy", "حریم خصوصی"), ("terms", "قوانین و مقررات")],
                        db_index=True,
                        max_length=16,
                    ),
                ),
                ("title", models.CharField(max_length=220)),
                ("summary", models.CharField(blank=True, default="", max_length=360)),
                ("content", models.TextField()),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=1)),
                ("version_label", models.CharField(blank=True, default="آذر ۱۴۰۴", max_length=80)),
            ],
            options={
                "db_table": "kashaneh_legal_content_items",
                "ordering": ["doc_type", "sort_order", "created_at"],
            },
        ),
    ]
