"""Domain services for customer auth, independent admin auth, custom RBAC roles, panel preferences, OTP, TOTP, and sessions."""
from __future__ import annotations

import re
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
    from django.core.cache import cache

    from .smsir_services import dispatch_otp_via_smsir, get_or_create_smsir_config

    try:
        phone = normalize_iran_phone(raw_phone)
    except ValueError as exc:
        raise ValidationError({"phone": str(exc)}) from exc

    if purpose not in OTPChallenge.Purpose.values:
        raise ValidationError({"purpose": "نوع درخواست کد تایید نامعتبر است."})

    sms_cfg = get_or_create_smsir_config()
    otp_length = max(4, min(8, int(sms_cfg.otp_length or 5)))
    expiry_seconds = max(60, int(sms_cfg.otp_expiry_seconds or 120))
    cooldown_seconds = max(30, int(sms_cfg.otp_resend_cooldown_seconds or 60))
    max_attempts = max(3, int(sms_cfg.otp_max_attempts or 5))
    max_resends = max(2, int(sms_cfg.otp_max_resends_per_window or 5))

    now = timezone.now()
    cooldown_cutoff = now - timedelta(seconds=cooldown_seconds)
    recent = OTPChallenge.objects.filter(
        phone=phone, purpose=purpose, created_at__gt=cooldown_cutoff
    ).exists()
    if recent:
        raise ValidationError(
            {
                "phone": f"لطفا پیش از درخواست مجدد، {cooldown_seconds} ثانیه صبر کنید."
            }
        )

    window_cutoff = now - timedelta(minutes=15)
    window_count = OTPChallenge.objects.filter(
        phone=phone, created_at__gt=window_cutoff
    ).count()
    if window_count >= max_resends:
        raise ValidationError(
            {
                "phone": "سقف درخواست کد تایید برای این شماره در بازه ۱۵ دقیقه تکمیل شده است. لطفا دقایقی بعد تلاش کنید."
            }
        )

    if ip_address:
        ip_cache_key = f"otp_ip_limit:{ip_address}"
        ip_hits = int(cache.get(ip_cache_key) or 0)
        if ip_hits >= max(max_resends * 3, 15):
            raise ValidationError(
                {"detail": "تعداد درخواست های کد تایید از این شبکه بیش از حد مجاز است. لطفا کمی بعد تلاش کنید."}
            )
        cache.set(ip_cache_key, ip_hits + 1, timeout=900)

    code = generate_numeric_otp(otp_length)
    code_digest = hash_otp_code(phone, purpose, code, _otp_pepper())

    with transaction.atomic():
        OTPChallenge.objects.filter(
            phone=phone, purpose=purpose, consumed_at__isnull=True
        ).update(consumed_at=now)
        challenge = OTPChallenge.objects.create(
            phone=phone,
            purpose=purpose,
            code_hash=code_digest,
            max_attempts=max_attempts,
            expires_at=now + timedelta(seconds=expiry_seconds),
        )

    delivered, detail_msg = dispatch_otp_via_smsir(
        phone=phone,
        code=code,
        purpose=purpose,
        otp_challenge=challenge,
        ip_address=ip_address,
    )
    _write_audit(
        level="info" if delivered else "warning",
        actor_type="customer",
        actor_label=mask_phone_number(phone),
        action=f"درخواست کد تایید پیامکی ({purpose})",
        details=f"provider=smsir, env={sms_cfg.environment}, delivered={delivered}",
        ip=ip_address,
    )
    if not delivered:
        # Roll back/invalidate the challenge immediately so failed SMS never leaves an active OTP
        OTPChallenge.objects.filter(id=challenge.id, consumed_at__isnull=True).update(
            consumed_at=timezone.now()
        )
        raise ValidationError({"detail": detail_msg})

    return {
        "message": detail_msg or "کد تایید به شماره همراه شما ارسال شد.",
        "expires_in_seconds": expiry_seconds,
        "cooldown_seconds": cooldown_seconds,
        "otp_length": otp_length,
        "environment": sms_cfg.environment,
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


def _normalize_role_name(name: str) -> str:
    collapsed = re.sub(r"\s+", " ", (name or "").strip())
    return (
        collapsed.replace("ي", "ی")
        .replace("ك", "ک")
        .replace("ة", "ه")
        .replace("ى", "ی")
        .lower()
    )


def _sanitize_action_permissions(raw_actions: Any) -> list[str]:
    allowed = set(ADMIN_ACTION_KEYS)
    if isinstance(raw_actions, dict):
        selected = {k for k, v in raw_actions.items() if k in allowed and bool(v)}
        return [a for a in ADMIN_ACTION_KEYS if a in selected]
    if not isinstance(raw_actions, list):
        return []
    seen = {str(item).strip() for item in raw_actions} & allowed
    return [a for a in ADMIN_ACTION_KEYS if a in seen]


def _sanitize_subsection_permissions(raw_subs: Any) -> dict[str, list[str]]:
    if not isinstance(raw_subs, dict):
        return {}
    cleaned: dict[str, list[str]] = {}
    for key, valid_subs in ADMIN_SUBSECTION_CATALOG.items():
        if key not in raw_subs:
            continue
        allowed = set(valid_subs)
        val = raw_subs[key]
        if isinstance(val, list):
            chosen = {str(x).strip() for x in val} & allowed
            cleaned[key] = [s for s in valid_subs if s in chosen]
        elif isinstance(val, dict):
            chosen = {k for k, flag in val.items() if k in allowed and bool(flag)}
            cleaned[key] = [s for s in valid_subs if s in chosen]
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
    action_permissions: list[str] | dict[str, Any] | None = None,
    subsection_permissions: dict[str, Any] | None = None,
    role_id: str | None = None,
) -> AdminRole:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به تعریف یا ویرایش نقش ها است.")
    clean_name = re.sub(r"\s+", " ", (name or "").strip())
    if len(clean_name) < 2:
        raise ValidationError({"name": "عنوان نقش باید حداقل ۲ کاراکتر باشد."})
    norm_name = _normalize_role_name(clean_name)

    cleaned_drawers = _sanitize_permissions_list(drawer_permissions)
    cleaned_crud = _sanitize_crud_permissions(crud_permissions or {})
    cleaned_actions = _sanitize_action_permissions(action_permissions or [])
    cleaned_subs = _sanitize_subsection_permissions(subsection_permissions or {})

    if role_id:
        role_obj = AdminRole.objects.filter(id=role_id).first()
        if not role_obj:
            raise ValidationError({"id": "نقش مورد نظر یافت نشد."})
        for other in AdminRole.objects.exclude(id=role_obj.id):
            if _normalize_role_name(other.name) == norm_name:
                raise ValidationError({"name": "نقشی با این عنوان قبلا ثبت شده است."})
        if role_obj.is_system and norm_name != _normalize_role_name(role_obj.name):
            raise ValidationError({"name": "نام نقش پایه سامانه قابل تغییر نیست و فقط مجوزهای آن قابل ویرایش است."})
        if not role_obj.is_system:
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
            action=f"بروزرسانی نقش {'پایه' if role_obj.is_system else 'سفارشی'} {role_obj.name}",
            details=f"drawers={len(cleaned_drawers)}, actions={len(cleaned_actions)}",
            module="rbac",
        )
        return role_obj

    for existing in AdminRole.objects.all():
        if _normalize_role_name(existing.name) == norm_name:
            raise ValidationError({"name": "نقشی با این عنوان قبلا ثبت شده است."})

    raw_slug = slugify(slug or "", allow_unicode=False) if slug else slugify(clean_name, allow_unicode=False)
    base_slug = raw_slug or f"custom-{secrets.token_hex(3)}"
    candidate = base_slug[:64]
    while AdminRole.objects.filter(slug=candidate).exists():
        candidate = f"{base_slug[:54]}-{secrets.token_hex(2)}"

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


