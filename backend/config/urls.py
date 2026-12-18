"""Root URL routing for Kashaneh Backend (/api/v1/)."""
from __future__ import annotations

from django.urls import include, path

from apps.cms_settings.settings_views import PublicRobotsTxtView, PublicSitemapXmlView
from apps.core.health import health_check_view
from apps.properties.views import (
    AdminSavedLocationCollectionView,
    AdminSavedLocationDetailView,
    MapReverseProxyView,
    MapSearchProxyView,
)

urlpatterns = [
    path("robots.txt", PublicRobotsTxtView.as_view(), name="root-robots-txt"),
    path("sitemap.xml", PublicSitemapXmlView.as_view(), name="root-sitemap-xml"),
    path("api/v1/health/", health_check_view, name="api-health-check"),
    path("api/v1/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.coding.urls")),
    path("api/v1/", include("apps.locations.urls")),
    path("api/v1/", include("apps.media_files.urls")),
    path("api/v1/", include("apps.favorites_compare.urls")),
    path("api/v1/", include("apps.analytics.urls")),
    path("api/v1/", include("apps.cms_settings.urls")),
    path("api/v1/", include("apps.bots.urls")),
    path("api/v1/", include("apps.audit.urls")),
    path("api/v1/", include("apps.properties.urls")),
    # Direct /api/ aliases for Map Search, Reverse Geocode & Admin Saved Locations
    path("api/map/search/", MapSearchProxyView.as_view(), name="api-map-search-alias"),
    path("api/map/reverse/", MapReverseProxyView.as_view(), name="api-map-reverse-alias"),
    path(
        "api/admin/saved-locations/",
        AdminSavedLocationCollectionView.as_view(),
        name="api-admin-saved-locations-alias",
    ),
    path(
        "api/admin/saved-locations/<uuid:location_id>/",
        AdminSavedLocationDetailView.as_view(),
        name="api-admin-saved-location-detail-alias",
    ),
]
