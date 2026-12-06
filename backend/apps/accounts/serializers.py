"""DRF serializers enforcing strict field rules (exact 4-field registration, no mass assignment)."""
from __future__ import annotations

from rest_framework import serializers

from .crypto import normalize_general_phone
from .models import ADMIN_PERMISSION_KEYS, AdminUser, AuthSession, CustomerUser, UserLoginEvent
from .permissions import normalize_admin_permissions

ALLOWED_REGISTER_FIELDS = frozenset({"first_name", "last_name", "phone", "password"})


class StrictFourFieldRegisterSerializer(serializers.Serializer):
    """Accepts ONLY first_name, last_name, phone, and password; rejects any extra fields."""

    first_name = serializers.CharField(max_length=80, trim_whitespace=True)
    last_name = serializers.CharField(max_length=80, trim_whitespace=True)
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    password = serializers.CharField(min_length=8, max_length=128, write_only=True)

    def validate(self, attrs):
        extra_keys = set(self.initial_data.keys()) - ALLOWED_REGISTER_FIELDS
        if extra_keys:
            raise serializers.ValidationError(
                {
                    "non_field_errors": [
                        "فرم ثبت نام فقط باید شامل نام، نام خانوادگی، شماره تلفن و رمز عبور باشد."
                    ]
                }
            )
        return attrs


class CustomerLoginPasswordSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    password = serializers.CharField(write_only=True)


class OTPRequestSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    purpose = serializers.ChoiceField(
        choices=("register_verify", "login_otp", "password_reset"),
        default="login_otp",
    )


class CustomerLoginOTPSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    code = serializers.CharField(min_length=4, max_length=10, trim_whitespace=True)


class VerifyPhoneOTPSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    code = serializers.CharField(min_length=4, max_length=10, trim_whitespace=True)


class PasswordResetRequestSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)


class PasswordResetConfirmSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20, trim_whitespace=True)
    token = serializers.CharField(min_length=4, max_length=10, trim_whitespace=True)
    new_password = serializers.CharField(min_length=8, max_length=128, write_only=True)


class RefreshTokenSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class AdminLoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64, trim_whitespace=True)
    password = serializers.CharField(write_only=True)
    totp_code = serializers.CharField(required=False, allow_blank=True, default="")
    recovery_code = serializers.CharField(required=False, allow_blank=True, default="")


class AdminTOTPVerifySerializer(serializers.Serializer):
    code = serializers.CharField(min_length=6, max_length=6, trim_whitespace=True)


class AdminTOTPDisableSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True)
    code = serializers.CharField(min_length=6, max_length=6, trim_whitespace=True)


class AdminUserWriteSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64, trim_whitespace=True)
    first_name = serializers.CharField(max_length=80, trim_whitespace=True)
    last_name = serializers.CharField(max_length=80, trim_whitespace=True)
    phone = serializers.CharField(max_length=15, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(choices=AdminUser.Role.choices, default=AdminUser.Role.EDITOR)
    password = serializers.CharField(min_length=8, max_length=128, required=False, write_only=True)
    is_active = serializers.BooleanField(default=True)
    permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=ADMIN_PERMISSION_KEYS),
        required=False,
        default=list,
    )

    def validate_phone(self, value: str) -> str:
        try:
            return normalize_general_phone(value, allow_blank=True)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class CustomerUserPublicSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    role = serializers.SerializerMethodField()

    class Meta:
        model = CustomerUser
        fields = (
            "id",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "is_phone_verified",
            "role",
            "is_active",
            "created_at",
            "last_login_at",
        )

    def get_role(self, obj) -> str:
        return "user"


class AdminUserPublicSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    is_primary_admin = serializers.BooleanField(read_only=True)
    permissions = serializers.SerializerMethodField()
    totp_enabled = serializers.SerializerMethodField()

    class Meta:
        model = AdminUser
        fields = (
            "id",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "role",
            "is_primary_admin",
            "permissions",
            "is_active",
            "totp_enabled",
            "created_at",
            "last_login_at",
        )

    def get_permissions(self, obj: AdminUser) -> list[str]:
        return normalize_admin_permissions(obj)

    def get_totp_enabled(self, obj: AdminUser) -> bool:
        totp = getattr(obj, "totp_config", None)
        return bool(totp and totp.is_enabled)


class AuthSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuthSession
        fields = (
            "id",
            "subject_type",
            "subject_id",
            "device_label",
            "ip_masked",
            "is_revoked",
            "expires_at",
            "last_active_at",
            "created_at",
        )


class UserLoginEventSerializer(serializers.ModelSerializer):
    event_type_label = serializers.CharField(source="get_event_type_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = UserLoginEvent
        fields = (
            "id",
            "customer_id",
            "user_name",
            "phone",
            "role",
            "event_type",
            "event_type_label",
            "status",
            "status_label",
            "method_label",
            "ip_masked",
            "device_label",
            "created_at",
        )
