"""Secure private media storage with randomized UUID keys and verified physical deletion."""
from __future__ import annotations

import os
import uuid
from collections.abc import Iterable
from pathlib import Path


class PhysicalMediaDeletionError(OSError):
    """Raised when one or more media files cannot be physically removed from disk."""


def get_private_media_root(override_root: str | Path | None = None) -> Path:
    if override_root is not None:
        return Path(override_root).resolve()
    try:
        from django.conf import settings

        return Path(settings.PRIVATE_MEDIA_ROOT).resolve()
    except Exception:
        return Path(os.environ.get("PRIVATE_MEDIA_ROOT", "/tmp/kashaneh_private_media")).resolve()


def generate_random_storage_key(
    *, property_id: object, media_type: str, extension: str, variant: str = "original"
) -> str:
    """Generate non-predictable storage key; never uses client-supplied file names."""
    clean_ext = extension.lstrip(".").lower()
    token = uuid.uuid4().hex
    return f"properties/{property_id}/{media_type}/{token}_{variant}.{clean_ext}"


def resolve_private_media_path(storage_key: str, *, private_root: str | Path | None = None) -> Path:
    if not storage_key or storage_key.startswith("/") or "\\" in storage_key:
        raise ValueError("کلید ذخیره سازی رسانه نامعتبر است.")
    root = get_private_media_root(private_root)
    candidate = (root / storage_key).resolve()
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ValueError("مسیر فایل خارج از دایرکتوری مجاز رسانه است.") from exc
    return candidate


def write_bytes_to_private_storage(
    storage_key: str, content: bytes, *, private_root: str | Path | None = None
) -> Path:
    target = resolve_private_media_path(storage_key, private_root=private_root)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_name(f".{target.name}.{uuid.uuid4().hex[:8]}.tmp")
    with open(tmp_path, "wb") as handle:
        handle.write(content)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(tmp_path, target)
    return target


def delete_storage_keys_strictly(
    keys: Iterable[str], *, private_root: str | Path | None = None
) -> list[str]:
    """
    Physically remove every storage key and verify it no longer exists on disk.
    Never reports success if any file still remains.
    """
    root = get_private_media_root(private_root)
    deleted: list[str] = []
    failed: list[str] = []

    for raw_key in keys:
        key = (raw_key or "").strip()
        if not key:
            continue
        try:
            path = resolve_private_media_path(key, private_root=root)
            if path.exists():
                path.unlink()
            if path.exists():
                failed.append(key)
            else:
                deleted.append(key)
        except Exception:
            failed.append(key)

    if failed:
        raise PhysicalMediaDeletionError(
            f"حذف فیزیکی فایل های رسانه کامل نشد: {', '.join(failed)}"
        )

    # Clean up empty parent directories under private root safely
    for key in deleted:
        try:
            parent = resolve_private_media_path(key, private_root=root).parent
            while parent != root and parent.exists():
                if any(parent.iterdir()):
                    break
                parent.rmdir()
                parent = parent.parent
        except OSError:
            pass

    return deleted
