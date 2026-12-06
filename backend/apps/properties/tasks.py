"""Celery tasks for scheduled 24-hour property purges with full error logging."""
from __future__ import annotations

from celery import shared_task
from django.utils import timezone

from apps.audit.models import AuditLog
from apps.media_files.storage import PhysicalMediaDeletionError
from apps.properties.models import Property

from .deletion_service import permanently_purge_property


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def purge_single_property_task(self, property_id: str) -> str:
    try:
        return permanently_purge_property(
            property_id, enforce_due=True, actor_label="celery_worker"
        )
    except PhysicalMediaDeletionError as exc:
        AuditLog.objects.create(
            level=AuditLog.Level.ERROR,
            module="properties",
            actor_type="system",
            actor_label="celery_worker",
            action="خطا در حذف فیزیکی رسانه هنگام حذف خودکار آگهی",
            details=f"property_id={property_id}; error={exc}",
        )
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=1)
def purge_expired_pending_deletions(self) -> dict[str, int]:
    """
    Periodic Celery Beat task (every 5 minutes) purging ONLY properties whose
    status == pending_deletion AND scheduled_purge_at <= now.
    Sold / rented / archived / inactive properties are NEVER auto-deleted.
    """
    now = timezone.now()
    due_ids = list(
        Property.objects.filter(
            status=Property.Status.PENDING_DELETION,
            scheduled_purge_at__isnull=False,
            scheduled_purge_at__lte=now,
        ).values_list("id", flat=True)
    )

    summary = {"purged": 0, "skipped": 0, "failed": 0}
    for prop_id in due_ids:
        try:
            outcome = permanently_purge_property(
                prop_id, enforce_due=True, actor_label="celery_beat"
            )
            if outcome == "purged":
                summary["purged"] += 1
            else:
                summary["skipped"] += 1
        except Exception as exc:
            summary["failed"] += 1
            AuditLog.objects.create(
                level=AuditLog.Level.ERROR,
                module="properties",
                actor_type="system",
                actor_label="celery_beat",
                action="خطای زمان بند حذف دائمی ۲۴ ساعته",
                details=f"property_id={prop_id}; error={exc}",
            )
    return summary
