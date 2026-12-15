"""Centralized Django service for soft-delete, recycle-bin restore, dependency analysis, permanent purge, and immutable audit logging."""
from __future__ import annotations

import uuid
from typing import Any

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog, DataPurgeAuditLog
from apps.bots.models import PublicationJob
from apps.cms_settings.models import (
    AboutContactConfig,
    AdTemplate,
    AnnouncementMessage,
    HeroSlide,
    SeoSettings,
    SiteSettings,
)
from apps.coding.models import PropertyPrefixConfig
from apps.media_files.models import PropertyMedia
from apps.media_files.storage import PhysicalMediaDeletionError, delete_storage_keys_strictly
from apps.properties.models import Property, SavedLocation
from apps.properties.services import invalidate_property_caches
from apps.requests_flow.models import CustomerAdRequest

DATA_PURGE_ENTITY_LABELS: dict[str, str] = {
    "property": "آگهی ملک",
    "customer_request": "درخواست مشتری",
    "media_asset": "فایل رسانه",
    "announcement": "پیام و اطلاعیه",
    "saved_location": "موقعیت مکانی ذخیره شده",
    "ad_template": "قالب آگهی",
    "coding_rule": "قانون کدگذاری",
}

PERMANENT_CONFIRM_PHRASES = {"حذف دائمی", "CONFIRM_PERMANENT_DELETE"}


def _safe_uuid(raw: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(raw).strip())
    except (ValueError, TypeError):
        return None


