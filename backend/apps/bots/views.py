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
        configs = BotChannelConfig.objects.select_related("telethon_config").all().order_by("platform")
        return Response(
            {
                "bots": BotChannelConfigSerializer(configs, many=True).data,
                "capabilities_matrix": get_capabilities_matrix(),
            }
        )


class AdminBotConfigDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def get(self, request, platform: str):
        cfg = get_object_or_404(
            BotChannelConfig.objects.select_related("telethon_config"), platform=platform
        )
        return Response(BotChannelConfigSerializer(cfg).data)

    def patch(self, request, platform: str):
        from .models import TelethonAccountConfig
        from .proxy_manager import encrypt_proxy_password
        from .serializers import TelethonCredentialsUpdateSerializer
        from .telethon_service import TelethonValidationError, validate_telethon_credentials_input

        cfg = get_object_or_404(
            BotChannelConfig.objects.select_related("telethon_config"), platform=platform
        )
        raw_data = request.data if isinstance(request.data, dict) else {}
        serializer = BotChannelConfigSerializer(cfg, data=raw_data, partial=True)
        serializer.is_valid(raise_exception=True)

        telethon_payload = raw_data.get("telethon")
        updated_secret_flags: list[str] = []
        if (
            platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL
            and isinstance(telethon_payload, dict)
        ):
            t_serializer = TelethonCredentialsUpdateSerializer(data=telethon_payload, partial=True)
            t_serializer.is_valid(raise_exception=True)
            td = t_serializer.validated_data
            telethon_cfg, _ = TelethonAccountConfig.objects.get_or_create(channel=cfg)

            try:
                checked = validate_telethon_credentials_input(
                    auth_mode=td.get("auth_mode", telethon_cfg.auth_mode),
                    proxy_mode=td.get("proxy_mode", telethon_cfg.proxy_mode),
                    api_id=td.get("api_id", ""),
                    api_hash=td.get("api_hash", ""),
                    bot_token=td.get("bot_token", ""),
                    session_string=td.get("session_string", ""),
                    phone_number=td.get("phone_number", ""),
                    flood_sleep_threshold=td.get(
                        "flood_sleep_threshold", telethon_cfg.flood_sleep_threshold
                    ),
                )
            except TelethonValidationError as exc:
                return Response(
                    {"detail": exc.message, "field": f"telethon.{exc.field}"},
                    status=400,
                )

            if "auth_mode" in td:
                telethon_cfg.auth_mode = checked["auth_mode"]
            if "proxy_mode" in td:
                telethon_cfg.proxy_mode = checked["proxy_mode"]
            if "session_name" in td:
                telethon_cfg.session_name = str(td["session_name"]).strip()
            if "device_model" in td:
                telethon_cfg.device_model = str(td["device_model"]).strip()
            if "system_version" in td:
                telethon_cfg.system_version = str(td["system_version"]).strip()
            if "app_version" in td:
                telethon_cfg.app_version = str(td["app_version"]).strip()
            if "use_large_media_upload" in td:
                telethon_cfg.use_large_media_upload = bool(td["use_large_media_upload"])
            if "auto_reconnect" in td:
                telethon_cfg.auto_reconnect = bool(td["auto_reconnect"])
            if "flood_sleep_threshold" in td:
                telethon_cfg.flood_sleep_threshold = checked["flood_sleep_threshold"]

            if td.get("clear_all_credentials"):
                telethon_cfg.api_id_encrypted = ""
                telethon_cfg.api_hash_encrypted = ""
                telethon_cfg.bot_token_encrypted = ""
                telethon_cfg.session_string_encrypted = ""
                telethon_cfg.phone_number_encrypted = ""
                updated_secret_flags.append("cleared_all")
            else:
                if td.get("clear_bot_token"):
                    telethon_cfg.bot_token_encrypted = ""
                    updated_secret_flags.append("cleared_bot_token")
                if td.get("clear_session_string"):
                    telethon_cfg.session_string_encrypted = ""
                    updated_secret_flags.append("cleared_session")
                if td.get("clear_phone_number"):
                    telethon_cfg.phone_number_encrypted = ""
                    updated_secret_flags.append("cleared_phone")

            if checked["api_id"]:
                telethon_cfg.api_id_encrypted = encrypt_proxy_password(checked["api_id"])
                updated_secret_flags.append("api_id")
            if checked["api_hash"]:
                telethon_cfg.api_hash_encrypted = encrypt_proxy_password(checked["api_hash"])
                updated_secret_flags.append("api_hash")
            if checked["bot_token"]:
                telethon_cfg.bot_token_encrypted = encrypt_proxy_password(checked["bot_token"])
                updated_secret_flags.append("bot_token")
            if checked["session_string"]:
                telethon_cfg.session_string_encrypted = encrypt_proxy_password(checked["session_string"])
                updated_secret_flags.append("session_string")
            if checked["phone_number"]:
                telethon_cfg.phone_number_encrypted = encrypt_proxy_password(checked["phone_number"])
                updated_secret_flags.append("phone_number")

            telethon_cfg.save()
            cfg.refresh_from_db()

        updated = serializer.save()
        token_flag = getattr(updated, "_token_audit_flag", "")
        if token_flag:
            updated_secret_flags.append(str(token_flag))
        if hasattr(updated, "_evaluated_runtime_status"):
            delattr(updated, "_evaluated_runtime_status")
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=request.user.account.username,
            action=f"تغییر تنظیمات ربات {platform}",
            details=(
                f"enabled={updated.enabled}; destination={updated.destination}; "
                f"credentials_updated={','.join(updated_secret_flags) or 'none'}"
            ),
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
        raw = request.data if isinstance(request.data, dict) else {}
        raw_media_ids = serializer.validated_data.get("media_ids")
        media_ids = [str(x) for x in raw_media_ids] if raw_media_ids is not None else None
        return Response(
            preview_property_for_platform(
                prop=prop,
                platform=platform,
                include_price=serializer.validated_data["include_price"],
                template_id=str(raw.get("template_id") or "").strip() or None,
                template_key=str(raw.get("template_key") or "").strip() or None,
                media_ids=media_ids,
            )
        )