def delete_admin_role(
    *,
    actor: AdminUser,
    role_id: str,
    unassign_users: bool = False,
    reassign_role_id: str | None = None,
) -> dict[str, Any]:
    if actor.role != AdminUser.Role.SUPER_ADMIN:
        raise PermissionDenied("فقط مدیر اصلی سامانه مجاز به حذف نقش ها است.")
    role_obj = AdminRole.objects.filter(id=role_id).first()
    if not role_obj:
        raise ValidationError({"id": "نقش مورد نظر یافت نشد."})
    if role_obj.is_system:
        raise PermissionDenied("نقش های پایه سامانه قابل حذف نیستند اما قابل ویرایش هستند.")

    members_count = role_obj.admin_users.count()
    reassigned_to: AdminRole | None = None
    if members_count > 0:
        if reassign_role_id:
            if str(reassign_role_id) == str(role_obj.id):
                raise ValidationError({"reassign_role_id": "نقش مقصد نمی تواند خود نقش در حال حذف باشد."})
            reassigned_to = AdminRole.objects.filter(id=reassign_role_id).first()
            if not reassigned_to:
                raise ValidationError({"reassign_role_id": "نقش جایگزین انتخاب شده یافت نشد."})
        elif not unassign_users:
            raise ValidationError(
                {
                    "detail": (
                        f"این نقش به {members_count} حساب مدیر اختصاص یافته است. "
                        "برای حذف ایمن، آزادسازی کاربران یا انتقال به نقش دیگر را انتخاب کنید."
                    ),
                    "members_count": members_count,
                }
            )

    role_name = role_obj.name
    with transaction.atomic():
        if members_count > 0:
            if reassigned_to is not None:
                AdminUser.objects.filter(custom_role=role_obj).update(
                    custom_role=reassigned_to,
                    permissions=list(reassigned_to.drawer_permissions or []),
                )
            else:
                AdminUser.objects.filter(custom_role=role_obj).update(custom_role=None)
        role_obj.delete()

    _write_audit(
        level="warning",
        actor_type="admin",
        actor_label=actor.username,
        action=f"حذف نقش سفارشی {role_name}",
        details=f"role_id={role_id}, affected_users={members_count}",
        module="rbac",
    )
    return {"deleted": True, "id": str(role_id), "affected_users": members_count}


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


