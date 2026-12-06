"""URL routes for property coding management (/api/v1/admin/coding/)."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminCodeHistoryListView,
    AdminPrefixCollectionView,
    AdminPrefixDetailView,
)

urlpatterns = [
    path("admin/coding/prefixes/", AdminPrefixCollectionView.as_view(), name="admin-coding-prefixes"),
    path(
        "admin/coding/prefixes/<str:prefix>/",
        AdminPrefixDetailView.as_view(),
        name="admin-coding-prefix-detail",
    ),
    path("admin/coding/history/", AdminCodeHistoryListView.as_view(), name="admin-coding-history"),
]
