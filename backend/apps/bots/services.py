"""Bot publishing, anti-duplication, remote post deletion, read-only menu commands, and connection checks."""
from __future__ import annotations

from typing import Any

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.models import AuditLog
from apps.cms_settings.models import HomepageConfig, SiteSettings
from apps.core.constants import DEFAULT_PROVINCE
from apps.media_files.models import PropertyMedia
from apps.media_files.storage import resolve_private_media_path
from apps.properties.models import Property, PropertyConfidential
from apps.properties.serializers import PropertyPublicSerializer
from config.central_config import load_central_config
from config.env import is_placeholder_value

from .adapters import (
    PLATFORM_CAPABILITIES,
    BotAdapterError,
    BotUnsupportedOperationError,
    get_adapter_for_platform,
    sanitize_bot_error_message,
)
from .models import BotChannelConfig, PublicationJob
from .status_service import evaluate_config_model, resolve_bot_runtime_token
from .templates import (
    ADMIN_BOT_MENU,
    CUSTOMER_BOT_MENU,
    format_about_message,
    format_contact_message,
    format_property_caption,
    format_welcome_message,
)


def _get_confidential_snapshot(prop: Property) -> dict[str, Any] | None:
    conf = PropertyConfidential.objects.filter(property=prop).first()
    if not conf:
        return None
    return {
        "owner_name": conf.owner_name,
        "owner_phone": conf.owner_phone,
        "exact_address": conf.exact_address,
        "alley_plaque": conf.alley_plaque,
    }


def _collect_public_media_paths(
    prop: Property,
    *,
    template_dict: dict[str, Any] | None = None,
    media_ids: list[str] | None = None,
) -> list[dict[str, str]]:
    from apps.cms_settings.ad_templates_services import select_property_media_for_ad

    all_items = list(PropertyMedia.objects.filter(property=prop).order_by("-is_primary", "sort_order", "created_at"))
    by_id = {str(item.id): item for item in all_items}

    ordered_items: list[PropertyMedia] = []
    if media_ids is not None:
        seen: set[str] = set()
        for raw_id in media_ids:
            sid = str(raw_id).strip()
            if not sid:
                continue
            item = by_id.get(sid)
            if item is None:
                raise ValidationError({"media_ids": "برخی رسانه های انتخاب شده متعلق به این ملک نیستند."})
            if sid not in seen:
                seen.add(sid)
                ordered_items.append(item)
    else:
        effective_tmpl = template_dict or {
            "include_media": True,
            "max_images": 5,
            "include_video": False,
            "media_order": "primary_first",
        }
        try:
            selection = select_property_media_for_ad(prop, effective_tmpl)
            selected_ids = [str(m.get("id") or "") for m in selection.get("media_items", [])]
            ordered_items = [by_id[mid] for mid in selected_ids if mid in by_id]
        except Exception:
            ordered_items = all_items[:5]

    result: list[dict[str, str]] = []
    for item in ordered_items:
        key = item.optimized_key or item.storage_key
        try:
            p = resolve_private_media_path(key)
            if p.exists():
                result.append({"media_type": item.media_type, "path": str(p)})
        except Exception:
            continue
    return result


def preview_property_for_platform(
    *,
    prop: Property,
    platform: str,
    include_price: bool = True,
    template_id: str | None = None,
    template_key: str | None = None,
    media_ids: list[str] | None = None,
) -> dict[str, Any]:
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})
    from apps.cms_settings.ad_templates_services import (
        _property_model_to_ad_dict,
        render_property_with_central_template,
    )

    cfg = load_central_config()
    ad_payload = _property_model_to_ad_dict(prop)
    try:
        rendered = render_property_with_central_template(
            property_data_or_model=ad_payload,
            template_id=template_id,
            template_key=template_key,
            include_price=include_price,
            public_site_url=cfg.public_site_url,
            confidential_values=_get_confidential_snapshot(prop),
            explicit_media_ids=media_ids,
        )
    except ValueError as exc:
        raise ValidationError({"media_ids": str(exc)}) from exc

    media_items = rendered.get("media_items") or []
    return {
        "platform": platform,
        "property_code": prop.code,
        "is_publishable": prop.status == Property.Status.ACTIVE,
        "caption": rendered["rendered_text"],
        "template_id": rendered.get("template_id"),
        "template_key": rendered.get("template_key"),
        "template_name": rendered.get("template_name"),
        "used_fields": rendered.get("used_fields") or [],
        "skipped_fields": rendered.get("skipped_fields") or [],
        "media_items": media_items,
        "available_media": rendered.get("available_media") or [],
        "media_policy": rendered.get("media_policy") or {},
        "media_count": len(media_items),
        "capabilities": PLATFORM_CAPABILITIES[platform].__dict__,
    }


def resolve_bot_effective_destination(
    bot_cfg: BotChannelConfig | None,
    central_platform: Any = None,
    destination_override: str | None = None,
) -> str:
    override = str(destination_override or "").strip()
    if override:
        return override
    if bot_cfg is not None:
        direct = str(bot_cfg.destination or "").strip()
        if direct:
            return direct
        for item in bot_cfg.connected_channels or []:
            if isinstance(item, dict) and item.get("status") == "connected":
                cand = str(item.get("username") or item.get("chat_id") or "").strip()
                if cand:
                    return cand
    if central_platform is not None:
        return str(getattr(central_platform, "default_destination", "") or "").strip()
    return ""


