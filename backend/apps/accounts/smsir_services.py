"""Domain services for SMS.ir configuration, sandbox/production isolation, template CRUD, and OTP dispatch."""
from __future__ import annotations

import secrets
from datetime import timedelta
from typing import Any

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.models import AuditLog
from config.env import env_str, is_placeholder_value

from .crypto import decrypt_totp_secret, encrypt_totp_secret, mask_ip_address, mask_phone_number
from .models import AdminUser, OTPChallenge, SmsIrConfig, SmsIrMessageLog, SmsIrSandboxTemplate
from .smsir import (
    SmsIrClient,
    SmsIrError,
    extract_template_parameter_names,
    map_smsir_delivery_state,
    mask_smsir_api_key,
    normalize_smsir_template,
)


def _smsir_enc_key() -> str:
    return env_str(
        "SMSIR_ENCRYPTION_KEY",
        env_str("TOTP_ENCRYPTION_KEY", env_str("DJANGO_SECRET_KEY", "CHANGE_ME_DEV_ONLY_FALLBACK_KEY_NOT_FOR_PROD")),
    )


def _encrypt_key(raw_key: str) -> str:
    clean = (raw_key or "").strip()
    if not clean or is_placeholder_value(clean):
        return ""
    return encrypt_totp_secret(clean, _smsir_enc_key())


def _decrypt_key(token: str) -> str:
    if not token:
        return ""
    try:
        return decrypt_totp_secret(token, _smsir_enc_key())
    except Exception:
        return ""


def get_or_create_smsir_config() -> SmsIrConfig:
    cfg, _ = SmsIrConfig.objects.get_or_create(
        singleton_key="default",
        defaults={
            "enabled": True,
            "environment": SmsIrConfig.Environment.SANDBOX,
            "sandbox_template_id": 123456,
            "parameter_name": "Code",
            "otp_length": 5,
            "otp_expiry_seconds": 120,
            "otp_resend_cooldown_seconds": 60,
            "otp_max_attempts": 5,
            "otp_max_resends_per_window": 5,
            "last_test_status": "not_tested",
        },
    )
    SmsIrSandboxTemplate.objects.get_or_create(
        template_id=123456,
        defaults={
            "name": "قالب پیش فرض تایید سندباکس SMS.ir",
            "content": "کد تایید شما در سامانه املاک کاشانه: #Code#",
            "parameter_name": "Code",
            "template_type": 1,
            "status": 2,
            "is_active": True,
        },
    )
    return cfg


def _resolve_api_key_for_env(cfg: SmsIrConfig, env_name: str) -> tuple[str, str]:
    if env_name == SmsIrConfig.Environment.PRODUCTION:
        panel_val = _decrypt_key(cfg.production_api_key_encrypted)
        if panel_val and not is_placeholder_value(panel_val):
            return panel_val, "panel"
        env_val = env_str("SMSIR_PRODUCTION_API_KEY", "").strip()
        if env_val and not is_placeholder_value(env_val):
            return env_val, "env"
        return "", "none"

    panel_val = _decrypt_key(cfg.sandbox_api_key_encrypted)
    if panel_val and not is_placeholder_value(panel_val):
        return panel_val, "panel"
    env_val = env_str("SMSIR_SANDBOX_API_KEY", "").strip()
    if env_val and not is_placeholder_value(env_val):
        return env_val, "env"
    return "", "none"


