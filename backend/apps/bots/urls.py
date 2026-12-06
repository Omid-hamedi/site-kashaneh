"""URL routes for Telegram and Rubika bot management and internal menu gateway."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminBotConfigDetailView,
    AdminBotConfigListView,
    AdminBotConnectionCheckView,
    AdminBotJobListView,
    AdminBotPreviewView,
    AdminBotPublishView,
    BotInternalCommandGatewayView,
)

urlpatterns = [
    path("admin/bots/", AdminBotConfigListView.as_view(), name="admin-bots-list"),
    path(
        "admin/bots/publications/",
        AdminBotJobListView.as_view(),
        name="admin-bots-publications",
    ),
    path(
        "admin/bots/jobs/",
        AdminBotJobListView.as_view(),
        name="admin-bots-jobs",
    ),
    path(
        "admin/bots/<str:platform>/",
        AdminBotConfigDetailView.as_view(),
        name="admin-bots-detail",
    ),
    path(
        "admin/bots/<str:platform>/check/",
        AdminBotConnectionCheckView.as_view(),
        name="admin-bots-check",
    ),
    path(
        "admin/bots/<str:platform>/preview/",
        AdminBotPreviewView.as_view(),
        name="admin-bots-preview",
    ),
    path(
        "admin/bots/<str:platform>/publish/",
        AdminBotPublishView.as_view(),
        name="admin-bots-publish",
    ),
    path(
        "bots/internal/<str:platform>/command/",
        BotInternalCommandGatewayView.as_view(),
        name="bots-internal-command",
    ),
]
