"""Views for site settings, SEO/robots/sitemap, commission calculator, and masked central config."""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

from django.http import HttpResponse
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

import re
from html import escape as xml_escape
from urllib.parse import urlparse

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission, IsSuperAdmin
from apps.audit.models import AuditLog
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from apps.properties.services import invalidate_property_caches
from config.central_config import load_central_config

from .commission import compute_commission_breakdown
from .models import CommissionConfig, SeoSettings, SiteSettings
from .seo_service import analyze_seo_payload, bulk_update_media_alts, suggest_property_seo
from .serializers import PublicSiteContactSerializer


def _validate_optional_social_url(value: str) -> str:
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise serializers.ValidationError("لینک شبکه اجتماعی باید با https:// یا http:// و دامنه معتبر باشد.")
    return cleaned


_PLACEHOLDER_HOSTS = {"example.com", "www.example.com", "example.org", "kashaneh-placeholder.example"}


def validate_and_normalize_public_site_url(value: str) -> str:
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    if re.search(r"[\s<>\"'`]", cleaned):
        raise serializers.ValidationError("آدرس اصلی سایت نباید شامل فاصله یا کاراکترهای غیرمجاز باشد.")
    lower = cleaned.lower()
    if lower.startswith(("javascript:", "data:", "vbscript:")):
        raise serializers.ValidationError("پروتکل آدرس اصلی سایت مجاز نیست.")
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise serializers.ValidationError("آدرس اصلی سایت باید با http:// یا https:// و دامنه معتبر وارد شود.")
    if parsed.query or parsed.fragment:
        raise serializers.ValidationError("آدرس اصلی سایت نباید شامل پارامترهای جستجو (? یا #) باشد.")
    host = (parsed.hostname or "").lower()
    if not host or host in _PLACEHOLDER_HOSTS or ("." not in host and host != "localhost"):
        raise serializers.ValidationError("دامنه آدرس اصلی سایت معتبر نیست.")
    path_clean = parsed.path.rstrip("/")
    return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}{path_clean}"


def _validate_optional_asset_url(value: str) -> str:
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    lower = cleaned.lower()
    if lower.startswith(("javascript:", "data:", "vbscript:")):
        raise serializers.ValidationError("نشانی فایل باید لینک معتبر http/https یا مسیر داخلی سرور باشد.")
    if not (lower.startswith("/") or lower.startswith("http://") or lower.startswith("https://")):
        raise serializers.ValidationError("نشانی فایل معتبر نیست.")
    return cleaned


def resolve_central_public_site_url(
    site_obj: SiteSettings | None = None,
    fallback_request: Any = None,
) -> str:
    obj = site_obj or SiteSettings.objects.filter(singleton_key="default").first()
    if obj and (obj.public_site_url or "").strip():
        try:
            normalized = validate_and_normalize_public_site_url(obj.public_site_url)
            if normalized:
                return normalized.rstrip("/")
        except serializers.ValidationError:
            pass
    cfg = load_central_config()
    if (cfg.public_site_url or "").strip():
        return str(cfg.public_site_url).strip().rstrip("/")
    if fallback_request is not None:
        try:
            origin = fallback_request.build_absolute_uri("/").rstrip("/")
            if origin:
                return origin
        except Exception:
            pass
    return "https://kashaneh.ir"


class SiteSettingsAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = (
            "brand_name",
            "tagline",
            "brand_logo_url",
            "favicon_url",
            "public_site_url",
            "primary_color",
            "secondary_color",
            "main_phone",
            "support_phone",
            "office_phone",
            "support_email",
            "office_address",
            "working_hours",
            "whatsapp_url",
            "telegram_url",
            "rubika_url",
            "instagram_url",
            "office_map_configured",
            "default_map_center",
            "default_map_zoom",
            "max_images_per_property",
            "max_video_size_mb",
            "items_per_page",
            "maintenance_mode",
            "updated_at",
        )

    def validate_public_site_url(self, value: str) -> str:
        return validate_and_normalize_public_site_url(value)

    def validate_favicon_url(self, value: str) -> str:
        return _validate_optional_asset_url(value)

    def validate_brand_logo_url(self, value: str) -> str:
        return _validate_optional_asset_url(value)

    def validate_whatsapp_url(self, value: str) -> str:
        return _validate_optional_social_url(value)

    def validate_telegram_url(self, value: str) -> str:
        return _validate_optional_social_url(value)

    def validate_rubika_url(self, value: str) -> str:
        return _validate_optional_social_url(value)

    def validate_instagram_url(self, value: str) -> str:
        return _validate_optional_social_url(value)

    def validate_max_images_per_property(self, value: int) -> int:
        if value < 1 or value > 30:
            raise serializers.ValidationError("حداکثر تعداد تصاویر هر ملک باید بین ۱ تا ۳۰ باشد.")
        return value

    def validate_max_video_size_mb(self, value: int) -> int:
        if value < 1 or value > 500:
            raise serializers.ValidationError("سقف حجم ویدئو باید بین ۱ تا ۵۰۰ مگابایت باشد.")
        return value


class CommissionConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = CommissionConfig
        fields = (
            "sale_percent_rate",
            "rent_month_factor",
            "tax_percent",
            "configurable_note",
            "updated_at",
        )

    def validate_sale_percent_rate(self, value):
        if value < 0:
            raise serializers.ValidationError("نرخ درصد فروش نمی تواند منفی باشد.")
        return value

    def validate_rent_month_factor(self, value):
        if value < 0:
            raise serializers.ValidationError("ضریب ماهانه اجاره نمی تواند منفی باشد.")
        return value

    def validate_tax_percent(self, value):
        if value < 0:
            raise serializers.ValidationError("درصد مالیات نمی تواند منفی باشد.")
        return value


class CommissionCalculateInputSerializer(serializers.Serializer):
    deal_type = serializers.ChoiceField(choices=Property.DealType.choices)
    price = serializers.IntegerField(min_value=0, required=False, default=0)
    deposit = serializers.IntegerField(min_value=0, required=False, default=0)
    monthly_rent = serializers.IntegerField(min_value=0, required=False, default=0)
    parties_count = serializers.IntegerField(min_value=1, max_value=2, required=False, default=2)


class SeoSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SeoSettings
        fields = (
            "site_title_template",
            "default_title",
            "default_description",
            "default_keywords",
            "og_site_name",
            "default_og_title",
            "default_og_description",
            "og_default_image",
            "property_title_pattern",
            "property_description_pattern",
            "default_schema_type",
            "enable_schema_markup",
            "enable_canonical_urls",
            "auto_generate_sitemap",
            "robots_txt",
            "google_site_verification",
            "updated_at",
        )

    def validate_google_site_verification(self, value: str) -> str:
        import re

        cleaned = (value or "").strip()
        if not cleaned:
            return ""
        match = re.search(r'content\s*=\s*["\']([^"\']+)["\']', cleaned, flags=re.IGNORECASE)
        if match:
            cleaned = match.group(1).strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{8,128}", cleaned):
            raise serializers.ValidationError(
                "کد تایید Google Search Console نامعتبر است. فقط مقدار content را وارد کنید."
            )
        return cleaned


class PublicCommissionConfigView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        cfg_obj, _ = CommissionConfig.objects.get_or_create(singleton_key="default")
        return Response(CommissionConfigSerializer(cfg_obj).data)


class PublicCommissionCalculateView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = CommissionCalculateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        cfg_obj, _ = CommissionConfig.objects.get_or_create(singleton_key="default")
        try:
            res = compute_commission_breakdown(
                deal_type=d["deal_type"],
                sale_percent_rate=float(cfg_obj.sale_percent_rate),
                rent_month_factor=float(cfg_obj.rent_month_factor),
                tax_percent=float(cfg_obj.tax_percent),
                price=d["price"],
                deposit=d["deposit"],
                monthly_rent=d["monthly_rent"],
                parties_count=d["parties_count"],
            )
        except ValueError as exc:
            raise ValidationError({"non_field_errors": [str(exc)]}) from exc
        return Response(asdict(res))


class PublicSiteSettingsView(APIView):
    """Public read-only identity, favicon, central public_site_url, and office contact info."""

    permission_classes = [AllowAny]

    def get(self, request):
        site_obj, _ = SiteSettings.objects.get_or_create(singleton_key="default")
        data = dict(PublicSiteContactSerializer(site_obj).data)
        data["effective_public_site_url"] = resolve_central_public_site_url(site_obj, request)
        return Response(data)


def _sync_robots_with_central_sitemap(raw_robots: str, base_url: str, include_sitemap: bool) -> str:
    disallow_defaults = [
        "/admin/",
        "/admin/login",
        "/login",
        "/register",
        "/signup",
        "/forgot-password",
        "/reset-password",
        "/favorites",
        "/compare",
        "/my-requests",
        "/shared/",
        "/api/",
    ]
    lines = [
        line.rstrip()
        for line in (raw_robots or "").splitlines()
        if not line.strip().lower().startswith("sitemap:")
    ]
    base_lines = lines if any(l.strip() for l in lines) else [
        "User-agent: *",
        "Allow: /",
    ]
    lower_set = {l.strip().lower() for l in base_lines}
    for path_item in disallow_defaults:
        directive = f"Disallow: {path_item}"
        if directive.lower() not in lower_set:
            base_lines.append(directive)
    if include_sitemap and base_url:
        base_lines.append(f"Sitemap: {base_url.rstrip('/')}/sitemap.xml")
    return "\n".join(base_lines).strip() + "\n"