class AdminBotPublishView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "properties")]

    def post(self, request, platform: str):
        serializer = BotPropertyActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = get_object_or_404(Property, id=serializer.validated_data["property_id"])
        raw = request.data if isinstance(request.data, dict) else {}
        raw_media_ids = serializer.validated_data.get("media_ids")
        media_ids = [str(x) for x in raw_media_ids] if raw_media_ids is not None else None
        job = publish_property_to_platform(
            prop=prop,
            platform=platform,
            actor_label=request.user.account.username,
            destination_override=serializer.validated_data.get("destination"),
            template_id=str(raw.get("template_id") or "").strip() or None,
            template_key=str(raw.get("template_key") or "").strip() or None,
            caption_override=str(raw.get("caption_override") or "").strip() or None,
            media_ids=media_ids,
            send_location=bool(serializer.validated_data.get("send_location", False)),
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


def _build_external_connections_overview_payload() -> dict:
    from config.central_config import load_central_config

    from .models import ExternalServiceProfile, TelegramProxyEndpoint
    from .proxy_manager import (
        MTPROTO_COMPATIBILITY_INFO,
        PROTOCOL_CAPABILITIES,
        TelegramProxyManager,
        select_failover_candidates,
    )
    from .serializers import ExternalServiceProfileSerializer, TelegramProxyEndpointSerializer

    profile = TelegramProxyManager.ensure_service_registry()
    services = ExternalServiceProfile.objects.select_related("active_proxy").order_by("-is_managed", "service_key")
    proxies = TelegramProxyEndpoint.objects.filter(service=profile).order_by("priority", "created_at")
    central = load_central_config()

    effective_mode = "direct"
    if profile.proxy_enabled:
        if profile.active_proxy and profile.active_proxy.is_enabled:
            effective_mode = "proxy"
        elif central.telegram_proxy.proxy_url:
            effective_mode = "env_proxy"
        else:
            effective_mode = "proxy_unassigned"

    recent_logs = AuditLog.objects.filter(module="bots").order_by("-created_at")[:20]
    recent_events = [
        {
            "id": str(log.id),
            "level": log.level,
            "actor_label": log.actor_label,
            "action": log.action,
            "details": log.details,
            "created_at": log.created_at.isoformat(),
        }
        for log in recent_logs
    ]

    standby_count = len(
        select_failover_candidates(
            list(proxies),
            exclude_ids={str(profile.active_proxy_id)} if profile.active_proxy_id else set(),
        )
    )

    return {
        "services": ExternalServiceProfileSerializer(services, many=True).data,
        "telegram_config": {
            "service_key": profile.service_key,
            "proxy_enabled": profile.proxy_enabled,
            "auto_failover_enabled": profile.auto_failover_enabled,
            "fallback_to_direct": profile.fallback_to_direct,
            "max_failover_attempts": profile.max_failover_attempts,
            "cooldown_seconds": profile.cooldown_seconds,
            "active_proxy_id": str(profile.active_proxy_id) if profile.active_proxy_id else None,
            "active_proxy_name": profile.active_proxy.name if profile.active_proxy else None,
            "last_failover_at": profile.last_failover_at.isoformat() if profile.last_failover_at else None,
            "last_health_check_at": (
                profile.last_health_check_at.isoformat() if profile.last_health_check_at else None
            ),
            "last_error_message": profile.last_error_message,
            "effective_mode": effective_mode,
            "allow_localhost_env": central.telegram_proxy.allow_localhost,
            "env_proxy_configured": bool(central.telegram_proxy.proxy_url),
            "standby_eligible_count": standby_count,
        },
        "telegram_proxies": TelegramProxyEndpointSerializer(proxies, many=True).data,
        "protocols": PROTOCOL_CAPABILITIES,
        "mtproto_support": MTPROTO_COMPATIBILITY_INFO,
        "recent_events": recent_events,
    }


class AdminExternalConnectionsOverviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def get(self, request):
        return Response(_build_external_connections_overview_payload())


class AdminTelegramProxyConfigView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def patch(self, request):
        from config.central_config import load_central_config

        from .models import TelegramProxyEndpoint
        from .proxy_manager import ProxyValidationError, TelegramProxyManager, select_failover_candidates
        from .serializers import TelegramProxyConfigUpdateSerializer

        serializer = TelegramProxyConfigUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        profile = TelegramProxyManager.ensure_service_registry()
        actor = request.user.account.username

        if "auto_failover_enabled" in d:
            profile.auto_failover_enabled = d["auto_failover_enabled"]
        if "fallback_to_direct" in d:
            profile.fallback_to_direct = d["fallback_to_direct"]
        if "max_failover_attempts" in d:
            profile.max_failover_attempts = d["max_failover_attempts"]
        if "cooldown_seconds" in d:
            profile.cooldown_seconds = d["cooldown_seconds"]

        requested_proxy_id = d.get("active_proxy_id", "__UNSET__")
        if requested_proxy_id != "__UNSET__":
            if requested_proxy_id is None:
                TelegramProxyManager._assign_active_proxy_row(profile, None)
            else:
                target = get_object_or_404(TelegramProxyEndpoint, id=requested_proxy_id, service=profile)
                try:
                    TelegramProxyManager.activate_proxy(target, actor_label=actor)
                except ProxyValidationError as exc:
                    return Response({"detail": exc.message, "field": exc.field}, status=400)
                profile.refresh_from_db()

        if "proxy_enabled" in d:
            want_enable = bool(d["proxy_enabled"])
            if want_enable:
                has_env_proxy = bool(load_central_config().telegram_proxy.proxy_url)
                if profile.active_proxy and profile.active_proxy.is_enabled:
                    try:
                        TelegramProxyManager.activate_proxy(profile.active_proxy, actor_label=actor)
                    except ProxyValidationError as exc:
                        # Attempt healthy standby if active failed during enablement
                        candidates = select_failover_candidates(
                            list(TelegramProxyEndpoint.objects.filter(service=profile, is_enabled=True)),
                            exclude_ids={str(profile.active_proxy_id)},
                        )
                        activated = False
                        for cand in candidates:
                            try:
                                TelegramProxyManager.activate_proxy(cand, actor_label=actor)
                                activated = True
                                break
                            except ProxyValidationError:
                                continue
                        if not activated and not has_env_proxy:
                            return Response({"detail": exc.message, "field": "proxy_enabled"}, status=400)
                else:
                    candidates = select_failover_candidates(
                        list(TelegramProxyEndpoint.objects.filter(service=profile, is_enabled=True))
                    )
                    activated = False
                    last_err = (
                        "پیش از فعال سازی حالت پروکسی، حداقل یک پروکسی سالم باید ثبت و تست اتصال آن موفق باشد."
                    )
                    for cand in candidates:
                        try:
                            TelegramProxyManager.activate_proxy(cand, actor_label=actor)
                            activated = True
                            break
                        except ProxyValidationError as exc:
                            last_err = exc.message
                    if not activated and not has_env_proxy:
                        return Response({"detail": last_err, "field": "proxy_enabled"}, status=400)
                profile.refresh_from_db()
            profile.proxy_enabled = want_enable

        profile.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=actor,
            action="بروزرسانی تنظیمات مسیریابی پروکسی تلگرام",
            details=(
                f"proxy_enabled={profile.proxy_enabled}; "
                f"auto_failover={profile.auto_failover_enabled}; "
                f"fallback_to_direct={profile.fallback_to_direct}"
            ),
        )
        return Response(_build_external_connections_overview_payload())

    def put(self, request):
        return self.patch(request)


class AdminTelegramProxyCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def get(self, request):
        from .models import TelegramProxyEndpoint
        from .proxy_manager import TelegramProxyManager
        from .serializers import TelegramProxyEndpointSerializer

        profile = TelegramProxyManager.ensure_service_registry()
        proxies = TelegramProxyEndpoint.objects.filter(service=profile).order_by("priority", "created_at")
        return Response(TelegramProxyEndpointSerializer(proxies, many=True).data)

    def post(self, request):
        from django.db import transaction

        from .models import TelegramProxyEndpoint
        from .proxy_manager import (
            ProxyValidationError,
            TelegramProxyManager,
            encrypt_proxy_password,
            validate_proxy_inputs,
            verify_proxy_host_ssrf,
        )
        from .serializers import TelegramProxyEndpointSerializer, TelegramProxyWriteSerializer

        serializer = TelegramProxyWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            validated = validate_proxy_inputs(
                name=d["name"],
                protocol=d["protocol"],
                host=d["host"],
                port=d["port"],
                username="" if str(d["protocol"]).strip().lower() == "mtproto" else d.get("username", ""),
                allow_mtproto=True,
            )
            verify_proxy_host_ssrf(validated["host"], validated["port"])
        except ProxyValidationError as exc:
            return Response({"detail": exc.message, "field": exc.field}, status=400)

        profile = TelegramProxyManager.ensure_service_registry()
        actor = request.user.account.username
        is_mtproto = validated["protocol"] == "mtproto"
        raw_secret = (d.get("secret") or "").strip() if is_mtproto else ""
        raw_password = raw_secret if is_mtproto else (d.get("password", "") or "")
        activate_after_test = bool(d.get("activate_after_test"))

        if is_mtproto:
            if not raw_secret:
                return Response(
                    {"detail": "برای ثبت پروکسی MTProto وارد کردن کلید Secret الزامی است.", "field": "secret"},
                    status=400,
                )
            if activate_after_test:
                from .proxy_manager import MTPROTO_COMPATIBILITY_INFO

                return Response({"detail": MTPROTO_COMPATIBILITY_INFO["reason"], "field": "protocol"}, status=400)

        effective_enabled = False if is_mtproto else bool(d.get("is_enabled", True))
        effective_default = False if is_mtproto else bool(d.get("is_default", False))

        if activate_after_test and not effective_enabled:
            return Response(
                {"detail": "پروکسی غیرفعال قابل انتخاب به عنوان پروکسی فعال نیست.", "field": "is_enabled"},
                status=400,
            )

        if activate_after_test:
            probe = TelegramProxyManager.probe_proxy_endpoint(
                protocol=validated["protocol"],
                host=validated["host"],
                port=validated["port"],
                username=validated["username"],
                password=raw_password,
            )
            if not probe["ok"]:
                return Response(
                    {
                        "detail": f"تست اتصال پیش از فعال سازی ناموفق بود: {probe['error']}",
                        "test_result": probe,
                    },
                    status=400,
                )

        with transaction.atomic():
            if effective_default:
                TelegramProxyEndpoint.objects.filter(service=profile, is_default=True).update(
                    is_default=False
                )
            proxy_obj = TelegramProxyEndpoint.objects.create(
                service=profile,
                name=validated["name"],
                protocol=validated["protocol"],
                host=validated["host"],
                port=validated["port"],
                username=validated["username"],
                password_encrypted=encrypt_proxy_password(raw_password),
                priority=d.get("priority", 10),
                is_enabled=effective_enabled,
                is_default=effective_default,
                health_status=(
                    TelegramProxyEndpoint.HealthStatus.UNKNOWN
                    if effective_enabled
                    else TelegramProxyEndpoint.HealthStatus.DISABLED
                ),
            )

        test_result = None
        if activate_after_test:
            test_result = TelegramProxyManager.activate_proxy(proxy_obj, actor_label=actor)
            proxy_obj.refresh_from_db()

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=actor,
            action=f"افزودن پروکسی تلگرام ({proxy_obj.name})",
            details=f"protocol={proxy_obj.protocol}; endpoint={proxy_obj.host}:{proxy_obj.port}; bot_api_supported={not is_mtproto}",
        )
        return Response(
            {
                "proxy": TelegramProxyEndpointSerializer(proxy_obj).data,
                "test_result": test_result,
                "overview": _build_external_connections_overview_payload(),
            },
            status=201,
        )


