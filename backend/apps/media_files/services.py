"""Transactional media upload, replace, reorder, set-primary, and strict physical deletion services."""
from __future__ import annotations

from typing import Any

from django.db import transaction
from django.db.models import Max
from rest_framework.exceptions import APIException, ValidationError

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog
from apps.cms_settings.models import SiteSettings
from apps.properties.models import Property
from apps.properties.services import invalidate_property_caches
from config.central_config import load_central_config

from .models import PropertyMedia
from .processor import probe_video_metadata, process_image_bytes
from .storage import (
    PhysicalMediaDeletionError,
    delete_storage_keys_strictly,
    generate_random_storage_key,
    write_bytes_to_private_storage,
)
from .validators import HARD_MAX_IMAGES_PER_PROPERTY, MediaValidationError, validate_media_upload


class MediaStorageOperationError(APIException):
    status_code = 500
    default_detail = "عملیات حذف فیزیکی فایل رسانه کامل نشد."
    default_code = "media_physical_delete_failed"


def _resolve_media_limits() -> tuple[int, int]:
    cfg = load_central_config()
    settings_obj = SiteSettings.objects.filter(singleton_key="default").first()
    if settings_obj:
        max_images = min(HARD_MAX_IMAGES_PER_PROPERTY, settings_obj.max_images_per_property)
        max_video_mb = settings_obj.max_video_size_mb
    else:
        max_images = min(HARD_MAX_IMAGES_PER_PROPERTY, cfg.media.max_images_per_property)
        max_video_mb = cfg.media.default_max_video_size_mb
    return max_images, max_video_mb


def _detect_libmagic_mime(header_bytes: bytes) -> str | None:
    try:
        import magic

        return magic.from_buffer(header_bytes[:4096], mime=True)
    except Exception:
        return None


def _prepare_and_store_uploaded_file(
    *,
    property_id: Any,
    uploaded_file: Any,
    existing_image_count: int,
    replacing_existing_image: bool,
) -> dict[str, Any]:
    max_images, max_video_mb = _resolve_media_limits()
    raw_bytes = uploaded_file.read()
    filename = getattr(uploaded_file, "name", "") or ""
    declared_mime = getattr(uploaded_file, "content_type", "") or ""
    magic_mime = _detect_libmagic_mime(raw_bytes[:4096])

    try:
        validated = validate_media_upload(
            filename=filename,
            declared_mime=declared_mime,
            file_size_bytes=len(raw_bytes),
            header_bytes=raw_bytes[:64],
            existing_image_count=existing_image_count,
            max_images_limit=max_images,
            max_video_size_mb=max_video_mb,
            magic_detected_mime=magic_mime,
            replacing_existing_image=replacing_existing_image,
        )
    except MediaValidationError as exc:
        raise ValidationError({"file": str(exc)}) from exc

    written_keys: list[str] = []
    try:
        storage_key = generate_random_storage_key(
            property_id=property_id,
            media_type=validated.media_type,
            extension=validated.safe_extension,
            variant="original",
        )
        optimized_key = ""
        thumbnail_key = ""
        width = None
        height = None
        duration_sec = None
        final_mime = validated.detected_mime

        if validated.media_type == PropertyMedia.MediaType.IMAGE:
            try:
                processed = process_image_bytes(raw_bytes)
            except Exception as exc:
                raise ValidationError(
                    {"file": "فایل تصویری خراب است یا قابل پردازش نیست."}
                ) from exc

            width = processed.width
            height = processed.height
            stored_original = processed.stripped_original_bytes or raw_bytes
            write_bytes_to_private_storage(storage_key, stored_original)
            written_keys.append(storage_key)

            if processed.optimized_bytes:
                optimized_key = generate_random_storage_key(
                    property_id=property_id,
                    media_type="image",
                    extension=processed.optimized_extension,
                    variant="opt",
                )
                write_bytes_to_private_storage(optimized_key, processed.optimized_bytes)
                written_keys.append(optimized_key)

            if processed.thumbnail_bytes:
                thumbnail_key = generate_random_storage_key(
                    property_id=property_id,
                    media_type="image",
                    extension=processed.thumbnail_extension,
                    variant="thumb",
                )
                write_bytes_to_private_storage(thumbnail_key, processed.thumbnail_bytes)
                written_keys.append(thumbnail_key)
        else:
            video_path = write_bytes_to_private_storage(storage_key, raw_bytes)
            written_keys.append(storage_key)
            probe = probe_video_metadata(video_path)
            width = probe.width
            height = probe.height
            duration_sec = probe.duration_sec

        return {
            "media_type": validated.media_type,
            "storage_key": storage_key,
            "optimized_key": optimized_key,
            "thumbnail_key": thumbnail_key,
            "mime_type": final_mime,
            "file_size_bytes": validated.file_size_bytes,
            "width": width,
            "height": height,
            "duration_sec": duration_sec,
            "written_keys": written_keys,
        }
    except Exception:
        if written_keys:
            try:
                delete_storage_keys_strictly(written_keys)
            except PhysicalMediaDeletionError:
                pass
        raise