def publish_property_to_platform(
    *,
    prop: Property,
    platform: str,
    actor_label: str,
    destination_override: str | None = None,
    template_id: str | None = None,
    template_key: str | None = None,
    caption_override: str | None = None,
    media_ids: list[str] | None = None,
    send_location: bool = False,
) -> PublicationJob:
    """
    Publish an active East Azerbaijan property to a configured bot destination.
    Every explicit publish request creates an independent PublicationJob so
    repeated/consecutive resends of text, photos, and videos work reliably,
    while NEVER leaking confidential owner or exact-location data.
    """
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})

    if prop.is_deleted or prop.status != Property.Status.ACTIVE or prop.city.province.name != DEFAULT_PROVINCE:
        raise ValidationError(
            {"property": "فقط آگهی های فعال و حذف نشده در استان آذربایجان شرقی مجاز به انتشار در ربات هستند."}
        )

    bot_cfg, _ = BotChannelConfig.objects.get_or_create(
        platform=platform, defaults={"name": f"ربات {platform}"}
    )
    central_cfg = load_central_config()
    central_platform = getattr(central_cfg, platform)
    target_dest = resolve_bot_effective_destination(
        bot_cfg, central_platform, destination_override
    )

    if not target_dest:
        raise ValidationError(
            {"destination": "هنوز کانالی برای این ربات متصل نشده است. از بخش مرکزی مدیریت ربات ها کانال را متصل کنید."}
        )

    from apps.cms_settings.ad_templates_services import (
        _property_model_to_ad_dict,
        resolve_default_ad_template,
    )
    from .templates import assert_no_confidential_leak

    ad_payload = _property_model_to_ad_dict(prop)
    resolved_tmpl = resolve_default_ad_template(
        category_slug=str(ad_payload.get("category_slug") or prop.category.slug if prop.category_id else ""),
        deal_type=str(ad_payload.get("deal_type") or prop.deal_type),
        property_data=ad_payload,
        template_key=template_key,
        template_id=template_id,
    )
    media_file_paths = _collect_public_media_paths(
        prop,
        template_dict=resolved_tmpl,
        media_ids=media_ids,
    )

    conf_snapshot = _get_confidential_snapshot(prop)
    if caption_override and caption_override.strip():
        caption = caption_override.strip()
        assert_no_confidential_leak(rendered_text=caption, confidential_values=conf_snapshot)
    else:
        caption = format_property_caption(
            platform=platform,
            property_data=ad_payload,
            include_price=bot_cfg.include_price_in_caption,
            public_site_url=central_cfg.public_site_url,
            confidential_values=conf_snapshot,
            template_id=template_id,
            template_key=template_key,
        )

    if not bot_cfg.enabled:
        return PublicationJob.objects.create(
            property=prop,
            property_code_snapshot=prop.code,
            property_title_snapshot=prop.title,
            platform=platform,
            destination=target_dest,
            status=PublicationJob.Status.FAILED,
            is_active_post=False,
            last_error="ربات در تنظیمات پنل غیرفعال است.",
        )

    with transaction.atomic():
        PublicationJob.objects.filter(
            property=prop, platform=platform, destination=target_dest, is_active_post=True
        ).update(is_active_post=False)

        job = PublicationJob.objects.create(
            property=prop,
            property_code_snapshot=prop.code,
            property_title_snapshot=prop.title,
            platform=platform,
            destination=target_dest,
            status=PublicationJob.Status.SENDING,
            is_active_post=True,
        )

    adapter = get_adapter_for_platform(platform)
    try:
        external_id = adapter.send_post(
            destination=target_dest,
            caption=caption,
            media_file_paths=media_file_paths,
        )
        now = timezone.now()
        job.status = PublicationJob.Status.SUCCESS
        job.external_message_id = external_id
        job.last_error = ""
        job.save(update_fields=["status", "external_message_id", "last_error", "updated_at"])

        loc_note = ""
        if (
            send_location is True
            and platform in (
                BotChannelConfig.Platform.TELEGRAM,
                BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL,
                BotChannelConfig.Platform.RUBIKA,
            )
            and getattr(prop, "location_selected", False)
            and getattr(prop, "public_latitude", None) is not None
            and getattr(prop, "public_longitude", None) is not None
            and hasattr(adapter, "send_location_pin")
        ):
            try:
                loc_msg_id = adapter.send_location_pin(
                    destination=target_dest,
                    latitude=round(float(prop.public_latitude), 2),
                    longitude=round(float(prop.public_longitude), 2),
                )
                loc_note = f"; location_msg_id={loc_msg_id}"
            except Exception as loc_exc:
                loc_note = f"; location_pin_warning={str(loc_exc)[:140]}"

        bot_cfg.last_published_at = now
        bot_cfg.last_successful_api_at = now
        bot_cfg.last_error_message = ""
        bot_cfg.last_report = f"انتشار موفق {prop.code} در مقصد {target_dest}"
        if bot_cfg.polling_active and bot_cfg.last_heartbeat_at:
            bot_cfg.connection_status = BotChannelConfig.ConnectionStatus.CONNECTED
        bot_cfg.save(
            update_fields=[
                "connection_status",
                "last_published_at",
                "last_successful_api_at",
                "last_error_message",
                "last_report",
                "updated_at",
            ]
        )

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="bots",
            actor_type="admin",
            actor_label=actor_label,
            action=f"انتشار آگهی {prop.code} در {platform}",
            details=f"destination={target_dest}; msg_id={external_id}{loc_note}",
        )
    except BotAdapterError as exc:
        now = timezone.now()
        if platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL:
            from .telethon_service import resolve_telethon_runtime_secrets, sanitize_telethon_error

            telethon_sec = resolve_telethon_runtime_secrets(
                getattr(bot_cfg, "telethon_config", None), central_platform
            )
            err_msg = sanitize_telethon_error(
                str(exc),
                api_id=telethon_sec.get("api_id", ""),
                api_hash=telethon_sec.get("api_hash", ""),
                bot_token=telethon_sec.get("bot_token", ""),
                session_string=telethon_sec.get("session_string", ""),
                phone_number=telethon_sec.get("phone_number", ""),
            )
        else:
            effective_token = str(
                resolve_bot_runtime_token(bot_cfg, central_platform).get("token")
                or central_platform.token_or_secret
            )
            err_msg = sanitize_bot_error_message(str(exc), effective_token)
        job.status = PublicationJob.Status.FAILED
        job.is_active_post = False
        job.retry_count += 1
        job.last_error = err_msg
        job.save(update_fields=["status", "is_active_post", "retry_count", "last_error", "updated_at"])

        bot_cfg.connection_status = BotChannelConfig.ConnectionStatus.ERROR
        bot_cfg.last_error_at = now
        bot_cfg.last_error_message = err_msg
        bot_cfg.last_report = err_msg
        bot_cfg.save(
            update_fields=[
                "connection_status",
                "last_error_at",
                "last_error_message",
                "last_report",
                "updated_at",
            ]
        )

        AuditLog.objects.create(
            level=AuditLog.Level.ERROR,
            module="bots",
            actor_type="system",
            actor_label=actor_label,
            action=f"خطا در انتشار ربات {platform} برای {prop.code}",
            details=err_msg,
        )
    return job


