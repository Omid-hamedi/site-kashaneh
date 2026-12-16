"""Stage 28 verification tests for final targeted UI, AI ad optimization, media ZIP, auth, and sidebar persistence fixes."""
from __future__ import annotations

import ast
import os
import re
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.bots.templates import (  # noqa: E402
    ConfidentialLeakDetectedError,
    assert_no_confidential_leak,
)

try:
    from apps.cms_settings.chatbot_services import _looks_like_ai_privacy_refusal  # noqa: E402
except ModuleNotFoundError:
    _chatbot_services_src = (BACKEND_DIR / "apps/cms_settings/chatbot_services.py").read_text(encoding="utf-8")
    _tree = ast.parse(_chatbot_services_src)
    _ns: dict[str, object] = {"re": re}
    for _fn_name in ("_extract_numeric_tokens_fa_en", "_looks_like_ai_privacy_refusal"):
        _fn_node = next(n for n in _tree.body if isinstance(n, ast.FunctionDef) and n.name == _fn_name)
        exec(ast.get_source_segment(_chatbot_services_src, _fn_node) or "", _ns)
    _looks_like_ai_privacy_refusal = _ns["_looks_like_ai_privacy_refusal"]  # type: ignore[assignment]


MODIFIED_PATHS = [
    ROOT_DIR / "src/pages/admin/AdminPropertyFormPage.tsx",
    ROOT_DIR / "src/pages/admin/AdminPropertyDetailPage.tsx",
    ROOT_DIR / "src/pages/admin/AdminAdTemplatesPage.tsx",
    ROOT_DIR / "src/pages/admin/AdminLoginPage.tsx",
    ROOT_DIR / "src/components/admin/AdminLayout.tsx",
    ROOT_DIR / "src/components/layout/Navbar.tsx",
    ROOT_DIR / "src/components/layout/MobileBottomNav.tsx",
    ROOT_DIR / "src/components/layout/Footer.tsx",
    ROOT_DIR / "src/pages/public/ChatbotPage.tsx",
    ROOT_DIR / "src/pages/auth/LoginPage.tsx",
    ROOT_DIR / "src/components/auth/AuthShell.tsx",
    ROOT_DIR / "src/services/kashanehApi.ts",
    ROOT_DIR / "server.ts",
    ROOT_DIR / "server-ad-templates.ts",
    ROOT_DIR / "server-chatbot-ads.ts",
    ROOT_DIR / "server-media-zip.ts",
    BACKEND_DIR / "apps/bots/templates.py",
    BACKEND_DIR / "apps/cms_settings/ad_templates_services.py",
    BACKEND_DIR / "apps/cms_settings/ad_templates_views.py",
    BACKEND_DIR / "apps/cms_settings/chatbot_ad_tools.py",
    BACKEND_DIR / "apps/cms_settings/chatbot_services.py",
    BACKEND_DIR / "apps/media_files/views.py",
]


