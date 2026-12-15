"""Verification suite for v14 audit fixes (Redis cache, HasAdminPermission.for_keys, imports) and admin panel background color."""
from __future__ import annotations

import ast
import importlib.util
import sys
import types
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent


class V14AuditAndPanelBackgroundTests(unittest.TestCase):
    def test_base_settings_uses_valid_django_redis_backend(self) -> None:
        base_py = (BACKEND_ROOT / "config/settings/base.py").read_text(encoding="utf-8")
        self.assertIn('"BACKEND": "django_redis.cache.RedisCache"', base_py)
        self.assertNotIn("DjangoRedisCache", base_py)

    def test_permissions_for_keys_has_no_class_scope_nameerror(self) -> None:
        perm_path = BACKEND_ROOT / "apps/accounts/permissions.py"
        src = perm_path.read_text(encoding="utf-8")
        self.assertNotIn("enforce_http_crud = enforce_http_crud", src)

        # Dynamically load permissions module with minimal DRF/models stubs when Django is absent
        if importlib.util.find_spec("django") is None:
            fake_rf = types.ModuleType("rest_framework")
            fake_rf_perm = types.ModuleType("rest_framework.permissions")

            class _FakeBasePermission:
                pass

            fake_rf_perm.BasePermission = _FakeBasePermission
            fake_rf.permissions = fake_rf_perm

            fake_apps = types.ModuleType("apps")
            fake_acc = types.ModuleType("apps.accounts")
            fake_models = types.ModuleType("apps.accounts.models")
            fake_models.ADMIN_ACTION_KEYS = ("publish_bot",)
            fake_models.ADMIN_CRUD_ACTIONS = ("view", "create", "edit", "delete")
            fake_models.ADMIN_PERMISSION_KEYS = ("overview", "settings")
            fake_models.ADMIN_SUBSECTION_CATALOG = {}

            class _FakeRole:
                SUPER_ADMIN = "super_admin"
                ADMIN = "admin"
                EDITOR = "editor"
                ADVISOR = "advisor"

            class _FakeAdminUser:
                Role = _FakeRole

            class _FakeCustomerUser:
                pass

            fake_models.AdminUser = _FakeAdminUser
            fake_models.CustomerUser = _FakeCustomerUser

            saved = {}
            stubs = {
                "rest_framework": fake_rf,
                "rest_framework.permissions": fake_rf_perm,
                "apps": fake_apps,
                "apps.accounts": fake_acc,
                "apps.accounts.models": fake_models,
            }
            for k, v in stubs.items():
                saved[k] = sys.modules.get(k)
                sys.modules[k] = v
            try:
                spec = importlib.util.spec_from_file_location("apps.accounts.permissions", perm_path)
                assert spec and spec.loader
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                perm_false = mod.HasAdminPermission.for_keys("settings", enforce_http_crud=False)
                perm_true = mod.HasAdminPermission.for_keys("settings", enforce_http_crud=True)
                self.assertFalse(perm_false.enforce_http_crud)
                self.assertTrue(perm_true.enforce_http_crud)
            finally:
                for k, old in saved.items():
                    if old is None:
                        sys.modules.pop(k, None)
                    else:
                        sys.modules[k] = old

    def test_ad_templates_views_and_settings_views_imports_fixed(self) -> None:
        ad_views = (BACKEND_ROOT / "apps/cms_settings/ad_templates_views.py").read_text(
            encoding="utf-8"
        )
        self.assertNotIn("_serialize_property_for_template", ad_views)
        self.assertIn("_property_model_to_ad_dict", ad_views)

        settings_views = (BACKEND_ROOT / "apps/cms_settings/settings_views.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("from typing import Any", settings_views)

        v7_tests = (BACKEND_ROOT / "tests/test_v7_updates.py").read_text(encoding="utf-8")
        self.assertNotIn("from apps.coding.models import PropertyCategory", v7_tests)
        self.assertIn("from apps.properties.models import Property, PropertyCategory", v7_tests)
        self.assertNotIn('full_name="مدیر تست"', v7_tests)

    def test_all_python_files_parse_cleanly_with_no_class_self_assignment_traps(self) -> None:
        for path in BACKEND_ROOT.rglob("*.py"):
            if any(part in {"__pycache__", ".git", "venv", ".venv"} for part in path.parts):
                continue
            src = path.read_text(encoding="utf-8")
            tree = ast.parse(src, filename=str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef):
                    assigned_before: set[str] = set()
                    for stmt in node.body:
                        if isinstance(stmt, ast.Assign):
                            rhs = {
                                n.id
                                for n in ast.walk(stmt.value)
                                if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load)
                            }
                            lhs = {
                                n.id
                                for t in stmt.targets
                                for n in ast.walk(t)
                                if isinstance(n, ast.Name)
                            }
                            overlap = (lhs & rhs) - assigned_before
                            self.assertFalse(
                                overlap,
                                f"Class-scope NameError trap in {path}:{stmt.lineno}: {overlap}",
                            )
                            assigned_before |= lhs

    def test_nginx_and_requirements_configs(self) -> None:
        ssl_conf = (BACKEND_ROOT / "docker/nginx.prod.ssl.conf.template").read_text(
            encoding="utf-8"
        )
        self.assertIn("location = /sitemap.xml", ssl_conf)
        self.assertIn("location = /robots.txt", ssl_conf)

        reqs = (BACKEND_ROOT / "requirements.txt").read_text(encoding="utf-8")
        self.assertIn('sys_platform != "win32"', reqs)
        self.assertIn("rubiko==2.0.2", reqs)

    def test_panel_background_color_contracts_full_stack(self) -> None:
        card_src = (PROJECT_ROOT / "src/components/admin/PanelBackgroundColorCard.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("رنگ پس زمینه پنل", card_src)
        self.assertIn('type="color"', card_src)
        self.assertIn("بازگشت به رنگ پیش فرض", card_src)
        self.assertIn("kashaneh:panel-bg-preview", card_src)
        self.assertNotIn("\u200c", card_src)

        layout_src = (PROJECT_ROOT / "src/components/admin/AdminLayout.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("effectivePanelBg", layout_src)
        self.assertIn("backgroundColor: effectivePanelBg", layout_src)
        self.assertNotIn("\u200c", layout_src)

        settings_src = (PROJECT_ROOT / "src/pages/admin/AdminSettingsPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("PanelBackgroundColorCard", settings_src)

        panel_layout_src = (PROJECT_ROOT / "src/pages/admin/AdminPanelLayoutPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("PanelBackgroundColorCard", panel_layout_src)
        self.assertIn("panelBackgroundColor", panel_layout_src)

        express_helper = (PROJECT_ROOT / "server-admin-v7.ts").read_text(encoding="utf-8")
        self.assertIn("normalizePanelBackgroundColor", express_helper)
        self.assertIn("panelBackgroundColor", express_helper)

        django_services = (BACKEND_ROOT / "apps/accounts/services.py").read_text(encoding="utf-8")
        self.assertIn("normalize_panel_background_color", django_services)
        self.assertIn("panelBackgroundColor", django_services)
        self.assertNotIn("\u200c", django_services)


if __name__ == "__main__":
    unittest.main()
