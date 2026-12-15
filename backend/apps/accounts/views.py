"""DRF API views for customer auth, independent admin auth, custom RBAC roles, panel preferences, TOTP, and sessions."""
from __future__ import annotations

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.audit.models import AuditLog

from .authentication import AdminJWTAuthentication, CustomerJWTAuthentication
from .models import AdminRole, AdminUser, AuthSession, OTPChallenge, UserLoginEvent
from .permissions import (
    HasAdminPermission,
    IsAdminAuthenticated,
    IsCustomerAuthenticated,
    IsSuperAdmin,
)
from .serializers import (
    AdminLoginSerializer,
    AdminPanelPreferenceSerializer,
    AdminPanelPreferenceWriteSerializer,
    AdminRoleSerializer,
    AdminRoleWriteSerializer,
    AdminTOTPDisableSerializer,
    AdminTOTPVerifySerializer,
    AdminUserPublicSerializer,
    AdminUserWriteSerializer,
    AuthSessionSerializer,
    CustomerLoginOTPSerializer,
    CustomerLoginPasswordSerializer,
    CustomerUserPublicSerializer,
    OTPRequestSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RefreshTokenSerializer,
    StrictFourFieldRegisterSerializer,
    UserLoginEventSerializer,
    VerifyPhoneOTPSerializer,
)
from .services import (
    confirm_customer_password_reset,
    create_or_update_admin_account,
    create_or_update_admin_role,
    delete_admin_account,
    delete_admin_role,
    disable_admin_totp,
    enable_admin_totp,
    get_or_create_panel_preferences,
    list_admin_roles,
    login_admin,
    login_customer_with_otp,
    login_customer_with_password,
    record_customer_logout_event,
    refresh_scoped_token,
    register_customer,
    request_otp_challenge,
    reset_panel_preferences,
    revoke_auth_session,
    setup_admin_totp,
    update_panel_preferences,
    verify_customer_registration_phone,
)
from .smsir_services import (
    check_smsir_log_delivery,
    create_smsir_template,
    delete_smsir_template,
    fetch_smsir_credit,
    fetch_smsir_lines,
    get_or_create_smsir_config,
    list_smsir_logs,
    list_smsir_templates,
    serialize_smsir_config,
    test_smsir_connection,
    update_smsir_settings,
    update_smsir_template,
)


def _client_ip(request) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")


def _device_label(request) -> str:
    return request.META.get("HTTP_USER_AGENT", "")[:160]


class CustomerRegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = StrictFourFieldRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        result = register_customer(
            first_name=data["first_name"],
            last_name=data["last_name"],
            raw_phone=data["phone"],
            password=data["password"],
            ip_address=_client_ip(request),
            device_label=_device_label(request),
        )
        return Response(
            {
                "access": result["access"],
                "refresh": result["refresh"],
                "user": CustomerUserPublicSerializer(result["user"]).data,
                "verification": result["verification"],
            },
            status=status.HTTP_201_CREATED,
        )


class CustomerOTPRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp_request"

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = request_otp_challenge(
            raw_phone=serializer.validated_data["phone"],
            purpose=serializer.validated_data["purpose"],
            ip_address=_client_ip(request),
        )
        return Response(result, status=status.HTTP_200_OK)


class CustomerVerifyPhoneView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VerifyPhoneOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = verify_customer_registration_phone(
            raw_phone=serializer.validated_data["phone"],
            code=serializer.validated_data["code"],
        )
        return Response(
            {
                "message": "شماره همراه شما با موفقیت تایید شد.",
                "user": CustomerUserPublicSerializer(user).data,
            }
        )


class CustomerLoginPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = CustomerLoginPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = login_customer_with_password(
            raw_phone=serializer.validated_data["phone"],
            password=serializer.validated_data["password"],
            ip_address=_client_ip(request),
            device_label=_device_label(request),
        )
        return Response(
            {
                "access": result["access"],
                "refresh": result["refresh"],
                "user": CustomerUserPublicSerializer(result["user"]).data,
            }
        )


class CustomerLoginOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = CustomerLoginOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = login_customer_with_otp(
            raw_phone=serializer.validated_data["phone"],
            code=serializer.validated_data["code"],
            ip_address=_client_ip(request),
            device_label=_device_label(request),
        )
        return Response(
            {
                "access": result["access"],
                "refresh": result["refresh"],
                "user": CustomerUserPublicSerializer(result["user"]).data,
            }
        )


class CustomerRefreshTokenView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RefreshTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tokens = refresh_scoped_token(
            refresh_token=serializer.validated_data["refresh"],
            expected_scope=AuthSession.SubjectType.CUSTOMER,
        )
        return Response(tokens)


