"""Protected media delivery endpoint and admin media library/property management views."""
from __future__ import annotations

import io
import re
import zipfile

from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, has_admin_action
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from config.central_config import load_central_config

from .models import PropertyMedia
from .serializers import (
    MediaBatchActionSerializer,
    MediaMetadataUpdateSerializer,
    MediaReorderSerializer,
    PropertyMediaSerializer,
)
from .services import (
    batch_media_operation,
    delete_property_media,
    get_media_dependencies,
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
            PropertyMedia.objects.select_related("property", "property__city", "property__city__province").filter(
                is_deleted=False
            ),
            id=media_id,
        )
        prop = media.property
        if prop is None:
            is_public_active = media.scope in {
                PropertyMedia.Scope.LIBRARY,
                PropertyMedia.Scope.CMS,
                PropertyMedia.Scope.BRAND_LOGO,
                PropertyMedia.Scope.FAVICON,
            }
        else:
            is_public_active = (
                not prop.is_deleted
                and prop.status == Property.Status.ACTIVE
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
    """Admin media library listing with property/archive filters and multi-format upload."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = PropertyMedia.objects.filter(is_deleted=False).select_related("property", "property__category").order_by("-created_at")
        scope = (request.query_params.get("scope") or "").strip()
        if scope and scope != "all":
            qs = qs.filter(scope=scope)
        media_type = (
            request.query_params.get("mediaType") or request.query_params.get("media_type") or ""
        ).strip()
        if media_type and media_type != "all":
            qs = qs.filter(media_type=media_type)
        property_code = (
            request.query_params.get("propertyCode") or request.query_params.get("property_code") or ""
        ).strip()
        if property_code:
            qs = qs.filter(property__code__icontains=property_code)
        category = (request.query_params.get("category") or "").strip()
        if category and category != "all":
            qs = qs.filter(property__category__slug=category)
        deal_type = (
            request.query_params.get("dealType") or request.query_params.get("deal_type") or ""
        ).strip()
        if deal_type and deal_type != "all":
            qs = qs.filter(property__deal_type=deal_type)
        prop_status = (
            request.query_params.get("propertyStatus") or request.query_params.get("property_status") or ""
        ).strip()
        if prop_status and prop_status != "all":
            qs = qs.filter(property__status=prop_status)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(alt_text__icontains=q)
                | Q(property__code__icontains=q)
                | Q(property__title__icontains=q)
            )
        return Response({"results": PropertyMediaSerializer(qs[:300], many=True).data})

    def post(self, request):
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "ارسال فایل در فیلد file الزامی است."})
        title = str(request.data.get("title") or "")
        alt_text = str(request.data.get("alt") or request.data.get("alt_text") or "")
        scope = str(request.data.get("scope") or PropertyMedia.Scope.LIBRARY)
        property_code = str(request.data.get("propertyCode") or request.data.get("property_code") or "").strip()
        media = upload_library_media(
            actor=request.user.account,
            uploaded_file=uploaded_file,
            title=title,
            alt_text=alt_text,
            scope=scope,
        )
        if property_code:
            media = update_media_metadata(
                media=media,
                actor=request.user.account,
                property_code=property_code,
            )
        return Response(PropertyMediaSerializer(media).data, status=status.HTTP_201_CREATED)


class AdminPropertyMediaCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
        items = PropertyMedia.objects.filter(property=prop, is_deleted=False).order_by("sort_order", "created_at")
        return Response(PropertyMediaSerializer(items, many=True).data)

    def post(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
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
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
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
        media = get_object_or_404(PropertyMedia, id=media_id, is_deleted=False)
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
        media = get_object_or_404(PropertyMedia, id=media_id, is_deleted=False)
        updated = set_primary_property_media(media=media, actor=request.user.account)
        return Response(PropertyMediaSerializer(updated).data)


class AdminMediaDependenciesView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def get(self, request, media_id):
        media = get_object_or_404(
            PropertyMedia.objects.select_related("property", "property__category"), id=media_id, is_deleted=False
        )
        return Response(get_media_dependencies(media=media))


class AdminMediaDownloadView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def get(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id)
        file_path = resolve_private_media_path(media.storage_key)
        if not file_path.exists():
            raise Http404("فایل اصلی رسانه یافت نشد.")
        ext = file_path.suffix or (".mp4" if media.media_type == "video" else ".jpg")
        safe_name = (media.title or str(media.id)).replace('"', "").replace("/", "-")
        response = FileResponse(
            open(file_path, "rb"),
            content_type=media.mime_type or "application/octet-stream",
            as_attachment=True,
            filename=f"{safe_name}{ext}",
        )
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AdminMediaBatchView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def post(self, request):
        serializer = MediaBatchActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if d["action"] == "delete" and not has_admin_action(request.user.account, "batch_media_delete"):
            raise PermissionDenied("شما مجوز حذف گروهی فایل های رسانه را ندارید.")
        result = batch_media_operation(
            actor=request.user.account,
            action=d["action"],
            media_ids=d["media_ids"],
            alt_text=d.get("alt_text", ""),
            property_code=d.get("property_code", ""),
            force_unlink=bool(d.get("force_unlink", False)),
        )
        return Response(result)


class AdminMediaDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content", "properties")]

    def patch(self, request, media_id):
        media = get_object_or_404(PropertyMedia, id=media_id, is_deleted=False)
        serializer = MediaMetadataUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        alt_val = d["alt_text"] if "alt_text" in d else d.get("alt")
        prop_code_val = d["property_code"] if "property_code" in d else d.get("propertyCode")
        updated = update_media_metadata(
            media=media,
            actor=request.user.account,
            title=d.get("title"),
            alt_text=alt_val,
            property_code=prop_code_val,
        )
        return Response(PropertyMediaSerializer(updated).data)

    def delete(self, request, media_id):
        media = get_object_or_404(
            PropertyMedia.objects.select_related("property", "property__category"), id=media_id, is_deleted=False
        )
        raw_force = (
            request.query_params.get("force_unlink")
            or request.query_params.get("forceUnlink")
            or (request.data.get("force_unlink") if isinstance(request.data, dict) else "")
        )
        force_unlink = str(raw_force or "").strip().lower() in {"1", "true", "yes"}
        delete_property_media(media=media, actor=request.user.account, force_unlink=force_unlink)
        return Response({"message": "رسانه و فایل های مرتبط با آن به صورت فیزیکی حذف شدند."})


class AdminPropertyMediaZipDownloadView(APIView):
    """Download all non-deleted archive media (images & videos) belonging strictly to one property as a ZIP."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("ad_templates", "properties", "bots")]

    def get(self, request, property_id):
        prop = get_object_or_404(Property, id=property_id, is_deleted=False)
        all_items = list(
            PropertyMedia.objects.filter(property_id=prop.id, is_deleted=False).order_by(
                "-is_primary", "sort_order", "created_at"
            )
        )
        if not all_items:
            return Response(
                {"detail": "هیچ فایل رسانه ای برای این ملک در آرشیو سرور ثبت نشده است."},
                status=status.HTTP_404_NOT_FOUND,
            )

        raw_media_ids = request.query_params.getlist("media_ids") or request.query_params.getlist("mediaIds")
        requested_ids: list[str] = []
        for entry in raw_media_ids:
            for part in str(entry).split(","):
                cleaned = part.strip()
                if cleaned and cleaned not in requested_ids:
                    requested_ids.append(cleaned)

        if requested_ids:
            by_id = {str(item.id): item for item in all_items}
            missing_ids = [mid for mid in requested_ids if mid not in by_id]
            if missing_ids:
                return Response(
                    {"detail": "شناسه رسانه انتخاب شده به این ملک تعلق ندارد."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            items = [by_id[mid] for mid in requested_ids]
        else:
            items = all_items

        resolved_entries: list[tuple[PropertyMedia, Any]] = []
        missing_files: list[str] = []
        for item in items:
            key = item.storage_key
            file_path = resolve_private_media_path(key)
            if (not file_path.exists() or not file_path.is_file()) and item.optimized_key:
                file_path = resolve_private_media_path(item.optimized_key)
            if not file_path.exists() or not file_path.is_file():
                missing_files.append(item.title or str(item.id))
                continue
            resolved_entries.append((item, file_path))

        if missing_files:
            return Response(
                {
                    "detail": "برخی فایل های رسانه این ملک روی دیسک سرور یافت نشدند یا ناقص هستند.",
                    "missing_files": missing_files,
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        buf = io.BytesIO()
        added_count = 0
        used_names: set[str] = set()
        with zipfile.ZipFile(buf, mode="w") as zf:
            for idx, (item, file_path) in enumerate(resolved_entries, start=1):
                ext = file_path.suffix.lower() or (".mp4" if item.media_type == "video" else ".jpg")
                base_raw = re.sub(r"[^a-zA-Z0-9._-]+", "-", (item.title or item.media_type or "media")).strip("-")
                if not base_raw:
                    base_raw = "video" if item.media_type == "video" else "image"
                candidate = f"{idx:02d}-{base_raw[:48]}{ext}"
                suffix_counter = 2
                while candidate in used_names:
                    candidate = f"{idx:02d}-{base_raw[:42]}-{suffix_counter}{ext}"
                    suffix_counter += 1
                used_names.add(candidate)

                compression = zipfile.ZIP_STORED if item.media_type == "video" else zipfile.ZIP_DEFLATED
                with open(file_path, "rb") as fh:
                    zf.writestr(
                        zipfile.ZipInfo(candidate),
                        fh.read(),
                        compress_type=compression,
                    )
                added_count += 1

        if added_count == 0:
            return Response(
                {"detail": "فایل های رسانه این ملک روی دیسک سرور یافت نشدند."},
                status=status.HTTP_404_NOT_FOUND,
            )

        payload = buf.getvalue()
        safe_code = re.sub(r"[^a-zA-Z0-9._-]+", "-", str(prop.code or prop.id)).strip("-") or "property"
        response = HttpResponse(payload, content_type="application/zip")
        response["Content-Disposition"] = f'attachment; filename="property-{safe_code}-media.zip"'
        response["Content-Length"] = str(len(payload))
        response["X-Media-Count"] = str(added_count)
        response["X-Content-Type-Options"] = "nosniff"
        return response
