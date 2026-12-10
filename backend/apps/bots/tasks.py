"""Celery tasks for asynchronous bot publishing and pending-deletion post cleanup."""
from __future__ import annotations

from celery import shared_task

from apps.properties.models import Property

from .adapters import PLATFORM_CAPABILITIES
from .proxy_manager import TelegramProxyManager
from .services import delete_bot_posts_for_property, publish_property_to_platform


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def publish_property_to_bots_task(
    self, property_id: str, platforms: list[str] | None = None, actor_label: str = "celery"
) -> dict[str, str]:
    prop = Property.objects.filter(id=property_id).select_related("category", "city", "city__province").first()
    if not prop or prop.status != Property.Status.ACTIVE:
        return {"status": "skipped_not_active"}

    target_platforms = platforms or list(PLATFORM_CAPABILITIES.keys())
    results: dict[str, str] = {}
    for platform in target_platforms:
        job = publish_property_to_platform(prop=prop, platform=platform, actor_label=actor_label)
        results[platform] = job.status
    return results


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def delete_bot_posts_for_property_task(self, property_id: str, actor_label: str = "celery") -> dict[str, int]:
    return delete_bot_posts_for_property(prop_id=property_id, actor_label=actor_label)


@shared_task(bind=True, max_retries=0)
def check_telegram_proxies_health_task(self, actor_label: str = "celery") -> dict[str, object]:
    profile = TelegramProxyManager.ensure_service_registry()
    if not profile.proxy_enabled:
        return {"status": "skipped_proxy_disabled"}
    return TelegramProxyManager.run_health_check_and_failover(actor_label=actor_label)
