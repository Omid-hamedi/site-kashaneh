"""Atomic property code allocation, prefix CRUD, safe dependency checks, and coding templates."""
from __future__ import annotations

import re
import uuid

from django.db import transaction
from django.db.models import Q
from rest_framework.exceptions import ValidationError

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog

from .formatters import (
    DEFAULT_CODING_TEMPLATES,
    _sanitize_pattern,
    _sanitize_separator,
    current_jalali_year,
    format_property_code,
    normalize_template_name,
)
from .models import PropertyCodeRegistry, PropertyCodingTemplate, PropertyPrefixConfig


def _find_prefix_config(id_or_prefix: str) -> PropertyPrefixConfig | None:
    raw = (id_or_prefix or "").strip()
    if not raw:
        return None
    try:
        uid = uuid.UUID(raw)
        found = PropertyPrefixConfig.objects.filter(id=uid, is_deleted=False).first()
        if found:
            return found
    except (ValueError, TypeError):
        pass
    return PropertyPrefixConfig.objects.filter(prefix=raw.upper(), is_deleted=False).first()


def ensure_default_coding_templates() -> None:
    for item in DEFAULT_CODING_TEMPLATES:
        if PropertyCodingTemplate.objects.filter(key=item["key"]).exists():
            continue
        PropertyCodingTemplate.objects.create(**item)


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
            .filter(category_slug=category_slug, is_active=True, is_deleted=False)
            .first()
        )
        if not prefix_cfg:
            raise ValidationError(
                {"category": f"الگوی کدگذاری فعال برای دسته «{category_slug}» یافت نشد."}
            )

        seq = prefix_cfg.next_sequence
        while True:
            candidate = format_property_code(
                prefix_cfg.prefix,
                seq,
                prefix_cfg.digits_count,
                separator=prefix_cfg.separator,
                pattern=prefix_cfg.pattern,
                suffix=prefix_cfg.suffix,
                include_year=prefix_cfg.include_year,
                category_slug=prefix_cfg.category_slug,
            )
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


def preview_next_property_code(*, category_slug: str = "", prefix: str = "") -> dict[str, object]:
    cfg: PropertyPrefixConfig | None = None
    if prefix.strip():
        cfg = PropertyPrefixConfig.objects.filter(prefix=prefix.strip().upper(), is_deleted=False).first()
    if not cfg and category_slug.strip():
        cfg = PropertyPrefixConfig.objects.filter(category_slug=category_slug.strip().lower(), is_deleted=False).first()
    if not cfg:
        fallback_prefix = (prefix.strip().upper() or "PRO")[:12]
        return {
            "prefix": fallback_prefix,
            "category_slug": category_slug.strip().lower(),
            "next_sequence": 1001,
            "code": format_property_code(fallback_prefix, 1001, 4),
            "configured": False,
        }

    seq = cfg.next_sequence
    while True:
        candidate = format_property_code(
            cfg.prefix,
            seq,
            cfg.digits_count,
            separator=cfg.separator,
            pattern=cfg.pattern,
            suffix=cfg.suffix,
            include_year=cfg.include_year,
            category_slug=cfg.category_slug,
        )
        if not PropertyCodeRegistry.objects.filter(
            Q(code=candidate) | Q(prefix=cfg.prefix, sequence_number=seq)
        ).exists():
            break
        seq += 1

    return {
        "id": str(cfg.id),
        "prefix": cfg.prefix,
        "category_slug": cfg.category_slug,
        "title_fa": cfg.title_fa,
        "digits_count": cfg.digits_count,
        "next_sequence": seq,
        "separator": cfg.separator,
        "pattern": cfg.pattern,
        "suffix": cfg.suffix,
        "include_year": cfg.include_year,
        "is_active": cfg.is_active,
        "code": candidate,
        "configured": True,
    }


