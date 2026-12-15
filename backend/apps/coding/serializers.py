"""Serializers for property code prefix settings, reusable templates, and code registry history."""
from __future__ import annotations

from django.db.models import Q
from rest_framework import serializers

from apps.properties.models import Property

from .models import PropertyCodeRegistry, PropertyCodingTemplate, PropertyPrefixConfig
from .services import format_property_code


class PropertyPrefixConfigSerializer(serializers.ModelSerializer):
    sample_code = serializers.SerializerMethodField()
    usage_count = serializers.SerializerMethodField()

    class Meta:
        model = PropertyPrefixConfig
        fields = (
            "id",
            "prefix",
            "category_slug",
            "title_fa",
            "digits_count",
            "next_sequence",
            "separator",
            "pattern",
            "suffix",
            "include_year",
            "description",
            "template_id",
            "is_active",
            "sample_code",
            "usage_count",
            "created_at",
            "updated_at",
        )

    def get_sample_code(self, obj: PropertyPrefixConfig) -> str:
        return format_property_code(
            obj.prefix,
            obj.next_sequence,
            obj.digits_count,
            separator=obj.separator,
            pattern=obj.pattern,
            suffix=obj.suffix,
            include_year=obj.include_year,
            category_slug=obj.category_slug,
        )

    def get_usage_count(self, obj: PropertyPrefixConfig) -> int:
        return Property.objects.filter(
            Q(prefix=obj.prefix) | Q(category__slug=obj.category_slug),
            is_deleted=False,
        ).count()


class PropertyPrefixCreateSerializer(serializers.Serializer):
    prefix = serializers.CharField(max_length=12)
    category_slug = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    title_fa = serializers.CharField(max_length=80)
    digits_count = serializers.IntegerField(min_value=3, max_value=8, default=4)
    next_sequence = serializers.IntegerField(min_value=1, default=1001)
    separator = serializers.CharField(max_length=4, required=False, allow_blank=True, default="-")
    pattern = serializers.CharField(max_length=80, required=False, allow_blank=True, default="{PREFIX}{SEP}{SEQ}")
    suffix = serializers.CharField(max_length=16, required=False, allow_blank=True, default="")
    include_year = serializers.BooleanField(required=False, default=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    template_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)


class PropertyPrefixUpdateSerializer(serializers.Serializer):
    prefix = serializers.CharField(max_length=12, required=False)
    category_slug = serializers.CharField(max_length=40, required=False)
    title_fa = serializers.CharField(max_length=80, required=False)
    digits_count = serializers.IntegerField(min_value=3, max_value=8, required=False)
    next_sequence = serializers.IntegerField(min_value=1, required=False)
    separator = serializers.CharField(max_length=4, required=False, allow_blank=True)
    pattern = serializers.CharField(max_length=80, required=False, allow_blank=True)
    suffix = serializers.CharField(max_length=16, required=False, allow_blank=True)
    include_year = serializers.BooleanField(required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    template_id = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    is_active = serializers.BooleanField(required=False)


class PropertyCodingTemplateSerializer(serializers.ModelSerializer):
    sample_code = serializers.SerializerMethodField()

    class Meta:
        model = PropertyCodingTemplate
        fields = (
            "id",
            "key",
            "name",
            "description",
            "prefix_suggestion",
            "category_slug",
            "title_suggestion",
            "separator",
            "pattern",
            "digits_count",
            "start_sequence",
            "suffix",
            "include_year",
            "is_system_default",
            "is_active",
            "sample_code",
            "created_at",
            "updated_at",
        )

    def get_sample_code(self, obj: PropertyCodingTemplate) -> str:
        return format_property_code(
            obj.prefix_suggestion or "OFC",
            obj.start_sequence,
            obj.digits_count,
            separator=obj.separator,
            pattern=obj.pattern,
            suffix=obj.suffix,
            include_year=obj.include_year,
            category_slug=obj.category_slug,
        )


class PropertyCodingTemplateWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120, required=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    prefix_suggestion = serializers.CharField(max_length=12, required=False, allow_blank=True, default="OFC")
    category_slug = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    title_suggestion = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    separator = serializers.CharField(max_length=4, required=False, allow_blank=True, default="-")
    pattern = serializers.CharField(max_length=80, required=False, allow_blank=True, default="{PREFIX}{SEP}{SEQ}")
    digits_count = serializers.IntegerField(min_value=3, max_value=8, required=False, default=4)
    start_sequence = serializers.IntegerField(min_value=1, required=False, default=1001)
    suffix = serializers.CharField(max_length=16, required=False, allow_blank=True, default="")
    include_year = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False, default=True)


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