class CustomerLogoutView(APIView):
    authentication_classes = [CustomerJWTAuthentication]
    permission_classes = [IsCustomerAuthenticated]

    def post(self, request):
        revoke_auth_session(
            session_id=request.user.session_id,
            actor_label=request.user.phone,
            actor_type="customer",
        )
        record_customer_logout_event(
            customer=request.user.account,
            ip_address=_client_ip(request),
            device_label=_device_label(request),
        )
        return Response({"message": "خروج از حساب کاربری با موفقیت انجام شد."})


class CustomerPasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp_request"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = request_otp_challenge(
            raw_phone=serializer.validated_data["phone"],
            purpose=OTPChallenge.Purpose.PASSWORD_RESET,
            ip_address=_client_ip(request),
        )
        return Response(result)


class CustomerPasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        confirm_customer_password_reset(
            raw_phone=serializer.validated_data["phone"],
            code=serializer.validated_data["token"],
            new_password=serializer.validated_data["new_password"],
        )
        return Response({"message": "رمز عبور جدید با موفقیت تنظیم شد."})


class AdminLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_login"

    def post(self, request):
        serializer = AdminLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        result = login_admin(
            username=d["username"],
            password=d["password"],
            totp_code=d.get("totp_code", ""),
            recovery_code=d.get("recovery_code", ""),
            ip_address=_client_ip(request),
            device_label=_device_label(request),
        )
        return Response(
            {
                "access": result["access"],
                "refresh": result["refresh"],
                "user": AdminUserPublicSerializer(result["user"]).data,
            }
        )


class AdminRefreshTokenView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RefreshTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tokens = refresh_scoped_token(
            refresh_token=serializer.validated_data["refresh"],
            expected_scope=AuthSession.SubjectType.ADMIN,
        )
        return Response(tokens)


class AdminLogoutView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def post(self, request):
        revoke_auth_session(
            session_id=request.user.session_id,
            actor_label=request.user.username,
            actor_type="admin",
        )
        return Response({"message": "خروج از نشست مدیریت انجام شد."})


