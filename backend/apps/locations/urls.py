"""URL routes for East Azerbaijan location metadata (/api/v1/locations/)."""
from __future__ import annotations

from django.urls import path

from .views import PublicAvailableLocationsMetaView, PublicLocationListView

urlpatterns = [
    path("locations/", PublicLocationListView.as_view(), name="public-locations"),
    path(
        "locations/available/",
        PublicAvailableLocationsMetaView.as_view(),
        name="public-locations-available",
    ),
]
