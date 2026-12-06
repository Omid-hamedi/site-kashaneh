"""CMS domain helpers for published public payloads and audited admin updates."""
from __future__ import annotations

from typing import Any

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog
from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from apps.properties.serializers import PropertyPublicSerializer

from .models import (
    AboutContactConfig,
    HeroSlide,
    HomepageConfig,
    SeoSettings,
    SiteSettings,
    Testimonial,
)
from .serializers import (
    HomepageConfigSerializer,
    PublicHeroSlideSerializer,
    PublicSeoSummarySerializer,
    PublicSiteContactSerializer,
    PublicTestimonialSerializer,
)


DEFAULT_ABOUT_STORY_PARAGRAPHS = [
    "مجموعه املاک کاشانه با سال ها تجربه در بازار مسکن تبریز، به عنوان مشاوری امین در کنار مالکان، خریداران، مستاجران و سازندگان ایستاده است. تمرکز اصلی ما بر صحت مشخصات ملک، تفکیک شفاف شرایط مالی و جلوگیری از سردرگمی مشتریان در بازار است.",
    "در بستر دیجیتال کاشانه، هر فایل ملکی دارای کد اختصاصی یکتا، گالری تصاویر باکیفیت و مشخصات دقیق متراژ، موقعیت تقریبی و امکانات واقعی است. به جای انتشار اطلاعات ناهماهنگ، تمام جزییات توسط کارشناسان مجموعه تایید و سپس در ویترین رسمی منتشر می شوند.",
]

DEFAULT_ABOUT_CARDS = [
    {
        "id": "card-1",
        "title": "رسالت ما",
        "description": "ایجاد بستری شفاف، امن و دقیق برای معرفی فایل های واقعی ملکی در تبریز بدون اطلاعات گمراه کننده.",
        "icon": "target",
    },
    {
        "id": "card-2",
        "title": "تجربه کاربری سریع",
        "description": "جستجوی تخصصی متناسب با دسته بندی و نوع معامله، به همراه ابزارهای کاربردی برای تصمیم گیری بهتر.",
        "icon": "award",
    },
    {
        "id": "card-3",
        "title": "مشاوره تخصصی",
        "description": "همراهی گام به گام از نخستین بازدید تا تنظیم قرارداد مطمئن با کارشناسان مجرب دفتر مرکزی کاشانه.",
        "icon": "handshake",
    },
    {
        "id": "card-4",
        "title": "امنیت و حریم خصوصی",
        "description": "حفاظت از اطلاعات تماس مالکان و نشانی دقیق پلاک ها به صورت محرمانه در دفتر مرکزی مجموعه.",
        "icon": "shield",
    },
]


def get_or_create_about_contact_config() -> AboutContactConfig:
    obj, created = AboutContactConfig.objects.get_or_create(
        singleton_key="default",
        defaults={
            "about_story_paragraphs": list(DEFAULT_ABOUT_STORY_PARAGRAPHS),
            "about_cards": list(DEFAULT_ABOUT_CARDS),
        },
    )
    changed = False
    if not obj.about_story_paragraphs:
        obj.about_story_paragraphs = list(DEFAULT_ABOUT_STORY_PARAGRAPHS)
        changed = True
    if not obj.about_cards:
        obj.about_cards = list(DEFAULT_ABOUT_CARDS)
        changed = True
    if created or changed:
        obj.save()
    return obj


def get_or_create_cms_singletons() -> tuple[HomepageConfig, SiteSettings, SeoSettings]:
    homepage, _ = HomepageConfig.objects.get_or_create(singleton_key="default")
    site_settings, _ = SiteSettings.objects.get_or_create(singleton_key="default")
    seo_settings, _ = SeoSettings.objects.get_or_create(singleton_key="default")
    return homepage, site_settings, seo_settings


def _active_east_azerbaijan_qs():
    return (
        Property.objects.filter(
            status=Property.Status.ACTIVE,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
    )


def build_public_homepage_payload() -> dict[str, Any]:
    """Return ONLY published, active East Azerbaijan CMS items and approved testimonials."""
    homepage, site_settings, seo_settings = get_or_create_cms_singletons()
    active_qs = _active_east_azerbaijan_qs()

    curated_featured = list(
        homepage.featured_properties.filter(
            status=Property.Status.ACTIVE,
            is_featured=True,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
    )
    if not curated_featured:
        curated_featured = list(active_qs.filter(is_featured=True).order_by("-created_at")[:8])

    curated_latest = list(
        homepage.latest_properties.filter(
            status=Property.Status.ACTIVE,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "city__province", "district")
        .prefetch_related("dynamic_values__field", "dynamic_values__selected_option", "media_items")
    )
    if not curated_latest:
        curated_latest = list(active_qs.order_by("-created_at")[:8])

    regular_listings = list(active_qs.order_by("-created_at")[:12])
    featured_count = active_qs.filter(is_featured=True).count()

    slides = HeroSlide.objects.filter(homepage=homepage, is_active=True).order_by(
        "sort_order", "created_at"
    )
    testimonials = Testimonial.objects.filter(approved=True).order_by("sort_order", "-created_at")

    return {
        "homepage": HomepageConfigSerializer(homepage).data,
        "sections_layout": [
            "properties",
            "categories_with_featured",
            "locations",
            "latest",
            "about",
            "testimonials",
        ],
        "hero_slides": PublicHeroSlideSerializer(slides, many=True).data,
        "regular_properties": PropertyPublicSerializer(regular_listings, many=True).data,
        "featured_properties": PropertyPublicSerializer(curated_featured, many=True).data,
        "featured_count": featured_count,
        "latest_properties": PropertyPublicSerializer(curated_latest, many=True).data,
        "testimonials": PublicTestimonialSerializer(testimonials, many=True).data,
        "public_site_info": PublicSiteContactSerializer(site_settings).data,
        "seo": PublicSeoSummarySerializer(seo_settings).data,
    }


def update_homepage_config(*, actor: AdminUser, data: dict[str, Any]) -> HomepageConfig:
    homepage, _, _ = get_or_create_cms_singletons()
    text_fields = (
        "hero_badge_text",
        "featured_title",
        "featured_subtitle",
        "latest_title",
        "about_heading",
        "about_summary",
        "about_history_text",
        "footer_tagline",
        "footer_legal_note",
    )
    with transaction.atomic():
        for field in text_fields:
            if field in data:
                setattr(homepage, field, data[field])
        homepage.save()

        if "featured_property_ids" in data:
            ids = data["featured_property_ids"]
            props = list(Property.objects.filter(id__in=ids))
            if len(props) != len(set(ids)):
                raise ValidationError(
                    {"featured_property_ids": "یک یا چند شناسه ملک ویژه معتبر نیست."}
                )
            homepage.featured_properties.set(props)

        if "latest_property_ids" in data:
            ids = data["latest_property_ids"]
            props = list(Property.objects.filter(id__in=ids))
            if len(props) != len(set(ids)):
                raise ValidationError(
                    {"latest_property_ids": "یک یا چند شناسه ملک جدیدترین ها معتبر نیست."}
                )
            homepage.latest_properties.set(props)

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=actor.username,
            action="ویرایش محتوای صفحه اصلی و درباره ما",
            details="بروزرسانی HomepageConfig",
        )
    return homepage
