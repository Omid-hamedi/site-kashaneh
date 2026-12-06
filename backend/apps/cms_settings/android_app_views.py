"""Public and admin views for Android mobile app download links, metadata, and analytics."""
from __future__ import annotations

from django.db.models import F
from django.http import HttpResponseRedirect
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, IsAdminOrSuperAdmin
from apps.audit.models import AuditLog
from config.central_config import load_central_config

from .android_app_validators import (
    AndroidDownloadValidationError,
    is_safe_apk_url_silent,
    is_safe_bazaar_url_silent,
    validate_apk_download_url,
    validate_bazaar_url,
    validate_sha256_checksum,
)
from .models import AndroidAppSettings


class AndroidAppSettingsAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = AndroidAppSettings
        fields = (
            "app_title",
            "version_name",
            "version_code",
            "release_notes",
            "file_size_label",
            "sha256_checksum",
            "direct_download_enabled",
            "apk_download_url",
            "bazaar_download_enabled",
            "bazaar_url",
            "modal_open_count",
            "direct_download_clicks",
            "bazaar_redirect_clicks",
            "updated_at",
        )
        read_only_fields = (
            "modal_open_count",
            "direct_download_clicks",
            "bazaar_redirect_clicks",
            "updated_at",
        )

    def validate_version_code(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("کد نسخه اپلیکیشن باید عدد صحیح مثبت باشد.")
        return value

    def validate_apk_download_url(self, value: str) -> str:
        try:
            return validate_apk_download_url(value)
        except AndroidDownloadValidationError as exc:
            raise serializers.ValidationError(exc.message) from exc

    def validate_bazaar_url(self, value: str) -> str:
        try:
            return validate_bazaar_url(value)
        except AndroidDownloadValidationError as exc:
            raise serializers.ValidationError(exc.message) from exc

    def validate_sha256_checksum(self, value: str) -> str:
        try:
            return validate_sha256_checksum(value)
        except AndroidDownloadValidationError as exc:
            raise serializers.ValidationError(exc.message) from exc


class AndroidAppTrackSerializer(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=("modal_open", "direct_download", "bazaar_redirect")
    )


def get_or_create_android_settings() -> AndroidAppSettings:
    obj, _ = AndroidAppSettings.objects.get_or_create(singleton_key="default")
    return obj


def build_public_android_app_payload(obj: AndroidAppSettings | None = None) -> dict[str, object]:
    """
    Build normalized Android app download metadata combining DB settings and .env defaults.
    Every external download link is re-validated before exposing to clients.
    """
    record = obj or get_or_create_android_settings()
    env_cfg = load_central_config().android_app

    raw_apk_url = (record.apk_download_url or "").strip() or env_cfg.apk_download_url
    raw_bazaar_url = (record.bazaar_url or "").strip() or env_cfg.bazaar_url

    safe_apk_url = is_safe_apk_url_silent(raw_apk_url)
    safe_bazaar_url = is_safe_bazaar_url_silent(raw_bazaar_url)

    direct_enabled = bool(record.direct_download_enabled or env_cfg.direct_download_enabled)
    bazaar_enabled = bool(record.bazaar_download_enabled or env_cfg.bazaar_download_enabled)

    direct_available = bool(direct_enabled and safe_apk_url)
    bazaar_available = bool(bazaar_enabled and safe_bazaar_url)

    return {
        "app_title": (record.app_title or "").strip() or env_cfg.app_title,
        "version_name": (record.version_name or "").strip() or env_cfg.version_name,
        "version_code": record.version_code or env_cfg.version_code,
        "release_notes": (record.release_notes or "").strip() or env_cfg.release_notes,
        "file_size_label": (record.file_size_label or "").strip() or env_cfg.file_size_label,
        "sha256_checksum": (record.sha256_checksum or "").strip(),
        "direct": {
            "enabled": direct_enabled,
            "available": direct_available,
            "url": safe_apk_url if direct_available else "",
            "redirect_path": "/api/v1/app/android/direct/" if direct_available else "",
            "status_label": "آماده دانلود" if direct_available else "به زودی",
        },
        "bazaar": {
            "enabled": bazaar_enabled,
            "available": bazaar_available,
            "url": safe_bazaar_url if bazaar_available else "",
            "redirect_path": "/api/v1/app/android/bazaar/" if bazaar_available else "",
            "status_label": "دریافت از کافه بازار" if bazaar_available else "به زودی",
        },
        "stats": {
            "modal_open_count": record.modal_open_count,
            "direct_download_clicks": record.direct_download_clicks,
            "bazaar_redirect_clicks": record.bazaar_redirect_clicks,
        },
        "updated_at": record.updated_at.isoformat() if record.updated_at else None,
    }


class PublicAndroidAppInfoView(APIView):
    """Public endpoint returning dynamic Android APK and Cafe Bazaar availability and metadata."""

    permission_classes = [AllowAny]

    def get(self, request):
        obj = get_or_create_android_settings()
        return Response(build_public_android_app_payload(obj), status=status.HTTP_200_OK)


class PublicAndroidAppTrackView(APIView):
    """Records modal open, direct APK download click, and Cafe Bazaar redirect click counters."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = AndroidAppTrackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        obj = get_or_create_android_settings()
        payload = build_public_android_app_payload(obj)

        if action == "modal_open":
            AndroidAppSettings.objects.filter(pk=obj.pk).update(
                modal_open_count=F("modal_open_count") + 1
            )
        elif action == "direct_download":
            if not payload["direct"]["available"]:
                return Response(
                    {"detail": "دانلود مستقیم نسخه Android در حال حاضر فعال یا تنظیم نشده است."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            AndroidAppSettings.objects.filter(pk=obj.pk).update(
                direct_download_clicks=F("direct_download_clicks") + 1
            )
        elif action == "bazaar_redirect":
            if not payload["bazaar"]["available"]:
                return Response(
                    {"detail": "لینک کافه بازار در حال حاضر فعال یا تنظیم نشده است."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            AndroidAppSettings.objects.filter(pk=obj.pk).update(
                bazaar_redirect_clicks=F("bazaar_redirect_clicks") + 1
            )

        obj.refresh_from_db()
        return Response(
            {
                "action": action,
                "stats": {
                    "modal_open_count": obj.modal_open_count,
                    "direct_download_clicks": obj.direct_download_clicks,
                    "bazaar_redirect_clicks": obj.bazaar_redirect_clicks,
                },
            },
            status=status.HTTP_200_OK,
        )


class PublicAndroidDirectRedirectView(APIView):
    """Atomically tracks direct download click and redirects safely to the validated APK URL."""

    permission_classes = [AllowAny]

    def get(self, request):
        obj = get_or_create_android_settings()
        payload = build_public_android_app_payload(obj)
        safe_url = str(payload["direct"]["url"])
        if not payload["direct"]["available"] or not safe_url:
            return Response(
                {"detail": "فایل APK برای دانلود مستقیم هنوز فعال یا تنظیم نشده است."},
                status=status.HTTP_404_NOT_FOUND,
            )
        AndroidAppSettings.objects.filter(pk=obj.pk).update(
            direct_download_clicks=F("direct_download_clicks") + 1
        )
        return HttpResponseRedirect(safe_url)


class PublicAndroidBazaarRedirectView(APIView):
    """Atomically tracks Cafe Bazaar click and redirects safely to the validated cafebazaar.ir URL."""

    permission_classes = [AllowAny]

    def get(self, request):
        obj = get_or_create_android_settings()
        payload = build_public_android_app_payload(obj)
        safe_url = str(payload["bazaar"]["url"])
        if not payload["bazaar"]["available"] or not safe_url:
            return Response(
                {"detail": "لینک فروشگاه کافه بازار هنوز فعال یا تنظیم نشده است."},
                status=status.HTTP_404_NOT_FOUND,
            )
        AndroidAppSettings.objects.filter(pk=obj.pk).update(
            bazaar_redirect_clicks=F("bazaar_redirect_clicks") + 1
        )
        return HttpResponseRedirect(safe_url)


class AdminAndroidAppSettingsView(APIView):
    """Central Admin management endpoint for Android app version, APK/Bazaar links, and analytics."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings", legacy_contract=IsAdminOrSuperAdmin)]

    def get(self, request):
        obj = get_or_create_android_settings()
        return Response(build_public_android_app_payload(obj), status=status.HTTP_200_OK)

    def put(self, request):
        obj = get_or_create_android_settings()
        serializer = AndroidAppSettingsAdminSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="settings",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تنظیمات دانلود اپلیکیشن Android",
            details=(
                f"version={updated.version_name or '-'}, "
                f"direct_enabled={updated.direct_download_enabled}, "
                f"bazaar_enabled={updated.bazaar_download_enabled}"
            ),
        )
        return Response(build_public_android_app_payload(updated), status=status.HTTP_200_OK)

    def patch(self, request):
        return self.put(request)
