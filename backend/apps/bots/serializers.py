"""Serializers for bot channel configuration, publication jobs, and internal command gateway."""
from __future__ import annotations

from dataclasses import asdict

from rest_framework import serializers

from config.central_config import load_central_config
from config.env import is_placeholder_value

from .adapters import PLATFORM_CAPABILITIES
from .models import BotChannelConfig, PublicationJob
from .status_service import evaluate_config_model


class BotChannelConfigSerializer(serializers.ModelSerializer):
    connection_status = serializers.SerializerMethodField()
    status_reason = serializers.SerializerMethodField()
    env_enabled = serializers.SerializerMethodField()
    token_configured = serializers.SerializerMethodField()
    has_token = serializers.SerializerMethodField()
    token_masked = serializers.SerializerMethodField()
    credential_source = serializers.SerializerMethodField()
    env_token_configured = serializers.SerializerMethodField()
    polling_active = serializers.SerializerMethodField()
    capabilities = serializers.SerializerMethodField()
    telethon = serializers.SerializerMethodField()
    add_to_channel_guide = serializers.SerializerMethodField()
    bot_token = serializers.CharField(
        max_length=256, required=False, allow_blank=True, write_only=True
    )
    clear_bot_token = serializers.BooleanField(required=False, default=False, write_only=True)

    class Meta:
        model = BotChannelConfig
        fields = (
            "id",
            "platform",
            "name",
            "enabled",
            "env_enabled",
            "connection_status",
            "status_reason",
            "destination",
            "secondary_destination",
            "auto_share_featured",
            "notify_on_price_change",
            "include_price_in_caption",
            "allowed_admin_ids",
            "commands_config",
            "last_published_at",
            "last_report",
            "token_configured",
            "has_token",
            "token_masked",
            "credential_source",
            "env_token_configured",
            "polling_active",
            "bot_username",
            "last_heartbeat_at",
            "last_successful_api_at",
            "last_message_received_at",
            "last_message_replied_at",
            "last_error_at",
            "last_error_message",
            "capabilities",
            "telethon",
            "add_to_channel_enabled",
            "connected_channels",
            "add_to_channel_guide",
            "bot_token",
            "clear_bot_token",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "platform",
            "connection_status",
            "status_reason",
            "env_enabled",
            "token_configured",
            "has_token",
            "token_masked",
            "credential_source",
            "env_token_configured",
            "polling_active",
            "bot_username",
            "last_published_at",
            "last_report",
            "last_heartbeat_at",
            "last_successful_api_at",
            "last_message_received_at",
            "last_message_replied_at",
            "last_error_at",
            "last_error_message",
            "telethon",
            "connected_channels",
            "add_to_channel_guide",
            "updated_at",
        )

    def validate_bot_token(self, value: str) -> str:
        clean = str(value or "").strip()
        if not clean:
            return ""
        if is_placeholder_value(clean):
            raise serializers.ValidationError("توکن نمونه قابل ثبت نیست؛ لطفا توکن واقعی ربات را وارد کنید.")
        if any(ch.isspace() for ch in clean) or len(clean) < 12:
            raise serializers.ValidationError("فرمت توکن ربات معتبر نیست (حداقل ۱۲ کاراکتر بدون فاصله).")
        platform = str(getattr(self.instance, "platform", "") or "")
        if platform == BotChannelConfig.Platform.TELEGRAM and ":" not in clean:
            raise serializers.ValidationError("فرمت توکن ربات تلگرام نامعتبر است (باید شامل کاراکتر «:» باشد).")
        return clean

    def validate_allowed_admin_ids(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("شناسه مدیران مجاز باید در قالب آرایه ارسال شود.")
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in value:
            s = str(item or "").strip()
            if not s or s in seen:
                continue
            seen.add(s)
            cleaned.append(s[:64])
        return cleaned

    def update(self, instance: BotChannelConfig, validated_data: dict) -> BotChannelConfig:
        from .proxy_manager import encrypt_proxy_password

        new_bot_token = str(validated_data.pop("bot_token", "") or "").strip()
        clear_bot_token = bool(validated_data.pop("clear_bot_token", False))
        token_changed = False

        if instance.platform in (
            BotChannelConfig.Platform.TELEGRAM,
            BotChannelConfig.Platform.RUBIKA,
        ):
            if clear_bot_token:
                if instance.bot_token_encrypted:
                    token_changed = True
                instance.bot_token_encrypted = ""
                setattr(instance, "_token_audit_flag", "cleared_bot_token")
            elif new_bot_token:
                encrypted = encrypt_proxy_password(new_bot_token)
                if encrypted != instance.bot_token_encrypted:
                    token_changed = True
                instance.bot_token_encrypted = encrypted
                setattr(instance, "_token_audit_flag", "updated_bot_token")

        if token_changed:
            instance.last_error_message = ""
            instance.update_offset = ""
            instance.bot_username = ""
            instance.last_successful_api_at = None
            instance.polling_active = False
            instance.connection_status = BotChannelConfig.ConnectionStatus.DISCONNECTED

        return super().update(instance, validated_data)

    def _get_eval(self, obj: BotChannelConfig) -> dict:
        cache = getattr(obj, "_evaluated_runtime_status", None)
        if cache is None:
            cfg = load_central_config()
            p_cfg = getattr(cfg, obj.platform, None)
            if p_cfg is not None:
                effective_ttl = max(
                    cfg.bot_heartbeat_ttl_seconds,
                    cfg.bot_long_poll_timeout_seconds * 2 + 15,
                )
                cache = evaluate_config_model(
                    obj,
                    p_cfg,
                    heartbeat_ttl_seconds=effective_ttl,
                )
            else:
                cache = {
                    "connection_status": "disconnected",
                    "status_reason": "پیکربندی پلتفرم در تنظیمات مرکزی یافت نشد.",
                    "token_configured": False,
                    "has_token": False,
                    "token_masked": "",
                    "credential_source": "none",
                    "env_token_configured": False,
                    "env_enabled": False,
                    "listener_active": False,
                }
            setattr(obj, "_evaluated_runtime_status", cache)
        return cache

    def get_connection_status(self, obj: BotChannelConfig) -> str:
        return str(self._get_eval(obj)["connection_status"])

    def get_status_reason(self, obj: BotChannelConfig) -> str:
        return str(self._get_eval(obj)["status_reason"])

    def get_env_enabled(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj)["env_enabled"])

    def get_token_configured(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj)["token_configured"])

    def get_has_token(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj).get("has_token"))

    def get_token_masked(self, obj: BotChannelConfig) -> str:
        return str(self._get_eval(obj).get("token_masked") or "")

    def get_credential_source(self, obj: BotChannelConfig) -> str:
        return str(self._get_eval(obj).get("credential_source") or "none")

    def get_env_token_configured(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj).get("env_token_configured"))

    def get_polling_active(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj)["listener_active"])

    def get_capabilities(self, obj: BotChannelConfig) -> dict:
        cap = PLATFORM_CAPABILITIES.get(obj.platform)
        return asdict(cap) if cap else {}

    def get_telethon(self, obj: BotChannelConfig) -> dict | None:
        if obj.platform != BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL:
            return None
        from .telethon_service import mask_telethon_config_for_admin

        cfg = load_central_config()
        telethon_cfg = getattr(obj, "telethon_config", None)
        return mask_telethon_config_for_admin(telethon_cfg, cfg.telegram_supplemental)

    def get_add_to_channel_guide(self, obj: BotChannelConfig) -> dict:
        from .services import build_add_to_channel_guide

        auth_mode = None
        if obj.platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL:
            t_cfg = getattr(obj, "telethon_config", None)
            auth_mode = getattr(t_cfg, "auth_mode", None) or "bot_token"
        return build_add_to_channel_guide(
            platform=obj.platform,
            bot_username=obj.bot_username,
            add_to_channel_enabled=bool(getattr(obj, "add_to_channel_enabled", True)),
            telethon_auth_mode=auth_mode,
        )