class AdminSessionVerifyView(APIView):
    """Server-side verification of an active Admin JWT session for returning to the admin panel."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def get(self, request):
        account = AdminUser.objects.select_related("custom_role").get(id=request.user.account.id)
        return Response(
            {
                "authenticated": True,
                "can_access_admin": True,
                "session_id": request.user.session_id,
                "user": AdminUserPublicSerializer(account).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminTOTPSetupView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def post(self, request):
        data = setup_admin_totp(request.user.account)
        return Response(data)


class AdminTOTPVerifyView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def post(self, request):
        serializer = AdminTOTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enable_admin_totp(request.user.account, serializer.validated_data["code"])
        return Response({"message": "تایید دومرحله ای TOTP برای حساب شما فعال شد."})


class AdminTOTPDisableView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def post(self, request):
        serializer = AdminTOTPDisableSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        disable_admin_totp(
            request.user.account,
            serializer.validated_data["password"],
            serializer.validated_data["code"],
        )
        return Response({"message": "تایید دومرحله ای TOTP غیرفعال شد."})


class AdminSessionListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        sessions = AuthSession.objects.filter(
            subject_type=AuthSession.SubjectType.ADMIN
        ).order_by("-created_at")[:50]
        return Response(AuthSessionSerializer(sessions, many=True).data)


class AdminSessionRevokeView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def post(self, request, session_id):
        revoke_auth_session(
            session_id=str(session_id),
            actor_label=request.user.username,
            actor_type="admin",
        )
        return Response({"message": "نشست مدیریت مورد نظر لغو شد."})


class AdminAccountsCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        admins = AdminUser.objects.select_related("custom_role").all().order_by("-created_at")
        return Response(AdminUserPublicSerializer(admins, many=True).data)

    def post(self, request):
        serializer = AdminUserWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        admin = create_or_update_admin_account(
            actor=request.user.account,
            username=d["username"],
            first_name=d["first_name"],
            last_name=d["last_name"],
            phone=d.get("phone", ""),
            role=d.get("role", AdminUser.Role.EDITOR),
            password=d.get("password"),
            is_active=d.get("is_active", True),
            permissions=d.get("permissions"),
            custom_role_id=str(d["custom_role_id"]) if d.get("custom_role_id") else None,
            granular_permissions=d.get("granular_permissions"),
        )
        return Response(AdminUserPublicSerializer(admin).data, status=status.HTTP_201_CREATED)


class AdminAccountDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def patch(self, request, admin_id):
        serializer = AdminUserWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        target = AdminUser.objects.select_related("custom_role").filter(id=admin_id).first()
        if not target:
            return Response(
                {"error": {"code": "NOT_FOUND", "message": "حساب مدیر یافت نشد.", "field_errors": {}}},
                status=status.HTTP_404_NOT_FOUND,
            )
        custom_role_param: str | None = None
        if "custom_role_id" in d:
            custom_role_param = str(d["custom_role_id"]) if d["custom_role_id"] else ""
        updated = create_or_update_admin_account(
            actor=request.user.account,
            target_id=str(target.id),
            username=d.get("username", target.username),
            first_name=d.get("first_name", target.first_name),
            last_name=d.get("last_name", target.last_name),
            phone=d.get("phone", target.phone),
            role=d.get("role", target.role),
            password=d.get("password"),
            is_active=d.get("is_active", target.is_active),
            permissions=d["permissions"] if "permissions" in d else None,
            custom_role_id=custom_role_param,
            granular_permissions=d["granular_permissions"] if "granular_permissions" in d else None,
        )
        return Response(AdminUserPublicSerializer(updated).data)

    def delete(self, request, admin_id):
        delete_admin_account(actor=request.user.account, target_id=str(admin_id))
        return Response({"deleted": True, "id": str(admin_id)})


class AdminRoleCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        from .models import ADMIN_SUBSECTION_CATALOG

        list_admin_roles()
        roles = AdminRole.objects.annotate(members_count_val=Count("admin_users")).order_by(
            "-is_system", "name"
        )
        return Response(
            {
                "results": AdminRoleSerializer(roles, many=True).data,
                "subsection_catalog": {k: list(v) for k, v in ADMIN_SUBSECTION_CATALOG.items()},
            }
        )

    def post(self, request):
        serializer = AdminRoleWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        drawers = d.get("drawer_permissions")
        if drawers is None:
            drawers = d.get("permissions", [])
        role_obj = create_or_update_admin_role(
            actor=request.user.account,
            name=d["name"],
            slug=d.get("slug") or d.get("key") or "",
            description=d.get("description", ""),
            drawer_permissions=drawers,
            crud_permissions=d.get("crud_permissions", {}),
            action_permissions=d.get("action_permissions", []),
            subsection_permissions=d.get("subsection_permissions", {}),
        )
        return Response(AdminRoleSerializer(role_obj).data, status=status.HTTP_201_CREATED)


class AdminRoleDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def patch(self, request, role_id):
        serializer = AdminRoleWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        existing = AdminRole.objects.filter(id=role_id).first()
        if not existing:
            return Response({"detail": "نقش مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        if "drawer_permissions" in d:
            drawers = d["drawer_permissions"]
        elif "permissions" in d:
            drawers = d["permissions"]
        else:
            drawers = existing.drawer_permissions
        role_obj = create_or_update_admin_role(
            actor=request.user.account,
            role_id=str(role_id),
            name=d.get("name", existing.name),
            slug=d.get("slug") or d.get("key") or existing.slug,
            description=d.get("description", existing.description),
            drawer_permissions=drawers,
            crud_permissions=d.get("crud_permissions", existing.crud_permissions),
            action_permissions=d.get("action_permissions", existing.action_permissions),
            subsection_permissions=d.get("subsection_permissions", existing.subsection_permissions),
        )
        return Response(AdminRoleSerializer(role_obj).data)

    def delete(self, request, role_id):
        body = request.data if isinstance(request.data, dict) else {}
        unassign_raw = (
            request.query_params.get("unassign_users")
            if "unassign_users" in request.query_params
            else body.get("unassign_users", body.get("unassignUsers", False))
        )
        unassign_users = str(unassign_raw).lower() in {"1", "true", "yes"}
        reassign_role_id = (
            request.query_params.get("reassign_role_id")
            or body.get("reassign_role_id")
            or body.get("reassignRoleId")
            or None
        )
        result = delete_admin_role(
            actor=request.user.account,
            role_id=str(role_id),
            unassign_users=unassign_users,
            reassign_role_id=str(reassign_role_id) if reassign_role_id else None,
        )
        return Response(result)


class AdminRoleAuditListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        logs = AuditLog.objects.filter(module__in=["rbac", "auth"]).order_by("-created_at")[:100]
        results = [
            {
                "id": str(log.id),
                "level": log.level,
                "module": log.module,
                "actor_label": log.actor_label,
                "action": log.action,
                "details": log.details,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
        return Response({"results": results})


class AdminPanelPreferenceView(APIView):
    """Per-admin independent sidebar pinning, ordering, grouping, and visibility preferences."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def get(self, request):
        pref = get_or_create_panel_preferences(request.user.account)
        return Response(AdminPanelPreferenceSerializer(pref).data)

    def put(self, request):
        body = dict(request.data) if isinstance(request.data, dict) else {}
        if "pinned_sections" not in body:
            if "pinnedDrawers" in body and body["pinnedDrawers"] is not None:
                body["pinned_sections"] = body["pinnedDrawers"]
            elif "pinned_drawers" in body and body["pinned_drawers"] is not None:
                body["pinned_sections"] = body["pinned_drawers"]
        if "layout_config" not in body and "layoutConfig" in body and body["layoutConfig"] is not None:
            body["layout_config"] = body["layoutConfig"]
        serializer = AdminPanelPreferenceWriteSerializer(data=body, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        pref = update_panel_preferences(
            admin=request.user.account,
            pinned_sections=d.get("pinned_sections"),
            layout_config=d.get("layout_config"),
        )
        return Response(AdminPanelPreferenceSerializer(pref).data)

    def patch(self, request):
        return self.put(request)


class AdminPanelPreferenceResetView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated]

    def post(self, request):
        pref = reset_panel_preferences(admin=request.user.account)
        return Response(AdminPanelPreferenceSerializer(pref).data)


