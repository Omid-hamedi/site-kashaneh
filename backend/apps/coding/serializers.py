"""Serializers for property code prefix settings and immutable code registry history."""
from __future__ import annotations

from rest_framework import serializers

from .models import PropertyCodeRegistry, PropertyPrefixConfig


class PropertyPrefixConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = PropertyPrefixConfig
        fields = (
            "id",
            "prefix",
            "category_slug",
            "title_fa",
            "digits_count",
            "next_sequence",
            "is_active",
            "created_at",
            "updated_at",
        )


class PropertyPrefixCreateSerializer(serializers.Serializer):
    prefix = serializers.CharField(max_length=12)
    category_slug = serializers.CharField(max_length=40)
    title_fa = serializers.CharField(max_length=80)
    digits_count = serializers.IntegerField(min_value=3, max_value=8, default=4)
    next_sequence = serializers.IntegerField(min_value=1, default=1001)


class PropertyPrefixUpdateSerializer(serializers.Serializer):
    prefix = serializers.CharField(max_length=12, required=False)
    title_fa = serializers.CharField(max_length=80, required=False)
    digits_count = serializers.IntegerField(min_value=3, max_value=8, required=False)
    next_sequence = serializers.IntegerField(min_value=1, required=False)
    is_active = serializers.BooleanField(required=False)


class PropertyCodeRegistrySerializer(serializers.ModelSerializer):
    allocated_by_username = serializers.SerializerMethodField()

    class Meta:
        model = PropertyCodeRegistry
        fields = (
            "id",
            "code",
            "prefix",
            "sequence_number",
            "property_id",
            "property_title_snapshot",
            "allocated_by_username",
            "created_at",
        )

    def get_allocated_by_username(self, obj: PropertyCodeRegistry) -> str:
        return obj.allocated_by.username if obj.allocated_by else "system"
