"""Transactional domain services for properties, dynamic fields, pricing, status, and confidential data."""
from __future__ import annotations

import hashlib
import json
import secrets
from datetime import timedelta
from typing import Any, Callable

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status as drf_status
from rest_framework.exceptions import APIException, ValidationError

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog, ConfidentialAccessLog, IdempotencyRecord
from apps.bots.models import PublicationJob
from apps.coding.services import allocate_next_property_code
from apps.core.constants import DEFAULT_PROVINCE, validate_category_and_deal_type
from apps.locations.models import City, District
from config.central_config import load_central_config

from .dynamic_fields import validate_dynamic_field_input_key
from .geo import coarsen_coordinates, validate_coordinates
from .map_service import (
    OPENFREEMAP_DEFAULT_STYLES,
    clean_text,
    inspect_maplibre_style_url,
    is_valid_lat_lng,
    normalize_lat_lng,
    sanitize_polygon_points,
    validate_safe_external_https_url,
)
from .models import (
    ConfidentialMapShareLink,
    DynamicFieldDefinition,
    DynamicFieldOption,
    MapSettingsConfig,
    Property,
    PropertyCategory,
    PropertyConfidential,
    PropertyDynamicValue,
    PropertyNegotiationLog,
    PropertyPriceHistory,
    PropertyStatusHistory,
)
from .pricing import validate_and_normalize_pricing


class VersionConflictError(APIException):
    status_code = drf_status.HTTP_409_CONFLICT
    default_detail = "این ملک همزمان توسط کاربر یا ربات دیگری ویرایش شده است. لطفا صفحه را تازه سازی کنید."
    default_code = "version_conflict"


class IdempotencyConflictError(APIException):
    status_code = drf_status.HTTP_409_CONFLICT
    default_detail = "این کلید عملیات (Idempotency-Key) قبلا با اطلاعات متفاوتی ارسال شده است."
    default_code = "idempotency_conflict"


def check_expected_version(prop: Property, expected_version: int | None) -> None:
    if expected_version is None:
        return
    if int(expected_version) != int(getattr(prop, "version", 1) or 1):
        raise VersionConflictError(
            {
                "detail": "این ملک همزمان توسط مدیر یا فرآیند دیگری بروزرسانی شده است. لطفا اطلاعات جدید را دریافت و مجددا تلاش کنید.",
                "code": "version_conflict",
                "current_version": int(getattr(prop, "version", 1) or 1),
                "expected_version": int(expected_version),
            }
        )


def execute_idempotent_admin_action(
    *,
    idempotency_key: str | None,
    scope: str,
    actor_key: str,
    payload_for_hash: Any,
    callback: Callable[[], tuple[int, dict[str, Any]]],
) -> tuple[int, dict[str, Any]]:
    clean_key = str(idempotency_key or "").strip()[:128]
    if not clean_key:
        return callback()

    serialized_payload = json.dumps(payload_for_hash, sort_keys=True, default=str)
    req_hash = hashlib.sha256(serialized_payload.encode("utf-8")).hexdigest()

    existing = IdempotencyRecord.objects.filter(
        idempotency_key=clean_key, scope=scope, actor_key=actor_key
    ).first()
    if existing:
        if existing.request_hash != req_hash:
            raise IdempotencyConflictError()
        return existing.status_code, existing.response_payload

    status_code, response_payload = callback()
    try:
        IdempotencyRecord.objects.create(
            idempotency_key=clean_key,
            scope=scope,
            actor_key=actor_key,
            request_hash=req_hash,
            status_code=status_code,
            response_payload=response_payload,
        )
    except IntegrityError:
        existing = IdempotencyRecord.objects.filter(
            idempotency_key=clean_key, scope=scope, actor_key=actor_key
        ).first()
        if existing:
            if existing.request_hash != req_hash:
                raise IdempotencyConflictError()
            return existing.status_code, existing.response_payload
    return status_code, response_payload


def invalidate_property_caches() -> None:
    """Clear dynamic filter range and metadata caches after any mutation."""
    try:
        cache.delete_many(["kashaneh:filter_ranges:v1", "kashaneh:locations_meta:v1"])
    except Exception:
        pass


def _upsert_dynamic_values(
    *, property_obj: Property, category_obj: PropertyCategory, dynamic_values: dict[str, Any]
) -> None:
    if not dynamic_values:
        return

    definitions = {
        f.key: f
        for f in DynamicFieldDefinition.objects.prefetch_related("categories", "options").filter(
            key__in=list(dynamic_values.keys())
        )
    }

    for key, raw_val in dynamic_values.items():
        fdef = definitions.get(key)
        if not fdef:
            raise ValidationError({"dynamic_fields": f"فیلد پویا «{key}» تعریف نشده است."})

        allowed_slugs = {c.slug for c in fdef.categories.all()}
        try:
            validate_dynamic_field_input_key(
                field_key=key,
                category_slug=category_obj.slug,
                allowed_category_slugs=allowed_slugs,
                is_active=fdef.is_active,
            )
        except ValueError as exc:
            raise ValidationError({"dynamic_fields": str(exc)}) from exc

        defaults: dict[str, Any] = {
            "value_int": None,
            "value_bool": None,
            "value_text": "",
            "selected_option": None,
        }
        if raw_val is None or raw_val == "":
            PropertyDynamicValue.objects.filter(property=property_obj, field=fdef).delete()
            continue

        if fdef.field_type == DynamicFieldDefinition.FieldType.INTEGER:
            try:
                int_val = int(raw_val)
            except (TypeError, ValueError) as exc:
                raise ValidationError({key: "مقدار باید عدد صحیح باشد."}) from exc
            if key in {
                "bedrooms",
                "bathrooms",
                "total_floors",
                "water_channels_count",
                "parking_count",
                "storage_count",
                "year_built",
            } and int_val < 0:
                raise ValidationError({key: "مقدار عددی نمی تواند منفی باشد."})
            defaults["value_int"] = int_val
        elif fdef.field_type == DynamicFieldDefinition.FieldType.BOOLEAN:
            if isinstance(raw_val, str):
                defaults["value_bool"] = raw_val.strip().lower() in {
                    "1",
                    "true",
                    "yes",
                    "بله",
                    "دارد",
                }
            else:
                defaults["value_bool"] = bool(raw_val)
        elif fdef.field_type == DynamicFieldDefinition.FieldType.SELECT:
            opt = fdef.options.filter(is_active=True).filter(value=str(raw_val)).first()
            if not opt:
                opt = fdef.options.filter(is_active=True, label_fa=str(raw_val).strip()).first()
            if not opt:
                raise ValidationError({key: "گزینه انتخاب شده معتبر نیست یا غیرفعال است."})
            defaults["selected_option"] = opt
        elif fdef.field_type == DynamicFieldDefinition.FieldType.TEXT:
            defaults["value_text"] = str(raw_val).strip()

        PropertyDynamicValue.objects.update_or_create(
            property=property_obj, field=fdef, defaults=defaults
        )


def _apply_status_transition(
    *,
    prop: Property,
    new_status: str,
    actor: AdminUser,
    reason: str = "",
) -> None:
    if new_status not in Property.Status.values:
        raise ValidationError({"status": "وضعیت ملک نامعتبر است."})

    old_status = prop.status
    if old_status == new_status:
        return

    now = timezone.now()
    cfg = load_central_config()

    if new_status == Property.Status.PENDING_DELETION:
        if old_status in {Property.Status.ACTIVE, Property.Status.INACTIVE}:
            prop.previous_publish_status = old_status
        else:
            prop.previous_publish_status = Property.Status.ACTIVE
        prop.pending_deletion_at = now
        prop.scheduled_purge_at = now + timedelta(hours=cfg.pending_deletion_hours)
    else:
        # Sold / rented / archived / inactive / active MUST NEVER auto-schedule 24h deletion
        prop.pending_deletion_at = None
        prop.scheduled_purge_at = None

    prop.status = new_status
    prop.version = int(getattr(prop, "version", 1) or 1) + 1
    prop.save(
        update_fields=[
            "status",
            "previous_publish_status",
            "pending_deletion_at",
            "scheduled_purge_at",
            "version",
            "updated_at",
        ]
    )

    if new_status == Property.Status.PENDING_DELETION:
        PublicationJob.objects.filter(property=prop, is_active_post=True).update(
            status=PublicationJob.Status.PENDING_DELETE,
            is_active_post=False,
            last_error="",
            updated_at=now,
        )
        prop_id_str = str(prop.id)
        eta_time = prop.scheduled_purge_at

        def _enqueue_purge() -> None:
            try:
                from apps.bots.tasks import delete_bot_posts_for_property_task

                from .tasks import purge_single_property_task

                delete_bot_posts_for_property_task.delay(prop_id_str)
                purge_single_property_task.apply_async(args=[prop_id_str], eta=eta_time)
            except Exception:
                # Beat scheduler sweeps every 5 minutes as guaranteed fallback
                pass

        transaction.on_commit(_enqueue_purge)

    PropertyStatusHistory.objects.create(
        property=prop,
        previous_status=old_status,
        new_status=new_status,
        changed_by=actor,
        reason=reason[:255],
    )