def serialize_smsir_config(cfg: SmsIrConfig) -> dict[str, Any]:
    sb_key, sb_src = _resolve_api_key_for_env(cfg, SmsIrConfig.Environment.SANDBOX)
    prod_key, prod_src = _resolve_api_key_for_env(cfg, SmsIrConfig.Environment.PRODUCTION)
    return {
        "enabled": bool(cfg.enabled),
        "environment": cfg.environment,
        "hasSandboxApiKey": bool(sb_key),
        "sandboxApiKeyMasked": mask_smsir_api_key(sb_key),
        "sandboxKeySource": sb_src,
        "hasProductionApiKey": bool(prod_key),
        "productionApiKeyMasked": mask_smsir_api_key(prod_key),
        "productionKeySource": prod_src,
        "sandboxTemplateId": int(cfg.sandbox_template_id or 123456),
        "productionTemplateId": int(cfg.production_template_id) if cfg.production_template_id else None,
        "parameterName": cfg.parameter_name or "Code",
        "selectedLineNumber": cfg.selected_line_number or "",
        "otpLength": int(cfg.otp_length or 5),
        "otpExpirySeconds": int(cfg.otp_expiry_seconds or 120),
        "otpResendCooldownSeconds": int(cfg.otp_resend_cooldown_seconds or 60),
        "otpMaxAttempts": int(cfg.otp_max_attempts or 5),
        "otpMaxResendsPerWindow": int(cfg.otp_max_resends_per_window or 5),
        "lastTestedAt": cfg.last_tested_at.isoformat() if cfg.last_tested_at else None,
        "lastTestStatus": cfg.last_test_status or "not_tested",
        "lastErrorMessage": cfg.last_error_message or "",
        "updatedAt": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


def serialize_smsir_log(log: SmsIrMessageLog) -> dict[str, Any]:
    return {
        "id": str(log.id),
        "messageId": log.message_id,
        "phoneMasked": log.phone_masked,
        "purpose": log.purpose,
        "environment": log.environment,
        "templateId": log.template_id,
        "templateNameSnapshot": log.template_name_snapshot,
        "lineNumber": log.line_number,
        "sendStatus": log.send_status,
        "gatewayStatusCode": log.gateway_status_code,
        "deliveryState": log.delivery_state,
        "deliveryLabel": log.delivery_label or map_smsir_delivery_state(log.delivery_state),
        "errorMessage": log.error_message,
        "lastCheckedAt": log.last_checked_at.isoformat() if log.last_checked_at else None,
        "createdAt": log.created_at.isoformat() if log.created_at else None,
    }


def _sandbox_template_to_dict(tpl: SmsIrSandboxTemplate) -> dict[str, Any]:
    return normalize_smsir_template(
        {
            "id": tpl.template_id,
            "templateId": tpl.template_id,
            "name": tpl.name,
            "content": tpl.content,
            "parameterName": tpl.parameter_name,
            "type": tpl.template_type,
            "status": tpl.status,
            "isActive": tpl.is_active,
        }
    )


def _write_sms_audit(actor: AdminUser | None, action: str, details: str, level: str = "info") -> None:
    AuditLog.objects.create(
        level=level,
        module="settings",
        actor_type="admin" if actor else "system",
        actor_label=actor.username if actor else "smsir",
        action=action,
        details=details,
    )


def update_smsir_settings(*, actor: AdminUser, data: dict[str, Any]) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()

    if "enabled" in data:
        cfg.enabled = bool(data["enabled"])
    if "environment" in data:
        env_val = str(data["environment"]).strip().lower()
        if env_val not in {SmsIrConfig.Environment.SANDBOX, SmsIrConfig.Environment.PRODUCTION}:
            raise ValidationError({"environment": "محیط انتخابی باید سندباکس یا عملیاتی باشد."})
        cfg.environment = env_val

    if data.get("clearSandboxApiKey") or data.get("clear_sandbox_api_key"):
        cfg.sandbox_api_key_encrypted = ""
    elif isinstance(data.get("sandboxApiKey") or data.get("sandbox_api_key"), str):
        raw_sb = str(data.get("sandboxApiKey") or data.get("sandbox_api_key") or "").strip()
        if raw_sb:
            cfg.sandbox_api_key_encrypted = _encrypt_key(raw_sb)

    if data.get("clearProductionApiKey") or data.get("clear_production_api_key"):
        cfg.production_api_key_encrypted = ""
    elif isinstance(data.get("productionApiKey") or data.get("production_api_key"), str):
        raw_prod = str(data.get("productionApiKey") or data.get("production_api_key") or "").strip()
        if raw_prod:
            cfg.production_api_key_encrypted = _encrypt_key(raw_prod)

    if "sandboxTemplateId" in data or "sandbox_template_id" in data:
        val = data.get("sandboxTemplateId", data.get("sandbox_template_id"))
        try:
            num = int(val)
            if num <= 0:
                raise ValueError
            cfg.sandbox_template_id = num
        except (TypeError, ValueError) as exc:
            raise ValidationError({"sandboxTemplateId": "شناسه قالب سندباکس باید عدد مثبت باشد."}) from exc

    if "productionTemplateId" in data or "production_template_id" in data:
        val = data.get("productionTemplateId", data.get("production_template_id"))
        if val in (None, ""):
            cfg.production_template_id = None
        else:
            try:
                num = int(val)
                if num <= 0:
                    raise ValueError
                cfg.production_template_id = num
            except (TypeError, ValueError) as exc:
                raise ValidationError({"productionTemplateId": "شناسه قالب عملیاتی باید عدد مثبت باشد."}) from exc

    if "parameterName" in data or "parameter_name" in data:
        pname = str(data.get("parameterName") or data.get("parameter_name") or "Code").strip()
        if not pname or len(pname) > 40 or not pname.replace("_", "").isalnum():
            raise ValidationError({"parameterName": "نام پارامتر قالب فقط باید شامل حروف انگلیسی، عدد یا _ باشد."})
        cfg.parameter_name = pname

    if "selectedLineNumber" in data or "selected_line_number" in data:
        cfg.selected_line_number = str(data.get("selectedLineNumber") or data.get("selected_line_number") or "").strip()[:32]

    def _bound_int(key1: str, key2: str, min_v: int, max_v: int, label: str, current: int) -> int:
        if key1 not in data and key2 not in data:
            return current
        raw = data.get(key1, data.get(key2))
        try:
            v = int(raw)
        except (TypeError, ValueError) as exc:
            raise ValidationError({key1: f"{label} باید عدد صحیح باشد."}) from exc
        if v < min_v or v > max_v:
            raise ValidationError({key1: f"{label} باید بین {min_v} تا {max_v} باشد."})
        return v

    cfg.otp_length = _bound_int("otpLength", "otp_length", 4, 8, "طول کد تایید", cfg.otp_length)
    cfg.otp_expiry_seconds = _bound_int("otpExpirySeconds", "otp_expiry_seconds", 60, 600, "مدت اعتبار کد", cfg.otp_expiry_seconds)
    cfg.otp_resend_cooldown_seconds = _bound_int("otpResendCooldownSeconds", "otp_resend_cooldown_seconds", 30, 300, "فاصله ارسال مجدد", cfg.otp_resend_cooldown_seconds)
    cfg.otp_max_attempts = _bound_int("otpMaxAttempts", "otp_max_attempts", 3, 10, "حداکثر تلاش خطا", cfg.otp_max_attempts)
    cfg.otp_max_resends_per_window = _bound_int("otpMaxResendsPerWindow", "otp_max_resends_per_window", 2, 15, "سقف ارسال مجدد", cfg.otp_max_resends_per_window)

    # Validate selected production template status/type if production API key exists
    if cfg.environment == SmsIrConfig.Environment.PRODUCTION and cfg.production_template_id:
        prod_key, _ = _resolve_api_key_for_env(cfg, SmsIrConfig.Environment.PRODUCTION)
        if prod_key:
            try:
                tpl = SmsIrClient(api_key=prod_key).get_template(cfg.production_template_id)
                if not tpl.get("selectableForOtp"):
                    raise ValidationError(
                        {
                            "productionTemplateId": "قالب انتخابی باید دارای وضعیت تایید شده آماده ارسال (status=2) و از نوع اعتبارسنجی (type=1) باشد."
                        }
                    )
            except SmsIrError as exc:
                raise ValidationError({"productionTemplateId": str(exc)}) from exc

    cfg.save()
    _write_sms_audit(
        actor,
        "بروزرسانی تنظیمات درگاه SMS.ir",
        f"env={cfg.environment}, enabled={cfg.enabled}, otp_len={cfg.otp_length}",
    )
    return serialize_smsir_config(cfg)


def _get_active_client_or_none(cfg: SmsIrConfig, env_override: str | None = None) -> tuple[str, SmsIrClient | None]:
    target_env = env_override if env_override in {SmsIrConfig.Environment.SANDBOX, SmsIrConfig.Environment.PRODUCTION} else cfg.environment
    api_key, _ = _resolve_api_key_for_env(cfg, target_env)
    if not api_key:
        return target_env, None
    return target_env, SmsIrClient(api_key=api_key)


def test_smsir_connection(*, actor: AdminUser, env_override: str | None = None) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    now = timezone.now()
    if client is None:
        cfg.last_tested_at = now
        cfg.last_test_status = "error" if target_env == SmsIrConfig.Environment.PRODUCTION else "sandbox_local"
        cfg.last_error_message = (
            "کلید وب سرویس عملیاتی SMS.ir ثبت نشده است."
            if target_env == SmsIrConfig.Environment.PRODUCTION
            else "کلید سندباکس ثبت نشده؛ حالت شبیه ساز محلی سندباکس آماده تست است."
        )
        cfg.save(update_fields=["last_tested_at", "last_test_status", "last_error_message", "updated_at"])
        return {
            "ok": target_env == SmsIrConfig.Environment.SANDBOX,
            "environment": target_env,
            "credit": None,
            "linesCount": 0,
            "message": cfg.last_error_message,
            "settings": serialize_smsir_config(cfg),
        }

    try:
        credit = client.get_credit()
        lines = client.get_lines()
        cfg.last_tested_at = now
        cfg.last_test_status = "connected"
        cfg.last_error_message = ""
        cfg.save(update_fields=["last_tested_at", "last_test_status", "last_error_message", "updated_at"])
        _write_sms_audit(actor, "تست اتصال موفق SMS.ir", f"env={target_env}, credit={credit}, lines={len(lines)}")
        return {
            "ok": True,
            "environment": target_env,
            "credit": credit,
            "linesCount": len(lines),
            "message": f"اتصال به درگاه SMS.ir ({'عملیاتی' if target_env == 'production' else 'سندباکس'}) با موفقیت تایید شد.",
            "settings": serialize_smsir_config(cfg),
        }
    except SmsIrError as exc:
        cfg.last_tested_at = now
        cfg.last_test_status = "error"
        cfg.last_error_message = str(exc)
        cfg.save(update_fields=["last_tested_at", "last_test_status", "last_error_message", "updated_at"])
        _write_sms_audit(actor, "خطا در تست اتصال SMS.ir", str(exc), level="warning")
        raise ValidationError({"detail": str(exc)}) from exc


def fetch_smsir_credit(*, env_override: str | None = None) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if client is None:
        if target_env == SmsIrConfig.Environment.SANDBOX:
            return {"environment": "sandbox", "credit": 0, "simulated": True, "message": "در حالت سندباکس بدون کلید، اعتبار آزمایشی لحاظ می شود."}
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."})
    try:
        credit = client.get_credit()
        return {"environment": target_env, "credit": credit, "simulated": False}
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def fetch_smsir_lines(*, env_override: str | None = None) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if client is None:
        if target_env == SmsIrConfig.Environment.SANDBOX:
            return {"environment": "sandbox", "lines": ["30007732000000"], "simulated": True}
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."})
    try:
        lines = client.get_lines()
        return {"environment": target_env, "lines": lines, "simulated": False}
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def list_smsir_templates(*, env_override: str | None = None) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if target_env == SmsIrConfig.Environment.SANDBOX and client is None:
        items = [_sandbox_template_to_dict(t) for t in SmsIrSandboxTemplate.objects.filter(is_active=True)]
        return {"environment": "sandbox", "results": items, "isolatedSandbox": True}
    if client is None:
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir برای دریافت قالب ها ثبت نشده است."})
    try:
        items = client.list_templates()
        return {"environment": target_env, "results": items, "isolatedSandbox": target_env == "sandbox"}
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def create_smsir_template(*, actor: AdminUser, name: str, content: str, env_override: str | None = None) -> dict[str, Any]:
    clean_name = (name or "").strip()
    clean_content = (content or "").strip()
    if len(clean_name) < 2:
        raise ValidationError({"name": "نام قالب باید حداقل ۲ کاراکتر باشد."})
    params = extract_template_parameter_names(clean_content)
    if not params:
        raise ValidationError({"content": "متن قالب باید حداقل یک پارامتر به شکل #Code# داشته باشد."})

    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if target_env == SmsIrConfig.Environment.SANDBOX and client is None:
        max_tpl = SmsIrSandboxTemplate.objects.order_by("-template_id").first()
        next_id = max(123457, (max_tpl.template_id + 1) if max_tpl else 123457)
        created = SmsIrSandboxTemplate.objects.create(
            template_id=next_id,
            name=clean_name,
            content=clean_content,
            parameter_name=params[0],
            template_type=1,
            status=2,
            is_active=True,
        )
        _write_sms_audit(actor, "ایجاد قالب پیامک سندباکس", f"template_id={created.template_id}")
        return _sandbox_template_to_dict(created)

    if client is None:
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."})
    try:
        created = client.create_template(name=clean_name, content=clean_content)
        _write_sms_audit(actor, "ایجاد قالب پیامک در SMS.ir", f"env={target_env}, name={clean_name}")
        return created
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def update_smsir_template(
    *, actor: AdminUser, template_id: int, name: str, content: str, env_override: str | None = None
) -> dict[str, Any]:
    clean_name = (name or "").strip()
    clean_content = (content or "").strip()
    if len(clean_name) < 2:
        raise ValidationError({"name": "نام قالب باید حداقل ۲ کاراکتر باشد."})
    params = extract_template_parameter_names(clean_content)
    if not params:
        raise ValidationError({"content": "متن قالب باید حداقل یک پارامتر به شکل #Code# داشته باشد."})

    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if target_env == SmsIrConfig.Environment.SANDBOX and client is None:
        tpl = SmsIrSandboxTemplate.objects.filter(template_id=template_id).first()
        if not tpl:
            raise ValidationError({"detail": "قالب سندباکس یافت نشد."})
        if tpl.status == 1:
            raise ValidationError({"detail": "قالب با وضعیت ۱ (تایید در انتظار) قابل ویرایش نیست."})
        tpl.name = clean_name
        tpl.content = clean_content
        tpl.parameter_name = params[0]
        tpl.save(update_fields=["name", "content", "parameter_name", "updated_at"])
        _write_sms_audit(actor, "ویرایش قالب پیامک سندباکس", f"template_id={template_id}")
        return _sandbox_template_to_dict(tpl)

    if client is None:
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."})
    try:
        current = client.get_template(template_id)
        if int(current.get("status") or 0) == 1:
            raise ValidationError({"detail": "قالب با وضعیت ۱ در SMS.ir قابل ویرایش نیست."})
        updated = client.update_template(template_id, name=clean_name, content=clean_content)
        _write_sms_audit(actor, "ویرایش قالب پیامک در SMS.ir", f"env={target_env}, template_id={template_id}")
        return updated
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def delete_smsir_template(*, actor: AdminUser, template_id: int, env_override: str | None = None) -> dict[str, Any]:
    cfg = get_or_create_smsir_config()
    target_env, client = _get_active_client_or_none(cfg, env_override)
    if target_env == SmsIrConfig.Environment.SANDBOX and client is None:
        if int(template_id) == 123456:
            raise ValidationError({"detail": "قالب پیش فرض سندباکس (123456) قابل حذف نیست."})
        deleted_count, _ = SmsIrSandboxTemplate.objects.filter(template_id=template_id).delete()
        if not deleted_count:
            raise ValidationError({"detail": "قالب سندباکس مورد نظر یافت نشد."})
        _write_sms_audit(actor, "حذف قالب پیامک سندباکس", f"template_id={template_id}", level="warning")
        return {"deleted": True, "templateId": int(template_id)}

    if client is None:
        raise ValidationError({"detail": "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."})
    try:
        client.delete_template(template_id)
        _write_sms_audit(actor, "حذف قالب پیامک در SMS.ir", f"env={target_env}, template_id={template_id}", level="warning")
        return {"deleted": True, "templateId": int(template_id)}
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def list_smsir_logs(*, env_filter: str = "", status_filter: str = "") -> list[dict[str, Any]]:
    qs = SmsIrMessageLog.objects.all().order_by("-created_at")
    if env_filter in {SmsIrConfig.Environment.SANDBOX, SmsIrConfig.Environment.PRODUCTION}:
        qs = qs.filter(environment=env_filter)
    if status_filter and status_filter != "all":
        qs = qs.filter(send_status=status_filter)
    return [serialize_smsir_log(item) for item in qs[:150]]


def check_smsir_log_delivery(*, message_id: str) -> dict[str, Any]:
    clean_id = (message_id or "").strip()
    log = SmsIrMessageLog.objects.filter(message_id=clean_id).first()
    if not log:
        raise ValidationError({"detail": "گزارش پیامکی با این شناسه در سامانه یافت نشد."})

    if log.send_status == "sandbox_simulated" or clean_id.startswith("sandbox-"):
        log.last_checked_at = timezone.now()
        log.delivery_state = None
        log.delivery_label = "تست شبیه سازی شده سندباکس (تحویل واقعی به گوشی انجام نشده)"
        log.save(update_fields=["last_checked_at", "delivery_state", "delivery_label", "updated_at"])
        return serialize_smsir_log(log)

    cfg = get_or_create_smsir_config()
    api_key, _ = _resolve_api_key_for_env(cfg, log.environment)
    if not api_key:
        raise ValidationError({"detail": "کلید وب سرویس متناظر با محیط این پیامک برای استعلام وضعیت ثبت نشده است."})
    try:
        report = SmsIrClient(api_key=api_key).get_message_report(clean_id)
        log.delivery_state = report["deliveryState"]
        log.delivery_label = report["deliveryLabel"]
        log.last_checked_at = timezone.now()
        log.save(update_fields=["delivery_state", "delivery_label", "last_checked_at", "updated_at"])
        return serialize_smsir_log(log)
    except SmsIrError as exc:
        raise ValidationError({"detail": str(exc)}) from exc


def dispatch_otp_via_smsir(
    *,
    phone: str,
    code: str,
    purpose: str,
    otp_challenge: OTPChallenge,
    ip_address: str | None = None,
) -> tuple[bool, str]:
    """Dispatch OTP code using active SMS.ir config with strict sandbox/production isolation."""
    cfg = get_or_create_smsir_config()
    masked_phone = mask_phone_number(phone)
    param_name = (cfg.parameter_name or "Code").strip()

    if not cfg.enabled:
        SmsIrMessageLog.objects.create(
            phone_masked=masked_phone,
            purpose=purpose,
            environment=cfg.environment,
            template_id=cfg.production_template_id if cfg.environment == "production" else cfg.sandbox_template_id,
            line_number=cfg.selected_line_number,
            send_status="failed",
            delivery_label="درگاه پیامک غیرفعال است",
            error_message="سرویس ارسال پیامک SMS.ir در پنل مدیریت غیرفعال است.",
            otp_challenge=otp_challenge,
        )
        return False, "ارسال پیامک تایید در حال حاضر از پنل مدیریت غیرفعال شده است."

    if cfg.environment == SmsIrConfig.Environment.PRODUCTION:
        api_key, _ = _resolve_api_key_for_env(cfg, SmsIrConfig.Environment.PRODUCTION)
        if not api_key:
            msg = "کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است."
            SmsIrMessageLog.objects.create(
                phone_masked=masked_phone,
                purpose=purpose,
                environment="production",
                template_id=cfg.production_template_id,
                line_number=cfg.selected_line_number,
                send_status="failed",
                delivery_label="خطای پیکربندی",
                error_message=msg,
                otp_challenge=otp_challenge,
            )
            return False, msg
        if not cfg.production_template_id:
            msg = "شناسه قالب تایید (Template ID) برای محیط عملیاتی انتخاب نشده است."
            SmsIrMessageLog.objects.create(
                phone_masked=masked_phone,
                purpose=purpose,
                environment="production",
                line_number=cfg.selected_line_number,
                send_status="failed",
                delivery_label="خطای پیکربندی قالب",
                error_message=msg,
                otp_challenge=otp_challenge,
            )
            return False, msg
        tpl_id = int(cfg.production_template_id)
        try:
            res = SmsIrClient(api_key=api_key).send_verify(
                mobile=phone,
                template_id=tpl_id,
                parameter_name=param_name,
                value=code,
            )
            SmsIrMessageLog.objects.create(
                message_id=res.message_id,
                phone_masked=masked_phone,
                purpose=purpose,
                environment="production",
                template_id=tpl_id,
                template_name_snapshot=f"قالب عملیاتی #{tpl_id}",
                line_number=cfg.selected_line_number,
                send_status="sent",
                gateway_status_code=res.gateway_status_code,
                delivery_state=None,
                delivery_label=map_smsir_delivery_state(None),
                otp_challenge=otp_challenge,
            )
            return True, res.message
        except SmsIrError as exc:
            SmsIrMessageLog.objects.create(
                phone_masked=masked_phone,
                purpose=purpose,
                environment="production",
                template_id=tpl_id,
                template_name_snapshot=f"قالب عملیاتی #{tpl_id}",
                line_number=cfg.selected_line_number,
                send_status="failed",
                gateway_status_code=exc.status_code,
                delivery_label="ارسال ناموفق",
                error_message=str(exc),
                otp_challenge=otp_challenge,
            )
            return False, str(exc)

    # Sandbox Environment (strictly isolated from production)
    sb_tpl_id = int(cfg.sandbox_template_id or 123456)
    sb_tpl = SmsIrSandboxTemplate.objects.filter(template_id=sb_tpl_id).first()
    tpl_snapshot = sb_tpl.name if sb_tpl else f"قالب سندباکس #{sb_tpl_id}"
    sb_key, _ = _resolve_api_key_for_env(cfg, SmsIrConfig.Environment.SANDBOX)
    if sb_key:
        try:
            res = SmsIrClient(api_key=sb_key).send_verify(
                mobile=phone,
                template_id=sb_tpl_id,
                parameter_name=param_name,
                value=code,
            )
            SmsIrMessageLog.objects.create(
                message_id=res.message_id,
                phone_masked=masked_phone,
                purpose=purpose,
                environment="sandbox",
                template_id=sb_tpl_id,
                template_name_snapshot=tpl_snapshot,
                line_number=cfg.selected_line_number,
                send_status="sent",
                gateway_status_code=res.gateway_status_code,
                delivery_state=None,
                delivery_label="سندباکس SMS.ir (تحویل واقعی انجام نمی شود)",
                otp_challenge=otp_challenge,
            )
            return True, "کد تایید در محیط سندباکس SMS.ir ارسال شد."
        except SmsIrError as exc:
            SmsIrMessageLog.objects.create(
                phone_masked=masked_phone,
                purpose=purpose,
                environment="sandbox",
                template_id=sb_tpl_id,
                template_name_snapshot=tpl_snapshot,
                line_number=cfg.selected_line_number,
                send_status="failed",
                gateway_status_code=exc.status_code,
                delivery_label="ارسال سندباکس ناموفق",
                error_message=str(exc),
                otp_challenge=otp_challenge,
            )
            return False, str(exc)

    # Local sandbox fallback when no sandbox key is entered yet (never exposes OTP code)
    sim_id = f"sandbox-{secrets.token_hex(6)}"
    SmsIrMessageLog.objects.create(
        message_id=sim_id,
        phone_masked=masked_phone,
        purpose=purpose,
        environment="sandbox",
        template_id=sb_tpl_id,
        template_name_snapshot=tpl_snapshot,
        line_number=cfg.selected_line_number,
        send_status="sandbox_simulated",
        gateway_status_code=1,
        delivery_state=None,
        delivery_label="تست شبیه سازی شده سندباکس (تحویل واقعی انجام نشده)",
        otp_challenge=otp_challenge,
    )
    AuditLog.objects.create(
        level="info",
        module="auth",
        actor_type="customer",
        actor_label=masked_phone,
        action=f"ارسال آزمایشی OTP در محیط سندباکس ({purpose})",
        details=f"environment=sandbox, template_id={sb_tpl_id}",
        ip_masked=mask_ip_address(ip_address),
    )
    return True, "کد تایید در محیط سندباکس شبیه سازی و ثبت شد."
