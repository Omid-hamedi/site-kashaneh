# Generated migration for SiteSettings.brand_logo_url and ChatbotSuggestedQuestion
from __future__ import annotations

import uuid

from django.db import migrations, models


def seed_default_suggested_questions(apps, schema_editor):
    ChatbotSuggestedQuestion = apps.get_model("cms_settings", "ChatbotSuggestedQuestion")
    if ChatbotSuggestedQuestion.objects.exists():
        return
    defaults = [
        "چه آپارتمان های فعالی برای خرید در تبریز موجود است؟",
        "فایل های رهن و اجاره در ولیعصر یا رشدیه دارید؟",
        "تفاوت سند تک برگ، ششدانگ و قولنامه معتبر در معامله چیست؟",
        "چگونه آگهی فروش یا اجاره ملک خود را در کاشانه ثبت کنم؟",
        "محاسبه کمیسیون مشاور املاک در خرید و اجاره چگونه انجام می شود؟",
    ]
    for idx, text in enumerate(defaults, start=1):
        ChatbotSuggestedQuestion.objects.create(
            question_text=text,
            is_active=True,
            sort_order=idx,
        )


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0003_chatbot_settings")]

    operations = [
        migrations.AddField(
            model_name="sitesettings",
            name="brand_logo_url",
            field=models.CharField(blank=True, max_length=500),
        ),
        migrations.CreateModel(
            name="ChatbotSuggestedQuestion",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("question_text", models.CharField(max_length=280)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=1)),
            ],
            options={
                "db_table": "kashaneh_chatbot_suggested_questions",
                "ordering": ["sort_order", "created_at"],
            },
        ),
        migrations.RunPython(seed_default_suggested_questions, migrations.RunPython.noop),
    ]