def create_property(
    *,
    actor: AdminUser,
    data: dict[str, Any],
) -> Property:
    category = PropertyCategory.objects.filter(slug=data["category"], is_active=True).first()
    if not category:
        raise ValidationError({"category": "دسته ملک نامعتبر یا غیرفعال است."})

    deal_type = data["deal_type"]
    try:
        validate_category_and_deal_type(category.slug, deal_type)
        pricing = validate_and_normalize_pricing(
            deal_type=deal_type,
            price=data.get("price"),
            deposit=data.get("deposit"),
            monthly_rent=data.get("monthly_rent"),
            price_per_meter=data.get("price_per_meter"),
            area=data.get("area"),
            land_area=data.get("land_area"),
            partnership_terms=data.get("partnership_terms"),
        )
    except ValueError as exc:
        raise ValidationError({"non_field_errors": [str(exc)]}) from exc

    city = City.objects.select_related("province").filter(
        id=data["city_id"], province__name=DEFAULT_PROVINCE, is_active=True
    ).first()
    if not city:
        raise ValidationError({"city_id": "شهر انتخاب شده باید در استان آذربایجان شرقی و فعال باشد."})

    district = None
    if data.get("district_id"):
        district = District.objects.filter(id=data["district_id"], city=city, is_active=True).first()
        if not district:
            raise ValidationError({"district_id": "محله انتخاب شده متعلق به شهر نیست."})

    conf_data = data.get("confidential") or {}
    loc_data = data.get("location") or {}
    raw_lat = (
        data.get("latitude")
        if data.get("latitude") is not None
        else loc_data.get("latitude")
        if loc_data.get("latitude") is not None
        else conf_data.get("latitude")
        if conf_data.get("latitude") is not None
        else conf_data.get("exact_lat")
    )
    raw_lng = (
        data.get("longitude")
        if data.get("longitude") is not None
        else loc_data.get("longitude")
        if loc_data.get("longitude") is not None
        else conf_data.get("longitude")
        if conf_data.get("longitude") is not None
        else conf_data.get("exact_lng")
    )
    loc_selected_flag = data.get("location_selected", loc_data.get("location_selected"))
    exact_lat = None
    exact_lng = None
    approx_lat = None
    approx_lng = None
    location_selected = False

    if raw_lat is not None or raw_lng is not None:
        if loc_selected_flag is not False:
            try:
                exact_lat, exact_lng = validate_coordinates(raw_lat, raw_lng)
            except ValueError as exc:
                raise ValidationError({"location": str(exc)}) from exc
            approx_lat, approx_lng = coarsen_coordinates(exact_lat, exact_lng)
            location_selected = True

    with transaction.atomic():
        code_entry = allocate_next_property_code(
            category_slug=category.slug,
            title_snapshot=data["title"],
            actor_admin=actor,
        )
        requested_slug = slugify(str(data.get("slug") or ""), allow_unicode=True)
        if requested_slug:
            if Property.objects.filter(slug=requested_slug).exists():
                raise ValidationError({"slug": "این نشانی یکتا (Slug) قبلا برای ملک دیگری ثبت شده است."})
            unique_slug = requested_slug
        else:
            base_slug = slugify(data["title"], allow_unicode=True) or code_entry.code.lower()
            unique_slug = f"{base_slug}-{code_entry.code.lower()}-{secrets.token_hex(2)}"

        raw_keywords = data.get("seo_keywords") or []
        cleaned_keywords = [str(k).strip()[:80] for k in raw_keywords if str(k).strip()][:20]

        resolved_reg_date = data.get("registration_date") or data.get("expires_at") or timezone.localdate()
        prop = Property.objects.create(
            code=code_entry.code,
            prefix=code_entry.prefix,
            slug=unique_slug[:180],
            title=data["title"].strip(),
            category=category,
            deal_type=deal_type,
            status=data.get("status", Property.Status.ACTIVE),
            is_featured=bool(data.get("is_featured", False)),
            price=pricing.price,
            deposit=pricing.deposit,
            monthly_rent=pricing.monthly_rent,
            price_per_meter=pricing.price_per_meter,
            partnership_terms=pricing.partnership_terms,
            area=data.get("area"),
            land_area=data.get("land_area"),
            city=city,
            district=district,
            public_location_label=data["public_location_label"].strip(),
            location_selected=location_selected,
            public_latitude=approx_lat,
            public_longitude=approx_lng,
            approx_lat=approx_lat,
            approx_lng=approx_lng,
            boundary_polygon=sanitize_polygon_points(data.get("boundary_polygon")),
            description=data.get("description", "").strip(),
            seo_title=str(data.get("seo_title") or "").strip()[:160],
            seo_description=str(data.get("seo_description") or "").strip(),
            seo_keywords=cleaned_keywords,
            og_title=str(data.get("og_title") or "").strip()[:160],
            og_description=str(data.get("og_description") or "").strip(),
            og_image_url=str(data.get("og_image_url") or "").strip()[:500],
            canonical_url=str(data.get("canonical_url") or "").strip()[:500],
            schema_type=str(data.get("schema_type") or "RealEstateListing").strip()[:48],
            no_index=bool(data.get("no_index", False)),
            video_url=str(data.get("video_url") or "").strip()[:500],
            video_title=str(data.get("video_title") or "").strip()[:220],
            expires_at=data.get("expires_at") or resolved_reg_date,
            registration_date=resolved_reg_date,
            created_by_admin=actor,
            assignee_admin_id=data.get("assignee_admin_id") or actor.id,
        )
        code_entry.property_id = prop.id
        code_entry.save(update_fields=["property_id", "updated_at"])

        raw_geo_meta = conf_data.get("geo_metadata")
        raw_parcel = conf_data.get("parcel_polygon")
        raw_markers = conf_data.get("secondary_markers")
        PropertyConfidential.objects.create(
            property=prop,
            owner_name=conf_data.get("owner_name", "").strip(),
            owner_phone=conf_data.get("owner_phone", "").strip(),
            exact_address=conf_data.get("exact_address", "").strip(),
            alley_plaque=conf_data.get("alley_plaque", "").strip(),
            latitude=exact_lat,
            longitude=exact_lng,
            exact_lat=exact_lat,
            exact_lng=exact_lng,
            geo_metadata=raw_geo_meta if isinstance(raw_geo_meta, dict) else {},
            parcel_polygon=sanitize_polygon_points(raw_parcel),
            secondary_markers=raw_markers if isinstance(raw_markers, list) else [],
            internal_notes=conf_data.get("internal_notes", "").strip(),
        )

        _upsert_dynamic_values(
            property_obj=prop,
            category_obj=category,
            dynamic_values=data.get("dynamic_fields") or {},
        )

        PropertyStatusHistory.objects.create(
            property=prop,
            previous_status="",
            new_status=prop.status,
            changed_by=actor,
            reason="ثبت اولیه ملک",
        )
        PropertyPriceHistory.objects.create(
            property=prop,
            previous_price=0,
            new_price=prop.price,
            previous_deposit=0,
            new_deposit=prop.deposit,
            previous_monthly_rent=0,
            new_monthly_rent=prop.monthly_rent,
            changed_by=actor,
            note="ثبت قیمت اولیه",
        )

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"ثبت آگهی جدید {prop.code}",
            details=prop.title,
        )

    invalidate_property_caches()
    return prop


