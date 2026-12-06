"""Atomic property code allocation and prefix configuration services."""
from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog

from .models import PropertyCodeRegistry, PropertyPrefixConfig


def format_property_code(prefix: str, sequence_number: int, digits_count: int) -> str:
    return f"{prefix.upper()}-{str(sequence_number).zfill(digits_count)}"


def allocate_next_property_code(
    *,
    category_slug: str,
    title_snapshot: str,
    actor_admin: AdminUser | None = None,
    property_id=None,
) -> PropertyCodeRegistry:
    """
    Atomically allocate a permanent, non-reusable property code using SELECT FOR UPDATE
    and the immutable PropertyCodeRegistry table.
    """
    with transaction.atomic():
        prefix_cfg = (
            PropertyPrefixConfig.objects.select_for_update()
            .filter(category_slug=category_slug, is_active=True)
            .first()
        )
        if not prefix_cfg:
            raise ValidationError(
                {"category": f"الگوی کدگذاری فعال برای دسته «{category_slug}» یافت نشد."}
            )

        seq = prefix_cfg.next_sequence
        while True:
            candidate = format_property_code(prefix_cfg.prefix, seq, prefix_cfg.digits_count)
            exists = PropertyCodeRegistry.objects.filter(code=candidate).exists()
            if not exists and not PropertyCodeRegistry.objects.filter(
                prefix=prefix_cfg.prefix, sequence_number=seq
            ).exists():
                break
            seq += 1

        prefix_cfg.next_sequence = seq + 1
        prefix_cfg.save(update_fields=["next_sequence", "updated_at"])

        entry = PropertyCodeRegistry.objects.create(
            code=candidate,
            prefix_config=prefix_cfg,
            prefix=prefix_cfg.prefix,
            sequence_number=seq,
            property_id=property_id,
            property_title_snapshot=title_snapshot[:220],
            allocated_by=actor_admin,
        )

    return entry


def update_prefix_configuration(
    *,
    prefix_key: str,
    actor_admin: AdminUser,
    new_prefix: str | None = None,
    title_fa: str | None = None,
    digits_count: int | None = None,
    next_sequence: int | None = None,
    is_active: bool | None = None,
) -> PropertyPrefixConfig:
    with transaction.atomic():
        cfg = (
            PropertyPrefixConfig.objects.select_for_update()
            .filter(prefix=prefix_key.upper())
            .first()
        )
        if not cfg:
            raise ValidationError({"prefix": "پیشوند کدگذاری مورد نظر یافت نشد."})

        if new_prefix:
            clean_new = new_prefix.strip().upper()
            if (
                clean_new != cfg.prefix
                and PropertyPrefixConfig.objects.filter(prefix=clean_new).exists()
            ):
                raise ValidationError({"prefix": "این پیشوند قبلا ثبت شده است."})
            cfg.prefix = clean_new
        if title_fa is not None:
            cfg.title_fa = title_fa.strip()
        if digits_count is not None:
            if not (3 <= digits_count <= 8):
                raise ValidationError({"digits_count": "تعداد ارقام کد باید بین ۳ تا ۸ باشد."})
            cfg.digits_count = digits_count
        if next_sequence is not None:
            if next_sequence < 1:
                raise ValidationError({"next_sequence": "شماره شروع باید حداقل ۱ باشد."})
            cfg.next_sequence = next_sequence
        if is_active is not None:
            cfg.is_active = is_active

        cfg.save()

    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"تغییر تنظیمات پیشوند {cfg.prefix}",
        details=f"digits={cfg.digits_count}, next_seq={cfg.next_sequence}, active={cfg.is_active}",
    )
    return cfg


def create_prefix_configuration(
    *,
    actor_admin: AdminUser,
    prefix: str,
    category_slug: str,
    title_fa: str,
    digits_count: int = 4,
    next_sequence: int = 1001,
) -> PropertyPrefixConfig:
    clean_prefix = prefix.strip().upper()
    clean_slug = category_slug.strip().lower()
    if not clean_prefix.isalnum() or len(clean_prefix) < 2:
        raise ValidationError({"prefix": "پیشوند باید شامل حروف/اعداد انگلیسی معتبر باشد."})
    if not (3 <= digits_count <= 8):
        raise ValidationError({"digits_count": "تعداد ارقام باید بین ۳ تا ۸ باشد."})
    if PropertyPrefixConfig.objects.filter(prefix=clean_prefix).exists():
        raise ValidationError({"prefix": "این پیشوند قبلا ثبت شده است."})
    if PropertyPrefixConfig.objects.filter(category_slug=clean_slug).exists():
        raise ValidationError({"category_slug": "برای این شناسه دسته قبلا پیشوند تعریف شده است."})

    cfg = PropertyPrefixConfig.objects.create(
        prefix=clean_prefix,
        category_slug=clean_slug,
        title_fa=title_fa.strip(),
        digits_count=digits_count,
        next_sequence=next_sequence,
        is_active=True,
    )
    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"افزودن نوع و پیشوند جدید {cfg.prefix}",
        details=cfg.title_fa,
    )
    return cfg
