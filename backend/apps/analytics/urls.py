"""URL routes for property view deduplication and admin analytics/reports."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminAnalyticsExportView,
    AdminAnalyticsOverviewView,
    AdminPropertyAnalyticsDetailView,
    PublicPropertyViewHitView,
)

urlpatterns = [
    path(
        "properties/<str:code_or_slug>/view/",
        PublicPropertyViewHitView.as_view(),
        name="public-property-view-hit",
    ),
    path(
        "admin/analytics/overview/",
        AdminAnalyticsOverviewView.as_view(),
        name="admin-analytics-overview",
    ),
    path(
        "admin/analytics/properties/<uuid:property_id>/",
        AdminPropertyAnalyticsDetailView.as_view(),
        name="admin-analytics-property-detail",
    ),
    path(
        "admin/analytics/export/",
        AdminAnalyticsExportView.as_view(),
        name="admin-analytics-export",
    ),
]