def get_prefix_dependencies(id_or_prefix: str) -> dict[str, object]:
    cfg = _find_prefix_config(id_or_prefix)
    if not cfg:
        raise ValidationError({"prefix": "کدگذاری مورد نظر یافت نشد."})

    from apps.properties.models import Property

    linked_props = list(
        Property.objects.filter(Q(prefix=cfg.prefix) | Q(category__slug=cfg.category_slug), is_deleted=False)
        .select_related("category")
        .order_by("-created_at")[:50]
    )
    total_properties_count = Property.objects.filter(
        Q(prefix=cfg.prefix) | Q(category__slug=cfg.category_slug),
        is_deleted=False,
    ).count()
    active_properties_count = Property.objects.filter(
        Q(prefix=cfg.prefix) | Q(category__slug=cfg.category_slug),
        status=Property.Status.ACTIVE,
        is_deleted=False,
    ).count()
    registry_count = PropertyCodeRegistry.objects.filter(
        Q(prefix_config=cfg) | Q(prefix=cfg.prefix)
    ).count()

    return {
        "id": str(cfg.id),
        "prefix": cfg.prefix,
        "category_slug": cfg.category_slug,
        "title_fa": cfg.title_fa,
        "is_active": cfg.is_active,
        "total_properties_count": total_properties_count,
        "active_properties_count": active_properties_count,
        "registry_count": registry_count,
        "has_dependencies": total_properties_count > 0 or registry_count > 0,
        "can_delete_directly": total_properties_count == 0,
        "linked_properties": [
            {
                "id": str(p.id),
                "code": p.code,
                "title": p.title,
                "status": p.status,
                "category": p.category.slug if p.category else "",
            }
            for p in linked_props
        ],
    }


def update_prefix_configuration(
    *,
    prefix_key: str,
    actor_admin: AdminUser,
    new_prefix: str | None = None,
    category_slug: str | None = None,
    title_fa: str | None = None,
    digits_count: int | None = None,
    next_sequence: int | None = None,
    separator: str | None = None,
    pattern: str | None = None,
    suffix: str | None = None,
    include_year: bool | None = None,
    description: str | None = None,
    template_id: str | None = None,
    is_active: bool | None = None,
) -> PropertyPrefixConfig:
    with transaction.atomic():
        cfg = _find_prefix_config(prefix_key)
        if cfg:
            cfg = PropertyPrefixConfig.objects.select_for_update().get(id=cfg.id)
        if not cfg:
            raise ValidationError({"prefix": "پیشوند کدگذاری مورد نظر یافت نشد."})

        old_prefix = cfg.prefix
        if new_prefix is not None and new_prefix.strip():
            clean_new = new_prefix.strip().upper()
            if not clean_new.isalnum() or len(clean_new) < 2:
                raise ValidationError({"prefix": "پیشوند باید حداقل ۲ کاراکتر انگلیسی/عددی باشد."})
            if clean_new != cfg.prefix and PropertyPrefixConfig.objects.filter(prefix=clean_new).exists():
                raise ValidationError({"prefix": "این پیشوند قبلا ثبت شده است."})
            cfg.prefix = clean_new

        if category_slug is not None and category_slug.strip():
            clean_slug = re.sub(r"[^a-z0-9_-]", "", category_slug.strip().lower())
            if not clean_slug:
                raise ValidationError({"category_slug": "شناسه دسته معتبر نیست."})
            if (
                clean_slug != cfg.category_slug
                and PropertyPrefixConfig.objects.filter(category_slug=clean_slug).exists()
            ):
                raise ValidationError({"category_slug": "برای این شناسه دسته قبلا کدگذاری ثبت شده است."})
            cfg.category_slug = clean_slug

        if title_fa is not None:
            clean_title = title_fa.strip()
            if not clean_title:
                raise ValidationError({"title_fa": "عنوان نوع ملک الزامی است."})
            cfg.title_fa = clean_title
        if digits_count is not None:
            if not (3 <= digits_count <= 8):
                raise ValidationError({"digits_count": "تعداد ارقام کد باید بین ۳ تا ۸ باشد."})
            cfg.digits_count = digits_count
        if next_sequence is not None:
            if next_sequence < 1:
                raise ValidationError({"next_sequence": "شماره شروع باید حداقل ۱ باشد."})
            cfg.next_sequence = next_sequence
        if separator is not None:
            cfg.separator = _sanitize_separator(separator)
        if include_year is not None:
            cfg.include_year = bool(include_year)
        if suffix is not None:
            cfg.suffix = suffix.strip().upper()[:16]
        if pattern is not None:
            cfg.pattern = _sanitize_pattern(pattern, include_year=cfg.include_year, suffix=cfg.suffix)
        if description is not None:
            cfg.description = description.strip()
        if template_id is not None:
            try:
                cfg.template_id = uuid.UUID(str(template_id)) if template_id else None
            except (ValueError, TypeError):
                cfg.template_id = None
        if is_active is not None:
            cfg.is_active = is_active

        cfg.save()
        _sync_property_category(cfg.category_slug, cfg.title_fa)

    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"ویرایش تنظیمات کدگذاری {old_prefix} -> {cfg.prefix}",
        details=f"pattern={cfg.pattern}, sep={cfg.separator}, digits={cfg.digits_count}, next_seq={cfg.next_sequence}, active={cfg.is_active}",
    )
    return cfg


