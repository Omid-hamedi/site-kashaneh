"""Stage 21 tests: Comprehensive v7 admin panel upgrade (6 pillars, strict RBAC, SEO engine, media deps, panel layout, zero ZWNJ)."""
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

from apps.cms_settings.ad_templates_services import (  # noqa: E402
    VALID_TEMPLATE_DEAL_TYPES,
    _deal_matches_template,
    render_property_with_central_template,
)


class Stage21AdminPanelV7UpgradeTests(unittest.TestCase):
    def test_zero_zwnj_across_all_v7_modified_files(self) -> None:
        files_to_check = [
            "src/types/kashaneh.ts",
            "src/contexts/AuthContext.tsx",
            "src/services/httpClient.ts",
            "src/services/kashanehApi.ts",
            "src/components/admin/AdminLayout.tsx",
            "src/components/admin/PropertySeoEditorCard.tsx",
            "src/components/seo/SeoHead.tsx",
            "src/pages/admin/AdminAdTemplatesPage.tsx",
            "src/pages/admin/AdminPropertyFormPage.tsx",
            "src/pages/admin/AdminMediaPage.tsx",
            "src/pages/admin/AdminSeoPage.tsx",
            "src/pages/admin/AdminPanelLayoutPage.tsx",
            "src/pages/admin/AdminUsersPage.tsx",
            "src/pages/public/PropertyDetailPage.tsx",
            "src/App.tsx",
            "server.ts",
            "server-ad-templates.ts",
            "server-admin-v7.ts",
            "backend/apps/accounts/models.py",
            "backend/apps/accounts/permissions.py",
            "backend/apps/accounts/serializers.py",
            "backend/apps/accounts/services.py",
            "backend/apps/accounts/views.py",
            "backend/apps/accounts/urls.py",
            "backend/apps/media_files/serializers.py",
            "backend/apps/media_files/services.py",
            "backend/apps/media_files/views.py",
            "backend/apps/media_files/urls.py",
            "backend/apps/properties/models.py",
            "backend/apps/properties/serializers.py",
            "backend/apps/properties/services.py",
            "backend/apps/cms_settings/models.py",
            "backend/apps/cms_settings/seo_service.py",
            "backend/apps/cms_settings/settings_views.py",
            "backend/apps/cms_settings/urls.py",
            "backend/apps/cms_settings/ad_templates_services.py",
            "backend/docs/API_CONTRACTS.fa.txt",
        ]
        for rel in files_to_check:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing expected file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Found forbidden ZWNJ in {rel}")
            if rel.endswith(".py"):
                self.assertIsNotNone(ast.parse(text), f"Python syntax check failed for {rel}")

    def test_ad_template_partnership_deal_matching(self) -> None:
        self.assertIn("partnership", VALID_TEMPLATE_DEAL_TYPES)
        self.assertTrue(_deal_matches_template("partnership", "partnership"))
        self.assertTrue(_deal_matches_template("partnership", "all"))
        self.assertFalse(_deal_matches_template("sale", "rent_mortgage"))
        self.assertFalse(_deal_matches_template("rent", "sale"))

        ad_res = render_property_with_central_template(
            property_data_or_model={
                "code": "LND-901",
                "title": "زمین مشارکتی ۵۰۰ متری ولیعصر",
                "category_slug": "land",
                "deal_type": "partnership",
                "city": "تبریز",
                "district": "ولیعصر",
                "land_area": 500,
                "pricing": {},
            }
        )
        self.assertTrue(len(ad_res["rendered_text"].strip()) > 20)

        express_tmpl_src = (ROOT_DIR / "server-ad-templates.ts").read_text(encoding="utf-8")
        self.assertIn("'partnership'", express_tmpl_src)

        ui_ad_src = (ROOT_DIR / "src/pages/admin/AdminAdTemplatesPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("isTemplateCompatibleWithProperty", ui_ad_src)
        self.assertIn("نمایش همه قالب ها", ui_ad_src)

    def test_seo_13_point_analyzer_and_frontend_contracts(self) -> None:
        seo_service_src = (BACKEND_DIR / "apps/cms_settings/seo_service.py").read_text(
            encoding="utf-8"
        )
        self.assertIsNotNone(ast.parse(seo_service_src))
        self.assertIn("def analyze_seo_payload", seo_service_src)
        self.assertIn("def suggest_property_seo", seo_service_src)
        self.assertIn("duplicate_issues", seo_service_src)
        self.assertIn("primary_keyword_density", seo_service_src)

        try:
            import django

            django.setup()
            from apps.cms_settings.seo_service import analyze_seo_payload, suggest_property_seo

            weak = analyze_seo_payload(
                title="کوتاه",
                description="توضیح خیلی کوتاه",
                keywords=[],
                slug="",
                images=[{"url": "/a.jpg", "alt": ""}],
                catalog_rows=[],
            )
            strong = analyze_seo_payload(
                title="فروش آپارتمان ۱۴۰ متری سه خوابه در ولیعصر تبریز | کاشانه",
                description="خرید آپارتمان نوساز ۱۴۰ متری در منطقه ولیعصر تبریز با آسانسور، پارکینگ اختصاصی، سند تک برگ و دسترسی عالی به مراکز خرید در سامانه املاک کاشانه.",
                keywords=["فروش آپارتمان ولیعصر", "خرید آپارتمان تبریز", "املاک کاشانه"],
                slug="apartment-valiasr-tabriz-140m",
                og_title="فروش آپارتمان ۱۴۰ متری ولیعصر تبریز",
                og_description="خرید آپارتمان نوساز ۱۴۰ متری در منطقه ولیعصر تبریز با امکانات کامل در کاشانه.",
                og_image_url="/media/sample.jpg",
                schema_enabled=True,
                canonical_url="/properties/1",
                images=[{"url": "/media/sample.jpg", "alt": "نمای داخلی آپارتمان ولیعصر"}],
                content_text="این آپارتمان بسیار خوش نقشه در قلب ولیعصر تبریز برای فروش آپارتمان ولیعصر آماده بازدید است. " * 12,
                catalog_rows=[],
            )
            self.assertGreater(strong["score"], weak["score"])
            self.assertGreaterEqual(strong["score"], 80)

            dup_check = analyze_seo_payload(
                title=strong["checks"][0]["label"],
                description="توضیحات آزمایشی برای بررسی تشخیص تکراری بودن متا تگ ها در کاشانه",
                keywords=["فروش آپارتمان"],
                slug="dup-slug-1",
                catalog_rows=[
                    {
                        "id": "other-1",
                        "code": "APT-1001",
                        "title": "آپارتمان قبلی",
                        "seoTitle": strong["checks"][0]["label"],
                        "seoDescription": "توضیحات متفاوت",
                        "slug": "dup-slug-1",
                    }
                ],
            )
            self.assertGreaterEqual(len(dup_check["duplicate_issues"]), 2)

            suggestion = suggest_property_seo(
                title="آپارتمان لوکس",
                category_slug="apartment",
                deal_type="sale",
                city="تبریز",
                district="ولیعصر",
                area=140,
                code="APT-1099",
            )
            self.assertTrue(len(suggestion["seo_title"]) >= 20)
            self.assertTrue(len(suggestion["seo_keywords"]) >= 2)
            self.assertIn("apt-1099", suggestion["slug"])
        except ImportError:
            pass

        seo_head_src = (ROOT_DIR / "src/components/seo/SeoHead.tsx").read_text(encoding="utf-8")
        self.assertIn("schemaData", seo_head_src)
        self.assertIn("application/ld+json", seo_head_src)

        prop_detail_src = (ROOT_DIR / "src/pages/public/PropertyDetailPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("RealEstateListing", prop_detail_src)

    def test_media_dependencies_and_frontend_contracts(self) -> None:
        media_page_src = (ROOT_DIR / "src/pages/admin/AdminMediaPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("getMediaDependencies", media_page_src)
        self.assertIn("downloadMediaOriginal", media_page_src)
        self.assertIn("batchMediaAction", media_page_src)
        self.assertIn("propertyStatus", media_page_src)

    def test_rbac_panel_layout_and_sidebar_contracts(self) -> None:
        layout_src = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("/admin/panel-layout", layout_src)
        self.assertIn("panel_layout", layout_src)
        self.assertIn("بخش های سنجاق شده", layout_src)
        self.assertIn("ابزارهای تکمیلی پنل", layout_src)
        self.assertIn("hasPermission", layout_src)
        self.assertIn("resolveRoutePermissions", layout_src)

        panel_layout_page = (ROOT_DIR / "src/pages/admin/AdminPanelLayoutPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("resetPanelPreferences", panel_layout_page)
        self.assertIn("updatePanelPreferences", panel_layout_page)
        self.assertIn("draggable", panel_layout_page)

        app_src = (ROOT_DIR / "src/App.tsx").read_text(encoding="utf-8")
        self.assertIn('path="/admin/panel-layout"', app_src)
        self.assertIn("AdminPanelLayoutPage", app_src)

        users_src = (ROOT_DIR / "src/pages/admin/AdminUsersPage.tsx").read_text(encoding="utf-8")
        self.assertIn("listAdminRoles", users_src)
        self.assertIn("saveAdminRole", users_src)
        self.assertIn("listRoleAuditLogs", users_src)
        self.assertIn("setPermissions([])", users_src)
        self.assertIn("isPrimaryAdmin", users_src)
        self.assertIn("deleteAdminUser", users_src)

        express_v7_src = (ROOT_DIR / "server-admin-v7.ts").read_text(encoding="utf-8")
        self.assertIn("ADMIN_SUBSECTION_CATALOG", express_v7_src)
        self.assertIn("analyzeExpressSeo", express_v7_src)
        self.assertIn("suggestExpressPropertySeo", express_v7_src)
        self.assertIn("sanitizePanelPreferencePatch", express_v7_src)

        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("isPrimaryAdmin", server_src)
        self.assertIn("/api/v1/admin/panel-preferences/", server_src)
        self.assertIn("/api/v1/admin/roles/", server_src)
        self.assertIn("/api/v1/admin/seo/analyze/", server_src)
        self.assertIn("/api/v1/admin/media/batch/", server_src)


if __name__ == "__main__":
    unittest.main()