_HEX_COLOR_RE = re.compile(r"^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$")


def normalize_panel_background_color(raw: Any, *, strict: bool = False) -> str:
    if raw is None:
        return ""
    val = str(raw).strip()
    if not val:
        return ""
    match = _HEX_COLOR_RE.match(val)
    if not match:
        if strict:
            raise ValidationError(
                {"panelBackgroundColor": "کد رنگ پس زمینه پنل نامعتبر است. لطفا کد HEX معتبر مثل #F3F5F7 وارد کنید."}
            )
        return ""
    hex_body = match.group(1)
    if len(hex_body) == 3:
        hex_body = "".join(ch * 2 for ch in hex_body)
    return f"#{hex_body.upper()}"


def _default_layout_config() -> dict[str, Any]:
    return {
        "order": [],
        "hiddenSections": [],
        "groups": [],
        "drawerGroups": {},
        "panelBackgroundColor": "",
    }


def _sanitize_layout_config(
    raw: Any,
    existing: dict[str, Any] | None = None,
    *,
    strict_color: bool = False,
) -> dict[str, Any]:
    base = existing if isinstance(existing, dict) else _default_layout_config()
    if not isinstance(raw, dict):
        return _default_layout_config()
    allowed = set(ADMIN_PERMISSION_KEYS)

    if "order" in raw:
        order: list[str] = []
        seen_order: set[str] = set()
        for item in (raw.get("order") or []):
            k = str(item).strip()
            if (k in allowed or k.startswith("/admin")) and k not in seen_order:
                seen_order.add(k)
                order.append(k)
    else:
        order = list(base.get("order") or [])

    # Guardrail: never allow hiding "panel_layout" so admin never locks out layout settings
    if "hiddenSections" in raw or "hidden_sections" in raw:
        hidden: list[str] = []
        seen_hidden: set[str] = set()
        for item in (raw.get("hiddenSections") or raw.get("hidden_sections") or []):
            k = str(item).strip()
            if (
                (k in allowed or k.startswith("/admin"))
                and k not in {"panel_layout", "/admin/panel-layout"}
                and k not in seen_hidden
            ):
                seen_hidden.add(k)
                hidden.append(k)
    else:
        hidden = list(base.get("hiddenSections") or [])

    if "groups" in raw:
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
                if (s in allowed or s.startswith("/admin")) and s not in seen_sk:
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
    else:
        groups = list(base.get("groups") or [])

    if "drawerGroups" in raw or "drawer_groups" in raw:
        raw_dg = raw.get("drawerGroups") if "drawerGroups" in raw else raw.get("drawer_groups")
        valid_group_ids = {str(g.get("id") or "") for g in groups if isinstance(g, dict)}
        drawer_groups: dict[str, str] = {}
        if isinstance(raw_dg, dict):
            for k, v in raw_dg.items():
                key_str = str(k).strip()
                gid_str = str(v or "").strip()
                if key_str and gid_str in valid_group_ids:
                    drawer_groups[key_str] = gid_str
    else:
        drawer_groups = dict(base.get("drawerGroups") or {})

    if "panelBackgroundColor" in raw or "panel_background_color" in raw:
        raw_color = (
            raw.get("panelBackgroundColor")
            if "panelBackgroundColor" in raw
            else raw.get("panel_background_color")
        )
        panel_bg_color = normalize_panel_background_color(raw_color, strict=strict_color)
    else:
        panel_bg_color = normalize_panel_background_color(
            base.get("panelBackgroundColor") or base.get("panel_background_color"),
            strict=False,
        )

    return {
        "order": order,
        "hiddenSections": hidden,
        "groups": groups,
        "drawerGroups": drawer_groups,
        "panelBackgroundColor": panel_bg_color,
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
            if (k in allowed or k.startswith("/admin")) and k not in seen:
                seen.add(k)
                cleaned_pins.append(k)
        pref.pinned_sections = cleaned_pins[:24]
    if layout_config is not None:
        pref.layout_config = _sanitize_layout_config(
            layout_config,
            existing=pref.layout_config,
            strict_color=True,
        )
    pref.save()
    return pref


def reset_panel_preferences(*, admin: AdminUser) -> AdminPanelPreference:
    pref = get_or_create_panel_preferences(admin)
    pref.pinned_sections = []
    pref.layout_config = _default_layout_config()
    pref.save()
    return pref
