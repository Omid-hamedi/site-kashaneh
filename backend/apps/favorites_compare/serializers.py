"""Serializers for authenticated favorites and property comparison."""
from __future__ import annotations

from rest_framework import serializers

from .compare_logic import MAX_COMPARE_ITEMS


class CompareRequestSerializer(serializers.Serializer):
    property_ids = serializers.ListField(
        child=serializers.UUIDField(),
        min_length=1,
        max_length=MAX_COMPARE_ITEMS,
    )


class FavoriteToggleSerializer(serializers.Serializer):
    property_id = serializers.UUIDField()
