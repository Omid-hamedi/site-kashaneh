"""URL routes for public and admin properties, dynamic fields, OpenFreeMap configuration, and confidential info."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminConfidentialMapShareDetailView,
    AdminDynamicFieldCollectionView,
    AdminDynamicFieldDetailView,
    AdminDynamicFieldOptionCreateView,
    AdminDynamicFieldOptionDetailView,
    AdminMapConfigResetView,
    AdminMapConfigView,
    AdminMapStyleActivateView,
    AdminMapStyleCollectionView,
    AdminMapStyleDeleteView,
    AdminMapStyleTestView,
    AdminPendingDeletionListView,
    AdminPropertyBulkStatusView,
    AdminPropertyCancelDeletionView,
    AdminPropertyCollectionView,
    AdminPropertyConfidentialMapShareCreateView,
    AdminPropertyConfidentialMapView,
    AdminPropertyConfidentialView,
    AdminPropertyDetailView,
    AdminPropertyDuplicateView,
    AdminPropertyHistoryView,
    AdminPropertyLocationView,
    AdminPropertyPriceView,
    AdminPropertyPurgeNowView,
    AdminPropertyStatusView,
    AdminSavedLocationCollectionView,
    AdminSavedLocationDetailView,
    MapDivisionsCitiesView,
    MapDivisionsProvincesView,
    MapGeocodeProxyView,
    MapMeasureView,
    MapReverseProxyView,
    MapRouteProxyView,
    MapSearchProxyView,
    MapServiceStatusView,
    PublicCategoryListView,
    PublicFeaturedPropertyListView,
    PublicMapConfigView,
    PublicPropertyDetailView,
    PublicPropertyFilterRangesView,
    PublicPropertyListView,
    PublicPropertyLocationView,
    SharedConfidentialMapVerifyView,
    SharedConfidentialMapView,
)

urlpatterns = [
    # Public read-only endpoints
    path("categories/", PublicCategoryListView.as_view(), name="public-categories"),
    path("properties/", PublicPropertyListView.as_view(), name="public-properties"),
    path(
        "properties/featured/",
        PublicFeaturedPropertyListView.as_view(),
        name="public-properties-featured",
    ),
    path(
        "properties/filter-ranges/",
        PublicPropertyFilterRangesView.as_view(),
        name="public-properties-filter-ranges",
    ),
    path(
        "properties/<str:code_or_slug>/",
        PublicPropertyDetailView.as_view(),
        name="public-property-detail",
    ),
    path(
        "properties/<str:code_or_slug>/location/",
        PublicPropertyLocationView.as_view(),
        name="public-property-location",
    ),
    # Admin properties & actions
    path("admin/properties/", AdminPropertyCollectionView.as_view(), name="admin-properties"),
    path(
        "admin/properties/pending-deletion/",
        AdminPendingDeletionListView.as_view(),
        name="admin-properties-pending-deletion",
    ),
    path(
        "admin/properties/bulk-status/",
        AdminPropertyBulkStatusView.as_view(),
        name="admin-properties-bulk-status",
    ),
    path(
        "admin/properties/<uuid:property_id>/",
        AdminPropertyDetailView.as_view(),
        name="admin-property-detail",
    ),
    path(
        "admin/properties/<uuid:property_id>/duplicate/",
        AdminPropertyDuplicateView.as_view(),
        name="admin-property-duplicate",
    ),
    path(
        "admin/properties/<uuid:property_id>/status/",
        AdminPropertyStatusView.as_view(),
        name="admin-property-status",
    ),
    path(
        "admin/properties/<uuid:property_id>/cancel-deletion/",
        AdminPropertyCancelDeletionView.as_view(),
        name="admin-property-cancel-deletion",
    ),
    path(
        "admin/properties/<uuid:property_id>/purge-now/",
        AdminPropertyPurgeNowView.as_view(),
        name="admin-property-purge-now",
    ),
    path(
        "admin/properties/<uuid:property_id>/price/",
        AdminPropertyPriceView.as_view(),
        name="admin-property-price",
    ),
    path(
        "admin/properties/<uuid:property_id>/history/",
        AdminPropertyHistoryView.as_view(),
        name="admin-property-history",
    ),
    path(
        "admin/properties/<uuid:property_id>/confidential/",
        AdminPropertyConfidentialView.as_view(),
        name="admin-property-confidential",
    ),
    path(
        "admin/properties/<uuid:property_id>/confidential-map/",
        AdminPropertyConfidentialMapView.as_view(),
        name="admin-property-confidential-map",
    ),
    path(
        "admin/properties/<uuid:property_id>/confidential-map/shares/",
        AdminPropertyConfidentialMapShareCreateView.as_view(),
        name="admin-property-confidential-map-shares",
    ),
    path(
        "admin/confidential-map-shares/<uuid:share_id>/",
        AdminConfidentialMapShareDetailView.as_view(),
        name="admin-confidential-map-share-detail",
    ),
    path(
        "shared-confidential-map/<str:token>/",
        SharedConfidentialMapView.as_view(),
        name="shared-confidential-map",
    ),
    path(
        "shared-confidential-map/<str:token>/verify/",
        SharedConfidentialMapVerifyView.as_view(),
        name="shared-confidential-map-verify",
    ),
    path(
        "admin/properties/<uuid:property_id>/location/",
        AdminPropertyLocationView.as_view(),
        name="admin-property-location",
    ),
    # Admin dynamic fields & options
    path(
        "admin/dynamic-fields/",
        AdminDynamicFieldCollectionView.as_view(),
        name="admin-dynamic-fields",
    ),
    path(
        "admin/dynamic-fields/<uuid:field_id>/",
        AdminDynamicFieldDetailView.as_view(),
        name="admin-dynamic-field-detail",
    ),
    path(
        "admin/dynamic-fields/<uuid:field_id>/options/",
        AdminDynamicFieldOptionCreateView.as_view(),
        name="admin-dynamic-field-options",
    ),
    path(
        "admin/dynamic-fields/options/<uuid:option_id>/",
        AdminDynamicFieldOptionDetailView.as_view(),
        name="admin-dynamic-field-option-detail",
    ),
    # OpenFreeMap + MapLibre config, styles, Nominatim/Photon geocoding, OSRM routing, geodesic measure, divisions
    path("map/config/", PublicMapConfigView.as_view(), name="public-map-config"),
    path("admin/map/config/", AdminMapConfigView.as_view(), name="admin-map-config"),
    path("admin/map/config/reset/", AdminMapConfigResetView.as_view(), name="admin-map-config-reset"),
    path("admin/map/styles/", AdminMapStyleCollectionView.as_view(), name="admin-map-styles"),
    path("admin/map/styles/test/", AdminMapStyleTestView.as_view(), name="admin-map-styles-test"),
    path(
        "admin/map/styles/<str:style_id>/activate/",
        AdminMapStyleActivateView.as_view(),
        name="admin-map-style-activate",
    ),
    path(
        "admin/map/styles/<str:style_id>/",
        AdminMapStyleDeleteView.as_view(),
        name="admin-map-style-delete",
    ),
    path("map/status/", MapServiceStatusView.as_view(), name="map-status"),
    path("map/search/", MapSearchProxyView.as_view(), name="map-search"),
    path("map/reverse/", MapReverseProxyView.as_view(), name="map-reverse"),
    path("map/geocode/", MapGeocodeProxyView.as_view(), name="map-geocode"),
    path("map/route/", MapRouteProxyView.as_view(), name="map-route"),
    path("map/measure/", MapMeasureView.as_view(), name="map-measure"),
    path(
        "map/divisions/provinces/",
        MapDivisionsProvincesView.as_view(),
        name="map-divisions-provinces",
    ),
    path(
        "map/divisions/provinces/<str:province_id>/cities/",
        MapDivisionsCitiesView.as_view(),
        name="map-divisions-cities",
    ),
    path(
        "admin/saved-locations/",
        AdminSavedLocationCollectionView.as_view(),
        name="admin-saved-locations",
    ),
    path(
        "admin/saved-locations/<uuid:location_id>/",
        AdminSavedLocationDetailView.as_view(),
        name="admin-saved-location-detail",
    ),
]
