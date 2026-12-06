"""Stage 2 verification tests: structure, central config, secret masking, and domain matrix."""
from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.core.constants import (  # noqa: E402
    CATEGORY_BY_SLUG,
    ORDERED_CATEGORY_DEFINITIONS,
    validate_category_and_deal_type,
)
from config.central_config import load_central_config  # noqa: E402
from config.env import mask_secret  # noqa: E402


class Stage2SetupTests(unittest.TestCase):
    def test_required_stage2_files_exist(self) -> None:
        required_paths = [
            ".env.example",
            ".gitignore",
            "Dockerfile",
            "docker-compose.yml",
            "docker/nginx.conf",
            "requirements.txt",
            "requirements.lock",
            "pyproject.toml",
            "manage.py",
            "README.md",
            "docs/CONFIGURATION.fa.txt",
            "docs/PROJECT_GUIDE.fa.txt",
            "config/env.py",
            "config/central_config.py",
            "config/settings/base.py",
            "config/settings/dev.py",
            "config/settings/prod.py",
            "config/celery.py",
            "config/urls.py",
            "apps/core/constants.py",
            "scripts/backup_postgres.sh",
            "scripts/restore_postgres.sh",
        ]
        for rel in required_paths:
            self.assertTrue((BACKEND_DIR / rel).exists(), f"Missing required file: {rel}")

    def test_central_config_masks_secrets_and_flags_placeholders(self) -> None:
        old_token = os.environ.get("TELEGRAM_BOT_TOKEN")
        try:
            os.environ["TELEGRAM_BOT_TOKEN"] = "123456789:ABCDEF_TEST_SAMPLE_TOKEN"
            cfg = load_central_config()
            masked = cfg.to_masked_admin_dict()
            self.assertNotIn("ABCDEF_TEST_SAMPLE_TOKEN", str(masked))
            self.assertEqual(mask_secret("CHANGE_ME_KEY"), "PLACEHOLDER_NOT_CONFIGURED")
            self.assertEqual(mask_secret("secret_value_9988"), "*************9988")
            problems = cfg.validate_production_secrets()
            self.assertIn("DJANGO_SECRET_KEY", problems)
        finally:
            if old_token is None:
                os.environ.pop("TELEGRAM_BOT_TOKEN", None)
            else:
                os.environ["TELEGRAM_BOT_TOKEN"] = old_token

    def test_central_category_and_deal_matrix(self) -> None:
        self.assertEqual(
            [c.slug for c in ORDERED_CATEGORY_DEFINITIONS],
            ["apartment", "courtyard", "shop", "villa_garden", "land", "industrial"],
        )
        validate_category_and_deal_type("apartment", "presale")
        for non_apartment in ("courtyard", "shop", "villa_garden", "land", "industrial"):
            with self.assertRaises(ValueError):
                validate_category_and_deal_type(non_apartment, "presale")
        for restricted in ("land", "industrial"):
            self.assertEqual(CATEGORY_BY_SLUG[restricted].allowed_deals, ("sale", "partnership"))
            with self.assertRaises(ValueError):
                validate_category_and_deal_type(restricted, "rent")

    def test_zero_zwnj_in_backend_files(self) -> None:
        exts = {".py", ".txt", ".md", ".yml", ".yaml", ".toml", ".sh", ".conf"}
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*"):
            if path.is_file() and (path.suffix in exts or path.name == ".env.example"):
                content = path.read_text(encoding="utf-8")
                if "\u200c" in content:
                    hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [], f"Found forbidden ZWNJ in: {hits}")


if __name__ == "__main__":
    unittest.main()
