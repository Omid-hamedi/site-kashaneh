"""Atomic permanent property deletion, strict physical media removal, and bot-post cleanup."""
from __future__ import annotations

from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit.models import AuditLog
from apps.bots.models import PublicationJob
from apps.media_files.models import PropertyMedia
from apps.media_files.storage import delete_storage_keys_strictly
from apps.properties.models import Property
from apps.properties.services import invalidate_property_caches


def mark_bot_posts_for_deletion(prop: Property) -> int:
    """Stop future bot publishing and queue active bot posts for platform removal."""
    updated = PublicationJob.objects.filter(
        property=prop,
        is_active_post=True,
    ).update(
        status=PublicationJob.Status.PENDING_DELETE,
        is_active_post=False,
        last_error="",
        updated_at=timezone.now(),
    )
    return updated


def permanently_purge_property(
    property_id: Any,
    *,
    enforce_due: bool = True,
    actor_label: str = "celery_beat",
) -> str:
    """
    Idempotent, race-safe permanent deletion of a pending_deletion property and all media files.
    Aborts and rolls back DB deletion if physical media deletion fails.
    Never removes PropertyCodeRegistry so allocated property codes remain permanently reserved.
    """
    now = timezone.now()

    with transaction.atomic():
        prop = (
            Property.objects.select_for_update(skip_locked=True)
            .filter(id=property_id)
            .first()
        )
        if prop is None:
            return "skipped_not_found"

        if prop.status != Property.Status.PENDING_DELETION:
            return "skipped_not_pending"

        if enforce_due:
            if prop.scheduled_purge_at is None or prop.scheduled_purge_at > now:
                return "skipped_not_due"

        media_rows = list(PropertyMedia.objects.filter(property=prop))
        keys_to_delete: list[str] = []
        for m in media_rows:
            for k in (m.storage_key, m.optimized_key, m.thumbnail_key):
                if k:
                    keys_to_delete.append(k)

        bot_jobs_marked = mark_bot_posts_for_deletion(prop)
        code_snapshot = prop.code
        title_snapshot = prop.title

        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="properties",
            actor_type="system" if actor_label == "celery_beat" else "admin",
            actor_label=actor_label,
            action=f"حذف دائمی آگهی {code_snapshot} و رسانه های مرتبط",
            details=(
                f"title={title_snapshot}; media_files={len(media_rows)}; "
                f"bot_posts_marked={bot_jobs_marked}"
            ),
        )

        # Delete DB rows first inside atomic transaction; physical deletion failure rolls back transaction!
        prop.delete()
        delete_storage_keys_strictly(keys_to_delete)
        transaction.on_commit(invalidate_property_caches)

    return "purged"