class AdminTelegramProxyDraftTestView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def post(self, request):
        from .models import TelegramProxyEndpoint
        from .proxy_manager import (
            ProxyValidationError,
            TelegramProxyManager,
            decrypt_proxy_password,
        )
        from .serializers import TelegramProxyDraftTestSerializer

        serializer = TelegramProxyDraftTestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        username = d.get("username", "") or ""
        password = d.get("password", "") or ""
        if d.get("proxy_id") and not password and not username:
            existing = get_object_or_404(TelegramProxyEndpoint, id=d["proxy_id"])
            username = existing.username
            password = decrypt_proxy_password(existing.password_encrypted)
        elif d.get("proxy_id") and not password:
            existing = get_object_or_404(TelegramProxyEndpoint, id=d["proxy_id"])
            password = decrypt_proxy_password(existing.password_encrypted)

        try:
            res = TelegramProxyManager.probe_proxy_endpoint(
                protocol=d["protocol"],
                host=d["host"],
                port=d["port"],
                username=username,
                password=password,
            )
            return Response(res)
        except ProxyValidationError as exc:
            return Response({"ok": False, "error": exc.message, "field": exc.field}, status=400)


class AdminTelegramProxyDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def get(self, request, proxy_id):
        from .models import TelegramProxyEndpoint
        from .serializers import TelegramProxyEndpointSerializer

        proxy_obj = get_object_or_404(TelegramProxyEndpoint, id=proxy_id)
        return Response(TelegramProxyEndpointSerializer(proxy_obj).data)

    def patch(self, request, proxy_id):
        from django.db import transaction

        from .models import TelegramProxyEndpoint
        from .proxy_manager import (
            ProxyValidationError,
            TelegramProxyManager,
            encrypt_proxy_password,
            validate_proxy_inputs,
            verify_proxy_host_ssrf,
        )
        from .serializers import TelegramProxyEndpointSerializer, TelegramProxyWriteSerializer

        proxy_obj = get_object_or_404(TelegramProxyEndpoint, id=proxy_id)
        merged_input = {
            "name": request.data.get("name", proxy_obj.name),
            "protocol": request.data.get("protocol", proxy_obj.protocol),
            "host": request.data.get("host", proxy_obj.host),
            "port": request.data.get("port", proxy_obj.port),
            "username": request.data.get("username", proxy_obj.username),
            "password": request.data.get("password", ""),
            "secret": request.data.get("secret", ""),
            "clear_credentials": request.data.get("clear_credentials", False),
            "priority": request.data.get("priority", proxy_obj.priority),
            "is_enabled": request.data.get("is_enabled", proxy_obj.is_enabled),
            "is_default": request.data.get("is_default", proxy_obj.is_default),
        }
        serializer = TelegramProxyWriteSerializer(data=merged_input)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            validated = validate_proxy_inputs(
                name=d["name"],
                protocol=d["protocol"],
                host=d["host"],
                port=d["port"],
                username=""
                if str(d["protocol"]).strip().lower() == "mtproto" or d.get("clear_credentials")
                else d.get("username", ""),
                allow_mtproto=True,
            )
            verify_proxy_host_ssrf(validated["host"], validated["port"])
        except ProxyValidationError as exc:
            return Response({"detail": exc.message, "field": exc.field}, status=400)

        is_mtproto = validated["protocol"] == "mtproto"
        if is_mtproto and request.data.get("is_enabled") is True:
            from .proxy_manager import MTPROTO_COMPATIBILITY_INFO

            return Response({"detail": MTPROTO_COMPATIBILITY_INFO["reason"], "field": "is_enabled"}, status=400)

        new_secret_or_pwd = (d.get("secret") or "").strip() if is_mtproto else (d.get("password") or "")
        if is_mtproto and not new_secret_or_pwd and not proxy_obj.password_encrypted:
            return Response(
                {"detail": "برای نگهداری پروکسی MTProto وارد کردن کلید Secret الزامی است.", "field": "secret"},
                status=400,
            )

        endpoint_changed = (
            validated["protocol"] != proxy_obj.protocol
            or validated["host"] != proxy_obj.host
            or validated["port"] != proxy_obj.port
            or validated["username"] != proxy_obj.username
            or bool(new_secret_or_pwd)
            or bool(d.get("clear_credentials"))
        )

        effective_enabled = False if is_mtproto else bool(d.get("is_enabled", proxy_obj.is_enabled))
        effective_default = False if is_mtproto else bool(d.get("is_default", proxy_obj.is_default))

        profile = proxy_obj.service
        with transaction.atomic():
            if effective_default:
                TelegramProxyEndpoint.objects.filter(service=profile, is_default=True).exclude(
                    id=proxy_obj.id
                ).update(is_default=False)

            proxy_obj.name = validated["name"]
            proxy_obj.protocol = validated["protocol"]
            proxy_obj.host = validated["host"]
            proxy_obj.port = validated["port"]
            proxy_obj.username = validated["username"]
            if d.get("clear_credentials") and not is_mtproto:
                proxy_obj.password_encrypted = ""
            elif new_secret_or_pwd:
                proxy_obj.password_encrypted = encrypt_proxy_password(new_secret_or_pwd)
            proxy_obj.priority = d.get("priority", proxy_obj.priority)
            proxy_obj.is_enabled = effective_enabled
            proxy_obj.is_default = effective_default

            if not proxy_obj.is_enabled:
                proxy_obj.is_active = False
                proxy_obj.health_status = TelegramProxyEndpoint.HealthStatus.DISABLED
                if profile.active_proxy_id == proxy_obj.id:
                    profile.active_proxy = None
                    profile.save(update_fields=["active_proxy", "updated_at"])
            elif endpoint_changed:
                proxy_obj.health_status = TelegramProxyEndpoint.HealthStatus.UNKNOWN
                proxy_obj.consecutive_failures = 0
                proxy_obj.cooldown_until = None
                proxy_obj.last_error_message = ""
                if proxy_obj.is_active:
                    proxy_obj.is_active = False
                    if profile.active_proxy_id == proxy_obj.id:
                        profile.active_proxy = None
                        profile.save(update_fields=["active_proxy", "updated_at"])

            proxy_obj.save()

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=request.user.account.username,
            action=f"ویرایش پروکسی تلگرام ({proxy_obj.name})",
            details=f"protocol={proxy_obj.protocol}; endpoint={proxy_obj.host}:{proxy_obj.port}; enabled={proxy_obj.is_enabled}",
        )
        return Response(
            {
                "proxy": TelegramProxyEndpointSerializer(proxy_obj).data,
                "overview": _build_external_connections_overview_payload(),
            }
        )

    def put(self, request, proxy_id):
        return self.patch(request, proxy_id)

    def delete(self, request, proxy_id):
        from .models import TelegramProxyEndpoint
        from .proxy_manager import TelegramProxyManager

        proxy_obj = get_object_or_404(TelegramProxyEndpoint, id=proxy_id)
        profile = proxy_obj.service
        proxy_name = proxy_obj.name
        endpoint = f"{proxy_obj.host}:{proxy_obj.port}"

        if profile.active_proxy_id == proxy_obj.id:
            TelegramProxyManager._assign_active_proxy_row(profile, None)
            if not profile.fallback_to_direct:
                profile.proxy_enabled = False
                profile.save(update_fields=["proxy_enabled", "updated_at"])

        proxy_obj.delete()
        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="bots",
            actor_type="admin",
            actor_label=request.user.account.username,
            action=f"حذف پروکسی تلگرام ({proxy_name})",
            details=f"endpoint={endpoint}",
        )
        return Response(_build_external_connections_overview_payload())


