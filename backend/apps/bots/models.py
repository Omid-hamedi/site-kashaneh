"""Telegram and Rubika bot configuration and publication job models."""
from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.models import UUIDTimeStampedModel


class BotChannelConfig(UUIDTimeStampedModel):
    class Platform(models.TextChoices):
        TELEGRAM = "telegram", "تلگرام"
        RUBIKA = "rubika", "روبیکا"

    class ConnectionStatus(models.TextChoices):
        CONNECTED = "connected", "متصل"
        CONNECTING = "connecting", "در حال اتصال"
        DISCONNECTED = "disconnected", "قطع شده"
        ERROR = "error", "خطا"
        PENDING_CONFIG = "pending_config", "در انتظار پیکربندی"

    platform = models.CharField(max_length=16, choices=Platform.choices, unique=True)
    name = models.CharField(max_length=80)
    enabled = models.BooleanField(default=False)
    connection_status = models.CharField(
        max_length=24, choices=ConnectionStatus.choices, default=ConnectionStatus.DISCONNECTED
    )
    destination = models.CharField(max_length=160, blank=True)
    secondary_destination = models.CharField(max_length=160, blank=True)
    auto_share_featured = models.BooleanField(default=False)
    notify_on_price_change = models.BooleanField(default=False)
    include_price_in_caption = models.BooleanField(default=True)
    allowed_admin_ids = models.JSONField(default=list, blank=True)
    commands_config = models.JSONField(default=list, blank=True)
    last_published_at = models.DateTimeField(null=True, blank=True)
    last_report = models.TextField(blank=True)
    polling_active = models.BooleanField(default=False)
    worker_instance_id = models.CharField(max_length=120, blank=True)
    bot_username = models.CharField(max_length=120, blank=True)
    last_heartbeat_at = models.DateTimeField(null=True, blank=True)
    last_successful_api_at = models.DateTimeField(null=True, blank=True)
    last_message_received_at = models.DateTimeField(null=True, blank=True)
    last_message_replied_at = models.DateTimeField(null=True, blank=True)
    last_error_at = models.DateTimeField(null=True, blank=True)
    last_error_message = models.TextField(blank=True)
    update_offset = models.CharField(max_length=120, blank=True)

    class Meta:
        db_table = "kashaneh_bot_channel_configs"


class PublicationJob(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        QUEUED = "queued", "در صف ارسال"
        SENDING = "sending", "در حال ارسال"
        SUCCESS = "success", "منتشر شده"
        FAILED = "failed", "خطا در ارسال"
        PENDING_DELETE = "pending_delete", "در انتظار حذف پیام"
        DELETED = "deleted", "پیام حذف شد"
        DELETE_FAILED = "delete_failed", "خطا در حذف پیام"

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="publication_jobs",
    )
    property_code_snapshot = models.CharField(max_length=32, db_index=True)
    property_title_snapshot = models.CharField(max_length=220)
    platform = models.CharField(max_length=16, choices=BotChannelConfig.Platform.choices)
    destination = models.CharField(max_length=160)
    external_message_id = models.CharField(max_length=160, blank=True)
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.QUEUED, db_index=True
    )
    retry_count = models.PositiveSmallIntegerField(default=0)
    last_error = models.TextField(blank=True)
    is_active_post = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_publication_jobs"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("property", "platform", "destination"),
                condition=Q(is_active_post=True) & Q(property__isnull=False),
                name="uniq_active_bot_post_per_dest",
            ),
        ]
