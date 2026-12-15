"""Admin views for inspecting system AuditLog and ConfidentialAccessLog trails."""
from __future__ import annotations

from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, IsSuperAdmin

from .data_purge_service import (
    analyze_dependencies,
    get_purge_summary,
    list_purge_candidates,
    list_recycle_bin,
    normalize_purge_targets,
    permanent_delete_entities,
    restore_entities,
    serialize_purge_audit_log,
    soft_delete_entities,
)
from .models import AuditLog, ConfidentialAccessLog, DataPurgeAuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = (
            "id",
            "level",
            "module",
            "actor_type",
            "actor_label",
            "action",
            "details",
            "ip_masked",
            "created_at",
        )


class ConfidentialAccessLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConfidentialAccessLog
        fields = (
            "id",
            "actor_username",
            "property_id",
            "property_code",
            "action",
            "details",
            "created_at",
        )


class AdminAuditLogListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        qs = AuditLog.objects.all()
        module = (request.query_params.get("module") or "").strip()
        level = (request.query_params.get("level") or "").strip()
        if module:
            qs = qs.filter(module=module)
        if level:
            qs = qs.filter(level=level)
        return Response(AuditLogSerializer(qs[:200], many=True).data)


class AdminConfidentialLogListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = ConfidentialAccessLog.objects.all()
        code = (request.query_params.get("property_code") or "").strip()
        if code:
            qs = qs.filter(property_code__iexact=code)
        return Response(ConfidentialAccessLogSerializer(qs[:200], many=True).data)


class AdminDataPurgeSummaryView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="view")]

    def get(self, request):
        return Response(get_purge_summary())


class AdminDataPurgeCandidatesView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="view")]

    def get(self, request):
        etype = (request.query_params.get("entity_type") or request.query_params.get("entityType") or "").strip()
        search = (request.query_params.get("search") or request.query_params.get("q") or "").strip()
        results = list_purge_candidates(entity_type=etype, search=search)
        return Response({"count": len(results), "results": results})


class AdminDataPurgeRecycleBinView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="view")]

    def get(self, request):
        etype = (request.query_params.get("entity_type") or request.query_params.get("entityType") or "").strip()
        search = (request.query_params.get("search") or request.query_params.get("q") or "").strip()
        deleted_by = (request.query_params.get("deleted_by") or request.query_params.get("deletedBy") or "").strip()
        results = list_recycle_bin(entity_type=etype, search=search, deleted_by=deleted_by)
        return Response({"count": len(results), "results": results})


class AdminDataPurgeSoftDeleteView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="delete")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        targets = normalize_purge_targets(data.get("items") if "items" in data else data.get("targets"))
        if not targets:
            return Response(
                {"detail": "حداقل یک مورد معتبر برای انتقال به سطل بازیافت انتخاب کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = str(data.get("reason") or "")
        return Response(soft_delete_entities(actor=request.user.account, targets=targets, reason=reason))


class AdminDataPurgeRestoreView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="edit")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        targets = normalize_purge_targets(data.get("items") if "items" in data else data.get("targets"))
        if not targets:
            return Response(
                {"detail": "حداقل یک مورد معتبر برای بازگرداندن انتخاب کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        out = restore_entities(actor=request.user.account, targets=targets)
        if not out["restored"] and out["errors"]:
            has_conflict = any(err.get("code") == "UNIQUE_CONFLICT" for err in out["errors"])
            return Response(
                {"detail": out["errors"][0]["detail"], **out},
                status=status.HTTP_409_CONFLICT if has_conflict else status.HTTP_400_BAD_REQUEST,
            )
        return Response(out)


class AdminDataPurgeDependenciesView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="view")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        raw_items = data.get("items") or data.get("targets")
        if raw_items is None and (data.get("entityType") or data.get("entity_type")):
            raw_items = [data]
        targets = normalize_purge_targets(raw_items)
        if not targets:
            return Response(
                {"detail": "شناسه و نوع رکورد برای تحلیل وابستگی الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        results = [r for t in targets if (r := analyze_dependencies(t["entityType"], t["entityId"])) is not None]
        return Response({"results": results})


class AdminDataPurgePermanentDeleteView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [
        HasAdminPermission.for_keys(
            "data_purge", action="delete", admin_action="permanent_purge_data"
        )
    ]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        targets = normalize_purge_targets(data.get("items") if "items" in data else data.get("targets"))
        if not targets:
            return Response(
                {"detail": "حداقل یک مورد معتبر برای حذف دائمی انتخاب کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        sec_confirmed = bool(
            data.get("secondaryConfirmed")
            if "secondaryConfirmed" in data
            else data.get("secondary_confirmed")
        )
        phrase = str(data.get("confirmationPhrase") or data.get("confirmation_phrase") or "")
        reason = str(data.get("reason") or "")
        out = permanent_delete_entities(
            actor=request.user.account,
            targets=targets,
            secondary_confirmed=sec_confirmed,
            confirmation_phrase=phrase,
            reason=reason,
        )
        return Response(out, status=out["statusCode"])


class AdminDataPurgeAuditLogListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("data_purge", action="view")]

    def get(self, request):
        qs = DataPurgeAuditLog.objects.all()
        etype = (request.query_params.get("entity_type") or request.query_params.get("entityType") or "").strip()
        atype = (request.query_params.get("action_type") or request.query_params.get("actionType") or "").strip()
        actor = (request.query_params.get("actor") or "").strip()
        if etype and etype != "all":
            qs = qs.filter(entity_type=etype)
        if atype and atype != "all":
            qs = qs.filter(action_type=atype)
        if actor:
            qs = qs.filter(actor_username__icontains=actor)
        rows = [serialize_purge_audit_log(r) for r in qs[:200]]
        return Response({"count": len(rows), "results": rows})
