"""Audit log and confidential access trail models."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class AuditLog(UUIDTimeStampedModel):
    class Level(models.TextChoices):
        INFO = "info", "اطلاعات"
        WARNING = "warning", "هشدار"
        ERROR = "error", "خطا"

    level = models.CharField(max_length=12, choices=Level.choices, default=Level.INFO)
    module = models.CharField(max_length=40, db_index=True)
    actor_type = models.CharField(max_length=16, default="system")
    actor_label = models.CharField(max_length=140)
    action = models.CharField(max_length=180)
    details = models.TextField(blank=True)
    ip_masked = models.CharField(max_length=64, blank=True)

    class Meta:
        db_table = "kashaneh_audit_logs"
        ordering = ["-created_at"]


class ConfidentialAccessLog(UUIDTimeStampedModel):
    admin_user = models.ForeignKey(
        "accounts.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="confidential_access_logs",
    )
    actor_username = models.CharField(max_length=64)
    property_id = models.UUIDField(db_index=True)
    property_code = models.CharField(max_length=32, db_index=True)
    action = models.CharField(max_length=180)
    details = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_confidential_access_logs"
        ordering = ["-created_at"]


class DataPurgeAuditLog(UUIDTimeStampedModel):
    """Immutable audit log recording every soft-delete, restore, and permanent purge operation."""

    class ActionType(models.TextChoices):
        SOFT_DELETE = "soft_delete", "انتقال به سطل بازیافت"
        RESTORE = "restore", "بازگرداندن از سطل بازیافت"
        PERMANENT_DELETE = "permanent_delete", "پاک کردن دائمی"
        PERMANENT_DELETE_BLOCKED = "permanent_delete_blocked", "مسدودسازی حذف دائمی به دلیل وابستگی"

    action_type = models.CharField(max_length=32, choices=ActionType.choices, db_index=True)
    entity_type = models.CharField(max_length=40, db_index=True)
    entity_id = models.CharField(max_length=64, db_index=True)
    entity_code = models.CharField(max_length=64, blank=True, default="")
    entity_title = models.CharField(max_length=240, blank=True, default="")
    actor_username = models.CharField(max_length=64, db_index=True)
    actor_id = models.UUIDField(null=True, blank=True)
    reason = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=24, default="success")
    details = models.TextField(blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_data_purge_audit_logs"
        ordering = ["-created_at"]


class IdempotencyRecord(UUIDTimeStampedModel):
    """Server-side idempotency registry preventing duplicate creation/mutation submissions."""

    idempotency_key = models.CharField(max_length=128)
    scope = models.CharField(max_length=64, db_index=True)
    actor_key = models.CharField(max_length=128, db_index=True)
    request_hash = models.CharField(max_length=64)
    status_code = models.PositiveSmallIntegerField(default=200)
    response_payload = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_idempotency_records"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("idempotency_key", "scope", "actor_key"),
                name="uniq_idempotency_scope_actor",
            )
        ]
