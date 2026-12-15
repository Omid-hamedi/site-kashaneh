# Generated migration for AnnouncementMessage and AdTemplate soft-delete recycle bin metadata
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0009_site_settings_url_favicon_and_ad_media_rules"),
    ]

    operations = [
        migrations.AddField(
            model_name="announcementmessage",
            name="is_deleted",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="announcementmessage",
            name="deleted_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(
            model_name="announcementmessage",
            name="deleted_by_username",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="announcementmessage",
            name="delete_reason",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="announcementmessage",
            name="previous_state_snapshot",
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="is_deleted",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="deleted_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="deleted_by_username",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="delete_reason",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="previous_state_snapshot",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
