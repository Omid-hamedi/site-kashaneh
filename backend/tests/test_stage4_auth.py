"""Stage 4 verification tests: phone normalization, OTP/TOTP crypto, scoped JWTs, SMS privacy, and AST RBAC."""
from __future__ import annotations

import ast
import logging
import sys
import time
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.accounts.crypto import (  # noqa: E402
    build_totp_provisioning_uri,
    compute_totp_code,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_numeric_otp,
    generate_recovery_codes,
    generate_totp_base32_secret,
    hash_otp_code,
    hash_recovery_code,
    normalize_iran_phone,
    verify_otp_hash,
    verify_recovery_code,
    verify_totp_code,
)
from apps.accounts.sms import ConsoleSmsProvider, WebhookSmsProvider  # noqa: E402
from apps.accounts.tokens import ScopedTokenService, TokenValidationError  # noqa: E402
from config.central_config import SmsConfig  # noqa: E402


class Stage4AuthCryptoAndIsolationTests(unittest.TestCase):
    def test_phone_normalization_and_validation(self) -> None:
        self.assertEqual(normalize_iran_phone("09141234567"), "09141234567")
        self.assertEqual(normalize_iran_phone("+98 914-123-4567"), "09141234567")
        self.assertEqual(normalize_iran_phone("۰۹۱۴۱۲۳۴۵۶۷"), "09141234567")
        self.assertEqual(normalize_iran_phone("00989141234567"), "09141234567")
        for bad in ("02112345678", "12345", "0914123", "abc"):
            with self.assertRaises(ValueError):
                normalize_iran_phone(bad)

    def test_otp_hashing_never_stores_plaintext(self) -> None:
        code = generate_numeric_otp(6)
        self.assertEqual(len(code), 6)
        self.assertTrue(code.isdigit())

        digest = hash_otp_code("09141234567", "login_otp", code, "pepper-test-key")
        self.assertNotIn(code, digest)
        self.assertTrue(verify_otp_hash("09141234567", "login_otp", code, digest, "pepper-test-key"))
        self.assertFalse(verify_otp_hash("09141234567", "login_otp", "000000", digest, "pepper-test-key"))
        self.assertFalse(verify_otp_hash("09149999999", "login_otp", code, digest, "pepper-test-key"))

    def test_totp_secret_encryption_and_rfc6238_verification(self) -> None:
        secret = generate_totp_base32_secret()
        enc_key = "test-totp-encryption-key-material"
        encrypted = encrypt_totp_secret(secret, enc_key)
        self.assertNotIn(secret, encrypted)
        self.assertEqual(decrypt_totp_secret(encrypted, enc_key), secret)

        with self.assertRaises(Exception):
            decrypt_totp_secret(encrypted, "wrong-encryption-key")

        now_ts = int(time.time())
        valid_code = compute_totp_code(secret, for_time=now_ts)
        self.assertTrue(verify_totp_code(secret, valid_code, for_time=now_ts))
        self.assertFalse(verify_totp_code(secret, "000000" if valid_code != "000000" else "111111", for_time=now_ts))
        uri = build_totp_provisioning_uri(secret, "admin_tabriz")
        self.assertIn("otpauth://totp/Kashaneh:admin_tabriz", uri)

    def test_recovery_codes_are_hashed_and_verifiable(self) -> None:
        codes = generate_recovery_codes(8)
        self.assertEqual(len(codes), 8)
        self.assertEqual(len(set(codes)), 8)
        stored = hash_recovery_code(codes[0], "pepper")
        self.assertNotIn(codes[0], stored)
        self.assertTrue(verify_recovery_code(codes[0], stored, "pepper"))
        self.assertFalse(verify_recovery_code(codes[1], stored, "pepper"))

    def test_scoped_jwt_prevents_cross_scope_privilege_escalation(self) -> None:
        svc = ScopedTokenService(signing_key="test-jwt-signing-key-2026")
        now_ts = 1_760_000_000

        customer_pair = svc.issue_token_pair(
            subject_id="cust-1",
            scope="customer",
            role="user",
            session_id="sess-c1",
            now_ts=now_ts,
        )
        admin_pair = svc.issue_token_pair(
            subject_id="adm-1",
            scope="admin",
            role="super_admin",
            session_id="sess-a1",
            now_ts=now_ts,
        )

        # Customer token cannot be used on admin scope
        with self.assertRaises(TokenValidationError):
            svc.decode_jwt(customer_pair["access"], expected_scope="admin", now_ts=now_ts + 10)

        # Admin token cannot be used on customer scope
        with self.assertRaises(TokenValidationError):
            svc.decode_jwt(admin_pair["access"], expected_scope="customer", now_ts=now_ts + 10)

        # Customer token cannot claim admin role
        with self.assertRaises(ValueError):
            svc.issue_token_pair(
                subject_id="cust-1",
                scope="customer",
                role="admin",
                session_id="sess-bad",
                now_ts=now_ts,
            )

        # Tampered or expired token fails
        tampered = customer_pair["access"][:-3] + "xyz"
        with self.assertRaises(TokenValidationError):
            svc.decode_jwt(tampered, expected_scope="customer", now_ts=now_ts + 10)
        with self.assertRaises(TokenValidationError):
            svc.decode_jwt(customer_pair["access"], expected_scope="customer", now_ts=now_ts + 999999)

    def test_sms_provider_never_logs_raw_otp_and_rejects_placeholders(self) -> None:
        raw_otp = "849271"
        provider = ConsoleSmsProvider()
        with self.assertLogs("kashaneh.sms", level=logging.INFO) as captured:
            res = provider.send_otp("09141234567", raw_otp, "login_otp")
        self.assertTrue(res.delivered)
        joined_logs = "\n".join(captured.output)
        self.assertNotIn(raw_otp, joined_logs)
        self.assertNotIn("09141234567", joined_logs)

        webhook = WebhookSmsProvider(
            SmsConfig(
                provider="custom",
                api_url="https://sms-provider.example.invalid/v1/send",
                api_key="CHANGE_ME_SMS_API_KEY",
                sender_number="CHANGE_ME",
                otp_template_id="1",
            )
        )
        res_fail = webhook.send_otp("09141234567", raw_otp, "login_otp")
        self.assertFalse(res_fail.delivered)

    def test_strict_four_field_registration_and_admin_views_isolation(self) -> None:
        ser_src = (BACKEND_DIR / "apps" / "accounts" / "serializers.py").read_text(encoding="utf-8")
        self.assertIn('ALLOWED_REGISTER_FIELDS = frozenset({"first_name", "last_name", "phone", "password"})', ser_src)

        views_src = (BACKEND_DIR / "apps" / "accounts" / "views.py").read_text(encoding="utf-8")
        tree = ast.parse(views_src)
        protected_admin_views = {
            "AdminLogoutView",
            "AdminTOTPSetupView",
            "AdminTOTPVerifyView",
            "AdminTOTPDisableView",
            "AdminSessionListView",
            "AdminSessionRevokeView",
            "AdminAccountsCollectionView",
            "AdminAccountDetailView",
        }
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and node.name in protected_admin_views:
                src_seg = ast.get_source_segment(views_src, node) or ""
                self.assertIn("AdminJWTAuthentication", src_seg, f"{node.name} must enforce AdminJWTAuthentication")

    def test_zero_zwnj_across_stage4_files(self) -> None:
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*.py"):
            if "\u200c" in path.read_text(encoding="utf-8"):
                hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [])


if __name__ == "__main__":
    unittest.main()
