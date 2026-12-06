# Generated migration for AndroidAppSettings in apps.cms_settings
from __future__ import annotations

import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="AndroidAppSettings",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("app_title", models.CharField(default="اپلیکیشن املاک کاشانه", max_length=120)),
                ("version_name", models.CharField(blank=True, max_length=32)),
                ("version_code", models.PositiveIntegerField(default=1)),
                ("release_notes", models.TextField(blank=True)),
                ("file_size_label", models.CharField(blank=True, max_length=40)),
                ("sha256_checksum", models.CharField(blank=True, max_length=64)),
                ("direct_download_enabled", models.BooleanField(default=False)),
                ("apk_download_url", models.CharField(blank=True, max_length=500)),
                ("bazaar_download_enabled", models.BooleanField(default=False)),
                ("bazaar_url", models.CharField(blank=True, max_length=500)),
                ("modal_open_count", models.PositiveIntegerField(default=0)),
                ("direct_download_clicks", models.PositiveIntegerField(default=0)),
                ("bazaar_redirect_clicks", models.PositiveIntegerField(default=0)),
            ],
            options={"db_table": "kashaneh_android_app_settings"},
        ),
    ]
