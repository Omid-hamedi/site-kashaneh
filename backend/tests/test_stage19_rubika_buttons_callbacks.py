"""Stage 19 unit tests: Rubika button callbacks, inline_keypad strict handling, submenus, state, and single-poller guard."""
from __future__ import annotations

import importlib
import json
import os
import sys
import tempfile
import types
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots.adapters import (  # noqa: E402
    BotApiError,
    BotAuthenticationError,
    BotNetworkError,
    RubikaAdapter,
    build_rubika_inline_keypad,
)
from config.central_config import BotPlatformConfig  # noqa: E402


class _FakeHttpResponse:
    def __init__(self, status_code: int = 200, payload: dict | None = None, text: str = "") -> None:
        self.status_code = status_code
        self._payload = payload
        self.text = text or (json.dumps(payload) if payload is not None else "")

    @property
    def ok(self) -> bool:
        return 200 <= self.status_code < 300

    def json(self):
        if self._payload is None:
            raise ValueError("invalid json")
        return self._payload


class _FakeTimeoutError(Exception):
    pass


def _make_rubika_adapter(token: str = "RBK_TEST_TOKEN_SECRET_123456") -> RubikaAdapter:
    return RubikaAdapter(
        BotPlatformConfig(
            enabled=True,
            token_or_secret=token,
            default_destination="c0_default",
            admin_ids=("admin_1",),
        )
    )


def _import_runner_with_stubs():
    """Import apps.bots.runner cleanly in lightweight environments without full Django runtime."""
    created_modules: dict[str, types.ModuleType] = {}

    if "django" not in sys.modules:
        django_mod = types.ModuleType("django")
        db_mod = types.ModuleType("django.db")
        db_mod.connections = types.SimpleNamespace(close_all=lambda: None)
        utils_mod = types.ModuleType("django.utils")
        utils_mod.timezone = types.SimpleNamespace(now=lambda: datetime.now(timezone.utc))
        created_modules["django"] = django_mod
        created_modules["django.db"] = db_mod
        created_modules["django.utils"] = utils_mod

    if "apps.audit.models" not in sys.modules:
        audit_pkg = types.ModuleType("apps.audit")
        audit_models = types.ModuleType("apps.audit.models")

        class _FakeAuditLog:
            class Level:
                INFO = "INFO"
                WARNING = "WARNING"
                ERROR = "ERROR"

            objects = types.SimpleNamespace(create=lambda **_kwargs: None)

        audit_models.AuditLog = _FakeAuditLog
        created_modules["apps.audit"] = audit_pkg
        created_modules["apps.audit.models"] = audit_models

    if "apps.bots.models" not in sys.modules:
        bots_models = types.ModuleType("apps.bots.models")

        class _FakeBotChannelConfig:
            class ConnectionStatus:
                CONNECTED = "connected"
                CONNECTING = "connecting"
                DISCONNECTED = "disconnected"
                ERROR = "error"

            objects = types.SimpleNamespace(get_or_create=lambda **_kwargs: (None, False))

        bots_models.BotChannelConfig = _FakeBotChannelConfig
        created_modules["apps.bots.models"] = bots_models

    if "apps.bots.services" not in sys.modules:
        fake_services = types.ModuleType("apps.bots.services")
        fake_services.execute_bot_menu_command = lambda **kwargs: {
            "command": kwargs.get("command", "/start"),
            "message": "ok",
        }
        created_modules["apps.bots.services"] = fake_services

    return created_modules


