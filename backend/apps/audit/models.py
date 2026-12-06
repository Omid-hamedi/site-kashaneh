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
