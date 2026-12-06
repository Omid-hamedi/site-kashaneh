"""Stage 13 comprehensive fixes audit & integration tests (non-Django + source audit)."""
from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_ENV", "development")

from apps.properties.pricing import format_public_pricing_payload, validate_and_normalize_pricing  # noqa: E402


class Stage13ComprehensiveFixesTests(unittest.TestCase):
    def test_price_per_meter_bidirectional_calculation_and_explicit_override(self) -> None:
        auto_calc = validate_and_normalize_pricing(
            deal_type="sale",
            price=6_000_000_000,
            area=120,
        )
        self.assertEqual(auto_calc.price, 6_000_000_000)
        self.assertEqual(auto_calc.price_per_meter, 50_000_000)

        from_ppm_only = validate_and_normalize_pricing(
            deal_type="sale",
            price=0,
            price_per_meter=45_000_000,
            area=100,
        )
        self.assertEqual(from_ppm_only.price, 4_500_000_000)
        self.assertEqual(from_ppm_only.price_per_meter, 45_000_000)

        explicit_override = validate_and_normalize_pricing(
            deal_type="presale",
            price=5_000_000_000,
            price_per_meter=52_000_000,
            area=100,
        )
        self.assertEqual(explicit_override.price_per_meter, 52_000_000)

        public_payload = format_public_pricing_payload(
            deal_type="sale",
            price=6_000_000_000,
            deposit=0,
            monthly_rent=0,
            price_per_meter=50_000_000,
        )
        self.assertEqual(public_payload["price_per_meter"], 50_000_000)

    def test_backend_migrations_models_and_views_for_stage13_exist(self) -> None:
        self.assertTrue(
            (BACKEND_DIR / "apps/accounts/migrations/0002_user_login_event.py").is_file()
        )
        self.assertTrue(
            (BACKEND_DIR / "apps/requests_flow/migrations/0002_price_per_meter.py").is_file()
        )
        self.assertTrue(
            (BACKEND_DIR / "apps/cms_settings/migrations/0005_about_contact_cms.py").is_file()
        )

        accounts_models = (BACKEND_DIR / "apps/accounts/models.py").read_text(encoding="utf-8")
        self.assertIn("class UserLoginEvent", accounts_models)
        self.assertNotIn("otp_code", accounts_models.split("class UserLoginEvent", 1)[1])

        accounts_views = (BACKEND_DIR / "apps/accounts/views.py").read_text(encoding="utf-8")
        self.assertIn("class AdminUserLoginEventListView", accounts_views)
        self.assertIn("AdminJWTAuthentication", accounts_views)

        cms_models = (BACKEND_DIR / "apps/cms_settings/models.py").read_text(encoding="utf-8")
        self.assertIn("class AboutContactConfig", cms_models)

        cms_views = (BACKEND_DIR / "apps/cms_settings/views.py").read_text(encoding="utf-8")
        self.assertIn("class PublicAboutAndContactView", cms_views)
        self.assertIn("class AdminAboutAndContactView", cms_views)

        req_models = (BACKEND_DIR / "apps/requests_flow/models.py").read_text(encoding="utf-8")
        self.assertIn("proposed_price_per_meter", req_models)

    def test_frontend_and_express_stage13_implementations(self) -> None:
        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("/api/v1/admin/user-logins/", server_src)
        self.assertIn("/api/v1/auth/login-event/", server_src)
        self.assertIn("/api/v1/cms/about-contact/", server_src)
        self.assertIn("/api/v1/admin/cms/about-contact/", server_src)

        formatters_src = (ROOT_DIR / "src/lib/formatters.ts").read_text(encoding="utf-8")
        self.assertIn("customerRequestDealTypeLabel", formatters_src)
        self.assertIn("فروش", formatters_src)
        self.assertIn("پیش فروش", formatters_src)

        utils_src = (ROOT_DIR / "src/lib/utils.ts").read_text(encoding="utf-8")
        self.assertIn("شماره را با صفر وارد کنید", utils_src)
        self.assertIn("sanitizePhoneInput", utils_src)

        chatbot_src = (ROOT_DIR / "src/pages/public/ChatbotPage.tsx").read_text(encoding="utf-8")
        self.assertNotIn("scrollIntoView", chatbot_src)
        self.assertIn("messagesContainerRef", chatbot_src)
        self.assertIn("hideFooter", chatbot_src)

        calc_src = (ROOT_DIR / "src/pages/public/CalculatorToolPage.tsx").read_text(encoding="utf-8")
        self.assertIn("ممیز", calc_src)

        prop_detail_src = (ROOT_DIR / "src/pages/public/PropertyDetailPage.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("order-1 lg:order-2 lg:col-span-8", prop_detail_src)
        self.assertIn("order-2", prop_detail_src)

        submit_ad_src = (ROOT_DIR / "src/pages/public/SubmitAdPage.tsx").read_text(encoding="utf-8")
        self.assertIn("proposedPricePerMeter", submit_ad_src)
        self.assertIn("customerRequestDealTypeLabel", submit_ad_src)
        self.assertIn("sanitizePhoneInput", submit_ad_src)

        admin_layout_src = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(
            encoding="utf-8"
        )
        self.assertIn("/admin/user-logins", admin_layout_src)
        self.assertIn("/admin/about-contact-settings", admin_layout_src)

    def test_zero_zwnj_and_zero_whatsapp_bot_in_docs_and_sources(self) -> None:
        docs_to_check = [
            ROOT_DIR / "README.md",
            ROOT_DIR / "README.txt",
            ROOT_DIR / "GUIDE_FA.md",
            ROOT_DIR / "DEPLOYMENT_FA.md",
            BACKEND_DIR / "docs/API_CONTRACTS.fa.txt",
        ]
        for doc_path in docs_to_check:
            txt = doc_path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", txt, f"Forbidden ZWNJ found in {doc_path.name}")
            self.assertNotIn("ربات واتساپ", txt, f"WhatsApp bot reference found in {doc_path.name}")
            self.assertNotIn("WHATSAPP_BOT_", txt, f"WHATSAPP_BOT_ found in {doc_path.name}")
            self.assertNotIn("واتساپ کلود", txt, f"WhatsApp Cloud found in {doc_path.name}")

        for ts_file in (ROOT_DIR / "src").rglob("*.ts*"):
            txt = ts_file.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", txt, f"Forbidden ZWNJ found in {ts_file}")


if __name__ == "__main__":
    unittest.main()
