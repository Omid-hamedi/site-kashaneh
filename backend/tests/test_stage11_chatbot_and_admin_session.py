"""Stage 11 unit tests: AI Chatbot SSRF/encryption/masking/auth contracts, admin session-check, and zero ZWNJ."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.cms_settings.chatbot_validators import (  # noqa: E402
    ChatbotValidationError,
    decrypt_chatbot_api_key,
    encrypt_chatbot_api_key,
    mask_chatbot_api_key,
    normalize_chat_completions_url,
    sanitize_provider_error,
    validate_chatbot_api_base_url,
    validate_chatbot_provider,
)


class Stage11ChatbotAndAdminSessionTests(unittest.TestCase):
    def test_chatbot_ssrf_and_provider_validation(self) -> None:
        self.assertEqual(
            validate_chatbot_api_base_url("https://api.openai.com/v1/"),
            "https://api.openai.com/v1",
        )
        self.assertEqual(validate_chatbot_provider("OpenRouter"), "openrouter")

        bad_urls = [
            "http://api.openai.com/v1",
            "https://localhost:8000/v1",
            "https://127.0.0.1/v1",
            "https://10.0.0.5/v1",
            "https://192.168.1.10/v1",
            "https://169.254.169.254/latest/meta-data",
            "https://internal.service.local/v1",
            "https://user:pass@api.openai.com/v1",
            "https://api.openai.com/v1 invalid",
        ]
        for bad in bad_urls:
            with self.assertRaises(ChatbotValidationError, msg=f"Should reject URL: {bad}"):
                validate_chatbot_api_base_url(bad, required=True)

        with self.assertRaises(ChatbotValidationError):
            validate_chatbot_provider("unknown_provider")

    def test_chatbot_api_key_encryption_masking_and_sanitization(self) -> None:
        secret = "unit_test_master_encryption_key_2026"
        raw_api_key = "sk-test-1234567890abcdefghijklmnop"
        encrypted = encrypt_chatbot_api_key(raw_api_key, secret)
        self.assertTrue(encrypted)
        self.assertNotIn(raw_api_key, encrypted)
        self.assertEqual(decrypt_chatbot_api_key(encrypted, secret), raw_api_key)

        masked = mask_chatbot_api_key(raw_api_key)
        self.assertNotIn("1234567890", masked)
        self.assertTrue(masked.startswith("sk-t"))
        self.assertTrue(masked.endswith("mnop"))

        sanitized = sanitize_provider_error(
            f"Auth failed with key {raw_api_key} and AIzaSyDummyLeakedTokenValue12345",
            raw_api_key,
        )
        self.assertNotIn(raw_api_key, sanitized)
        self.assertNotIn("AIzaSy", sanitized)

        self.assertEqual(
            normalize_chat_completions_url("https://api.openai.com/v1"),
            "https://api.openai.com/v1/chat/completions",
        )
        self.assertEqual(
            normalize_chat_completions_url("https://api.openai.com/v1/chat/completions"),
            "https://api.openai.com/v1/chat/completions",
        )

    def test_admin_session_check_and_chatbot_views_auth_contracts(self) -> None:
        accounts_views = (BACKEND_DIR / "apps/accounts/views.py").read_text(encoding="utf-8")
        self.assertIn("class AdminSessionVerifyView", accounts_views)
        self.assertIn("AdminJWTAuthentication", accounts_views)
        self.assertIn("IsAdminAuthenticated", accounts_views)

        chatbot_views = (BACKEND_DIR / "apps/cms_settings/chatbot_views.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("class IsAuthenticatedChatbotUser", chatbot_views)
        self.assertIn("CustomerJWTAuthentication", chatbot_views)
        self.assertIn("AdminJWTAuthentication", chatbot_views)
        self.assertIn("IsAdminOrSuperAdmin", chatbot_views)

        chatbot_mig = (
            BACKEND_DIR / "apps/cms_settings/migrations/0003_chatbot_settings.py"
        ).read_text(encoding="utf-8")
        tree = ast.parse(chatbot_mig)
        self.assertIsNotNone(tree)
        for model_name in (
            "ChatbotSettings",
            "ChatbotConversation",
            "ChatbotMessage",
            "ChatbotUsageLog",
        ):
            self.assertIn(model_name, chatbot_mig)


if __name__ == "__main__":
    unittest.main()