def delete_bot_posts_for_property(*, prop_id: Any, actor_label: str = "system") -> dict[str, int]:
    """
    Attempt platform message deletion for all previously published bot posts of a property.
    If platform does not support deletion (e.g. Rubika) or fails, record DELETE_FAILED honestly.
    """
    jobs = list(
        PublicationJob.objects.filter(
            property_id=prop_id,
            status__in=[PublicationJob.Status.SUCCESS, PublicationJob.Status.PENDING_DELETE],
        )
    )
    summary = {"deleted": 0, "delete_failed": 0, "skipped_no_msg_id": 0}
    for job in jobs:
        if not job.external_message_id:
            job.status = PublicationJob.Status.DELETED
            job.is_active_post = False
            job.save(update_fields=["status", "is_active_post", "updated_at"])
            summary["skipped_no_msg_id"] += 1
            continue

        adapter = get_adapter_for_platform(job.platform)
        try:
            adapter.delete_post(
                destination=job.destination,
                external_message_id=job.external_message_id,
            )
            job.status = PublicationJob.Status.DELETED
            job.is_active_post = False
            job.last_error = ""
            job.save(update_fields=["status", "is_active_post", "last_error", "updated_at"])
            summary["deleted"] += 1
        except (BotUnsupportedOperationError, BotAdapterError, Exception) as exc:
            job.status = PublicationJob.Status.DELETE_FAILED
            job.is_active_post = False
            job.last_error = str(exc)
            job.save(update_fields=["status", "is_active_post", "last_error", "updated_at"])
            summary["delete_failed"] += 1
            AuditLog.objects.create(
                level=AuditLog.Level.WARNING,
                module="bots",
                actor_type="system",
                actor_label=actor_label,
                action=f"عدم امکان حذف پیام ربات {job.platform} برای {job.property_code_snapshot}",
                details=f"job_id={job.id}; reason={exc}",
            )
    return summary


def build_add_to_channel_guide(
    *,
    platform: str,
    bot_username: str = "",
    add_to_channel_enabled: bool = True,
    telethon_auth_mode: str | None = None,
) -> dict[str, Any]:
    clean_uname = str(bot_username or "").strip().lstrip("@")
    is_user_session = (
        platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL
        and (telethon_auth_mode or "bot_token") == "user_session"
    )
    if platform == BotChannelConfig.Platform.RUBIKA:
        return {
            "enabled": bool(add_to_channel_enabled),
            "supports_direct_deep_link": False,
            "deep_link_url": "",
            "bot_username": f"@{clean_uname}" if clean_uname else "",
            "required_permissions": [
                "ارسال پیام در کانال (Send Message)",
                "دسترسی مدیریت پست ها در کانال روبیکا",
            ],
            "instructions": [
                "در کانال روبیکا وارد تنظیمات کانال > مدیران (Admins) شوید.",
                "ربات را با شناسه کاربری بالا به عنوان مدیر کانال اضافه و دسترسی ارسال پیام را فعال کنید.",
                "سپس شناسه کانال یا آدرس @username را در ربات (/add_channel) یا فرم زیر تایید کنید.",
            ],
        }

    supports_direct_deep_link = bool(not is_user_session and clean_uname)
    admin_rights = "post_messages+edit_messages+delete_messages"
    deep_link_url = (
        f"https://t.me/{clean_uname}?startchannel=true&admin={admin_rights}"
        if supports_direct_deep_link
        else ""
    )
    if is_user_session:
        instructions = [
            "حساب تلگرام مکمل (حالت نشست کاربری) را در کانال هدف عضو و به عنوان مدیر با دسترسی ارسال پیام تنظیم کنید.",
            "شناسه کانال (مثل @mychannel یا -100...) را در بخش بررسی و اتصال کانال ثبت نمایید.",
        ]
    else:
        instructions = [
            "روی دکمه «افزودن ربات به کانال تلگرام» کلیک کنید یا در تنظیمات کانال ربات را به عنوان Admin اضافه نمایید.",
            "دسترسی های ارسال پیام (Post)، ویرایش (Edit) و حذف (Delete) را برای ربات فعال کنید.",
            "پس از تایید تلگرام، کانال به صورت خودکار در فهرست کانال های متصل ثبت می شود (یا از طریق شناسه @username بررسی کنید).",
        ]
    return {
        "enabled": bool(add_to_channel_enabled),
        "supports_direct_deep_link": supports_direct_deep_link,
        "deep_link_url": deep_link_url,
        "bot_username": f"@{clean_uname}" if clean_uname else "",
        "required_permissions": [
            "ارسال پیام در کانال (Post Messages)",
            "ویرایش پیام ها (Edit Messages)",
            "حذف پیام ها (Delete Messages)",
        ],
        "instructions": instructions,
    }