def update_property(
    *,
    prop: Property,
    actor: AdminUser,
    data: dict[str, Any],
    expected_version: int | None = None,
) -> Property:
    target_category = prop.category
    if "category" in data:
        target_category = PropertyCategory.objects.filter(
            slug=data["category"], is_active=True
        ).first()
        if not target_category:
            raise ValidationError({"category": "دسته ملک نامعتبر یا غیرفعال است."})

    target_deal = data.get("deal_type", prop.deal_type)
    try:
        validate_category_and_deal_type(target_category.slug, target_deal)
        pricing = validate_and_normalize_pricing(
            deal_type=target_deal,
            price=data.get("price", prop.price),
            deposit=data.get("deposit", prop.deposit),
            monthly_rent=data.get("monthly_rent", prop.monthly_rent),
            price_per_meter=data.get("price_per_meter"),
            area=data.get("area", prop.area),
            land_area=data.get("land_area", prop.land_area),
            partnership_terms=data.get("partnership_terms", prop.partnership_terms),
        )
    except ValueError as exc:
        raise ValidationError({"non_field_errors": [str(exc)]}) from exc

    with transaction.atomic():
        prop = Property.objects.select_for_update().get(id=prop.id)
        if prop.is_deleted:
            raise ValidationError({"property": "این ملک در سطل بازیافت است و ابتدا باید بازیابی شود."})
        check_expected_version(prop, expected_version)
        old_price, old_deposit, old_rent = prop.price, prop.deposit, prop.monthly_rent

        prop.category = target_category
        prop.deal_type = target_deal
        if "title" in data:
            prop.title = data["title"].strip()
        if "is_featured" in data:
            prop.is_featured = bool(data["is_featured"])
        if "area" in data:
            prop.area = data["area"]
        if "land_area" in data:
            prop.land_area = data["land_area"]
        if "public_location_label" in data:
            prop.public_location_label = data["public_location_label"].strip()
        if "boundary_polygon" in data:
            prop.boundary_polygon = sanitize_polygon_points(data.get("boundary_polygon"))
        if "description" in data:
            prop.description = data["description"].strip()
        if "slug" in data and str(data["slug"] or "").strip():
            new_slug = slugify(str(data["slug"]), allow_unicode=True)[:180]
            if not new_slug:
                raise ValidationError({"slug": "فرمت نشانی Slug معتبر نیست."})
            if Property.objects.exclude(id=prop.id).filter(slug=new_slug).exists():
                raise ValidationError({"slug": "این نشانی یکتا (Slug) قبلا برای ملک دیگری ثبت شده است."})
            prop.slug = new_slug
        if "seo_title" in data:
            prop.seo_title = str(data.get("seo_title") or "").strip()[:160]
        if "seo_description" in data:
            prop.seo_description = str(data.get("seo_description") or "").strip()
        if "seo_keywords" in data:
            prop.seo_keywords = [
                str(k).strip()[:80] for k in (data.get("seo_keywords") or []) if str(k).strip()
            ][:20]
        if "og_title" in data:
            prop.og_title = str(data.get("og_title") or "").strip()[:160]
        if "og_description" in data:
            prop.og_description = str(data.get("og_description") or "").strip()
        if "og_image_url" in data:
            prop.og_image_url = str(data.get("og_image_url") or "").strip()[:500]
        if "canonical_url" in data:
            prop.canonical_url = str(data.get("canonical_url") or "").strip()[:500]
        if "schema_type" in data:
            prop.schema_type = str(data.get("schema_type") or "RealEstateListing").strip()[:48]
        if "no_index" in data:
            prop.no_index = bool(data.get("no_index"))
        if "video_url" in data:
            prop.video_url = str(data.get("video_url") or "").strip()[:500]
        if "video_title" in data:
            prop.video_title = str(data.get("video_title") or "").strip()[:220]
        if "expires_at" in data:
            prop.expires_at = data["expires_at"]
        if "registration_date" in data:
            prop.registration_date = data["registration_date"]
            if "expires_at" not in data and data["registration_date"] is not None:
                prop.expires_at = data["registration_date"]
        if "city_id" in data:
            city = City.objects.select_related("province").filter(
                id=data["city_id"], province__name=DEFAULT_PROVINCE, is_active=True
            ).first()
            if not city:
                raise ValidationError({"city_id": "شهر نامعتبر است."})
            prop.city = city
        if "district_id" in data:
            if data["district_id"] is None:
                prop.district = None
            else:
                district = District.objects.filter(
                    id=data["district_id"], city=prop.city, is_active=True
                ).first()
                if not district:
                    raise ValidationError({"district_id": "محله نامعتبر است."})
                prop.district = district

        prop.price = pricing.price
        prop.deposit = pricing.deposit
        prop.monthly_rent = pricing.monthly_rent
        prop.price_per_meter = pricing.price_per_meter
        prop.partnership_terms = pricing.partnership_terms
        prop.version = int(getattr(prop, "version", 1) or 1) + 1
        prop.save()

        if (
            old_price != prop.price
            or old_deposit != prop.deposit
            or old_rent != prop.monthly_rent
        ):
            PropertyPriceHistory.objects.create(
                property=prop,
                previous_price=old_price,
                new_price=prop.price,
                previous_deposit=old_deposit,
                new_deposit=prop.deposit,
                previous_monthly_rent=old_rent,
                new_monthly_rent=prop.monthly_rent,
                changed_by=actor,
                note=data.get("price_change_note", "ویرایش قیمت آگهی"),
            )

        if "status" in data and data["status"] != prop.status:
            _apply_status_transition(
                prop=prop,
                new_status=data["status"],
                actor=actor,
                reason=data.get("status_reason", "بروزرسانی وضعیت در ویرایش آگهی"),
            )

        if "dynamic_fields" in data and data["dynamic_fields"] is not None:
            # Note: changing category preserves prior PropertyDynamicValue rows in DB!
            _upsert_dynamic_values(
                property_obj=prop,
                category_obj=target_category,
                dynamic_values=data["dynamic_fields"],
            )

        loc_data = data.get("location") if isinstance(data.get("location"), dict) else {}
        has_loc_key = (
            "location" in data
            or "latitude" in data
            or "longitude" in data
            or "location_selected" in data
        )
        if has_loc_key:
            loc_selected_flag = data.get("location_selected", loc_data.get("location_selected"))
            raw_lat = data.get("latitude", loc_data.get("latitude"))
            raw_lng = data.get("longitude", loc_data.get("longitude"))
            if loc_selected_flag is False or (raw_lat is None and raw_lng is None):
                clear_property_location(prop=prop, actor=actor)
            else:
                set_property_location(
                    prop=prop,
                    actor=actor,
                    latitude=raw_lat,
                    longitude=raw_lng,
                )

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"ویرایش آگهی {prop.code}",
            details=prop.title,
        )

    invalidate_property_caches()
    return prop


def update_property_price_only(
    *,
    prop: Property,
    actor: AdminUser,
    price: int = 0,
    deposit: int = 0,
    monthly_rent: int = 0,
    price_per_meter: int | None = None,
    note: str = "",
    expected_version: int | None = None,
) -> Property:
    try:
        pricing = validate_and_normalize_pricing(
            deal_type=prop.deal_type,
            price=price,
            deposit=deposit,
            monthly_rent=monthly_rent,
            price_per_meter=price_per_meter,
            area=prop.area,
            land_area=prop.land_area,
            partnership_terms=prop.partnership_terms,
        )
    except ValueError as exc:
        raise ValidationError({"non_field_errors": [str(exc)]}) from exc

    with transaction.atomic():
        prop = Property.objects.select_for_update().get(id=prop.id)
        if prop.is_deleted:
            raise ValidationError({"property": "این ملک در سطل بازیافت است و قابل قیمت گذاری نیست."})
        check_expected_version(prop, expected_version)
        old_price, old_deposit, old_rent = prop.price, prop.deposit, prop.monthly_rent
        prop.price = pricing.price
        prop.deposit = pricing.deposit
        prop.monthly_rent = pricing.monthly_rent
        prop.price_per_meter = pricing.price_per_meter
        prop.version = int(getattr(prop, "version", 1) or 1) + 1
        prop.save(
            update_fields=[
                "price",
                "deposit",
                "monthly_rent",
                "price_per_meter",
                "version",
                "updated_at",
            ]
        )

        PropertyPriceHistory.objects.create(
            property=prop,
            previous_price=old_price,
            new_price=prop.price,
            previous_deposit=old_deposit,
            new_deposit=prop.deposit,
            previous_monthly_rent=old_rent,
            new_monthly_rent=prop.monthly_rent,
            changed_by=actor,
            note=note[:255] or "تغییر قیمت از مسیر اختصاصی قیمت",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"تغییر قیمت {prop.code}",
            details=note or "بروزرسانی قیمت",
        )

    invalidate_property_caches()
    return prop


