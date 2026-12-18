"""Telegram and Rubika bot configuration and publication job models."""
from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.models import UUIDTimeStampedModel


class BotChannelConfig(UUIDTimeStampedModel):
    class Platform(models.TextChoices):
        TELEGRAM = "telegram", "تلگرام"
        RUBIKA = "rubika", "روبیکا"
        TELEGRAM_SUPPLEMENTAL = "telegram_supplemental", "تلگرام مکمل (Telethon)"

    class ConnectionStatus(models.TextChoices):
        CONNECTED = "connected", "متصل"
        CONNECTING = "connecting", "در حال اتصال"
        DISCONNECTED = "disconnected", "قطع شده"
        ERROR = "error", "خطا"
        PENDING_CONFIG = "pending_config", "در انتظار پیکربندی"

    platform = models.CharField(max_length=32, choices=Platform.choices, unique=True)
    name = models.CharField(max_length=80)
    enabled = models.BooleanField(default=False)
    connection_status = models.CharField(
        max_length=24, choices=ConnectionStatus.choices, default=ConnectionStatus.DISCONNECTED
    )
    bot_token_encrypted = models.TextField(blank=True)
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
    add_to_channel_enabled = models.BooleanField(default=True)
    connected_channels = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "kashaneh_bot_channel_configs"


class TelethonAccountConfig(UUIDTimeStampedModel):
    """Encrypted, isolated Telethon (MTProto) credentials and runtime policy for supplemental Telegram bot."""

    class AuthMode(models.TextChoices):
        BOT_TOKEN = "bot_token", "ربات Telethon (Bot Token)"
        USER_SESSION = "user_session", "نشست کاربری (StringSession)"

    class ProxyMode(models.TextChoices):
        CENTRAL = "central", "استفاده از پروکسی مرکزی"
        MTPROTO_FIRST = "mtproto_first", "اولویت MTProto و سپس پروکسی مرکزی"
        DIRECT = "direct", "اتصال مستقیم بدون پروکسی"

    channel = models.OneToOneField(
        BotChannelConfig,
        on_delete=models.CASCADE,
        related_name="telethon_config",
    )
    auth_mode = models.CharField(
        max_length=24, choices=AuthMode.choices, default=AuthMode.BOT_TOKEN
    )
    proxy_mode = models.CharField(
        max_length=24, choices=ProxyMode.choices, default=ProxyMode.CENTRAL
    )
    api_id_encrypted = models.TextField(blank=True)
    api_hash_encrypted = models.TextField(blank=True)
    session_string_encrypted = models.TextField(blank=True)
    bot_token_encrypted = models.TextField(blank=True)
    phone_number_encrypted = models.TextField(blank=True)
    session_name = models.CharField(max_length=120, default="kashaneh_telegram_supplemental")
    device_model = models.CharField(max_length=80, default="Kashaneh MTProto Server")
    system_version = models.CharField(max_length=80, default="Linux")
    app_version = models.CharField(max_length=40, default="7.0.0")
    use_large_media_upload = models.BooleanField(default=True)
    auto_reconnect = models.BooleanField(default=True)
    flood_sleep_threshold = models.PositiveSmallIntegerField(default=60)
    last_dc_id = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_telethon_account_configs"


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
    platform = models.CharField(max_length=32, choices=BotChannelConfig.Platform.choices)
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


class ExternalServiceProfile(UUIDTimeStampedModel):
    """Extensible registry and routing profile for outbound external service connections."""

    class ServiceKey(models.TextChoices):
        TELEGRAM = "telegram", "تلگرام (Bot API)"
        TELEGRAM_SUPPLEMENTAL = "telegram_supplemental", "تلگرام مکمل (Telethon MTProto)"
        AI_PROVIDERS = "ai_providers", "ارائه دهندگان هوش مصنوعی"
        MAPS = "maps", "سرویس نقشه و مسیریابی (OpenFreeMap)"
        OTHER_MESSENGERS = "other_messengers", "سایر پیام رسان ها"
        EXTERNAL_APIS = "external_apis", "سایر APIهای خارجی"

    service_key = models.CharField(max_length=32, unique=True, db_index=True)
    display_name = models.CharField(max_length=120)
    category = models.CharField(max_length=32, default="messenger")
    is_managed = models.BooleanField(default=False)
    proxy_enabled = models.BooleanField(default=False)
    auto_failover_enabled = models.BooleanField(default=True)
    fallback_to_direct = models.BooleanField(default=False)
    max_failover_attempts = models.PositiveSmallIntegerField(default=3)
    cooldown_seconds = models.PositiveSmallIntegerField(default=90)
    active_proxy = models.ForeignKey(
        "TelegramProxyEndpoint",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="active_for_services",
    )
    last_failover_at = models.DateTimeField(null=True, blank=True)
    last_health_check_at = models.DateTimeField(null=True, blank=True)
    last_error_message = models.TextField(blank=True)
    extra_config = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_external_service_profiles"
        ordering = ["service_key"]


class TelegramProxyEndpoint(UUIDTimeStampedModel):
    """Configured proxy endpoint for Telegram Bot API traffic with encrypted credentials and health tracking."""

    class Protocol(models.TextChoices):
        SOCKS5 = "socks5", "SOCKS5"
        SOCKS5H = "socks5h", "SOCKS5 (DNS از طریق پروکسی)"
        HTTP = "http", "HTTP Proxy"
        HTTPS = "https", "HTTPS Proxy"
        MTPROTO = "mtproto", "MTProto (قابل استفاده در تلگرام مکمل Telethon)"

    class HealthStatus(models.TextChoices):
        UNKNOWN = "unknown", "بررسی نشده"
        HEALTHY = "healthy", "سالم و متصل"
        UNHEALTHY = "unhealthy", "ناموفق / قطع"
        DISABLED = "disabled", "غیرفعال"

    service = models.ForeignKey(
        ExternalServiceProfile,
        on_delete=models.CASCADE,
        related_name="proxies",
    )
    name = models.CharField(max_length=120)
    protocol = models.CharField(
        max_length=16, choices=Protocol.choices, default=Protocol.SOCKS5
    )
    host = models.CharField(max_length=255)
    port = models.PositiveIntegerField()
    username = models.CharField(max_length=120, blank=True)
    password_encrypted = models.TextField(blank=True)
    priority = models.PositiveSmallIntegerField(default=10)
    is_enabled = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=False)
    health_status = models.CharField(
        max_length=16, choices=HealthStatus.choices, default=HealthStatus.UNKNOWN
    )
    last_latency_ms = models.PositiveIntegerField(null=True, blank=True)
    last_checked_at = models.DateTimeField(null=True, blank=True)
    last_error_message = models.TextField(blank=True)
    consecutive_failures = models.PositiveSmallIntegerField(default=0)
    cooldown_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_telegram_proxy_endpoints"
        ordering = ["priority", "created_at"]
        indexes = [
            models.Index(fields=("service", "is_enabled", "priority")),
        ]