def normalize_purge_targets(raw: Any) -> list[dict[str, str]]:
    if not isinstance(raw, list):
        return []
    seen: set[str] = set()
    out: list[dict[str, str]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        etype = str(item.get("entityType") or item.get("entity_type") or "").strip()
        eid = str(item.get("entityId") or item.get("entity_id") or item.get("id") or "").strip()
        if etype not in DATA_PURGE_ENTITY_LABELS or not eid:
            continue
        key = f"{etype}:{eid}"
        if key in seen:
            continue
        seen.add(key)
        out.append({"entityType": etype, "entityId": eid})
    return out


def _append_purge_audit(
    *,
    action_type: str,
    entity_type: str,
    entity_id: str,
    entity_code: str = "",
    entity_title: str = "",
    actor: AdminUser,
    reason: str = "",
    status: str = "success",
    details: str = "",
    metadata: dict[str, Any] | None = None,
) -> DataPurgeAuditLog:
    return DataPurgeAuditLog.objects.create(
        action_type=action_type,
        entity_type=entity_type,
        entity_id=str(entity_id)[:64],
        entity_code=str(entity_code)[:64],
        entity_title=str(entity_title)[:240],
        actor_username=actor.username[:64],
        actor_id=actor.id,
        reason=reason[:255],
        status=status[:24],
        details=details,
        metadata=metadata or {},
    )


def serialize_purge_audit_log(row: DataPurgeAuditLog) -> dict[str, Any]:
    meta = row.metadata if isinstance(row.metadata, dict) else {}
    return {
        "id": str(row.id),
        "entityType": row.entity_type,
        "entityId": row.entity_id,
        "entityLabel": f"{row.entity_code} - {row.entity_title}".strip(" -") or row.entity_title or row.entity_code,
        "actionType": row.action_type,
        "actorId": str(row.actor_id) if row.actor_id else "",
        "actorUsername": row.actor_username,
        "actorLabel": str(meta.get("actorLabel") or row.actor_username),
        "reason": row.reason,
        "secondaryConfirmed": bool(meta.get("secondaryConfirmed", False)),
        "confirmationPhrase": str(meta.get("confirmationPhrase") or ""),
        "beforeSnapshot": meta.get("beforeSnapshot"),
        "afterSnapshot": meta.get("afterSnapshot"),
        "removedFiles": list(meta.get("removedFiles") or []),
        "status": row.status,
        "errorMessage": str(meta.get("errorMessage") or (row.details if row.status == "blocked" else "")),
        "createdAt": row.created_at.isoformat() if row.created_at else "",
    }


def _find_entity(entity_type: str, entity_id: str, *, for_update: bool = False):
    uid = _safe_uuid(entity_id)
    if entity_type == "property":
        qs = Property.objects.select_related("category", "city", "district")
        if for_update:
            qs = qs.select_for_update()
        if uid:
            obj = qs.filter(id=uid).first()
            if obj:
                return obj
        return qs.filter(code__iexact=entity_id).first()

    if entity_type == "customer_request":
        qs = CustomerAdRequest.objects.select_related("category", "city")
        if for_update:
            qs = qs.select_for_update()
        if uid:
            obj = qs.filter(id=uid).first()
            if obj:
                return obj
        return qs.filter(tracking_code__iexact=entity_id).first()

    if entity_type == "media_asset":
        qs = PropertyMedia.objects.select_related("property")
        if for_update:
            qs = qs.select_for_update()
        return qs.filter(id=uid).first() if uid else None

    if entity_type == "announcement":
        qs = AnnouncementMessage.objects.all()
        if for_update:
            qs = qs.select_for_update()
        return qs.filter(id=uid).first() if uid else None

    if entity_type == "saved_location":
        qs = SavedLocation.objects.all()
        if for_update:
            qs = qs.select_for_update()
        return qs.filter(id=uid).first() if uid else None

    if entity_type == "ad_template":
        qs = AdTemplate.objects.all()
        if for_update:
            qs = qs.select_for_update()
        if uid:
            obj = qs.filter(id=uid).first()
            if obj:
                return obj
        return qs.filter(key=entity_id).first()

    if entity_type == "coding_rule":
        qs = PropertyPrefixConfig.objects.all()
        if for_update:
            qs = qs.select_for_update()
        if uid:
            obj = qs.filter(id=uid).first()
            if obj:
                return obj
        return qs.filter(prefix__iexact=entity_id).first()

    return None


def _media_cms_usages(media: PropertyMedia) -> list[str]:
    usages: list[str] = []
    mid = str(media.id)
    for slide in HeroSlide.objects.filter(image_url__icontains=mid):
        usages.append(f"اسلایدر صفحه اصلی: {slide.title}")
    site_obj = SiteSettings.objects.filter(singleton_key="default").first()
    if site_obj:
        if mid in (site_obj.brand_logo_url or ""):
            usages.append("لوگوی برند سایت")
        if mid in (site_obj.favicon_url or ""):
            usages.append("آیکون سایت (Favicon)")
    about_obj = AboutContactConfig.objects.filter(singleton_key="default").first()
    if about_obj and (
        mid in (about_obj.about_office_image_url or "")
        or mid in (about_obj.about_management_image_url or "")
    ):
        usages.append("تصاویر صفحه درباره ما")
    seo_obj = SeoSettings.objects.filter(singleton_key="default").first()
    if seo_obj and mid in (seo_obj.og_default_image or ""):
        usages.append("تصویر پیش فرض Open Graph سئو")
    return usages


def analyze_dependencies(entity_type: str, entity_id: str) -> dict[str, Any] | None:
    if entity_type not in DATA_PURGE_ENTITY_LABELS:
        return None
    obj = _find_entity(entity_type, entity_id)
    if obj is None:
        return None

    entity_type_label = DATA_PURGE_ENTITY_LABELS[entity_type]
    blocking: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []

    if entity_type == "property":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "ملک ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        linked_reqs = CustomerAdRequest.objects.filter(converted_property=obj, is_deleted=False).count()
        if linked_reqs > 0:
            blocking.append(
                {
                    "code": "CONVERTED_REQUEST_LINKED",
                    "title": "درخواست مشتری فعال به این ملک متصل است. ابتدا درخواست مرتبط را پاک سازی کنید.",
                    "count": linked_reqs,
                }
            )
        media_cnt = PropertyMedia.objects.filter(property=obj).count()
        if media_cnt > 0 or (obj.video_url or "").strip():
            warnings.append(
                {
                    "code": "PHYSICAL_MEDIA_PURGE",
                    "title": "تمامی تصاویر و فایل های اختصاصی این آگهی به صورت فیزیکی از سرور حذف خواهند شد.",
                    "count": media_cnt,
                }
            )
        job_cnt = PublicationJob.objects.filter(property=obj).count()
        if job_cnt > 0:
            warnings.append(
                {
                    "code": "BOT_PUBLICATION_JOBS",
                    "title": "سابقه انتشار در ربات ها برای ارجاع غیرفعال می شود.",
                    "count": job_cnt,
                }
            )
        warnings.append(
            {
                "code": "CODE_REGISTRY_PRESERVED",
                "title": f"کد اختصاصی {obj.code} در تاریخچه کدگذاری حفظ می شود تا دوباره صادر نشود.",
            }
        )
        label = f"{obj.code} - {obj.title}"

    elif entity_type == "customer_request":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "درخواست ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        if obj.converted_property_id and obj.converted_property and not obj.converted_property.is_deleted:
            warnings.append(
                {
                    "code": "LINKED_PROPERTY_REMAINS",
                    "title": "آگهی تبدیل شده از این درخواست در سامانه باقی می ماند و ارتباط آن آزاد می شود.",
                }
            )
        label = f"{obj.tracking_code} - {obj.requester_name}"

    elif entity_type == "media_asset":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "فایل رسانه ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        if obj.property_id and obj.property and not obj.property.is_deleted:
            blocking.append(
                {
                    "code": "MEDIA_USED_IN_PROPERTIES",
                    "title": f"در آگهی {obj.property.code} استفاده شده است.",
                    "count": 1,
                }
            )
        cms_usages = _media_cms_usages(obj)
        if cms_usages:
            blocking.append(
                {
                    "code": "MEDIA_USED_IN_CMS",
                    "title": f"در تنظیمات ظاهری سایت استفاده شده است ({'، '.join(cms_usages)}).",
                    "count": len(cms_usages),
                }
            )
        warnings.append(
            {"code": "DISK_FILE_DELETE", "title": "فایل فیزیکی از پوشه ذخیره سازی سرور حذف خواهد شد."}
        )
        label = obj.title or obj.storage_key

    elif entity_type == "announcement":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "اطلاعیه ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        label = obj.title

    elif entity_type == "saved_location":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "موقعیت مکانی ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        label = obj.name

    elif entity_type == "ad_template":
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "قالب ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        if obj.is_system_core:
            blocking.append(
                {"code": "SYSTEM_CORE_TEMPLATE", "title": "قالب های پایه سیستم قابل حذف دائمی نیستند.", "count": 1}
            )
        label = f"{obj.name} ({obj.key})"

    else:  # coding_rule
        if not obj.is_deleted:
            blocking.append(
                {"code": "NOT_IN_RECYCLE_BIN", "title": "قانون کدگذاری ابتدا باید به سطل بازیافت منتقل شود.", "count": 1}
            )
        used_props = Property.objects.filter(
            Q(prefix=obj.prefix) | Q(category__slug=obj.category_slug),
            is_deleted=False,
        ).count()
        if used_props > 0:
            blocking.append(
                {
                    "code": "CODING_RULE_USED_IN_PROPERTIES",
                    "title": f"در {used_props} ملک فعال یا موجود استفاده شده است.",
                    "count": used_props,
                }
            )
        label = f"{obj.prefix} - {obj.title_fa}"

    return {
        "entityType": entity_type,
        "entityTypeLabel": entity_type_label,
        "entityId": str(obj.id),
        "entityLabel": label,
        "isDeleted": bool(obj.is_deleted),
        "canPermanentDelete": bool(obj.is_deleted) and len(blocking) == 0,
        "blockingDependencies": blocking,
        "warnings": warnings,
    }


def get_purge_summary() -> dict[str, Any]:
    by_type = {
        "property": {
            "label": DATA_PURGE_ENTITY_LABELS["property"],
            "activeCount": Property.objects.filter(is_deleted=False).count(),
            "recycleBinCount": Property.objects.filter(is_deleted=True).count(),
        },
        "customer_request": {
            "label": DATA_PURGE_ENTITY_LABELS["customer_request"],
            "activeCount": CustomerAdRequest.objects.filter(is_deleted=False).count(),
            "recycleBinCount": CustomerAdRequest.objects.filter(is_deleted=True).count(),
        },
        "media_asset": {
            "label": DATA_PURGE_ENTITY_LABELS["media_asset"],
            "activeCount": PropertyMedia.objects.filter(is_deleted=False).count(),
            "recycleBinCount": PropertyMedia.objects.filter(is_deleted=True).count(),
        },
        "announcement": {
            "label": DATA_PURGE_ENTITY_LABELS["announcement"],
            "activeCount": AnnouncementMessage.objects.filter(is_deleted=False).count(),
            "recycleBinCount": AnnouncementMessage.objects.filter(is_deleted=True).count(),
        },
        "saved_location": {
            "label": DATA_PURGE_ENTITY_LABELS["saved_location"],
            "activeCount": SavedLocation.objects.filter(is_deleted=False).count(),
            "recycleBinCount": SavedLocation.objects.filter(is_deleted=True).count(),
        },
        "ad_template": {
            "label": DATA_PURGE_ENTITY_LABELS["ad_template"],
            "activeCount": AdTemplate.objects.filter(is_deleted=False).count(),
            "recycleBinCount": AdTemplate.objects.filter(is_deleted=True).count(),
        },
        "coding_rule": {
            "label": DATA_PURGE_ENTITY_LABELS["coding_rule"],
            "activeCount": PropertyPrefixConfig.objects.filter(is_deleted=False).count(),
            "recycleBinCount": PropertyPrefixConfig.objects.filter(is_deleted=True).count(),
        },
    }
    return {
        "totalActive": sum(v["activeCount"] for v in by_type.values()),
        "totalRecycleBin": sum(v["recycleBinCount"] for v in by_type.values()),
        "auditLogsCount": DataPurgeAuditLog.objects.count(),
        "byType": by_type,
    }


def list_purge_candidates(*, entity_type: str = "", search: str = "") -> list[dict[str, Any]]:
    tf = (entity_type or "").strip()
    q = (search or "").strip().lower()
    include = lambda t: (not tf or tf == "all" or tf == t)
    items: list[dict[str, Any]] = []

    if include("property"):
        for p in Property.objects.filter(is_deleted=False).select_related("category", "city", "district")[:300]:
            items.append(
                {
                    "entityType": "property",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["property"],
                    "entityId": str(p.id),
                    "label": f"{p.code} - {p.title}",
                    "subLabel": f"{p.city.name} / {p.district.name if p.district else ''} | دسته {p.category.slug}",
                    "status": p.status,
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": p.created_at.isoformat(),
                    "updatedAt": p.updated_at.isoformat(),
                }
            )

    if include("customer_request"):
        for r in CustomerAdRequest.objects.filter(is_deleted=False).select_related("category", "city")[:300]:
            items.append(
                {
                    "entityType": "customer_request",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["customer_request"],
                    "entityId": str(r.id),
                    "label": f"{r.tracking_code} - {r.requester_name}",
                    "subLabel": f"{r.city.name} / {r.district_name} | {r.requester_phone}",
                    "status": r.status,
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": r.created_at.isoformat(),
                    "updatedAt": r.updated_at.isoformat(),
                }
            )

    if include("media_asset"):
        for m in PropertyMedia.objects.filter(is_deleted=False).select_related("property")[:300]:
            prop_code = m.property.code if m.property_id and m.property else ""
            items.append(
                {
                    "entityType": "media_asset",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["media_asset"],
                    "entityId": str(m.id),
                    "label": m.title or m.storage_key,
                    "subLabel": f"{'ویدئو' if m.media_type == 'video' else 'تصویر'}{f' | ملک {prop_code}' if prop_code else ''}",
                    "status": m.scope,
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": m.created_at.isoformat(),
                    "updatedAt": m.updated_at.isoformat(),
                }
            )

    if include("announcement"):
        for a in AnnouncementMessage.objects.filter(is_deleted=False)[:300]:
            items.append(
                {
                    "entityType": "announcement",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["announcement"],
                    "entityId": str(a.id),
                    "label": a.title,
                    "subLabel": f"{a.message_type} | {a.display_mode}",
                    "status": "active" if a.is_active else "inactive",
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": a.created_at.isoformat(),
                    "updatedAt": a.updated_at.isoformat(),
                }
            )

    if include("saved_location"):
        for loc in SavedLocation.objects.filter(is_deleted=False)[:300]:
            items.append(
                {
                    "entityType": "saved_location",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["saved_location"],
                    "entityId": str(loc.id),
                    "label": loc.name,
                    "subLabel": loc.description or f"{loc.latitude}, {loc.longitude}",
                    "status": "saved",
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": loc.created_at.isoformat(),
                    "updatedAt": loc.updated_at.isoformat(),
                }
            )

    if include("ad_template"):
        for t in AdTemplate.objects.filter(is_deleted=False)[:300]:
            items.append(
                {
                    "entityType": "ad_template",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["ad_template"],
                    "entityId": str(t.id),
                    "label": f"{t.name} ({t.key})",
                    "subLabel": f"دسته: {t.category_slug or 'همه'} | معامله: {t.deal_type}",
                    "status": "active" if t.is_active else "inactive",
                    "canSoftDelete": not t.is_system_core,
                    "blockReason": "قالب های پایه سیستم قابل انتقال به سطل بازیافت نیستند." if t.is_system_core else "",
                    "createdAt": t.created_at.isoformat(),
                    "updatedAt": t.updated_at.isoformat(),
                }
            )

    if include("coding_rule"):
        for c in PropertyPrefixConfig.objects.filter(is_deleted=False)[:300]:
            items.append(
                {
                    "entityType": "coding_rule",
                    "entityTypeLabel": DATA_PURGE_ENTITY_LABELS["coding_rule"],
                    "entityId": str(c.id),
                    "label": f"{c.prefix} - {c.title_fa}",
                    "subLabel": f"دسته: {c.category_slug} | الگو: {c.pattern}",
                    "status": "active" if c.is_active else "inactive",
                    "canSoftDelete": True,
                    "blockReason": "",
                    "createdAt": c.created_at.isoformat(),
                    "updatedAt": c.updated_at.isoformat(),
                }
            )

    if q:
        items = [
            item
            for item in items
            if q in item["label"].lower() or q in item["subLabel"].lower() or q in item["entityId"].lower()
        ]
    items.sort(key=lambda x: x["updatedAt"], reverse=True)
    return items


def list_recycle_bin(*, entity_type: str = "", search: str = "", deleted_by: str = "") -> list[dict[str, Any]]:
    tf = (entity_type or "").strip()
    q = (search or "").strip().lower()
    actor_f = (deleted_by or "").strip().lower()
    include = lambda t: (not tf or tf == "all" or tf == t)
    items: list[dict[str, Any]] = []

    def _add(etype: str, obj: Any, label: str, sub: str) -> None:
        d_by = getattr(obj, "deleted_by_username", "") or ""
        d_reason = getattr(obj, "delete_reason", "") or ""
        if actor_f and actor_f not in d_by.lower():
            return
        if q and q not in label.lower() and q not in sub.lower() and q not in d_reason.lower():
            return
        d_at = getattr(obj, "deleted_at", None)
        items.append(
            {
                "entityType": etype,
                "entityTypeLabel": DATA_PURGE_ENTITY_LABELS[etype],
                "entityId": str(obj.id),
                "label": label,
                "subLabel": sub,
                "deletedAt": d_at.isoformat() if d_at else None,
                "deletedBy": d_by,
                "deleteReason": d_reason,
                "previousStateSnapshot": getattr(obj, "previous_state_snapshot", None) or None,
                "dependencyAnalysis": analyze_dependencies(etype, str(obj.id)),
            }
        )

    if include("property"):
        for p in Property.objects.filter(is_deleted=True).select_related("city", "district")[:300]:
            _add("property", p, f"{p.code} - {p.title}", f"{p.city.name} / {p.district.name if p.district else ''}")

    if include("customer_request"):
        for r in CustomerAdRequest.objects.filter(is_deleted=True).select_related("city")[:300]:
            _add("customer_request", r, f"{r.tracking_code} - {r.requester_name}", f"{r.city.name} / {r.district_name}")

    if include("media_asset"):
        for m in PropertyMedia.objects.filter(is_deleted=True).select_related("property")[:300]:
            _add("media_asset", m, m.title or m.storage_key, m.property.code if m.property_id and m.property else m.scope)

    if include("announcement"):
        for a in AnnouncementMessage.objects.filter(is_deleted=True)[:300]:
            _add("announcement", a, a.title, f"{a.message_type} | {a.display_mode}")

    if include("saved_location"):
        for loc in SavedLocation.objects.filter(is_deleted=True)[:300]:
            _add("saved_location", loc, loc.name, f"{loc.latitude}, {loc.longitude}")

    if include("ad_template"):
        for t in AdTemplate.objects.filter(is_deleted=True)[:300]:
            _add("ad_template", t, f"{t.name} ({t.key})", f"دسته: {t.category_slug or 'همه'}")

    if include("coding_rule"):
        for c in PropertyPrefixConfig.objects.filter(is_deleted=True)[:300]:
            _add("coding_rule", c, f"{c.prefix} - {c.title_fa}", f"دسته: {c.category_slug}")

    items.sort(key=lambda x: x["deletedAt"] or "", reverse=True)
    return items


def soft_delete_entities(*, actor: AdminUser, targets: list[dict[str, str]], reason: str = "") -> dict[str, Any]:
    now = timezone.now()
    clean_reason = (reason or "").strip() or "انتقال به سطل بازیافت از بخش مدیریت پاک سازی اطلاعات"
    moved: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []

    with transaction.atomic():
        for ref in targets:
            etype = ref["entityType"]
            eid = ref["entityId"]
            obj = _find_entity(etype, eid, for_update=True)
            if obj is None or obj.is_deleted:
                errors.append({"entityType": etype, "entityId": eid, "detail": "رکورد فعال یافت نشد یا قبلا حذف شده است."})
                continue

            if etype == "ad_template" and obj.is_system_core:
                errors.append({"entityType": etype, "entityId": eid, "detail": "قالب های پایه سیستم قابل انتقال به سطل بازیافت نیستند."})
                continue

            if etype == "property":
                snap = {"status": obj.status, "is_featured": obj.is_featured}
                label = f"{obj.code} - {obj.title}"
                code_str = obj.code
                obj.version = int(obj.version or 1) + 1
            elif etype == "customer_request":
                snap = {"status": obj.status}
                label = f"{obj.tracking_code} - {obj.requester_name}"
                code_str = obj.tracking_code
            elif etype == "media_asset":
                snap = {"scope": obj.scope}
                label = obj.title or obj.storage_key
                code_str = obj.scope
            elif etype == "announcement":
                snap = {"is_active": obj.is_active}
                label = obj.title
                code_str = obj.message_type
            elif etype == "saved_location":
                snap = {"name": obj.name}
                label = obj.name
                code_str = ""
            elif etype == "ad_template":
                snap = {"is_active": obj.is_active, "is_default": obj.is_default, "key": obj.key}
                label = f"{obj.name} ({obj.key})"
                code_str = obj.key
            else:
                snap = {"is_active": obj.is_active, "prefix": obj.prefix, "category_slug": obj.category_slug}
                label = f"{obj.prefix} - {obj.title_fa}"
                code_str = obj.prefix

            obj.previous_state_snapshot = snap
            obj.is_deleted = True
            obj.deleted_at = now
            obj.deleted_by_username = actor.username
            obj.delete_reason = clean_reason[:255]
            obj.save()

            moved.append({"entityType": etype, "entityId": str(obj.id), "label": label})
            _append_purge_audit(
                action_type=DataPurgeAuditLog.ActionType.SOFT_DELETE,
                entity_type=etype,
                entity_id=str(obj.id),
                entity_code=code_str,
                entity_title=label,
                actor=actor,
                reason=clean_reason,
                status="success",
                details=f"soft_delete {etype}",
                metadata={"actorLabel": actor.full_name or actor.username, "beforeSnapshot": snap, "afterSnapshot": {"isDeleted": True}},
            )

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="data_purge",
            actor_type="admin",
            actor_label=actor.username,
            action=f"انتقال {len(moved)} رکورد به سطل بازیافت",
            details=clean_reason,
        )
        transaction.on_commit(invalidate_property_caches)

    return {"moved": moved, "errors": errors}