def change_property_status(
    *,
    prop: Property,
    new_status: str,
    actor: AdminUser,
    reason: str = "",
    expected_version: int | None = None,
) -> Property:
    with transaction.atomic():
        prop_locked = Property.objects.select_for_update().get(id=prop.id)
        if prop_locked.is_deleted:
            raise ValidationError({"property": "این ملک در سطل بازیافت است و ابتدا باید بازیابی شود."})
        check_expected_version(prop_locked, expected_version)
        _apply_status_transition(prop=prop_locked, new_status=new_status, actor=actor, reason=reason)
        AuditLog.objects.create(
            level=AuditLog.Level.WARNING if new_status == Property.Status.PENDING_DELETION else AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"تغییر وضعیت {prop_locked.code} به {new_status}",
            details=reason,
        )
    invalidate_property_caches()
    return prop_locked


def cancel_pending_deletion(*, prop: Property, actor: AdminUser) -> Property:
    with transaction.atomic():
        prop_locked = Property.objects.select_for_update().get(id=prop.id)
        if prop_locked.status != Property.Status.PENDING_DELETION:
            raise ValidationError({"status": "این ملک در وضعیت در انتظار حذف نیست."})
        restored_status = prop_locked.previous_publish_status or Property.Status.ACTIVE
        if restored_status not in {Property.Status.ACTIVE, Property.Status.INACTIVE}:
            restored_status = Property.Status.ACTIVE
        _apply_status_transition(
            prop=prop_locked,
            new_status=restored_status,
            actor=actor,
            reason="لغو حذف زمان بندی شده ۲۴ ساعته",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"لغو حذف آگهی {prop_locked.code}",
            details=f"وضعیت به {restored_status} بازگشت",
        )
    invalidate_property_caches()
    return prop_locked


def duplicate_property(*, source: Property, actor: AdminUser) -> Property:
    with transaction.atomic():
        code_entry = allocate_next_property_code(
            category_slug=source.category.slug,
            title_snapshot=f"{source.title} (کپی)",
            actor_admin=actor,
        )
        copy_prop = Property.objects.create(
            code=code_entry.code,
            prefix=code_entry.prefix,
            slug=f"{source.slug[:140]}-copy-{code_entry.code.lower()}-{secrets.token_hex(2)}",
            title=f"{source.title} (مشابه)",
            category=source.category,
            deal_type=source.deal_type,
            status=Property.Status.INACTIVE,
            is_featured=False,
            price=source.price,
            deposit=source.deposit,
            monthly_rent=source.monthly_rent,
            price_per_meter=source.price_per_meter,
            partnership_terms=source.partnership_terms,
            area=source.area,
            land_area=source.land_area,
            city=source.city,
            district=source.district,
            public_location_label=source.public_location_label,
            location_selected=source.location_selected,
            public_latitude=source.public_latitude,
            public_longitude=source.public_longitude,
            approx_lat=source.approx_lat,
            approx_lng=source.approx_lng,
            boundary_polygon=list(source.boundary_polygon or []),
            description=source.description,
            video_url=source.video_url,
            video_title=source.video_title,
            created_by_admin=actor,
            assignee_admin=actor,
        )
        code_entry.property_id = copy_prop.id
        code_entry.save(update_fields=["property_id", "updated_at"])

        PropertyConfidential.objects.create(
            property=copy_prop,
            owner_name="",
            owner_phone="",
            exact_address="",
            internal_notes=f"رونوشت ایجاد شده از {source.code}",
        )

        for dv in source.dynamic_values.all():
            PropertyDynamicValue.objects.create(
                property=copy_prop,
                field=dv.field,
                value_int=dv.value_int,
                value_bool=dv.value_bool,
                value_text=dv.value_text,
                selected_option=dv.selected_option,
            )

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"کپی ملک مشابه از {source.code} به {copy_prop.code}",
            details=copy_prop.title,
        )

    invalidate_property_caches()
    return copy_prop


def read_and_log_confidential(*, prop: Property, actor: AdminUser) -> PropertyConfidential:
    conf, _ = PropertyConfidential.objects.get_or_create(
        property=prop,
        defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
    )
    ConfidentialAccessLog.objects.create(
        admin_user=actor,
        actor_username=actor.username,
        property_id=prop.id,
        property_code=prop.code,
        action="مشاهده اطلاعات محرمانه مالک و موقعیت دقیق",
        details="دسترسی ثبت شده از مسیر مجاز مدیریتی",
    )
    return conf


def set_property_location(
    *,
    prop: Property,
    actor: AdminUser,
    latitude: Any,
    longitude: Any,
) -> tuple[Property, PropertyConfidential]:
    try:
        exact_lat, exact_lng = validate_coordinates(latitude, longitude)
    except ValueError as exc:
        raise ValidationError({"location": str(exc)}) from exc

    pub_lat, pub_lng = coarsen_coordinates(exact_lat, exact_lng)
    with transaction.atomic():
        conf, _ = PropertyConfidential.objects.select_for_update().get_or_create(
            property=prop,
            defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
        )
        conf.latitude = exact_lat
        conf.longitude = exact_lng
        conf.exact_lat = exact_lat
        conf.exact_lng = exact_lng
        conf.save(update_fields=["latitude", "longitude", "exact_lat", "exact_lng", "updated_at"])

        prop.location_selected = True
        prop.public_latitude = pub_lat
        prop.public_longitude = pub_lng
        prop.approx_lat = pub_lat
        prop.approx_lng = pub_lng
        prop.version = int(getattr(prop, "version", 1) or 1) + 1
        prop.save(
            update_fields=[
                "location_selected",
                "public_latitude",
                "public_longitude",
                "approx_lat",
                "approx_lng",
                "version",
                "updated_at",
            ]
        )

        ConfidentialAccessLog.objects.create(
            admin_user=actor,
            actor_username=actor.username,
            property_id=prop.id,
            property_code=prop.code,
            action="ثبت یا ویرایش موقعیت مکانی ملک روی نقشه OpenFreeMap",
            details=f"public=({pub_lat}, {pub_lng})",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"بروزرسانی موقعیت نقشه {prop.code}",
            details="مختصات دقیق و محدوده تقریبی عمومی ثبت شد.",
        )

    invalidate_property_caches()
    return prop, conf


def clear_property_location(
    *,
    prop: Property,
    actor: AdminUser,
) -> tuple[Property, PropertyConfidential]:
    with transaction.atomic():
        conf, _ = PropertyConfidential.objects.select_for_update().get_or_create(
            property=prop,
            defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
        )
        conf.latitude = None
        conf.longitude = None
        conf.exact_lat = None
        conf.exact_lng = None
        conf.save(update_fields=["latitude", "longitude", "exact_lat", "exact_lng", "updated_at"])

        prop.location_selected = False
        prop.public_latitude = None
        prop.public_longitude = None
        prop.approx_lat = None
        prop.approx_lng = None
        prop.version = int(getattr(prop, "version", 1) or 1) + 1
        prop.save(
            update_fields=[
                "location_selected",
                "public_latitude",
                "public_longitude",
                "approx_lat",
                "approx_lng",
                "version",
                "updated_at",
            ]
        )

        ConfidentialAccessLog.objects.create(
            admin_user=actor,
            actor_username=actor.username,
            property_id=prop.id,
            property_code=prop.code,
            action="حذف موقعیت مکانی ملک از نقشه OpenFreeMap",
            details="مختصات دقیق و عمومی پاک سازی شد.",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="properties",
            actor_type="admin",
            actor_label=actor.username,
            action=f"حذف موقعیت نقشه {prop.code}",
            details="موقعیت مکانی ملک حذف شد.",
        )

    invalidate_property_caches()
    return prop, conf


