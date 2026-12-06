"""Unit and security audit tests for Android app download configuration and URL validation."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.cms_settings.android_app_validators import (  # noqa: E402
    AndroidDownloadValidationError,
    is_safe_apk_url_silent,
    is_safe_bazaar_url_silent,
    validate_apk_download_url,
    validate_bazaar_url,
    validate_sha256_checksum,
)
from config.central_config import load_central_config  # noqa: E402


class AndroidAppDownloadUnitTests(unittest.TestCase):
    def test_empty_defaults_and_valid_urls(self) -> None:
        self.assertEqual(validate_apk_download_url(""), "")
        self.assertEqual(validate_apk_download_url(None), "")
        self.assertEqual(validate_bazaar_url(""), "")
        self.assertEqual(validate_bazaar_url(None), "")

        self.assertEqual(
            validate_apk_download_url("https://dl.kashaneh.ir/android/kashaneh-v1.apk"),
            "https://dl.kashaneh.ir/android/kashaneh-v1.apk",
        )
        self.assertEqual(
            validate_apk_download_url("/media/releases/kashaneh.apk"),
            "/media/releases/kashaneh.apk",
        )
        self.assertEqual(
            validate_bazaar_url("https://cafebazaar.ir/app/ir.kashaneh.realestate"),
            "https://cafebazaar.ir/app/ir.kashaneh.realestate",
        )
        self.assertEqual(
            validate_bazaar_url("https://www.cafebazaar.ir/app/ir.kashaneh.realestate"),
            "https://www.cafebazaar.ir/app/ir.kashaneh.realestate",
        )

    def test_rejects_unsafe_or_placeholder_urls(self) -> None:
        bad_apk_urls = (
            "javascript:alert(1)",
            "http://cdn.kashaneh.ir/app.apk",
            "https://127.0.0.1/app.apk",
            "https://localhost/app.apk",
            "https://example.com/app.apk",
            "https://dl.kashaneh.ir/files/malware.exe",
            "//evil.ir/app.apk",
            "https://dl.kashaneh.ir/app with space.apk",
        )
        for bad in bad_apk_urls:
            with self.subTest(apk_url=bad):
                with self.assertRaises(AndroidDownloadValidationError):
                    validate_apk_download_url(bad)
                self.assertEqual(is_safe_apk_url_silent(bad), "")

        bad_bazaar_urls = (
            "http://cafebazaar.ir/app/ir.kashaneh.app",
            "https://evil-cafebazaar.ir/app/ir.kashaneh.app",
            "https://cafebazaar.ir/",
            "https://example.com/app",
            "javascript:void(0)",
        )
        for bad in bad_bazaar_urls:
            with self.subTest(bazaar_url=bad):
                with self.assertRaises(AndroidDownloadValidationError):
                    validate_bazaar_url(bad)
                self.assertEqual(is_safe_bazaar_url_silent(bad), "")

    def test_sha256_validation_and_central_config_defaults(self) -> None:
        self.assertEqual(validate_sha256_checksum(""), "")
        valid_hash = "a" * 64
        self.assertEqual(validate_sha256_checksum(valid_hash.upper()), valid_hash)
        with self.assertRaises(AndroidDownloadValidationError):
            validate_sha256_checksum("not-a-valid-sha256")

        cfg = load_central_config()
        self.assertFalse(cfg.android_app.direct_download_enabled)
        self.assertFalse(cfg.android_app.bazaar_download_enabled)
        self.assertEqual(cfg.android_app.apk_download_url, "")
        self.assertEqual(cfg.android_app.bazaar_url, "")

    def test_android_views_security_and_migration_present(self) -> None:
        views_path = BACKEND_DIR / "apps/cms_settings/android_app_views.py"
        src = views_path.read_text(encoding="utf-8")
        tree = ast.parse(src, filename=str(views_path))
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and node.name.startswith("Admin"):
                seg = ast.get_source_segment(src, node) or ""
                self.assertIn("AdminJWTAuthentication", seg)
                self.assertIn("IsAdminOrSuperAdmin", seg)

        mig_path = BACKEND_DIR / "apps/cms_settings/migrations/0002_android_app_settings.py"
        self.assertTrue(mig_path.is_file())
        ast.parse(mig_path.read_text(encoding="utf-8"), filename=str(mig_path))

        env_example = (BACKEND_DIR / ".env.example").read_text(encoding="utf-8")
        self.assertIn("ANDROID_DIRECT_APK_URL=", env_example)
        self.assertIn("ANDROID_BAZAAR_URL=", env_example)


if __name__ == "__main__":
    unittest.main()