class AdminTelegramProxyTestView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def post(self, request, proxy_id):
        from .models import TelegramProxyEndpoint
        from .proxy_manager import ProxyValidationError, TelegramProxyManager
        from .serializers import TelegramProxyEndpointSerializer

        proxy_obj = get_object_or_404(TelegramProxyEndpoint, id=proxy_id)
        try:
            test_result = TelegramProxyManager.test_saved_proxy(
                proxy_obj, actor_label=request.user.account.username
            )
        except ProxyValidationError as exc:
            return Response({"detail": exc.message, "field": exc.field}, status=400)
        proxy_obj.refresh_from_db()
        return Response(
            {
                "test_result": test_result,
                "proxy": TelegramProxyEndpointSerializer(proxy_obj).data,
                "overview": _build_external_connections_overview_payload(),
            }
        )


class AdminTelegramProxyActivateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def post(self, request, proxy_id):
        from .models import TelegramProxyEndpoint
        from .proxy_manager import ProxyValidationError, TelegramProxyManager
        from .serializers import TelegramProxyEndpointSerializer

        proxy_obj = get_object_or_404(TelegramProxyEndpoint, id=proxy_id)
        actor = request.user.account.username
        try:
            test_result = TelegramProxyManager.activate_proxy(proxy_obj, actor_label=actor)
        except ProxyValidationError as exc:
            proxy_obj.refresh_from_db()
            return Response(
                {
                    "detail": exc.message,
                    "field": exc.field,
                    "proxy": TelegramProxyEndpointSerializer(proxy_obj).data,
                },
                status=400,
            )

        if bool(request.data.get("enable_proxy_mode", True)):
            profile = proxy_obj.service
            if not profile.proxy_enabled:
                profile.proxy_enabled = True
                profile.save(update_fields=["proxy_enabled", "updated_at"])

        proxy_obj.refresh_from_db()
        return Response(
            {
                "test_result": test_result,
                "proxy": TelegramProxyEndpointSerializer(proxy_obj).data,
                "overview": _build_external_connections_overview_payload(),
            }
        )