def _sync_property_category(category_slug: str, title_fa: str) -> None:
    from apps.properties.models import PropertyCategory

    clean_slug = (category_slug or "").strip().lower()
    clean_title = (title_fa or "").strip()
    if not clean_slug or not clean_title:
        return
    cat, created = PropertyCategory.objects.get_or_create(
        slug=clean_slug,
        defaults={
            "title_fa": clean_title,
            "subtitle_fa": clean_title,
            "is_active": True,
        },
    )
    if not created and cat.title_fa != clean_title:
        cat.title_fa = clean_title
        cat.save(update_fields=["title_fa", "updated_at"])


def create_prefix_configuration(
    *,
    actor_admin: AdminUser,
    prefix: str,
    category_slug: str,
    title_fa: str,
    digits_count: int = 4,
    next_sequence: int = 1001,
    separator: str = "-",
    pattern: str = "{PREFIX}{SEP}{SEQ}",
    suffix: str = "",
    include_year: bool = False,
    description: str = "",
    template_id: str | None = None,
    is_active: bool = True,
) -> PropertyPrefixConfig:
    clean_prefix = prefix.strip().upper()
    clean_slug = re.sub(r"[^a-z0-9_-]", "", (category_slug or clean_prefix).strip().lower())
    if not clean_prefix.isalnum() or len(clean_prefix) < 2:
        raise ValidationError({"prefix": "پیشوند باید شامل حروف/اعداد انگلیسی معتبر باشد."})
    if not clean_slug:
        clean_slug = clean_prefix.lower()
    if not title_fa.strip():
        raise ValidationError({"title_fa": "عنوان نوع ملک الزامی است."})
    if not (3 <= digits_count <= 8):
        raise ValidationError({"digits_count": "تعداد ارقام باید بین ۳ تا ۸ باشد."})
    if PropertyPrefixConfig.objects.filter(prefix=clean_prefix).exists():
        raise ValidationError({"prefix": "این پیشوند قبلا ثبت شده است."})
    if PropertyPrefixConfig.objects.filter(category_slug=clean_slug).exists():
        raise ValidationError({"category_slug": "برای این شناسه دسته قبلا پیشوند تعریف شده است."})

    parsed_tmpl_id = None
    if template_id:
        try:
            parsed_tmpl_id = uuid.UUID(str(template_id))
        except (ValueError, TypeError):
            parsed_tmpl_id = None

    clean_sep = _sanitize_separator(separator)
    clean_suffix = (suffix or "").strip().upper()[:16]
    clean_pattern = _sanitize_pattern(pattern, include_year=include_year, suffix=clean_suffix)

    cfg = PropertyPrefixConfig.objects.create(
        prefix=clean_prefix,
        category_slug=clean_slug,
        title_fa=title_fa.strip(),
        digits_count=digits_count,
        next_sequence=next_sequence,
        separator=clean_sep,
        pattern=clean_pattern,
        suffix=clean_suffix,
        include_year=bool(include_year),
        description=(description or "").strip(),
        template_id=parsed_tmpl_id,
        is_active=is_active,
    )
    _sync_property_category(cfg.category_slug, cfg.title_fa)
    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"افزودن کدگذاری جدید {cfg.prefix}",
        details=f"{cfg.title_fa} ({cfg.pattern})",
    )
    return cfg