class Stage19RubikaButtonsCallbacksTests(unittest.TestCase):
    def test_parse_update_event_across_rubika_formats(self) -> None:
        # 1) ReceiveQuery with inline_message.aux_data.button_id
        ev_inline = RubikaAdapter.parse_update_event(
            {
                "type": "ReceiveQuery",
                "chat_id": "u_chat_1",
                "inline_message": {
                    "message_id": "msg_menu_100",
                    "sender_id": "u_sender_1",
                    "chat_id": "u_chat_1",
                    "text": "دکمه منو",
                    "time": "1700000100",
                    "aux_data": {"button_id": "menu:/latest"},
                },
            },
            idx=0,
        )
        self.assertIsNotNone(ev_inline)
        assert ev_inline is not None
        self.assertEqual(ev_inline["kind"], "callback_query")
        self.assertTrue(ev_inline["is_callback"])
        self.assertEqual(ev_inline["button_id"], "menu:/latest")
        self.assertEqual(ev_inline["text"], "menu:/latest")
        self.assertFalse(ev_inline["malformed_callback"])

        # 2) Wrapped envelope + query.aux_data.buttonId alias
        ev_wrapped = RubikaAdapter.parse_update_event(
            {
                "update": {
                    "type": "ReceiveQuery",
                    "update_id": "upd_99",
                    "query": {
                        "message_id": "msg_menu_200",
                        "chat_id": "u_chat_2",
                        "sender_id": "u_sender_2",
                        "aux_data": {"buttonId": "cmd:sale:apartment"},
                    },
                }
            },
            idx=1,
        )
        self.assertIsNotNone(ev_wrapped)
        assert ev_wrapped is not None
        self.assertTrue(ev_wrapped["is_callback"])
        self.assertEqual(ev_wrapped["button_id"], "cmd:sale:apartment")
        self.assertIn("upd_99", ev_wrapped["update_id"])

        # 3) Malformed ReceiveQuery without button_id logs warning and flags malformed_callback
        with self.assertLogs("apps.bots.adapters", level="WARNING") as captured_logs:
            ev_bad = RubikaAdapter.parse_update_event(
                {
                    "type": "ReceiveQuery",
                    "inline_message": {
                        "message_id": "msg_menu_300",
                        "chat_id": "u_chat_3",
                        "sender_id": "u_sender_3",
                        "text": "متن تبلیغاتی کارت داخل ربات",
                        "aux_data": {},
                    },
                },
                idx=2,
            )
        self.assertIsNotNone(ev_bad)
        assert ev_bad is not None
        self.assertTrue(ev_bad["malformed_callback"])
        self.assertEqual(ev_bad["text"], "__invalid_callback__")
        self.assertTrue(any("button_id" in rec for rec in captured_logs.output))

        # 4) StartedBot & StoppedBot
        ev_start = RubikaAdapter.parse_update_event(
            {"type": "StartedBot", "chat_id": "u_chat_4", "new_message": {"message_id": "m1", "sender_id": "u_4"}}
        )
        self.assertIsNotNone(ev_start)
        assert ev_start is not None
        self.assertEqual(ev_start["text"], "/start")
        self.assertFalse(ev_start["is_callback"])
        self.assertIsNone(RubikaAdapter.parse_update_event({"type": "StoppedBot", "chat_id": "u_chat_4"}))

        # 5) Sequential taps on the same inline message produce distinct callback event keys
        tap1 = RubikaAdapter.parse_update_event(
            {
                "type": "ReceiveQuery",
                "inline_message": {
                    "message_id": "same_msg_id",
                    "chat_id": "u_chat_1",
                    "sender_id": "u_1",
                    "time": "1700000101",
                    "aux_data": {"button_id": "menu:/sale_menu"},
                },
            }
        )
        tap2 = RubikaAdapter.parse_update_event(
            {
                "type": "ReceiveQuery",
                "inline_message": {
                    "message_id": "same_msg_id",
                    "chat_id": "u_chat_1",
                    "sender_id": "u_1",
                    "time": "1700000102",
                    "aux_data": {"button_id": "nav:main"},
                },
            }
        )
        self.assertNotEqual(tap1["update_id"], tap2["update_id"])

    def test_build_inline_keypad_schema_and_duplicate_id_guard(self) -> None:
        keypad = build_rubika_inline_keypad(
            [
                [{"id": "menu:/latest", "text": "جدیدترین"}, {"id": "menu:/search", "text": "جستجو"}],
                [{"id": "nav:main", "text": "بازگشت"}],
            ]
        )
        self.assertEqual(
            keypad,
            {
                "rows": [
                    {
                        "buttons": [
                            {"id": "menu:/latest", "type": "Simple", "button_text": "جدیدترین"},
                            {"id": "menu:/search", "type": "Simple", "button_text": "جستجو"},
                        ]
                    },
                    {
                        "buttons": [
                            {"id": "nav:main", "type": "Simple", "button_text": "بازگشت"},
                        ]
                    },
                ]
            },
        )

        with self.assertRaises(BotApiError) as err_ctx:
            build_rubika_inline_keypad(
                [
                    [{"id": "dup_btn", "text": "دکمه یک"}],
                    [{"id": "dup_btn", "text": "دکمه دو"}],
                ]
            )
        self.assertEqual(err_ctx.exception.error_kind, "api")
        self.assertIn("duplicate_button_id", err_ctx.exception.detail)

    def test_rubika_error_differentiation_and_no_silent_inline_fallback(self) -> None:
        adapter = _make_rubika_adapter()

        # 1) API rejection on inline_keypad raises BotApiError directly and does NOT silently retry chat_keypad/plain text
        post_calls: list[dict] = []

        class _ApiRejectSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = timeout
                post_calls.append(json)
                return _FakeHttpResponse(
                    status_code=200,
                    payload={"status": "INVALID_INPUT", "status_det": "inline_keypad rejected"},
                )

        adapter._session = _ApiRejectSession()
        with self.assertLogs("apps.bots.adapters", level="ERROR"):
            with self.assertRaises(BotApiError) as api_err:
                adapter.send_reply(
                    chat_id="u_chat_1",
                    text="منوی اصلی",
                    buttons=[[{"id": "menu:/latest", "text": "جدیدترین"}]],
                )
        self.assertEqual(api_err.exception.api_status, "INVALID_INPUT")
        self.assertEqual(len(post_calls), 1)
        self.assertIn("inline_keypad", post_calls[0])

        # 2) Auth rejection raises BotAuthenticationError
        class _AuthSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = (json, timeout)
                return _FakeHttpResponse(status_code=403, text="Forbidden")

        adapter._session = _AuthSession()
        with self.assertRaises(BotAuthenticationError):
            adapter.send_reply(chat_id="u_chat_1", text="سلام")

        # 3) Network timeout raises BotNetworkError(is_timeout=True)
        class _TimeoutSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = (json, timeout)
                raise _FakeTimeoutError("Read timed out")

        adapter._session = _TimeoutSession()
        with self.assertRaises(BotNetworkError) as net_err:
            adapter.send_reply(chat_id="u_chat_1", text="سلام")
        self.assertTrue(net_err.exception.is_timeout)
        self.assertEqual(net_err.exception.error_kind, "timeout")

    def test_submenus_state_and_callback_dispatch(self) -> None:
        captured_calls: list[dict] = []

        def _fake_exec(**kwargs):
            captured_calls.append(kwargs)
            cmd = kwargs["command"]
            q = kwargs.get("query_text", "")
            sender_id = kwargs.get("sender_id", "")
            is_admin = sender_id == "admin_1"
            if cmd == "/sale_menu":
                return {"command": cmd, "is_admin": is_admin, "message": "بخش فروش"}
            if cmd == "/search" and not q:
                return {"command": cmd, "is_admin": is_admin, "needs_query": True, "items": [], "message": "عبارت را ارسال کنید"}
            if cmd in {"/sale", "/rent", "/search", "/latest"}:
                return {"command": cmd, "is_admin": is_admin, "items": ["فایل نمونه"], "message": ""}
            if cmd == "/invalid_callback":
                return {"command": cmd, "is_admin": is_admin, "message": "دکمه نامعتبر"}
            return {"command": cmd, "is_admin": is_admin, "message": "خوش آمدید"}

        fake_services = types.ModuleType("apps.bots.services")
        fake_services.execute_bot_menu_command = _fake_exec

        with mock.patch.dict(sys.modules, {"apps.bots.services": fake_services}):
            sys.modules.pop("apps.bots.command_handler", None)
            cmd_mod = importlib.import_module("apps.bots.command_handler")

            # Backward-compatible 1-arg signature still works (Stage 14 contract)
            self.assertEqual(cmd_mod.parse_incoming_text_to_command("/start"), ("/start", ""))
            self.assertEqual(cmd_mod.parse_incoming_text_to_command("جدیدترین املاک"), ("/latest", ""))

            # Main menu -> Sale submenu returns submenu buttons with nav:main back button
            res_submenu = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={"chat_id": "c1", "sender_id": "u1", "is_callback": True, "button_id": "menu:/sale_menu"},
            )
            flat_ids = [b["id"] for row in res_submenu["buttons"] for b in row]
            self.assertIn("cmd:sale:apartment", flat_ids)
            self.assertIn("nav:main", flat_ids)

            # Search button sets awaiting_search -> next text routes cleanly as search query
            res_search_prompt = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={"chat_id": "c1", "sender_id": "u1", "is_callback": True, "button_id": "menu:/search"},
            )
            prompt_ids = [b["id"] for row in res_search_prompt["buttons"] for b in row]
            self.assertIn("cmd:search_q:ولیعصر", prompt_ids)
            self.assertEqual(cmd_mod.get_bot_conversation_state("rubika", "c1", "u1"), "awaiting_search")

            res_search_exec = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={"chat_id": "c1", "sender_id": "u1", "is_callback": False, "text": "شاهگلی 120 متری"},
            )
            self.assertEqual(res_search_exec["command"], "/search")
            self.assertEqual(res_search_exec["query_text"], "شاهگلی 120 متری")
            self.assertEqual(cmd_mod.get_bot_conversation_state("rubika", "c1", "u1"), "")

            # Malformed callback never searches for arbitrary text; returns recovery menu
            res_invalid = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={
                    "chat_id": "c1",
                    "sender_id": "u1",
                    "is_callback": True,
                    "malformed_callback": True,
                    "text": "__invalid_callback__",
                },
            )
            self.assertEqual(res_invalid["command"], "/invalid_callback")
            invalid_ids = [b["id"] for row in res_invalid["buttons"] for b in row]
            self.assertIn("menu:/latest", invalid_ids)

            # Admin user gets admin buttons on main menu
            res_admin = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={"chat_id": "c_adm", "sender_id": "admin_1", "is_callback": True, "button_id": "nav:main"},
            )
            admin_ids = [b["id"] for row in res_admin["buttons"] for b in row]
            self.assertIn("menu:/admin_status", admin_ids)

    def test_single_poller_ownership_guard_and_per_update_isolation(self) -> None:
        stubs = _import_runner_with_stubs()
        with mock.patch.dict(sys.modules, stubs):
            sys.modules.pop("apps.bots.runner", None)
            runner_mod = importlib.import_module("apps.bots.runner")

            token = "RBK_UNIQUE_LOCK_TOKEN_TEST_999"
            lock = runner_mod.BotInstanceLock("rubika", "django-inst-1", ttl_seconds=90, token_or_secret=token)
            lease_path = lock._lease_path
            self.assertIsNotNone(lease_path)
            assert lease_path is not None

            try:
                # Active Express lease blocks Django auto poller from starting concurrently
                lease_path.write_text(
                    json.dumps(
                        {
                            "owner": "express",
                            "platform": "rubika",
                            "instanceId": "express-inst-1",
                            "updatedAtMs": int(datetime.now(timezone.utc).timestamp() * 1000),
                            "ttlMs": 90000,
                        }
                    ),
                    encoding="utf-8",
                )
                with mock.patch.dict(os.environ, {"BOT_POLLER_OWNER": "auto"}):
                    self.assertFalse(lock.acquire())

                # Removing external lease lets Django claim ownership cleanly
                lease_path.unlink(missing_ok=True)
                with mock.patch.dict(os.environ, {"BOT_POLLER_OWNER": "auto", "REDIS_URL": ""}):
                    self.assertTrue(lock.acquire())
                    self.assertTrue(lease_path.exists())
                lock.release()
                self.assertFalse(lease_path.exists())
            finally:
                lease_path.unlink(missing_ok=True)
                Path(tempfile.gettempdir(), "kashaneh_bot_rubika.lock").unlink(missing_ok=True)

            # Per-update error isolation preserves offset advancement & isolates BotApiError
            runner = runner_mod.BotPollingRunner("rubika", run_once=True)

            class _MockAdapter:
                def get_updates(self, **_kwargs):
                    return {
                        "updates": [
                            {"update_id": "u1", "kind": "message", "chat_id": "c1", "sender_id": "s1", "text": "/start"},
                            {"update_id": "u2", "kind": "callback_query", "is_callback": True, "chat_id": "c2", "sender_id": "s2", "button_id": "menu:/latest", "text": "menu:/latest"},
                        ],
                        "next_offset": "next_cursor_42",
                    }

                def send_reply(self, *, chat_id, **_kwargs):
                    if str(chat_id) == "c1":
                        raise BotApiError("simulated inline reject", status_code=400, api_status="BAD", detail="bad")
                    return "ok_msg_2"

            cfg = types.SimpleNamespace(
                id=1,
                bot_username="@kashaneh_test",
                update_offset="",
                last_heartbeat_at=None,
                last_successful_api_at=None,
                polling_active=False,
                connection_status="disconnected",
                last_error_at=None,
                last_error_message="",
                last_message_received_at=None,
                last_message_replied_at=None,
                last_report="",
                save=mock.Mock(),
            )
            central_cfg = types.SimpleNamespace(
                rubika=BotPlatformConfig(enabled=True, token_or_secret=token, default_destination="", admin_ids=()),
                bot_long_poll_timeout_seconds=10,
                bot_heartbeat_interval_seconds=15,
            )
            with mock.patch.object(
                runner_mod,
                "handle_incoming_bot_event",
                return_value={"reply_text": "پاسخ", "buttons": [[{"id": "menu:/latest", "text": "جدیدترین"}]]},
            ):
                updated_cfg = runner.process_poll_cycle(_MockAdapter(), cfg, central_cfg)

            self.assertEqual(updated_cfg.update_offset, "next_cursor_42")
            self.assertIsNotNone(updated_cfg.last_message_replied_at)
            self.assertIn("simulated inline reject", updated_cfg.last_error_message)
            cfg.save.assert_called_once()

    def test_no_zwnj_in_modified_frontend_and_bot_files(self) -> None:
        targets = [
            BACKEND_DIR / ".env.example",
            BACKEND_DIR / "docs/CONFIGURATION.fa.txt",
            ROOT_DIR / "server-bots.ts",
            ROOT_DIR / "src/App.tsx",
            ROOT_DIR / "src/components/layout/ScrollToTop.tsx",
            ROOT_DIR / "src/index.css",
            Path(__file__).resolve(),
        ]
        for path in targets:
            content = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, f"ZWNJ found in {path}")


if __name__ == "__main__":
    unittest.main()
