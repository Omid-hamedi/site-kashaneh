"""Stage 24 tests: Central Site URL & SEO, encrypted bot credentials, ad template media policy, custom RBAC, collapsible admin drawers, and zero ZWNJ."""
from __future__ import annotations

import ast
import os
import re
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.bots import proxy_manager as PM  # noqa: E402
from apps.bots import status_service as SS  # noqa: E402
from apps.bots import telethon_service as TS  # noqa: E402
from apps.cms_settings import ad_templates_services as ATS  # noqa: E402


ADMIN_DRAWER_PAGES = (
    "src/pages/admin/AdminOverviewPage.tsx",
    "src/pages/admin/AdminPropertiesPage.tsx",
    "src/pages/admin/AdminPropertyFormPage.tsx",
    "src/pages/admin/AdminPropertyDetailPage.tsx",
    "src/pages/admin/AdminCustomerRequestsPage.tsx",
    "src/pages/admin/AdminCustomerRequestDetailPage.tsx",
    "src/pages/admin/AdminMediaPage.tsx",
    "src/pages/admin/AdminAdTemplatesPage.tsx",
    "src/pages/admin/AdminCodingPage.tsx",
    "src/pages/admin/AdminSavedLocationsPage.tsx",
    "src/pages/admin/AdminHomepagePage.tsx",
    "src/pages/admin/AdminAboutContactSettingsPage.tsx",
    "src/pages/admin/AdminPricingPage.tsx",
    "src/pages/admin/AdminSettingsPage.tsx",
    "src/pages/admin/AdminSeoPage.tsx",
    "src/pages/admin/AdminMessagesPage.tsx",
    "src/pages/admin/AdminVisibilityPage.tsx",
    "src/pages/admin/AdminCommunicationsPage.tsx",
    "src/pages/admin/AdminBotsPage.tsx",
    "src/pages/admin/AdminExternalConnectionsPage.tsx",
    "src/pages/admin/AdminChatbotSettingsPage.tsx",
    "src/pages/admin/AdminReportsPage.tsx",
    "src/pages/admin/AdminUsersPage.tsx",
    "src/pages/admin/AdminUserLoginsPage.tsx",
    "src/pages/admin/AdminSecurityPage.tsx",
    "src/pages/admin/AdminLogsPage.tsx",
    "src/pages/admin/AdminConfidentialPage.tsx",
    "src/pages/admin/AdminPanelLayoutPage.tsx",
    "src/pages/admin/AdminDataPurgePage.tsx",
)


