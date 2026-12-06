"""Admin views for inspecting system AuditLog and ConfidentialAccessLog trails."""
from __future__ import annotations

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, IsSuperAdmin

from .models import AuditLog, ConfidentialAccessLog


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
