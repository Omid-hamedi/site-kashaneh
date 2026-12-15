"""DRF serializers enforcing strict field rules, custom roles, granular RBAC, and panel layout preferences."""
from __future__ import annotations

from rest_framework import serializers

from .crypto import normalize_general_phone
from .models import (
    ADMIN_PERMISSION_KEYS,
    AdminPanelPreference,
    AdminRole,
    AdminUser,
    AuthSession,
    CustomerUser,
    UserLoginEvent,
)
from .permissions import (
    normalize_admin_permissions,
    resolve_effective_actions,
    resolve_effective_crud_matrix,
    resolve_effective_subsections,
)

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


class AdminRoleSerializer(serializers.ModelSerializer):
    members_count = serializers.SerializerMethodField()

    class Meta:
        model = AdminRole
        fields = (
            "id",
            "slug",
            "name",
            "description",
            "is_system",
            "drawer_permissions",
            "crud_permissions",
            "action_permissions",
            "subsection_permissions",
            "members_count",
            "created_at",
            "updated_at",
        )

    def get_members_count(self, obj: AdminRole) -> int:
        annotated = getattr(obj, "members_count_val", None)
        if annotated is not None:
            return int(annotated)
        return obj.admin_users.count()


class AdminRoleWriteSerializer(serializers.Serializer):
    slug = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    key = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    name = serializers.CharField(max_length=120, trim_whitespace=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    drawer_permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=ADMIN_PERMISSION_KEYS),
        required=False,
    )
    permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=ADMIN_PERMISSION_KEYS),
        required=False,
    )
    crud_permissions = serializers.DictField(required=False, default=dict)
    action_permissions = serializers.JSONField(required=False, default=list)
    subsection_permissions = serializers.DictField(required=False, default=dict)


class AdminPanelPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdminPanelPreference
        fields = (
            "pinned_sections",
            "layout_config",
            "updated_at",
        )


class AdminPanelPreferenceWriteSerializer(serializers.Serializer):
    pinned_sections = serializers.ListField(
        child=serializers.CharField(max_length=64),
        required=False,
    )
    layout_config = serializers.DictField(required=False)


class AdminUserWriteSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64, trim_whitespace=True)
    first_name = serializers.CharField(max_length=80, trim_whitespace=True)
    last_name = serializers.CharField(max_length=80, trim_whitespace=True)
    phone = serializers.CharField(max_length=15, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(choices=AdminUser.Role.choices, default=AdminUser.Role.EDITOR)
    custom_role_id = serializers.UUIDField(required=False, allow_null=True)
    password = serializers.CharField(min_length=8, max_length=128, required=False, write_only=True)
    is_active = serializers.BooleanField(default=True)
    permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=ADMIN_PERMISSION_KEYS),
        required=False,
        default=list,
    )
    granular_permissions = serializers.DictField(required=False, default=dict)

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
    custom_role_id = serializers.SerializerMethodField()
    custom_role_name = serializers.SerializerMethodField()
    crud_permissions = serializers.SerializerMethodField()
    action_permissions = serializers.SerializerMethodField()
    subsection_permissions = serializers.SerializerMethodField()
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
            "custom_role_id",
            "custom_role_name",
            "permissions",
            "crud_permissions",
            "action_permissions",
            "subsection_permissions",
            "granular_permissions",
            "is_active",
            "totp_enabled",
            "created_at",
            "last_login_at",
        )

    def get_permissions(self, obj: AdminUser) -> list[str]:
        return normalize_admin_permissions(obj)

    def get_custom_role_id(self, obj: AdminUser) -> str | None:
        return str(obj.custom_role_id) if obj.custom_role_id else None

    def get_custom_role_name(self, obj: AdminUser) -> str | None:
        return obj.custom_role.name if obj.custom_role_id and obj.custom_role else None

    def get_crud_permissions(self, obj: AdminUser) -> dict[str, dict[str, bool]]:
        return resolve_effective_crud_matrix(obj)

    def get_action_permissions(self, obj: AdminUser) -> list[str]:
        return resolve_effective_actions(obj)

    def get_subsection_permissions(self, obj: AdminUser) -> dict[str, list[str]]:
        return resolve_effective_subsections(obj)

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