class Stage28FinalFixesTests(unittest.TestCase):
    def test_zero_zwnj_across_all_modified_files(self) -> None:
        for path in MODIFIED_PATHS:
            self.assertTrue(path.exists(), f"Missing file: {path}")
            content = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, f"ZWNJ found in {path}")

    def test_confidential_leak_guard_allows_public_apartment_numbers_and_placeholders(self) -> None:
        # Must NOT false-positive when confidential fields are blank, placeholder, or overlap public values
        public_ad = "آپارتمان ۱۴۰ متر کد P-101 در ولیعصر طبقه ۳ با قیمت ۹,۰۰۰,۰۰۰,۰۰۰ تومان"
        assert_no_confidential_leak(
            rendered_text=public_ad,
            confidential_values={
                "owner_name": "ثبت نشده",
                "owner_phone": "0",
                "exact_address": "---",
                "notes": "3",
            },
            public_values=["140", "P-101", "3", "9000000000"],
        )

        # Real confidential owner phone MUST still raise ConfidentialLeakDetectedError (even in Persian digits)
        with self.assertRaises(ConfidentialLeakDetectedError):
            assert_no_confidential_leak(
                rendered_text="تماس مستقیم با ۰۹۱۴۱۲۳۴۵۶۷ برای بازدید فوری",
                confidential_values={"owner_phone": "09141234567"},
                public_values=["140", "P-101"],
            )

        # Real owner name MUST still raise ConfidentialLeakDetectedError
        with self.assertRaises(ConfidentialLeakDetectedError):
            assert_no_confidential_leak(
                rendered_text="آگهی متعلق به آقای رضایی حسینی است",
                confidential_values={"owner_name": "رضایی حسینی"},
                public_values=["P-101"],
            )

    def test_ai_privacy_refusal_detector(self) -> None:
        raw_ad = "آپارتمان ۱۴۰ متر طبقه ۳ کد P-101 قیمت ۹,۰۰۰,۰۰۰,۰۰۰ تومان"
        self.assertTrue(
            _looks_like_ai_privacy_refusal(
                "متاسفانه به دلیل اطلاعات خصوصی امکان بازنویسی متن آگهی وجود ندارد.",
                raw_ad,
            )
        )
        self.assertFalse(
            _looks_like_ai_privacy_refusal(
                "فروش آپارتمان خوش نقشه ۱۴۰ متری طبقه ۳ کد P-101 قیمت ۹,۰۰۰,۰۰۰,۰۰۰ تومان در ولیعصر تبریز",
                raw_ad,
            )
        )

    def test_water_channel_field_only_for_villa_garden_in_form(self) -> None:
        src = (ROOT_DIR / "src/pages/admin/AdminPropertyFormPage.tsx").read_text(encoding="utf-8")
        # Must exist inside categoryIsVillaGarden(category) conditional and keep label="تعداد راه آب"
        marker = "categoryIsVillaGarden(category)"
        self.assertIn(marker, src)
        idx_field = src.find('data-field="waterChannelsCount"')
        self.assertGreater(idx_field, 0)
        preceding = src[max(0, idx_field - 500) : idx_field]
        self.assertIn("categoryIsVillaGarden(category)", preceding)
        self.assertIn('label="تعداد راه آب"', src)

    def test_bot_publish_dialog_has_ai_optimize_button_and_zip_download(self) -> None:
        src = (ROOT_DIR / "src/pages/admin/AdminPropertyDetailPage.tsx").read_text(encoding="utf-8")
        self.assertIn("بهینه سازی متن با چت بات", src)
        self.assertIn("polishAdWithChatbot", src)
        self.assertIn("downloadPropertyMediaZip", src)

    def test_mobile_header_topic_dropdown_exact_six_links_and_public_rename(self) -> None:
        navbar = (ROOT_DIR / "src/components/layout/Navbar.tsx").read_text(encoding="utf-8")
        self.assertIn("MOBILE_TOPIC_DROPDOWN_LINKS", navbar)
        start = navbar.index("MOBILE_TOPIC_DROPDOWN_LINKS")
        end = navbar.index("] as const;", start)
        block = navbar[start:end]
        for expected in (
            "/properties",
            "/properties/special",
            "/submit-ad",
            "/chatbot",
            "/contact",
            "/about",
            "ملک ها",
            "ملک های ویژه",
            "ثبت آگهی",
            "مشاور هوشمند کاشانه",
            "تماس با ما",
            "درباره ما",
        ):
            self.assertIn(expected, block)
        self.assertNotIn("درخواست های من", block)
        self.assertNotIn("علاقه مندی ها", block)

        # Public rename verification
        bottom_nav = (ROOT_DIR / "src/components/layout/MobileBottomNav.tsx").read_text(encoding="utf-8")
        footer = (ROOT_DIR / "src/components/layout/Footer.tsx").read_text(encoding="utf-8")
        chatbot_page = (ROOT_DIR / "src/pages/public/ChatbotPage.tsx").read_text(encoding="utf-8")
        self.assertIn("مشاور هوشمند کاشانه", bottom_nav)
        self.assertNotIn("چت بات", bottom_nav)
        self.assertIn("مشاور هوشمند کاشانه", footer)
        self.assertNotIn("چت بات", footer)
        self.assertIn("مشاور هوشمند کاشانه", chatbot_page)
        self.assertNotIn("چت بات", chatbot_page)

        # Admin chatbot label MUST remain unchanged
        admin_chatbot = (ROOT_DIR / "src/pages/admin/AdminChatbotSettingsPage.tsx").read_text(encoding="utf-8")
        self.assertIn("تنظیمات چت بات هوشمند", admin_chatbot)

    def test_media_zip_strict_and_multi_file_support(self) -> None:
        zip_ts = (ROOT_DIR / "server-media-zip.ts").read_text(encoding="utf-8")
        self.assertIn("selectedMediaIds", zip_ts)
        self.assertIn("/src/assets/", zip_ts)
        self.assertIn("missingFiles", zip_ts)

        zip_py = (BACKEND_DIR / "apps/media_files/views.py").read_text(encoding="utf-8")
        self.assertIn("media_ids", zip_py)
        self.assertIn("missing_files", zip_py)
        self.assertIn("X-Media-Count", zip_py)

    def test_auth_pages_and_admin_login_background_and_sidebar_scroll(self) -> None:
        login_src = (ROOT_DIR / "src/pages/auth/LoginPage.tsx").read_text(encoding="utf-8")
        self.assertNotIn("09140000099", login_src)
        self.assertNotIn("User@1404", login_src)
        self.assertNotIn("/admin/login", login_src)

        auth_shell = (ROOT_DIR / "src/components/auth/AuthShell.tsx").read_text(encoding="utf-8")
        self.assertIn("تمامی حقوق متعلق به سامانه املاک کاشانه است.", auth_shell)
        self.assertIn('to="/admin/login"', auth_shell)
        self.assertIn("مدیریت", auth_shell)

        admin_login = (ROOT_DIR / "src/pages/admin/AdminLoginPage.tsx").read_text(encoding="utf-8")
        self.assertIn("/assets/aistudio/M10119800-00_85c7492b.jpg", admin_login)
        bg_asset = ROOT_DIR / "public/assets/aistudio/M10119800-00_85c7492b.jpg"
        self.assertTrue(bg_asset.exists())

        admin_layout = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(encoding="utf-8")
        self.assertIn("kashaneh_admin_sidebar_state_v1", admin_layout)
        self.assertIn("desktopSidebarRef", admin_layout)
        self.assertIn("handleSidebarScroll", admin_layout)
        self.assertIn("useLayoutEffect", admin_layout)


if __name__ == "__main__":
    unittest.main()
