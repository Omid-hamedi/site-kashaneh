"""Stage 17 unit & structural verification tests for Messages and Responsive UI Visibility."""
from __future__ import annotations

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.cms_settings.messages_visibility_services import (  # noqa: E402
    DEFAULT_VISIBILITY_SECTIONS,
    compute_announcement_status,
    filter_active_messages_for_viewer,
    normalize_guest_token,
    resolve_effective_visibility_map,
    sanitize_safe_cta_url,
    validate_announcement_payload,
)


class Stage17MessagesAndVisibilityTests(unittest.TestCase):
    def test_announcement_validation_and_safe_url(self) -> None:
        cleaned = validate_announcement_payload(
            {
                "title": "اطلاعیه تست کاشانه",
                "body": "متن تستی کامل برای نمایش در سایت",
                "message_type": "announcement",
                "display_mode": "top_bar",
                "appearance_theme": "navy",
                "cta_label": "مشاهده ملک ها",
                "cta_url": "/properties",
                "is_active": True,
                "priority": 50,
                "target_pages": ["home", "properties"],
                "audience": "all",
                "behavior_mode": "dismiss_forever",
                "dismissible": True,
                "starts_at": "2026-01-01T10:00:00Z",
                "ends_at": "2026-12-31T10:00:00Z",
            }
        )
        self.assertEqual(cleaned["title"], "اطلاعیه تست کاشانه")
        self.assertEqual(cleaned["target_pages"], ["home", "properties"])
        self.assertEqual(cleaned["cta_url"], "/properties")

        with self.assertRaises(ValueError):
            sanitize_safe_cta_url("javascript:alert(1)")

        with self.assertRaises(ValueError):
            sanitize_safe_cta_url("//evil.example.com")

        self.assertEqual(sanitize_safe_cta_url("https://example.com/guide"), "https://example.com/guide")

        with self.assertRaises(ValueError):
            validate_announcement_payload(
                {
                    "title": "بازه نامعتبر",
                    "body": "متن",
                    "target_pages": ["home"],
                    "starts_at": "2026-05-10T10:00:00Z",
                    "ends_at": "2026-05-01T10:00:00Z",
                }
            )

    def test_schedule_status_and_per_user_guest_isolation_with_republish(self) -> None:
        now = datetime(2026, 6, 15, 12, 0, tzinfo=timezone.utc)
        self.assertEqual(
            compute_announcement_status(is_active=False, starts_at=None, ends_at=None, now=now),
            "inactive",
        )
        self.assertEqual(
            compute_announcement_status(
                is_active=True,
                starts_at=now + timedelta(days=1),
                ends_at=None,
                now=now,
            ),
            "scheduled",
        )
        self.assertEqual(
            compute_announcement_status(
                is_active=True,
                starts_at=now - timedelta(days=3),
                ends_at=now - timedelta(hours=1),
                now=now,
            ),
            "expired",
        )
        self.assertEqual(
            compute_announcement_status(
                is_active=True,
                starts_at=now - timedelta(hours=2),
                ends_at=now + timedelta(hours=2),
                now=now,
            ),
            "active",
        )

        msg_forever = {
            "id": "msg-1",
            "title": "بستن دائمی",
            "body": "پیام اول",
            "is_active": True,
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(hours=5)).isoformat(),
            "priority": 100,
            "target_pages": ["home"],
            "audience": "all",
            "behavior_mode": "dismiss_forever",
            "version": 1,
            "created_at": "2026-06-15T10:00:00Z",
        }
        msg_reshow = {
            "id": "msg-2",
            "title": "نمایش مجدد",
            "body": "پیام دوم",
            "is_active": True,
            "starts_at": None,
            "ends_at": None,
            "priority": 80,
            "target_pages": ["all_public"],
            "audience": "guests",
            "behavior_mode": "reshow_next_visit",
            "version": 1,
            "created_at": "2026-06-15T11:00:00Z",
        }
        msg_admin_only = {
            "id": "msg-3",
            "title": "آموزش مدیر",
            "body": "مخصوص پنل",
            "is_active": True,
            "starts_at": None,
            "ends_at": None,
            "priority": 90,
            "target_pages": ["admin_all"],
            "audience": "admins",
            "behavior_mode": "dismiss_forever",
            "version": 1,
            "created_at": "2026-06-15T11:30:00Z",
        }

        catalog = [msg_forever, msg_reshow, msg_admin_only]

        # User A dismisses msg-1 at v1 -> hidden for User A only
        user_a_res = filter_active_messages_for_viewer(
            catalog,
            page_key="home",
            is_customer=True,
            is_admin=False,
            dismissed_versions={"msg-1": 1},
            now=now,
        )
        self.assertEqual([m["id"] for m in user_a_res], [])

        # User B still sees msg-1 v1 cleanly
        user_b_res = filter_active_messages_for_viewer(
            catalog,
            page_key="home",
            is_customer=True,
            is_admin=False,
            dismissed_versions={},
            now=now,
        )
        self.assertEqual([m["id"] for m in user_b_res], ["msg-1"])

        # Guest C sees both msg-1 and guest-only reshow message even if guest clicked close previously
        guest_res = filter_active_messages_for_viewer(
            catalog,
            page_key="home",
            is_customer=False,
            is_admin=False,
            dismissed_versions={"msg-2": 1},
            now=now,
        )
        self.assertEqual([m["id"] for m in guest_res], ["msg-1", "msg-2"])

        # Republishing msg-1 as version=2 re-displays it even for User A who dismissed v1
        msg_forever["version"] = 2
        user_a_after_republish = filter_active_messages_for_viewer(
            catalog,
            page_key="home",
            is_customer=True,
            is_admin=False,
            dismissed_versions={"msg-1": 1},
            now=now,
        )
        self.assertEqual([m["id"] for m in user_a_after_republish], ["msg-1"])

        # Admin page matches admin_all for admins cleanly
        admin_res = filter_active_messages_for_viewer(
            catalog,
            page_key="admin_all",
            is_customer=False,
            is_admin=True,
            dismissed_versions={},
            now=now,
        )
        self.assertEqual([m["id"] for m in admin_res], ["msg-3"])

    def test_guest_token_rejects_identity_spoofing(self) -> None:
        self.assertIsNone(normalize_guest_token("customer:12345678"))
        self.assertIsNone(normalize_guest_token("admin:rootroot"))
        self.assertIsNone(normalize_guest_token("short"))
        self.assertEqual(normalize_guest_token("guest_viewer_abc12345"), "guest_viewer_abc12345")

    def test_responsive_visibility_hierarchy_and_primary_admin_protection(self) -> None:
        self.assertGreaterEqual(len(DEFAULT_VISIBILITY_SECTIONS), 35)
        rules = [dict(item) for item in DEFAULT_VISIBILITY_SECTIONS]
        by_key_mutable = {r["section_key"]: r for r in rules}

        # Hide parent on mobile only; child inherits mobile=False while staying desktop=True
        by_key_mutable["nav_properties"]["mobile_visible"] = False
        # Disable admin_visibility in raw config -> Primary Admin must STILL get True
        by_key_mutable["admin_visibility"]["desktop_visible"] = False
        by_key_mutable["admin_visibility"]["mobile_visible"] = False
        # Hide admin_settings for UI
        by_key_mutable["admin_settings"]["desktop_visible"] = False

        resolved_guest = resolve_effective_visibility_map(list(by_key_mutable.values()), is_primary_admin=False)
        self.assertTrue(resolved_guest["nav_properties"]["effective_desktop_visible"])
        self.assertFalse(resolved_guest["nav_properties"]["effective_mobile_visible"])
        self.assertTrue(resolved_guest["submenu_properties_categories"]["effective_desktop_visible"])
        self.assertFalse(resolved_guest["submenu_properties_categories"]["effective_mobile_visible"])
        self.assertTrue(resolved_guest["submenu_properties_deals"]["effective_desktop_visible"])
        self.assertFalse(resolved_guest["submenu_properties_deals"]["effective_mobile_visible"])

        resolved_primary = resolve_effective_visibility_map(list(by_key_mutable.values()), is_primary_admin=True)
        self.assertTrue(resolved_primary["admin_visibility"]["effective_desktop_visible"])
        self.assertTrue(resolved_primary["admin_visibility"]["effective_mobile_visible"])
        self.assertFalse(resolved_primary["admin_settings"]["effective_desktop_visible"])
        self.assertTrue(resolved_primary["admin_settings"]["effective_mobile_visible"])

    def test_permissions_contracts_and_zero_zwnj(self) -> None:
        accounts_models = (BACKEND_DIR / "apps/accounts/models.py").read_text(encoding="utf-8")
        server_ts = (PROJECT_ROOT / "server.ts").read_text(encoding="utf-8")
        types_ts = (PROJECT_ROOT / "src/types/kashaneh.ts").read_text(encoding="utf-8")
        for perm in ("'messages'", "'visibility'"):
            self.assertIn(perm.replace("'", '"'), accounts_models)
            self.assertIn(perm, server_ts)
            self.assertIn(perm, types_ts)

        target_files = [
            PROJECT_ROOT / "server.ts",
            PROJECT_ROOT / "server-cms-extras.ts",
            PROJECT_ROOT / "src/types/kashaneh.ts",
            PROJECT_ROOT / "src/services/httpClient.ts",
            PROJECT_ROOT / "src/services/kashanehApi.ts",
            PROJECT_ROOT / "src/contexts/SiteExperienceContext.tsx",
            PROJECT_ROOT / "src/components/ui/AnnouncementRenderer.tsx",
            PROJECT_ROOT / "src/pages/admin/AdminMessagesPage.tsx",
            PROJECT_ROOT / "src/pages/admin/AdminVisibilityPage.tsx",
            PROJECT_ROOT / "src/components/admin/AdminLayout.tsx",
            PROJECT_ROOT / "src/components/layout/PublicLayout.tsx",
            PROJECT_ROOT / "src/components/layout/Navbar.tsx",
            PROJECT_ROOT / "src/components/layout/Footer.tsx",
            PROJECT_ROOT / "src/pages/public/HomePage.tsx",
            PROJECT_ROOT / "src/pages/public/ToolsPage.tsx",
            BACKEND_DIR / "apps/cms_settings/messages_visibility_services.py",
            BACKEND_DIR / "apps/cms_settings/messages_visibility_views.py",
            BACKEND_DIR / "docs/API_CONTRACTS.fa.txt",
        ]
        for file_path in target_files:
            content = file_path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, f"Forbidden ZWNJ found in {file_path}")


if __name__ == "__main__":
    unittest.main()