def restore_entities(*, actor: AdminUser, targets: list[dict[str, str]]) -> dict[str, Any]:
    restored: list[dict[str, str]] = []
    errors: list[dict[str, Any]] = []

    with transaction.atomic():
        for ref in targets:
            etype = ref["entityType"]
            eid = ref["entityId"]
            obj = _find_entity(etype, eid, for_update=True)
            if obj is None or not obj.is_deleted:
                errors.append({"entityType": etype, "entityId": eid, "detail": "مورد در سطل بازیافت یافت نشد."})
                continue

            snap = obj.previous_state_snapshot if isinstance(obj.previous_state_snapshot, dict) else {}
            if etype == "property":
                conflict = (
                    Property.objects.filter(is_deleted=False)
                    .filter(Q(code__iexact=obj.code) | Q(slug__iexact=obj.slug))
                    .exclude(id=obj.id)
                    .exists()
                )
                if conflict:
                    msg = f"تداخل یکتایی هنگام بازگرداندن: کد یا نشانی ملک ({obj.code}) هم اکنون فعال است."
                    errors.append({"entityType": etype, "entityId": str(obj.id), "detail": msg, "code": "UNIQUE_CONFLICT"})
                    _append_purge_audit(
                        action_type=DataPurgeAuditLog.ActionType.RESTORE,
                        entity_type=etype,
                        entity_id=str(obj.id),
                        entity_code=obj.code,
                        entity_title=obj.title,
                        actor=actor,
                        reason="تداخل یکتایی کد یا slug",
                        status="blocked",
                        details=msg,
                        metadata={"errorMessage": msg},
                    )
                    continue
                if isinstance(snap.get("status"), str):
                    obj.status = snap["status"]
                if isinstance(snap.get("is_featured"), bool):
                    obj.is_featured = snap["is_featured"]
                obj.version = int(obj.version or 1) + 1
                label = f"{obj.code} - {obj.title}"
                code_str = obj.code
            elif etype == "customer_request":
                if isinstance(snap.get("status"), str):
                    obj.status = snap["status"]
                label = f"{obj.tracking_code} - {obj.requester_name}"
                code_str = obj.tracking_code
            elif etype == "media_asset":
                label = obj.title or obj.storage_key
                code_str = obj.scope
            elif etype == "announcement":
                if isinstance(snap.get("is_active"), bool):
                    obj.is_active = snap["is_active"]
                label = obj.title
                code_str = obj.message_type
            elif etype == "saved_location":
                label = obj.name
                code_str = ""
            elif etype == "ad_template":
                if AdTemplate.objects.filter(key=obj.key, is_deleted=False).exclude(id=obj.id).exists():
                    msg = f"تداخل کلید قالب ({obj.key}) با قالب فعال موجود وجود دارد."
                    errors.append({"entityType": etype, "entityId": str(obj.id), "detail": msg, "code": "UNIQUE_CONFLICT"})
                    continue
                if isinstance(snap.get("is_active"), bool):
                    obj.is_active = snap["is_active"]
                if isinstance(snap.get("is_default"), bool):
                    obj.is_default = snap["is_default"]
                label = f"{obj.name} ({obj.key})"
                code_str = obj.key
            else:
                conflict = (
                    PropertyPrefixConfig.objects.filter(is_deleted=False)
                    .filter(Q(prefix__iexact=obj.prefix) | Q(category_slug__iexact=obj.category_slug))
                    .exclude(id=obj.id)
                    .exists()
                )
                if conflict:
                    msg = f"تداخل پیشوند یا دسته ({obj.prefix}) با قانون فعال موجود وجود دارد."
                    errors.append({"entityType": etype, "entityId": str(obj.id), "detail": msg, "code": "UNIQUE_CONFLICT"})
                    continue
                if isinstance(snap.get("is_active"), bool):
                    obj.is_active = snap["is_active"]
                label = f"{obj.prefix} - {obj.title_fa}"
                code_str = obj.prefix

            obj.is_deleted = False
            obj.deleted_at = None
            obj.deleted_by_username = ""
            obj.delete_reason = ""
            obj.previous_state_snapshot = {}
            obj.save()

            restored.append({"entityType": etype, "entityId": str(obj.id), "label": label})
            _append_purge_audit(
                action_type=DataPurgeAuditLog.ActionType.RESTORE,
                entity_type=etype,
                entity_id=str(obj.id),
                entity_code=code_str,
                entity_title=label,
                actor=actor,
                reason="بازگرداندن از سطل بازیافت",
                status="success",
                metadata={"actorLabel": actor.full_name or actor.username, "afterSnapshot": {"isDeleted": False}},
            )

        transaction.on_commit(invalidate_property_caches)

    return {"restored": restored, "errors": errors}


