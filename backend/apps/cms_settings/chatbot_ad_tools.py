"""RBAC-enforced Chatbot Ad Template tools, draft lifecycle, and explicit-confirm bot publishing for Django."""
from __future__ import annotations

import copy
from typing import Any

from apps.accounts.models import AdminUser
from apps.accounts.permissions import has_admin_permission
from apps.bots.templates import ConfidentialLeakDetectedError, assert_no_confidential_leak
from apps.properties.models import Property, PropertyConfidential

from .ad_templates_services import (
    _property_model_to_ad_dict,
    create_ad_template,
    delete_ad_template,
    list_ad_templates,
    record_ad_template_audit,
    render_property_with_central_template,
    serialize_chatbot_ad_draft,
    update_ad_template,
)
from .models import AdTemplate, ChatbotAdDraft


def resolve_chatbot_actor_permissions(*, user_scope: str, user_id: Any) -> dict[str, Any]:
    is_admin = False
    is_primary = False
    perms: list[str] = []
    if user_scope == "admin" and user_id:
        acc = AdminUser.objects.filter(id=user_id, is_active=True).first()
        if acc:
            is_admin = True
            is_primary = acc.role == AdminUser.Role.SUPER_ADMIN
            perms = list(acc.permissions or [])
    can_manage_templates = bool(
        is_admin and (is_primary or has_admin_permission_from_flags(is_primary, perms, "ad_templates"))
    )
    can_publish_bots = bool(
        is_admin
        and (
            is_primary
            or (
                has_admin_permission_from_flags(is_primary, perms, "bots")
                and has_admin_permission_from_flags(is_primary, perms, "properties")
            )
        )
    )
    return {
        "is_admin": is_admin,
        "is_primary_admin": is_primary,
        "permissions": perms,
        "can_manage_templates": can_manage_templates,
        "can_publish_bots": can_publish_bots,
    }


def has_admin_permission_from_flags(is_primary: bool, perms: list[str], key: str) -> bool:
    if is_primary:
        return True
    return key in perms


def build_django_chatbot_ad_prompt_section(*, user_scope: str, user_id: Any) -> str:
    actor = resolve_chatbot_actor_permissions(user_scope=user_scope, user_id=user_id)
    templates = list_ad_templates(include_inactive=False)
    lines = [
        f"- key={t['key']} | نام={t['name']} | دسته={t.get('category_slug') or 'همه'} | معامله={t.get('deal_type')} | پیش فرض={'بله' if t.get('is_default') else 'خیر'}"
        for t in templates
    ]
    return "\n".join(
        [
            "قالب های رسمی آگهی متصل به پایگاه داده مرکزی:",
            *lines,
            f"مجوز ایجاد/ویرایش قالب آگهی: {'دارد' if actor['can_manage_templates'] else 'ندارد'}",
            f"مجوز انتشار آگهی در تلگرام و روبیکا: {'دارد (فقط با تایید صریح کاربر)' if actor['can_publish_bots'] else 'ندارد'}",
            "قوانین الزامی: برای تولید متن آگهی از ابزار generate_property_ad_draft استفاده کنید و هرگز بدون درخواست و تایید صریح مدیر منتشر نکنید.\n"
            "تمام مشخصات عمومی ملک (نوع ملک، آپارتمان، حیاط، باغ و ویلا، متراژ، طبقه، کد ملک، محله، قیمت و اطلاعات تماس دفتر) داده های عمومی آگهی هستند و نباید به اشتباه اطلاعات خصوصی تلقی شوند.",
        ]
    )


