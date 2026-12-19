"""Database log cleanup service with strict protection for critical and security records."""
from __future__ import annotations

import calendar
import time
from datetime import datetime, timedelta
from typing import Any

from django.utils import timezone

from apps.accounts.models import SmsIrMessageLog, UserLoginEvent
from apps.cms_settings.models import AdTemplateAuditLog, ChatbotUsageLog

from .models import AuditLog, IdempotencyRecord, LogCleanupRun, LogCleanupSettings

PROTECTED_AUDIT_MODULES = frozenset({
    "auth",
    "security",
    "confidential",
    "roles",
    "admin_users",
    "data_purge",
})

VALID_INTERVALS = ("weekly", "monthly", "yearly")

PROTECTED_ENTITIES_LIST: list[dict[str, str]] = [
    {"key": "admin_accounts", "label": "حساب های مدیران و کاربران سامانه", "reason": "حفظ دسترسی و هویت کاربران"},
    {"key": "properties", "label": "املاک، تصاویر، موقعیت ها و فایل های فعال", "reason": "داده های اصلی کسب و کار"},
    {"key": "confidential", "label": "اطلاعات محرمانه مالکان و لینک های اشتراک گذاری", "reason": "اسناد حساس و امنیتی"},
    {"key": "customer_requests", "label": "درخواست های مشتریان و سوابق مذاکره", "reason": "سوابق معاملاتی و مالی"},
    {"key": "confidential_access_logs", "label": "لاگ دسترسی به اطلاعات محرمانه", "reason": "سیاست نگهداری امنیتی دائم"},
    {"key": "data_purge_audit_logs", "label": "گزارش های ممیزی پاک سازی اطلاعات", "reason": "سابقه غیرقابل حذف ممیزی"},
    {"key": "role_audit_logs", "label": "لاگ تغییرات نقش ها و دسترسی ها", "reason": "ممیزی امنیتی کنترل دسترسی"},
    {"key": "log_cleanup_runs", "label": "تاریخچه اجرای پاک سازی لاگ ها", "reason": "هرگز توسط پاک سازی عادی حذف نمی شود"},
]


def _shift_months(dt: datetime, months: int) -> datetime:
    total = (dt.year * 12 + (dt.month - 1)) + months
    year = total // 12
    month = (total % 12) + 1
    max_day = calendar.monthrange(year, month)[1]
    return dt.replace(year=year, month=month, day=min(dt.day, max_day))


def compute_cutoff_date(interval: str, ref: datetime | None = None) -> datetime:
    now = ref or timezone.now()
    if interval == "weekly":
        return now - timedelta(days=7)
    if interval == "yearly":
        return _shift_months(now, -12)
    return _shift_months(now, -1)


def compute_next_run(settings: LogCleanupSettings, ref: datetime | None = None) -> datetime | None:
    if not settings.auto_cleanup_enabled:
        return None
    now = ref or timezone.now()
    base = settings.last_run_at or now
    if settings.interval == "weekly":
        nxt = base + timedelta(days=7)
    elif settings.interval == "yearly":
        nxt = _shift_months(base, 12)
    else:
        nxt = _shift_months(base, 1)
    if nxt <= now:
        return now + timedelta(hours=1)
    return nxt


def get_or_create_cleanup_settings() -> LogCleanupSettings:
    obj, _ = LogCleanupSettings.objects.get_or_create(singleton_key="default")
    return obj


def _delete_queryset_in_batches(qs, batch_size: int) -> int:
    total = 0
    while True:
        ids = list(qs.values_list("pk", flat=True)[:batch_size])
        if not ids:
            break
        deleted, _ = qs.model.objects.filter(pk__in=ids).delete()
        total += deleted
    return total


def serialize_cleanup_settings(obj: LogCleanupSettings) -> dict[str, Any]:
    return {
        "autoCleanupEnabled": bool(obj.auto_cleanup_enabled),
        "interval": obj.interval,
        "batchSize": obj.batch_size,
        "protectSecurityLogs": bool(obj.protect_security_logs),
        "securityLogsRetentionMonths": obj.security_logs_retention_months,
        "lastRunAt": obj.last_run_at.isoformat() if obj.last_run_at else None,
        "lastRunStatus": obj.last_run_status,
        "lastDeletedCount": obj.last_deleted_count,
        "nextScheduledRunAt": obj.next_scheduled_run_at.isoformat() if obj.next_scheduled_run_at else None,
        "updatedAt": obj.updated_at.isoformat() if obj.updated_at else timezone.now().isoformat(),
    }


