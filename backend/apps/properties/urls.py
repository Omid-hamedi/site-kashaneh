"""URL routes for public and admin properties, dynamic fields, pricing, and confidential info."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminDynamicFieldCollectionView,
    AdminDynamicFieldDetailView,
    AdminDynamicFieldOptionCreateView,
    AdminDynamicFieldOptionDetailView,
    AdminPendingDeletionListView,
    AdminPropertyBulkStatusView,
    AdminPropertyCancelDeletionView,
    AdminPropertyCollectionView,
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
    NeshanReverseProxyView,
    NeshanSearchProxyView,
    PublicCategoryListView,
    PublicFeaturedPropertyListView,
    PublicPropertyDetailView,
    PublicPropertyFilterRangesView,
    PublicPropertyListView,
    PublicPropertyLocationView,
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
    # Neshan search & reverse geocoding proxy + independent admin saved locations
    path("neshan/search/", NeshanSearchProxyView.as_view(), name="neshan-search"),
    path("neshan/reverse/", NeshanReverseProxyView.as_view(), name="neshan-reverse"),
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