CHATBOT_AD_TOOL_DECLARATIONS: list[dict[str, Any]] = [
    {
        "name": "list_ad_templates",
        "description": "نمایش لیست قالب های آگهی در سامانه مرکزی",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "include_inactive": {"type": "BOOLEAN"},
            },
        },
    },
    {
        "name": "create_ad_template",
        "description": "ایجاد قالب آگهی جدید در سامانه مرکزی (فقط مدیر دارای مجوز ad_templates)",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "name": {"type": "STRING"},
                "category_slug": {"type": "STRING"},
                "deal_type": {"type": "STRING"},
                "header_text": {"type": "STRING"},
                "footer_text": {"type": "STRING"},
                "is_default": {"type": "BOOLEAN"},
                "field_keys": {"type": "ARRAY", "items": {"type": "STRING"}},
            },
            "required": ["name", "category_slug", "deal_type"],
        },
    },
    {
        "name": "update_ad_template",
        "description": "ویرایش نام، فیلدها یا وضعیت قالب آگهی موجود (فقط مدیر دارای مجوز ad_templates)",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "template_key_or_id": {"type": "STRING"},
                "name": {"type": "STRING"},
                "header_text": {"type": "STRING"},
                "footer_text": {"type": "STRING"},
                "is_active": {"type": "BOOLEAN"},
                "is_default": {"type": "BOOLEAN"},
                "add_field_key": {"type": "STRING"},
                "add_field_label": {"type": "STRING"},
                "disable_field_key": {"type": "STRING"},
                "enable_field_key": {"type": "STRING"},
                "rename_field_key": {"type": "STRING"},
                "rename_field_label": {"type": "STRING"},
            },
            "required": ["template_key_or_id"],
        },
    },
    {
        "name": "delete_ad_template",
        "description": "حذف قالب آگهی سفارشی (قالب های پایه سیستم قابل حذف نیستند)",
        "parameters": {
            "type": "OBJECT",
            "properties": {"template_key_or_id": {"type": "STRING"}},
            "required": ["template_key_or_id"],
        },
    },
    {
        "name": "generate_property_ad_draft",
        "description": "تولید پیش نویس آگهی با قالب مرکزی بر اساس کد ملک یا مشخصات ملک (بدون انتشار خودکار)",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "property_code": {"type": "STRING"},
                "template_key": {"type": "STRING"},
                "category_slug": {"type": "STRING"},
                "deal_type": {"type": "STRING"},
                "title": {"type": "STRING"},
                "city": {"type": "STRING"},
                "district": {"type": "STRING"},
                "area": {"type": "NUMBER"},
                "bedrooms": {"type": "NUMBER"},
                "bathrooms": {"type": "NUMBER"},
                "total_floors": {"type": "NUMBER"},
                "year_built": {"type": "NUMBER"},
                "has_elevator": {"type": "BOOLEAN"},
                "has_parking": {"type": "BOOLEAN"},
                "car_accessible_alley": {"type": "BOOLEAN"},
                "habitable": {"type": "BOOLEAN"},
                "has_villa": {"type": "BOOLEAN"},
                "fruit_garden": {"type": "BOOLEAN"},
                "plantable_land": {"type": "BOOLEAN"},
                "water_channels_count": {"type": "NUMBER"},
                "utilities": {"type": "STRING"},
                "document_type": {"type": "STRING"},
                "price": {"type": "NUMBER"},
                "deposit": {"type": "NUMBER"},
                "monthly_rent": {"type": "NUMBER"},
                "full_mortgage": {"type": "NUMBER"},
                "description": {"type": "STRING"},
                "is_kolangi": {"type": "BOOLEAN"},
            },
        },
    },
    {
        "name": "revise_ad_draft",
        "description": "ویرایش و ذخیره متن پیش نویس آگهی در گفتگو",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "draft_id": {"type": "STRING"},
                "edited_text": {"type": "STRING"},
            },
            "required": ["edited_text"],
        },
    },
    {
        "name": "publish_ad_draft_to_bot",
        "description": "انتشار پیش نویس آگهی در تلگرام یا روبیکا فقط با تایید صریح کاربر و مجوز مدیر",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "platform": {"type": "STRING"},
                "draft_id": {"type": "STRING"},
                "confirm": {"type": "BOOLEAN"},
            },
            "required": ["platform", "confirm"],
        },
    },
]


