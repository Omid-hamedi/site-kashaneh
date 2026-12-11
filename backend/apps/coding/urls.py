"""URL routes for property coding management (/api/v1/admin/coding/)."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminCodeHistoryListView,
    AdminCodingPreviewView,
    AdminCodingTemplateCollectionView,
    AdminCodingTemplateDetailView,
    AdminNextPropertyCodePreviewView,
    AdminPrefixCollectionView,
    AdminPrefixDependenciesView,
    AdminPrefixDetailView,
)

urlpatterns = [
    path("admin/coding/prefixes/", AdminPrefixCollectionView.as_view(), name="admin-coding-prefixes"),
    path(
        "admin/coding/prefixes/<str:prefix>/dependencies/",
        AdminPrefixDependenciesView.as_view(),
        name="admin-coding-prefix-dependencies",
    ),
    path(
        "admin/coding/prefixes/<str:prefix>/",
        AdminPrefixDetailView.as_view(),
        name="admin-coding-prefix-detail",
    ),
    path("admin/coding/templates/", AdminCodingTemplateCollectionView.as_view(), name="admin-coding-templates"),
    path(
        "admin/coding/templates/<str:template_id>/",
        AdminCodingTemplateDetailView.as_view(),
        name="admin-coding-template-detail",
    ),
    path("admin/coding/preview/", AdminCodingPreviewView.as_view(), name="admin-coding-preview"),
    path("admin/coding/next-code/", AdminNextPropertyCodePreviewView.as_view(), name="admin-coding-next-code"),
    path("admin/coding/history/", AdminCodeHistoryListView.as_view(), name="admin-coding-history"),
]