def update_and_log_confidential(
    *, prop: Property, actor: AdminUser, payload: dict[str, Any]
) -> PropertyConfidential:
    with transaction.atomic():
        conf, _ = PropertyConfidential.objects.select_for_update().get_or_create(
            property=prop,
            defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
        )
        for field in (
            "owner_name",
            "owner_phone",
            "exact_address",
            "alley_plaque",
            "internal_notes",
        ):
            if field in payload:
                setattr(conf, field, payload[field])
        if "geo_metadata" in payload and isinstance(payload["geo_metadata"], dict):
            conf.geo_metadata = payload["geo_metadata"]
        if "parcel_polygon" in payload:
            conf.parcel_polygon = sanitize_polygon_points(payload.get("parcel_polygon"))
        if "secondary_markers" in payload and isinstance(payload["secondary_markers"], list):
            conf.secondary_markers = _sanitize_secondary_markers(payload["secondary_markers"])

        coord_lat = payload.get("latitude", payload.get("exact_lat"))
        coord_lng = payload.get("longitude", payload.get("exact_lng"))
        coord_touched = any(k in payload for k in ("latitude", "longitude", "exact_lat", "exact_lng"))
        if coord_touched:
            if coord_lat is None and coord_lng is None:
                conf.latitude = None
                conf.longitude = None
                conf.exact_lat = None
                conf.exact_lng = None
                prop.location_selected = False
                prop.public_latitude = None
                prop.public_longitude = None
                prop.approx_lat = None
                prop.approx_lng = None
            else:
                try:
                    exact_lat, exact_lng = validate_coordinates(coord_lat, coord_lng)
                except ValueError as exc:
                    raise ValidationError({"location": str(exc)}) from exc
                approx_lat, approx_lng = coarsen_coordinates(exact_lat, exact_lng)
                conf.latitude = exact_lat
                conf.longitude = exact_lng
                conf.exact_lat = exact_lat
                conf.exact_lng = exact_lng
                prop.location_selected = True
                prop.public_latitude = approx_lat
                prop.public_longitude = approx_lng
                prop.approx_lat = approx_lat
                prop.approx_lng = approx_lng
            prop.save(
                update_fields=[
                    "location_selected",
                    "public_latitude",
                    "public_longitude",
                    "approx_lat",
                    "approx_lng",
                    "updated_at",
                ]
            )

        conf.save()

        if payload.get("negotiation_summary"):
            PropertyNegotiationLog.objects.create(
                confidential=conf,
                summary=str(payload["negotiation_summary"]).strip(),
                actor_admin=actor,
            )

        ConfidentialAccessLog.objects.create(
            admin_user=actor,
            actor_username=actor.username,
            property_id=prop.id,
            property_code=prop.code,
            action="ویرایش اطلاعات محرمانه مالک و موقعیت دقیق",
            details="بروزرسانی اطلاعات محرمانه ثبت شد.",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="confidential",
            actor_type="admin",
            actor_label=actor.username,
            action=f"ویرایش اطلاعات محرمانه {prop.code}",
            details="تغییرات با موفقیت در جدول محرمانه ثبت شد.",
        )
    return conf


def _hash_share_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def serialize_confidential_map_share(share: ConfidentialMapShareLink) -> dict[str, Any]:
    from apps.bots.proxy_manager import decrypt_proxy_password

    raw_token = decrypt_proxy_password(share.token_encrypted)
    is_expired = bool(share.expires_at and share.expires_at <= timezone.now())
    return {
        "id": str(share.id),
        "propertyId": str(share.property_id),
        "accessMode": share.access_mode,
        "label": share.label,
        "isActive": share.is_active,
        "isExpired": is_expired,
        "expiresAt": share.expires_at.isoformat() if share.expires_at else None,
        "viewCount": share.view_count,
        "lastAccessedAt": share.last_accessed_at.isoformat() if share.last_accessed_at else None,
        "revokedAt": share.revoked_at.isoformat() if share.revoked_at else None,
        "createdByName": share.created_by_name,
        "createdAt": share.created_at.isoformat() if share.created_at else None,
        "updatedAt": share.updated_at.isoformat() if share.updated_at else None,
        "sharePath": f"/shared/confidential-map/{raw_token}" if raw_token else "",
    }


def serialize_admin_confidential_map(
    *, prop: Property, conf: PropertyConfidential
) -> dict[str, Any]:
    exact_lat = conf.latitude if conf.latitude is not None else conf.exact_lat
    exact_lng = conf.longitude if conf.longitude is not None else conf.exact_lng
    has_coords = exact_lat is not None and exact_lng is not None
    shares = [
        serialize_confidential_map_share(s)
        for s in prop.confidential_map_shares.all().order_by("-created_at")
    ]
    return {
        "propertyId": str(prop.id),
        "propertyCode": prop.code,
        "propertyTitle": prop.title,
        "province": prop.city.province.name if prop.city_id and prop.city.province_id else DEFAULT_PROVINCE,
        "city": prop.city.name if prop.city_id else "",
        "district": prop.district.name if prop.district_id and prop.district else "",
        "locationSelected": has_coords,
        "latitude": float(exact_lat) if has_coords else None,
        "longitude": float(exact_lng) if has_coords else None,
        "plaqueNumber": conf.alley_plaque or "",
        "registrySection": conf.registry_section or "",
        "postalCode": conf.postal_code or "",
        "mapAddress": conf.map_address or "",
        "mapNotes": conf.map_notes or "",
        "geoMetadata": conf.geo_metadata if isinstance(conf.geo_metadata, dict) else {},
        "parcelPolygon": conf.parcel_polygon if isinstance(conf.parcel_polygon, list) else [],
        "secondaryMarkers": conf.secondary_markers if isinstance(conf.secondary_markers, list) else [],
        "mapUpdatedAt": conf.map_updated_at.isoformat() if conf.map_updated_at else None,
        "shareLinks": shares,
    }


def update_confidential_map(
    *, prop: Property, actor: AdminUser, payload: dict[str, Any]
) -> dict[str, Any]:
    now = timezone.now()
    with transaction.atomic():
        conf, _ = PropertyConfidential.objects.select_for_update().get_or_create(
            property=prop,
            defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
        )
        should_clear = bool(payload.get("clear_location")) or (
            "latitude" in payload
            and "longitude" in payload
            and payload.get("latitude") is None
            and payload.get("longitude") is None
        )
        has_coord_input = (
            payload.get("latitude") is not None or payload.get("longitude") is not None
        )

        if should_clear:
            conf.latitude = None
            conf.longitude = None
            conf.exact_lat = None
            conf.exact_lng = None
            prop.location_selected = False
            prop.public_latitude = None
            prop.public_longitude = None
            prop.approx_lat = None
            prop.approx_lng = None
        elif has_coord_input:
            try:
                exact_lat, exact_lng = validate_coordinates(
                    payload.get("latitude"), payload.get("longitude")
                )
            except ValueError as exc:
                raise ValidationError({"location": str(exc)}) from exc
            pub_lat, pub_lng = coarsen_coordinates(exact_lat, exact_lng)
            conf.latitude = exact_lat
            conf.longitude = exact_lng
            conf.exact_lat = exact_lat
            conf.exact_lng = exact_lng
            prop.location_selected = True
            prop.public_latitude = pub_lat
            prop.public_longitude = pub_lng
            prop.approx_lat = pub_lat
            prop.approx_lng = pub_lng

        if "plaque_number" in payload:
            conf.alley_plaque = str(payload["plaque_number"] or "").strip()[:160]
        if "registry_section" in payload:
            conf.registry_section = str(payload["registry_section"] or "").strip()[:160]
        if "postal_code" in payload:
            conf.postal_code = str(payload["postal_code"] or "").strip()[:32]
        if "map_address" in payload:
            conf.map_address = str(payload["map_address"] or "").strip()[:500]
        if "map_notes" in payload:
            conf.map_notes = str(payload["map_notes"] or "").strip()[:1000]
        if "geo_metadata" in payload and isinstance(payload["geo_metadata"], dict):
            conf.geo_metadata = payload["geo_metadata"]
        if "parcel_polygon" in payload:
            conf.parcel_polygon = sanitize_polygon_points(payload.get("parcel_polygon"))
        if "secondary_markers" in payload and isinstance(payload["secondary_markers"], list):
            conf.secondary_markers = _sanitize_secondary_markers(payload["secondary_markers"])
        conf.map_updated_at = now
        conf.save()

        prop.version = int(getattr(prop, "version", 1) or 1) + 1
        prop.save(
            update_fields=[
                "location_selected",
                "public_latitude",
                "public_longitude",
                "approx_lat",
                "approx_lng",
                "version",
                "updated_at",
            ]
        )

        ConfidentialAccessLog.objects.create(
            admin_user=actor,
            actor_username=actor.username,
            property_id=prop.id,
            property_code=prop.code,
            action=(
                "پاکسازی موقعیت نقشه محرمانه پرونده"
                if should_clear
                else "بروزرسانی و قفل موقعیت نقشه و اطلاعات ثبتی محرمانه"
            ),
            details="تغییرات نقشه اختصاصی پرونده محرمانه ذخیره شد.",
        )

    invalidate_property_caches()
    return serialize_admin_confidential_map(prop=prop, conf=conf)


