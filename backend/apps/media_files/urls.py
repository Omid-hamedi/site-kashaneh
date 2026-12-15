"""URL routes for secure media delivery and admin media management."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminMediaBatchView,
    AdminMediaDependenciesView,
    AdminMediaDetailView,
    AdminMediaDownloadView,
    AdminMediaLibraryCollectionView,
    AdminMediaReplaceView,
    AdminMediaSetPrimaryView,
    AdminPropertyMediaCollectionView,
    AdminPropertyMediaReorderView,
    AdminPropertyMediaZipDownloadView,
    ProtectedMediaDeliveryView,
)

urlpatterns = [
    path(
        "media/<uuid:media_id>/file/",
        ProtectedMediaDeliveryView.as_view(),
        name="protected-media-file",
    ),
    path(
        "admin/media/",
        AdminMediaLibraryCollectionView.as_view(),
        name="admin-media-library",
    ),
    path(
        "admin/media/batch/",
        AdminMediaBatchView.as_view(),
        name="admin-media-batch",
    ),
    path(
        "media/upload/",
        AdminMediaLibraryCollectionView.as_view(),
        name="media-library-upload",
    ),
    path(
        "admin/properties/<uuid:property_id>/media/",
        AdminPropertyMediaCollectionView.as_view(),
        name="admin-property-media",
    ),
    path(
        "admin/properties/<uuid:property_id>/media/reorder/",
        AdminPropertyMediaReorderView.as_view(),
        name="admin-property-media-reorder",
    ),
    path(
        "admin/properties/<uuid:property_id>/media-zip/",
        AdminPropertyMediaZipDownloadView.as_view(),
        name="admin-property-media-zip",
    ),
    path(
        "admin/media/<uuid:media_id>/replace/",
        AdminMediaReplaceView.as_view(),
        name="admin-media-replace",
    ),
    path(
        "admin/media/<uuid:media_id>/metadata/",
        AdminMediaDetailView.as_view(),
        name="admin-media-metadata",
    ),
    path(
        "admin/media/<uuid:media_id>/dependencies/",
        AdminMediaDependenciesView.as_view(),
        name="admin-media-dependencies",
    ),
    path(
        "admin/media/<uuid:media_id>/download/",
        AdminMediaDownloadView.as_view(),
        name="admin-media-download",
    ),
    path(
        "admin/media/<uuid:media_id>/set-primary/",
        AdminMediaSetPrimaryView.as_view(),
        name="admin-media-set-primary",
    ),
    path(
        "admin/media/<uuid:media_id>/",
        AdminMediaDetailView.as_view(),
        name="admin-media-detail",
    ),
]
