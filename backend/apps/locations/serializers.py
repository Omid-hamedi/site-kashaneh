"""Serializers for public location lists (approximate coordinates only)."""
from __future__ import annotations

from rest_framework import serializers

from .models import District


class DistrictLocationSerializer(serializers.ModelSerializer):
    city = serializers.CharField(source="city.name", read_only=True)
    province = serializers.CharField(source="city.province.name", read_only=True)
    property_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = District
        fields = (
            "id",
            "slug",
            "name",
            "city",
            "province",
            "description",
            "center_approx_lat",
            "center_approx_lng",
            "property_count",
        )
