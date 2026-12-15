"""Admin-only DRF views for property coding prefixes, coding templates, previews, and code history."""
from __future__ import annotations

from django.db.models import Q
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission

from .models import PropertyCodeRegistry, PropertyPrefixConfig
from .serializers import (
    PropertyCodeRegistrySerializer,
    PropertyCodingTemplateSerializer,
    PropertyCodingTemplateWriteSerializer,
    PropertyPrefixConfigSerializer,
    PropertyPrefixCreateSerializer,
    PropertyPrefixUpdateSerializer,
)
from .services import (
    create_coding_template,
    create_prefix_configuration,
    delete_coding_template,
    delete_prefix_configuration,
    format_property_code,
    get_prefix_dependencies,
    list_coding_templates,
    preview_next_property_code,
    update_coding_template,
    update_prefix_configuration,
)


class AdminPrefixCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request):
        items = PropertyPrefixConfig.objects.filter(is_deleted=False).order_by("created_at")
        return Response(PropertyPrefixConfigSerializer(items, many=True).data)

    def post(self, request):
        serializer = PropertyPrefixCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        created = create_prefix_configuration(
            actor_admin=request.user.account,
            prefix=d["prefix"],
            category_slug=d.get("category_slug") or d["prefix"],
            title_fa=d["title_fa"],
            digits_count=d["digits_count"],
            next_sequence=d["next_sequence"],
            separator=d.get("separator", "-"),
            pattern=d.get("pattern", "{PREFIX}{SEP}{SEQ}"),
            suffix=d.get("suffix", ""),
            include_year=d.get("include_year", False),
            description=d.get("description", ""),
            template_id=d.get("template_id"),
            is_active=d.get("is_active", True),
        )
        return Response(PropertyPrefixConfigSerializer(created).data, status=status.HTTP_201_CREATED)


class AdminPrefixDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def patch(self, request, prefix: str):
        serializer = PropertyPrefixUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        updated = update_prefix_configuration(
            prefix_key=prefix,
            actor_admin=request.user.account,
            new_prefix=d.get("prefix"),
            category_slug=d.get("category_slug"),
            title_fa=d.get("title_fa"),
            digits_count=d.get("digits_count"),
            next_sequence=d.get("next_sequence"),
            separator=d.get("separator"),
            pattern=d.get("pattern"),
            suffix=d.get("suffix"),
            include_year=d.get("include_year"),
            description=d.get("description"),
            template_id=d.get("template_id"),
            is_active=d.get("is_active"),
        )
        return Response(PropertyPrefixConfigSerializer(updated).data)

    def delete(self, request, prefix: str):
        safe_detach = str(request.query_params.get("safe_detach") or "").lower() in {"1", "true", "yes"}
        try:
            result = delete_prefix_configuration(
                id_or_prefix=prefix,
                actor_admin=request.user.account,
                safe_detach=safe_detach,
            )
            return Response(result, status=status.HTTP_200_OK)
        except ValidationError as exc:
            detail = exc.detail
            if isinstance(detail, dict) and detail.get("code") == "CODING_IN_USE":
                return Response(detail, status=status.HTTP_409_CONFLICT)
            raise


class AdminPrefixDependenciesView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request, prefix: str):
        deps = get_prefix_dependencies(prefix)
        return Response(deps)


class AdminCodingPreviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def post(self, request):
        data = request.data or {}
        code = format_property_code(
            str(data.get("prefix") or "OFC"),
            int(data.get("next_sequence") or data.get("nextSequence") or 1001),
            int(data.get("digits_count") or data.get("digitsCount") or 4),
            separator=str(data.get("separator") if data.get("separator") is not None else "-"),
            pattern=str(data.get("pattern") or "{PREFIX}{SEP}{SEQ}"),
            suffix=str(data.get("suffix") or ""),
            include_year=bool(data.get("include_year") if "include_year" in data else data.get("includeYear", False)),
            category_slug=str(data.get("category_slug") or data.get("category") or ""),
        )
        return Response({"code": code})


class AdminNextPropertyCodePreviewView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding", "properties")]

    def get(self, request):
        category_slug = (request.query_params.get("category") or "").strip()
        prefix = (request.query_params.get("prefix") or "").strip()
        return Response(preview_next_property_code(category_slug=category_slug, prefix=prefix))


class AdminCodingTemplateCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request):
        items = list_coding_templates()
        return Response(PropertyCodingTemplateSerializer(items, many=True).data)

    def post(self, request):
        serializer = PropertyCodingTemplateWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if not d.get("name"):
            raise ValidationError({"name": "نام قالب کدگذاری الزامی است."})
        created = create_coding_template(
            actor_admin=request.user.account,
            name=d["name"],
            description=d.get("description", ""),
            prefix_suggestion=d.get("prefix_suggestion", "OFC"),
            category_slug=d.get("category_slug", ""),
            title_suggestion=d.get("title_suggestion", ""),
            separator=d.get("separator", "-"),
            pattern=d.get("pattern", "{PREFIX}{SEP}{SEQ}"),
            digits_count=d.get("digits_count", 4),
            start_sequence=d.get("start_sequence", 1001),
            suffix=d.get("suffix", ""),
            include_year=d.get("include_year", False),
            is_active=d.get("is_active", True),
        )
        return Response(PropertyCodingTemplateSerializer(created).data, status=status.HTTP_201_CREATED)


class AdminCodingTemplateDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def patch(self, request, template_id: str):
        serializer = PropertyCodingTemplateWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = update_coding_template(
            template_id=template_id,
            actor_admin=request.user.account,
            data=serializer.validated_data,
        )
        return Response(PropertyCodingTemplateSerializer(updated).data)

    def delete(self, request, template_id: str):
        result = delete_coding_template(
            template_id=template_id,
            actor_admin=request.user.account,
        )
        return Response(result, status=status.HTTP_200_OK)


class AdminCodeHistoryListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        qs = PropertyCodeRegistry.objects.select_related("allocated_by").order_by("-created_at")
        if search:
            qs = qs.filter(
                Q(code__icontains=search)
                | Q(prefix__icontains=search)
                | Q(property_title_snapshot__icontains=search)
            )
        return Response(PropertyCodeRegistrySerializer(qs[:200], many=True).data)