def upsert_connected_channel(bot_cfg: BotChannelConfig, record: dict[str, Any]) -> dict[str, Any]:
    now_iso = timezone.now().isoformat()
    chat_id = str(record.get("chat_id") or "").strip()
    username = str(record.get("username") or "").strip()
    if username and not username.startswith("@"):
        username = f"@{username}"
    normalized: dict[str, Any] = {
        "chat_id": chat_id or username,
        "title": str(record.get("title") or chat_id or username or "کانال متصل").strip()[:160],
        "username": username[:120],
        "status": str(record.get("status") or "connected"),
        "permissions": dict(record.get("permissions") or {}),
        "last_verified_at": str(record.get("last_verified_at") or now_iso),
        "added_via": str(record.get("added_via") or "manual"),
        "error": str(record.get("error") or "")[:300],
    }
    existing = list(bot_cfg.connected_channels) if isinstance(bot_cfg.connected_channels, list) else []
    target_key = normalized["chat_id"].lower()
    target_uname = normalized["username"].lower()
    filtered = [
        item
        for item in existing
        if isinstance(item, dict)
        and str(item.get("chat_id") or "").strip().lower() != target_key
        and (
            not target_uname
            or str(item.get("username") or "").strip().lower() != target_uname
        )
    ]
    bot_cfg.connected_channels = [normalized, *filtered][:50]
    bot_cfg.save(update_fields=["connected_channels", "updated_at"])
    return normalized


def remove_connected_channel(bot_cfg: BotChannelConfig, channel_id: str) -> bool:
    target = str(channel_id or "").strip().lower()
    if not target:
        return False
    existing = list(bot_cfg.connected_channels) if isinstance(bot_cfg.connected_channels, list) else []
    kept = [
        item
        for item in existing
        if isinstance(item, dict)
        and str(item.get("chat_id") or "").strip().lower() != target
        and str(item.get("username") or "").strip().lower() != target
    ]
    if len(kept) == len(existing):
        return False
    bot_cfg.connected_channels = kept
    bot_cfg.save(update_fields=["connected_channels", "updated_at"])
    return True


def _sanitize_platform_bot_error(platform: str, bot_cfg: BotChannelConfig, exc: Exception) -> str:
    central_cfg = load_central_config()
    central_platform = getattr(central_cfg, platform, None)
    if platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL:
        from .telethon_service import resolve_telethon_runtime_secrets, sanitize_telethon_error

        telethon_sec = resolve_telethon_runtime_secrets(
            getattr(bot_cfg, "telethon_config", None), central_platform
        )
        return sanitize_telethon_error(
            str(exc),
            api_id=telethon_sec.get("api_id", ""),
            api_hash=telethon_sec.get("api_hash", ""),
            bot_token=telethon_sec.get("bot_token", ""),
            session_string=telethon_sec.get("session_string", ""),
            phone_number=telethon_sec.get("phone_number", ""),
        )
    effective_token = str(
        resolve_bot_runtime_token(bot_cfg, central_platform).get("token")
        or (central_platform.token_or_secret if central_platform else "")
    )
    return sanitize_bot_error_message(str(exc), effective_token)


def verify_and_save_bot_channel(
    *,
    platform: str,
    channel_ref: str,
    actor_label: str = "admin",
    set_as_destination: bool = False,
    added_via: str = "manual",
) -> dict[str, Any]:
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})

    bot_cfg, _ = BotChannelConfig.objects.get_or_create(
        platform=platform, defaults={"name": f"ربات {platform}"}
    )
    adapter = get_adapter_for_platform(platform)
    try:
        res = adapter.verify_channel_access(channel_ref)
    except BotAdapterError as exc:
        err_msg = _sanitize_platform_bot_error(platform, bot_cfg, exc)
        record = upsert_connected_channel(
            bot_cfg,
            {
                "chat_id": str(channel_ref).strip(),
                "title": str(channel_ref).strip(),
                "username": str(channel_ref).strip() if str(channel_ref).strip().startswith("@") else "",
                "status": "error",
                "permissions": {},
                "added_via": added_via,
                "error": err_msg,
            },
        )
        return {"ok": False, "channel": record, "error": err_msg, "bot": bot_cfg}

    record = upsert_connected_channel(
        bot_cfg,
        {
            **res,
            "added_via": added_via,
            "last_verified_at": timezone.now().isoformat(),
        },
    )
    ok = record["status"] == "connected"
    if ok and (set_as_destination or not str(bot_cfg.destination or "").strip()):
        bot_cfg.destination = record.get("username") or record["chat_id"]
        bot_cfg.save(update_fields=["destination", "updated_at"])

    AuditLog.objects.create(
        level=AuditLog.Level.INFO if ok else AuditLog.Level.WARNING,
        module="bots",
        actor_type="admin" if added_via == "manual" else "system",
        actor_label=actor_label,
        action=f"بررسی و اتصال کانال برای ربات {platform}",
        details=f"channel={record['chat_id']}; status={record['status']}; set_dest={set_as_destination}",
    )
    return {
        "ok": ok,
        "channel": record,
        "error": str(record.get("error") or ""),
        "bot": bot_cfg,
    }