def create_confidential_map_share(
    *,
    prop: Property,
    actor: AdminUser,
    access_mode: str,
    passcode: str = "",
    expires_in_days: int | None = None,
    expires_at=None,
    label: str = "",
) -> ConfidentialMapShareLink:
    from django.contrib.auth.hashers import make_password
    from apps.bots.proxy_manager import encrypt_proxy_password

    raw_token = secrets.token_urlsafe(24)
    token_hash = _hash_share_token(raw_token)
    token_encrypted = encrypt_proxy_password(raw_token)
    passcode_hash = make_password(passcode) if access_mode == "passcode_protected" else ""
    final_expires = expires_at
    if final_expires is None and expires_in_days:
        final_expires = timezone.now() + timedelta(days=int(expires_in_days))

    with transaction.atomic():
        share = ConfidentialMapShareLink.objects.create(
            property=prop,
            token_hash=token_hash,
            token_encrypted=token_encrypted,
            access_mode=access_mode,
            passcode_hash=passcode_hash,
            label=(label or "").strip()[:140],
            is_active=True,
            expires_at=final_expires,
            created_by=actor,
            created_by_name=actor.full_name or actor.username,
        )
        ConfidentialAccessLog.objects.create(
            admin_user=actor,
            actor_username=actor.username,
            property_id=prop.id,
            property_code=prop.code,
            action=(
                "ایجاد لینک اشتراک گذاری رمزدار نقشه محرمانه"
                if access_mode == "passcode_protected"
                else "ایجاد لینک اشتراک گذاری ویژه مدیران نقشه محرمانه"
            ),
            details=f"share_id={share.id}",
        )
    return share


def resolve_active_confidential_share(
    raw_token: str,
) -> tuple[ConfidentialMapShareLink | None, int, str]:
    clean = (raw_token or "").strip()
    if len(clean) < 16 or len(clean) > 160:
        return None, 404, "لینک اشتراک گذاری نامعتبر است یا وجود ندارد."
    share = (
        ConfidentialMapShareLink.objects.select_related("property", "property__city", "property__city__province", "property__district")
        .filter(token_hash=_hash_share_token(clean))
        .first()
    )
    if not share:
        return None, 404, "لینک اشتراک گذاری نامعتبر است یا حذف شده است."
    if not share.is_active or share.revoked_at is not None:
        return None, 410, "این لینک اشتراک گذاری توسط مدیر غیرفعال یا لغو شده است."
    if share.expires_at and share.expires_at <= timezone.now():
        return None, 410, "اعتبار زمانی این لینک اشتراک گذاری به پایان رسیده است."
    if share.property.is_deleted:
        return None, 404, "پرونده ملک مرتبط با این لینک یافت نشد."
    return share, 200, ""


def build_scoped_shared_map_payload(share: ConfidentialMapShareLink) -> dict[str, Any]:
    prop = share.property
    conf, _ = PropertyConfidential.objects.get_or_create(
        property=prop,
        defaults={"owner_name": "", "owner_phone": "", "exact_address": ""},
    )
    exact_lat = conf.latitude if conf.latitude is not None else conf.exact_lat
    exact_lng = conf.longitude if conf.longitude is not None else conf.exact_lng
    has_coords = exact_lat is not None and exact_lng is not None
    # Strictly scoped response: NEVER includes owner_name, owner_phone, exact_address, internal_notes, or negotiations.
    return {
        "shareId": str(share.id),
        "accessMode": share.access_mode,
        "label": share.label,
        "expiresAt": share.expires_at.isoformat() if share.expires_at else None,
        "property": {
            "id": str(prop.id),
            "code": prop.code,
            "title": prop.title,
            "province": prop.city.province.name if prop.city_id and prop.city.province_id else DEFAULT_PROVINCE,
            "city": prop.city.name if prop.city_id else "",
            "district": prop.district.name if prop.district_id and prop.district else "",
        },
        "map": {
            "locationSelected": has_coords,
            "latitude": float(exact_lat) if has_coords else None,
            "longitude": float(exact_lng) if has_coords else None,
            "plaqueNumber": conf.alley_plaque or "",
            "registrySection": conf.registry_section or "",
            "postalCode": conf.postal_code or "",
            "mapAddress": conf.map_address or "",
            "mapNotes": conf.map_notes or "",
            "geoMetadata": conf.geo_metadata if isinstance(conf.geo_metadata, dict) else {},
            "parcelPolygon": conf.parcel_polygon if isinstance(conf.parcel_polygon, list) else [],
            "secondaryMarkers": conf.secondary_markers if isinstance(conf.secondary_markers, list) else [],
            "mapUpdatedAt": conf.map_updated_at.isoformat() if conf.map_updated_at else None,
        },
    }


def _sanitize_secondary_markers(raw_markers: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_markers, list):
        return []
    out: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_markers[:40]):
        if not isinstance(item, dict):
            continue
        lat = item.get("lat", item.get("latitude"))
        lng = item.get("lng", item.get("longitude"))
        if not is_valid_lat_lng(lat, lng):
            continue
        n_lat, n_lng = normalize_lat_lng(float(lat), float(lng), 6)
        out.append(
            {
                "id": clean_text(item.get("id")) or f"m_{idx + 1}",
                "label": clean_text(item.get("label"))[:100] or f"نقطه {idx + 1}",
                "lat": n_lat,
                "lng": n_lng,
            }
        )
    return out


def _default_built_in_styles(now_iso: str) -> list[dict[str, Any]]:
    return [
        {
            "id": item["id"],
            "name": item["name"],
            "description": item["description"],
            "styleUrl": item["styleUrl"],
            "isBuiltIn": True,
            "isOpenFreeMap": True,
            "isActive": item["id"] == "liberty",
            "isEnabled": True,
            "isDefault": item["id"] == "liberty",
            "lastTestedAt": None,
            "testStatus": "not_tested",
            "testError": "",
            "capabilities": {
                "supports3dBuildings": bool(item["supports3dBuildings"]),
                "supportsStreetLabels": True,
                "supportsPlaceLabels": True,
                "layerCount": 0,
                "sourceCount": 0,
            },
            "updatedAt": now_iso,
        }
        for item in OPENFREEMAP_DEFAULT_STYLES
    ]


def _merge_styles(raw_styles: Any, active_style_id: str, now_iso: str) -> tuple[list[dict[str, Any]], str]:
    built_ins = _default_built_in_styles(now_iso)
    raw_list = raw_styles if isinstance(raw_styles, list) else []
    built_in_ids = {b["id"] for b in built_ins}

    merged: list[dict[str, Any]] = []
    for b in built_ins:
        existing = next((r for r in raw_list if isinstance(r, dict) and r.get("id") == b["id"]), None)
        if existing:
            caps = dict(b["capabilities"])
            if isinstance(existing.get("capabilities"), dict):
                caps.update(existing["capabilities"])
            merged.append(
                {
                    **b,
                    "lastTestedAt": existing.get("lastTestedAt"),
                    "testStatus": existing.get("testStatus") or "not_tested",
                    "testError": str(existing.get("testError") or ""),
                    "capabilities": caps,
                    "isEnabled": existing.get("isEnabled", True) is not False,
                    "isDefault": bool(existing.get("isDefault", False)),
                    "updatedAt": existing.get("updatedAt") or now_iso,
                }
            )
        else:
            merged.append(b)

    for item in raw_list:
        if not isinstance(item, dict):
            continue
        sid = str(item.get("id") or "").strip()
        if not sid or sid in built_in_ids or item.get("isBuiltIn"):
            continue
        style_url = str(item.get("styleUrl") or "").strip()
        if not style_url:
            continue
        caps = item.get("capabilities") if isinstance(item.get("capabilities"), dict) else {}
        merged.append(
            {
                "id": sid,
                "name": clean_text(item.get("name"))[:100] or "استایل سفارشی",
                "description": clean_text(item.get("description"))[:300],
                "styleUrl": style_url,
                "isBuiltIn": False,
                "isOpenFreeMap": "tiles.openfreemap.org" in style_url,
                "isActive": False,
                "isEnabled": item.get("isEnabled", True) is not False,
                "isDefault": bool(item.get("isDefault", False)),
                "lastTestedAt": item.get("lastTestedAt"),
                "testStatus": item.get("testStatus") or "not_tested",
                "testError": str(item.get("testError") or ""),
                "capabilities": {
                    "supports3dBuildings": bool(caps.get("supports3dBuildings", False)),
                    "supportsStreetLabels": caps.get("supportsStreetLabels", True) is not False,
                    "supportsPlaceLabels": caps.get("supportsPlaceLabels", True) is not False,
                    "layerCount": int(caps.get("layerCount") or 0),
                    "sourceCount": int(caps.get("sourceCount") or 0),
                },
                "updatedAt": item.get("updatedAt") or now_iso,
            }
        )

    enabled = [s for s in merged if s.get("isEnabled", True) is not False]
    if not enabled and merged:
        merged[0]["isEnabled"] = True
        enabled = [merged[0]]
    default_id = next((s["id"] for s in enabled if s.get("isDefault")), None) or (
        "liberty" if any(s["id"] == "liberty" for s in enabled) else enabled[0]["id"]
    )
    eff_active = active_style_id if any(s["id"] == active_style_id for s in enabled) else default_id
    for s in merged:
        s["isEnabled"] = s.get("isEnabled", True) is not False
        s["isDefault"] = s["id"] == default_id
        s["isActive"] = s["id"] == eff_active
    return merged, eff_active


