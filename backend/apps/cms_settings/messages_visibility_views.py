"""DRF API views for Announcement Messages & UI Section Visibility Management."""
from __future__ import annotations

import uuid

from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication, CustomerJWTAuthentication
from apps.accounts.permissions import HasAdminPermission
from apps.audit.models import AuditLog

from .messages_visibility_services import (
    APPEARANCE_THEME_CHOICES,
    AUDIENCE_CHOICES,
    BEHAVIOR_MODE_CHOICES,
    DISPLAY_MODE_CHOICES,
    MESSAGE_TYPE_CHOICES,
    TARGET_PAGE_CATALOG,
    compute_announcement_status,
    ensure_default_visibility_rules_in_db,
    filter_active_messages_for_viewer,
    normalize_guest_token,
    resolve_effective_visibility_map,
    validate_announcement_payload,
)
from .models import AnnouncementMessage, AnnouncementUserState, UiVisibilityRule

GUEST_COOKIE_NAME = "kashaneh_guest_vid"


def _serialize_message(msg: AnnouncementMessage) -> dict:
    return {
        "id": str(msg.id),
        "title": msg.title,
        "body": msg.body,
        "message_type": msg.message_type,
        "display_mode": msg.display_mode,
        "appearance_theme": msg.appearance_theme,
        "cta_label": msg.cta_label,
        "cta_url": msg.cta_url,
        "is_active": msg.is_active,
        "starts_at": msg.starts_at.isoformat() if msg.starts_at else None,
        "ends_at": msg.ends_at.isoformat() if msg.ends_at else None,
        "priority": msg.priority,
        "target_pages": list(msg.target_pages or []),
        "audience": msg.audience,
        "behavior_mode": msg.behavior_mode,
        "dismissible": msg.dismissible,
        "version": msg.version,
        "view_count": msg.view_count,
        "dismiss_count": msg.dismiss_count,
        "publish_status": compute_announcement_status(
            is_active=msg.is_active,
            starts_at=msg.starts_at,
            ends_at=msg.ends_at,
        ),
        "created_by_label": msg.created_by_label,
        "created_at": msg.created_at.isoformat(),
        "updated_at": msg.updated_at.isoformat(),
    }


def _serialize_visibility_rule(rule: UiVisibilityRule) -> dict:
    return {
        "id": str(rule.id),
        "section_key": rule.section_key,
        "title": rule.title,
        "category": rule.category,
        "location_label": rule.location_label,
        "parent_key": rule.parent_key,
        "route_path": rule.route_path,
        "description": rule.description,
        "desktop_visible": rule.desktop_visible,
        "mobile_visible": rule.mobile_visible,
        "default_desktop_visible": rule.default_desktop_visible,
        "default_mobile_visible": rule.default_mobile_visible,
        "is_protected_for_primary_admin": rule.is_protected_for_primary_admin,
        "sort_order": rule.sort_order,
        "updated_by_label": rule.updated_by_label,
        "updated_at": rule.updated_at.isoformat(),
    }


def _resolve_viewer_identity(request) -> tuple[str, bool, bool, str | None]:
    """
    Resolve viewer actor_key cleanly without ever mixing authenticated users and guests.
    Returns (actor_key, is_customer, is_admin, generated_guest_token_if_needed).
    """
    auth_header = request.META.get("HTTP_AUTHORIZATION", "")
    if auth_header:
        for auth_cls, scope_name in (
            (AdminJWTAuthentication, "admin"),
            (CustomerJWTAuthentication, "customer"),
        ):
            try:
                res = auth_cls().authenticate(request)
                if res:
                    principal, _payload = res
                    if scope_name == "admin":
                        return f"admin:{principal.id}", False, True, None
                    return f"customer:{principal.id}", True, False, None
            except Exception:
                continue

    cookie_vid = normalize_guest_token(request.COOKIES.get(GUEST_COOKIE_NAME))
    header_vid = normalize_guest_token(request.META.get("HTTP_X_KASHANEH_VIEWER_ID"))
    guest_vid = cookie_vid or header_vid
    generated: str | None = None
    if not guest_vid:
        guest_vid = uuid.uuid4().hex
        generated = guest_vid
    return f"guest:{guest_vid}", False, False, generated


