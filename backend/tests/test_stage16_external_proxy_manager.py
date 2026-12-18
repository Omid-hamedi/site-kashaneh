"""Stage 16 unit & contract tests: Telegram Proxy Manager, SSRF protection, controlled failover, and zero ZWNJ."""
from __future__ import annotations

import ast
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots import proxy_manager as PM  # noqa: E402


class _FakeProxyError(Exception):
    pass


class _FakeConnectTimeout(Exception):
    pass


class _FakeReadTimeout(Exception):
    pass


_FakeProxyError.__name__ = "ProxyError"
_FakeConnectTimeout.__name__ = "ConnectTimeout"
_FakeReadTimeout.__name__ = "ReadTimeout"


class Stage16ExternalProxyManagerTests(unittest.TestCase):
    def test_validate_proxy_inputs_blocks_ssrf_and_mtproto(self) -> None:
        valid = PM.validate_proxy_inputs(
            name="Germany SOCKS5",
            protocol="socks5",
            host="185.20.30.40",
            port=1080,
            username="kashaneh_proxy",
            allow_localhost=False,
        )
        self.assertEqual(valid["protocol"], "socks5")
        self.assertEqual(valid["port"], 1080)

        blocked_hosts = [
            "169.254.169.254",
            "127.0.0.1",
            "::1",
            "localhost",
            "10.0.0.5",
            "192.168.1.20",
            "172.16.0.12",
            "db",
            "redis",
            "celery_worker",
            "api.internal",
            "host.docker.internal",
        ]
        for bad_host in blocked_hosts:
            with self.assertRaises(PM.ProxyValidationError, msg=f"Expected SSRF block for {bad_host}"):
                PM.validate_proxy_inputs(
                    name="Bad Host",
                    protocol="socks5h",
                    host=bad_host,
                    port=1080,
                    allow_localhost=False,
                )

        # Explicit allow_localhost permits 127.0.0.1 tunnel while keeping cloud metadata & Docker DB blocked
        local_ok = PM.validate_proxy_inputs(
            name="Local Xray Tunnel",
            protocol="socks5h",
            host="127.0.0.1",
            port=10808,
            allow_localhost=True,
        )
        self.assertEqual(local_ok["host"], "127.0.0.1")

        for still_blocked in ("169.254.169.254", "db", "redis"):
            with self.assertRaises(PM.ProxyValidationError):
                PM.validate_proxy_inputs(
                    name="Still Blocked",
                    protocol="http",
                    host=still_blocked,
                    port=8080,
                    allow_localhost=True,
                )

        with self.assertRaises(PM.ProxyValidationError) as ctx:
            PM.validate_proxy_inputs(
                name="MTProto Test",
                protocol="mtproto",
                host="185.20.30.40",
                port=443,
            )
        self.assertEqual(ctx.exception.field, "protocol")
        self.assertIn("MTProto", ctx.exception.message)

    def test_build_proxy_url_masking_and_secret_sanitization(self) -> None:
        url = PM.build_proxy_url(
            protocol="socks5",
            host="proxy.kashaneh.example",
            port=1080,
            username="ops@admin",
            password="P@ss:Word/123!",
        )
        self.assertTrue(url.startswith("socks5h://"))
        self.assertIn("ops%40admin:P%40ss%3AWord%2F123%21@", url)

        ipv6_url = PM.build_proxy_url(protocol="http", host="2001:db8::1", port=3128)
        self.assertEqual(ipv6_url, "http://[2001:db8::1]:3128")

        self.assertEqual(PM.mask_username(""), "")
        self.assertEqual(PM.mask_username("ab"), "**")
        self.assertEqual(PM.mask_username("kashaneh_user"), "ka***r")

        secret_pwd = "Sup3r#Secret@Pass"
        secret_tok = "123456:AAFakeSecretTelegramToken"
        raw_err = (
            f"HTTPSConnectionPool(host='api.telegram.org'): Failed via {url} "
            f"token={secret_tok} pwd={secret_pwd}"
        )
        cleaned = PM.sanitize_proxy_error(
            raw_err,
            password=secret_pwd,
            username="ops@admin",
            bot_token=secret_tok,
        )
        self.assertNotIn(secret_pwd, cleaned)
        self.assertNotIn(secret_tok, cleaned)
        self.assertNotIn("P%40ss%3AWord", cleaned)

    def test_failure_classification_prevents_duplicate_non_idempotent_sends(self) -> None:
        # Pure connect / proxy failures -> eligible for failover AND safe to retry non-idempotent send
        self.assertEqual(PM.is_transport_or_proxy_failure(_FakeProxyError("Unable to connect to proxy")), (True, True))
        self.assertEqual(PM.is_transport_or_proxy_failure(RuntimeError("407 Proxy Authentication Required")), (True, True))
        self.assertEqual(PM.is_transport_or_proxy_failure(_FakeConnectTimeout("Connection refused")), (True, True))

        # ReadTimeout after packet transmission -> eligible for health failover, NEVER duplicate sendMessage!
        self.assertEqual(PM.is_transport_or_proxy_failure(_FakeReadTimeout("Read timed out.")), (True, False))

        # Telegram API business/auth HTTP errors -> never blame/switch proxy
        self.assertEqual(PM.is_transport_or_proxy_failure(RuntimeError("401 Unauthorized")), (False, False))
        self.assertEqual(PM.is_transport_or_proxy_failure(RuntimeError("400 Bad Request: chat not found")), (False, False))
        self.assertEqual(PM.is_transport_or_proxy_failure(RuntimeError("409 Conflict: terminated by other getUpdates")), (False, False))

    def test_failover_candidate_ordering_and_cooldown_exclusion(self) -> None:
        now = datetime(2026, 12, 8, 12, 0, 0, tzinfo=timezone.utc)
        candidates = PM.select_failover_candidates(
            [
                SimpleNamespace(id="p-disabled", is_enabled=False, is_default=True, priority=1, cooldown_until=None),
                SimpleNamespace(id="p-cooldown", is_enabled=True, is_default=True, priority=1, cooldown_until=now + timedelta(seconds=60)),
                SimpleNamespace(id="p-prio-20", is_enabled=True, is_default=False, priority=20, cooldown_until=None),
                SimpleNamespace(id="p-prio-5", is_enabled=True, is_default=False, priority=5, cooldown_until=None),
                SimpleNamespace(id="p-default-15", is_enabled=True, is_default=True, priority=15, cooldown_until=now - timedelta(seconds=5)),
                SimpleNamespace(id="p-active-excl", is_enabled=True, is_default=True, priority=1, cooldown_until=None),
            ],
            exclude_ids={"p-active-excl"},
            now=now,
        )
        self.assertEqual([c.id for c in candidates], ["p-default-15", "p-prio-5", "p-prio-20"])

    def test_telegram_only_isolation_and_full_stack_contracts(self) -> None:
        # 1) Django migration & models
        models_src = (BACKEND_DIR / "apps/bots/models.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(models_src))
        self.assertIn("class ExternalServiceProfile", models_src)
        self.assertIn("class TelegramProxyEndpoint", models_src)

        mig_src = (BACKEND_DIR / "apps/bots/migrations/0004_external_connections_proxy.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(mig_src))
        self.assertIn('("bots", "0003_bot_runtime_heartbeat")', mig_src)

        # 2) Telegram adapter uses TelegramProxyManager; Rubika does NOT route through Telegram proxy
        adapters_src = (BACKEND_DIR / "apps/bots/adapters.py").read_text(encoding="utf-8")
        self.assertIsNotNone(ast.parse(adapters_src))
        self.assertIn("TelegramProxyManager.execute_telegram_call", adapters_src)
        rubika_section = adapters_src.split("class RubikaAdapter", 1)[1]
        self.assertNotIn("TelegramProxyManager", rubika_section)

        # 3) Celery health task & Beat schedule
        tasks_src = (BACKEND_DIR / "apps/bots/tasks.py").read_text(encoding="utf-8")
        self.assertIn("check_telegram_proxies_health_task", tasks_src)
        celery_src = (BACKEND_DIR / "config/celery.py").read_text(encoding="utf-8")
        self.assertIn("check_telegram_proxies_health_task", celery_src)

        # 4) Views & URLs RBAC
        views_src = (BACKEND_DIR / "apps/bots/views.py").read_text(encoding="utf-8")
        self.assertIn('HasAdminPermission.for_keys("bots", "settings")', views_src)
        urls_src = (BACKEND_DIR / "apps/bots/urls.py").read_text(encoding="utf-8")
        self.assertIn("admin/external-connections/telegram/proxies/", urls_src)
        self.assertIn("admin/external-connections/telegram/health-check/", urls_src)

        # 5) Python dependencies & Docker isolation
        req_txt = (BACKEND_DIR / "requirements.txt").read_text(encoding="utf-8")
        req_lock = (BACKEND_DIR / "requirements.lock").read_text(encoding="utf-8")
        self.assertIn("PySocks", req_txt)
        self.assertIn("PySocks", req_lock)

        for compose_path in (
            BACKEND_DIR / "docker-compose.yml",
            ROOT_DIR / "docker-compose.prod.yml",
        ):
            compose_src = compose_path.read_text(encoding="utf-8")
            self.assertIn("NO_PROXY:", compose_src)
            self.assertIn("botapi.rubika.ir", compose_src)
            self.assertIn("tiles.openfreemap.org", compose_src)

        # 6) Express & Frontend contracts + strict Zero ZWNJ
        pkg_src = (ROOT_DIR / "package.json").read_text(encoding="utf-8")
        self.assertIn("https-proxy-agent", pkg_src)
        self.assertIn("socks-proxy-agent", pkg_src)

        files_without_zwnj = [
            BACKEND_DIR / "apps/bots/models.py",
            BACKEND_DIR / "apps/bots/proxy_manager.py",
            BACKEND_DIR / "apps/bots/adapters.py",
            BACKEND_DIR / "apps/bots/serializers.py",
            BACKEND_DIR / "apps/bots/views.py",
            BACKEND_DIR / "apps/bots/tasks.py",
            BACKEND_DIR / "docs/API_CONTRACTS.fa.txt",
            BACKEND_DIR / "docs/CONFIGURATION.fa.txt",
            ROOT_DIR / "server-bots.ts",
            ROOT_DIR / "server.ts",
            ROOT_DIR / "src/types/kashaneh.ts",
            ROOT_DIR / "src/services/kashanehApi.ts",
            ROOT_DIR / "src/pages/admin/AdminExternalConnectionsPage.tsx",
            ROOT_DIR / "src/components/admin/AdminLayout.tsx",
            ROOT_DIR / "src/App.tsx",
        ]
        for file_path in files_without_zwnj:
            content = file_path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, msg=f"Forbidden ZWNJ character found in {file_path}")


if __name__ == "__main__":
    unittest.main()
