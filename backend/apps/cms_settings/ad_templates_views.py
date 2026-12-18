"""DRF API views for Centralized Property Ad Templates and Chatbot Ad Drafts."""
from __future__ import annotations

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, has_admin_permission
from apps.bots.templates import ConfidentialLeakDetectedError, assert_no_confidential_leak
from apps.properties.models import Property, PropertyConfidential

from .ad_templates_services import (
    AVAILABLE_AD_FIELD_CATALOG,
    create_ad_template,
    delete_ad_template,
    ensure_default_ad_templates_in_db,
    list_ad_template_history,
    list_ad_templates,
    record_ad_template_audit,
    render_property_with_central_template,
    serialize_chatbot_ad_draft,
    set_default_ad_template,
    update_ad_template,
)
from .models import AdTemplate, ChatbotAdDraft


def _confidential_map_for_property(prop: Property) -> dict | None:
    conf = PropertyConfidential.objects.filter(property=prop).first()
    if not conf:
        return None
    return {
        "owner_name": conf.owner_name,
        "owner_phone": conf.owner_phone,
        "exact_address": conf.exact_address,
        "alley_plaque": conf.alley_plaque,
    }


def _public_values_for_property(prop: Property | None) -> list[str]:
    from .ad_templates_services import get_dynamic_contact_context

    ctx = get_dynamic_contact_context()
    values = [
        str(ctx.get("office_address") or ""),
        str(ctx.get("main_phone") or ""),
        str(ctx.get("support_phone") or ""),
    ]
    if prop is not None:
        values.extend(
            [
                str(prop.city.name if getattr(prop, "city", None) else ""),
                str(prop.district.name if getattr(prop, "district", None) else ""),
                str(getattr(prop, "public_location_label", "") or ""),
                str(getattr(prop, "title", "") or ""),
            ]
        )
    return [v for v in values if v]


class AdminAdTemplateListCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates", "bots")]

    def get(self, request):
        ensure_default_ad_templates_in_db()
        include_inactive = request.query_params.get("include_inactive", "true").lower() != "false"
        if request.query_params.get("active", "").lower() == "true":
            include_inactive = False
        templates = list_ad_templates(include_inactive=include_inactive)
        cat = str(request.query_params.get("category") or "").strip().lower()
        deal = str(request.query_params.get("deal_type") or "").strip().lower()
        if cat:
            templates = [t for t in templates if str(t.get("category_slug") or "").lower() == cat]
        if deal:
            templates = [t for t in templates if str(t.get("deal_type") or "").lower() == deal]
        return Response(
            {
                "results": templates,
                "templates": templates,
                "field_catalog": list(AVAILABLE_AD_FIELD_CATALOG),
            }
        )

    def post(self, request):
        if not has_admin_permission(request.user.account, "ad_templates"):
            return Response(
                {"detail": "شما مجوز ایجاد قالب آگهی را ندارید."},
                status=status.HTTP_403_FORBIDDEN,
            )
        payload = request.data if isinstance(request.data, dict) else {}
        try:
            created = create_ad_template(
                payload=payload,
                actor_label=request.user.account.username,
                source="admin_panel",
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(created, status=status.HTTP_201_CREATED)


class AdminAdTemplateDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates")]

    def get(self, request, template_id):
        ensure_default_ad_templates_in_db()
        from .ad_templates_services import serialize_ad_template

        obj = get_object_or_404(AdTemplate, id=template_id)
        return Response(serialize_ad_template(obj))

    def patch(self, request, template_id):
        payload = request.data if isinstance(request.data, dict) else {}
        try:
            updated = update_ad_template(
                template_id_or_key=str(template_id),
                payload=payload,
                actor_label=request.user.account.username,
                source="admin_panel",
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(updated)

    def put(self, request, template_id):
        return self.patch(request, template_id)

    def delete(self, request, template_id):
        try:
            delete_ad_template(
                template_id=str(template_id),
                actor_label=request.user.account.username,
                source="admin_panel",
            )
        except PermissionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminAdTemplateSetDefaultView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates")]

    def post(self, request, template_id):
        try:
            updated = set_default_ad_template(
                template_id=str(template_id),
                actor_label=request.user.account.username,
                source="admin_panel",
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)
        return Response(updated)


class AdminAdTemplatePreviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates", "bots", "properties")]

    def post(self, request):
        ensure_default_ad_templates_in_db()
        data = request.data if isinstance(request.data, dict) else {}
        property_id = str(data.get("property_id") or "").strip()
        property_code = str(data.get("property_code") or "").strip()
        template_id = str(data.get("template_id") or "").strip() or None
        template_key = str(data.get("template_key") or "").strip() or None
        template_override = data.get("template_override") if isinstance(data.get("template_override"), dict) else None
        include_price = bool(data.get("include_price", True))

        prop_obj = None
        if property_id:
            prop_obj = Property.objects.filter(id=property_id).select_related(
                "category", "city", "city__province", "district"
            ).prefetch_related("dynamic_values__field", "dynamic_values__selected_option").first()
        elif property_code:
            prop_obj = Property.objects.filter(code=property_code).select_related(
                "category", "city", "city__province", "district"
            ).prefetch_related("dynamic_values__field", "dynamic_values__selected_option").first()

        if prop_obj is not None:
            sample_deal = str(data.get("sample_deal_type") or "").strip()
            if sample_deal:
                from .ad_templates_services import _property_model_to_ad_dict

                raw_prop = _property_model_to_ad_dict(prop_obj)
                raw_prop["deal_type"] = sample_deal
                target = raw_prop
            else:
                target = prop_obj
            confidential = _confidential_map_for_property(prop_obj)
        else:
            raw_prop = dict(data.get("property_data")) if isinstance(data.get("property_data"), dict) else {}
            sample_deal = str(data.get("sample_deal_type") or data.get("deal_type") or "sale").strip()
            if not raw_prop:
                raw_prop = {
                    "code": "KSH-SAMPLE",
                    "slug": "ksh-sample",
                    "title": "آگهی نمونه کاشانه",
                    "category_slug": str(data.get("category_slug") or "apartment"),
                    "category_title": "آپارتمان",
                    "deal_type": sample_deal,
                    "deal_type_label": "فروش",
                    "city": "تبریز",
                    "district": "ولیعصر",
                    "area": 145,
                    "bedrooms": 3,
                    "has_elevator": True,
                    "has_parking": True,
                    "year_built": 1402,
                    "pricing": {"price": 9_500_000_000, "deposit": 600_000_000, "monthly_rent": 18_000_000},
                    "description": "فایل نمونه برای پیش نمایش زنده قالب آگهی.",
                }
            elif sample_deal:
                raw_prop["deal_type"] = sample_deal
            target = raw_prop
            confidential = None

        raw_media_ids = data.get("media_ids") if "media_ids" in data else data.get("mediaIds")
        explicit_media_ids = (
            [str(x).strip() for x in raw_media_ids if str(x).strip()]
            if isinstance(raw_media_ids, list)
            else None
        )

        try:
            rendered = render_property_with_central_template(
                property_data_or_model=target,
                template_id=template_id,
                template_key=template_key,
                template_override=template_override,
                include_price=include_price,
                confidential_values=confidential,
                explicit_media_ids=explicit_media_ids,
            )
        except (ValueError, ConfidentialLeakDetectedError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(rendered)


class AdminAdTemplateHistoryView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates")]

    def get(self, request):
        template_id = str(request.query_params.get("template_id") or "").strip() or None
        logs = list_ad_template_history(template_id=template_id, limit=100)
        return Response({"results": logs})


class ChatbotAdDraftDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates", "properties", "bots")]

    def patch(self, request, draft_id):
        draft = get_object_or_404(ChatbotAdDraft, id=draft_id)
        edited_text = str((request.data or {}).get("edited_text") or "").strip()
        if not edited_text:
            return Response({"detail": "متن اصلاح شده آگهی نمی تواند خالی باشد."}, status=status.HTTP_400_BAD_REQUEST)
        conf = None
        if draft.property_id:
            prop = Property.objects.filter(id=draft.property_id).first()
            if prop:
                conf = _confidential_map_for_property(prop)
        pub_vals = _public_values_for_property(prop)
        try:
            assert_no_confidential_leak(
                rendered_text=edited_text,
                confidential_values=conf,
                public_values=pub_vals,
            )
        except ConfidentialLeakDetectedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        draft.edited_text = edited_text
        draft.save(update_fields=["edited_text", "updated_at"])
        record_ad_template_audit(
            action="chatbot_draft_edit",
            source="chatbot",
            actor_type="admin",
            actor_label=request.user.account.username,
            details=f"ویرایش پیش نویس آگهی چت بات ({draft.property_code or draft.template_key})",
            template_key=draft.template_key,
            template_name=draft.template_name,
        )
        return Response(serialize_chatbot_ad_draft(draft))


class ChatbotAdDraftPublishView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("bots")]

    def post(self, request, draft_id):
        account = request.user.account
        if not (has_admin_permission(account, "bots") and has_admin_permission(account, "properties")):
            return Response(
                {"detail": "برای انتشار در ربات ها هر دو مجوز ربات ها و مدیریت املاک الزامی است."},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = request.data if isinstance(request.data, dict) else {}
        confirm = bool(data.get("confirm", False))
        platform = str(data.get("platform") or "").strip().lower()
        if not confirm:
            return Response(
                {"detail": "انتشار در ربات بدون تایید صریح کاربر مجاز نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if platform not in {"telegram", "rubika"}:
            return Response({"detail": "پلتفرم باید telegram یا rubika باشد."}, status=status.HTTP_400_BAD_REQUEST)

        draft = get_object_or_404(ChatbotAdDraft, id=draft_id)
        caption = (draft.edited_text or draft.rendered_text or "").strip()
        if not caption:
            return Response({"detail": "متن آگهی برای انتشار خالی است."}, status=status.HTTP_400_BAD_REQUEST)

        from apps.bots.adapters import BotAdapterError, get_adapter_for_platform, sanitize_bot_error_message
        from apps.bots.models import BotChannelConfig, PublicationJob
        from apps.bots.services import resolve_bot_effective_destination
        from config.central_config import load_central_config

        central_cfg = load_central_config()
        central_platform = getattr(central_cfg, platform)
        bot_cfg = BotChannelConfig.objects.filter(platform=platform).first()
        dest = resolve_bot_effective_destination(bot_cfg, central_platform)
        if not dest:
            return Response(
                {"detail": f"هنوز کانالی برای ربات {platform} متصل نشده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        prop = Property.objects.filter(id=draft.property_id).first() if draft.property_id else None
        conf = _confidential_map_for_property(prop) if prop else None
        pub_vals = _public_values_for_property(prop)
        try:
            assert_no_confidential_leak(
                rendered_text=caption,
                confidential_values=conf,
                public_values=pub_vals,
            )
        except ConfidentialLeakDetectedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        adapter = get_adapter_for_platform(platform)
        try:
            ext_id = adapter.send_post(destination=dest, caption=caption, media_file_paths=[])
        except BotAdapterError as exc:
            return Response(
                {"detail": sanitize_bot_error_message(str(exc), central_platform.token_or_secret)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if prop is not None:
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

        platforms = list(draft.published_platforms or [])
        if platform not in platforms:
            platforms.append(platform)
        draft.published_platforms = platforms
        draft.status = "published"
        draft.save(update_fields=["published_platforms", "status", "updated_at"])

        record_ad_template_audit(
            action="chatbot_publish",
            source="chatbot",
            actor_type="admin",
            actor_label=account.username,
            details=f"انتشار تاییدشده از چت بات در {platform} (مقصد: {dest} | کد: {draft.property_code or 'سفارشی'})",
            template_key=draft.template_key,
            template_name=draft.template_name,
        )
        return Response(serialize_chatbot_ad_draft(draft))


class AdminAdTemplatePolishWithAiView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates", "bots", "properties")]

    def post(self, request):
        from .chatbot_services import polish_ad_text_with_chatbot

        data = request.data if isinstance(request.data, dict) else {}
        raw_text = str(data.get("rendered_text") or data.get("renderedText") or "").strip()
        property_id = str(data.get("property_id") or data.get("propertyId") or "").strip()
        property_code = str(data.get("property_code") or data.get("propertyCode") or "").strip()
        target_platform = str(data.get("target_platform") or data.get("targetPlatform") or "standard").strip().lower()

        if not raw_text:
            return Response(
                {"detail": "متن آگهی برای بهینه سازی الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        prop = None
        if property_id:
            prop = Property.objects.filter(id=property_id).select_related("city", "district").first()
        elif property_code:
            prop = Property.objects.filter(code=property_code).select_related("city", "district").first()
        conf = _confidential_map_for_property(prop) if prop else None
        pub_vals = _public_values_for_property(prop)
        try:
            assert_no_confidential_leak(
                rendered_text=raw_text,
                confidential_values=conf,
                public_values=pub_vals,
            )
        except ConfidentialLeakDetectedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        result = polish_ad_text_with_chatbot(
            raw_text=raw_text,
            actor_label=request.user.account.username,
            property_code=prop.code if prop else property_code,
            target_platform="divar" if target_platform == "divar" else "standard",
        )
        try:
            assert_no_confidential_leak(
                rendered_text=str(result.get("polished_text") or ""),
                confidential_values=conf,
                public_values=pub_vals,
            )
        except ConfidentialLeakDetectedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)
