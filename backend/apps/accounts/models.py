"""Independent customer and admin authentication models, RBAC roles, panel preferences, OTP, TOTP, and sessions."""
from __future__ import annotations

from django.contrib.auth.hashers import check_password, make_password
from django.core.exceptions import ValidationError
from django.db import models

from config.central_config import load_central_config
from apps.core.models import UUIDTimeStampedModel


class CustomerUser(UUIDTimeStampedModel):
    """Regular platform user. Strictly limited to 4 registration fields + verification state."""

    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    phone = models.CharField(max_length=15, unique=True, db_index=True)
    is_phone_verified = models.BooleanField(default=False)
    password = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True)
    last_login_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_customer_users"
        verbose_name = "کاربر عادی"
        verbose_name_plural = "کاربران عادی"

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    def set_password(self, raw_password: str) -> None:
        self.password = make_password(raw_password)

    def verify_password(self, raw_password: str) -> bool:
        return check_password(raw_password, self.password)

    def __str__(self) -> str:
        return f"{self.full_name} ({self.phone})"


ADMIN_PERMISSION_KEYS: tuple[str, ...] = (
    "overview",
    "properties",
    "saved_locations",
    "confidential",
    "coding",
    "ad_templates",
    "reports",
    "content",
    "messages",
    "visibility",
    "bots",
    "chatbot",
    "requests",
    "user_logins",
    "settings",
    "map_settings",
    "panel_layout",
    "data_purge",
)

ADMIN_CRUD_ACTIONS: tuple[str, ...] = ("view", "create", "edit", "delete")

ADMIN_ACTION_KEYS: tuple[str, ...] = (
    "publish_bot",
    "export_reports",
    "batch_media_delete",
    "manage_seo",
    "manage_proxies",
    "republish_messages",
    "assign_roles",
    "view_audit_logs",
    "permanent_purge_data",
)

ADMIN_SUBSECTION_CATALOG: dict[str, tuple[str, ...]] = {
    "overview": ("summary", "recent_activity"),
    "properties": ("list", "create", "edit", "location", "seo"),
    "saved_locations": ("list", "manage"),
    "confidential": ("owner_info", "negotiations"),
    "coding": ("prefixes", "history"),
    "ad_templates": ("preview", "editor", "history"),
    "reports": ("analytics", "system_logs"),
    "content": ("homepage", "media_archive", "about_contact"),
    "messages": ("list", "publish", "stats"),
    "visibility": ("public_sections", "admin_sections"),
    "bots": ("channels", "proxies", "publish_queue"),
    "chatbot": ("settings", "prompts", "logs"),
    "requests": ("inbox", "convert"),
    "user_logins": ("accounts", "roles", "sessions", "login_events"),
    "settings": ("general", "seo_center", "android_app", "security"),
    "map_settings": ("styles", "display", "tools", "providers"),
    "panel_layout": ("pinning", "reorder", "groups"),
    "data_purge": ("soft_delete", "restore", "permanent_delete", "audit_logs"),
}


class AdminRole(UUIDTimeStampedModel):
    """Reusable customizable RBAC role defining drawers, CRUD actions, sub-sections, and standalone actions."""

    slug = models.SlugField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    is_system = models.BooleanField(default=False)
    drawer_permissions = models.JSONField(default=list, blank=True)
    crud_permissions = models.JSONField(default=dict, blank=True)
    action_permissions = models.JSONField(default=list, blank=True)
    subsection_permissions = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_admin_roles"
        ordering = ["-is_system", "name"]
        verbose_name = "نقش مدیریتی"
        verbose_name_plural = "نقش های مدیریتی"

    def __str__(self) -> str:
        return f"{self.name} ({self.slug})"