def _build_central_sitemap_urls(base_url: str) -> list[dict[str, str]]:
    clean_base = base_url.rstrip("/")
    static_defs = [
        ("/", "daily", "1.0"),
        ("/properties", "daily", "0.9"),
        ("/properties/special", "daily", "0.85"),
        ("/properties/category/apartment", "daily", "0.85"),
        ("/properties/category/courtyard", "daily", "0.85"),
        ("/properties/category/shop", "daily", "0.8"),
        ("/properties/category/villa_garden", "daily", "0.8"),
        ("/properties/category/land", "daily", "0.8"),
        ("/properties/category/industrial", "daily", "0.75"),
        ("/tools", "weekly", "0.7"),
        ("/tools/calculator", "weekly", "0.7"),
        ("/tools/commission", "weekly", "0.7"),
        ("/submit-ad", "weekly", "0.75"),
        ("/about", "monthly", "0.65"),
        ("/contact", "monthly", "0.65"),
        ("/faq", "monthly", "0.65"),
        ("/terms", "monthly", "0.4"),
        ("/privacy", "monthly", "0.4"),
    ]
    static_urls = [
        {"loc": f"{clean_base}{path}", "lastmod": "", "changefreq": freq, "priority": prio}
        for path, freq, prio in static_defs
    ]
    active_props = Property.objects.filter(
        status=Property.Status.ACTIVE,
        is_deleted=False,
        no_index=False,
        city__province__name=DEFAULT_PROVINCE,
        city__is_active=True,
    ).values("slug", "code", "updated_at")[:1000]

    prop_urls = [
        {
            "loc": f"{clean_base}/properties/{p['slug'] or p['code']}",
            "lastmod": p["updated_at"].isoformat(),
            "changefreq": "daily",
            "priority": "0.8",
        }
        for p in active_props
    ]
    return static_urls + prop_urls


class PublicRobotsTxtView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        seo_obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        site_obj = SiteSettings.objects.filter(singleton_key="default").first()
        base_url = resolve_central_public_site_url(site_obj, request)
        content = _sync_robots_with_central_sitemap(
            seo_obj.robots_txt,
            base_url,
            bool(seo_obj.auto_generate_sitemap),
        )
        return HttpResponse(content, content_type="text/plain; charset=utf-8")


class PublicSitemapDataView(APIView):
    """Returns ONLY active East Azerbaijan public listing slugs/codes for dynamic sitemap generation."""

    permission_classes = [AllowAny]

    def get(self, request):
        seo_obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        site_obj = SiteSettings.objects.filter(singleton_key="default").first()
        base = resolve_central_public_site_url(site_obj, request)
        if not seo_obj.auto_generate_sitemap:
            return Response({"enabled": False, "base_url": base, "count": 0, "urls": []})

        urls = _build_central_sitemap_urls(base)
        return Response({"enabled": True, "base_url": base, "count": len(urls), "urls": urls})


class PublicSitemapXmlView(APIView):
    """Serve live XML sitemap derived directly from SiteSettings.public_site_url and active listings."""

    permission_classes = [AllowAny]

    def get(self, request):
        seo_obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        site_obj = SiteSettings.objects.filter(singleton_key="default").first()
        base = resolve_central_public_site_url(site_obj, request)
        if not seo_obj.auto_generate_sitemap:
            xml_empty = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n'
            return HttpResponse(xml_empty, content_type="application/xml; charset=utf-8")

        items = _build_central_sitemap_urls(base)
        url_nodes = []
        for entry in items:
            lastmod_tag = f"<lastmod>{xml_escape(entry['lastmod'])}</lastmod>" if entry.get("lastmod") else ""
            freq_tag = f"<changefreq>{xml_escape(entry['changefreq'])}</changefreq>" if entry.get("changefreq") else ""
            prio_tag = f"<priority>{xml_escape(entry['priority'])}</priority>" if entry.get("priority") else ""
            url_nodes.append(
                f"  <url><loc>{xml_escape(entry['loc'])}</loc>{lastmod_tag}{freq_tag}{prio_tag}</url>"
            )
        xml_body = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(url_nodes)
            + "\n</urlset>\n"
        )
        return HttpResponse(xml_body, content_type="application/xml; charset=utf-8")


class AdminSiteSettingsView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        obj, _ = SiteSettings.objects.get_or_create(singleton_key="default")
        return Response(SiteSettingsAdminSerializer(obj).data)

    def put(self, request):
        obj, _ = SiteSettings.objects.get_or_create(singleton_key="default")
        serializer = SiteSettingsAdminSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="settings",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تنظیمات عمومی سایت",
            details=f"changed_fields={','.join(sorted(serializer.validated_data.keys()))}",
        )
        invalidate_property_caches()
        return Response(SiteSettingsAdminSerializer(updated).data)

    def patch(self, request):
        return self.put(request)