def delete_prefix_configuration(
    *,
    id_or_prefix: str,
    actor_admin: AdminUser,
    safe_detach: bool = False,
) -> dict[str, object]:
    deps = get_prefix_dependencies(id_or_prefix)
    total_props = int(deps["total_properties_count"])  # type: ignore[arg-type]
    if total_props > 0 and not safe_detach:
        raise ValidationError(
            {
                "detail": f"این کدگذاری در {total_props} آگهی ثبت شده استفاده شده است. برای جلوگیری از اختلال، ابتدا تایید حذف ایمن با حفظ کد آگهی ها را فعال کنید یا کدگذاری را غیرفعال نمایید.",
                "code": "CODING_IN_USE",
                "dependencies": deps,
            }
        )

    cfg = _find_prefix_config(id_or_prefix)
    if not cfg:
        raise ValidationError({"prefix": "کدگذاری مورد نظر یافت نشد."})

    deleted_id = str(cfg.id)
    deleted_prefix = cfg.prefix
    deleted_title = cfg.title_fa

    with transaction.atomic():
        PropertyCodeRegistry.objects.filter(prefix_config=cfg).update(prefix_config=None)
        cfg.delete()

    AuditLog.objects.create(
        level=AuditLog.Level.WARNING if total_props > 0 else AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"حذف کدگذاری {deleted_prefix}",
        details=f"عنوان: {deleted_title} | آگهی های حفظ شده: {total_props}",
    )
    return {
        "deleted": True,
        "id": deleted_id,
        "prefix": deleted_prefix,
        "preserved_properties_count": total_props,
    }


def list_coding_templates() -> list[PropertyCodingTemplate]:
    ensure_default_coding_templates()
    return list(PropertyCodingTemplate.objects.all().order_by("-is_system_default", "created_at"))


def _validate_template_uniqueness(
    *,
    name: str,
    prefix_suggestion: str,
    title_suggestion: str,
    pattern: str,
    separator: str,
    digits_count: int,
    include_year: bool,
    suffix: str,
    exclude_id: uuid.UUID | None = None,
) -> None:
    norm_name = normalize_template_name(name)
    if not norm_name:
        raise ValidationError({"name": "نام قالب کدگذاری الزامی است."})

    qs = PropertyCodingTemplate.objects.all()
    if exclude_id is not None:
        qs = qs.exclude(id=exclude_id)

    for tmpl in qs:
        if normalize_template_name(tmpl.name) == norm_name:
            raise ValidationError({"name": "قالب کدگذاری با این نام قبلا ثبت شده است."})
        same_struct = (
            tmpl.prefix_suggestion.upper() == prefix_suggestion.upper()
            and tmpl.title_suggestion.strip() == title_suggestion.strip()
            and tmpl.pattern == pattern
            and tmpl.separator == separator
            and tmpl.digits_count == digits_count
            and tmpl.include_year == include_year
            and tmpl.suffix.upper() == suffix.upper()
        )
        if same_struct:
            raise ValidationError({"detail": "یک قالب تکراری با همین ساختار و مشخصات قبلا ثبت شده است."})


def create_coding_template(
    *,
    actor_admin: AdminUser,
    name: str,
    description: str = "",
    prefix_suggestion: str = "OFC",
    category_slug: str = "",
    title_suggestion: str = "",
    separator: str = "-",
    pattern: str = "{PREFIX}{SEP}{SEQ}",
    digits_count: int = 4,
    start_sequence: int = 1001,
    suffix: str = "",
    include_year: bool = False,
    is_active: bool = True,
) -> PropertyCodingTemplate:
    ensure_default_coding_templates()
    clean_name = re.sub(r"\s+", " ", (name or "").strip())
    clean_prefix = (prefix_suggestion or "OFC").strip().upper()[:12]
    clean_sep = _sanitize_separator(separator)
    clean_suffix = (suffix or "").strip().upper()[:16]
    clean_pattern = _sanitize_pattern(pattern, include_year=include_year, suffix=clean_suffix)
    clean_slug = re.sub(r"[^a-z0-9_-]", "", (category_slug or clean_prefix).strip().lower())
    clean_title = (title_suggestion or "").strip()

    if not (3 <= digits_count <= 8):
        raise ValidationError({"digits_count": "تعداد ارقام باید بین ۳ تا ۸ باشد."})
    if start_sequence < 1:
        raise ValidationError({"start_sequence": "شماره شروع باید حداقل ۱ باشد."})

    _validate_template_uniqueness(
        name=clean_name,
        prefix_suggestion=clean_prefix,
        title_suggestion=clean_title,
        pattern=clean_pattern,
        separator=clean_sep,
        digits_count=digits_count,
        include_year=bool(include_year),
        suffix=clean_suffix,
    )

    unique_key = f"tmpl_{uuid.uuid4().hex[:12]}"
    tmpl = PropertyCodingTemplate.objects.create(
        key=unique_key,
        name=clean_name,
        description=(description or "").strip(),
        prefix_suggestion=clean_prefix,
        category_slug=clean_slug,
        title_suggestion=clean_title,
        separator=clean_sep,
        pattern=clean_pattern,
        digits_count=digits_count,
        start_sequence=start_sequence,
        suffix=clean_suffix,
        include_year=bool(include_year),
        is_system_default=False,
        is_active=is_active,
    )
    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"ایجاد قالب کدگذاری {tmpl.name}",
        details=f"pattern={tmpl.pattern}",
    )
    return tmpl