def permanent_delete_entities(
    *,
    actor: AdminUser,
    targets: list[dict[str, str]],
    secondary_confirmed: bool,
    confirmation_phrase: str,
    reason: str = "",
) -> dict[str, Any]:
    phrase = (confirmation_phrase or "").strip()
    clean_reason = (reason or "").strip() or "حذف دائمی از بخش مدیریت پاک سازی اطلاعات"

    if not secondary_confirmed or phrase not in PERMANENT_CONFIRM_PHRASES:
        first = targets[0] if targets else {"entityType": "property", "entityId": "batch"}
        _append_purge_audit(
            action_type=DataPurgeAuditLog.ActionType.PERMANENT_DELETE_BLOCKED,
            entity_type=first["entityType"],
            entity_id=first["entityId"],
            entity_title=f"{len(targets)} مورد انتخابی",
            actor=actor,
            reason=clean_reason,
            status="blocked",
            details="تایید ثانویه و عبارت «حذف دائمی» به درستی وارد نشده است.",
            metadata={"secondaryConfirmed": bool(secondary_confirmed), "confirmationPhrase": phrase},
        )
        return {
            "ok": False,
            "statusCode": 400,
            "detail": "برای حذف دائمی، تایید هشدار و وارد کردن عبارت دقیق «حذف دائمی» الزامی است.",
            "deleted": [],
            "blocked": [],
        }

    deleted: list[dict[str, Any]] = []
    blocked: list[dict[str, Any]] = []

    with transaction.atomic():
        for ref in targets:
            etype = ref["entityType"]
            eid = ref["entityId"]
            deps = analyze_dependencies(etype, eid)
            if deps is None:
                blocked.append({"entityType": etype, "entityId": eid, "detail": "مورد انتخاب شده در پایگاه داده یافت نشد."})
                continue

            if not deps["isDeleted"]:
                msg = "حذف دائمی فقط برای رکوردهایی مجاز است که ابتدا به سطل بازیافت منتقل شده باشند."
                blocked.append({"entityType": etype, "entityId": deps["entityId"], "detail": msg, "dependencies": deps})
                _append_purge_audit(
                    action_type=DataPurgeAuditLog.ActionType.PERMANENT_DELETE_BLOCKED,
                    entity_type=etype,
                    entity_id=deps["entityId"],
                    entity_title=deps["entityLabel"],
                    actor=actor,
                    reason=clean_reason,
                    status="blocked",
                    details=msg,
                    metadata={"secondaryConfirmed": True, "confirmationPhrase": phrase, "errorMessage": msg},
                )
                continue

            if not deps["canPermanentDelete"] or deps["blockingDependencies"]:
                msg = " | ".join(b["title"] for b in deps["blockingDependencies"])
                blocked.append({"entityType": etype, "entityId": deps["entityId"], "detail": msg, "dependencies": deps})
                _append_purge_audit(
                    action_type=DataPurgeAuditLog.ActionType.PERMANENT_DELETE_BLOCKED,
                    entity_type=etype,
                    entity_id=deps["entityId"],
                    entity_title=deps["entityLabel"],
                    actor=actor,
                    reason=clean_reason,
                    status="blocked",
                    details=msg,
                    metadata={"secondaryConfirmed": True, "confirmationPhrase": phrase, "errorMessage": msg},
                )
                continue

            obj = _find_entity(etype, deps["entityId"], for_update=True)
            if obj is None:
                continue

            removed_files: list[str] = []
            code_str = ""
            before_snap: dict[str, Any] = {"id": str(obj.id)}

            if etype == "property":
                code_str = obj.code
                before_snap["code"] = obj.code
                before_snap["title"] = obj.title
                media_rows = list(PropertyMedia.objects.filter(property=obj))
                keys = [k for m in media_rows for k in (m.storage_key, m.optimized_key, m.thumbnail_key) if k]
                PublicationJob.objects.filter(property=obj, is_active_post=True).update(
                    status=PublicationJob.Status.PENDING_DELETE,
                    is_active_post=False,
                    updated_at=timezone.now(),
                )
                # Preserve PropertyCodeRegistry untouched so allocated property codes never collide
                obj.delete()
                try:
                    removed_files = delete_storage_keys_strictly(keys)
                except PhysicalMediaDeletionError as exc:
                    raise ValueError(str(exc)) from exc

            elif etype == "media_asset":
                code_str = obj.scope
                keys = [k for k in (obj.storage_key, obj.optimized_key, obj.thumbnail_key) if k]
                obj.delete()
                try:
                    removed_files = delete_storage_keys_strictly(keys)
                except PhysicalMediaDeletionError as exc:
                    raise ValueError(str(exc)) from exc

            elif etype == "customer_request":
                code_str = obj.tracking_code
                obj.delete()
            elif etype == "announcement":
                code_str = obj.message_type
                obj.delete()
            elif etype == "saved_location":
                obj.delete()
            elif etype == "ad_template":
                code_str = obj.key
                obj.delete()
            elif etype == "coding_rule":
                code_str = obj.prefix
                # Detach code registry FK instead of deleting code history
                obj.allocated_codes.update(prefix_config=None)
                obj.delete()

            deleted.append(
                {
                    "entityType": etype,
                    "entityId": deps["entityId"],
                    "label": deps["entityLabel"],
                    "removedFiles": removed_files,
                }
            )
            _append_purge_audit(
                action_type=DataPurgeAuditLog.ActionType.PERMANENT_DELETE,
                entity_type=etype,
                entity_id=deps["entityId"],
                entity_code=code_str,
                entity_title=deps["entityLabel"],
                actor=actor,
                reason=clean_reason,
                status="success",
                details=f"permanent_delete {etype}",
                metadata={
                    "actorLabel": actor.full_name or actor.username,
                    "secondaryConfirmed": True,
                    "confirmationPhrase": phrase,
                    "beforeSnapshot": before_snap,
                    "removedFiles": removed_files,
                },
            )

        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="data_purge",
            actor_type="admin",
            actor_label=actor.username,
            action=f"پاک کردن دائمی {len(deleted)} رکورد",
            details=clean_reason,
        )
        transaction.on_commit(invalidate_property_caches)

    if not deleted and blocked:
        return {
            "ok": False,
            "statusCode": 409,
            "detail": blocked[0]["detail"],
            "deleted": deleted,
            "blocked": blocked,
        }
    return {
        "ok": True,
        "statusCode": 200,
        "detail": f"{len(deleted)} مورد به صورت دائمی پاک سازی شد.",
        "deleted": deleted,
        "blocked": blocked,
    }
