"""Celery maintenance tasks for cleaning up expired OTP challenges and sessions."""
from __future__ import annotations

from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from .models import AuthSession, OTPChallenge


@shared_task(name="apps.accounts.tasks.cleanup_expired_otp_challenges")
def cleanup_expired_otp_challenges() -> dict[str, int]:
    cutoff = timezone.now() - timedelta(hours=24)
    otp_deleted, _ = OTPChallenge.objects.filter(expires_at__lt=cutoff).delete()
    sessions_deleted, _ = AuthSession.objects.filter(expires_at__lt=cutoff).delete()
    return {"otp_deleted": otp_deleted, "sessions_deleted": sessions_deleted}
