"""Celery tasks for asynchronous media variant generation/verification."""
from __future__ import annotations

from celery import shared_task

from .models import PropertyMedia
from .processor import process_image_bytes
from .storage import (
    generate_random_storage_key,
    resolve_private_media_path,
    write_bytes_to_private_storage,
)


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def ensure_media_variants_task(self, media_id: str) -> str:
    """Idempotent task ensuring optimized and thumbnail variants exist for an image."""
    media = PropertyMedia.objects.filter(id=media_id).first()
    if not media or media.media_type != PropertyMedia.MediaType.IMAGE:
        return "skipped"
    if media.optimized_key and media.thumbnail_key:
        return "already_ready"

    src_path = resolve_private_media_path(media.storage_key)
    if not src_path.exists():
        return "missing_source"

    raw_bytes = src_path.read_bytes()
    processed = process_image_bytes(raw_bytes)
    updated_fields: list[str] = []

    if processed.width and not media.width:
        media.width = processed.width
        updated_fields.append("width")
    if processed.height and not media.height:
        media.height = processed.height
        updated_fields.append("height")

    if processed.optimized_bytes and not media.optimized_key:
        opt_key = generate_random_storage_key(
            property_id=media.property_id,
            media_type="image",
            extension=processed.optimized_extension,
            variant="opt",
        )
        write_bytes_to_private_storage(opt_key, processed.optimized_bytes)
        media.optimized_key = opt_key
        updated_fields.append("optimized_key")

    if processed.thumbnail_bytes and not media.thumbnail_key:
        thumb_key = generate_random_storage_key(
            property_id=media.property_id,
            media_type="image",
            extension=processed.thumbnail_extension,
            variant="thumb",
        )
        write_bytes_to_private_storage(thumb_key, processed.thumbnail_bytes)
        media.thumbnail_key = thumb_key
        updated_fields.append("thumbnail_key")

    if updated_fields:
        updated_fields.append("updated_at")
        media.save(update_fields=updated_fields)
        return "generated"
    return "noop"
