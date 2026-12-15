"""Server-enforced DRF permissions distinguishing customer accounts and granular admin RBAC permissions."""
from __future__ import annotations

from typing import Any

from rest_framework.permissions import BasePermission

from .models import (
    ADMIN_ACTION_KEYS,
    ADMIN_CRUD_ACTIONS,
    ADMIN_PERMISSION_KEYS,
    ADMIN_SUBSECTION_CATALOG,
    AdminUser,
    CustomerUser,
)


def _unwrap_account(user):
    return getattr(user, "account", user)


def _http_method_to_crud(method: str | None) -> str:
    upper = (method or "GET").upper()
    if upper in {"GET", "HEAD", "OPTIONS"}:
        return "view"
    if upper == "POST":
        return "create"
    if upper in {"PUT", "PATCH"}:
        return "edit"
    if upper == "DELETE":
        return "delete"
    return "view"


def normalize_admin_permissions(account: AdminUser) -> list[str]:
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return list(ADMIN_PERMISSION_KEYS)
    granular = getattr(account, "granular_permissions", None) or {}
    use_custom_drawers = bool(granular.get("useCustomDrawers"))
    custom_role = getattr(account, "custom_role", None)
    if custom_role and not use_custom_drawers and not getattr(account, "permissions", None):
        raw = custom_role.drawer_permissions or []
    elif custom_role and not use_custom_drawers and granular.get("inheritRoleDrawers", True):
        raw = custom_role.drawer_permissions or getattr(account, "permissions", None) or []
    else:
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


def resolve_effective_crud_matrix(account: AdminUser) -> dict[str, dict[str, bool]]:
    drawers = set(normalize_admin_permissions(account))
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return {
            key: {act: True for act in ADMIN_CRUD_ACTIONS}
            for key in ADMIN_PERMISSION_KEYS
        }

    custom_role = getattr(account, "custom_role", None)
    role_crud = (custom_role.crud_permissions if custom_role else None) or {}
    granular = getattr(account, "granular_permissions", None) or {}
    user_crud = granular.get("crud") or {}

    matrix: dict[str, dict[str, bool]] = {}
    for key in ADMIN_PERMISSION_KEYS:
        if key not in drawers:
            matrix[key] = {act: False for act in ADMIN_CRUD_ACTIONS}
            continue
        r_entry = role_crud.get(key) if isinstance(role_crud.get(key), dict) else {}
        u_entry = user_crud.get(key) if isinstance(user_crud.get(key), dict) else {}
        row: dict[str, bool] = {}
        for act in ADMIN_CRUD_ACTIONS:
            if act in u_entry and isinstance(u_entry[act], bool):
                row[act] = u_entry[act]
            elif act in r_entry and isinstance(r_entry[act], bool):
                row[act] = r_entry[act]
            else:
                row[act] = True
        matrix[key] = row
    return matrix


def resolve_effective_actions(account: AdminUser) -> list[str]:
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return list(ADMIN_ACTION_KEYS)

    custom_role = getattr(account, "custom_role", None)
    granular = getattr(account, "granular_permissions", None) or {}
    drawers = set(normalize_admin_permissions(account))

    # Explicit user-level overrides always win when provided
    action_overrides = granular.get("actionOverrides") or granular.get("action_overrides")
    if isinstance(action_overrides, dict) and action_overrides:
        base_set = (
            set(custom_role.action_permissions or [])
            if custom_role
            else _legacy_inferred_actions(drawers)
        )
        for act in ADMIN_ACTION_KEYS:
            if act in action_overrides and isinstance(action_overrides[act], bool):
                if action_overrides[act]:
                    base_set.add(act)
                else:
                    base_set.discard(act)
        return [a for a in ADMIN_ACTION_KEYS if a in base_set]

    explicit_actions = granular.get("actions")
    if isinstance(explicit_actions, list):
        allowed = set(ADMIN_ACTION_KEYS)
        return [a for a in ADMIN_ACTION_KEYS if a in set(explicit_actions) & allowed]

    if custom_role is not None:
        allowed = set(ADMIN_ACTION_KEYS)
        role_acts = set(custom_role.action_permissions or []) & allowed
        return [a for a in ADMIN_ACTION_KEYS if a in role_acts]

    inferred = _legacy_inferred_actions(drawers)
    return [a for a in ADMIN_ACTION_KEYS if a in inferred]


def _legacy_inferred_actions(drawers: set[str]) -> set[str]:
    inferred: set[str] = set()
    if "bots" in drawers:
        inferred.add("publish_bot")
        inferred.add("manage_proxies")
    if "reports" in drawers:
        inferred.add("export_reports")
    if "content" in drawers or "properties" in drawers:
        inferred.add("batch_media_delete")
    if "settings" in drawers:
        inferred.add("manage_seo")
    if "messages" in drawers:
        inferred.add("republish_messages")
    return inferred


