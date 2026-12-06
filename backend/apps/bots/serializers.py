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
    polling_active = serializers.SerializerMethodField()
    capabilities = serializers.SerializerMethodField()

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
            "polling_active",
            "bot_username",
            "last_heartbeat_at",
            "last_successful_api_at",
            "last_message_received_at",
            "last_message_replied_at",
            "last_error_at",
            "last_error_message",
            "capabilities",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "platform",
            "connection_status",
            "status_reason",
            "env_enabled",
            "token_configured",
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
            "updated_at",
        )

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
        cfg = load_central_config()
        p_cfg = getattr(cfg, obj.platform, None)
        return bool(p_cfg and not is_placeholder_value(p_cfg.token_or_secret))

    def get_polling_active(self, obj: BotChannelConfig) -> bool:
        return bool(self._get_eval(obj)["listener_active"])

    def get_capabilities(self, obj: BotChannelConfig) -> dict:
        cap = PLATFORM_CAPABILITIES.get(obj.platform)
        return asdict(cap) if cap else {}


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


class BotInternalCommandSerializer(serializers.Serializer):
    sender_id = serializers.CharField(max_length=120)
    command = serializers.CharField(max_length=64)
    query_text = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")
