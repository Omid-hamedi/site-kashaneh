"""URL routes for audit and confidential access logs."""
from __future__ import annotations

from django.urls import path

from .views import AdminAuditLogListView, AdminConfidentialLogListView

urlpatterns = [
    path("admin/audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-logs"),
    path(
        "admin/confidential-logs/",
        AdminConfidentialLogListView.as_view(),
        name="admin-confidential-logs",
    ),
]
