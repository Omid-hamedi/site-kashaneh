"""URL routes for audit and confidential access logs."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminAuditLogListView,
    AdminConfidentialLogListView,
    AdminDataPurgeAuditLogListView,
    AdminDataPurgeCandidatesView,
    AdminDataPurgeDependenciesView,
    AdminDataPurgePermanentDeleteView,
    AdminDataPurgeRecycleBinView,
    AdminDataPurgeRestoreView,
    AdminDataPurgeSoftDeleteView,
    AdminDataPurgeSummaryView,
    AdminLogCleanupRunListView,
    AdminLogCleanupRunView,
    AdminLogCleanupSettingsView,
    AdminLogCleanupSummaryView,
)

urlpatterns = [
    path("admin/audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-logs"),
    path(
        "admin/confidential-logs/",
        AdminConfidentialLogListView.as_view(),
        name="admin-confidential-logs",
    ),
    path("admin/data-purge/summary/", AdminDataPurgeSummaryView.as_view(), name="admin-data-purge-summary"),
    path("admin/data-purge/candidates/", AdminDataPurgeCandidatesView.as_view(), name="admin-data-purge-candidates"),
    path("admin/data-purge/recycle-bin/", AdminDataPurgeRecycleBinView.as_view(), name="admin-data-purge-recycle-bin"),
    path("admin/data-purge/soft-delete/", AdminDataPurgeSoftDeleteView.as_view(), name="admin-data-purge-soft-delete"),
    path("admin/data-purge/restore/", AdminDataPurgeRestoreView.as_view(), name="admin-data-purge-restore"),
    path("admin/data-purge/dependencies/", AdminDataPurgeDependenciesView.as_view(), name="admin-data-purge-dependencies"),
    path("admin/data-purge/permanent-delete/", AdminDataPurgePermanentDeleteView.as_view(), name="admin-data-purge-permanent-delete"),
    path("admin/data-purge/audit-logs/", AdminDataPurgeAuditLogListView.as_view(), name="admin-data-purge-audit-logs"),
    path("admin/log-cleanup/summary/", AdminLogCleanupSummaryView.as_view(), name="admin-log-cleanup-summary"),
    path("admin/log-cleanup/settings/", AdminLogCleanupSettingsView.as_view(), name="admin-log-cleanup-settings"),
    path("admin/log-cleanup/run/", AdminLogCleanupRunView.as_view(), name="admin-log-cleanup-run"),
    path("admin/log-cleanup/runs/", AdminLogCleanupRunListView.as_view(), name="admin-log-cleanup-runs"),
]
