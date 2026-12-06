"""DRF API views for customer auth, independent admin auth, TOTP, sessions, and RBAC."""
from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .authentication import AdminJWTAuthentication, CustomerJWTAuthentication
from .models import AdminUser, AuthSession, OTPChallenge, UserLoginEvent
from .permissions import (
    HasAdminPermission,
    IsAdminAuthenticated,
    IsCustomerAuthenticated,
    IsSuperAdmin,
)
from .serializers import (
    AdminLoginSerializer,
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
    delete_admin_account,
    disable_admin_totp,
    enable_admin_totp,
    login_admin,
    login_customer_with_otp,
    login_customer_with_password,
    record_customer_logout_event,
    refresh_scoped_token,
    register_customer,
    request_otp_challenge,
    revoke_auth_session,
    setup_admin_totp,
    verify_customer_registration_phone,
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
        account = request.user.account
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
        admins = AdminUser.objects.all().order_by("-created_at")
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
            permissions=d.get("permissions", []),
        )
        return Response(AdminUserPublicSerializer(admin).data, status=status.HTTP_201_CREATED)


class AdminAccountDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def patch(self, request, admin_id):
        serializer = AdminUserWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        target = AdminUser.objects.filter(id=admin_id).first()
        if not target:
            return Response(
                {"error": {"code": "NOT_FOUND", "message": "حساب مدیر یافت نشد.", "field_errors": {}}},
                status=status.HTTP_404_NOT_FOUND,
            )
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
        )
        return Response(AdminUserPublicSerializer(updated).data)

    def delete(self, request, admin_id):
        delete_admin_account(actor=request.user.account, target_id=str(admin_id))
        return Response({"deleted": True, "id": str(admin_id)})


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