def get_or_create_map_settings() -> MapSettingsConfig:
    now_iso = timezone.now().isoformat()
    obj, created = MapSettingsConfig.objects.get_or_create(
        singleton_key="default",
        defaults={"styles": _default_built_in_styles(now_iso)},
    )
    merged, eff_active = _merge_styles(obj.styles, obj.active_style_id, now_iso)
    if created or merged != obj.styles or eff_active != obj.active_style_id:
        obj.styles = merged
        obj.active_style_id = eff_active
        obj.save(update_fields=["styles", "active_style_id", "updated_at"])
    return obj


def serialize_map_settings(obj: MapSettingsConfig) -> dict[str, Any]:
    now_iso = obj.updated_at.isoformat() if obj.updated_at else timezone.now().isoformat()
    styles, eff_active = _merge_styles(obj.styles, obj.active_style_id, now_iso)
    return {
        "activeStyleId": eff_active,
        "styles": styles,
        "defaultCenter": {"lat": obj.default_center_lat, "lng": obj.default_center_lng},
        "defaultZoom": obj.default_zoom,
        "minZoom": obj.min_zoom,
        "maxZoom": obj.max_zoom,
        "defaultPitch": obj.default_pitch,
        "defaultBearing": obj.default_bearing,
        "allowRotation": bool(obj.allow_rotation),
        "allowPitch": bool(obj.allow_pitch),
        "showLabels": bool(obj.show_labels),
        "showStreetNames": bool(obj.show_street_names),
        "showPlaceNames": bool(obj.show_place_names),
        "show3dBuildings": bool(obj.show_3d_buildings),
        "showMarkers": bool(obj.show_markers),
        "showControls": bool(obj.show_controls),
        "showZoomControl": bool(obj.show_zoom_control),
        "showCompassControl": bool(obj.show_compass_control),
        "showFullscreenControl": bool(obj.show_fullscreen_control),
        "showScaleControl": bool(obj.show_scale_control),
        "enableGeolocation": bool(obj.enable_geolocation),
        "enableRouting": bool(obj.enable_routing),
        "enableMeasurement": bool(obj.enable_measurement),
        "enablePolygonDraw": bool(obj.enable_polygon_draw),
        "enableBoundaryOverlay": bool(obj.enable_boundary_overlay),
        "mobileDefaultZoom": obj.mobile_default_zoom,
        "mobileCompactControls": bool(obj.mobile_compact_controls),
        "mobileShowTools": bool(obj.mobile_show_tools),
        "geocodingProvider": obj.geocoding_provider,
        "customGeocodingUrl": obj.custom_geocoding_url or "",
        "routingProvider": obj.routing_provider,
        "customRoutingUrl": obj.custom_routing_url or "",
        "updatedAt": now_iso,
    }


def serialize_public_map_config(obj: MapSettingsConfig) -> dict[str, Any]:
    admin_dict = serialize_map_settings(obj)
    enabled_styles = [s for s in admin_dict["styles"] if s.get("isEnabled", True) is not False]
    public_styles = enabled_styles or admin_dict["styles"][:1]
    default_id = next((s["id"] for s in public_styles if s.get("isDefault")), public_styles[0]["id"])
    active_style = next(
        (s for s in public_styles if s["id"] == admin_dict["activeStyleId"]),
        public_styles[0],
    )
    return {
        "engine": "maplibre-openfreemap",
        "activeStyleId": active_style["id"],
        "defaultStyleId": default_id,
        "activeStyleUrl": active_style["styleUrl"],
        "styles": [
            {
                "id": s["id"],
                "name": s["name"],
                "description": s["description"],
                "styleUrl": s["styleUrl"],
                "isBuiltIn": s["isBuiltIn"],
                "isOpenFreeMap": s["isOpenFreeMap"],
                "isActive": s["id"] == active_style["id"],
                "isEnabled": s.get("isEnabled", True) is not False,
                "isDefault": s["id"] == default_id,
                "capabilities": s["capabilities"],
                "testStatus": s["testStatus"],
            }
            for s in public_styles
        ],
        "defaultCenter": admin_dict["defaultCenter"],
        "defaultZoom": admin_dict["defaultZoom"],
        "minZoom": admin_dict["minZoom"],
        "maxZoom": admin_dict["maxZoom"],
        "defaultPitch": admin_dict["defaultPitch"],
        "defaultBearing": admin_dict["defaultBearing"],
        "allowRotation": admin_dict["allowRotation"],
        "allowPitch": admin_dict["allowPitch"],
        "showLabels": admin_dict["showLabels"],
        "showStreetNames": admin_dict["showStreetNames"],
        "showPlaceNames": admin_dict["showPlaceNames"],
        "show3dBuildings": admin_dict["show3dBuildings"],
        "showMarkers": admin_dict["showMarkers"],
        "showControls": admin_dict["showControls"],
        "showZoomControl": admin_dict["showZoomControl"],
        "showCompassControl": admin_dict["showCompassControl"],
        "showFullscreenControl": admin_dict["showFullscreenControl"],
        "showScaleControl": admin_dict["showScaleControl"],
        "enableGeolocation": admin_dict["enableGeolocation"],
        "enableRouting": admin_dict["enableRouting"],
        "enableMeasurement": admin_dict["enableMeasurement"],
        "enablePolygonDraw": admin_dict["enablePolygonDraw"],
        "enableBoundaryOverlay": admin_dict["enableBoundaryOverlay"],
        "mobileDefaultZoom": admin_dict["mobileDefaultZoom"],
        "mobileCompactControls": admin_dict["mobileCompactControls"],
        "mobileShowTools": admin_dict["mobileShowTools"],
        "routingEnabled": bool(obj.enable_routing and obj.routing_provider != "none"),
        "updatedAt": admin_dict["updatedAt"],
    }


