"""Views for public deduplicated view tracking and admin analytics/reports."""
from __future__ import annotations

from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, IsAdminAuthenticated
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property

from .fingerprint import parse_analytics_date_range
from .services import (
    build_analytics_overview,
    build_property_analytics_detail,
    export_analytics_rows,
    extract_client_ip,
    record_property_view,
    render_analytics_csv,
)


def _resolve_date_range(request):
    try:
        return parse_analytics_date_range(
            days_raw=request.query_params.get("days"),
            start_date_raw=request.query_params.get("start_date"),
            end_date_raw=request.query_params.get("end_date"),
        )
    except ValueError as exc:
        raise ValidationError({"range": str(exc)}) from exc


class PublicPropertyViewHitView(APIView):
    """Deduplicated view counter endpoint for active East Azerbaijan properties."""

    permission_classes = [AllowAny]

    def post(self, request, code_or_slug: str):
        prop = get_object_or_404(
            Property.objects.filter(
                status=Property.Status.ACTIVE,
                city__province__name=DEFAULT_PROVINCE,
                city__is_active=True,
            ),
            Q(slug=code_or_slug) | Q(code__iexact=code_or_slug),
        )
        recorded = record_property_view(
            prop=prop,
            ip_address=extract_client_ip(request),
            user_agent=str(request.META.get("HTTP_USER_AGENT") or ""),
        )
        prop.refresh_from_db(fields=["views_count"])
        return Response(
            {
                "code": prop.code,
                "counted": recorded,
                "views_count": prop.views_count,
            }
        )


class AdminAnalyticsOverviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated, HasAdminPermission.for_keys("reports")]

    def get(self, request):
        start_d, end_d = _resolve_date_range(request)
        return Response(build_analytics_overview(start_date=start_d, end_date=end_d))


class AdminPropertyAnalyticsDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated, HasAdminPermission.for_keys("reports")]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        start_d, end_d = _resolve_date_range(request)
        return Response(
            build_property_analytics_detail(prop=prop, start_date=start_d, end_date=end_d)
        )


class AdminAnalyticsExportView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsAdminAuthenticated, HasAdminPermission.for_keys("reports")]

    def get(self, request):
        start_d, end_d = _resolve_date_range(request)
        output_fmt = (
            request.query_params.get("output")
            or request.query_params.get("export_format")
            or "json"
        ).strip().lower()
        rows = export_analytics_rows(start_date=start_d, end_date=end_d)

        if output_fmt == "csv":
            csv_bytes = render_analytics_csv(rows=rows)
            resp = HttpResponse(csv_bytes, content_type="text/csv; charset=utf-8")
            resp["Content-Disposition"] = (
                f'attachment; filename="kashaneh-report-{start_d.isoformat()}-to-{end_d.isoformat()}.csv"'
            )
            return resp
        if output_fmt != "json":
            raise ValidationError({"output": "فرمت خروجی فقط json یا csv می تواند باشد."})

        return Response(
            {
                "range": {"start_date": start_d.isoformat(), "end_date": end_d.isoformat()},
                "count": len(rows),
                "rows": rows,
            }
        )