def upload_library_media(
    *,
    actor: AdminUser,
    uploaded_file: Any,
    title: str = "",
    alt_text: str = "",
    scope: str = PropertyMedia.Scope.LIBRARY,
) -> PropertyMedia:
    written_keys: list[str] = []
    valid_scope = (
        scope
        if scope in {c[0] for c in PropertyMedia.Scope.choices}
        else PropertyMedia.Scope.LIBRARY
    )
    try:
        with transaction.atomic():
            stored = _prepare_and_store_uploaded_file(
                property_id=f"library/{valid_scope}",
                uploaded_file=uploaded_file,
                existing_image_count=0,
                replacing_existing_image=False,
            )
            written_keys = stored["written_keys"]
            display_title = (title or getattr(uploaded_file, "name", "") or "رسانه سایت")[:180]
            media = PropertyMedia.objects.create(
                property=None,
                scope=valid_scope,
                title=display_title,
                media_type=stored["media_type"],
                storage_key=stored["storage_key"],
                optimized_key=stored["optimized_key"],
                thumbnail_key=stored["thumbnail_key"],
                mime_type=stored["mime_type"],
                file_size_bytes=stored["file_size_bytes"],
                width=stored["width"],
                height=stored["height"],
                duration_sec=stored["duration_sec"],
                sort_order=0,
                is_primary=False,
                alt_text=(alt_text or display_title)[:220],
            )
            AuditLog.objects.create(
                level=AuditLog.Level.INFO,
                module="media",
                actor_type="admin",
                actor_label=actor.username,
                action=f"بارگذاری فایل در بخش {valid_scope}",
                details=f"media_id={media.id}",
            )
        return media
    except Exception:
        if written_keys:
            try:
                delete_storage_keys_strictly(written_keys)
            except PhysicalMediaDeletionError:
                pass
        raise


def update_media_metadata(
    *,
    media: PropertyMedia,
    actor: AdminUser,
    title: str | None = None,
    alt_text: str | None = None,
) -> PropertyMedia:
    """Update display title and alt text without altering physical storage keys or URL."""
    with transaction.atomic():
        locked = PropertyMedia.objects.select_for_update().get(id=media.id)
        if title is not None:
            locked.title = title.strip()[:180]
        if alt_text is not None:
            locked.alt_text = alt_text.strip()[:220]
        locked.save(update_fields=["title", "alt_text", "updated_at"])
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="media",
            actor_type="admin",
            actor_label=actor.username,
            action="بروزرسانی عنوان رسانه بدون تغییر مسیر فایل",
            details=f"media_id={locked.id}",
        )
    return locked


