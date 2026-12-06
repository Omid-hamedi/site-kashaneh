"""Stage 15 tests: Bot heartbeat, Rubika interactive buttons, secondary admin RBAC, official footer social logos, and zero ZWNJ."""
from __future__ import annotations

import ast
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots.status_service import evaluate_bot_runtime_status  # noqa: E402


EXPECTED_PERMISSION_KEYS = (
    "overview",
    "properties",
    "saved_locations",
    "confidential",
    "coding",
    "reports",
    "content",
    "bots",
    "chatbot",
    "requests",
    "user_logins",
    "settings",
)


class Stage15BotsRbacFooterTests(unittest.TestCase):
    def test_axis1_and_axis2_bot_status_and_rubika_keypad_contracts(self) -> None:
        now = datetime(2026, 12, 6, 12, 0, 0, tzinfo=timezone.utc)
        res_active = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=True,
            token_or_secret="real-bot-token-123456",
            stored_connection_status="connected",
            polling_active=True,
            last_heartbeat_at=now - timedelta(seconds=25),
            last_successful_api_at=now - timedelta(seconds=30),
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=90,
            now=now,
        )
        self.assertEqual(res_active["connection_status"], "connected")
        self.assertTrue(res_active["listener_active"])

        adapters_src = (BACKEND_DIR / "apps/bots/adapters.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(adapters_src))
        self.assertIn("inline_keypad", adapters_src)
        self.assertIn("chat_keypad", adapters_src)
        self.assertIn("ReceiveQuery", adapters_src)

        runner_src = (BACKEND_DIR / "apps/bots/runner.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(runner_src))
        self.assertIn("heartbeat", runner_src.lower())

        express_bots_src = (ROOT_DIR / "server-bots.ts").read_text(encoding="utf-8")
        self.assertIn("inline_keypad", express_bots_src)
        self.assertIn("chat_keypad", express_bots_src)
        self.assertIn("StartedBot", express_bots_src)
        self.assertIn("ReceiveQuery", express_bots_src)
        self.assertIn("isPermanentBotAuthError", express_bots_src)

    def test_axis3_secondary_admin_rbac_django_contracts(self) -> None:
        models_src = (BACKEND_DIR / "apps/accounts/models.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(models_src))
        for key in EXPECTED_PERMISSION_KEYS:
            self.assertIn(f'"{key}"', models_src)
        self.assertIn("is_primary_admin", models_src)

        mig_src = (BACKEND_DIR / "apps/accounts/migrations/0003_admin_permissions.py").read_text(
            encoding="utf-8"
        )
        self.assertIsNotNone(ast.parse(mig_src))
        self.assertIn('("accounts", "0002_user_login_event")', mig_src)
        self.assertIn('name="permissions"', mig_src)

        perms_src = (BACKEND_DIR / "apps/accounts/permissions.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(perms_src))
        self.assertIn("class HasAdminPermission", perms_src)
        self.assertIn("def for_keys", perms_src)
        self.assertIn("has_admin_permission", perms_src)
        self.assertIn("normalize_admin_permissions", perms_src)

        services_src = (BACKEND_DIR / "apps/accounts/services.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(services_src))
        self.assertIn("AdminUser.Role.SUPER_ADMIN", services_src)
        self.assertIn("delete_admin_account", services_src)
        self.assertIn("_sanitize_permissions_list", services_src)

        serializers_src = (BACKEND_DIR / "apps/accounts/serializers.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(serializers_src))
        self.assertIn("default=list", serializers_src)
        self.assertIn("is_primary_admin", serializers_src)

        views_src = (BACKEND_DIR / "apps/accounts/views.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(views_src))
        self.assertIn("AdminSessionListView", views_src)
        self.assertIn("IsSuperAdmin", views_src)
        self.assertIn('HasAdminPermission.for_keys("user_logins")', views_src)

        # Verify every admin view module wires HasAdminPermission or IsSuperAdmin
        view_contracts = [
            ("apps/properties/views.py", "HasAdminPermission.for_keys"),
            ("apps/coding/views.py", 'HasAdminPermission.for_keys("coding")'),
            ("apps/analytics/views.py", 'HasAdminPermission.for_keys("reports")'),
            ("apps/audit/views.py", 'HasAdminPermission.for_keys("settings")'),
            ("apps/media_files/views.py", 'HasAdminPermission.for_keys("content", "properties")'),
            ("apps/bots/views.py", 'HasAdminPermission.for_keys("bots")'),
            ("apps/cms_settings/views.py", 'HasAdminPermission.for_keys("content")'),
            ("apps/cms_settings/settings_views.py", 'HasAdminPermission.for_keys("settings")'),
            ("apps/cms_settings/chatbot_views.py", 'HasAdminPermission.for_keys("chatbot"'),
            ("apps/cms_settings/android_app_views.py", 'HasAdminPermission.for_keys("settings"'),
        ]
        for rel_path, expected_token in view_contracts:
            content = (BACKEND_DIR / rel_path).read_text(encoding="utf-8")
            self.assertIsNotNone(ast.parse(content), msg=f"Invalid Python AST in {rel_path}")
            self.assertIn(expected_token, content, msg=f"Missing RBAC guard in {rel_path}")

    def test_axis3_and_axis4_express_and_frontend_contracts(self) -> None:
        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("authorizeExpressAdmin", server_src)
        self.assertIn("hashAdminPassword", server_src)
        self.assertIn("verifyAdminJwt", server_src)
        self.assertIn("normalizeAndValidateSocialUrl", server_src)
        self.assertIn("syncContactAndSiteSettings", server_src)
        self.assertIn("'/api/v1/admin/accounts/'", server_src)
        self.assertIn("'/api/v1/admin/settings/site/'", server_src)
        # Public property upload used by SubmitAdPage must remain accessible
        self.assertIn("app.post('/api/v1/media/upload/'", server_src)

        auth_ctx = (ROOT_DIR / "src/contexts/AuthContext.tsx").read_text(encoding="utf-8")
        self.assertIn("isPrimaryAdmin", auth_ctx)
        self.assertIn("hasPermission", auth_ctx)

        admin_layout = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("hasPermission", admin_layout)
        self.assertIn("resolveRoutePermissions", admin_layout)

        users_page = (ROOT_DIR / "src/pages/admin/AdminUsersPage.tsx").read_text(encoding="utf-8")
        self.assertIn("setPermissions([])", users_page)
        self.assertIn("isPrimaryAdmin", users_page)
        self.assertIn("deleteAdminUser", users_page)

        icons_src = (ROOT_DIR / "src/components/layout/SocialBrandIcons.tsx").read_text(
            encoding="utf-8"
        )
        for comp in (
            "InstagramBrandIcon",
            "TelegramBrandIcon",
            "WhatsAppBrandIcon",
            "RubikaBrandIcon",
            "getSafeHttpUrl",
        ):
            self.assertIn(comp, icons_src)
        self.assertIn("<svg", icons_src)

        footer_src = (ROOT_DIR / "src/components/layout/Footer.tsx").read_text(encoding="utf-8")
        self.assertIn("InstagramBrandIcon", footer_src)
        self.assertIn("TelegramBrandIcon", footer_src)
        self.assertIn("WhatsAppBrandIcon", footer_src)
        self.assertIn("RubikaBrandIcon", footer_src)
        self.assertIn("kashaneh:site-settings-updated", footer_src)
        self.assertIn("kashaneh:about-contact-updated", footer_src)

        settings_views = (BACKEND_DIR / "apps/cms_settings/settings_views.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("_validate_optional_social_url", settings_views)
        self.assertIn("instagram_url", settings_views)

    def test_zero_width_non_joiner_strictly_absent_in_modified_files(self) -> None:
        files_to_check = [
            BACKEND_DIR / "apps/accounts/models.py",
            BACKEND_DIR / "apps/accounts/permissions.py",
            BACKEND_DIR / "apps/accounts/serializers.py",
            BACKEND_DIR / "apps/accounts/services.py",
            BACKEND_DIR / "apps/accounts/views.py",
            BACKEND_DIR / "apps/bots/adapters.py",
            BACKEND_DIR / "apps/bots/runner.py",
            BACKEND_DIR / "apps/cms_settings/settings_views.py",
            ROOT_DIR / "server.ts",
            ROOT_DIR / "server-bots.ts",
            ROOT_DIR / "src/types/kashaneh.ts",
            ROOT_DIR / "src/contexts/AuthContext.tsx",
            ROOT_DIR / "src/components/admin/AdminLayout.tsx",
            ROOT_DIR / "src/pages/admin/AdminUsersPage.tsx",
            ROOT_DIR / "src/pages/admin/AdminSecurityPage.tsx",
            ROOT_DIR / "src/pages/admin/AdminSettingsPage.tsx",
            ROOT_DIR / "src/pages/admin/AdminAboutContactSettingsPage.tsx",
            ROOT_DIR / "src/components/layout/SocialBrandIcons.tsx",
            ROOT_DIR / "src/components/layout/Footer.tsx",
            ROOT_DIR / "src/pages/public/ContactPage.tsx",
        ]
        for path in files_to_check:
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, msg=f"Found forbidden ZWNJ in {path}")


if __name__ == "__main__":
    unittest.main()
