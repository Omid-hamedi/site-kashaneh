"""Domain services for customer auth, independent admin auth, custom RBAC roles, panel preferences, OTP, TOTP, and sessions."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone as dt_timezone
from typing import Any

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError

from apps.audit.models import AuditLog
from config.central_config import load_central_config
from config.env import env_str

from .crypto import (
    build_totp_provisioning_uri,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_numeric_otp,
    generate_recovery_codes,
    generate_totp_base32_secret,
    hash_otp_code,
    hash_recovery_code,
    mask_ip_address,
    mask_phone_number,
    normalize_iran_phone,
    verify_otp_hash,
    verify_recovery_code,
    verify_totp_code,
)
from .models import (
    ADMIN_ACTION_KEYS,
    ADMIN_CRUD_ACTIONS,
    ADMIN_PERMISSION_KEYS,
    ADMIN_SUBSECTION_CATALOG,
    AdminPanelPreference,
    AdminRecoveryCode,
    AdminRole,
    AdminTOTPConfig,
    AdminUser,
    AuthSession,
    CustomerUser,
    OTPChallenge,
    UserLoginEvent,
)
from .sms import get_sms_provider
from .tokens import ScopedTokenService, TokenValidationError


def _otp_pepper() -> str:
    return env_str("DJANGO_SECRET_KEY", "CHANGE_ME_DEV_ONLY_FALLBACK_KEY_NOT_FOR_PROD")


def _totp_key() -> str:
    return env_str("TOTP_ENCRYPTION_KEY", _otp_pepper())


def _write_audit(
    *,
    level: str,
    actor_type: str,
    actor_label: str,
    action: str,
    details: str,
    ip: str | None = None,
    module: str = "auth",
) -> None:
    AuditLog.objects.create(
        level=level,
        module=module,
        actor_type=actor_type,
        actor_label=actor_label,
        action=action,
        details=details,
        ip_masked=mask_ip_address(ip),
    )


def _record_user_login_event(
    *,
    customer: CustomerUser | None = None,
    user_name: str = "",
    phone: str,
    event_type: str,
    status_val: str = UserLoginEvent.Status.SUCCESS,
    method_label: str = "",
    ip_address: str | None = None,
    device_label: str = "",
) -> UserLoginEvent:
    resolved_name = user_name.strip() or (customer.full_name if customer else "کاربر")
    return UserLoginEvent.objects.create(
        customer=customer,
        user_name=resolved_name[:160],
        phone=phone[:15],
        role="user",
        event_type=event_type,
        status=status_val,
        method_label=method_label[:80],
        ip_masked=mask_ip_address(ip_address),
        device_label=(device_label or "")[:160],
    )


def record_customer_logout_event(
    *,
    customer: CustomerUser,
    ip_address: str | None = None,
    device_label: str = "",
) -> UserLoginEvent:
    return _record_user_login_event(
        customer=customer,
        user_name=customer.full_name,
        phone=customer.phone,
        event_type=UserLoginEvent.EventType.LOGOUT,
        status_val=UserLoginEvent.Status.SUCCESS,
        method_label="خروج از حساب",
        ip_address=ip_address,
        device_label=device_label,
    )


def _issue_session_and_tokens(
    *,
    subject_id: str,
    subject_type: str,
    role: str,
    device_label: str = "",
    ip_address: str | None = None,
) -> tuple[AuthSession, dict[str, Any]]:
    token_svc = ScopedTokenService()
    session = AuthSession(
        subject_type=subject_type,
        subject_id=subject_id,
        refresh_jti=secrets.token_hex(16),
        device_label=device_label[:160],
        ip_masked=mask_ip_address(ip_address),
        expires_at=timezone.now() + timedelta(days=7),
    )
    pair = token_svc.issue_token_pair(
        subject_id=str(subject_id),
        scope=subject_type,
        role=role,
        session_id=str(session.id),
        refresh_jti=session.refresh_jti,
    )
    session.expires_at = datetime.fromtimestamp(pair["refresh_expires_ts"], tz=dt_timezone.utc)
    session.save()
    return session, pair


def request_otp_challenge(*, raw_phone: str, purpose: str, ip_address: str | None = None) -> dict[str, Any]:
    cfg = load_central_config()
    try:
        phone = normalize_iran_phone(raw_phone)
    except ValueError as exc:
        raise ValidationError({"phone": str(exc)}) from exc

    if purpose not in OTPChallenge.Purpose.values:
        raise ValidationError({"purpose": "نوع درخواست کد تایید نامعتبر است."})

    now = timezone.now()
    cooldown_cutoff = now - timedelta(seconds=cfg.otp_resend_cooldown_seconds)
    recent = OTPChallenge.objects.filter(
        phone=phone, purpose=purpose, created_at__gt=cooldown_cutoff
    ).exists()
    if recent:
        raise ValidationError(
            {
                "phone": f"لطفا پیش از درخواست مجدد، {cfg.otp_resend_cooldown_seconds} ثانیه صبر کنید."
            }
        )

    code = generate_numeric_otp(6)
    code_digest = hash_otp_code(phone, purpose, code, _otp_pepper())

    with transaction.atomic():
        OTPChallenge.objects.filter(
            phone=phone, purpose=purpose, consumed_at__isnull=True
        ).update(consumed_at=now)
        OTPChallenge.objects.create(
            phone=phone,
            purpose=purpose,
            code_hash=code_digest,
            max_attempts=cfg.otp_max_attempts,
            expires_at=now + timedelta(seconds=cfg.otp_expiry_seconds),
        )

    delivery = get_sms_provider().send_otp(phone, code, purpose)
    _write_audit(
        level="info" if delivery.delivered else "warning",
        actor_type="customer",
        actor_label=mask_phone_number(phone),
        action=f"درخواست کد تایید پیامکی ({purpose})",
        details=f"provider={delivery.provider}, delivered={delivery.delivered}",
        ip=ip_address,
    )
    if not delivery.delivered:
        raise ValidationError({"detail": delivery.detail})

    return {
        "message": "کد تایید به شماره همراه شما ارسال شد.",
        "expires_in_seconds": cfg.otp_expiry_seconds,
        "cooldown_seconds": cfg.otp_resend_cooldown_seconds,
    }


def verify_and_consume_otp(*, raw_phone: str, purpose: str, code: str) -> str:
    try:
        phone = normalize_iran_phone(raw_phone)
    except ValueError as exc:
        raise ValidationError({"phone": str(exc)}) from exc

    now = timezone.now()
    with transaction.atomic():
        challenge = (
            OTPChallenge.objects.select_for_update()
            .filter(phone=phone, purpose=purpose, consumed_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if not challenge:
            raise ValidationError({"code": "کد تایید فعالی یافت نشد. لطفا مجددا درخواست دهید."})
        if challenge.expires_at <= now:
            challenge.consumed_at = now
            challenge.save(update_fields=["consumed_at", "updated_at"])
            raise ValidationError({"code": "مهلت اعتبار کد تایید به پایان رسیده است."})
        if challenge.attempts_count >= challenge.max_attempts:
            challenge.consumed_at = now
            challenge.save(update_fields=["consumed_at", "updated_at"])
            raise ValidationError({"code": "تعداد تلاش های ناموفق بیش از حد مجاز بوده است."})

        is_valid = verify_otp_hash(phone, purpose, code.strip(), challenge.code_hash, _otp_pepper())
        if not is_valid:
            challenge.attempts_count += 1
            if challenge.attempts_count >= challenge.max_attempts:
                challenge.consumed_at = now
            challenge.save(update_fields=["attempts_count", "consumed_at", "updated_at"])
            raise ValidationError({"code": "کد تایید واردشده نادرست است."})

        challenge.consumed_at = now
        challenge.save(update_fields=["consumed_at", "updated_at"])

    return phone


def register_customer(
    *,
    first_name: str,
    last_name: str,
    raw_phone: str,
    password: str,
    ip_address: str | None = None,
    device_label: str = "",
) -> dict[str, Any]:
    try:
        phone = normalize_iran_phone(raw_phone)
    except ValueError as exc:
        raise ValidationError({"phone": str(exc)}) from exc

    if CustomerUser.objects.filter(phone=phone).exists():
        raise ValidationError({"phone": "این شماره تلفن قبلا در سامانه ثبت شده است."})

    with transaction.atomic():
        user = CustomerUser(
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            phone=phone,
            is_phone_verified=False,
            is_active=True,
            last_login_at=timezone.now(),
        )
        user.set_password(password)
        user.save()

    otp_info = request_otp_challenge(
        raw_phone=phone,
        purpose=OTPChallenge.Purpose.REGISTER_VERIFY,
        ip_address=ip_address,
    )
    _, pair = _issue_session_and_tokens(
        subject_id=str(user.id),
        subject_type=AuthSession.SubjectType.CUSTOMER,
        role="user",
        device_label=device_label,
        ip_address=ip_address,
    )
    _write_audit(
        level="info",
        actor_type="customer",
        actor_label=mask_phone_number(phone),
        action="ثبت نام کاربر عادی",
        details="حساب کاربری با ۴ فیلد استاندارد ایجاد و کد تایید پیامکی ارسال شد.",
        ip=ip_address,
    )
    _record_user_login_event(
        customer=user,
        user_name=user.full_name,
        phone=phone,
        event_type=UserLoginEvent.EventType.REGISTER,
        status_val=UserLoginEvent.Status.SUCCESS,
        method_label="ثبت نام و ورود خودکار",
        ip_address=ip_address,
        device_label=device_label,
    )
    return {
        "access": pair["access"],
        "refresh": pair["refresh"],
        "user": user,
        "verification": otp_info,
    }


def login_customer_with_password(
    *,
    raw_phone: str,
    password: str,
    ip_address: str | None = None,
    device_label: str = "",
) -> dict[str, Any]:
    try:
        phone = normalize_iran_phone(raw_phone)
    except ValueError as exc:
        raise ValidationError({"phone": str(exc)}) from exc

    user = CustomerUser.objects.filter(phone=phone).first()
    if not user or not user.verify_password(password):
        _write_audit(
            level="warning",
            actor_type="customer",
            actor_label=mask_phone_number(phone),
            action="تلاش ناموفق ورود کاربر با رمز عبور",
            details="شماره تلفن یا رمز عبور اشتباه بود.",
            ip=ip_address,
        )
        _record_user_login_event(
            customer=user,
            user_name=user.full_name if user else "کاربر ناشناس",
            phone=phone,
            event_type=UserLoginEvent.EventType.LOGIN_PASSWORD,
            status_val=UserLoginEvent.Status.FAILED,
            method_label="ورود با رمز عبور",
            ip_address=ip_address,
            device_label=device_label,
        )
        raise AuthenticationFailed("شماره تلفن یا رمز عبور نادرست است.")
    if not user.is_active:
        raise PermissionDenied("حساب کاربری شما غیرفعال شده است.")

    user.last_login_at = timezone.now()
    user.save(update_fields=["last_login_at", "updated_at"])

    _, pair = _issue_session_and_tokens(
        subject_id=str(user.id),
        subject_type=AuthSession.SubjectType.CUSTOMER,
        role="user",
        device_label=device_label,
        ip_address=ip_address,
    )
    _write_audit(
        level="info",
        actor_type="customer",
        actor_label=mask_phone_number(phone),
        action="ورود کاربر با رمز عبور",
        details="نشست کاربر صادر شد.",
        ip=ip_address,
    )
    _record_user_login_event(
        customer=user,
        user_name=user.full_name,
        phone=phone,
        event_type=UserLoginEvent.EventType.LOGIN_PASSWORD,
        status_val=UserLoginEvent.Status.SUCCESS,
        method_label="ورود با رمز عبور",
        ip_address=ip_address,
        device_label=device_label,
    )
    return {"access": pair["access"], "refresh": pair["refresh"], "user": user}


def login_customer_with_otp(
    *,
    raw_phone: str,
    code: str,
    ip_address: str | None = None,
    device_label: str = "",
) -> dict[str, Any]:
    phone = verify_and_consume_otp(
        raw_phone=raw_phone,
        purpose=OTPChallenge.Purpose.LOGIN_OTP,
        code=code,
    )
    user = CustomerUser.objects.filter(phone=phone).first()
    if not user:
        raise AuthenticationFailed("حساب کاربری با این شماره یافت نشد. ابتدا ثبت نام کنید.")
    if not user.is_active:
        raise PermissionDenied("حساب کاربری شما غیرفعال شده است.")

    user.is_phone_verified = True
    user.last_login_at = timezone.now()
    user.save(update_fields=["is_phone_verified", "last_login_at", "updated_at"])

    _, pair = _issue_session_and_tokens(
        subject_id=str(user.id),
        subject_type=AuthSession.SubjectType.CUSTOMER,
        role="user",
        device_label=device_label,
        ip_address=ip_address,
    )
    _write_audit(
        level="info",
        actor_type="customer",
        actor_label=mask_phone_number(phone),
        action="ورود کاربر با OTP پیامکی",
        details="شماره تلفن تایید و نشست کاربر صادر شد.",
        ip=ip_address,
    )
    _record_user_login_event(
        customer=user,
        user_name=user.full_name,
        phone=phone,
        event_type=UserLoginEvent.EventType.LOGIN_OTP,
        status_val=UserLoginEvent.Status.SUCCESS,
        method_label="ورود با کد یکبار مصرف",
        ip_address=ip_address,
        device_label=device_label,
    )
    return {"access": pair["access"], "refresh": pair["refresh"], "user": user}


def verify_customer_registration_phone(*, raw_phone: str, code: str) -> CustomerUser:
    phone = verify_and_consume_otp(
        raw_phone=raw_phone,
        purpose=OTPChallenge.Purpose.REGISTER_VERIFY,
        code=code,
    )
    user = CustomerUser.objects.filter(phone=phone).first()
    if not user:
        raise ValidationError({"phone": "کاربر یافت نشد."})
    user.is_phone_verified = True
    user.save(update_fields=["is_phone_verified", "updated_at"])
    return user


def confirm_customer_password_reset(*, raw_phone: str, code: str, new_password: str) -> None:
    phone = verify_and_consume_otp(
        raw_phone=raw_phone,
        purpose=OTPChallenge.Purpose.PASSWORD_RESET,
        code=code,
    )
    user = CustomerUser.objects.filter(phone=phone).first()
    if not user:
        raise ValidationError({"phone": "حساب کاربری با این شماره یافت نشد."})
    user.set_password(new_password)
    user.is_phone_verified = True
    user.save(update_fields=["password", "is_phone_verified", "updated_at"])
    AuthSession.objects.filter(
        subject_type=AuthSession.SubjectType.CUSTOMER,
        subject_id=user.id,
        is_revoked=False,
    ).update(is_revoked=True, revoked_at=timezone.now())


def login_admin(
    *,
    username: str,
    password: str,
    totp_code: str = "",
    recovery_code: str = "",
    ip_address: str | None = None,
    device_label: str = "",
) -> dict[str, Any]:
    cfg = load_central_config()
    clean_username = username.strip().lower()
    now = timezone.now()

    admin = AdminUser.objects.select_related("custom_role").filter(username=clean_username).first()
    if not admin:
        _write_audit(
            level="warning",
            actor_type="admin",
            actor_label=clean_username or "unknown",
            action="تلاش ناموفق ورود مدیر",
            details="نام کاربری مدیریت یافت نشد.",
            ip=ip_address,
        )
        raise AuthenticationFailed("نام کاربری یا رمز عبور مدیریت نادرست است.")

    if admin.locked_until and admin.locked_until > now:
        raise PermissionDenied("حساب مدیریت به دلیل تلاش های ناموفق موقتا قفل شده است.")

    if not admin.verify_password(password):
        admin.failed_login_attempts += 1
        update_fields = ["failed_login_attempts", "updated_at"]
        if admin.failed_login_attempts >= cfg.admin_login_max_attempts:
            admin.locked_until = now + timedelta(seconds=cfg.admin_lockout_seconds)
            admin.failed_login_attempts = 0
            update_fields.append("locked_until")
        admin.save(update_fields=update_fields)
        _write_audit(
            level="warning",
            actor_type="admin",
            actor_label=admin.username,
            action="رمز عبور اشتباه در ورود مدیر",
            details="تلاش ناموفق ثبت شد.",
            ip=ip_address,
        )
        raise AuthenticationFailed("نام کاربری یا رمز عبور مدیریت نادرست است.")

    if not admin.is_active:
        raise PermissionDenied("این حساب مدیریتی غیرفعال است.")

    totp_cfg = AdminTOTPConfig.objects.filter(admin_user=admin, is_enabled=True).first()
    if totp_cfg:
        if totp_code.strip():
            secret_b32 = decrypt_totp_secret(totp_cfg.secret_encrypted, _totp_key())
            if not verify_totp_code(secret_b32, totp_code):
                raise AuthenticationFailed("کد تایید دومرحله ای (TOTP) نامعتبر است.")
        elif recovery_code.strip():
            with transaction.atomic():
                unused_codes = AdminRecoveryCode.objects.select_for_update().filter(
                    admin_user=admin, is_used=False
                )
                matched = None
                for rc in unused_codes:
                    if verify_recovery_code(recovery_code, rc.code_hash, _otp_pepper()):
                        matched = rc
                        break
                if not matched:
                    raise AuthenticationFailed("کد بازیابی نامعتبر یا قبلا استفاده شده است.")
                matched.is_used = True
                matched.used_at = now
                matched.save(update_fields=["is_used", "used_at", "updated_at"])
        else:
            raise PermissionDenied(
                {
                    "detail": "برای ورود این حساب مدیر، کد تایید دومرحله ای (TOTP) الزامی است.",
                    "totp_required": True,
                }
            )

    admin.failed_login_attempts = 0
    admin.locked_until = None
    admin.last_login_at = now
    admin.save(update_fields=["failed_login_attempts", "locked_until", "last_login_at", "updated_at"])

    _, pair = _issue_session_and_tokens(
        subject_id=str(admin.id),
        subject_type=AuthSession.SubjectType.ADMIN,
        role=admin.role,
        device_label=device_label,
        ip_address=ip_address,
    )
    _write_audit(
        level="info",
        actor_type="admin",
        actor_label=admin.username,
        action="ورود موفق مدیر به پنل مدیریت",
        details=f"role={admin.role}",
        ip=ip_address,
    )
    return {"access": pair["access"], "refresh": pair["refresh"], "user": admin}


def setup_admin_totp(admin: AdminUser) -> dict[str, Any]:
    secret_b32 = generate_totp_base32_secret()
    encrypted = encrypt_totp_secret(secret_b32, _totp_key())
    recovery_plain = generate_recovery_codes(8)

    with transaction.atomic():
        AdminTOTPConfig.objects.update_or_create(
            admin_user=admin,
            defaults={
                "secret_encrypted": encrypted,
                "is_enabled": False,
                "enabled_at": None,
            },
        )
        AdminRecoveryCode.objects.filter(admin_user=admin).delete()
        AdminRecoveryCode.objects.bulk_create(
            [
                AdminRecoveryCode(
                    admin_user=admin,
                    code_hash=hash_recovery_code(code, _otp_pepper()),
                )
                for code in recovery_plain
            ]
        )

    uri = build_totp_provisioning_uri(secret_b32, admin.username)
    return {
        "provisioning_uri": uri,
        "manual_secret": secret_b32,
        "recovery_codes": recovery_plain,
        "is_enabled": False,
    }


def enable_admin_totp(admin: AdminUser, code: str) -> None:
    totp_cfg = AdminTOTPConfig.objects.filter(admin_user=admin).first()
    if not totp_cfg:
        raise ValidationError({"detail": "ابتدا مرحله راه اندازی TOTP را انجام دهید."})
    secret_b32 = decrypt_totp_secret(totp_cfg.secret_encrypted, _totp_key())
    if not verify_totp_code(secret_b32, code):
        raise ValidationError({"code": "کد واردشده با کلید TOTP تطابق ندارد."})
    totp_cfg.is_enabled = True
    totp_cfg.enabled_at = timezone.now()
    totp_cfg.save(update_fields=["is_enabled", "enabled_at", "updated_at"])
    _write_audit(
        level="info",
        actor_type="admin",
        actor_label=admin.username,
        action="فعال سازی TOTP مدیریت",
        details="احراز هویت دومرحله ای مدیر فعال شد.",
    )


def disable_admin_totp(admin: AdminUser, password: str, code: str) -> None:
    if not admin.verify_password(password):
        raise AuthenticationFailed("رمز عبور نادرست است.")
    totp_cfg = AdminTOTPConfig.objects.filter(admin_user=admin, is_enabled=True).first()
    if not totp_cfg:
        raise ValidationError({"detail": "TOTP برای این حساب فعال نیست."})
    secret_b32 = decrypt_totp_secret(totp_cfg.secret_encrypted, _totp_key())
    if not verify_totp_code(secret_b32, code):
        raise ValidationError({"code": "کد TOTP نامعتبر است."})
    totp_cfg.is_enabled = False
    totp_cfg.save(update_fields=["is_enabled", "updated_at"])
    _write_audit(
        level="warning",
        actor_type="admin",
        actor_label=admin.username,
        action="غیرفعال سازی TOTP مدیریت",
        details="احراز هویت دومرحله ای غیرفعال شد.",
    )


def refresh_scoped_token(*, refresh_token: str, expected_scope: str) -> dict[str, Any]:
    token_svc = ScopedTokenService()
    try:
        payload = token_svc.decode_jwt(
            refresh_token, expected_scope=expected_scope, expected_token_type="refresh"
        )
    except TokenValidationError as exc:
        raise AuthenticationFailed(str(exc)) from exc

    with transaction.atomic():
        session = (
            AuthSession.objects.select_for_update()
            .filter(
                id=payload.get("sid"),
                subject_type=expected_scope,
                subject_id=payload.get("sub"),
                refresh_jti=payload.get("jti"),
                is_revoked=False,
                expires_at__gt=timezone.now(),
            )
            .first()
        )
        if not session:
            raise AuthenticationFailed("توکن بازآوری نامعتبر است یا نشست لغو شده است.")

        new_jti = secrets.token_hex(16)
        pair = token_svc.issue_token_pair(
            subject_id=str(session.subject_id),
            scope=expected_scope,
            role=str(payload.get("role")),
            session_id=str(session.id),
            refresh_jti=new_jti,
        )
        session.refresh_jti = new_jti
        session.expires_at = datetime.fromtimestamp(pair["refresh_expires_ts"], tz=dt_timezone.utc)
        session.save(update_fields=["refresh_jti", "expires_at", "last_active_at", "updated_at"])

    return {"access": pair["access"], "refresh": pair["refresh"]}


def revoke_auth_session(*, session_id: str, actor_label: str, actor_type: str) -> None:
    updated = AuthSession.objects.filter(id=session_id, is_revoked=False).update(
        is_revoked=True, revoked_at=timezone.now()
    )
    if not updated:
        raise ValidationError({"detail": "نشست فعال مورد نظر یافت نشد."})
    _write_audit(
        level="warning",
        actor_type=actor_type,
        actor_label=actor_label,
        action="لغو نشست فعال",
        details=f"session_id={session_id}",
    )


def _sanitize_permissions_list(raw_perms: list[str] | None) -> list[str]:
    if not raw_perms:
        return []
    allowed = set(ADMIN_PERMISSION_KEYS)
    seen: set[str] = set()
    result: list[str] = []
    for item in raw_perms:
        key = str(item).strip()
        if key not in allowed:
            raise ValidationError({"permissions": f"مجوز دسترسی نامعتبر است: {key}"})
        if key not in seen:
            seen.add(key)
            result.append(key)
    return result


def _sanitize_crud_permissions(raw_crud: Any) -> dict[str, dict[str, bool]]:
    if not isinstance(raw_crud, dict):
        return {}
    allowed_keys = set(ADMIN_PERMISSION_KEYS)
    cleaned: dict[str, dict[str, bool]] = {}
    for key, val in raw_crud.items():
        if key not in allowed_keys or not isinstance(val, dict):
            continue
        cleaned[key] = {
            act: bool(val.get(act, True))
            for act in ADMIN_CRUD_ACTIONS
        }
    return cleaned


def _sanitize_action_permissions(raw_actions: Any) -> list[str]:
    if not isinstance(raw_actions, list):
        return []
    allowed = set(ADMIN_ACTION_KEYS)
    seen: set[str] = set()
    result: list[str] = []
    for item in raw_actions:
        key = str(item).strip()
        if key in allowed and key not in seen:
            seen.add(key)
            result.append(key)
    return result


def _sanitize_subsection_permissions(raw_subs: Any) -> dict[str, list[str]]:
    if not isinstance(raw_subs, dict):
        return {}
    cleaned: dict[str, list[str]] = {}
    for key, valid_subs in ADMIN_SUBSECTION_CATALOG.items():
        if key in raw_subs and isinstance(raw_subs[key], list):
            allowed = set(valid_subs)
            cleaned[key] = [s for s in valid_subs if s in set(raw_subs[key]) & allowed]
    return cleaned


def _sanitize_granular_permissions(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    cleaned: dict[str, Any] = {}
    if "useCustomDrawers" in raw:
        cleaned["useCustomDrawers"] = bool(raw["useCustomDrawers"])
    if "inheritRoleDrawers" in raw:
        cleaned["inheritRoleDrawers"] = bool(raw["inheritRoleDrawers"])
    if "crud" in raw:
        cleaned["crud"] = _sanitize_crud_permissions(raw.get("crud"))
    if "actions" in raw and isinstance(raw.get("actions"), list):
        cleaned["actions"] = _sanitize_action_permissions(raw.get("actions"))
    if "actionOverrides" in raw and isinstance(raw.get("actionOverrides"), dict):
        cleaned["actionOverrides"] = {
            k: bool(v)
            for k, v in raw["actionOverrides"].items()
            if k in set(ADMIN_ACTION_KEYS) and isinstance(v, bool)
        }
    if "subsections" in raw:
        cleaned["subsections"] = _sanitize_subsection_permissions(raw.get("subsections"))
    return cleaned


def ensure_default_system_roles() -> None:
    defaults = [
        {
            "slug": "property_manager",
            "name": "مدیر فایل و آگهی ها",
            "description": "مدیریت کامل فایل های ملکی، قالب های انتشار آگهی، کدگذاری و کتابخانه رسانه",
            "drawer_permissions": ["overview", "properties", "ad_templates", "saved_locations", "coding", "content", "panel_layout"],
            "action_permissions": ["batch_media_delete", "publish_bot"],
        },
        {
            "slug": "seo_content_specialist",
            "name": "کارشناس سئو و محتوا",
            "description": "مدیریت محتوای صفحات، آرشیو رسانه و مرکز سئو بدون دسترسی به اطلاعات محرمانه",
            "drawer_permissions": ["overview", "content", "settings", "messages", "panel_layout"],
            "crud_permissions": {
                "settings": {"view": True, "create": True, "edit": True, "delete": False},
                "content": {"view": True, "create": True, "edit": True, "delete": False},
            },
            "action_permissions": ["manage_seo"],
        },
        {
            "slug": "advisor_viewer",
            "name": "کارشناس مشاور (مشاهده و ثبت فایل)",
            "description": "ثبت فایل جدید و پیگیری درخواست مشتریان بدون دسترسی حذف",
            "drawer_permissions": ["overview", "properties", "requests", "saved_locations", "panel_layout"],
            "crud_permissions": {
                "properties": {"view": True, "create": True, "edit": True, "delete": False},
                "requests": {"view": True, "create": False, "edit": True, "delete": False},
            },
            "action_permissions": [],
        },
    ]
    for item in defaults:
        AdminRole.objects.get_or_create(
            slug=item["slug"],
            defaults={
                "name": item["name"],
                "description": item["description"],
                "is_system": True,
                "drawer_permissions": item["drawer_permissions"],
                "crud_permissions": item.get("crud_permissions", {}),
                "action_permissions": item.get("action_permissions", []),
                "subsection_permissions": {},
            },
        )


def list_admin_roles() -> list[AdminRole]:
    ensure_default_system_roles()
    return list(AdminRole.objects.all().order_by("-is_system", "name"))


def create_or_update_admin_role(
    *,
    actor: AdminUser,
    name: str,
    slug: str = "",
    description: str = "",
    drawer_permissions: list[str] | None = None,
    crud_permissions: dict[str, Any] | None = None,
    action_permissions: list[str] | None = None,
    subsection_permissions: dict[str, Any] | None = None,
    role_id: str | None = None,
) -> AdminRole:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به تعریف یا ویرایش نقش ها است.")
    clean_name = name.strip()
    if not clean_name:
        raise ValidationError({"name": "عنوان نقش الزامی است."})

    cleaned_drawers = _sanitize_permissions_list(drawer_permissions)
    cleaned_crud = _sanitize_crud_permissions(crud_permissions or {})
    cleaned_actions = _sanitize_action_permissions(action_permissions or [])
    cleaned_subs = _sanitize_subsection_permissions(subsection_permissions or {})

    if role_id:
        role_obj = AdminRole.objects.filter(id=role_id).first()
        if not role_obj:
            raise ValidationError({"id": "نقش مورد نظر یافت نشد."})
        if AdminRole.objects.exclude(id=role_obj.id).filter(name=clean_name).exists():
            raise ValidationError({"name": "نقشی با این عنوان قبلا ثبت شده است."})
        role_obj.name = clean_name
        role_obj.description = description.strip()
        role_obj.drawer_permissions = cleaned_drawers
        role_obj.crud_permissions = cleaned_crud
        role_obj.action_permissions = cleaned_actions
        role_obj.subsection_permissions = cleaned_subs
        role_obj.save()
        _write_audit(
            level="info",
            actor_type="admin",
            actor_label=actor.username,
            action=f"بروزرسانی نقش سفارشی {role_obj.name}",
            details=f"drawers={len(cleaned_drawers)}, actions={len(cleaned_actions)}",
            module="rbac",
        )
        return role_obj

    base_slug = slugify(slug or clean_name, allow_unicode=False) or f"role-{secrets.token_hex(3)}"
    candidate = base_slug[:64]
    while AdminRole.objects.filter(slug=candidate).exists():
        candidate = f"{base_slug[:54]}-{secrets.token_hex(2)}"
    if AdminRole.objects.filter(name=clean_name).exists():
        raise ValidationError({"name": "نقشی با این عنوان قبلا ثبت شده است."})

    role_obj = AdminRole.objects.create(
        slug=candidate,
        name=clean_name,
        description=description.strip(),
        is_system=False,
        drawer_permissions=cleaned_drawers,
        crud_permissions=cleaned_crud,
        action_permissions=cleaned_actions,
        subsection_permissions=cleaned_subs,
    )
    _write_audit(
        level="info",
        actor_type="admin",
        actor_label=actor.username,
        action=f"ایجاد نقش سفارشی {role_obj.name}",
        details=f"slug={role_obj.slug}, drawers={len(cleaned_drawers)}",
        module="rbac",
    )
    return role_obj


def delete_admin_role(*, actor: AdminUser, role_id: str) -> None:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به حذف نقش ها است.")
    role_obj = AdminRole.objects.filter(id=role_id).first()
    if not role_obj:
        raise ValidationError({"id": "نقش مورد نظر یافت نشد."})
    if role_obj.is_system:
        raise PermissionDenied("نقش های پایه سامانه قابل حذف نیستند اما قابل ویرایش هستند.")
    if role_obj.admin_users.exists():
        raise ValidationError({"detail": "این نقش به یک یا چند حساب مدیر اختصاص یافته است. ابتدا نقش کاربران مرتبط را تغییر دهید."})
    role_name = role_obj.name
    role_obj.delete()
    _write_audit(
        level="warning",
        actor_type="admin",
        actor_label=actor.username,
        action=f"حذف نقش سفارشی {role_name}",
        details=f"role_id={role_id}",
        module="rbac",
    )


def create_or_update_admin_account(
    *,
    actor: AdminUser,
    username: str,
    first_name: str,
    last_name: str,
    phone: str,
    role: str,
    password: str | None = None,
    is_active: bool = True,
    permissions: list[str] | None = None,
    custom_role_id: str | None = None,
    granular_permissions: dict[str, Any] | None = None,
    target_id: str | None = None,
) -> AdminUser:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به مدیریت حساب های مدیران است.")

    clean_username = username.strip().lower()
    if role not in AdminUser.Role.values:
        raise ValidationError({"role": "نقش مدیریتی نامعتبر است."})

    resolved_custom_role: AdminRole | None = None
    if custom_role_id:
        resolved_custom_role = AdminRole.objects.filter(id=custom_role_id).first()
        if not resolved_custom_role:
            raise ValidationError({"custom_role_id": "نقش سفارشی انتخاب شده یافت نشد."})

    if target_id:
        admin = AdminUser.objects.filter(id=target_id).first()
        if not admin:
            raise ValidationError({"id": "حساب مدیر یافت نشد."})
        if AdminUser.objects.exclude(id=admin.id).filter(username=clean_username).exists():
            raise ValidationError({"username": "این نام کاربری قبلا ثبت شده است."})

        if admin.role == AdminUser.Role.SUPER_ADMIN:
            if not is_active or role != AdminUser.Role.SUPER_ADMIN:
                raise PermissionDenied("حساب مدیر اصلی سامانه قابل غیرفعال سازی یا تغییر نقش نیست.")
            cleaned_perms = list(ADMIN_PERMISSION_KEYS)
            resolved_custom_role = None
            cleaned_granular: dict[str, Any] = {}
        else:
            if role == AdminUser.Role.SUPER_ADMIN:
                raise ValidationError({"role": "امکان ارتقای مدیر فرعی به مدیر اصلی دوم وجود ندارد."})
            if permissions is not None:
                cleaned_perms = _sanitize_permissions_list(permissions)
            elif resolved_custom_role is not None:
                cleaned_perms = _sanitize_permissions_list(resolved_custom_role.drawer_permissions)
            else:
                cleaned_perms = list(admin.permissions or [])
            cleaned_granular = (
                _sanitize_granular_permissions(granular_permissions)
                if granular_permissions is not None
                else dict(admin.granular_permissions or {})
            )

        admin.username = clean_username
        admin.first_name = first_name.strip()
        admin.last_name = last_name.strip()
        admin.phone = phone.strip()
        admin.role = role
        admin.is_active = is_active
        admin.permissions = cleaned_perms
        if custom_role_id is not None or admin.role == AdminUser.Role.SUPER_ADMIN:
            admin.custom_role = resolved_custom_role
        admin.granular_permissions = cleaned_granular
        if password:
            admin.set_password(password)
        admin.save()
        if not is_active:
            AuthSession.objects.filter(
                subject_type=AuthSession.SubjectType.ADMIN, subject_id=admin.id, is_revoked=False
            ).update(is_revoked=True, revoked_at=timezone.now())
        _write_audit(
            level="info",
            actor_type="admin",
            actor_label=actor.username,
            action=f"ویرایش حساب مدیر {admin.username}",
            details=f"role={admin.role}, custom_role={admin.custom_role.slug if admin.custom_role else '-'}, perms={len(cleaned_perms)}",
            module="rbac",
        )
        return admin

    if role == AdminUser.Role.SUPER_ADMIN:
        raise ValidationError({"role": "حساب های جدید فقط به عنوان مدیر یا اپراتور فرعی ایجاد می شوند."})

    cleaned_perms = (
        _sanitize_permissions_list(permissions)
        if permissions is not None and len(permissions) > 0
        else _sanitize_permissions_list(resolved_custom_role.drawer_permissions if resolved_custom_role else permissions)
    )
    cleaned_granular = _sanitize_granular_permissions(granular_permissions or {})
    max_admins = load_central_config().max_admin_accounts
    with transaction.atomic():
        if AdminUser.objects.select_for_update().count() >= max_admins:
            raise ValidationError(
                {"detail": f"سقف مجاز تعداد مدیران ({max_admins} حساب) تکمیل شده است."}
            )
        if AdminUser.objects.filter(username=clean_username).exists():
            raise ValidationError({"username": "این نام کاربری قبلا ثبت شده است."})
        if not password or len(password) < 8:
            raise ValidationError({"password": "رمز عبور مدیر باید حداقل ۸ کاراکتر باشد."})
        admin = AdminUser(
            username=clean_username,
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            phone=phone.strip(),
            role=role,
            custom_role=resolved_custom_role,
            permissions=cleaned_perms,
            granular_permissions=cleaned_granular,
            is_active=is_active,
        )
        admin.set_password(password)
        admin.save()

    _write_audit(
        level="info",
        actor_type="admin",
        actor_label=actor.username,
        action=f"ایجاد حساب مدیر جدید {admin.username}",
        details=f"role={admin.role}, custom_role={resolved_custom_role.slug if resolved_custom_role else '-'}, perms={len(cleaned_perms)}",
        module="rbac",
    )
    return admin


def delete_admin_account(*, actor: AdminUser, target_id: str) -> None:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به حذف مدیران است.")
    target = AdminUser.objects.filter(id=target_id).first()
    if not target:
        raise ValidationError({"id": "حساب مدیر یافت نشد."})
    if str(target.id) == str(actor.id) or target.role == AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("حساب مدیر اصلی سامانه قابل حذف نیست.")

    username = target.username
    with transaction.atomic():
        AuthSession.objects.filter(
            subject_type=AuthSession.SubjectType.ADMIN, subject_id=target.id, is_revoked=False
        ).update(is_revoked=True, revoked_at=timezone.now())
        target.delete()

    _write_audit(
        level="warning",
        actor_type="admin",
        actor_label=actor.username,
        action=f"حذف حساب مدیر فرعی {username}",
        details=f"deleted_admin_id={target_id}",
        module="rbac",
    )


def _default_layout_config() -> dict[str, Any]:
    return {
        "order": [],
        "hiddenSections": [],
        "groups": [],
    }


def _sanitize_layout_config(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return _default_layout_config()
    allowed = set(ADMIN_PERMISSION_KEYS)
    order: list[str] = []
    seen_order: set[str] = set()
    for item in (raw.get("order") or []):
        k = str(item).strip()
        if k in allowed and k not in seen_order:
            seen_order.add(k)
            order.append(k)

    # Guardrail: never allow hiding "panel_layout" so admin never locks out layout settings
    hidden: list[str] = []
    seen_hidden: set[str] = set()
    for item in (raw.get("hiddenSections") or raw.get("hidden_sections") or []):
        k = str(item).strip()
        if k in allowed and k != "panel_layout" and k not in seen_hidden:
            seen_hidden.add(k)
            hidden.append(k)

    groups: list[dict[str, Any]] = []
    seen_group_ids: set[str] = set()
    for idx, g in enumerate(raw.get("groups") or []):
        if not isinstance(g, dict):
            continue
        title = str(g.get("title") or "").strip()[:80]
        if not title:
            continue
        gid = str(g.get("id") or f"grp-{idx + 1}").strip()[:40]
        if gid in seen_group_ids:
            continue
        seen_group_ids.add(gid)
        section_keys: list[str] = []
        seen_sk: set[str] = set()
        for sk in (g.get("sectionKeys") or g.get("section_keys") or []):
            s = str(sk).strip()
            if s in allowed and s not in seen_sk:
                seen_sk.add(s)
                section_keys.append(s)
        groups.append(
            {
                "id": gid,
                "title": title,
                "sectionKeys": section_keys,
                "collapsed": bool(g.get("collapsed", False)),
            }
        )

    return {
        "order": order,
        "hiddenSections": hidden,
        "groups": groups,
    }


def get_or_create_panel_preferences(admin: AdminUser) -> AdminPanelPreference:
    pref, _ = AdminPanelPreference.objects.get_or_create(
        admin_user=admin,
        defaults={
            "pinned_sections": [],
            "layout_config": _default_layout_config(),
        },
    )
    return pref


def update_panel_preferences(
    *,
    admin: AdminUser,
    pinned_sections: list[str] | None = None,
    layout_config: dict[str, Any] | None = None,
) -> AdminPanelPreference:
    pref = get_or_create_panel_preferences(admin)
    allowed = set(ADMIN_PERMISSION_KEYS)
    if pinned_sections is not None:
        cleaned_pins: list[str] = []
        seen: set[str] = set()
        for item in pinned_sections:
            k = str(item).strip()
            if k in allowed and k not in seen:
                seen.add(k)
                cleaned_pins.append(k)
        pref.pinned_sections = cleaned_pins[:24]
    if layout_config is not None:
        pref.layout_config = _sanitize_layout_config(layout_config)
    pref.save()
    return pref


def reset_panel_preferences(*, admin: AdminUser) -> AdminPanelPreference:
    pref = get_or_create_panel_preferences(admin)
    pref.pinned_sections = []
    pref.layout_config = _default_layout_config()
    pref.save()
    return pref