def upload_property_media(
    *,
    prop: Property,
    actor: AdminUser,
    uploaded_file: Any,
    alt_text: str = "",
    is_primary: bool = False,
) -> PropertyMedia:
    written_keys: list[str] = []
    try:
        with transaction.atomic():
            locked_prop = Property.objects.select_for_update().get(id=prop.id)
            existing_images = PropertyMedia.objects.filter(
                property=locked_prop, media_type=PropertyMedia.MediaType.IMAGE
            ).count()

            stored = _prepare_and_store_uploaded_file(
                property_id=locked_prop.id,
                uploaded_file=uploaded_file,
                existing_image_count=existing_images,
                replacing_existing_image=False,
            )
            written_keys = stored["written_keys"]

            max_order = (
                PropertyMedia.objects.filter(property=locked_prop).aggregate(m=Max("sort_order"))["m"]
                or 0
            )
            make_primary = False
            if stored["media_type"] == PropertyMedia.MediaType.IMAGE:
                if is_primary or existing_images == 0:
                    make_primary = True
                    PropertyMedia.objects.filter(
                        property=locked_prop, is_primary=True
                    ).update(is_primary=False)

            media = PropertyMedia.objects.create(
                property=locked_prop,
                scope=PropertyMedia.Scope.PROPERTY,
                title=(alt_text or getattr(uploaded_file, "name", "") or locked_prop.code)[:180],
                media_type=stored["media_type"],
                storage_key=stored["storage_key"],
                optimized_key=stored["optimized_key"],
                thumbnail_key=stored["thumbnail_key"],
                mime_type=stored["mime_type"],
                file_size_bytes=stored["file_size_bytes"],
                width=stored["width"],
                height=stored["height"],
                duration_sec=stored["duration_sec"],
                sort_order=max_order + 1,
                is_primary=make_primary,
                alt_text=alt_text[:220],
            )
            AuditLog.objects.create(
                level=AuditLog.Level.INFO,
                module="media",
                actor_type="admin",
                actor_label=actor.username,
                action=f"بارگذاری رسانه {media.media_type} برای ملک {locked_prop.code}",
                details=f"media_id={media.id}",
            )
        invalidate_property_caches()
        return media
    except Exception:
        if written_keys:
            try:
                delete_storage_keys_strictly(written_keys)
            except PhysicalMediaDeletionError:
                pass
        raise


def replace_property_media(
    *,
    media: PropertyMedia,
    actor: AdminUser,
    uploaded_file: Any,
    alt_text: str | None = None,
) -> PropertyMedia:
    written_keys: list[str] = []
    try:
        with transaction.atomic():
            locked_media = PropertyMedia.objects.select_for_update().select_related("property").get(
                id=media.id
            )
            old_keys = [
                k
                for k in (
                    locked_media.storage_key,
                    locked_media.optimized_key,
                    locked_media.thumbnail_key,
                )
                if k
            ]
            existing_images = (
                PropertyMedia.objects.filter(
                    property=locked_media.property, media_type=PropertyMedia.MediaType.IMAGE
                ).count()
                if locked_media.property_id
                else 0
            )

            stored = _prepare_and_store_uploaded_file(
                property_id=locked_media.property_id or f"library/{locked_media.scope}",
                uploaded_file=uploaded_file,
                existing_image_count=existing_images,
                replacing_existing_image=(
                    locked_media.media_type == PropertyMedia.MediaType.IMAGE
                ),
            )
            written_keys = stored["written_keys"]

            locked_media.media_type = stored["media_type"]
            locked_media.storage_key = stored["storage_key"]
            locked_media.optimized_key = stored["optimized_key"]
            locked_media.thumbnail_key = stored["thumbnail_key"]
            locked_media.mime_type = stored["mime_type"]
            locked_media.file_size_bytes = stored["file_size_bytes"]
            locked_media.width = stored["width"]
            locked_media.height = stored["height"]
            locked_media.duration_sec = stored["duration_sec"]
            if locked_media.media_type != PropertyMedia.MediaType.IMAGE:
                locked_media.is_primary = False
            if alt_text is not None:
                locked_media.alt_text = alt_text[:220]
            locked_media.save()

            try:
                delete_storage_keys_strictly(old_keys)
            except PhysicalMediaDeletionError as exc:
                raise MediaStorageOperationError(str(exc)) from exc

            target_label = locked_media.property.code if locked_media.property_id else locked_media.scope
            AuditLog.objects.create(
                level=AuditLog.Level.INFO,
                module="media",
                actor_type="admin",
                actor_label=actor.username,
                action=f"جایگزینی رسانه در بخش {target_label}",
                details=f"media_id={locked_media.id}",
            )
        invalidate_property_caches()
        return locked_media
    except Exception:
        if written_keys:
            try:
                delete_storage_keys_strictly(written_keys)
            except PhysicalMediaDeletionError:
                pass
        raise