class AdminUser(UUIDTimeStampedModel):
    """Completely isolated administrative account (max 100 accounts enforced)."""

    class Role(models.TextChoices):
        SUPER_ADMIN = "super_admin", "مدیر کل"
        ADMIN = "admin", "مدیر سیستم"
        EDITOR = "editor", "اپراتور / ویرایشگر"
        ADVISOR = "advisor", "کارشناس فایل"

    username = models.CharField(max_length=64, unique=True, db_index=True)
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    phone = models.CharField(max_length=15, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.EDITOR)
    custom_role = models.ForeignKey(
        AdminRole,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="admin_users",
    )
    permissions = models.JSONField(default=list, blank=True)
    granular_permissions = models.JSONField(default=dict, blank=True)
    password = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True)
    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_login_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_admin_users"
        verbose_name = "مدیر سیستم"
        verbose_name_plural = "مدیران سیستم"

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_primary_admin(self) -> bool:
        return self.role == self.Role.SUPER_ADMIN

    def set_password(self, raw_password: str) -> None:
        self.password = make_password(raw_password)

    def verify_password(self, raw_password: str) -> bool:
        return check_password(raw_password, self.password)

    def clean(self) -> None:
        super().clean()
        if self._state.adding:
            max_admins = load_central_config().max_admin_accounts
            if AdminUser.objects.count() >= max_admins:
                raise ValidationError(f"سقف مجاز تعداد مدیران ({max_admins} حساب) تکمیل شده است.")

    def __str__(self) -> str:
        return f"{self.username} ({self.get_role_display()})"


class AdminPanelPreference(UUIDTimeStampedModel):
    """Per-admin independent sidebar pinning, ordering, custom groups, and hidden drawers."""

    admin_user = models.OneToOneField(
        AdminUser, on_delete=models.CASCADE, related_name="panel_preference"
    )
    pinned_sections = models.JSONField(default=list, blank=True)
    layout_config = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_admin_panel_preferences"
        verbose_name = "چیدمان پنل مدیر"
        verbose_name_plural = "چیدمان پنل مدیران"

    def __str__(self) -> str:
        return f"PanelPreference({self.admin_user.username})"


class AdminTOTPConfig(UUIDTimeStampedModel):
    """Optional TOTP configuration (disabled by default) with encrypted secret."""

    admin_user = models.OneToOneField(
        AdminUser, on_delete=models.CASCADE, related_name="totp_config"
    )
    secret_encrypted = models.TextField()
    is_enabled = models.BooleanField(default=False)
    enabled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_admin_totp_configs"


class AdminRecoveryCode(UUIDTimeStampedModel):
    """One-time hashed recovery codes for admin TOTP."""

    admin_user = models.ForeignKey(
        AdminUser, on_delete=models.CASCADE, related_name="recovery_codes"
    )
    code_hash = models.CharField(max_length=255)
    is_used = models.BooleanField(default=False)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_admin_recovery_codes"


class OTPChallenge(UUIDTimeStampedModel):
    """Hashed one-time SMS verification challenges (never stores plaintext OTP)."""

    class Purpose(models.TextChoices):
        REGISTER_VERIFY = "register_verify", "تایید ثبت نام"
        LOGIN_OTP = "login_otp", "ورود پیامکی"
        PASSWORD_RESET = "password_reset", "بازیابی رمز عبور"

    phone = models.CharField(max_length=15, db_index=True)
    purpose = models.CharField(max_length=24, choices=Purpose.choices)
    code_hash = models.CharField(max_length=255)
    attempts_count = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    expires_at = models.DateTimeField(db_index=True)
    consumed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_otp_challenges"
        indexes = [
            models.Index(fields=("phone", "purpose", "expires_at")),
        ]


class AuthSession(UUIDTimeStampedModel):
    """Revocable session tracking for both customer and admin JWT tokens."""

    class SubjectType(models.TextChoices):
        CUSTOMER = "customer", "کاربر عادی"
        ADMIN = "admin", "مدیر سیستم"

    subject_type = models.CharField(max_length=16, choices=SubjectType.choices, db_index=True)
    subject_id = models.UUIDField(db_index=True)
    refresh_jti = models.CharField(max_length=128, unique=True)
    device_label = models.CharField(max_length=160, blank=True)
    ip_masked = models.CharField(max_length=64, blank=True)
    is_revoked = models.BooleanField(default=False, db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()
    last_active_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "kashaneh_auth_sessions"
        indexes = [
            models.Index(fields=("subject_type", "subject_id", "is_revoked")),
        ]


class UserLoginEvent(UUIDTimeStampedModel):
    """Non-sensitive audit record of customer sign-ins, registrations, and sign-outs."""

    class EventType(models.TextChoices):
        LOGIN_PASSWORD = "login_password", "ورود با رمز عبور"
        LOGIN_OTP = "login_otp", "ورود با کد یکبار مصرف"
        REGISTER = "register", "ثبت نام و ورود"
        LOGOUT = "logout", "خروج از حساب"

    class Status(models.TextChoices):
        SUCCESS = "success", "موفق"
        FAILED = "failed", "ناموفق"

    customer = models.ForeignKey(
        CustomerUser,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="login_events",
    )
    user_name = models.CharField(max_length=160, blank=True)
    phone = models.CharField(max_length=15, db_index=True)
    role = models.CharField(max_length=20, default="user")
    event_type = models.CharField(
        max_length=24, choices=EventType.choices, default=EventType.LOGIN_PASSWORD, db_index=True
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.SUCCESS, db_index=True
    )
    method_label = models.CharField(max_length=80, blank=True)
    ip_masked = models.CharField(max_length=64, blank=True)
    device_label = models.CharField(max_length=160, blank=True)

    class Meta:
        db_table = "kashaneh_user_login_events"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=("phone", "-created_at")),
            models.Index(fields=("event_type", "-created_at")),
        ]


