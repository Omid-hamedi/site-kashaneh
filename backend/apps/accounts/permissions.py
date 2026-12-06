"""Server-enforced DRF permissions distinguishing customer accounts and granular admin RBAC permissions."""
from __future__ import annotations

from rest_framework.permissions import BasePermission

from .models import ADMIN_PERMISSION_KEYS, AdminUser, CustomerUser


def _unwrap_account(user):
    return getattr(user, "account", user)


def has_admin_permission(account: AdminUser | object, perm_key: str) -> bool:
    if not isinstance(account, AdminUser) or not account.is_active:
        return False
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return True
    if perm_key == "primary_only":
        return False
    perms = getattr(account, "permissions", None) or []
    return perm_key in perms


def normalize_admin_permissions(account: AdminUser) -> list[str]:
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return list(ADMIN_PERMISSION_KEYS)
    raw = getattr(account, "permissions", None) or []
    allowed = set(ADMIN_PERMISSION_KEYS)
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in raw:
        key = str(item).strip()
        if key in allowed and key not in seen:
            seen.add(key)
            cleaned.append(key)
    return cleaned


class IsCustomerAuthenticated(BasePermission):
    message = "برای انجام این عملیات باید وارد حساب کاربری خود شوید."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not getattr(user, "is_authenticated", False):
            return False
        if getattr(user, "scope", None) != "customer":
            return False
        account = _unwrap_account(user)
        return isinstance(account, CustomerUser) and account.is_active


class IsAdminAuthenticated(BasePermission):
    message = "دسترسی به این بخش فقط برای مدیران مجاز سامانه امکان پذیر است."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not getattr(user, "is_authenticated", False):
            return False
        if getattr(user, "scope", None) != "admin":
            return False
        account = _unwrap_account(user)
        return isinstance(account, AdminUser) and account.is_active


class AdminRolePermission(BasePermission):
    allowed_roles: tuple[str, ...] = ()
    message = "سطح دسترسی مدیریتی شما برای این عملیات کافی نیست."

    def has_permission(self, request, view) -> bool:
        if not IsAdminAuthenticated().has_permission(request, view):
            return False
        account = _unwrap_account(request.user)
        return account.role in self.allowed_roles


class IsSuperAdmin(AdminRolePermission):
    allowed_roles = (AdminUser.Role.SUPER_ADMIN,)
    message = "دسترسی به این بخش فقط برای مدیر اصلی سامانه مجاز است."


class IsAdminOrSuperAdmin(AdminRolePermission):
    allowed_roles = (AdminUser.Role.SUPER_ADMIN, AdminUser.Role.ADMIN)


class HasAdminPermission(BasePermission):
    """Granular module permission guard; Primary Admin (super_admin) always allowed."""

    required_permissions: tuple[str, ...] = ()
    message = "شما مجوز دسترسی به این بخش را ندارید."

    def __init__(self, *perm_keys: str, **kwargs) -> None:
        if perm_keys:
            self.required_permissions = perm_keys

    def has_permission(self, request, view) -> bool:
        if not IsAdminAuthenticated().has_permission(request, view):
            return False
        account = _unwrap_account(request.user)
        if account.role == AdminUser.Role.SUPER_ADMIN:
            return True
        if not self.required_permissions:
            return True
        return any(has_admin_permission(account, key) for key in self.required_permissions)

    @classmethod
    def for_keys(cls, *perm_keys: str, **_legacy_contract):
        class _ScopedAdminPermission(cls):
            required_permissions = perm_keys

        _ScopedAdminPermission.__name__ = f"HasAdminPermission_{'_'.join(perm_keys)}"
        return _ScopedAdminPermission


class CanManageProperties(HasAdminPermission):
    required_permissions = ("properties",)
    message = "شما مجوز مدیریت املاک و فایل ها را ندارید."


class CanAccessConfidential(HasAdminPermission):
    required_permissions = ("confidential",)
    message = "شما مجوز دسترسی به اطلاعات محرمانه مالکان را ندارید."