def set_primary_property_media(*, media: PropertyMedia, actor: AdminUser) -> PropertyMedia:
    with transaction.atomic():
        locked = PropertyMedia.objects.select_for_update().select_related("property").get(id=media.id)
        if locked.media_type != PropertyMedia.MediaType.IMAGE:
            raise ValidationError({"media": "فقط تصویر می تواند به عنوان عکس اصلی انتخاب شود."})
        PropertyMedia.objects.filter(property=locked.property, is_primary=True).update(is_primary=False)
        locked.is_primary = True
        locked.save(update_fields=["is_primary", "updated_at"])
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="media",
            actor_type="admin",
            actor_label=actor.username,
            action=f"تعیین تصویر اصلی ملک {locked.property.code}",
            details=f"media_id={locked.id}",
        )
    return locked


def reorder_property_media(*, prop: Property, actor: AdminUser, media_ids: list[Any]) -> list[PropertyMedia]:
    with transaction.atomic():
        items = list(PropertyMedia.objects.select_for_update().filter(property=prop))
        by_id = {item.id: item for item in items}
        if len(media_ids) != len(by_id) or set(media_ids) != set(by_id.keys()):
            raise ValidationError(
                {"media_ids": "لیست شناسه ها باید دقیقاً شامل تمام رسانه های همین ملک باشد."}
            )
        for idx, mid in enumerate(media_ids, start=1):
            obj = by_id[mid]
            obj.sort_order = idx
            obj.save(update_fields=["sort_order", "updated_at"])
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="media",
            actor_type="admin",
            actor_label=actor.username,
            action=f"مرتب سازی رسانه های ملک {prop.code}",
            details=f"count={len(media_ids)}",
        )
    return list(PropertyMedia.objects.filter(property=prop).order_by("sort_order", "created_at"))


def delete_property_media(*, media: PropertyMedia, actor: AdminUser) -> None:
    """Delete DB record and physical files strictly in lockstep; fails loudly if disk unlink fails."""
    with transaction.atomic():
        locked = PropertyMedia.objects.select_for_update().select_related("property").get(id=media.id)
        prop = locked.property
        was_primary = locked.is_primary
        keys = [k for k in (locked.storage_key, locked.optimized_key, locked.thumbnail_key) if k]
        target_label = prop.code if prop else locked.scope

        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="media",
            actor_type="admin",
            actor_label=actor.username,
            action=f"حذف فیزیکی رسانه {target_label}",
            details=f"media_id={locked.id}",
        )
        locked.delete()

        try:
            delete_storage_keys_strictly(keys)
        except PhysicalMediaDeletionError as exc:
            raise MediaStorageOperationError(str(exc)) from exc

        if was_primary and prop is not None:
            next_img = (
                PropertyMedia.objects.filter(property=prop, media_type=PropertyMedia.MediaType.IMAGE)
                .order_by("sort_order", "created_at")
                .first()
            )
            if next_img:
                next_img.is_primary = True
                next_img.save(update_fields=["is_primary", "updated_at"])

    invalidate_property_caches()
