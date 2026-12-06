"""Public read-only location views restricted to East Azerbaijan and active properties."""
from __future__ import annotations

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .selectors import (
    get_available_locations_metadata,
    get_featured_districts_with_counts,
)
from .serializers import DistrictLocationSerializer


class PublicLocationListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        districts = get_featured_districts_with_counts()
        return Response(DistrictLocationSerializer(districts, many=True).data)


class PublicAvailableLocationsMetaView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(get_available_locations_metadata())
