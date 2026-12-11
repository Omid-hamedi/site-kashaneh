"""Stage 23 tests: Supplemental Telegram (Telethon MTProto) isolation, encryption/masking, proxy support, Docker, and full-stack parity."""
from __future__ import annotations

import ast
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.bots import adapters as ADAPTERS  # noqa: E402
from apps.bots import proxy_manager as PM  # noqa: E402
from apps.bots import telethon_service as TS  # noqa: E402
from config.central_config import load_central_config  # noqa: E402


class Stage23TelegramSupplementalTelethonTests(unittest.TestCase):
    def test_zero_zwnj_and_python_syntax(self) -> None:
        files_to_check = [
            "backend/apps/bots/models.py",
            "backend/apps/bots/migrations/0006_telegram_supplemental_telethon.py",
            "backend/apps/bots/telethon_service.py",
            "backend/apps/bots/telethon_runner.py",
            "backend/apps/bots/management/commands/run_telegram_supplemental_bot.py",
            "backend/apps/bots/adapters.py",
            "backend/apps/bots/proxy_manager.py",
            "backend/apps/bots/status_service.py",
            "backend/apps/bots/serializers.py",
            "backend/apps/bots/services.py",
            "backend/apps/bots/views.py",
            "backend/apps/core/seed_service.py",
            "backend/config/central_config.py",
            "backend/docs/API_CONTRACTS.fa.txt",
            "backend/docs/CONFIGURATION.fa.txt",
            "DEPLOYMENT_FA.md",
            "server-bots.ts",
            "server-chatbot-ads.ts",
            "server.ts",
            "src/types/kashaneh.ts",
            "src/services/seedData.ts",
            "src/services/kashanehApi.ts",
            "src/pages/admin/AdminCommunicationsPage.tsx",
            "src/pages/admin/AdminPropertyDetailPage.tsx",
            "src/pages/public/ChatbotPage.tsx",
        ]
        for rel in files_to_check:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing expected file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Found forbidden ZWNJ in {rel}")
            if rel.endswith(".py"):
                self.assertIsNotNone(ast.parse(text), f"Python syntax error in {rel}")

    def test_telethon_validation_masking_and_error_sanitization(self) -> None:
        parsed = TS.validate_telethon_credentials_input(
            auth_mode="user_session",
            proxy_mode="mtproto_first",
            api_id="29481726",
            api_hash="0123456789abcdef0123456789abcdef",
            session_string="1BVtsOHQBu2nQwR_sample_session_payload_12345",
            phone_number="+98 914 000 0000",
            flood_sleep_threshold=45,
        )
        self.assertEqual(parsed["auth_mode"], "user_session")
        self.assertEqual(parsed["proxy_mode"], "mtproto_first")
        self.assertEqual(parsed["api_id"], "29481726")
        self.assertEqual(parsed["phone_number"], "+989140000000")
        self.assertEqual(parsed["flood_sleep_threshold"], 45)

        with self.assertRaises(TS.TelethonValidationError):
            TS.validate_telethon_credentials_input(api_id="not_a_number")
        with self.assertRaises(TS.TelethonValidationError):
            TS.validate_telethon_credentials_input(api_hash="short_hash")
        with self.assertRaises(TS.TelethonValidationError):
            TS.validate_telethon_credentials_input(bot_token="invalidtoken")
        with self.assertRaises(TS.TelethonValidationError):
            TS.validate_telethon_credentials_input(session_string="short")

        api_hash = "abcdef0123456789abcdef0123456789"
        bot_token = "7123456789:AAFakeTelethonSecretTokenPayload_XYZ"
        session_str = "1BVtsOHQBu9SuperSecretSessionPayloadStringValue99"
        phone = "+989141234567"

        fake_row = SimpleNamespace(
            auth_mode="bot_token",
            proxy_mode="central",
            api_id_encrypted=PM.encrypt_proxy_password("29481726"),
            api_hash_encrypted=PM.encrypt_proxy_password(api_hash),
            bot_token_encrypted=PM.encrypt_proxy_password(bot_token),
            session_string_encrypted=PM.encrypt_proxy_password(session_str),
            phone_number_encrypted=PM.encrypt_proxy_password(phone),
            session_name="kashaneh_supplemental",
            device_model="Kashaneh Server MTProto",
            system_version="Linux",
            app_version="7.0",
            use_large_media_upload=True,
            auto_reconnect=True,
            flood_sleep_threshold=60,
            last_dc_id=4,
        )
        masked = TS.mask_telethon_config_for_admin(fake_row)
        self.assertTrue(masked["credentials_ready"])
        self.assertEqual(masked["credential_source"], "panel")
        self.assertTrue(masked["has_api_id"])
        self.assertTrue(masked["has_api_hash"])
        self.assertTrue(masked["has_bot_token"])
        self.assertEqual(masked["last_dc_id"], 4)
        serialized = str(masked)
        self.assertNotIn("29481726", serialized)
        self.assertNotIn(api_hash, serialized)
        self.assertNotIn(bot_token, serialized)
        self.assertNotIn(session_str, serialized)
        self.assertNotIn(phone, serialized)

        sanitized_err = TS.sanitize_telethon_error(
            f"Connection failed api_id=29481726 hash={api_hash} token={bot_token} sess={session_str} socks5://u:pass99@1.2.3.4:1080",
            api_id="29481726",
            api_hash=api_hash,
            bot_token=bot_token,
            session_string=session_str,
            proxy_password="pass99",
            proxy_username="u",
        )
        self.assertNotIn("29481726", sanitized_err)
        self.assertNotIn(api_hash, sanitized_err)
        self.assertNotIn(bot_token, sanitized_err)
        self.assertNotIn(session_str, sanitized_err)
        self.assertNotIn("pass99", sanitized_err)

    def test_telethon_proxy_spec_mtproto_and_ssrf_protection(self) -> None:
        mt_spec = TS.build_telethon_proxy_spec(
            protocol="mtproto",
            host="185.20.30.40",
            port=443,
            password_or_secret="dd00000000000000000000000000000001",
            name="Iran Edge MTProto",
        )
        self.assertEqual(mt_spec["kind"], "mtproto")
        self.assertEqual(mt_spec["host"], "185.20.30.40")
        self.assertEqual(mt_spec["port"], 443)

        s5_spec = TS.build_telethon_proxy_spec(
            protocol="socks5h",
            host="185.20.30.41",
            port=1080,
            username="usr1",
            password_or_secret="secret1",
        )
        self.assertEqual(s5_spec["kind"], "pysocks")
        self.assertEqual(s5_spec["protocol"], "socks5h")
        self.assertEqual(s5_spec["rdns"], True)

        for blocked in ("telegram_supplemental_bot", "db", "redis", "169.254.169.254", "10.0.0.1"):
            with self.assertRaises((PM.ProxyValidationError, ValueError)):
                TS.build_telethon_proxy_spec(
                    protocol="socks5",
                    host=blocked,
                    port=1080,
                )

    def test_platform_capabilities_isolation_and_adapter_dispatch(self) -> None:
        self.assertEqual(
            ADAPTERS.PLATFORM_CAPABILITIES["telegram"].library_name,
            "pyTelegramBotAPI",
        )
        self.assertEqual(
            ADAPTERS.PLATFORM_CAPABILITIES["telegram_supplemental"].library_name,
            "Telethon",
        )
        self.assertEqual(
            ADAPTERS.PLATFORM_CAPABILITIES["rubika"].library_name,
            "rubiko",
        )
        self.assertNotIn("whatsapp", ADAPTERS.PLATFORM_CAPABILITIES)

        self.assertIsInstance(ADAPTERS.get_adapter_for_platform("telegram"), ADAPTERS.TelegramAdapter)
        self.assertIsInstance(
            ADAPTERS.get_adapter_for_platform("telegram_supplemental"),
            TS.TelethonAdapter,
        )
        self.assertIsInstance(ADAPTERS.get_adapter_for_platform("rubika"), ADAPTERS.RubikaAdapter)

    def test_central_config_masks_telethon_secrets(self) -> None:
        with patch.dict(
            os.environ,
            {
                "TELEGRAM_SUPPLEMENTAL_ENABLED": "true",
                "TELEGRAM_SUPPLEMENTAL_AUTH_MODE": "bot_token",
                "TELEGRAM_SUPPLEMENTAL_API_ID": "29481726",
                "TELEGRAM_SUPPLEMENTAL_API_HASH": "0123456789abcdef0123456789abcdef",
                "TELEGRAM_SUPPLEMENTAL_BOT_TOKEN": "7123456789:AAFakeSecretEnvToken",
            },
            clear=False,
        ):
            cfg = load_central_config()
            self.assertTrue(cfg.telegram_supplemental.enabled)
            masked_dict = cfg.to_masked_admin_dict()
            self.assertIn("telegram_supplemental", masked_dict)
            raw_text = str(masked_dict["telegram_supplemental"])
            self.assertNotIn("29481726", raw_text)
            self.assertNotIn("0123456789abcdef0123456789abcdef", raw_text)
            self.assertNotIn("7123456789:AAFakeSecretEnvToken", raw_text)

    def test_docker_env_and_frontend_security_invariants(self) -> None:
        req = (ROOT_DIR / "backend/requirements.txt").read_text(encoding="utf-8")
        lock = (ROOT_DIR / "backend/requirements.lock").read_text(encoding="utf-8")
        self.assertIn("Telethon", req)
        self.assertIn("Telethon==", lock)

        for compose_rel in ("backend/docker-compose.yml", "docker-compose.prod.yml"):
            compose_txt = (ROOT_DIR / compose_rel).read_text(encoding="utf-8")
            self.assertIn("telegram_supplemental_bot:", compose_txt)
            self.assertIn("run_telegram_supplemental_bot", compose_txt)
            self.assertIn("telethon_session_data", compose_txt)
            self.assertIn("telegram_supplemental_bot", compose_txt.split("NO_PROXY")[1][:200])

        for env_rel in (".env.example", "backend/.env.example", "backend/.env.prod.example"):
            env_txt = (ROOT_DIR / env_rel).read_text(encoding="utf-8")
            self.assertIn("TELEGRAM_SUPPLEMENTAL_API_ID=", env_txt)
            self.assertIn("TELEGRAM_SUPPLEMENTAL_API_HASH=", env_txt)
            self.assertNotIn("VITE_TELEGRAM_SUPPLEMENTAL", env_txt)

        admin_comm = (ROOT_DIR / "src/pages/admin/AdminCommunicationsPage.tsx").read_text(encoding="utf-8")
        self.assertNotIn("window.alert", admin_comm)
        self.assertNotIn("window.confirm", admin_comm)
        self.assertNotIn("window.open", admin_comm)
        self.assertNotIn("TELEGRAM_SUPPLEMENTAL_API_HASH", admin_comm)


if __name__ == "__main__":
    unittest.main()
