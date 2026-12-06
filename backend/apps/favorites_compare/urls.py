"""URL routes for authenticated favorites and property comparison."""
from __future__ import annotations

from django.urls import path

from .views import (
    CustomerSavedCompareView,
    FavoriteItemView,
    FavoriteListView,
    FavoriteToggleView,
    PublicCompareView,
)

urlpatterns = [
    path("favorites/", FavoriteListView.as_view(), name="customer-favorites-list"),
    path("favorites/toggle/", FavoriteToggleView.as_view(), name="customer-favorites-toggle"),
    path(
        "favorites/<uuid:property_id>/",
        FavoriteItemView.as_view(),
        name="customer-favorite-item",
    ),
    path("compare/", PublicCompareView.as_view(), name="public-property-compare"),
    path("compare/my/", CustomerSavedCompareView.as_view(), name="customer-saved-compare"),
]