class AdminUserLoginEventListView(APIView):
    """Admin-only view listing persisted non-sensitive user login/register/logout audit events."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("user_logins")]

    def get(self, request):
        qs = UserLoginEvent.objects.all().order_by("-created_at")
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(user_name__icontains=search) | Q(phone__icontains=search))
        date_str = (request.query_params.get("date") or "").strip()[:10]
        if date_str:
            qs = qs.filter(created_at__date=date_str)
        event_type = (request.query_params.get("event_type") or "").strip()
        if event_type and event_type != "all":
            qs = qs.filter(event_type=event_type)

        today = timezone.localdate()
        all_qs = UserLoginEvent.objects.all()
        summary = {
            "total_events": all_qs.count(),
            "total_logins": all_qs.filter(
                event_type__in=[
                    UserLoginEvent.EventType.LOGIN_PASSWORD,
                    UserLoginEvent.EventType.LOGIN_OTP,
                ],
                status=UserLoginEvent.Status.SUCCESS,
            ).count(),
            "unique_users_count": all_qs.values("phone").distinct().count(),
            "today_count": all_qs.filter(created_at__date=today).count(),
            "register_count": all_qs.filter(event_type=UserLoginEvent.EventType.REGISTER).count(),
        }
        return Response(
            {
                "summary": summary,
                "results": UserLoginEventSerializer(qs[:200], many=True).data,
            }
        )


class AdminSmsSettingsView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        cfg = get_or_create_smsir_config()
        return Response(serialize_smsir_config(cfg))

    def put(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        return Response(update_smsir_settings(actor=request.user.account, data=body))

    def patch(self, request):
        return self.put(request)


class AdminSmsTestConnectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        env_override = body.get("environment")
        result = test_smsir_connection(
            actor=request.user.account,
            env_override=str(env_override).strip().lower() if env_override else None,
        )
        return Response(result)


class AdminSmsCreditView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        env_override = (request.query_params.get("environment") or "").strip().lower() or None
        return Response(fetch_smsir_credit(env_override=env_override))


class AdminSmsLinesView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        env_override = (request.query_params.get("environment") or "").strip().lower() or None
        return Response(fetch_smsir_lines(env_override=env_override))


class AdminSmsTemplateCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        env_override = (request.query_params.get("environment") or "").strip().lower() or None
        return Response(list_smsir_templates(env_override=env_override))

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        env_override = body.get("environment") or request.query_params.get("environment")
        created = create_smsir_template(
            actor=request.user.account,
            name=str(body.get("name") or ""),
            content=str(body.get("content") or ""),
            env_override=str(env_override).strip().lower() if env_override else None,
        )
        return Response(created, status=status.HTTP_201_CREATED)


class AdminSmsTemplateDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def put(self, request, template_id: int):
        body = request.data if isinstance(request.data, dict) else {}
        env_override = body.get("environment") or request.query_params.get("environment")
        updated = update_smsir_template(
            actor=request.user.account,
            template_id=int(template_id),
            name=str(body.get("name") or ""),
            content=str(body.get("content") or ""),
            env_override=str(env_override).strip().lower() if env_override else None,
        )
        return Response(updated)

    def patch(self, request, template_id: int):
        return self.put(request, template_id)

    def delete(self, request, template_id: int):
        env_override = request.query_params.get("environment")
        result = delete_smsir_template(
            actor=request.user.account,
            template_id=int(template_id),
            env_override=str(env_override).strip().lower() if env_override else None,
        )
        return Response(result)


class AdminSmsLogListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        env_filter = (request.query_params.get("environment") or "").strip().lower()
        status_filter = (request.query_params.get("status") or "").strip().lower()
        results = list_smsir_logs(env_filter=env_filter, status_filter=status_filter)
        return Response({"results": results})


class AdminSmsLogDeliveryCheckView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def post(self, request, message_id: str):
        return Response(check_smsir_log_delivery(message_id=message_id))