def _has_explicit_publish_intent(message_text: str, platform: str) -> bool:
    clean = (message_text or "").lower()
    has_verb = any(
        w in clean
        for w in ("تایید", "منتشر کن", "انتشار بده", "بفرست", "ارسال کن", "پخش کن", "بله منتشر")
    )
    if not has_verb:
        return False
    if platform == "telegram":
        return "تلگرام" in clean or "telegram" in clean or "کانال" in clean
    if platform == "rubika":
        return "روبیکا" in clean or "rubika" in clean or "کانال" in clean
    return False


def execute_django_chatbot_ad_tool(
    *,
    tool_name: str,
    args: dict[str, Any],
    user_scope: str,
    user_id: Any,
    actor_label: str,
    conversation_id: Any,
    latest_user_message: str,
) -> tuple[dict[str, Any], ChatbotAdDraft | None]:
    actor = resolve_chatbot_actor_permissions(user_scope=user_scope, user_id=user_id)

    if tool_name == "list_ad_templates":
        include_inactive = bool(args.get("include_inactive", False))
        templates = list_ad_templates(include_inactive=include_inactive)
        summary = [
            {
                "id": t["id"],
                "key": t["key"],
                "name": t["name"],
                "category_slug": t["category_slug"],
                "deal_type": t["deal_type"],
                "is_active": t["is_active"],
                "is_default": t["is_default"],
                "is_system_core": t["is_system_core"],
                "fields": [f["field_key"] for f in (t.get("fields_config") or []) if f.get("enabled", True)],
            }
            for t in templates
        ]
        return {"ok": True, "count": len(summary), "templates": summary}, None

    if tool_name == "create_ad_template":
        if not actor["can_manage_templates"]:
            record_ad_template_audit(
                action="permission_denied",
                source="chatbot",
                actor_type=user_scope,
                actor_label=actor_label,
                details="تلاش غیرمجاز برای ایجاد قالب آگهی از چت بات",
                template_name=str(args.get("name") or ""),
            )
            return {
                "ok": False,
                "permission_denied": True,
                "detail": "شما مجوز ایجاد یا تغییر قالب های آگهی را ندارید.",
            }, None

        field_keys = args.get("field_keys")
        if not isinstance(field_keys, list) or not field_keys:
            field_keys = ["code", "location", "area", "price", "description", "office_address", "contact_links"]
        fields_cfg = [
            {
                "field_key": str(fk),
                "label": str(fk),
                "enabled": True,
                "show_label": str(fk) not in {"contact_links", "divider"},
                "deal_scope": (
                    "sale_only"
                    if str(fk) == "price"
                    else ("rent_only" if str(fk) in {"deposit", "monthly_rent"} else ("mortgage_only" if str(fk) == "full_mortgage" else "all"))
                ),
            }
            for fk in field_keys
        ]
        try:
            created = create_ad_template(
                payload={
                    "name": args.get("name"),
                    "category_slug": args.get("category_slug") or "",
                    "deal_type": args.get("deal_type") or "sale_presale",
                    "header_text": args.get("header_text") or f"{args.get('name')} | املاک کاشانه",
                    "footer_text": args.get("footer_text") or "",
                    "is_default": bool(args.get("is_default", False)),
                    "fields_config": fields_cfg,
                },
                actor_label=actor_label,
                source="chatbot",
            )
            return {"ok": True, "template": created}, None
        except ValueError as exc:
            return {"ok": False, "detail": str(exc)}, None

    if tool_name == "update_ad_template":
        if not actor["can_manage_templates"]:
            record_ad_template_audit(
                action="permission_denied",
                source="chatbot",
                actor_type=user_scope,
                actor_label=actor_label,
                details="تلاش غیرمجاز برای ویرایش قالب آگهی از چت بات",
                template_key=str(args.get("template_key_or_id") or ""),
            )
            return {
                "ok": False,
                "permission_denied": True,
                "detail": "شما مجوز ویرایش قالب های آگهی را ندارید.",
            }, None

        ref = str(args.get("template_key_or_id") or "").strip()
        obj = AdTemplate.objects.filter(key=ref, is_deleted=False).first() or AdTemplate.objects.filter(id=ref, is_deleted=False).first()
        if not obj:
            return {"ok": False, "detail": "قالب مورد نظر یافت نشد."}, None

        fields = copy.deepcopy(obj.fields_config or [])
        if args.get("disable_field_key"):
            for f in fields:
                if f.get("field_key") == args["disable_field_key"]:
                    f["enabled"] = False
        if args.get("enable_field_key"):
            for f in fields:
                if f.get("field_key") == args["enable_field_key"]:
                    f["enabled"] = True
        if args.get("rename_field_key") and args.get("rename_field_label"):
            for f in fields:
                if f.get("field_key") == args["rename_field_key"]:
                    f["label"] = str(args["rename_field_label"]).strip()
        if args.get("add_field_key"):
            fk = str(args["add_field_key"]).strip()
            existing = next((f for f in fields if f.get("field_key") == fk), None)
            if existing:
                existing["enabled"] = True
                if args.get("add_field_label"):
                    existing["label"] = str(args["add_field_label"]).strip()
            else:
                fields.append(
                    {
                        "field_key": fk,
                        "label": str(args.get("add_field_label") or fk).strip(),
                        "enabled": True,
                        "show_label": fk not in {"contact_links", "divider"},
                    }
                )

        patch_payload: dict[str, Any] = {"fields_config": fields}
        for k in ("name", "header_text", "footer_text", "is_active", "is_default"):
            if k in args and args[k] is not None:
                patch_payload[k] = args[k]

        try:
            updated = update_ad_template(
                template_id_or_key=str(obj.id),
                payload=patch_payload,
                actor_label=actor_label,
                source="chatbot",
            )
            return {"ok": True, "template": updated}, None
        except ValueError as exc:
            return {"ok": False, "detail": str(exc)}, None

    if tool_name == "delete_ad_template":
        if not actor["can_manage_templates"]:
            return {
                "ok": False,
                "permission_denied": True,
                "detail": "شما مجوز حذف قالب آگهی را ندارید.",
            }, None
        ref = str(args.get("template_key_or_id") or "").strip()
        obj = AdTemplate.objects.filter(key=ref, is_deleted=False).first() or AdTemplate.objects.filter(id=ref, is_deleted=False).first()
        if not obj:
            return {"ok": False, "detail": "قالب مورد نظر یافت نشد."}, None
        try:
            delete_ad_template(template_id=str(obj.id), actor_label=actor_label, source="chatbot")
            return {"ok": True, "deleted_key": obj.key}, None
        except (PermissionError, ValueError) as exc:
            return {"ok": False, "permission_denied": isinstance(exc, PermissionError), "detail": str(exc)}, None

    if tool_name == "generate_property_ad_draft":
        code = str(args.get("property_code") or "").strip()
        prop_obj = (
            Property.objects.filter(code__iexact=code, is_deleted=False)
            .select_related("category", "city", "city__province", "district")
            .prefetch_related("dynamic_values__field", "dynamic_values__selected_option")
            .first()
            if code
            else None
        )
        conf_vals = None
        if prop_obj:
            payload = _property_model_to_ad_dict(prop_obj)
            conf = PropertyConfidential.objects.filter(property=prop_obj).first()
            if conf:
                conf_vals = {
                    "owner_name": conf.owner_name,
                    "owner_phone": conf.owner_phone,
                    "exact_address": conf.exact_address,
                    "alley_plaque": conf.alley_plaque,
                }
        else:
            deal = str(
                args.get("deal_type")
                or ("mortgage" if args.get("full_mortgage") else "rent" if args.get("monthly_rent") else "sale")
            ).strip()
            payload = {
                "code": code or "KSH-DRAFT",
                "slug": code or "ksh-draft",
                "title": str(args.get("title") or ""),
                "category_slug": str(args.get("category_slug") or "apartment"),
                "deal_type": deal,
                "city": str(args.get("city") or "تبریز"),
                "district": str(args.get("district") or ""),
                "area": args.get("area"),
                "bedrooms": args.get("bedrooms"),
                "bathrooms": args.get("bathrooms"),
                "total_floors": args.get("total_floors"),
                "year_built": args.get("year_built"),
                "has_elevator": args.get("has_elevator"),
                "has_parking": args.get("has_parking"),
                "car_accessible_alley": args.get("car_accessible_alley"),
                "habitable": args.get("habitable"),
                "has_villa": args.get("has_villa"),
                "fruit_garden": args.get("fruit_garden"),
                "plantable_land": args.get("plantable_land"),
                "water_channels_count": args.get("water_channels_count"),
                "utilities": args.get("utilities"),
                "document_type": args.get("document_type"),
                "description": str(args.get("description") or ""),
                "subcategory": "kolangi" if args.get("is_kolangi") else "",
                "pricing": {
                    "price": args.get("price"),
                    "deposit": args.get("deposit"),
                    "monthly_rent": args.get("monthly_rent"),
                    "full_mortgage": args.get("full_mortgage"),
                },
            }
        try:
            rendered = render_property_with_central_template(
                property_data_or_model=payload,
                template_key=str(args.get("template_key") or "").strip() or None,
                confidential_values=conf_vals,
            )
        except (ValueError, ConfidentialLeakDetectedError) as exc:
            return {"ok": False, "detail": str(exc)}, None

        tmpl_obj = AdTemplate.objects.filter(key=rendered.get("template_key"), is_deleted=False).first()
        draft = ChatbotAdDraft.objects.create(
            conversation_id=conversation_id,
            user_scope=user_scope,
            user_id=user_id,
            actor_label=actor_label[:120],
            template=tmpl_obj,
            template_key=str(rendered.get("template_key") or ""),
            template_name=str(rendered.get("template_name") or ""),
            property_id=prop_obj.id if prop_obj else None,
            property_code=str(payload.get("code") or ""),
            category_slug=str(payload.get("category_slug") or payload.get("category") or ""),
            deal_type=str(payload.get("deal_type") or ""),
            input_payload=payload,
            rendered_text=rendered["rendered_text"],
            status="draft",
        )
        record_ad_template_audit(
            action="chatbot_generate",
            source="chatbot",
            actor_type=user_scope,
            actor_label=actor_label,
            details=f"تولید پیش نویس آگهی از چت بات ({draft.template_name} | {draft.property_code})",
            template=tmpl_obj,
        )
        return {
            "ok": True,
            "draft": serialize_chatbot_ad_draft(draft),
            "rendered_text": rendered["rendered_text"],
            "note": "پیش نویس آگهی تولید شد و هنوز منتشر نشده است.",
        }, draft

    if tool_name == "revise_ad_draft":
        edited = str(args.get("edited_text") or "").strip()
        if not edited:
            return {"ok": False, "detail": "متن جدید نمی تواند خالی باشد."}, None
        draft_id = str(args.get("draft_id") or "").strip()
        draft = (
            ChatbotAdDraft.objects.filter(id=draft_id).first()
            if draft_id
            else ChatbotAdDraft.objects.filter(conversation_id=conversation_id).first()
        )
        if not draft:
            return {"ok": False, "detail": "پیش نویس آگهی در این گفتگو یافت نشد."}, None
        try:
            assert_no_confidential_leak(rendered_text=edited)
        except ConfidentialLeakDetectedError as exc:
            return {"ok": False, "detail": str(exc)}, None
        draft.edited_text = edited
        draft.save(update_fields=["edited_text", "updated_at"])
        record_ad_template_audit(
            action="chatbot_draft_edit",
            source="chatbot",
            actor_type=user_scope,
            actor_label=actor_label,
            details=f"ویرایش متن پیش نویس در چت بات ({draft.property_code})",
            template=draft.template,
            template_key=draft.template_key,
            template_name=draft.template_name,
        )
        return {"ok": True, "draft": serialize_chatbot_ad_draft(draft)}, draft

    if tool_name == "publish_ad_draft_to_bot":
        if not actor["can_publish_bots"]:
            record_ad_template_audit(
                action="permission_denied",
                source="chatbot",
                actor_type=user_scope,
                actor_label=actor_label,
                details="تلاش غیرمجاز برای انتشار آگهی در ربات از چت بات",
            )
            return {
                "ok": False,
                "permission_denied": True,
                "detail": "انتشار در تلگرام یا روبیکا فقط برای مدیران دارای مجوز ربات و املاک مجاز است.",
            }, None

        platform = str(args.get("platform") or "").strip().lower()
        if platform not in {"telegram", "rubika"}:
            return {"ok": False, "detail": "پلتفرم باید telegram یا rubika باشد."}, None
        if args.get("confirm") is not True or not _has_explicit_publish_intent(latest_user_message, platform):
            return {
                "ok": False,
                "needs_confirmation": True,
                "detail": "انتشار در ربات بدون درخواست و تایید صریح شما انجام نمی شود.",
            }, None

        draft_id = str(args.get("draft_id") or "").strip()
        draft = (
            ChatbotAdDraft.objects.filter(id=draft_id).first()
            if draft_id
            else ChatbotAdDraft.objects.filter(conversation_id=conversation_id).first()
        )
        if not draft:
            return {"ok": False, "detail": "پیش نویس آگهی یافت نشد."}, None

        from apps.bots.adapters import BotAdapterError, get_adapter_for_platform, sanitize_bot_error_message
        from apps.bots.models import BotChannelConfig, PublicationJob
        from apps.bots.services import resolve_bot_effective_destination
        from config.central_config import load_central_config

        caption = (draft.edited_text or draft.rendered_text).strip()
        central_cfg = load_central_config()
        central_platform = getattr(central_cfg, platform)
        bot_cfg = BotChannelConfig.objects.filter(platform=platform).first()
        dest = resolve_bot_effective_destination(bot_cfg, central_platform)
        if not dest:
            return {"ok": False, "detail": f"هنوز کانالی برای ربات {platform} متصل نشده است."}, None

        try:
            assert_no_confidential_leak(rendered_text=caption)
            adapter = get_adapter_for_platform(platform)
            ext_id = adapter.send_post(destination=dest, caption=caption, media_file_paths=[])
        except (ConfidentialLeakDetectedError, BotAdapterError) as exc:
            return {
                "ok": False,
                "detail": sanitize_bot_error_message(str(exc), central_platform.token_or_secret),
            }, None

        if draft.property_id:
            prop = Property.objects.filter(id=draft.property_id, is_deleted=False).first()
            if prop:
                PublicationJob.objects.create(
                    property=prop,
                    property_code_snapshot=prop.code,
                    property_title_snapshot=prop.title,
                    platform=platform,
                    destination=dest,
                    status=PublicationJob.Status.SUCCESS,
                    external_message_id=ext_id,
                    is_active_post=True,
                )

        plats = list(draft.published_platforms or [])
        if platform not in plats:
            plats.append(platform)
        draft.published_platforms = plats
        draft.status = "published"
        draft.save(update_fields=["published_platforms", "status", "updated_at"])
        record_ad_template_audit(
            action="chatbot_publish",
            source="chatbot",
            actor_type="admin",
            actor_label=actor_label,
            details=f"انتشار تاییدشده از چت بات در {platform} ({dest})",
            template=draft.template,
            template_key=draft.template_key,
            template_name=draft.template_name,
        )
        return {
            "ok": True,
            "platform": platform,
            "destination": dest,
            "external_message_id": ext_id,
            "draft": serialize_chatbot_ad_draft(draft),
        }, draft

    return {"ok": False, "detail": f"ابزار ناشناخته: {tool_name}"}, None