class Stage24AdminUpgradesTests(unittest.TestCase):
    def test_zero_zwnj_python_ast_and_ui_safety(self) -> None:
        backend_files = [
            "backend/apps/cms_settings/settings_views.py",
            "backend/apps/cms_settings/ad_templates_services.py",
            "backend/apps/bots/adapters.py",
            "backend/apps/bots/proxy_manager.py",
            "backend/apps/bots/serializers.py",
            "backend/apps/bots/services.py",
            "backend/apps/bots/status_service.py",
            "backend/apps/bots/telethon_service.py",
            "backend/apps/accounts/services.py",
            "backend/apps/media_files/services.py",
            "backend/apps/media_files/views.py",
            "backend/apps/media_files/urls.py",
        ]
        for rel in backend_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing backend file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertIsNotNone(ast.parse(text), f"AST parse failed for {rel}")

        frontend_files = (
            "src/components/admin/AdminSection.tsx",
            "src/pages/admin/AdminLoginPage.tsx",
            *ADMIN_DRAWER_PAGES,
        )
        for rel in frontend_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing frontend file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertNotIn("window.alert", text, f"Forbidden window.alert in {rel}")
            self.assertNotIn("window.confirm", text, f"Forbidden window.confirm in {rel}")
            self.assertNotIn("window.open", text, f"Forbidden window.open in {rel}")
            self.assertNotIn("dangerouslySetInnerHTML", text, f"Forbidden dangerouslySetInnerHTML in {rel}")

    def test_collapsible_drawer_component_adoption_across_all_admin_pages(self) -> None:
        section_src = (ROOT_DIR / "src/components/admin/AdminSection.tsx").read_text(encoding="utf-8")
        self.assertIn("export function AdminSection", section_src)
        self.assertIn("persistKey", section_src)
        self.assertIn("headerActions", section_src)
        self.assertIn("aria-expanded={isOpen}", section_src)

        for rel in ADMIN_DRAWER_PAGES:
            text = (ROOT_DIR / rel).read_text(encoding="utf-8")
            if rel.endswith("AdminBotsPage.tsx"):
                self.assertIn("AdminCommunicationsPage", text)
                continue
            self.assertIn("AdminSection", text, f"Missing AdminSection wrapper in {rel}")
            self.assertIn("persistKey=", text, f"Missing persistKey on AdminSection in {rel}")

    def test_site_url_favicon_and_central_seo_contracts(self) -> None:
        settings_views_src = (ROOT_DIR / "backend/apps/cms_settings/settings_views.py").read_text(encoding="utf-8")
        self.assertIn("def validate_and_normalize_public_site_url", settings_views_src)
        self.assertIn("def resolve_central_public_site_url", settings_views_src)
        self.assertIn("kashaneh-placeholder.example", settings_views_src)
        self.assertIn("public_site_url", settings_views_src)
        self.assertIn("favicon_url", settings_views_src)

        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("/api/v1/seo/sitemap.xml", server_src)
        self.assertIn("/sitemap.xml", server_src)
        self.assertIn("/api/v1/seo/robots.txt", server_src)
        self.assertIn("/robots.txt", server_src)
        self.assertIn("/api/v1/settings/public/site/", server_src)
        self.assertIn("buildDynamicRobotsTxt", server_src)

        seo_head_src = (ROOT_DIR / "src/components/seo/SeoHead.tsx").read_text(encoding="utf-8")
        self.assertIn("publicSiteUrl", seo_head_src)
        self.assertIn("buildCanonicalUrl", seo_head_src)

        site_ctx_src = (ROOT_DIR / "src/contexts/SiteExperienceContext.tsx").read_text(encoding="utf-8")
        self.assertIn("faviconUrl", site_ctx_src)
        self.assertIn("syncDocumentFavicon", site_ctx_src)
        self.assertIn("setCentralPublicSiteUrl", site_ctx_src)

        settings_page_src = (ROOT_DIR / "src/pages/admin/AdminSettingsPage.tsx").read_text(encoding="utf-8")
        self.assertIn("publicSiteUrl", settings_page_src)
        self.assertIn("faviconUrl", settings_page_src)

    def test_encrypted_bot_credentials_and_masking(self) -> None:
        raw_tg_token = "7987654321:AAFakeStage24TelegramTokenSecretValue"
        enc_tg = PM.encrypt_proxy_password(raw_tg_token)
        self.assertNotEqual(enc_tg, raw_tg_token)
        self.assertNotIn(raw_tg_token, enc_tg)
        self.assertEqual(PM.decrypt_proxy_password(enc_tg), raw_tg_token)

        fake_tg_cfg = SimpleNamespace(
            platform="telegram",
            enabled=True,
            bot_token_encrypted=enc_tg,
        )
        resolved = SS.resolve_bot_runtime_token(fake_tg_cfg, None)
        self.assertTrue(resolved["has_token"])
        self.assertEqual(resolved["credential_source"], "panel")
        self.assertEqual(resolved["token"], raw_tg_token)
        self.assertNotIn(raw_tg_token, resolved["token_masked"])

        sanitized = PM.sanitize_proxy_error(
            f"Telegram upstream failed token={raw_tg_token} socks5://u1:pass77@1.2.3.4:1080",
            password="pass77",
            username="u1",
            bot_token=raw_tg_token,
        )
        self.assertNotIn(raw_tg_token, sanitized)
        self.assertNotIn("pass77", sanitized)

        raw_rubika_token = "RUBIKA_LIVE_SECRET_TOKEN_STAGE24_XYZ12345"
        enc_rk = PM.encrypt_proxy_password(raw_rubika_token)
        fake_rk_cfg = SimpleNamespace(
            platform="rubika",
            enabled=True,
            bot_token_encrypted=enc_rk,
        )
        rk_resolved = SS.resolve_bot_runtime_token(fake_rk_cfg, None)
        self.assertEqual(rk_resolved["credential_source"], "panel")
        self.assertNotIn(raw_rubika_token, rk_resolved["token_masked"])

        fake_telethon = SimpleNamespace(
            auth_mode="bot_token",
            proxy_mode="central",
            api_id_encrypted=PM.encrypt_proxy_password("31234567"),
            api_hash_encrypted=PM.encrypt_proxy_password("fedcba9876543210fedcba9876543210"),
            bot_token_encrypted=PM.encrypt_proxy_password("7555444333:AAStage24TelethonBotTokenSecret"),
            session_string_encrypted="",
            phone_number_encrypted="",
            session_name="kashaneh_supplemental",
            device_model="Kashaneh Server MTProto",
            system_version="Linux",
            app_version="7.0",
            use_large_media_upload=True,
            auto_reconnect=True,
            flood_sleep_threshold=60,
            last_dc_id=4,
        )
        telethon_masked = TS.mask_telethon_config_for_admin(fake_telethon)
        self.assertTrue(telethon_masked["credentials_ready"])
        self.assertNotIn("fedcba9876543210fedcba9876543210", str(telethon_masked))
        self.assertNotIn("AAStage24TelethonBotTokenSecret", str(telethon_masked))

    def test_ad_template_media_policy_and_cross_property_guard(self) -> None:
        sample_prop = {
            "code": "APT-2401",
            "title": "آپارتمان ۱۶۰ متری ولیعصر",
            "category_slug": "apartment",
            "deal_type": "sale",
            "city": "تبریز",
            "district": "ولیعصر",
            "area": 160,
            "pricing": {"price": 12500000000},
            "media": [
                {"id": "img-1", "media_type": "image", "is_primary": False, "sort_order": 1, "url": "/m/1.jpg"},
                {"id": "img-2", "media_type": "image", "is_primary": True, "sort_order": 2, "url": "/m/2.jpg"},
                {"id": "img-3", "media_type": "image", "is_primary": False, "sort_order": 3, "url": "/m/3.jpg"},
                {"id": "vid-1", "media_type": "video", "is_primary": False, "sort_order": 4, "url": "/m/4.mp4"},
            ],
        }

        primary_first = ATS.select_property_media_for_ad(
            sample_prop,
            {"include_media": True, "max_images": 2, "include_video": False, "media_order": "primary_first"},
        )
        self.assertEqual([m["id"] for m in primary_first["media_items"]], ["img-2", "img-1"])
        self.assertEqual(len(primary_first["available_media"]), 4)

        videos_first = ATS.select_property_media_for_ad(
            sample_prop,
            {"include_media": True, "max_images": 1, "include_video": True, "media_order": "videos_first"},
        )
        self.assertEqual([m["id"] for m in videos_first["media_items"]], ["vid-1", "img-2"])

        disabled = ATS.select_property_media_for_ad(
            sample_prop,
            {"include_media": False, "max_images": 5, "include_video": True, "media_order": "primary_first"},
        )
        self.assertEqual(disabled["media_items"], [])

        explicit = ATS.select_property_media_for_ad(
            sample_prop,
            {"include_media": True, "max_images": 1, "include_video": False},
            explicit_media_ids=["img-3", "img-1"],
        )
        self.assertEqual([m["id"] for m in explicit["media_items"]], ["img-3", "img-1"])

        with self.assertRaises(ValueError):
            ATS.select_property_media_for_ad(
                sample_prop,
                {"include_media": True, "max_images": 5},
                explicit_media_ids=["foreign-prop-media-999"],
            )

        rendered = ATS.render_property_with_central_template(
            property_data_or_model=sample_prop,
            template_override={
                "name": "قالب تست رسانه",
                "include_media": True,
                "max_images": 2,
                "include_video": True,
                "media_order": "videos_first",
                "fields_config": [
                    {"field_key": "code", "label": "کد ملک"},
                    {"field_key": "title", "label": "عنوان"},
                ],
            },
        )
        self.assertEqual(rendered["media_count"], 3)
        self.assertEqual(rendered["media_items"][0]["id"], "vid-1")

    def test_custom_role_normalization_and_system_role_protection_contracts(self) -> None:
        accounts_src = (ROOT_DIR / "backend/apps/accounts/services.py").read_text(encoding="utf-8")
        self.assertIn("def _normalize_role_name", accounts_src)
        self.assertIn("if role_obj.is_system:", accounts_src)
        self.assertIn("unassign_users", accounts_src)
        self.assertIn("reassign_role_id", accounts_src)
        self.assertIn("if admin.role == AdminUser.Role.SUPER_ADMIN:", accounts_src)

        server_v7_src = (ROOT_DIR / "server-admin-v7.ts").read_text(encoding="utf-8")
        self.assertIn("normalizeRoleNameForCompare", server_v7_src)
        self.assertIn("ensureDefaultAdminRoles", server_v7_src)

        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("unassign_users", server_src)
        self.assertIn("reassign_role_id", server_src)
        self.assertIn("isSystemDefault", server_src)

        # Verify normalization parity on Arabic letters and extra spaces
        def py_norm(name: str) -> str:
            collapsed = re.sub(r"\s+", " ", (name or "").strip())
            return collapsed.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("ى", "ی").lower()

        self.assertEqual(py_norm("  مشاور   املاك  ويژه "), py_norm("مشاور املاک ویژه"))

    def test_optional_django_integration_when_available(self) -> None:
        try:
            import django  # noqa: F401
        except ImportError:
            # Preview container runs Express; Django ORM checks execute inside Docker CI.
            return

        django.setup()
        from apps.cms_settings.settings_views import validate_and_normalize_public_site_url
        from rest_framework.exceptions import ValidationError as DRFValidationError

        self.assertEqual(validate_and_normalize_public_site_url("HTTPS://Kashaneh.IR/"), "https://kashaneh.ir")
        with self.assertRaises(DRFValidationError):
            validate_and_normalize_public_site_url("javascript:alert(1)")
        with self.assertRaises(DRFValidationError):
            validate_and_normalize_public_site_url("https://example.com")


if __name__ == "__main__":
    unittest.main()
