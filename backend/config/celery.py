"""Celery configuration and Beat schedule for Kashaneh Backend."""
from __future__ import annotations

import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

app = Celery("kashaneh")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "purge-expired-pending-deletions-every-5-min": {
        "task": "apps.properties.tasks.purge_expired_pending_deletions",
        "schedule": crontab(minute="*/5"),
    },
    "cleanup-expired-otp-challenges-hourly": {
        "task": "apps.accounts.tasks.cleanup_expired_otp_challenges",
        "schedule": crontab(minute=15),
    },
    "check-telegram-proxies-health-every-5-min": {
        "task": "apps.bots.tasks.check_telegram_proxies_health_task",
        "schedule": crontab(minute="*/5"),
    },
    "run-scheduled-log-cleanup-hourly": {
        "task": "apps.audit.tasks.run_scheduled_log_cleanup",
        "schedule": crontab(minute=40),
    },
}
