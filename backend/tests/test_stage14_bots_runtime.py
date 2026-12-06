"""Stage 14 unit & security tests: bot polling runners, honest connection status, /start flow, and Docker config."""
from __future__ import annotations

import ast
import importlib
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots.adapters import (  # noqa: E402
    PLATFORM_CAPABILITIES,
    sanitize_bot_error_message,
)
from apps.bots.status_service import evaluate_bot_runtime_status  # noqa: E402
from apps.bots.templates import (  # noqa: E402
    format_about_message,
    format_contact_message,
    format_welcome_message,
)


class Stage14BotsRuntimeTests(unittest.TestCase):
    def test_honest_four_state_status_never_fakes_connected_from_token_alone(self) -> None:
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)

        # 1) Token present & enabled, but NO listener heartbeat -> MUST NOT be connected
        res_no_hb = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=False,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="connected",
            polling_active=False,
            last_heartbeat_at=None,
            last_successful_api_at=None,
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_no_hb["connection_status"], "disconnected")
        self.assertFalse(res_no_hb["listener_active"])
        self.assertTrue(res_no_hb["token_configured"])

        # 2) API check succeeded (getMe ok), but polling listener inactive -> disconnected
        res_api_only = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=True,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="disconnected",
            polling_active=False,
            last_heartbeat_at=None,
            last_successful_api_at=now - timedelta(seconds=5),
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_api_only["connection_status"], "disconnected")
        self.assertIn("API", res_api_only["status_reason"])

        # 3) Stale heartbeat (> TTL) -> disconnected even if polling_active flag remained True
        res_stale = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=True,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="connected",
            polling_active=True,
            last_heartbeat_at=now - timedelta(seconds=120),
            last_successful_api_at=now - timedelta(seconds=120),
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_stale["connection_status"], "disconnected")
        self.assertFalse(res_stale["listener_active"])

        # 4) Active listener + fresh heartbeat + API verified -> connected
        res_ok = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=True,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="connected",
            polling_active=True,
            last_heartbeat_at=now - timedelta(seconds=10),
            last_successful_api_at=now - timedelta(seconds=10),
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_ok["connection_status"], "connected")
        self.assertTrue(res_ok["listener_active"])

        # 5) Connecting with fresh heartbeat -> connecting
        res_connecting = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=True,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="connecting",
            polling_active=False,
            last_heartbeat_at=now - timedelta(seconds=3),
            last_successful_api_at=None,
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_connecting["connection_status"], "connecting")

        # 6) Placeholder token while enabled -> error
        res_missing_tok = evaluate_bot_runtime_status(
            enabled=True,
            env_enabled=False,
            token_or_secret="CHANGE_ME_TELEGRAM_BOT_TOKEN",
            stored_connection_status="disconnected",
            polling_active=False,
            last_heartbeat_at=None,
            last_successful_api_at=None,
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_missing_tok["connection_status"], "error")
        self.assertFalse(res_missing_tok["token_configured"])

        # 7) Disabled -> disconnected
        res_disabled = evaluate_bot_runtime_status(
            enabled=False,
            env_enabled=False,
            token_or_secret="123456:REAL_BOT_TOKEN_ABC",
            stored_connection_status="connected",
            polling_active=True,
            last_heartbeat_at=now,
            last_successful_api_at=now,
            last_error_at=None,
            last_error_message="",
            heartbeat_ttl_seconds=60,
            now=now,
        )
        self.assertEqual(res_disabled["connection_status"], "disconnected")

    def test_token_sanitization_and_persian_welcome_templates(self) -> None:
        secret_token = "987654321:AAExampleSecretTokenString"
        sanitized = sanitize_bot_error_message(
            f"Connection failed to https://api.telegram.org/bot{secret_token}/getUpdates",
            secret_token,
        )
        self.assertNotIn(secret_token, sanitized)
        self.assertIn("***BOT_TOKEN***", sanitized)

        welcome = format_welcome_message(
            brand_name="املاک کاشانه",
            public_site_url="https://kashaneh.example",
            is_admin=False,
        )
        self.assertIn("سلام", welcome)
        self.assertIn("/latest", welcome)
        self.assertIn("/search", welcome)
        self.assertIn("/contact", welcome)
        self.assertNotIn("/admin_status", welcome)
        self.assertNotIn("\u200c", welcome)

        welcome_admin = format_welcome_message(
            brand_name="املاک کاشانه",
            public_site_url="https://kashaneh.example",
            is_admin=True,
        )
        self.assertIn("/admin_status", welcome_admin)

        contact_text = format_contact_message(
            {
                "brand_name": "املاک کاشانه",
                "main_phone": "04133300000",
                "support_phone": "09140000000",
                "office_address": "تبریز، ولیعصر",
                "working_hours": "۹ تا ۲۱",
            }
        )
        self.assertIn("04133300000", contact_text)
        about_text = format_about_message({"heading": "درباره کاشانه", "summary": "مرجع معاملات تبریز"})
        self.assertIn("درباره کاشانه", about_text)

    def test_incoming_command_parser_with_mocked_services(self) -> None:
        fake_services = types.ModuleType("apps.bots.services")
        fake_services.execute_bot_menu_command = lambda **kwargs: {
            "command": kwargs["command"],
            "message": "پاسخ نمونه",
        }
        with mock.patch.dict(sys.modules, {"apps.bots.services": fake_services}):
            cmd_mod = importlib.import_module("apps.bots.command_handler")
            self.assertEqual(cmd_mod.parse_incoming_text_to_command("/start"), ("/start", ""))
            self.assertEqual(
                cmd_mod.parse_incoming_text_to_command("/start@KashanehBot"), ("/start", "")
            )
            self.assertEqual(
                cmd_mod.parse_incoming_text_to_command("/search ولیعصر"), ("/search", "ولیعصر")
            )
            self.assertEqual(
                cmd_mod.parse_incoming_text_to_command("جدیدترین املاک"), ("/latest", "")
            )
            self.assertEqual(
                cmd_mod.parse_incoming_text_to_command("آپارتمان زعفرانیه"),
                ("/search", "آپارتمان زعفرانیه"),
            )

    def test_docker_compose_requirements_and_ast_compliance(self) -> None:
        self.assertIn("telegram", PLATFORM_CAPABILITIES)
        self.assertIn("rubika", PLATFORM_CAPABILITIES)
        self.assertFalse(PLATFORM_CAPABILITIES["rubika"].supports_edit)
        self.assertFalse(PLATFORM_CAPABILITIES["rubika"].supports_remote_delete)

        req_txt = (BACKEND_DIR / "requirements.txt").read_text(encoding="utf-8")
        req_lock = (BACKEND_DIR / "requirements.lock").read_text(encoding="utf-8")
        self.assertIn("rubiko==2.0.2", req_txt)
        self.assertIn("rubiko==2.0.2", req_lock)
        self.assertIn("requests", req_txt)

        for compose_path in (
            BACKEND_DIR / "docker-compose.yml",
            ROOT_DIR / "docker-compose.prod.yml",
        ):
            text = compose_path.read_text(encoding="utf-8")
            self.assertIn("telegram_bot:", text)
            self.assertIn("rubika_bot:", text)
            self.assertIn("run_telegram_bot", text)
            self.assertIn("run_rubika_bot", text)
            self.assertIn("restart: unless-stopped", text)

        env_ex = (BACKEND_DIR / ".env.example").read_text(encoding="utf-8")
        self.assertIn("BOT_HEARTBEAT_TTL_SECONDS=", env_ex)
        self.assertIn("TELEGRAM_BOT_TOKEN=CHANGE_ME_TELEGRAM_BOT_TOKEN", env_ex)
        self.assertIn("RUBIKA_BOT_TOKEN=CHANGE_ME_RUBIKA_BOT_TOKEN", env_ex)

        bot_py_files = list((BACKEND_DIR / "apps/bots").rglob("*.py"))
        self.assertGreaterEqual(len(bot_py_files), 10)
        for py_path in bot_py_files:
            src = py_path.read_text(encoding="utf-8")
            ast.parse(src, filename=str(py_path))
            self.assertNotIn("\u200c", src, f"ZWNJ found in {py_path}")


if __name__ == "__main__":
    unittest.main()
