"""URL routes for customer and independent admin authentication, custom RBAC roles, and panel preferences (/api/v1/)."""
from __future__ import annotations

from django.urls import path

from .views import (
    AdminAccountDetailView,
    AdminAccountsCollectionView,
    AdminLoginView,
    AdminLogoutView,
    AdminPanelPreferenceResetView,
    AdminPanelPreferenceView,
    AdminRefreshTokenView,
    AdminRoleAuditListView,
    AdminRoleCollectionView,
    AdminRoleDetailView,
    AdminSessionListView,
    AdminSessionRevokeView,
    AdminSessionVerifyView,
    AdminSmsCreditView,
    AdminSmsLinesView,
    AdminSmsLogDeliveryCheckView,
    AdminSmsLogListView,
    AdminSmsSettingsView,
    AdminSmsTemplateCollectionView,
    AdminSmsTemplateDetailView,
    AdminSmsTestConnectionView,
    AdminTOTPDisableView,
    AdminTOTPSetupView,
    AdminTOTPVerifyView,
    AdminUserLoginEventListView,
    CustomerLoginOTPView,
    CustomerLoginPasswordView,
    CustomerLogoutView,
    CustomerOTPRequestView,
    CustomerPasswordResetConfirmView,
    CustomerPasswordResetRequestView,
    CustomerRefreshTokenView,
    CustomerRegisterView,
    CustomerVerifyPhoneView,
)

customer_urlpatterns = [
    path("auth/register/", CustomerRegisterView.as_view(), name="customer-register"),
    path("auth/otp/request/", CustomerOTPRequestView.as_view(), name="customer-otp-request"),
    path("auth/verify-phone/", CustomerVerifyPhoneView.as_view(), name="customer-verify-phone"),
    path("auth/login/", CustomerLoginPasswordView.as_view(), name="customer-login"),
    path("auth/login-otp/", CustomerLoginOTPView.as_view(), name="customer-login-otp"),
    path("auth/refresh/", CustomerRefreshTokenView.as_view(), name="customer-refresh"),
    path("auth/logout/", CustomerLogoutView.as_view(), name="customer-logout"),
    path(
        "auth/password-reset/",
        CustomerPasswordResetRequestView.as_view(),
        name="customer-password-reset",
    ),
    path(
        "auth/password-reset/confirm/",
        CustomerPasswordResetConfirmView.as_view(),
        name="customer-password-reset-confirm",
    ),
]

admin_auth_urlpatterns = [
    path("admin/auth/login/", AdminLoginView.as_view(), name="admin-login"),
    path("admin/auth/refresh/", AdminRefreshTokenView.as_view(), name="admin-refresh"),
    path("admin/auth/logout/", AdminLogoutView.as_view(), name="admin-logout"),
    path("admin/auth/session-check/", AdminSessionVerifyView.as_view(), name="admin-session-check"),
    path("admin/auth/totp/setup/", AdminTOTPSetupView.as_view(), name="admin-totp-setup"),
    path("admin/auth/totp/verify/", AdminTOTPVerifyView.as_view(), name="admin-totp-verify"),
    path("admin/auth/totp/disable/", AdminTOTPDisableView.as_view(), name="admin-totp-disable"),
    path("admin/auth/sessions/", AdminSessionListView.as_view(), name="admin-sessions"),
    path(
        "admin/auth/sessions/<uuid:session_id>/revoke/",
        AdminSessionRevokeView.as_view(),
        name="admin-session-revoke",
    ),
    path("admin/accounts/", AdminAccountsCollectionView.as_view(), name="admin-accounts"),
    path(
        "admin/accounts/<uuid:admin_id>/",
        AdminAccountDetailView.as_view(),
        name="admin-account-detail",
    ),
    path("admin/roles/", AdminRoleCollectionView.as_view(), name="admin-roles"),
    path("admin/roles/audit/", AdminRoleAuditListView.as_view(), name="admin-roles-audit"),
    path(
        "admin/roles/<uuid:role_id>/",
        AdminRoleDetailView.as_view(),
        name="admin-role-detail",
    ),
    path("admin/panel-preferences/", AdminPanelPreferenceView.as_view(), name="admin-panel-preferences"),
    path(
        "admin/panel-preferences/reset/",
        AdminPanelPreferenceResetView.as_view(),
        name="admin-panel-preferences-reset",
    ),
    path("admin/user-logins/", AdminUserLoginEventListView.as_view(), name="admin-user-logins"),
    path("admin/sms/settings/", AdminSmsSettingsView.as_view(), name="admin-sms-settings"),
    path("admin/sms/test/", AdminSmsTestConnectionView.as_view(), name="admin-sms-test"),
    path("admin/sms/credit/", AdminSmsCreditView.as_view(), name="admin-sms-credit"),
    path("admin/sms/lines/", AdminSmsLinesView.as_view(), name="admin-sms-lines"),
    path("admin/sms/templates/", AdminSmsTemplateCollectionView.as_view(), name="admin-sms-templates"),
    path(
        "admin/sms/templates/<int:template_id>/",
        AdminSmsTemplateDetailView.as_view(),
        name="admin-sms-template-detail",
    ),
    path("admin/sms/logs/", AdminSmsLogListView.as_view(), name="admin-sms-logs"),
    path(
        "admin/sms/logs/<str:message_id>/check-delivery/",
        AdminSmsLogDeliveryCheckView.as_view(),
        name="admin-sms-log-check-delivery",
    ),
]

urlpatterns = customer_urlpatterns + admin_auth_urlpatterns