class TelethonCredentialsUpdateSerializer(serializers.Serializer):
    auth_mode = serializers.ChoiceField(choices=["bot_token", "user_session"], required=False)
    proxy_mode = serializers.ChoiceField(
        choices=["central", "mtproto_first", "direct"], required=False
    )
    api_id = serializers.CharField(max_length=32, required=False, allow_blank=True, write_only=True)
    api_hash = serializers.CharField(max_length=128, required=False, allow_blank=True, write_only=True)
    bot_token = serializers.CharField(max_length=256, required=False, allow_blank=True, write_only=True)
    session_string = serializers.CharField(
        max_length=2048, required=False, allow_blank=True, write_only=True
    )
    phone_number = serializers.CharField(
        max_length=32, required=False, allow_blank=True, write_only=True
    )
    session_name = serializers.CharField(max_length=80, required=False, allow_blank=False)
    device_model = serializers.CharField(max_length=80, required=False, allow_blank=False)
    system_version = serializers.CharField(max_length=60, required=False, allow_blank=False)
    app_version = serializers.CharField(max_length=40, required=False, allow_blank=False)
    use_large_media_upload = serializers.BooleanField(required=False)
    auto_reconnect = serializers.BooleanField(required=False)
    flood_sleep_threshold = serializers.IntegerField(min_value=0, max_value=300, required=False)
    clear_all_credentials = serializers.BooleanField(required=False, default=False)
    clear_bot_token = serializers.BooleanField(required=False, default=False)
    clear_session_string = serializers.BooleanField(required=False, default=False)
    clear_phone_number = serializers.BooleanField(required=False, default=False)