def update_map_settings(*, actor: AdminUser, payload: dict[str, Any]) -> dict[str, Any]:
    obj = get_or_create_map_settings()
    center = payload.get("defaultCenter")
    if isinstance(center, dict) and is_valid_lat_lng(center.get("lat"), center.get("lng")):
        c_lat, c_lng = normalize_lat_lng(float(center["lat"]), float(center["lng"]), 6)
        obj.default_center_lat = c_lat
        obj.default_center_lng = c_lng

    field_map = {
        "activeStyleId": ("active_style_id", str),
        "defaultZoom": ("default_zoom", int),
        "minZoom": ("min_zoom", int),
        "maxZoom": ("max_zoom", int),
        "defaultPitch": ("default_pitch", float),
        "defaultBearing": ("default_bearing", float),
        "allowRotation": ("allow_rotation", bool),
        "allowPitch": ("allow_pitch", bool),
        "showLabels": ("show_labels", bool),
        "showStreetNames": ("show_street_names", bool),
        "showPlaceNames": ("show_place_names", bool),
        "show3dBuildings": ("show_3d_buildings", bool),
        "showMarkers": ("show_markers", bool),
        "showControls": ("show_controls", bool),
        "showZoomControl": ("show_zoom_control", bool),
        "showCompassControl": ("show_compass_control", bool),
        "showFullscreenControl": ("show_fullscreen_control", bool),
        "showScaleControl": ("show_scale_control", bool),
        "enableGeolocation": ("enable_geolocation", bool),
        "enableRouting": ("enable_routing", bool),
        "enableMeasurement": ("enable_measurement", bool),
        "enablePolygonDraw": ("enable_polygon_draw", bool),
        "enableBoundaryOverlay": ("enable_boundary_overlay", bool),
        "mobileDefaultZoom": ("mobile_default_zoom", int),
        "mobileCompactControls": ("mobile_compact_controls", bool),
        "mobileShowTools": ("mobile_show_tools", bool),
        "geocodingProvider": ("geocoding_provider", str),
        "customGeocodingUrl": ("custom_geocoding_url", str),
        "routingProvider": ("routing_provider", str),
        "customRoutingUrl": ("custom_routing_url", str),
    }

    for camel_key, (attr, caster) in field_map.items():
        if camel_key in payload and payload[camel_key] is not None:
            setattr(obj, attr, caster(payload[camel_key]))

    if obj.custom_geocoding_url.strip():
        obj.custom_geocoding_url = validate_safe_external_https_url(obj.custom_geocoding_url)
    if obj.custom_routing_url.strip():
        obj.custom_routing_url = validate_safe_external_https_url(obj.custom_routing_url)

    obj.min_zoom = max(1, min(16, int(obj.min_zoom)))
    obj.max_zoom = max(obj.min_zoom + 1, min(22, int(obj.max_zoom)))
    obj.default_zoom = max(obj.min_zoom, min(obj.max_zoom, int(obj.default_zoom)))
    obj.mobile_default_zoom = max(obj.min_zoom, min(obj.max_zoom, int(obj.mobile_default_zoom)))
    obj.default_pitch = max(0.0, min(60.0, float(obj.default_pitch)))
    obj.default_bearing = max(-180.0, min(180.0, float(obj.default_bearing)))
    if obj.geocoding_provider not in {"nominatim", "photon", "custom"}:
        obj.geocoding_provider = "nominatim"
    if obj.routing_provider not in {"osrm", "custom", "none"}:
        obj.routing_provider = "osrm"

    obj.styles, obj.active_style_id = _merge_styles(
        obj.styles, obj.active_style_id, timezone.now().isoformat()
    )
    obj.updated_by_label = actor.username
    obj.save()
    return serialize_map_settings(obj)


def reset_map_settings(*, actor: AdminUser) -> dict[str, Any]:
    now_iso = timezone.now().isoformat()
    obj = get_or_create_map_settings()
    obj.active_style_id = "liberty"
    obj.styles = _default_built_in_styles(now_iso)
    obj.default_center_lat = 38.0792
    obj.default_center_lng = 46.2887
    obj.default_zoom = 12
    obj.min_zoom = 3
    obj.max_zoom = 19
    obj.default_pitch = 0.0
    obj.default_bearing = 0.0
    obj.allow_rotation = True
    obj.allow_pitch = True
    obj.show_labels = True
    obj.show_street_names = True
    obj.show_place_names = True
    obj.show_3d_buildings = True
    obj.show_markers = True
    obj.show_controls = True
    obj.show_zoom_control = True
    obj.show_compass_control = True
    obj.show_fullscreen_control = True
    obj.show_scale_control = True
    obj.enable_geolocation = True
    obj.enable_routing = True
    obj.enable_measurement = True
    obj.enable_polygon_draw = True
    obj.enable_boundary_overlay = True
    obj.mobile_default_zoom = 11
    obj.mobile_compact_controls = True
    obj.mobile_show_tools = True
    obj.geocoding_provider = "nominatim"
    obj.custom_geocoding_url = ""
    obj.routing_provider = "osrm"
    obj.custom_routing_url = ""
    obj.updated_by_label = actor.username
    obj.save()
    return serialize_map_settings(obj)


def add_custom_map_style(*, actor: AdminUser, payload: dict[str, Any]) -> dict[str, Any]:
    name = clean_text(payload.get("name"))
    description = clean_text(payload.get("description"))
    raw_url = str(payload.get("styleUrl") or payload.get("style_url") or "").strip()
    if not name or len(name) > 100:
        raise ValidationError({"name": "نام استایل نقشه (حداکثر ۱۰۰ کاراکتر) الزامی است."})
    safe_url = validate_safe_external_https_url(raw_url)
    inspect = inspect_maplibre_style_url(safe_url)
    now_iso = timezone.now().isoformat()
    new_style = {
        "id": f"custom-{secrets.token_hex(4)}",
        "name": name,
        "description": description or "استایل سفارشی MapLibre",
        "styleUrl": safe_url,
        "isBuiltIn": False,
        "isOpenFreeMap": "tiles.openfreemap.org" in safe_url,
        "isActive": False,
        "lastTestedAt": now_iso,
        "testStatus": "ok" if inspect["ok"] else "error",
        "testError": "" if inspect["ok"] else inspect["error"],
        "capabilities": inspect["capabilities"],
        "updatedAt": now_iso,
    }
    obj = get_or_create_map_settings()
    styles = list(obj.styles or [])
    styles.append(new_style)
    active_id = new_style["id"] if payload.get("activate") is True else obj.active_style_id
    obj.styles, obj.active_style_id = _merge_styles(styles, active_id, now_iso)
    obj.updated_by_label = actor.username
    obj.save()
    return {"style": new_style, "config": serialize_map_settings(obj)}


def activate_map_style(*, actor: AdminUser, style_id: str) -> dict[str, Any]:
    obj = get_or_create_map_settings()
    styles, _ = _merge_styles(obj.styles, obj.active_style_id, timezone.now().isoformat())
    if not any(s["id"] == style_id for s in styles):
        raise ValidationError({"styleId": "استایل نقشه مورد نظر یافت نشد."})
    obj.styles, obj.active_style_id = _merge_styles(styles, style_id, timezone.now().isoformat())
    obj.updated_by_label = actor.username
    obj.save()
    return serialize_map_settings(obj)


def delete_custom_map_style(*, actor: AdminUser, style_id: str) -> dict[str, Any]:
    obj = get_or_create_map_settings()
    styles, _ = _merge_styles(obj.styles, obj.active_style_id, timezone.now().isoformat())
    target = next((s for s in styles if s["id"] == style_id), None)
    if not target:
        raise ValidationError({"styleId": "استایل نقشه مورد نظر یافت نشد."})
    if target.get("isBuiltIn"):
        raise ValidationError({"styleId": "استایل های پیش فرض OpenFreeMap قابل حذف نیستند."})
    remaining = [s for s in styles if s["id"] != style_id]
    active_id = "liberty" if obj.active_style_id == style_id else obj.active_style_id
    obj.styles, obj.active_style_id = _merge_styles(remaining, active_id, timezone.now().isoformat())
    obj.updated_by_label = actor.username
    obj.save()
    return serialize_map_settings(obj)


def test_map_style_url(*, payload: dict[str, Any]) -> dict[str, Any]:
    style_id = clean_text(payload.get("styleId"))
    obj = get_or_create_map_settings()
    now_iso = timezone.now().isoformat()
    styles, eff_active = _merge_styles(obj.styles, obj.active_style_id, now_iso)
    target = next((s for s in styles if s["id"] == style_id), None) if style_id else None
    style_url = str(payload.get("styleUrl") or "").strip() or (target["styleUrl"] if target else "")
    if not style_url:
        raise ValidationError({"styleUrl": "آدرس یا شناسه استایل نقشه برای آزمون الزامی است."})
    inspect = inspect_maplibre_style_url(style_url)
    if target:
        target["lastTestedAt"] = now_iso
        target["testStatus"] = "ok" if inspect["ok"] else "error"
        target["testError"] = "" if inspect["ok"] else inspect["error"]
        if inspect["ok"]:
            target["capabilities"] = inspect["capabilities"]
        target["updatedAt"] = now_iso
        obj.styles, obj.active_style_id = _merge_styles(styles, eff_active, now_iso)
        obj.save(update_fields=["styles", "active_style_id", "updated_at"])
    return {
        "ok": inspect["ok"],
        "styleId": target["id"] if target else None,
        "styleUrl": style_url,
        "statusCode": inspect.get("statusCode"),
        "error": inspect["error"],
        "capabilities": inspect["capabilities"],
        "testedAt": now_iso,
    }