class SmsIrConfig(UUIDTimeStampedModel):
    """Singleton configuration for dedicated SMS.ir OTP gateway with strict sandbox/production isolation."""

    class Environment(models.TextChoices):
        SANDBOX = "sandbox", "سندباکس (تست)"
        PRODUCTION = "production", "عملیاتی (پروداکشن)"

    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    enabled = models.BooleanField(default=True)
    environment = models.CharField(
        max_length=16, choices=Environment.choices, default=Environment.SANDBOX
    )
    sandbox_api_key_encrypted = models.TextField(blank=True)
    production_api_key_encrypted = models.TextField(blank=True)
    sandbox_template_id = models.PositiveIntegerField(default=123456)
    production_template_id = models.PositiveIntegerField(null=True, blank=True)
    parameter_name = models.CharField(max_length=40, default="Code")
    selected_line_number = models.CharField(max_length=32, blank=True)
    otp_length = models.PositiveSmallIntegerField(default=5)
    otp_expiry_seconds = models.PositiveIntegerField(default=120)
    otp_resend_cooldown_seconds = models.PositiveIntegerField(default=60)
    otp_max_attempts = models.PositiveSmallIntegerField(default=5)
    otp_max_resends_per_window = models.PositiveSmallIntegerField(default=5)
    last_tested_at = models.DateTimeField(null=True, blank=True)
    last_test_status = models.CharField(max_length=24, default="not_tested")
    last_error_message = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_smsir_config"
        verbose_name = "تنظیمات درگاه SMS.ir"
        verbose_name_plural = "تنظیمات درگاه SMS.ir"


class SmsIrSandboxTemplate(UUIDTimeStampedModel):
    """Isolated sandbox-only verification templates so sandbox testing never touches production."""

    template_id = models.PositiveIntegerField(unique=True)
    name = models.CharField(max_length=120)
    content = models.TextField()
    parameter_name = models.CharField(max_length=40, default="Code")
    template_type = models.PositiveSmallIntegerField(default=1)
    status = models.PositiveSmallIntegerField(default=2)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_smsir_sandbox_templates"
        ordering = ["template_id"]


class SmsIrMessageLog(UUIDTimeStampedModel):
    """Persistent SMS.ir dispatch and delivery report history surviving template edits/deletes."""

    message_id = models.CharField(max_length=64, blank=True, db_index=True)
    phone_masked = models.CharField(max_length=24, db_index=True)
    purpose = models.CharField(max_length=32, default="login_otp")
    environment = models.CharField(
        max_length=16, choices=SmsIrConfig.Environment.choices, default=SmsIrConfig.Environment.SANDBOX
    )
    template_id = models.PositiveIntegerField(null=True, blank=True)
    template_name_snapshot = models.CharField(max_length=140, blank=True)
    line_number = models.CharField(max_length=32, blank=True)
    send_status = models.CharField(max_length=24, default="pending")
    gateway_status_code = models.IntegerField(null=True, blank=True)
    delivery_state = models.PositiveSmallIntegerField(null=True, blank=True)
    delivery_label = models.CharField(max_length=120, blank=True)
    error_message = models.TextField(blank=True)
    last_checked_at = models.DateTimeField(null=True, blank=True)
    otp_challenge = models.ForeignKey(
        OTPChallenge,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sms_logs",
    )

    class Meta:
        db_table = "kashaneh_smsir_message_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=("environment", "-created_at")),
            models.Index(fields=("send_status", "-created_at")),
        ]