class PublicationJobSerializer(serializers.ModelSerializer):
    class Meta:
        model = PublicationJob
        fields = (
            "id",
            "property_id",
            "property_code_snapshot",
            "property_title_snapshot",
            "platform",
            "destination",
            "external_message_id",
            "status",
            "retry_count",
            "last_error",
            "is_active_post",
            "created_at",
            "updated_at",
        )


class BotPropertyActionSerializer(serializers.Serializer):
    property_id = serializers.UUIDField()
    destination = serializers.CharField(max_length=160, required=False, allow_blank=True)
    include_price = serializers.BooleanField(required=False, default=True)
    template_id = serializers.CharField(max_length=80, required=False, allow_blank=True)
    template_key = serializers.CharField(max_length=80, required=False, allow_blank=True)
    caption_override = serializers.CharField(max_length=4096, required=False, allow_blank=True)
    media_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, allow_empty=True, max_length=15
    )
    send_location = serializers.BooleanField(required=False, default=False)


class BotInternalCommandSerializer(serializers.Serializer):
    sender_id = serializers.CharField(max_length=120)
    command = serializers.CharField(max_length=64)
    query_text = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")


class ExternalServiceProfileSerializer(serializers.ModelSerializer):
    active_proxy_id = serializers.UUIDField(source="active_proxy.id", read_only=True, allow_null=True)
    active_proxy_name = serializers.SerializerMethodField()

    class Meta:
        from .models import ExternalServiceProfile

        model = ExternalServiceProfile
        fields = (
            "id",
            "service_key",
            "display_name",
            "category",
            "is_managed",
            "proxy_enabled",
            "auto_failover_enabled",
            "fallback_to_direct",
            "max_failover_attempts",
            "cooldown_seconds",
            "active_proxy_id",
            "active_proxy_name",
            "last_failover_at",
            "last_health_check_at",
            "last_error_message",
            "extra_config",
            "updated_at",
        )
        read_only_fields = fields

    def get_active_proxy_name(self, obj) -> str | None:
        return obj.active_proxy.name if getattr(obj, "active_proxy", None) else None