def serialize_cleanup_run(run: LogCleanupRun) -> dict[str, Any]:
    return {
        "id": str(run.id),
        "triggerType": run.trigger_type,
        "interval": run.interval,
        "cutoffDate": run.cutoff_date.isoformat(),
        "actorUsername": run.actor_username,
        "actorLabel": run.actor_label,
        "status": run.status,
        "totalDeleted": run.total_deleted,
        "breakdown": run.breakdown or {},
        "securityLogsDeleted": run.security_logs_deleted,
        "durationMs": run.duration_ms,
        "errorDetails": run.error_details,
        "createdAt": run.created_at.isoformat(),
    }


def build_cleanup_summary(interval_override: str | None = None) -> dict[str, Any]:
    settings = get_or_create_cleanup_settings()
    interval = interval_override if interval_override in VALID_INTERVALS else settings.interval
    cutoff = compute_cutoff_date(interval)
    sec_cutoff = _shift_months(timezone.now(), -max(3, settings.security_logs_retention_months))

    op_audit_qs = AuditLog.objects.exclude(module__in=PROTECTED_AUDIT_MODULES)
    sec_audit_qs = AuditLog.objects.filter(module__in=PROTECTED_AUDIT_MODULES)

    operational = [
        {
            "key": "operational_audit_logs",
            "label": "لاگ های عملیاتی سامانه (غیر امنیتی)",
            "total": op_audit_qs.count(),
            "eligible": op_audit_qs.filter(created_at__lt=cutoff).count(),
            "protected": False,
        },
        {
            "key": "chatbot_usage_logs",
            "label": "لاگ های مصرف چت بات",
            "total": ChatbotUsageLog.objects.count(),
            "eligible": ChatbotUsageLog.objects.filter(created_at__lt=cutoff).count(),
            "protected": False,
        },
        {
            "key": "idempotency_records",
            "label": "رکوردهای کنترل تکرار درخواست (Idempotency)",
            "total": IdempotencyRecord.objects.count(),
            "eligible": IdempotencyRecord.objects.filter(created_at__lt=cutoff).count(),
            "protected": False,
        },
        {
            "key": "ad_template_audit_logs",
            "label": "لاگ های پیش نویس و قالب آگهی",
            "total": AdTemplateAuditLog.objects.count(),
            "eligible": AdTemplateAuditLog.objects.filter(created_at__lt=cutoff).count(),
            "protected": False,
        },
        {
            "key": "sms_message_logs",
            "label": "لاگ های پیامک های ارسالی",
            "total": SmsIrMessageLog.objects.count(),
            "eligible": SmsIrMessageLog.objects.filter(created_at__lt=cutoff).count(),
            "protected": False,
        },
    ]

    sec_login_total = UserLoginEvent.objects.count()
    sec_login_elig = 0 if settings.protect_security_logs else UserLoginEvent.objects.filter(created_at__lt=sec_cutoff).count()
    sec_audit_total = sec_audit_qs.count()
    sec_audit_elig = 0 if settings.protect_security_logs else sec_audit_qs.filter(created_at__lt=sec_cutoff).count()

    security = [
        {
            "key": "security_audit_logs",
            "label": "لاگ های امنیتی و احراز هویت (سیاست مجزا)",
            "total": sec_audit_total,
            "eligible": sec_audit_elig,
            "protected": settings.protect_security_logs,
            "retentionMonths": settings.security_logs_retention_months,
        },
        {
            "key": "user_login_events",
            "label": "رویدادهای ورود کاربران (سیاست امنیتی مجزا)",
            "total": sec_login_total,
            "eligible": sec_login_elig,
            "protected": settings.protect_security_logs,
            "retentionMonths": settings.security_logs_retention_months,
        },
    ]

    total_logs = sum(c["total"] for c in operational) + sec_audit_total + sec_login_total
    eligible_total = sum(c["eligible"] for c in operational) + sec_audit_elig + sec_login_elig
    recent_runs = [serialize_cleanup_run(r) for r in LogCleanupRun.objects.all()[:30]]

    return {
        "settings": serialize_cleanup_settings(settings),
        "intervalEvaluated": interval,
        "cutoffDate": cutoff.isoformat(),
        "securityCutoffDate": sec_cutoff.isoformat(),
        "totalLogsCount": total_logs,
        "eligibleCount": eligible_total,
        "operationalCategories": operational,
        "securityCategories": security,
        "protectedEntities": PROTECTED_ENTITIES_LIST,
        "recentRuns": recent_runs,
        "schedulerEngine": "celery-beat",
    }


