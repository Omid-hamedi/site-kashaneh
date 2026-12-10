"""Stage 18 unit & contract tests: Clipboard/Bulk Proxy Import, Safe MTProto Storage, and Zero ZWNJ."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots import proxy_manager as PM  # noqa: E402


class Stage18ProxyClipboardMtprotoTests(unittest.TestCase):
    def test_mtproto_validation_preserves_legacy_block_and_allows_explicit_storage(self) -> None:
        # Default allow_mtproto=False keeps Stage 16 safeguard intact
        with self.assertRaises(PM.ProxyValidationError) as ctx:
            PM.validate_proxy_inputs(
                name="Legacy Reject MTProto",
                protocol="mtproto",
                host="185.20.30.40",
                port=443,
            )
        self.assertEqual(ctx.exception.field, "protocol")

        # allow_mtproto=True permits safe storage while still enforcing SSRF/port bounds
        valid = PM.validate_proxy_inputs(
            name="Stored MTProto Client Proxy",
            protocol="mtproto",
            host="185.20.30.40",
            port=443,
            allow_mtproto=True,
        )
        self.assertEqual(valid["protocol"], "mtproto")
        self.assertEqual(valid["host"], "185.20.30.40")
        self.assertEqual(valid["port"], 443)

        with self.assertRaises(PM.ProxyValidationError):
            PM.validate_proxy_inputs(
                name="MTProto SSRF Attempt",
                protocol="mtproto",
                host="127.0.0.1",
                port=443,
                allow_localhost=False,
                allow_mtproto=True,
            )

    def test_mtproto_excluded_from_failover_test_and_activation(self) -> None:
        mtproto_obj = SimpleNamespace(
            id="p-mt",
            name="MTProto Client",
            protocol="mtproto",
            host="185.20.30.40",
            port=443,
            is_enabled=True,
            is_default=True,
            priority=1,
            cooldown_until=None,
        )
        socks_obj = SimpleNamespace(
            id="p-socks",
            name="SOCKS5h Bot Proxy",
            protocol="socks5h",
            host="185.20.30.41",
            port=1080,
            is_enabled=True,
            is_default=False,
            priority=10,
            cooldown_until=None,
        )

        # MTProto must never appear in Bot API failover pool even if is_enabled/is_default were accidentally True
        candidates = PM.select_failover_candidates([mtproto_obj, socks_obj])
        self.assertEqual([c.id for c in candidates], ["p-socks"])

        # Direct test & activation on MTProto must cleanly raise ProxyValidationError
        with self.assertRaises(PM.ProxyValidationError) as test_ctx:
            PM.TelegramProxyManager.test_saved_proxy(mtproto_obj, actor_label="admin")
        self.assertEqual(test_ctx.exception.field, "protocol")

        with self.assertRaises(PM.ProxyValidationError) as act_ctx:
            PM.TelegramProxyManager.activate_proxy(mtproto_obj, actor_label="admin")
        self.assertEqual(act_ctx.exception.field, "protocol")

    def test_mask_secret_never_exposes_plaintext_for_short_or_long_secrets(self) -> None:
        self.assertEqual(PM.mask_secret(""), "")
        self.assertEqual(PM.mask_secret("abc123"), "******")
        masked = PM.mask_secret("dd00112233445566778899aabbccddeeff")
        self.assertEqual(masked, "dd00***eeff")
        self.assertNotEqual(masked, "dd00112233445566778899aabbccddeeff")

    def test_django_migration_serializers_views_and_zero_zwnj(self) -> None:
        models_src = (BACKEND_DIR / "apps/bots/models.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(models_src))
        self.assertIn('MTPROTO = "mtproto"', models_src)

        mig_src = (
            BACKEND_DIR / "apps/bots/migrations/0005_telegramproxyendpoint_mtproto_protocol.py"
        ).read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(mig_src))
        self.assertIn('("bots", "0004_external_connections_proxy")', mig_src)

        serializers_src = (BACKEND_DIR / "apps/bots/serializers.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(serializers_src))
        self.assertIn("bot_api_supported", serializers_src)
        self.assertIn("secret_masked", serializers_src)
        self.assertIn("has_secret", serializers_src)

        views_src = (BACKEND_DIR / "apps/bots/views.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(views_src))
        self.assertIn("allow_mtproto=True", views_src)

        for rel_path in (
            "backend/apps/bots/models.py",
            "backend/apps/bots/migrations/0005_telegramproxyendpoint_mtproto_protocol.py",
            "backend/apps/bots/proxy_manager.py",
            "backend/apps/bots/serializers.py",
            "backend/apps/bots/views.py",
            "server-bots.ts",
            "server.ts",
            "src/lib/proxyLinkParser.ts",
            "src/types/kashaneh.ts",
            "src/services/kashanehApi.ts",
            "src/pages/admin/AdminExternalConnectionsPage.tsx",
        ):
            content = (ROOT_DIR / rel_path).read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, msg=f"Forbidden ZWNJ found in {rel_path}")


if __name__ == "__main__":
    unittest.main()
