"""Celery tasks for automated idempotent database log cleanup."""
from __future__ import annotations

from celery import shared_task
from django.utils import timezone

from .log_cleanup_service import execute_log_cleanup, get_or_create_cleanup_settings, serialize_cleanup_run


@shared_task(bind=True, max_retries=2, default_retry_delay=60)
def run_scheduled_log_cleanup(self) -> dict[str, object]:
    """Executed periodically by Celery Beat; runs only when enabled and due."""
    settings = get_or_create_cleanup_settings()
    if not settings.auto_cleanup_enabled:
        return {"skipped": True, "reason": "auto_cleanup_disabled"}

    now = timezone.now()
    if settings.next_scheduled_run_at and now < settings.next_scheduled_run_at:
        return {"skipped": True, "reason": "not_due_yet", "nextRun": settings.next_scheduled_run_at.isoformat()}

    run = execute_log_cleanup(
        trigger_type="scheduled",
        actor_username="celery_beat",
        actor_label="زمان بند خودکار Celery Beat",
        include_security_logs=not settings.protect_security_logs,
    )
    return {"skipped": False, "run": serialize_cleanup_run(run)}