class AdminCommissionConfigView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        obj, _ = CommissionConfig.objects.get_or_create(singleton_key="default")
        return Response(CommissionConfigSerializer(obj).data)

    def put(self, request):
        obj, _ = CommissionConfig.objects.get_or_create(singleton_key="default")
        serializer = CommissionConfigSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="commission",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تعرفه کمیسیون",
            details=(
                f"sale={updated.sale_percent_rate}%, "
                f"rent_factor={updated.rent_month_factor}, tax={updated.tax_percent}%"
            ),
        )
        return Response(CommissionConfigSerializer(updated).data)

    def patch(self, request):
        return self.put(request)


class AdminSeoSettingsView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("settings")]

    def get(self, request):
        obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        return Response(SeoSettingsSerializer(obj).data)

    def put(self, request):
        obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        serializer = SeoSettingsSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="seo",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تنظیمات SEO",
            details="SeoSettings updated",
        )
        return Response(SeoSettingsSerializer(updated).data)

    def patch(self, request):
        return self.put(request)


class AdminCentralConfigMaskedView(APIView):
    """SuperAdmin inspection of central config with ALL secrets strictly masked."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        cfg = load_central_config()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="settings",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="مشاهده پیکربندی مرکزی ماسک شده",
            details="All secrets masked",
        )
        return Response(
            {
                "config": cfg.to_masked_admin_dict(),
                "placeholder_secrets": cfg.validate_production_secrets(),
            },
            status=status.HTTP_200_OK,
        )


class AdminSeoAnalyzeView(APIView):
    """Real deterministic 13-point SEO analysis + cross-site duplicate check."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_action("manage_seo", "settings", "content", "properties")]

    def post(self, request):
        d = request.data if isinstance(request.data, dict) else {}
        result = analyze_seo_payload(
            title=str(d.get("title") or d.get("seo_title") or ""),
            description=str(d.get("description") or d.get("seo_description") or ""),
            keywords=d.get("keywords") if isinstance(d.get("keywords"), list) else d.get("seo_keywords"),
            slug=str(d.get("slug") or ""),
            og_title=str(d.get("og_title") or d.get("ogTitle") or ""),
            og_description=str(d.get("og_description") or d.get("ogDescription") or ""),
            og_image_url=str(d.get("og_image_url") or d.get("ogImageUrl") or ""),
            schema_type=str(d.get("schema_type") or d.get("schemaType") or "RealEstateListing"),
            schema_enabled=bool(d.get("schema_enabled", d.get("enableSchemaMarkup", True))),
            canonical_url=str(d.get("canonical_url") or d.get("canonicalUrl") or ""),
            images=d.get("images") if isinstance(d.get("images"), list) else [],
            property_id=str(d.get("property_id") or d.get("propertyId") or "") or None,
            content_text=str(d.get("content_text") or d.get("contentText") or ""),
        )
        return Response(result, status=status.HTTP_200_OK)


class AdminSeoSuggestView(APIView):
    """Auto-suggest SEO title, meta description, keywords, and slug from property fields."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_action("manage_seo", "settings", "content", "properties")]

    def post(self, request):
        d = request.data if isinstance(request.data, dict) else {}
        seo_obj, _ = SeoSettings.objects.get_or_create(singleton_key="default")
        result = suggest_property_seo(
            title=str(d.get("title") or ""),
            category=str(d.get("category") or "apartment"),
            deal_type=str(d.get("deal_type") or d.get("dealType") or "sale"),
            city=str(d.get("city") or "تبریز"),
            district=str(d.get("district") or ""),
            area=d.get("area"),
            land_area=d.get("land_area") or d.get("landArea"),
            price=d.get("price"),
            deposit=d.get("deposit"),
            monthly_rent=d.get("monthly_rent") or d.get("monthlyRent"),
            code=str(d.get("code") or ""),
            title_pattern=seo_obj.property_title_pattern,
            description_pattern=seo_obj.property_description_pattern,
        )
        return Response(result, status=status.HTTP_200_OK)


class AdminSeoBulkAltView(APIView):
    """Bulk update image alt text across PropertyMedia records."""

    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_action("manage_seo", "settings", "content")]

    def post(self, request):
        updates = request.data.get("updates") if isinstance(request.data, dict) else []
        if not isinstance(updates, list):
            raise ValidationError({"updates": "لیست بروزرسانی alt باید آرایه باشد."})
        result = bulk_update_media_alts(updates=updates)
        invalidate_property_caches()
        return Response(result, status=status.HTTP_200_OK)
