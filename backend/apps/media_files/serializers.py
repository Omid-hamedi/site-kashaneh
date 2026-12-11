"""Serializers for public and admin property/library media items (never exposing raw disk keys)."""
from __future__ import annotations

from rest_framework import serializers

from .models import PropertyMedia


class PropertyMediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    optimized_url = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()
    property_code = serializers.SerializerMethodField()
    linked_properties = serializers.SerializerMethodField()
    usage_count = serializers.SerializerMethodField()

    class Meta:
        model = PropertyMedia
        fields = (
            "id",
            "scope",
            "title",
            "property_code",
            "linked_properties",
            "usage_count",
            "media_type",
            "mime_type",
            "file_size_bytes",
            "width",
            "height",
            "duration_sec",
            "sort_order",
            "is_primary",
            "alt_text",
            "url",
            "optimized_url",
            "thumbnail_url",
            "created_at",
        )

    def get_property_code(self, obj: PropertyMedia) -> str:
        return obj.property.code if obj.property_id else ""

    def get_linked_properties(self, obj: PropertyMedia) -> list[dict]:
        if not obj.property_id or not obj.property:
            return []
        p = obj.property
        return [
            {
                "id": str(p.id),
                "code": p.code,
                "title": p.title,
                "category": p.category.slug if p.category_id else "",
                "deal_type": p.deal_type,
                "status": p.status,
            }
        ]

    def get_usage_count(self, obj: PropertyMedia) -> int:
        return 1 if obj.property_id else 0

    def get_url(self, obj: PropertyMedia) -> str:
        return f"/api/v1/media/{obj.id}/file/?variant=original"

    def get_optimized_url(self, obj: PropertyMedia) -> str:
        variant = "optimized" if obj.optimized_key else "original"
        return f"/api/v1/media/{obj.id}/file/?variant={variant}"

    def get_thumbnail_url(self, obj: PropertyMedia) -> str:
        variant = "thumbnail" if obj.thumbnail_key else "original"
        return f"/api/v1/media/{obj.id}/file/?variant={variant}"


class MediaReorderSerializer(serializers.Serializer):
    media_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=60
    )


class MediaMetadataUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=180, required=False, allow_blank=True)
    alt_text = serializers.CharField(max_length=220, required=False, allow_blank=True)
    alt = serializers.CharField(max_length=220, required=False, allow_blank=True)
    property_code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    propertyCode = serializers.CharField(max_length=40, required=False, allow_blank=True)


class MediaBatchActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("delete", "update_alt", "link_property"))
    media_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100
    )
    alt_text = serializers.CharField(max_length=220, required=False, allow_blank=True, default="")
    property_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    force_unlink = serializers.BooleanField(required=False, default=False)
