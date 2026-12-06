"""Stage 10 final audit tests: API contract coverage, prod hardening, backup, healthcheck, and zero-ZWNJ."""
from __future__ import annotations

import ast
import re
import subprocess
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _extract_routes_from_urls_file(urls_path: Path) -> list[str]:
    tree = ast.parse(urls_path.read_text(encoding="utf-8"), filename=str(urls_path))
    routes: list[str] = []
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == "path"
            and node.args
            and isinstance(node.args[0], ast.Constant)
            and isinstance(node.args[0].value, str)
        ):
            # Ignore top-level include("...") calls in config/urls.py unless it's health/
            is_include = (
                len(node.args) >= 2
                and isinstance(node.args[1], ast.Call)
                and isinstance(node.args[1].func, ast.Name)
                and node.args[1].func.id == "include"
            )
            if not is_include:
                route = node.args[0].value.lstrip("/")
                if not route.startswith("api/"):
                    route = f"api/v1/{route}"
                routes.append("/" + route)
    return routes


class Stage10FinalAuditTests(unittest.TestCase):
    def test_stage10_docs_scripts_and_migrations_exist(self) -> None:
        required_files = [
            "README.md",
            "docs/PROJECT_GUIDE.fa.txt",
            "docs/CONFIGURATION.fa.txt",
            "docs/API_CONTRACTS.fa.txt",
            ".env.example",
            ".gitignore",
            "requirements.txt",
            "requirements.lock",
            "docker-compose.yml",
            "Dockerfile",
            "docker/nginx.conf",
            "scripts/backup_postgres.sh",
            "scripts/restore_postgres.sh",
            "scripts/verify_deploy.sh",
        ]
        for rel in required_files:
            path = BACKEND_DIR / rel
            self.assertTrue(path.is_file(), f"Missing Stage 10 required file: {rel}")
            self.assertGreater(path.stat().st_size, 0, f"Empty required file: {rel}")

        db_apps = [
            "accounts",
            "locations",
            "properties",
            "coding",
            "media_files",
            "favorites_compare",
            "requests_flow",
            "analytics",
            "cms_settings",
            "bots",
            "audit",
        ]
        for app_name in db_apps:
            mig = BACKEND_DIR / "apps" / app_name / "migrations" / "0001_initial.py"
            self.assertTrue(mig.is_file(), f"Missing initial migration for app: {app_name}")

        expected_django_suites = [
            "apps/accounts/tests_django_auth.py",
            "apps/properties/tests_django_stage5.py",
            "apps/properties/tests_django_stage6.py",
            "apps/properties/tests_django_stage7.py",
            "apps/analytics/tests_django_stage8.py",
            "apps/bots/tests_django_stage9.py",
        ]
        for suite_rel in expected_django_suites:
            self.assertTrue((BACKEND_DIR / suite_rel).is_file(), f"Missing Django suite: {suite_rel}")

        pyproject_src = (BACKEND_DIR / "pyproject.toml").read_text(encoding="utf-8")
        self.assertIn("tests_django_*.py", pyproject_src)

    def test_every_mounted_endpoint_is_documented_in_api_contracts(self) -> None:
        contracts_text = (BACKEND_DIR / "docs/API_CONTRACTS.fa.txt").read_text(encoding="utf-8")
        mounted_routes: list[str] = []
        mounted_routes.extend(_extract_routes_from_urls_file(BACKEND_DIR / "config/urls.py"))
        for app_urls in sorted((BACKEND_DIR / "apps").glob("*/urls.py")):
            mounted_routes.extend(_extract_routes_from_urls_file(app_urls))

        self.assertGreaterEqual(len(mounted_routes), 50)
        missing = [route for route in mounted_routes if route not in contracts_text]
        self.assertEqual(missing, [], f"Routes missing from API_CONTRACTS.fa.txt: {missing}")

    def test_production_settings_and_healthcheck_compliance(self) -> None:
        prod_src = (BACKEND_DIR / "config/settings/prod.py").read_text(encoding="utf-8")
        self.assertIn("DEBUG = False", prod_src)
        self.assertIn("validate_production_secrets()", prod_src)
        self.assertIn("SECURE_SSL_REDIRECT", prod_src)
        self.assertIn('SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]', prod_src)
        self.assertIn("SESSION_COOKIE_SECURE = True", prod_src)
        self.assertIn("CSRF_COOKIE_SECURE = True", prod_src)
        self.assertIn('X_FRAME_OPTIONS = "DENY"', prod_src)

        health_src = (BACKEND_DIR / "apps/core/health.py").read_text(encoding="utf-8")
        self.assertIn("SELECT 1;", health_src)
        self.assertIn("cache.set", health_src)
        self.assertIn("HTTP_503_SERVICE_UNAVAILABLE", health_src)
        self.assertNotIn("SECRET_KEY", health_src)

        compose_src = (BACKEND_DIR / "docker-compose.yml").read_text(encoding="utf-8")
        for svc in ("db:", "redis:", "web:", "celery_worker:", "celery_beat:", "nginx:"):
            self.assertIn(svc, compose_src)
        self.assertIn("/api/v1/health/", compose_src)
        self.assertIn("condition: service_healthy", compose_src)

    def test_single_postgres_database_and_no_leaked_secrets(self) -> None:
        base_src = (BACKEND_DIR / "config/settings/base.py").read_text(encoding="utf-8")
        tree = ast.parse(base_src)
        databases_keys: list[str] = []
        for node in tree.body:
            if (
                isinstance(node, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == "DATABASES" for t in node.targets)
                and isinstance(node.value, ast.Dict)
            ):
                for k in node.value.keys:
                    if isinstance(k, ast.Constant) and isinstance(k.value, str):
                        databases_keys.append(k.value)
        self.assertEqual(databases_keys, ["default"])

        secret_patterns = (
            re.compile(r"AKIA[0-9A-Z]{16}"),
            re.compile(r"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----"),
            re.compile(r"ghp_[A-Za-z0-9]{20,}"),
            re.compile(r"xoxb-[0-9A-Za-z-]{20,}"),
        )
        for path in BACKEND_DIR.rglob("*"):
            if path.is_file() and path.suffix in {".py", ".txt", ".md", ".yml", ".sh", ".conf"}:
                content = path.read_text(encoding="utf-8")
                for pattern in secret_patterns:
                    self.assertIsNone(
                        pattern.search(content),
                        f"Potential real secret pattern found in {path.relative_to(BACKEND_DIR)}",
                    )
                self.assertNotIn("\u200c", content, f"Forbidden ZWNJ found in {path.name}")

    def test_shell_scripts_syntax_and_backup_policy(self) -> None:
        backup_src = (BACKEND_DIR / "scripts/backup_postgres.sh").read_text(encoding="utf-8")
        restore_src = (BACKEND_DIR / "scripts/restore_postgres.sh").read_text(encoding="utf-8")
        self.assertIn("pg_dump", backup_src)
        self.assertIn("BACKUP_ENCRYPTION_KEY", backup_src)
        self.assertIn("aes-256-cbc", backup_src)
        self.assertNotIn("tar ", backup_src)
        self.assertIn("BACKUP_ENCRYPTION_KEY", restore_src)

        for script in sorted((BACKEND_DIR / "scripts").glob("*.sh")):
            res = subprocess.run(
                ["bash", "-n", str(script)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, f"bash -n failed for {script.name}: {res.stderr}")


if __name__ == "__main__":
    unittest.main()