def update_coding_template(
    *,
    template_id: str,
    actor_admin: AdminUser,
    data: dict[str, object],
) -> PropertyCodingTemplate:
    ensure_default_coding_templates()
    tmpl = PropertyCodingTemplate.objects.filter(Q(id=template_id) | Q(key=template_id)).first()
    if not tmpl:
        raise ValidationError({"template": "قالب کدگذاری مورد نظر یافت نشد."})

    next_name = str(data.get("name", tmpl.name)).strip()
    next_prefix = str(data.get("prefix_suggestion", tmpl.prefix_suggestion)).strip().upper()[:12]
    next_title = str(data.get("title_suggestion", tmpl.title_suggestion)).strip()
    next_sep = _sanitize_separator(str(data.get("separator", tmpl.separator)))
    next_include_year = bool(data.get("include_year", tmpl.include_year))
    next_suffix = str(data.get("suffix", tmpl.suffix)).strip().upper()[:16]
    next_pattern = _sanitize_pattern(
        str(data.get("pattern", tmpl.pattern)),
        include_year=next_include_year,
        suffix=next_suffix,
    )
    next_digits = int(data.get("digits_count", tmpl.digits_count))
    next_start_seq = int(data.get("start_sequence", tmpl.start_sequence))

    if not (3 <= next_digits <= 8):
        raise ValidationError({"digits_count": "تعداد ارقام باید بین ۳ تا ۸ باشد."})
    if next_start_seq < 1:
        raise ValidationError({"start_sequence": "شماره شروع باید حداقل ۱ باشد."})

    _validate_template_uniqueness(
        name=next_name,
        prefix_suggestion=next_prefix,
        title_suggestion=next_title,
        pattern=next_pattern,
        separator=next_sep,
        digits_count=next_digits,
        include_year=next_include_year,
        suffix=next_suffix,
        exclude_id=tmpl.id,
    )

    tmpl.name = next_name
    tmpl.description = str(data.get("description", tmpl.description)).strip()
    tmpl.prefix_suggestion = next_prefix
    if "category_slug" in data:
        tmpl.category_slug = re.sub(r"[^a-z0-9_-]", "", str(data["category_slug"]).strip().lower())
    tmpl.title_suggestion = next_title
    tmpl.separator = next_sep
    tmpl.pattern = next_pattern
    tmpl.digits_count = next_digits
    tmpl.start_sequence = next_start_seq
    tmpl.suffix = next_suffix
    tmpl.include_year = next_include_year
    if "is_active" in data:
        tmpl.is_active = bool(data["is_active"])
    tmpl.save()

    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"ویرایش قالب کدگذاری {tmpl.name}",
        details=f"pattern={tmpl.pattern}",
    )
    return tmpl


def delete_coding_template(*, template_id: str, actor_admin: AdminUser) -> dict[str, object]:
    ensure_default_coding_templates()
    tmpl = PropertyCodingTemplate.objects.filter(Q(id=template_id) | Q(key=template_id)).first()
    if not tmpl:
        raise ValidationError({"template": "قالب کدگذاری مورد نظر یافت نشد."})
    name = tmpl.name
    tid = str(tmpl.id)
    tmpl.delete()
    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="coding",
        actor_type="admin",
        actor_label=actor_admin.username,
        action=f"حذف قالب کدگذاری {name}",
        details=tid,
    )
    return {"deleted": True, "id": tid, "name": name}