class PublicActiveMessagesView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        page_key = str(request.query_params.get("page") or "home").strip()
        actor_key, is_customer, is_admin, generated_vid = _resolve_viewer_identity(request)

        dismissed_rows = AnnouncementUserState.objects.filter(actor_key=actor_key).values(
            "message_id", "dismissed_version"
        )
        dismissed_map = {str(r["message_id"]): int(r["dismissed_version"]) for r in dismissed_rows}

        serialized_all = [_serialize_message(m) for m in AnnouncementMessage.objects.filter(is_deleted=False)]
        active_items = filter_active_messages_for_viewer(
            serialized_all,
            page_key=page_key,
            is_customer=is_customer,
            is_admin=is_admin,
            dismissed_versions=dismissed_map,
        )
        response = Response({"results": active_items, "page": page_key, "viewer_scope": actor_key.split(":", 1)[0]})
        if generated_vid:
            response.set_cookie(
                GUEST_COOKIE_NAME,
                generated_vid,
                max_age=365 * 86400,
                httponly=True,
                samesite="Lax",
            )
        return response


class PublicMessageViewTrackView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        actor_key, _is_customer, _is_admin, generated_vid = _resolve_viewer_identity(request)
        now = timezone.now()
        state, _created = AnnouncementUserState.objects.get_or_create(
            message=msg,
            actor_key=actor_key,
        )
        if state.last_viewed_version < msg.version:
            state.last_viewed_version = msg.version
            state.last_viewed_at = now
            state.save(update_fields=["last_viewed_version", "last_viewed_at", "updated_at"])
            AnnouncementMessage.objects.filter(id=msg.id).update(view_count=F("view_count") + 1)
            msg.refresh_from_db(fields=["view_count"])

        response = Response({"ok": True, "view_count": msg.view_count})
        if generated_vid:
            response.set_cookie(
                GUEST_COOKIE_NAME,
                generated_vid,
                max_age=365 * 86400,
                httponly=True,
                samesite="Lax",
            )
        return response


class PublicMessageDismissView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        actor_key, _is_customer, _is_admin, generated_vid = _resolve_viewer_identity(request)
        now = timezone.now()
        state, _created = AnnouncementUserState.objects.get_or_create(
            message=msg,
            actor_key=actor_key,
        )
        should_increment = False
        if msg.behavior_mode == AnnouncementMessage.BehaviorMode.DISMISS_FOREVER:
            if state.dismissed_version < msg.version:
                state.dismissed_version = msg.version
                state.dismissed_at = now
                state.save(update_fields=["dismissed_version", "dismissed_at", "updated_at"])
                should_increment = True
        else:
            state.dismissed_at = now
            state.save(update_fields=["dismissed_at", "updated_at"])
            should_increment = True

        if should_increment:
            AnnouncementMessage.objects.filter(id=msg.id).update(dismiss_count=F("dismiss_count") + 1)
            msg.refresh_from_db(fields=["dismiss_count"])

        response = Response(
            {
                "ok": True,
                "message_id": str(msg.id),
                "dismissed_version": state.dismissed_version,
                "behavior_mode": msg.behavior_mode,
                "dismiss_count": msg.dismiss_count,
            }
        )
        if generated_vid:
            response.set_cookie(
                GUEST_COOKIE_NAME,
                generated_vid,
                max_age=365 * 86400,
                httponly=True,
                samesite="Lax",
            )
        return response


class AdminMessagesListCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("messages")]

    def get(self, request):
        search = str(request.query_params.get("search") or "").strip().lower()
        mtype = str(request.query_params.get("message_type") or "").strip()
        dmode = str(request.query_params.get("display_mode") or "").strip()
        status_filter = str(request.query_params.get("publish_status") or "").strip()

        rows = [_serialize_message(m) for m in AnnouncementMessage.objects.filter(is_deleted=False)]
        if search:
            rows = [
                r
                for r in rows
                if search in r["title"].lower() or search in r["body"].lower()
            ]
        if mtype:
            rows = [r for r in rows if r["message_type"] == mtype]
        if dmode:
            rows = [r for r in rows if r["display_mode"] == dmode]
        if status_filter:
            rows = [r for r in rows if r["publish_status"] == status_filter]

        return Response(
            {
                "results": rows,
                "catalog": {
                    "message_types": [{"key": k, "label": v} for k, v in MESSAGE_TYPE_CHOICES],
                    "display_modes": [{"key": k, "label": v} for k, v in DISPLAY_MODE_CHOICES],
                    "appearance_themes": [
                        {"key": k, "label": v} for k, v in APPEARANCE_THEME_CHOICES
                    ],
                    "audiences": [{"key": k, "label": v} for k, v in AUDIENCE_CHOICES],
                    "behaviors": [{"key": k, "label": v} for k, v in BEHAVIOR_MODE_CHOICES],
                    "target_pages": list(TARGET_PAGE_CATALOG),
                },
            }
        )

    def post(self, request):
        try:
            cleaned = validate_announcement_payload(request.data or {}, partial=False)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        actor = request.user.account
        msg = AnnouncementMessage.objects.create(
            **cleaned,
            created_by_id=actor.id,
            created_by_label=actor.username,
        )
        AuditLog.record(
            action="ایجاد پیام اطلاع رسانی جدید",
            target_type="announcement_message",
            target_id=str(msg.id),
            actor=actor,
            details={"title": msg.title, "message_type": msg.message_type},
        )
        return Response(_serialize_message(msg), status=status.HTTP_201_CREATED)


class AdminMessageDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("messages")]

    def get(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        return Response(_serialize_message(msg))

    def patch(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        try:
            cleaned = validate_announcement_payload(request.data or {}, partial=True)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        next_starts = cleaned.get("starts_at", msg.starts_at)
        next_ends = cleaned.get("ends_at", msg.ends_at)
        if next_starts and next_ends and next_ends <= next_starts:
            return Response(
                {"detail": "تاریخ پایان انتشار باید بعد از تاریخ شروع انتشار باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for field, val in cleaned.items():
            setattr(msg, field, val)
        msg.save()

        AuditLog.record(
            action="ویرایش پیام اطلاع رسانی",
            target_type="announcement_message",
            target_id=str(msg.id),
            actor=request.user.account,
            details={"title": msg.title, "is_active": msg.is_active},
        )
        return Response(_serialize_message(msg))

    def put(self, request, message_id):
        return self.patch(request, message_id)

    def delete(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        title = msg.title
        msg_id = str(msg.id)
        msg.delete()
        AuditLog.record(
            action="حذف پیام اطلاع رسانی",
            target_type="announcement_message",
            target_id=msg_id,
            actor=request.user.account,
            details={"title": title},
        )
        return Response({"deleted": True, "id": msg_id}, status=status.HTTP_200_OK)


class AdminMessageRepublishView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("messages")]

    def post(self, request, message_id):
        msg = get_object_or_404(AnnouncementMessage, id=message_id, is_deleted=False)
        msg.version = int(msg.version) + 1
        msg.is_active = True
        if msg.ends_at and msg.ends_at <= timezone.now():
            msg.ends_at = None
        msg.save(update_fields=["version", "is_active", "ends_at", "updated_at"])
        AuditLog.record(
            action="انتشار نسخه جدید پیام اطلاع رسانی",
            target_type="announcement_message",
            target_id=str(msg.id),
            actor=request.user.account,
            details={"title": msg.title, "version": msg.version},
        )
        return Response(_serialize_message(msg))


class PublicVisibilityRulesView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        ensure_default_visibility_rules_in_db()
        rules = [_serialize_visibility_rule(r) for r in UiVisibilityRule.objects.all()]
        is_primary = False
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if auth_header:
            try:
                res = AdminJWTAuthentication().authenticate(request)
                if res:
                    principal, _payload = res
                    is_primary = bool(getattr(principal.account, "is_primary_admin", False))
            except Exception:
                is_primary = False
        resolved_map = resolve_effective_visibility_map(rules, is_primary_admin=is_primary)
        return Response({"rules": list(resolved_map.values()), "by_key": resolved_map})


class AdminVisibilityListUpdateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("visibility")]

    def get(self, request):
        ensure_default_visibility_rules_in_db()
        search = str(request.query_params.get("search") or "").strip().lower()
        category = str(request.query_params.get("category") or "").strip()
        visibility_filter = str(request.query_params.get("status") or "").strip()

        rules = [_serialize_visibility_rule(r) for r in UiVisibilityRule.objects.all()]
        if search:
            rules = [
                r
                for r in rules
                if search in r["title"].lower()
                or search in r["location_label"].lower()
                or search in r["section_key"].lower()
            ]
        if category:
            rules = [r for r in rules if r["category"] == category]
        if visibility_filter == "hidden":
            rules = [r for r in rules if not r["desktop_visible"] or not r["mobile_visible"]]
        elif visibility_filter == "visible":
            rules = [r for r in rules if r["desktop_visible"] and r["mobile_visible"]]

        return Response(
            {
                "results": rules,
                "categories": [
                    {"key": k, "label": v} for k, v in UiVisibilityRule.Category.choices
                ],
            }
        )

    def patch(self, request):
        ensure_default_visibility_rules_in_db()
        updates = request.data.get("updates")
        if not isinstance(updates, list):
            return Response(
                {"detail": "فیلد updates باید فهرستی از تغییرات بخش ها باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        actor = request.user.account
        for item in updates:
            if not isinstance(item, dict) or not item.get("section_key"):
                continue
            rule = UiVisibilityRule.objects.filter(
                section_key=str(item["section_key"]).strip()
            ).first()
            if not rule:
                continue
            if rule.is_protected_for_primary_admin:
                continue
            if "desktop_visible" in item:
                rule.desktop_visible = bool(item["desktop_visible"])
            if "mobile_visible" in item:
                rule.mobile_visible = bool(item["mobile_visible"])
            rule.updated_by_label = actor.username
            rule.save(update_fields=["desktop_visible", "mobile_visible", "updated_by_label", "updated_at"])

        AuditLog.record(
            action="بروزرسانی تنظیمات نمایش و پنهان سازی بخش ها",
            target_type="ui_visibility_rules",
            target_id="batch",
            actor=actor,
            details={"count": len(updates)},
        )
        rules = [_serialize_visibility_rule(r) for r in UiVisibilityRule.objects.all()]
        return Response({"results": rules})


class AdminVisibilityDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("visibility")]

    def patch(self, request, section_key: str):
        ensure_default_visibility_rules_in_db()
        rule = get_object_or_404(UiVisibilityRule, section_key=section_key)
        if rule.is_protected_for_primary_admin:
            return Response(
                {
                    "detail": "این بخش برای جلوگیری از قفل شدن دسترسی مدیر اصلی همیشه فعال می ماند."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if "desktop_visible" in (request.data or {}):
            rule.desktop_visible = bool(request.data["desktop_visible"])
        if "mobile_visible" in (request.data or {}):
            rule.mobile_visible = bool(request.data["mobile_visible"])
        rule.updated_by_label = request.user.account.username
        rule.save(update_fields=["desktop_visible", "mobile_visible", "updated_by_label", "updated_at"])

        AuditLog.record(
            action="تغییر وضعیت نمایش بخش",
            target_type="ui_visibility_rule",
            target_id=rule.section_key,
            actor=request.user.account,
            details={
                "desktop_visible": rule.desktop_visible,
                "mobile_visible": rule.mobile_visible,
            },
        )
        return Response(_serialize_visibility_rule(rule))

    def put(self, request, section_key: str):
        return self.patch(request, section_key)


class AdminVisibilityResetView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("visibility")]

    def post(self, request):
        ensure_default_visibility_rules_in_db()
        target_key = str((request.data or {}).get("section_key") or "").strip()
        actor = request.user.account
        if target_key:
            rule = get_object_or_404(UiVisibilityRule, section_key=target_key)
            rule.desktop_visible = rule.default_desktop_visible
            rule.mobile_visible = rule.default_mobile_visible
            rule.updated_by_label = actor.username
            rule.save(update_fields=["desktop_visible", "mobile_visible", "updated_by_label", "updated_at"])
        else:
            for rule in UiVisibilityRule.objects.all():
                rule.desktop_visible = rule.default_desktop_visible
                rule.mobile_visible = rule.default_mobile_visible
                rule.updated_by_label = actor.username
                rule.save(update_fields=["desktop_visible", "mobile_visible", "updated_by_label", "updated_at"])

        AuditLog.record(
            action="بازگردانی تنظیمات نمایش به حالت پیش فرض",
            target_type="ui_visibility_rules",
            target_id=target_key or "all",
            actor=actor,
            details={"scope": target_key or "all"},
        )
        rules = [_serialize_visibility_rule(r) for r in UiVisibilityRule.objects.all()]
        return Response({"results": rules})