class AdminTelegramProxyHealthCheckView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots", "settings")]

    def post(self, request):
        from .proxy_manager import TelegramProxyManager

        summary = TelegramProxyManager.run_health_check_and_failover(
            actor_label=request.user.account.username
        )
        return Response(
            {
                "summary": summary,
                "overview": _build_external_connections_overview_payload(),
            }
        )


class AdminBotChannelVerifyView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def post(self, request, platform: str):
        from .services import verify_and_save_bot_channel

        get_object_or_404(BotChannelConfig, platform=platform)
        raw = request.data if isinstance(request.data, dict) else {}
        channel_ref = str(raw.get("channel_ref") or raw.get("channelRef") or "").strip()
        if not channel_ref:
            return Response(
                {"detail": "شناسه یا نام کاربری کانال را وارد کنید.", "field": "channel_ref"},
                status=400,
            )
        set_dest = bool(raw.get("set_as_destination") or raw.get("setAsDestination"))
        result = verify_and_save_bot_channel(
            platform=platform,
            channel_ref=channel_ref,
            actor_label=request.user.account.username,
            set_as_destination=set_dest,
            added_via="manual",
        )
        bot_cfg = result["bot"]
        bot_cfg.refresh_from_db()
        return Response(
            {
                "ok": bool(result["ok"]),
                "channel": result["channel"],
                "error": result.get("error", ""),
                "bot": BotChannelConfigSerializer(bot_cfg).data,
            }
        )


