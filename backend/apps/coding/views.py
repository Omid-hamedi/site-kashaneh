"""Admin-only DRF views for property coding prefixes and permanent code history."""
from __future__ import annotations

from django.db.models import Q
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission

from .models import PropertyCodeRegistry, PropertyPrefixConfig
from .serializers import (
    PropertyCodeRegistrySerializer,
    PropertyPrefixConfigSerializer,
    PropertyPrefixCreateSerializer,
    PropertyPrefixUpdateSerializer,
)
from .services import create_prefix_configuration, update_prefix_configuration


class AdminPrefixCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request):
        items = PropertyPrefixConfig.objects.all().order_by("created_at")
        return Response(PropertyPrefixConfigSerializer(items, many=True).data)

    def post(self, request):
        serializer = PropertyPrefixCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        created = create_prefix_configuration(
            actor_admin=request.user.account,
            prefix=d["prefix"],
            category_slug=d["category_slug"],
            title_fa=d["title_fa"],
            digits_count=d["digits_count"],
            next_sequence=d["next_sequence"],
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
            title_fa=d.get("title_fa"),
            digits_count=d.get("digits_count"),
            next_sequence=d.get("next_sequence"),
            is_active=d.get("is_active"),
        )
        return Response(PropertyPrefixConfigSerializer(updated).data)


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