class TelegramProxyEndpointSerializer(serializers.ModelSerializer):
    username_masked = serializers.SerializerMethodField()
    has_credentials = serializers.SerializerMethodField()
    has_secret = serializers.SerializerMethodField()
    secret_masked = serializers.SerializerMethodField()
    bot_api_supported = serializers.SerializerMethodField()
    in_cooldown = serializers.SerializerMethodField()

    class Meta:
        from .models import TelegramProxyEndpoint

        model = TelegramProxyEndpoint
        fields = (
            "id",
            "name",
            "protocol",
            "host",
            "port",
            "username_masked",
            "has_credentials",
            "has_secret",
            "secret_masked",
            "bot_api_supported",
            "priority",
            "is_enabled",
            "is_default",
            "is_active",
            "health_status",
            "last_latency_ms",
            "last_checked_at",
            "last_error_message",
            "consecutive_failures",
            "cooldown_until",
            "in_cooldown",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_username_masked(self, obj) -> str:
        from .proxy_manager import mask_username

        if str(obj.protocol).lower() == "mtproto":
            return ""
        return mask_username(obj.username)

    def get_has_credentials(self, obj) -> bool:
        if str(obj.protocol).lower() == "mtproto":
            return False
        return bool(obj.username or obj.password_encrypted)

    def get_has_secret(self, obj) -> bool:
        return str(obj.protocol).lower() == "mtproto" and bool(obj.password_encrypted)

    def get_secret_masked(self, obj) -> str:
        from .proxy_manager import decrypt_proxy_password, mask_secret

        if str(obj.protocol).lower() != "mtproto" or not obj.password_encrypted:
            return ""
        return mask_secret(decrypt_proxy_password(obj.password_encrypted))

    def get_bot_api_supported(self, obj) -> bool:
        return str(obj.protocol).lower() != "mtproto"

    def get_in_cooldown(self, obj) -> bool:
        from django.utils import timezone

        return bool(obj.cooldown_until and obj.cooldown_until > timezone.now())


class TelegramProxyWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    protocol = serializers.CharField(max_length=24)
    host = serializers.CharField(max_length=255)
    port = serializers.IntegerField(min_value=1, max_value=65535)
    username = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    password = serializers.CharField(
        max_length=256, required=False, allow_blank=True, write_only=True, default=""
    )
    secret = serializers.CharField(
        max_length=256, required=False, allow_blank=True, write_only=True, default=""
    )
    clear_credentials = serializers.BooleanField(required=False, default=False)
    priority = serializers.IntegerField(min_value=1, max_value=999, required=False, default=10)
    is_enabled = serializers.BooleanField(required=False, default=True)
    is_default = serializers.BooleanField(required=False, default=False)
    activate_after_test = serializers.BooleanField(required=False, default=False)


class TelegramProxyDraftTestSerializer(serializers.Serializer):
    protocol = serializers.CharField(max_length=24)
    host = serializers.CharField(max_length=255)
    port = serializers.IntegerField(min_value=1, max_value=65535)
    username = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    password = serializers.CharField(
        max_length=256, required=False, allow_blank=True, write_only=True, default=""
    )
    proxy_id = serializers.UUIDField(required=False, allow_null=True)


class TelegramProxyConfigUpdateSerializer(serializers.Serializer):
    proxy_enabled = serializers.BooleanField(required=False)
    auto_failover_enabled = serializers.BooleanField(required=False)
    fallback_to_direct = serializers.BooleanField(required=False)
    max_failover_attempts = serializers.IntegerField(min_value=1, max_value=5, required=False)
    cooldown_seconds = serializers.IntegerField(min_value=15, max_value=300, required=False)
    active_proxy_id = serializers.UUIDField(required=False, allow_null=True)

