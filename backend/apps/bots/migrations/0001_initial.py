# Generated initial migration for apps.bots
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):
    initial = True

    dependencies = [("properties", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="BotChannelConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("platform", models.CharField(choices=[("telegram", "تلگرام"), ("whatsapp", "واتساپ"), ("rubika", "روبیکا")], max_length=16, unique=True)),
                ("name", models.CharField(max_length=80)),
                ("enabled", models.BooleanField(default=False)),
                ("connection_status", models.CharField(choices=[("connected", "متصل"), ("disconnected", "قطع شده"), ("error", "خطا"), ("pending_config", "در انتظار پیکربندی")], default="pending_config", max_length=24)),
                ("destination", models.CharField(blank=True, max_length=160)),
                ("secondary_destination", models.CharField(blank=True, max_length=160)),
                ("auto_share_featured", models.BooleanField(default=False)),
                ("notify_on_price_change", models.BooleanField(default=False)),
                ("include_price_in_caption", models.BooleanField(default=True)),
                ("allowed_admin_ids", models.JSONField(blank=True, default=list)),
                ("commands_config", models.JSONField(blank=True, default=list)),
                ("last_published_at", models.DateTimeField(blank=True, null=True)),
                ("last_report", models.TextField(blank=True)),
            ],
            options={"db_table": "kashaneh_bot_channel_configs"},
        ),
        migrations.CreateModel(
            name="PublicationJob",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("property_code_snapshot", models.CharField(db_index=True, max_length=32)),
                ("property_title_snapshot", models.CharField(max_length=220)),
                ("platform", models.CharField(choices=[("telegram", "تلگرام"), ("whatsapp", "واتساپ"), ("rubika", "روبیکا")], max_length=16)),
                ("destination", models.CharField(max_length=160)),
                ("external_message_id", models.CharField(blank=True, max_length=160)),
                ("status", models.CharField(choices=[("queued", "در صف ارسال"), ("sending", "در حال ارسال"), ("success", "منتشر شده"), ("failed", "خطا در ارسال"), ("pending_delete", "در انتظار حذف پیام"), ("deleted", "پیام حذف شد"), ("delete_failed", "خطا در حذف پیام")], db_index=True, default="queued", max_length=24)),
                ("retry_count", models.PositiveSmallIntegerField(default=0)),
                ("last_error", models.TextField(blank=True)),
                ("is_active_post", models.BooleanField(default=True)),
                ("property", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="publication_jobs", to="properties.property")),
            ],
            options={"db_table": "kashaneh_publication_jobs", "ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="publicationjob",
            constraint=models.UniqueConstraint(condition=Q(is_active_post=True) & Q(property__isnull=False), fields=("property", "platform", "destination"), name="uniq_active_bot_post_per_dest"),
        ),
    ]
