"""Protected media delivery endpoint and admin media library/property management views."""
from __future__ import annotations

from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from config.central_config import load_central_config

from .models import PropertyMedia
from .serializers import (
    MediaMetadataUpdateSerializer,
    MediaReorderSerializer,
    PropertyMediaSerializer,
)
from .services import (
    delete_property_media,
    reorder_property_media,
    replace_property_media,
    set_primary_property_media,
    update_media_metadata,
    upload_library_media,
    upload_property_media,
)
from .storage import resolve_private_media_path


class ProtectedMediaDeliveryView(APIView):
    """
    Serve property/CMS media ONLY via authorization check:
    - Publicly readable if CMS/library/brand_logo OR property is active in East Azerbaijan.
    - Non-public properties or request attachments require Admin JWT.
    """

    permission_classes = [AllowAny]

    def get(self, request, media_id):
        media = get_object_or_404(
            PropertyMedia.objects.select_related("property", "property__city", "property__city__province"),
            id=media_id,
        )
        prop = media.property
        if prop is None:
            is_public_active = media.scope in {
                PropertyMedia.Scope.LIBRARY,
                PropertyMedia.Scope.CMS,
                PropertyMedia.Scope.BRAND_LOGO,
            }
        else:
            is_public_active = (
                prop.status == Property.Status.ACTIVE
                and prop.city.province.name == DEFAULT_PROVINCE
                and prop.city.is_active
            )

        if not is_public_active:
            auth_result = AdminJWTAuthentication().authenticate(request)
            if not auth_result:
                raise PermissionDenied("دسترسی به رسانه آگهی غیرعمومی فقط برای مدیران مجاز است.")

        variant = (request.query_params.get("variant") or "optimized").strip().lower()
        if variant == "thumbnail" and media.thumbnail_key:
            key = media.thumbnail_key
            mime = "image/webp" if key.endswith(".webp") else media.mime_type
        elif variant == "optimized" and media.optimized_key:
            key = media.optimized_key
            mime = "image/webp" if key.endswith(".webp") else media.mime_type
        else:
            key = media.storage_key
            mime = media.mime_type

        cfg = load_central_config()
        if cfg.media.use_x_accel_redirect:
            response = HttpResponse(content_type=mime)
            response["X-Accel-Redirect"] = f"/internal-protected-media/{key}"
            response["X-Content-Type-Options"] = "nosniff"
            return response

        file_path = resolve_private_media_path(key)
        if not file_path.exists():
            raise Http404("فایل رسانه یافت نشد.")
        response = FileResponse(open(file_path, "rb"), content_type=mime)
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AdminMediaLibraryCollectionView(APIView):
    """Admin media library listing and standalone multi-format upload (images & videos)."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = PropertyMedia.objects.select_related("property").order_by("-created_at")
        scope = (request.query_params.get("scope") or "").strip()
        if scope and scope != "all":
            qs = qs.filter(scope=scope)
        media_type = (request.query_params.get("mediaType") or "").strip()
        if media_type and media_type != "all":
            qs = qs.filter(media_type=media_type)
        return Response({"results": PropertyMediaSerializer(qs[:200], many=True).data})

    def post(self, request):
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "ارسال فایل در فیلد file الزامی است."})
        title = str(request.data.get("title") or "")
        alt_text = str(request.data.get("alt") or request.data.get("alt_text") or "")
        scope = str(request.data.get("scope") or PropertyMedia.Scope.LIBRARY)
        media = upload_library_media(
            actor=request.user.account,
            uploaded_file=uploaded_file,
            title=title,
            alt_text=alt_text,
            scope=scope,
        )
        return Response(PropertyMediaSerializer(media).data, status=status.HTTP_201_CREATED)


class AdminPropertyMediaCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        items = PropertyMedia.objects.filter(property=prop).order_by("sort_order", "created_at")
        return Response(PropertyMediaSerializer(items, many=True).data)

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "ارسال فایل در فیلد file الزامی است."})
        alt_text = str(request.data.get("alt_text") or "")
        is_primary = str(request.data.get("is_primary") or "").lower() in {"1", "true", "yes"}
        media = upload_property_media(
            prop=prop,
            actor=request.user.account,
            uploaded_file=uploaded_file,
            alt_text=alt_text,
            is_primary=is_primary,
        )
        return Response(PropertyMediaSerializer(media).data, status=status.HTTP_201_CREATED)


class AdminPropertyMediaReorderView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id)
        serializer = MediaReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        items = reorder_property_media(
            prop=prop,
            actor=request.user.account,
            media_ids=serializer.validated_data["media_ids"],
        )
        return Response(PropertyMediaSerializer(items, many=True).data)


class AdminMediaReplaceView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]
    parser_classes = [MultiPartParser, FormParser]

    def put(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "ارسال فایل جدید الزامی است."})
        alt_text = request.data.get("alt_text")
        updated = replace_property_media(
            media=media,
            actor=request.user.account,
            uploaded_file=uploaded_file,
            alt_text=str(alt_text) if alt_text is not None else None,
        )
        return Response(PropertyMediaSerializer(updated).data)

    def post(self, request, media_id):
        return self.put(request, media_id)


class AdminMediaSetPrimaryView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def post(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id)
        updated = set_primary_property_media(media=media, actor=request.user.account)
        return Response(PropertyMediaSerializer(updated).data)


class AdminMediaDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def patch(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id)
        serializer = MediaMetadataUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = update_media_metadata(
            media=media,
            actor=request.user.account,
            title=serializer.validated_data.get("title"),
            alt_text=serializer.validated_data.get("alt_text"),
        )
        return Response(PropertyMediaSerializer(updated).data)

    def delete(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id)
        delete_property_media(media=media, actor=request.user.account)
        return Response({"message": "رسانه و فایل های مرتبط با آن به صورت فیزیکی حذف شدند."})