def select_bot_primary_destination(
    *,
    platform: str,
    chat_id: str,
    actor_label: str = "admin",
) -> BotChannelConfig:
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})
    bot_cfg, _ = BotChannelConfig.objects.get_or_create(
        platform=platform, defaults={"name": f"ربات {platform}"}
    )
    target = str(chat_id or "").strip()
    if not target:
        raise ValidationError({"chat_id": "شناسه کانال معتبر نیست."})
    matched = None
    for item in bot_cfg.connected_channels or []:
        if isinstance(item, dict) and (
            str(item.get("chat_id") or "").strip().lower() == target.lower()
            or str(item.get("username") or "").strip().lower() == target.lower()
        ):
            matched = item
            break
    if matched and matched.get("status") != "connected":
        raise ValidationError({"chat_id": "این کانال هنوز وضعیت متصل و آماده انتشار ندارد."})

    effective_dest = (matched.get("username") or matched.get("chat_id")) if matched else target
    bot_cfg.destination = str(effective_dest).strip()
    bot_cfg.save(update_fields=["destination", "updated_at"])
    AuditLog.objects.create(
        level=AuditLog.Level.INFO,
        module="bots",
        actor_type="admin",
        actor_label=actor_label,
        action=f"تنظیم کانال مقصد اصلی ربات {platform}",
        details=f"destination={bot_cfg.destination}",
    )
    return bot_cfg


def handle_telegram_my_chat_member(*, platform: str, event: dict[str, Any]) -> dict[str, Any]:
    chat_id = str(event.get("chat_id") or "").strip()
    sender_id = str(event.get("sender_id") or "").strip()
    title = str(event.get("chat_title") or chat_id or "کانال تلگرام").strip()
    username = str(event.get("chat_username") or "").strip()
    new_status = str(event.get("new_status") or "").strip().lower()

    if not chat_id:
        return {"handled": False, "notify_chat_id": "", "message": ""}

    bot_cfg, _ = BotChannelConfig.objects.get_or_create(
        platform=platform, defaults={"name": f"ربات {platform}"}
    )
    is_admin = new_status in {"administrator", "creator"}
    is_removed = new_status in {"left", "kicked", "restricted"}
    can_post = bool(
        new_status == "creator"
        or (is_admin and (event.get("can_post_messages") is not False))
    )
    permissions = {
        "canPostMessages": can_post,
        "canEditMessages": bool(new_status == "creator" or event.get("can_edit_messages")),
        "canDeleteMessages": bool(new_status == "creator" or event.get("can_delete_messages")),
        "canManageChat": bool(new_status == "creator" or event.get("can_manage_chat")),
    }
    if is_removed:
        status_val = "removed"
        err_msg = "ربات از این کانال حذف شده یا دسترسی مدیریتی آن برداشته شد."
    elif not is_admin:
        status_val = "missing_permissions"
        err_msg = "ربات عضو کانال است اما هنوز به عنوان مدیر (Admin) تنظیم نشده است."
    elif not can_post:
        status_val = "missing_permissions"
        err_msg = "دسترسی ارسال پیام (Post Messages) در کانال برای ربات فعال نیست."
    else:
        status_val = "connected"
        err_msg = ""

    record = upsert_connected_channel(
        bot_cfg,
        {
            "chat_id": chat_id,
            "title": title,
            "username": username,
            "status": status_val,
            "permissions": permissions,
            "added_via": "bot_invite",
            "error": err_msg,
        },
    )

    AuditLog.objects.create(
        level=AuditLog.Level.INFO if status_val == "connected" else AuditLog.Level.WARNING,
        module="bots",
        actor_type="system",
        actor_label=f"bot_invite:{sender_id or 'telegram'}",
        action=f"تغییر وضعیت عضویت ربات {platform} در کانال {title}",
        details=f"chat_id={chat_id}; new_status={new_status}; recorded_status={status_val}",
    )

    if status_val == "connected":
        msg = (
            f"کانال «{record['title']}» ({record.get('username') or record['chat_id']}) با موفقیت به ربات متصل شد.\n"
            "برای تنظیم این کانال به عنوان مقصد اصلی انتشار، از پنل مدیریت املاک کاشانه بخش ارتباطات اقدام کنید."
        )
    elif status_val == "missing_permissions":
        msg = (
            f"ربات به «{record['title']}» اضافه شد، اما دسترسی مدیر/ارسال پیام (Post Messages) کامل نیست.\n"
            f"جزئیات: {err_msg}"
        )
    else:
        msg = f"عضویت ربات در کانال «{record['title']}» لغو یا محدود شد."

    notify_chat_id = sender_id if sender_id and not sender_id.startswith("-") else ""
    return {
        "handled": True,
        "notify_chat_id": notify_chat_id,
        "message": msg,
        "channel": record,
    }


def get_allowed_admin_ids_for_platform(platform: str, bot_cfg: BotChannelConfig | None = None) -> set[str]:
    cfg_obj = bot_cfg or BotChannelConfig.objects.filter(platform=platform).first()
    central_cfg = load_central_config()
    central_platform = getattr(central_cfg, platform, None)

    allowed_admins = {str(x).strip() for x in (cfg_obj.allowed_admin_ids if cfg_obj else []) if str(x).strip()}
    if central_platform:
        allowed_admins.update(str(x).strip() for x in central_platform.admin_ids if str(x).strip())
    return allowed_admins


