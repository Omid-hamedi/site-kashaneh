"""Public and admin serializers for manageable CMS content, slides, and testimonials."""
from __future__ import annotations

from rest_framework import serializers

from .models import (
    AboutContactConfig,
    HeroSlide,
    HomepageConfig,
    SeoSettings,
    SiteSettings,
    Testimonial,
)


class PublicSiteContactSerializer(serializers.ModelSerializer):
    """Strictly public site identity, contact phones, working hours, social links, and map center."""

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
            "items_per_page",
        )


class PublicSeoSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = SeoSettings
        fields = (
            "site_title_template",
            "default_title",
            "default_description",
            "og_site_name",
            "enable_schema_markup",
            "enable_canonical_urls",
        )


class HeroSlideSerializer(serializers.ModelSerializer):
    class Meta:
        model = HeroSlide
        fields = (
            "id",
            "title",
            "subtitle",
            "cta_label",
            "cta_link",
            "image_url",
            "property_code",
            "sort_order",
            "is_active",
            "created_at",
        )


class PublicHeroSlideSerializer(serializers.ModelSerializer):
    class Meta:
        model = HeroSlide
        fields = (
            "id",
            "title",
            "subtitle",
            "cta_label",
            "cta_link",
            "image_url",
            "property_code",
            "sort_order",
        )


class TestimonialSerializer(serializers.ModelSerializer):
    class Meta:
        model = Testimonial
        fields = (
            "id",
            "author_name",
            "role_or_district",
            "deal_summary",
            "quote",
            "approved",
            "sort_order",
            "created_at",
        )


class PublicTestimonialSerializer(serializers.ModelSerializer):
    class Meta:
        model = Testimonial
        fields = (
            "id",
            "author_name",
            "role_or_district",
            "deal_summary",
            "quote",
            "sort_order",
            "created_at",
        )


class HomepageWriteSerializer(serializers.Serializer):
    hero_badge_text = serializers.CharField(max_length=140, required=False, allow_blank=True)
    featured_title = serializers.CharField(max_length=140, required=False)
    featured_subtitle = serializers.CharField(max_length=220, required=False, allow_blank=True)
    latest_title = serializers.CharField(max_length=140, required=False)
    about_heading = serializers.CharField(max_length=160, required=False, allow_blank=True)
    about_summary = serializers.CharField(required=False, allow_blank=True)
    about_history_text = serializers.CharField(required=False, allow_blank=True)
    footer_tagline = serializers.CharField(max_length=220, required=False, allow_blank=True)
    footer_legal_note = serializers.CharField(required=False, allow_blank=True)
    featured_property_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=30
    )
    latest_property_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=30
    )


class HomepageConfigSerializer(serializers.ModelSerializer):
    featured_property_ids = serializers.PrimaryKeyRelatedField(
        source="featured_properties", many=True, read_only=True
    )
    latest_property_ids = serializers.PrimaryKeyRelatedField(
        source="latest_properties", many=True, read_only=True
    )

    class Meta:
        model = HomepageConfig
        fields = (
            "hero_badge_text",
            "featured_title",
            "featured_subtitle",
            "latest_title",
            "about_heading",
            "about_summary",
            "about_history_text",
            "footer_tagline",
            "footer_legal_note",
            "featured_property_ids",
            "latest_property_ids",
            "updated_at",
        )


def _validate_safe_media_url(value: str) -> str:
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    lower = cleaned.lower()
    if lower.startswith("javascript:") or lower.startswith("data:") or lower.startswith("vbscript:"):
        raise serializers.ValidationError("نشانی تصویر باید لینک معتبر http/https یا مسیر /uploads/ باشد.")
    if not (
        lower.startswith("/")
        or lower.startswith("http://")
        or lower.startswith("https://")
    ):
        raise serializers.ValidationError("نشانی تصویر معتبر نیست.")
    return cleaned


class AboutContactConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = AboutContactConfig
        fields = (
            "about_hero_badge",
            "about_hero_title",
            "about_hero_subtitle",
            "about_story_title",
            "about_story_paragraphs",
            "about_goals_title",
            "about_goals_subtitle",
            "about_cards",
            "about_office_image_url",
            "about_office_image_label",
            "about_management_section_title",
            "about_management_role_title",
            "about_management_name",
            "about_management_message",
            "about_management_image_url",
            "about_management_note",
            "contact_hero_badge",
            "contact_hero_title",
            "contact_hero_subtitle",
            "contact_form_title",
            "contact_form_subtitle",
            "contact_office_info_title",
            "contact_social_title",
            "contact_social_note",
            "contact_map_title",
            "contact_map_subtitle",
            "updated_at",
        )

    def validate_about_office_image_url(self, value: str) -> str:
        return _validate_safe_media_url(value)

    def validate_about_management_image_url(self, value: str) -> str:
        return _validate_safe_media_url(value)
