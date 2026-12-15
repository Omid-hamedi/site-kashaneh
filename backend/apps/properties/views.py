"""DRF views for public category/property endpoints and admin property/dynamic-field CRUD."""
from __future__ import annotations

import uuid

from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import (
    CanAccessConfidential,
    CanManageProperties,
    HasAdminPermission,
    IsAdminAuthenticated,
)
from apps.audit.models import AuditLog
from apps.core.constants import DEFAULT_PROVINCE
from apps.media_files.storage import PhysicalMediaDeletionError

from .deletion_service import permanently_purge_property
from .models import (
    DynamicFieldDefinition,
    DynamicFieldOption,
    Property,
    PropertyCategory,
    SavedLocation,
)
from .neshan_service import (
    NeshanConfigError,
    NeshanUpstreamError,
    reverse_geocode_neshan,
    search_neshan_places_v3,
)
from .pagination import KashanehPagination
from .search import (
    build_public_property_queryset,
    compute_dynamic_filter_ranges,
    validate_search_filters,
)
from .serializers import (
    DynamicFieldDefinitionSerializer,
    DynamicFieldOptionSerializer,
    DynamicFieldWriteSerializer,
    PropertyAdminListSerializer,
    PropertyBulkStatusSerializer,
    PropertyCategorySerializer,
    PropertyConfidentialSerializer,
    PropertyConfidentialWriteSerializer,
    PropertyLocationWriteSerializer,
    PropertyPriceHistorySerializer,
    PropertyPriceUpdateSerializer,
    PropertyPublicSerializer,
    PropertyStatusHistorySerializer,
    PropertyStatusUpdateSerializer,
    PropertyWriteSerializer,
    SavedLocationSerializer,
    SavedLocationWriteSerializer,
)
from .services import (
    cancel_pending_deletion,
    change_property_status,
    clear_property_location,
    create_property,
    duplicate_property,
    execute_idempotent_admin_action,
    read_and_log_confidential,
    set_property_location,
    update_and_log_confidential,
    update_property,
    update_property_price_only,
)


class PublicCategoryListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        categories = (
            PropertyCategory.objects.filter(is_active=True)
            .annotate(
                active_count=Count(
                    "properties",
                    filter=Q(
                        properties__status=Property.Status.ACTIVE,
                        properties__is_deleted=False,
                        properties__city__province__name=DEFAULT_PROVINCE,
                        properties__city__is_active=True,
                    ),
                )
            )
            .order_by("sort_order")
        )
        return Response(PropertyCategorySerializer(categories, many=True).data)


def _get_valid_document_types() -> set[str]:
    opts = DynamicFieldOption.objects.filter(
        field__key="document_type", is_active=True
    ).values_list("value", "label_fa")
    valid: set[str] = set()
    for val, label in opts:
        valid.add(val)
        if label:
            valid.add(label)
    return valid


class PublicPropertyListView(APIView):
    """Public list returning ONLY active East Azerbaijan properties with full server-side filters."""

    permission_classes = [AllowAny]

    def get(self, request):
        cleaned = validate_search_filters(
            request.query_params, valid_document_types=_get_valid_document_types()
        )
        qs = build_public_property_queryset(cleaned, force_featured=False)
        paginator = KashanehPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = PropertyPublicSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class PublicFeaturedPropertyListView(APIView):
    """Featured list returning ONLY active + is_featured=True properties (separate publishing rule)."""

    permission_classes = [AllowAny]

    def get(self, request):
        cleaned = validate_search_filters(
            request.query_params, valid_document_types=_get_valid_document_types()
        )
        qs = build_public_property_queryset(cleaned, force_featured=True)
        paginator = KashanehPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = PropertyPublicSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class PublicPropertyFilterRangesView(APIView):
    """Dynamic min/max price, deposit, rent, and area bounds from active listings (Redis-cached)."""

    permission_classes = [AllowAny]

    def get(self, request):
        cleaned = validate_search_filters(
            request.query_params, valid_document_types=_get_valid_document_types()
        )
        payload = dict(compute_dynamic_filter_ranges())
        if cleaned.category:
            payload["selected_area_range"] = payload["area_ranges_by_category"].get(cleaned.category)
            if cleaned.deal_type:
                payload["selected_price_range"] = (
                    payload["price_ranges_by_category_deal"]
                    .get(cleaned.category, {})
                    .get(cleaned.deal_type)
                )
        return Response(payload)


