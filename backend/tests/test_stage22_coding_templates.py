"""Stage 22 tests: Full-stack property coding edit, safe delete with dependencies, ready coding templates CRUD, and property form integration."""
from __future__ import annotations

import ast
import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")


class Stage22CodingTemplatesTests(unittest.TestCase):
    def test_zero_zwnj_and_python_syntax(self) -> None:
        files_to_check = [
            "backend/apps/coding/models.py",
            "backend/apps/coding/migrations/0002_coding_structure_and_templates.py",
            "backend/apps/coding/formatters.py",
            "backend/apps/coding/services.py",
            "backend/apps/coding/serializers.py",
            "backend/apps/coding/views.py",
            "backend/apps/coding/urls.py",
            "backend/docs/API_CONTRACTS.fa.txt",
            "server-coding.ts",
            "server.ts",
            "src/types/kashaneh.ts",
            "src/lib/formatters.ts",
            "src/services/kashanehApi.ts",
            "src/pages/admin/AdminCodingPage.tsx",
            "src/pages/admin/AdminPropertyFormPage.tsx",
        ]
        for rel in files_to_check:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing expected file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Found forbidden ZWNJ in {rel}")
            if rel.endswith(".py"):
                self.assertIsNotNone(ast.parse(text), f"Syntax error in {rel}")

    def test_django_coding_formatter_and_year_tokens(self) -> None:
        from apps.coding.formatters import (
            DEFAULT_CODING_TEMPLATES,
            current_jalali_year,
            format_property_code,
            normalize_template_name,
        )

        # Backward compatible 3-arg call
        self.assertEqual(format_property_code("APT", 1044, 4), "APT-1044")
        # Year token support
        jy = current_jalali_year()
        self.assertGreaterEqual(jy, 1403)
        self.assertEqual(
            format_property_code(
                "apt",
                42,
                4,
                separator="-",
                pattern="{PREFIX}{SEP}{YEAR}{SEP}{SEQ}",
                include_year=True,
            ),
            f"APT-{jy}-0042",
        )
        # Compact no separator
        self.assertEqual(
            format_property_code("vip", 7, 3, separator="", pattern="{PREFIX}{SEQ}"),
            "VIP007",
        )
        # Suffix and collapsing empty tokens
        self.assertEqual(
            format_property_code(
                "prj",
                101,
                3,
                separator="-",
                pattern="{PREFIX}{SEP}{YEAR}{SEP}{SEQ}{SEP}{SUFFIX}",
                suffix="A",
                include_year=True,
            ),
            f"PRJ-{jy}-101-A",
        )
        self.assertEqual(
            format_property_code(
                "prj",
                101,
                3,
                separator="-",
                pattern="{PREFIX}{SEP}{SEQ}{SEP}{SUFFIX}",
                suffix="",
            ),
            "PRJ-101",
        )
        self.assertEqual(normalize_template_name("  کدگذاری   استاندارد "), "کدگذاری استاندارد")
        self.assertGreaterEqual(len(DEFAULT_CODING_TEMPLATES), 5)

    def test_django_coding_models_migration_and_views(self) -> None:
        models_src = (BACKEND_DIR / "apps" / "coding" / "models.py").read_text(encoding="utf-8")
        self.assertIn("class PropertyCodingTemplate", models_src)
        self.assertIn("on_delete=models.SET_NULL", models_src)

        mig_src = (
            BACKEND_DIR / "apps" / "coding" / "migrations" / "0002_coding_structure_and_templates.py"
        ).read_text(encoding="utf-8")
        self.assertIn('dependencies = [("coding", "0001_initial")]', mig_src)
        self.assertIn("PropertyCodingTemplate", mig_src)
        self.assertIn("AlterField", mig_src)

        views_src = (BACKEND_DIR / "apps" / "coding" / "views.py").read_text(encoding="utf-8")
        self.assertIn("CODING_IN_USE", views_src)
        self.assertIn("HasAdminPermission.for_keys(\"coding\")", views_src)
        self.assertIn("AdminCodingTemplateCollectionView", views_src)
        self.assertIn("AdminPrefixDependenciesView", views_src)

        urls_src = (BACKEND_DIR / "apps" / "coding" / "urls.py").read_text(encoding="utf-8")
        self.assertIn("admin/coding/prefixes/<str:prefix>/dependencies/", urls_src)
        self.assertIn("admin/coding/templates/", urls_src)
        self.assertIn("admin/coding/next-code/", urls_src)
        self.assertIn("admin/coding/preview/", urls_src)

    def test_express_coding_server_contract(self) -> None:
        coding_ts = (ROOT_DIR / "server-coding.ts").read_text(encoding="utf-8")
        self.assertIn("computeExpressPrefixDependencies", coding_ts)
        self.assertIn("validateExpressTemplateDuplicate", coding_ts)
        self.assertIn("allocateExpressPropertyCode", coding_ts)

        server_ts = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("/api/v1/admin/coding/prefixes/:idOrPrefix/dependencies/", server_ts)
        self.assertIn("/api/v1/admin/coding/templates/:templateId/", server_ts)
        self.assertIn("/api/v1/admin/coding/next-code/", server_ts)
        self.assertIn("/api/v1/admin/coding/allocate/", server_ts)
        self.assertIn("CODING_IN_USE", server_ts)
        self.assertIn("safe_detach", server_ts)

    def test_frontend_coding_ui_and_property_form_integration(self) -> None:
        api_ts = (ROOT_DIR / "src/services/kashanehApi.ts").read_text(encoding="utf-8")
        self.assertIn("getPrefixDependencies", api_ts)
        self.assertIn("deletePrefixConfig", api_ts)
        self.assertIn("listCodingTemplates", api_ts)
        self.assertIn("getNextPropertyCodePreview", api_ts)
        self.assertIn("/api/v1/admin/coding/allocate/", api_ts)

        coding_page = (ROOT_DIR / "src/pages/admin/AdminCodingPage.tsx").read_text(encoding="utf-8")
        self.assertIn("قالب های آماده", coding_page)
        self.assertIn("مدیریت قالب های کدگذاری", coding_page)
        self.assertIn("ویرایش کدگذاری", coding_page)
        self.assertIn("تایید حذف کدگذاری", coding_page)
        self.assertIn("پیش نمایش زنده", coding_page)
        self.assertNotIn("window.confirm", coding_page)
        self.assertNotIn("window.alert", coding_page)

        prop_form = (ROOT_DIR / "src/pages/admin/AdminPropertyFormPage.tsx").read_text(encoding="utf-8")
        self.assertIn("listPrefixConfigs", prop_form)
        self.assertIn("getNextPropertyCodePreview", prop_form)
        self.assertIn("تولید کد بعدی", prop_form)
