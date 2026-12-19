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
    BotConfigurationError,
    BotNetworkError,
    BotRateLimitError,
    RubikaAdapter,
    build_rubika_inline_keypad,
)
from config.central_config import BotPlatformConfig  # noqa: E402


class _FakeHttpResponse:
    def __init__(
        self,
        status_code: int = 200,
        payload: dict | None = None,
        text: str = "",
        headers: dict | None = None,
    ) -> None:
        self.status_code = status_code
        self._payload = payload
        self.text = text or (json.dumps(payload) if payload is not None else "")
        self.headers = headers or {}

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
        fake_services.handle_telegram_my_chat_member = lambda **_kwargs: {
            "handled": False,
            "notify_chat_id": "",
            "message": "",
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

    def test_rubika_comprehensive_fixes(self) -> None:
        adapter = _make_rubika_adapter()

        # 1) Link button support & rejection of unsafe URL schemes
        keypad_with_link = build_rubika_inline_keypad(
            [
                [
                    {"id": "site_link", "text": "وب سایت کاشانه", "url": "https://kashaneh.ir/properties"},
                    {"id": "bad_link", "text": "لینک نامعتبر", "url": "javascript:alert(1)"},
                    {"id": "menu:/latest", "text": "جدیدترین"},
                ]
            ]
        )
        assert keypad_with_link is not None
        row_btns = keypad_with_link["rows"][0]["buttons"]
        self.assertEqual(len(row_btns), 2)
        self.assertEqual(row_btns[0]["id"], "site_link")
        self.assertEqual(row_btns[0]["type"], "Link")
        self.assertEqual(row_btns[0]["url"], "https://kashaneh.ir/properties")
        self.assertEqual(row_btns[1]["id"], "menu:/latest")
        self.assertEqual(row_btns[1]["type"], "Simple")

        # 2) check_connection never uses Persian bot_title as @username
        class _GetMeSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = (json, timeout)
                return _FakeHttpResponse(
                    status_code=200,
                    payload={"status": "OK", "data": {"bot": {"bot_id": "b1", "bot_title": "ربات املاک کاشانه", "username": ""}}},
                )

        adapter._session = _GetMeSession()
        info = adapter.check_connection()
        self.assertEqual(info["username"], "")
        self.assertEqual(info["first_name"], "ربات املاک کاشانه")

        # 3) Canonical callback update_id is stable across different batch indices when event_time/update_id exists
        raw_cb = {
            "type": "ReceiveQuery",
            "inline_message": {
                "message_id": "m_stable",
                "chat_id": "c_stable",
                "sender_id": "s_stable",
                "time": "1700001234",
                "aux_data": {"button_id": "menu:/latest"},
            },
        }
        ev_idx0 = RubikaAdapter.parse_update_event(raw_cb, idx=0)
        ev_idx4 = RubikaAdapter.parse_update_event(raw_cb, idx=4)
        self.assertIsNotNone(ev_idx0)
        self.assertIsNotNone(ev_idx4)
        assert ev_idx0 is not None and ev_idx4 is not None
        self.assertEqual(ev_idx0["update_id"], ev_idx4["update_id"])

        # 4) Rate limit detection: HTTP 429 with Retry-After and API TOO_REQUESTS
        class _RateLimit429Session:
            def post(self, _url: str, json: dict, timeout: int):
                _ = (json, timeout)
                return _FakeHttpResponse(status_code=429, text="Too Many Requests", headers={"Retry-After": "7"})

        adapter._session = _RateLimit429Session()
        with self.assertRaises(BotRateLimitError) as rl_ctx:
            adapter.send_reply(chat_id="c1", text="تست")
        self.assertEqual(rl_ctx.exception.error_kind, "rate_limit")
        self.assertEqual(rl_ctx.exception.retry_after, 7)

        class _RateLimitApiSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = (json, timeout)
                return _FakeHttpResponse(status_code=200, payload={"status": "TOO_REQUESTS", "status_det": "slow down"})

        adapter._session = _RateLimitApiSession()
        with self.assertRaises(BotRateLimitError):
            adapter.send_reply(chat_id="c1", text="تست")

        # 5) Two-step media upload (requestSendFile -> multipart POST -> sendFile) + long caption follow-up sendMessage
        calls: list[tuple[str, dict | None, bool]] = []

        class _MediaSession:
            def post(self, url: str, json: dict | None = None, files=None, timeout: int = 10):
                _ = timeout
                calls.append((url, json, files is not None))
                if url.endswith("/requestSendFile"):
                    return _FakeHttpResponse(status_code=200, payload={"status": "OK", "data": {"upload_url": "https://upload.rubika.ir/slot1"}})
                if url == "https://upload.rubika.ir/slot1":
                    return _FakeHttpResponse(status_code=200, payload={"data": {"file_id": "rbk_file_777"}})
                if url.endswith("/sendFile"):
                    return _FakeHttpResponse(status_code=200, payload={"status": "OK", "data": {"message_id": "msg_file_1"}})
                if url.endswith("/sendMessage"):
                    return _FakeHttpResponse(status_code=200, payload={"status": "OK", "data": {"message_id": "msg_txt_2"}})
                raise AssertionError(f"Unexpected URL: {url}")

        adapter._session = _MediaSession()
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
            tf.write(b"\xff\xd8\xff\xe0fakejpeg")
            tmp_path = tf.name
        try:
            long_caption = "آگهی تست " * 150  # > 1024 chars
            mid = adapter.send_post(
                destination="c0_channel",
                caption=long_caption,
                media_file_paths=[{"path": tmp_path, "media_type": "photo"}],
            )
            self.assertEqual(mid, "msg_file_1")
            self.assertEqual(len(calls), 4)
            self.assertTrue(calls[0][0].endswith("/requestSendFile"))
            self.assertEqual(calls[0][1], {"type": "Image"})
            self.assertTrue(calls[1][2])
            self.assertTrue(calls[2][0].endswith("/sendFile"))
            assert calls[2][1] is not None
            self.assertEqual(calls[2][1]["file_id"], "rbk_file_777")
            self.assertNotIn("caption", calls[2][1])
            self.assertTrue(calls[3][0].endswith("/sendMessage"))
        finally:
            Path(tmp_path).unlink(missing_ok=True)

        # 6) sendLocation rounds coordinates to 2 decimal places for privacy
        loc_calls: list[dict] = []

        class _LocSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = timeout
                loc_calls.append(json)
                return _FakeHttpResponse(status_code=200, payload={"status": "OK", "data": {"message_id": "loc_1"}})

        adapter._session = _LocSession()
        loc_mid = adapter.send_location_pin(destination="c0_channel", latitude=38.079234, longitude=46.314891)
        self.assertEqual(loc_mid, "loc_1")
        self.assertEqual(loc_calls[0]["latitude"], "38.08")
        self.assertEqual(loc_calls[0]["longitude"], "46.31")

        # 7) verify_channel_access rejects private joinc invite links and reports honest canManageChat=False
        with self.assertRaises(BotConfigurationError):
            adapter.verify_channel_access("https://rubika.ir/joinc/PRIVATEHASH123")

        class _ChatSession:
            def post(self, _url: str, json: dict, timeout: int):
                _ = timeout
                self.last_json = json
                return _FakeHttpResponse(
                    status_code=200,
                    payload={"status": "OK", "data": {"chat": {"chat_id": "c0_pub", "title": "کانال کاشانه", "username": "kashaneh_tabriz"}}},
                )

        chat_sess = _ChatSession()
        adapter._session = chat_sess
        verified = adapter.verify_channel_access("https://rubika.ir/kashaneh_tabriz?ref=test#top")
        self.assertEqual(chat_sess.last_json["chat_id"], "@kashaneh_tabriz")
        self.assertFalse(verified["permissions"]["canManageChat"])

        # 8) Persian normalization preserves ئ (ائل گلی) while normalizing Arabic letters, digits, ZWNJ, and parses cmd:detail
        fake_services = types.ModuleType("apps.bots.services")
        fake_services.execute_bot_menu_command = lambda **kwargs: {"command": kwargs.get("command"), "query_text": kwargs.get("query_text", ""), "is_admin": False, "message": "ok"}
        with mock.patch.dict(sys.modules, {"apps.bots.services": fake_services}):
            sys.modules.pop("apps.bots.command_handler", None)
            cmd_mod = importlib.import_module("apps.bots.command_handler")
            normalized = cmd_mod.normalize_persian_text("آپارتمان\u200cدر ائل\u200cگلی كد ۱۲۳ ي")
            self.assertIn("ائل گلی", normalized)
            self.assertIn("کد 123 ی", normalized)
            self.assertNotIn("\u200c", normalized)
            res_detail = cmd_mod.handle_incoming_bot_event(
                platform="rubika",
                event={"chat_id": "c1", "sender_id": "u1", "is_callback": True, "button_id": "cmd:detail:APT-1001"},
            )
            self.assertEqual(res_detail["command"], "/detail")
            self.assertEqual(res_detail["query_text"], "APT-1001")

        # 9) Docker Compose configs isolate rubika_bot via NO_PROXY and mount media volumes in prod
        dc_dev = (BACKEND_DIR / "docker-compose.yml").read_text(encoding="utf-8")
        dc_prod = (ROOT_DIR / "docker-compose.prod.yml").read_text(encoding="utf-8")
        self.assertIn("botapi.rubika.ir", dc_dev)
        self.assertIn("NO_PROXY", dc_dev)
        self.assertIn("botapi.rubika.ir", dc_prod)
        self.assertIn("NO_PROXY", dc_prod)
        self.assertIn("media_data:/app/media", dc_prod)
        self.assertIn("private_media_data:/app/private_media", dc_prod)

    def test_no_zwnj_in_modified_frontend_and_bot_files(self) -> None:
        targets = [
            BACKEND_DIR / ".env.example",
            BACKEND_DIR / "docs/CONFIGURATION.fa.txt",
            BACKEND_DIR / "apps/bots/adapters.py",
            BACKEND_DIR / "apps/bots/command_handler.py",
            BACKEND_DIR / "apps/bots/services.py",
            BACKEND_DIR / "apps/bots/serializers.py",
            BACKEND_DIR / "apps/bots/runner.py",
            ROOT_DIR / "server-bots.ts",
            ROOT_DIR / "server-chatbot-ads.ts",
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