def is_command_enabled_for_bot(bot_cfg: BotChannelConfig | None, cmd: str) -> bool:
    if cmd in {"/add_channel", "/add_channel_manual", "/connect_channel"}:
        return bool(getattr(bot_cfg, "add_to_channel_enabled", True)) if bot_cfg else True
    if cmd in {"/start", "/help", "/menu", "/admin_status", "/admin_pending", "/invalid_callback"}:
        return True
    effective_cmd = "/sale" if cmd == "/sale_menu" else ("/rent" if cmd == "/rent_menu" else ("/search" if cmd == "/categories" else cmd))
    if not bot_cfg or not isinstance(bot_cfg.commands_config, list):
        return True
    for item in bot_cfg.commands_config:
        if isinstance(item, dict) and str(item.get("command") or "").strip().lower() == effective_cmd:
            return bool(item.get("enabled", True))
    return True


def execute_bot_menu_command(
    *, platform: str, sender_id: str, command: str, query_text: str = ""
) -> dict[str, Any]:
    """
    Read-only bot command handler + guided channel connection flow:
    - Handles /start, /help, /latest, /sale, /sale_menu, /rent, /rent_menu, /categories, /search, /contact, /about, /add_channel.
    - Customer commands strictly read active public listings & public contact info (ZERO lead saving / AI chat).
    - Admin commands allowed ONLY if sender_id is in allowed_admin_ids / TELEGRAM_ADMIN_IDS / RUBIKA_ADMIN_IDS.
    """
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})

    raw_cmd = (command or "/latest").strip().split()[0].lower()
    if "@" in raw_cmd and raw_cmd.startswith("/"):
        raw_cmd = raw_cmd.split("@", 1)[0]
    cmd = raw_cmd

    bot_cfg = BotChannelConfig.objects.filter(platform=platform).first()
    central_cfg = load_central_config()
    central_platform = getattr(central_cfg, platform, None)

    allowed_admins = get_allowed_admin_ids_for_platform(platform, bot_cfg)
    is_admin = str(sender_id).strip() in allowed_admins
    add_to_channel_enabled = bool(getattr(bot_cfg, "add_to_channel_enabled", True)) if bot_cfg else True

    if cmd.startswith("/admin"):
        if not is_admin:
            return {
                "authorized": False,
                "command": cmd,
                "add_to_channel_enabled": add_to_channel_enabled,
                "message": "شناسه شما مجوز دسترسی به منوی مدیریت ربات را ندارد.",
            }
        if cmd == "/admin_pending":
            pending_count = Property.objects.filter(
                Q(status=Property.Status.PENDING_DELETION) | Q(is_deleted=True)
            ).count()
            return {
                "authorized": True,
                "command": cmd,
                "menu": ADMIN_BOT_MENU,
                "add_to_channel_enabled": add_to_channel_enabled,
                "pending_deletion_count": pending_count,
                "message": f"تعداد آگهی های در انتظار حذف: {pending_count}",
            }
        active_count = Property.objects.filter(status=Property.Status.ACTIVE, is_deleted=False).count()
        effective_ttl = max(
            central_cfg.bot_heartbeat_ttl_seconds,
            central_cfg.bot_long_poll_timeout_seconds * 2 + 15,
        )
        eval_info = (
            evaluate_config_model(bot_cfg, central_platform, effective_ttl)
            if bot_cfg and central_platform
            else {"connection_status": "disconnected", "status_reason": "", "token_configured": False}
        )
        token_ok = bool(eval_info.get("token_configured"))
        return {
            "authorized": True,
            "command": cmd,
            "menu": ADMIN_BOT_MENU,
            "add_to_channel_enabled": add_to_channel_enabled,
            "active_properties": active_count,
            "token_configured": token_ok,
            "connection_status": eval_info["connection_status"],
            "message": (
                f"وضعیت سرویس ربات: {eval_info['connection_status']}\n"
                f"تعداد املاک فعال: {active_count}\n"
                f"تنظیم اعتبارنامه: {'بله' if token_ok else 'خیر'}"
            ),
        }

    if cmd == "/invalid_callback":
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "add_to_channel_enabled": add_to_channel_enabled,
            "invalid_callback": True,
            "message": (
                "دکمه انتخاب شده نامعتبر یا منقضی شده است.\n"
                "لطفا یکی از گزینه های منوی اصلی زیر را انتخاب کنید."
            ),
        }

    if not is_command_enabled_for_bot(bot_cfg, cmd):
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "add_to_channel_enabled": add_to_channel_enabled,
            "disabled": True,
            "message": (
                "قابلیت «افزودن به کانال» در تنظیمات پنل مدیریت برای این ربات غیرفعال است."
                if cmd in {"/add_channel", "/add_channel_manual", "/connect_channel"}
                else "این دستور در تنظیمات پنل مدیریت ربات به صورت موقت غیرفعال شده است."
            ),
        }

    if cmd in {"/add_channel", "/add_channel_manual", "/connect_channel"}:
        telethon_auth_mode = None
        if platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL and bot_cfg is not None:
            t_cfg = getattr(bot_cfg, "telethon_config", None)
            telethon_auth_mode = getattr(t_cfg, "auth_mode", None) or "bot_token"
        guide = build_add_to_channel_guide(
            platform=platform,
            bot_username=bot_cfg.bot_username if bot_cfg else "",
            add_to_channel_enabled=add_to_channel_enabled,
            telethon_auth_mode=telethon_auth_mode,
        )
        q_clean = query_text.strip()
        if cmd == "/connect_channel" and q_clean:
            if allowed_admins and not is_admin:
                return {
                    "command": cmd,
                    "menu": CUSTOMER_BOT_MENU,
                    "is_admin": is_admin,
                    "add_to_channel_enabled": add_to_channel_enabled,
                    "channel_guide": guide,
                    "message": "فقط مدیران مجاز ربات می توانند کانال جدید را به صورت دستی ثبت کنند.",
                }
            res = verify_and_save_bot_channel(
                platform=platform,
                channel_ref=q_clean,
                actor_label=f"bot_user:{sender_id}",
                set_as_destination=False,
                added_via="bot_command",
            )
            ch = res["channel"]
            if res["ok"]:
                msg = (
                    f"کانال «{ch['title']}» ({ch.get('username') or ch['chat_id']}) با موفقیت بررسی و متصل شد.\n"
                    "می توانید از پنل مدیریت املاک کاشانه این کانال را به عنوان مقصد اصلی انتخاب کنید."
                )
            else:
                msg = (
                    f"عدم تایید کامل کانال «{ch['title']}»:\n{res['error']}\n\n"
                    "لطفا ربات را با دسترسی ارسال پیام به عنوان مدیر کانال تنظیم کرده و دوباره امتحان کنید."
                )
            return {
                "command": cmd,
                "menu": CUSTOMER_BOT_MENU,
                "is_admin": is_admin,
                "add_to_channel_enabled": add_to_channel_enabled,
                "channel_guide": guide,
                "channel_verified": res["ok"],
                "channel": ch,
                "message": msg,
            }

        perms_lines = "\n".join(f"- {p}" for p in guide["required_permissions"])
        steps_lines = "\n".join(f"{idx + 1}. {s}" for idx, s in enumerate(guide["instructions"]))
        if cmd == "/add_channel_manual" or not guide["supports_direct_deep_link"]:
            msg = (
                "راهنمای اتصال کانال به ربات:\n\n"
                f"دسترسی های لازم برای ربات:\n{perms_lines}\n\n"
                f"مراحل اتصال:\n{steps_lines}\n\n"
                "اکنون نام کاربری یا شناسه کانال (مثال: @mychannel یا -1001234567890) را ارسال کنید تا بررسی و ثبت شود:"
            )
            return {
                "command": cmd,
                "menu": CUSTOMER_BOT_MENU,
                "is_admin": is_admin,
                "add_to_channel_enabled": add_to_channel_enabled,
                "awaiting_channel_ref": True,
                "channel_guide": guide,
                "message": msg,
            }

        msg = (
            "افزودن ربات به کانال:\n\n"
            f"دسترسی های مورد نیاز:\n{perms_lines}\n\n"
            f"مراحل:\n{steps_lines}\n\n"
            "از دکمه زیر برای افزودن مستقیم در تلگرام استفاده کنید یا شناسه کانال را به صورت دستی وارد نمایید:"
        )
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "add_to_channel_enabled": add_to_channel_enabled,
            "channel_guide": guide,
            "message": msg,
        }

    if cmd in {"/start", "/help", "/menu"}:
        s = SiteSettings.objects.filter(singleton_key="default").first()
        brand_name = s.brand_name if s else central_cfg.brand_name
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "welcome": True,
            "is_admin": is_admin,
            "add_to_channel_enabled": add_to_channel_enabled,
            "message": format_welcome_message(
                brand_name=brand_name,
                public_site_url=central_cfg.public_site_url,
                is_admin=is_admin,
            ),
        }

    if cmd == "/sale_menu":
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "submenu": "sale_menu",
            "is_admin": is_admin,
            "message": "بخش فایل های فروش و خرید:\nلطفا نوع ملک یا فیلتر مورد نظر خود را از دکمه های زیر انتخاب کنید:",
        }

    if cmd == "/rent_menu":
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "submenu": "rent_menu",
            "is_admin": is_admin,
            "message": "بخش فایل های رهن و اجاره:\nلطفا گزینه مورد نظر خود را از دکمه های زیر انتخاب کنید:",
        }

    if cmd == "/categories":
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "submenu": "categories",
            "is_admin": is_admin,
            "message": "دسته بندی املاک فعال:\nبرای مشاهده فایل های هر نوع ملک روی دکمه مربوطه کلیک کنید:",
        }

    if cmd == "/contact":
        s = SiteSettings.objects.filter(singleton_key="default").first()
        contact_data = {
            "brand_name": s.brand_name if s else central_cfg.brand_name,
            "main_phone": s.main_phone if s else central_cfg.office_main_phone,
            "support_phone": s.support_phone if s else central_cfg.office_support_phone,
            "office_address": s.office_address if s else central_cfg.office_address,
            "working_hours": s.working_hours if s else central_cfg.office_working_hours,
        }
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "contact": contact_data,
            "message": format_contact_message(contact_data),
        }

    if cmd == "/about":
        h = HomepageConfig.objects.filter(singleton_key="default").first()
        about_data = {
            "heading": h.about_heading if h else "درباره املاک کاشانه",
            "summary": h.about_summary if h else "",
        }
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "about": about_data,
            "message": format_about_message(about_data),
        }

    if cmd == "/search" and not query_text.strip():
        return {
            "command": cmd,
            "menu": CUSTOMER_BOT_MENU,
            "is_admin": is_admin,
            "needs_query": True,
            "count": 0,
            "items": [],
            "message": (
                "حالت جستجوی ملک فعال شد.\n"
                "اکنون نام محله، نوع ملک یا کد فایل (مثلا: ولیعصر یا APT-1001) را ارسال کنید، "
                "یا از دکمه های سریع زیر استفاده کنید:"
            ),
        }

    qs = (
        Property.objects.filter(
            status=Property.Status.ACTIVE,
            is_deleted=False,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
        .order_by("-created_at")
    )
    from .command_handler import normalize_persian_text

    q = normalize_persian_text(query_text)
    if cmd == "/detail":
        if not q:
            return {
                "command": cmd,
                "menu": CUSTOMER_BOT_MENU,
                "is_admin": is_admin,
                "count": 0,
                "items": [],
                "message": "لطفا کد ملک را وارد کنید (مثال: /detail APT-1001).",
            }
        qs = qs.filter(Q(code__iexact=q) | Q(slug__iexact=q))
    elif cmd == "/sale":
        if q == "پیش فروش":
            qs = qs.filter(deal_type="presale")
        else:
            qs = qs.filter(deal_type__in=["sale", "presale"])
            if q:
                qs = qs.filter(
                    Q(title__icontains=q)
                    | Q(code__icontains=q)
                    | Q(district__name__icontains=q)
                    | Q(city__name__icontains=q)
                    | Q(public_location_label__icontains=q)
                    | Q(category__title_fa__icontains=q)
                )
    elif cmd == "/rent":
        if q == "رهن":
            qs = qs.filter(deal_type="mortgage")
        else:
            qs = qs.filter(deal_type__in=["rent", "mortgage"])
            if q:
                qs = qs.filter(
                    Q(title__icontains=q)
                    | Q(code__icontains=q)
                    | Q(district__name__icontains=q)
                    | Q(city__name__icontains=q)
                    | Q(public_location_label__icontains=q)
                    | Q(category__title_fa__icontains=q)
                )
    elif cmd == "/search" and q:
        qs = qs.filter(
            Q(title__icontains=q)
            | Q(code__icontains=q)
            | Q(district__name__icontains=q)
            | Q(city__name__icontains=q)
            | Q(public_location_label__icontains=q)
            | Q(category__title_fa__icontains=q)
        )

    from apps.cms_settings.ad_templates_services import _property_model_to_ad_dict

    items = [_property_model_to_ad_dict(obj) for obj in qs[:5]]
    formatted = [
        format_property_caption(
            platform=platform,
            property_data=item,
            include_price=bot_cfg.include_price_in_caption if bot_cfg else True,
            public_site_url=central_cfg.public_site_url,
        )
        for item in items
    ]
    return {
        "command": cmd,
        "menu": CUSTOMER_BOT_MENU,
        "is_admin": is_admin,
        "count": len(items),
        "items": formatted,
    }


def check_bot_platform_connection(*, platform: str, actor_label: str = "admin") -> dict[str, Any]:
    """
    Execute a live platform API check (getMe), update last_successful_api_at or error fields,
    and evaluate HONEST runtime connection status (API ok without active listener -> disconnected).
    """
    if platform not in PLATFORM_CAPABILITIES:
        raise ValidationError({"platform": "پلتفرم ربات نامعتبر است."})

    bot_cfg, _ = BotChannelConfig.objects.get_or_create(
        platform=platform, defaults={"name": f"ربات {platform}"}
    )
    central_cfg = load_central_config()
    central_platform = getattr(central_cfg, platform)
    adapter = get_adapter_for_platform(platform)
    now = timezone.now()

    api_reachable = False
    bot_info: dict[str, Any] = {}
    error_message = ""

    try:
        bot_info = adapter.check_connection()
        api_reachable = True
        bot_cfg.last_successful_api_at = now
        bot_cfg.last_error_message = ""
        if bot_info.get("username"):
            bot_cfg.bot_username = str(bot_info["username"])[:120]
        bot_cfg.last_report = (
            f"بررسی مستقیم API موفق بود ({bot_cfg.bot_username or platform})."
        )
    except BotAdapterError as exc:
        if platform == BotChannelConfig.Platform.TELEGRAM_SUPPLEMENTAL:
            from .telethon_service import resolve_telethon_runtime_secrets, sanitize_telethon_error

            telethon_sec = resolve_telethon_runtime_secrets(
                getattr(bot_cfg, "telethon_config", None), central_platform
            )
            error_message = sanitize_telethon_error(
                str(exc),
                api_id=telethon_sec.get("api_id", ""),
                api_hash=telethon_sec.get("api_hash", ""),
                bot_token=telethon_sec.get("bot_token", ""),
                session_string=telethon_sec.get("session_string", ""),
                phone_number=telethon_sec.get("phone_number", ""),
            )
        else:
            effective_token = str(
                resolve_bot_runtime_token(bot_cfg, central_platform).get("token")
                or central_platform.token_or_secret
            )
            error_message = sanitize_bot_error_message(str(exc), effective_token)
        bot_cfg.connection_status = BotChannelConfig.ConnectionStatus.ERROR
        bot_cfg.last_error_at = now
        bot_cfg.last_error_message = error_message
        bot_cfg.last_report = error_message

    effective_ttl = max(
        central_cfg.bot_heartbeat_ttl_seconds,
        central_cfg.bot_long_poll_timeout_seconds * 2 + 15,
    )
    evaluated = evaluate_config_model(
        bot_cfg, central_platform, effective_ttl
    )
    bot_cfg.connection_status = evaluated["connection_status"]
    bot_cfg.save(
        update_fields=[
            "connection_status",
            "bot_username",
            "last_successful_api_at",
            "last_error_at",
            "last_error_message",
            "last_report",
            "updated_at",
        ]
    )

    AuditLog.objects.create(
        level=AuditLog.Level.INFO if api_reachable else AuditLog.Level.WARNING,
        module="bots",
        actor_type="admin",
        actor_label=actor_label,
        action=f"بررسی وضعیت اتصال ربات {platform}",
        details=f"api_reachable={api_reachable}; effective_status={evaluated['connection_status']}",
    )

    return {
        "platform": platform,
        "api_reachable": api_reachable,
        "listener_active": evaluated["listener_active"],
        "connection_status": evaluated["connection_status"],
        "status_reason": evaluated["status_reason"],
        "bot_username": bot_cfg.bot_username,
        "webhook_url": bot_info.get("webhook_url", ""),
        "error": error_message,
        "checked_at": now.isoformat(),
    }
