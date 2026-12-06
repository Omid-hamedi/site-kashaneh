"""Admin bot management views and secret-authenticated read-only bot command gateway."""
from __future__ import annotations

import hmac

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission
from apps.audit.models import AuditLog
from apps.properties.models import Property
from config.env import env_str, is_placeholder_value

from .adapters import get_capabilities_matrix
from .models import BotChannelConfig, PublicationJob
from .serializers import (
    BotChannelConfigSerializer,
    BotInternalCommandSerializer,
    BotPropertyActionSerializer,
    PublicationJobSerializer,
)
from .services import (
    check_bot_platform_connection,
    execute_bot_menu_command,
    preview_property_for_platform,
    publish_property_to_platform,
)


class AdminBotConfigListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def get(self, request):
        configs = BotChannelConfig.objects.all().order_by("platform")
        return Response(
            {
                "bots": BotChannelConfigSerializer(configs, many=True).data,
                "capabilities_matrix": get_capabilities_matrix(),
            }
        )


class AdminBotConfigDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def patch(self, request, platform: str):
        cfg = get_object_or_404(BotChannelConfig, platform=platform)
        serializer = BotChannelConfigSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=request.user.account.username,
            action=f"تغییر تنظیمات ربات {platform}",
            details=f"enabled={updated.enabled}; destination={updated.destination}",
        )
        return Response(BotChannelConfigSerializer(updated).data)

    def put(self, request, platform: str):
        return self.patch(request, platform)


class AdminBotConnectionCheckView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def post(self, request, platform: str):
        result = check_bot_platform_connection(
            platform=platform,
            actor_label=request.user.account.username,
        )
        cfg = get_object_or_404(BotChannelConfig, platform=platform)
        result["bot"] = BotChannelConfigSerializer(cfg).data
        return Response(result)


class AdminBotPreviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "properties")]

    def post(self, request, platform: str):
        serializer = BotPropertyActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = get_object_or_404(Property, id=serializer.validated_data["property_id"])
        return Response(
            preview_property_for_platform(
                prop=prop,
                platform=platform,
                include_price=serializer.validated_data["include_price"],
            )
        )


class AdminBotPublishView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "properties")]

    def post(self, request, platform: str):
        serializer = BotPropertyActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = get_object_or_404(Property, id=serializer.validated_data["property_id"])
        job = publish_property_to_platform(
            prop=prop,
            platform=platform,
            actor_label=request.user.account.username,
            destination_override=serializer.validated_data.get("destination"),
        )
        return Response(PublicationJobSerializer(job).data)


class AdminBotJobListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def get(self, request):
        qs = PublicationJob.objects.all()
        platform = (request.query_params.get("platform") or "").strip()
        job_status = (request.query_params.get("status") or "").strip()
        if platform:
            qs = qs.filter(platform=platform)
        if job_status:
            qs = qs.filter(status=job_status)
        return Response(PublicationJobSerializer(qs[:150], many=True).data)


class BotInternalCommandGatewayView(APIView):
    """
    Secret-authenticated internal gateway for bot runners (Telegram/Rubika).
    Strictly read-only listing lookup + contact/about info; NEVER stores leads or AI chats.
    """

    permission_classes = [AllowAny]

    def post(self, request, platform: str):
        expected_secret = env_str("BOTS_INTERNAL_SECRET", "")
        provided_secret = str(request.META.get("HTTP_X_KASHANEH_BOT_SECRET") or "")
        if is_placeholder_value(expected_secret) or not hmac.compare_digest(
            expected_secret, provided_secret
        ):
            raise PermissionDenied("کلید داخلی ارتباط ربات با هسته سامانه معتبر نیست.")

        serializer = BotInternalCommandSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        return Response(
            execute_bot_menu_command(
                platform=platform,
                sender_id=d["sender_id"],
                command=d["command"],
                query_text=d.get("query_text", ""),
            )
        )