def execute_log_cleanup(
    *,
    trigger_type: str,
    actor_username: str,
    actor_label: str,
    interval_override: str | None = None,
    include_security_logs: bool = False,
) -> LogCleanupRun:
    settings = get_or_create_cleanup_settings()
    interval = interval_override if interval_override in VALID_INTERVALS else settings.interval
    cutoff = compute_cutoff_date(interval)
    batch_size = max(50, min(2000, settings.batch_size or 500))
    started = time.monotonic()

    breakdown: dict[str, int] = {}
    total_deleted = 0
    security_deleted = 0
    status = LogCleanupRun.Status.SUCCESS
    error_details = ""

    try:
        cnt = _delete_queryset_in_batches(
            AuditLog.objects.exclude(module__in=PROTECTED_AUDIT_MODULES).filter(created_at__lt=cutoff),
            batch_size,
        )
        breakdown["operational_audit_logs"] = cnt
        total_deleted += cnt

        cnt = _delete_queryset_in_batches(ChatbotUsageLog.objects.filter(created_at__lt=cutoff), batch_size)
        breakdown["chatbot_usage_logs"] = cnt
        total_deleted += cnt

        cnt = _delete_queryset_in_batches(IdempotencyRecord.objects.filter(created_at__lt=cutoff), batch_size)
        breakdown["idempotency_records"] = cnt
        total_deleted += cnt

        cnt = _delete_queryset_in_batches(AdTemplateAuditLog.objects.filter(created_at__lt=cutoff), batch_size)
        breakdown["ad_template_audit_logs"] = cnt
        total_deleted += cnt

        cnt = _delete_queryset_in_batches(SmsIrMessageLog.objects.filter(created_at__lt=cutoff), batch_size)
        breakdown["sms_message_logs"] = cnt
        total_deleted += cnt

        if not settings.protect_security_logs and include_security_logs:
            sec_cutoff = _shift_months(timezone.now(), -max(3, settings.security_logs_retention_months))
            s1 = _delete_queryset_in_batches(
                AuditLog.objects.filter(module__in=PROTECTED_AUDIT_MODULES, created_at__lt=sec_cutoff),
                batch_size,
            )
            s2 = _delete_queryset_in_batches(
                UserLoginEvent.objects.filter(created_at__lt=sec_cutoff),
                batch_size,
            )
            breakdown["security_audit_logs"] = s1
            breakdown["user_login_events"] = s2
            security_deleted = s1 + s2
            total_deleted += security_deleted
    except Exception as exc:
        status = LogCleanupRun.Status.PARTIAL if total_deleted > 0 else LogCleanupRun.Status.ERROR
        error_details = str(exc)

    duration_ms = int((time.monotonic() - started) * 1000)
    run = LogCleanupRun.objects.create(
        trigger_type=trigger_type,
        interval=interval,
        cutoff_date=cutoff,
        actor_username=actor_username,
        actor_label=actor_label,
        status=status,
        total_deleted=total_deleted,
        breakdown=breakdown,
        security_logs_deleted=security_deleted,
        duration_ms=duration_ms,
        error_details=error_details,
    )

    now = timezone.now()
    settings.last_run_at = now
    settings.last_run_status = status
    settings.last_deleted_count = total_deleted
    settings.next_scheduled_run_at = compute_next_run(settings, now)
    settings.save(update_fields=[
        "last_run_at",
        "last_run_status",
        "last_deleted_count",
        "next_scheduled_run_at",
        "updated_at",
    ])
    return run
