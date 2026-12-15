"""Add public_site_url and favicon_url to SiteSettings plus media publishing rules on AdTemplate."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0008_seo_enhancements"),
    ]

    operations = [
        migrations.AddField(
            model_name="sitesettings",
            name="favicon_url",
            field=models.CharField(blank=True, default="", max_length=500),
        ),
        migrations.AddField(
            model_name="sitesettings",
            name="public_site_url",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="include_media",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="max_images",
            field=models.PositiveSmallIntegerField(default=5),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="include_video",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="media_order",
            field=models.CharField(default="primary_first", max_length=24),
        ),
    ]