def resolve_effective_subsections(account: AdminUser) -> dict[str, list[str]]:
    drawers = set(normalize_admin_permissions(account))
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return {k: list(v) for k, v in ADMIN_SUBSECTION_CATALOG.items()}

    custom_role = getattr(account, "custom_role", None)
    role_sub = (custom_role.subsection_permissions if custom_role else None) or {}
    granular = getattr(account, "granular_permissions", None) or {}
    user_sub = granular.get("subsections") or {}

    result: dict[str, list[str]] = {}
    for key, all_subs in ADMIN_SUBSECTION_CATALOG.items():
        if key not in drawers:
            result[key] = []
            continue
        if isinstance(user_sub.get(key), list):
            allowed = set(all_subs)
            result[key] = [s for s in all_subs if s in set(user_sub[key]) & allowed]
        elif isinstance(role_sub.get(key), list):
            allowed = set(all_subs)
            result[key] = [s for s in all_subs if s in set(role_sub[key]) & allowed]
        else:
            result[key] = list(all_subs)
    return result


def resolve_effective_admin_rbac(account: AdminUser) -> dict[str, Any]:
    custom_role = getattr(account, "custom_role", None)
    return {
        "permissions": normalize_admin_permissions(account),
        "crud_permissions": resolve_effective_crud_matrix(account),
        "action_permissions": resolve_effective_actions(account),
        "subsection_permissions": resolve_effective_subsections(account),
        "custom_role": (
            {
                "id": str(custom_role.id),
                "slug": custom_role.slug,
                "name": custom_role.name,
                "is_system": custom_role.is_system,
            }
            if custom_role
            else None
        ),
    }


def has_admin_permission(
    account: AdminUser | object, perm_key: str, action: str | None = None
) -> bool:
    if not isinstance(account, AdminUser) or not account.is_active:
        return False
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return True
    if perm_key == "primary_only":
        return False
    if perm_key in ADMIN_ACTION_KEYS:
        return perm_key in resolve_effective_actions(account)
    perms = normalize_admin_permissions(account)
    if perm_key not in perms:
        return False
    if action and action in ADMIN_CRUD_ACTIONS:
        matrix = resolve_effective_crud_matrix(account)
        return bool(matrix.get(perm_key, {}).get(action, False))
    return True


def has_admin_action(account: AdminUser | object, action_key: str) -> bool:
    if not isinstance(account, AdminUser) or not account.is_active:
        return False
    if account.role == AdminUser.Role.SUPER_ADMIN:
        return True
    return action_key in resolve_effective_actions(account)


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
    """Granular module + CRUD + action permission guard; Primary Admin (super_admin) always allowed."""

    required_permissions: tuple[str, ...] = ()
    required_crud_action: str | None = None
    required_admin_action: str | None = None
    enforce_http_crud: bool = True
    message = "شما مجوز دسترسی به این بخش را ندارید."

    def __init__(self, *perm_keys: str, **kwargs) -> None:
        if perm_keys:
            self.required_permissions = perm_keys
        if "action" in kwargs:
            self.required_crud_action = kwargs["action"]
        if "admin_action" in kwargs:
            self.required_admin_action = kwargs["admin_action"]

    def has_permission(self, request, view) -> bool:
        if not IsAdminAuthenticated().has_permission(request, view):
            return False
        account = _unwrap_account(request.user)
        if account.role == AdminUser.Role.SUPER_ADMIN:
            return True
        if self.required_admin_action and not has_admin_action(account, self.required_admin_action):
            return False
        if not self.required_permissions:
            return True
        crud_action = self.required_crud_action or (
            _http_method_to_crud(getattr(request, "method", "GET")) if self.enforce_http_crud else None
        )
        return any(has_admin_permission(account, key, action=crud_action) for key in self.required_permissions)

    @classmethod
    def for_keys(
        cls,
        *perm_keys: str,
        action: str | None = None,
        admin_action: str | None = None,
        enforce_http_crud: bool = True,
        **_legacy_contract,
    ):
        resolved_enforce_http_crud = bool(enforce_http_crud)

        class _ScopedAdminPermission(cls):
            required_permissions = perm_keys
            required_crud_action = action
            required_admin_action = admin_action
            enforce_http_crud = resolved_enforce_http_crud

        _ScopedAdminPermission.__name__ = f"HasAdminPermission_{'_'.join(perm_keys)}"
        return _ScopedAdminPermission

    @classmethod
    def for_action(cls, action_key: str, *fallback_keys: str):
        class _ActionAdminPermission(cls):
            required_permissions = fallback_keys
            required_admin_action = action_key

        _ActionAdminPermission.__name__ = f"HasAdminAction_{action_key}"
        return _ActionAdminPermission


class CanManageProperties(HasAdminPermission):
    required_permissions = ("properties",)
    message = "شما مجوز مدیریت املاک و فایل ها را ندارید."


class CanAccessConfidential(HasAdminPermission):
    required_permissions = ("confidential",)
    message = "شما مجوز دسترسی به اطلاعات محرمانه مالکان را ندارید."