class PublicPropertyDetailView(APIView):
    """Public detail accessible ONLY if property status is active in East Azerbaijan."""

    permission_classes = [AllowAny]

    def get(self, request, code_or_slug: str):
        prop = get_object_or_404(
            Property.objects.filter(
                status=Property.Status.ACTIVE,
                is_deleted=False,
                city__province__name=DEFAULT_PROVINCE,
                city__is_active=True,
            )
            .select_related("category", "city", "city__province", "district")
            .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items"),
            Q(slug=code_or_slug) | Q(code__iexact=code_or_slug),
        )
        from apps.analytics.services import extract_client_ip, record_property_view

        if record_property_view(
            prop=prop,
            ip_address=extract_client_ip(request),
            user_agent=str(request.META.get("HTTP_USER_AGENT") or ""),
        ):
            prop.refresh_from_db(fields=["views_count"])
        return Response(PropertyPublicSerializer(prop).data)


class AdminPropertyCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def get(self, request):
        include_deleted = str(request.query_params.get("include_deleted") or "").strip().lower() in {
            "1",
            "true",
            "yes",
        }
        qs = (
            (Property.objects.all() if include_deleted else Property.objects.filter(is_deleted=False))
            .select_related("category", "city", "city__province", "district", "assignee_admin")
            .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
        )
        status_filter = request.query_params.get("status")
        if status_filter and status_filter != "all":
            qs = qs.filter(status=status_filter)
        cat = request.query_params.get("category")
        if cat and cat != "all":
            qs = qs.filter(category__slug=cat)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(code__icontains=search))
        return Response(PropertyAdminListSerializer(qs[:200], many=True).data)

    def post(self, request):
        serializer = PropertyWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        idem_key = request.META.get("HTTP_IDEMPOTENCY_KEY") or request.data.get("idempotency_key")
        actor = request.user.account

        def _create():
            prop = create_property(actor=actor, data=serializer.validated_data)
            return status.HTTP_201_CREATED, PropertyAdminListSerializer(prop).data

        code, payload = execute_idempotent_admin_action(
            idempotency_key=idem_key,
            scope="property_create",
            actor_key=str(actor.id),
            payload_for_hash=serializer.validated_data,
            callback=_create,
        )
        return Response(payload, status=code)


class AdminPropertyDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def get(self, request, property_id):
        prop = get_object_or_404(
            Property.objects.select_related(
                "category", "city", "city__province", "district", "assignee_admin"
            ).prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items"),
            id=property_id,
            is_deleted=False,
        )
        return Response(PropertyAdminListSerializer(prop).data)

    def put(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
        serializer = PropertyWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        expected_version = d.get("expected_version") if d.get("expected_version") is not None else d.get("version")
        updated = update_property(
            prop=prop,
            actor=request.user.account,
            data=d,
            expected_version=expected_version,
        )
        return Response(PropertyAdminListSerializer(updated).data)

    def patch(self, request, property_id):
        return self.put(request, property_id)

    def delete(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
        updated = change_property_status(
            prop=prop,
            new_status=Property.Status.PENDING_DELETION,
            actor=request.user.account,
            reason="انتقال به وضعیت در انتظار حذف ۲۴ ساعته",
        )
        return Response(PropertyAdminListSerializer(updated).data)


class AdminPropertyDuplicateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def post(self, request, property_id):
        source = get_object_or_404(Property, id=property_id)
        idem_key = request.META.get("HTTP_IDEMPOTENCY_KEY") or request.data.get("idempotency_key")
        actor = request.user.account

        def _dup():
            created = duplicate_property(source=source, actor=actor)
            return status.HTTP_201_CREATED, PropertyAdminListSerializer(created).data

        code, payload = execute_idempotent_admin_action(
            idempotency_key=idem_key,
            scope=f"property_duplicate:{property_id}",
            actor_key=str(actor.id),
            payload_for_hash={"property_id": str(property_id)},
            callback=_dup,
        )
        return Response(payload, status=code)


class AdminPropertyStatusView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        serializer = PropertyStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        expected_version = d.get("expected_version") if d.get("expected_version") is not None else d.get("version")
        updated = change_property_status(
            prop=prop,
            new_status=d["status"],
            actor=request.user.account,
            reason=d.get("reason", ""),
            expected_version=expected_version,
        )
        return Response(PropertyAdminListSerializer(updated).data)


class AdminPropertyCancelDeletionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        updated = cancel_pending_deletion(prop=prop, actor=request.user.account)
        return Response(PropertyAdminListSerializer(updated).data)


class AdminPendingDeletionListView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def get(self, request):
        now = timezone.now()
        qs = (
            Property.objects.filter(status=Property.Status.PENDING_DELETION, is_deleted=False)
            .select_related("category", "city", "city__province", "district", "assignee_admin")
            .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
            .order_by("scheduled_purge_at")
        )
        items = []
        for prop in qs:
            serialized = PropertyAdminListSerializer(prop).data
            remaining = (
                max(0, int((prop.scheduled_purge_at - now).total_seconds()))
                if prop.scheduled_purge_at
                else None
            )
            serialized["remaining_seconds"] = remaining
            items.append(serialized)
        return Response({"count": len(items), "results": items})


class AdminPropertyPurgeNowView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        if prop.status != Property.Status.PENDING_DELETION:
            raise ValidationError(
                {"status": "حذف دائمی فقط برای املاکی مجاز است که در وضعیت در انتظار حذف قرار دارند."}
            )
        try:
            outcome = permanently_purge_property(
                prop.id, enforce_due=False, actor_label=request.user.account.username
            )
        except PhysicalMediaDeletionError as exc:
            err = APIException(str(exc))
            err.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
            raise err from exc

        return Response(
            {
                "outcome": outcome,
                "message": "آگهی و تمامی فایل های رسانه مرتبط به صورت دائمی و فیزیکی حذف شدند.",
            }
        )


class AdminPropertyBulkStatusView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def post(self, request):
        serializer = PropertyBulkStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        props = Property.objects.filter(id__in=d["property_ids"], is_deleted=False)
        count = 0
        for prop in props:
            change_property_status(
                prop=prop,
                new_status=d["status"],
                actor=request.user.account,
                reason=d.get("reason", "تغییر گروهی وضعیت"),
            )
            count += 1
        return Response({"updated_count": count, "status": d["status"]})


class AdminPropertyPriceView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def patch(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        serializer = PropertyPriceUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        expected_version = d.get("expected_version") if d.get("expected_version") is not None else d.get("version")
        updated = update_property_price_only(
            prop=prop,
            actor=request.user.account,
            price=d.get("price", 0),
            deposit=d.get("deposit", 0),
            monthly_rent=d.get("monthly_rent", 0),
            price_per_meter=d.get("price_per_meter"),
            note=d.get("note", ""),
            expected_version=expected_version,
        )
        return Response(PropertyAdminListSerializer(updated).data)


class AdminPropertyHistoryView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanManageProperties]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        price_hist = prop.price_history.select_related("changed_by").all()
        status_hist = prop.status_history.select_related("changed_by").all()
        return Response(
            {
                "price_history": PropertyPriceHistorySerializer(price_hist, many=True).data,
                "status_history": PropertyStatusHistorySerializer(status_hist, many=True).data,
            }
        )


class AdminPropertyConfidentialView(APIView):
    """Strictly guarded confidential endpoint writing mandatory ConfidentialAccessLog."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [CanAccessConfidential]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        conf = read_and_log_confidential(prop=prop, actor=request.user.account)
        return Response(PropertyConfidentialSerializer(conf).data)

    def put(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        serializer = PropertyConfidentialWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        conf = update_and_log_confidential(
            prop=prop, actor=request.user.account, payload=serializer.validated_data
        )
        return Response(PropertyConfidentialSerializer(conf).data)


class PublicPropertyLocationView(APIView):
    """Public approximate property location ONLY (NEVER exposes exact coordinates or address)."""

    permission_classes = [AllowAny]

    def get(self, request, code_or_slug: str):
        lookup = Q(slug=code_or_slug) | Q(code__iexact=code_or_slug)
        try:
            lookup = lookup | Q(id=uuid.UUID(str(code_or_slug)))
        except ValueError:
            pass

        prop = get_object_or_404(
            Property.objects.filter(
                status=Property.Status.ACTIVE,
                is_deleted=False,
                city__province__name=DEFAULT_PROVINCE,
                city__is_active=True,
            ).select_related("city", "district"),
            lookup,
        )

        pub_lat = prop.public_latitude if prop.public_latitude is not None else prop.approx_lat
        pub_lng = prop.public_longitude if prop.public_longitude is not None else prop.approx_lng
        has_location = bool(prop.location_selected and pub_lat is not None and pub_lng is not None)

        return Response(
            {
                "property_id": str(prop.id),
                "code": prop.code,
                "location_selected": has_location,
                "public_latitude": float(pub_lat) if has_location else None,
                "public_longitude": float(pub_lng) if has_location else None,
                "public_location_label": prop.public_location_label,
                "city": prop.city.name,
                "district": prop.district.name if prop.district else "",
                "is_approximate": True,
            }
        )


class AdminPropertyLocationView(APIView):
    """Authorized admin endpoint for exact and approximate property location CRUD."""

    authentication_classes = [AdminJWTAuthentication]

    def get_permissions(self):
        if self.request.method == "GET":
            return [HasAdminPermission("properties", "confidential")]
        return [CanManageProperties()]

    def _serialize_admin_location(self, prop: Property, conf) -> dict:
        exact_lat = conf.latitude if conf.latitude is not None else conf.exact_lat
        exact_lng = conf.longitude if conf.longitude is not None else conf.exact_lng
        pub_lat = prop.public_latitude if prop.public_latitude is not None else prop.approx_lat
        pub_lng = prop.public_longitude if prop.public_longitude is not None else prop.approx_lng
        return {
            "property_id": str(prop.id),
            "code": prop.code,
            "location_selected": bool(prop.location_selected),
            "latitude": float(exact_lat) if exact_lat is not None else None,
            "longitude": float(exact_lng) if exact_lng is not None else None,
            "public_latitude": float(pub_lat) if pub_lat is not None else None,
            "public_longitude": float(pub_lng) if pub_lng is not None else None,
        }

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        conf = read_and_log_confidential(prop=prop, actor=request.user.account)
        return Response(self._serialize_admin_location(prop, conf))

    def _upsert(self, request, property_id, http_status: int):
        prop = get_object_or_404(Property, id=property_id)
        serializer = PropertyLocationWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if d.get("property_id") and str(d["property_id"]) != str(prop.id):
            raise ValidationError(
                {"property_id": "شناسه ملک در بدنه درخواست با آدرس مطابقت ندارد."}
            )
        updated_prop, updated_conf = set_property_location(
            prop=prop,
            actor=request.user.account,
            latitude=d["latitude"],
            longitude=d["longitude"],
        )
        return Response(self._serialize_admin_location(updated_prop, updated_conf), status=http_status)

    def post(self, request, property_id):
        return self._upsert(request, property_id, status.HTTP_201_CREATED)

    def put(self, request, property_id):
        return self._upsert(request, property_id, status.HTTP_200_OK)

    def patch(self, request, property_id):
        return self._upsert(request, property_id, status.HTTP_200_OK)

    def delete(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        updated_prop, updated_conf = clear_property_location(prop=prop, actor=request.user.account)
        return Response(self._serialize_admin_location(updated_prop, updated_conf))


class AdminDynamicFieldCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def get(self, request):
        fields = DynamicFieldDefinition.objects.prefetch_related("categories", "options").all()
        return Response(DynamicFieldDefinitionSerializer(fields, many=True).data)

    def post(self, request):
        serializer = DynamicFieldWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        fdef = DynamicFieldDefinition.objects.create(
            key=d["key"],
            label_fa=d["label_fa"],
            field_type=d["field_type"],
            is_active=d["is_active"],
            is_filterable=d["is_filterable"],
            is_public=d["is_public"],
            sort_order=d["sort_order"],
        )
        if d["category_slugs"]:
            cats = PropertyCategory.objects.filter(slug__in=d["category_slugs"])
            fdef.categories.set(cats)
        return Response(DynamicFieldDefinitionSerializer(fdef).data, status=status.HTTP_201_CREATED)


class AdminDynamicFieldDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def patch(self, request, field_id):
        fdef = get_object_or_404(DynamicFieldDefinition, id=field_id)
        serializer = DynamicFieldWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        for attr in ("label_fa", "is_active", "is_filterable", "is_public", "sort_order"):
            if attr in d:
                setattr(fdef, attr, d[attr])
        fdef.save()
        if "category_slugs" in d:
            fdef.categories.set(PropertyCategory.objects.filter(slug__in=d["category_slugs"]))
        return Response(DynamicFieldDefinitionSerializer(fdef).data)

    def delete(self, request, field_id):
        # Soft-deactivate instead of destroying prior PropertyDynamicValue data!
        fdef = get_object_or_404(DynamicFieldDefinition, id=field_id)
        fdef.is_active = False
        fdef.save(update_fields=["is_active", "updated_at"])
        return Response({"message": "فیلد پویا بدون حذف داده های قبلی غیرفعال شد."})


class AdminDynamicFieldOptionCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def post(self, request, field_id):
        fdef = get_object_or_404(DynamicFieldDefinition, id=field_id)
        serializer = DynamicFieldOptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        opt = DynamicFieldOption.objects.create(field=fdef, **serializer.validated_data)
        return Response(DynamicFieldOptionSerializer(opt).data, status=status.HTTP_201_CREATED)


class AdminDynamicFieldOptionDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("coding")]

    def patch(self, request, option_id):
        opt = get_object_or_404(DynamicFieldOption, id=option_id)
        serializer = DynamicFieldOptionSerializer(opt, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, option_id):
        opt = get_object_or_404(DynamicFieldOption, id=option_id)
        opt.is_active = False
        opt.save(update_fields=["is_active", "updated_at"])
        return Response({"message": "گزینه بدون حذف داده های قبلی غیرفعال شد."})


class NeshanSearchProxyView(APIView):
    """Rate-limited backend proxy to Neshan Place Search API (keeps Web Service key server-side)."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "neshan_search"

    def get(self, request):
        term = request.query_params.get("q") or request.query_params.get("term") or ""
        lat = request.query_params.get("lat")
        lng = request.query_params.get("lng")
        try:
            payload = search_neshan_places_v3(term=term, lat=lat, lng=lng)
        except ValueError as exc:
            raise ValidationError({"q": str(exc)}) from exc
        except NeshanConfigError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except NeshanUpstreamError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(
            {
                "count": payload["count"],
                "results": payload["items"],
                "provider": "neshan",
            }
        )


class NeshanReverseProxyView(APIView):
    """Rate-limited backend proxy to Neshan Reverse Geocoding API."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "neshan_search"

    def get(self, request):
        lat = request.query_params.get("lat")
        lng = request.query_params.get("lng")
        if lat is None or lng is None:
            raise ValidationError({"detail": "پارامترهای lat و lng الزامی هستند."})
        try:
            result = reverse_geocode_neshan(lat=lat, lng=lng)
        except ValueError as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        except NeshanConfigError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except NeshanUpstreamError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(result)


class AdminSavedLocationCollectionView(APIView):
    """Admin-only saved locations collection completely isolated from properties."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("saved_locations")]

    def get(self, request):
        qs = SavedLocation.objects.select_related("created_by").filter(is_deleted=False)
        search = (request.query_params.get("search") or request.query_params.get("q") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))
        return Response({"results": SavedLocationSerializer(qs, many=True).data})

    def post(self, request):
        serializer = SavedLocationWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        actor = request.user.account
        loc = SavedLocation.objects.create(
            name=d["name"],
            latitude=d["latitude"],
            longitude=d["longitude"],
            description=d.get("description", ""),
            created_by=actor,
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="saved_locations",
            actor_type="admin",
            actor_label=actor.username,
            action="ثبت مکان ذخیره شده مدیریتی",
            details=f"{loc.name} ({loc.latitude}, {loc.longitude})",
        )
        return Response(SavedLocationSerializer(loc).data, status=status.HTTP_201_CREATED)


class AdminSavedLocationDetailView(APIView):
    """Admin-only detail/update/delete for saved locations (never touches Property locations)."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("saved_locations")]

    def get(self, request, location_id):
        loc = get_object_or_404(SavedLocation.objects.select_related("created_by"), id=location_id, is_deleted=False)
        return Response(SavedLocationSerializer(loc).data)

    def put(self, request, location_id):
        loc = get_object_or_404(SavedLocation, id=location_id, is_deleted=False)
        serializer = SavedLocationWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        loc.name = d["name"]
        loc.latitude = d["latitude"]
        loc.longitude = d["longitude"]
        loc.description = d.get("description", "")
        loc.save(update_fields=["name", "latitude", "longitude", "description", "updated_at"])
        actor = request.user.account
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="saved_locations",
            actor_type="admin",
            actor_label=actor.username,
            action="ویرایش مکان ذخیره شده مدیریتی",
            details=f"{loc.name} ({loc.latitude}, {loc.longitude})",
        )
        return Response(SavedLocationSerializer(loc).data)

    def patch(self, request, location_id):
        loc = get_object_or_404(SavedLocation, id=location_id, is_deleted=False)
        serializer = SavedLocationWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        for field in ("name", "latitude", "longitude", "description"):
            if field in d:
                setattr(loc, field, d[field])
        loc.save()
        actor = request.user.account
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="saved_locations",
            actor_type="admin",
            actor_label=actor.username,
            action="بروزرسانی مکان ذخیره شده مدیریتی",
            details=f"{loc.name} ({loc.latitude}, {loc.longitude})",
        )
        return Response(SavedLocationSerializer(loc).data)

    def delete(self, request, location_id):
        loc = get_object_or_404(SavedLocation, id=location_id, is_deleted=False)
        name = loc.name
        loc_id_str = str(loc.id)
        loc.delete()
        actor = request.user.account
        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="saved_locations",
            actor_type="admin",
            actor_label=actor.username,
            action="حذف مکان ذخیره شده مدیریتی",
            details=f"{name} ({loc_id_str})",
        )
        return Response({"deleted": True, "id": loc_id_str})