class AdminBotChannelDestinationView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def post(self, request, platform: str):
        from .services import select_bot_primary_destination

        get_object_or_404(BotChannelConfig, platform=platform)
        raw = request.data if isinstance(request.data, dict) else {}
        chat_id = str(raw.get("chat_id") or raw.get("chatId") or "").strip()
        if not chat_id:
            return Response({"detail": "شناسه کانال الزامی است.", "field": "chat_id"}, status=400)
        bot_cfg = select_bot_primary_destination(
            platform=platform,
            chat_id=chat_id,
            actor_label=request.user.account.username,
        )
        return Response({"bot": BotChannelConfigSerializer(bot_cfg).data})


class AdminBotChannelDeleteView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def delete(self, request, platform: str, channel_id: str):
        from .services import remove_connected_channel

        cfg = get_object_or_404(BotChannelConfig, platform=platform)
        removed = remove_connected_channel(cfg, channel_id)
        if not removed:
            return Response({"detail": "کانال مورد نظر در فهرست متصل این ربات یافت نشد."}, status=404)
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=request.user.account.username,
            action=f"قطع اتصال کانال از ربات {platform}",
            details=f"channel_id={channel_id}",
        )
        cfg.refresh_from_db()
        return Response({"bot": BotChannelConfigSerializer(cfg).data})
