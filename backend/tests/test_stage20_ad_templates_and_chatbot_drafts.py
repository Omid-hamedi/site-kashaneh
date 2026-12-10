"""Stage 20 tests: Centralized property ad templates, deal-specific financial exclusion, confidential guards, and UI/API parity."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots.templates import ConfidentialLeakDetectedError, format_property_caption  # noqa: E402
from apps.cms_settings.ad_templates_services import (  # noqa: E402
    DEFAULT_AD_TEMPLATES,
    normalize_template_payload,
    render_ad_with_template,
    render_property_with_central_template,
)


class Stage20AdTemplatesAndChatbotDraftsTests(unittest.TestCase):
    def test_default_seed_templates_and_zero_zwnj(self) -> None:
        keys = {item["key"] for item in DEFAULT_AD_TEMPLATES}
        for expected in (
            "sale_apartment",
            "sale_courtyard",
            "sale_villa_garden",
            "sale_land",
            "sale_kolangi",
            "sale_shop",
            "sale_industrial",
            "rent_apartment",
            "rent_courtyard",
            "rent_shop",
        ):
            self.assertIn(expected, keys)

        for tmpl in DEFAULT_AD_TEMPLATES:
            self.assertNotIn("\u200c", str(tmpl))

    def test_financial_fields_mutually_exclusive_by_deal_type(self) -> None:
        base_pricing = {
            "price": 8_000_000_000,
            "price_per_meter": 65_000_000,
            "deposit": 500_000_000,
            "monthly_rent": 18_000_000,
        }

        sale_prop = {
            "code": "APT-2001",
            "title": "آپارتمان فروشی ولیعصر",
            "category_slug": "apartment",
            "deal_type": "sale",
            "city": "تبریز",
            "district": "ولیعصر",
            "area": 125,
            "bedrooms": 2,
            "has_elevator": True,
            "has_parking": True,
            "pricing": dict(base_pricing),
        }
        sale_res = render_property_with_central_template(property_data_or_model=sale_prop)
        self.assertEqual(sale_res["deal_mode"], "sale")
        self.assertIn("قیمت کل", sale_res["rendered_text"])
        self.assertNotIn("رهن", sale_res["rendered_text"])
        self.assertNotIn("اجاره", sale_res["rendered_text"])

        rent_prop = {
            **sale_prop,
            "code": "APT-2002",
            "deal_type": "rent",
        }
        rent_res = render_property_with_central_template(property_data_or_model=rent_prop)
        self.assertEqual(rent_res["deal_mode"], "rent")
        self.assertIn("رهن:", rent_res["rendered_text"])
        self.assertIn("اجاره:", rent_res["rendered_text"])
        self.assertNotIn("قیمت کل", rent_res["rendered_text"])
        self.assertNotIn("قیمت هر متر", rent_res["rendered_text"])

        mortgage_prop = {
            **sale_prop,
            "code": "APT-2003",
            "deal_type": "mortgage",
            "pricing": {**base_pricing, "monthly_rent": 0},
        }
        mortgage_res = render_property_with_central_template(property_data_or_model=mortgage_prop)
        self.assertEqual(mortgage_res["deal_mode"], "mortgage")
        self.assertIn("رهن کامل", mortgage_res["rendered_text"])
        self.assertNotIn("اجاره:", mortgage_res["rendered_text"])
        self.assertNotIn("قیمت کل", mortgage_res["rendered_text"])

    def test_courtyard_booleans_and_confidential_leak_guard(self) -> None:
        courtyard_prop = {
            "code": "HAY-3001",
            "title": "حیاط ویلایی باغمیشه",
            "category_slug": "courtyard",
            "deal_type": "sale",
            "city": "تبریز",
            "district": "باغمیشه",
            "area": 240,
            "car_accessible_alley": True,
            "habitable": False,
            "pricing": {"price": 14_000_000_000},
            "description": "حیاط مستقل در محدوده باغمیشه",
        }
        rendered = format_property_caption(
            platform="telegram",
            property_data=courtyard_prop,
            confidential_values={
                "owner_name": "رضا احمدی",
                "owner_phone": "09141112233",
                "exact_address": "کوچه گلستان پلاک ۱۲",
            },
        )
        self.assertIn("ماشین رو", rendered)
        self.assertIn("قابل سکونت نیست", rendered)
        self.assertNotIn("09141112233", rendered)
        self.assertNotIn("پلاک ۱۲", rendered)

        leaky_prop = {
            **courtyard_prop,
            "description": "تماس با مالک 09141112233",
        }
        with self.assertRaises(ConfidentialLeakDetectedError):
            format_property_caption(
                platform="rubika",
                property_data=leaky_prop,
                confidential_values={"owner_phone": "09141112233"},
            )

    def test_custom_field_ordering_renaming_and_normalization(self) -> None:
        cleaned = normalize_template_payload(
            {
                "key": "custom_test_tmpl",
                "name": "قالب اختصاصی تست",
                "category_slug": "apartment",
                "deal_type": "sale",
                "header_text": "فروش ویژه کاشانه",
                "fields_config": [
                    {"field_key": "area", "label": "مساحت مفید", "suffix_text": "متر", "enabled": True},
                    {"field_key": "code", "label": "کد اختصاصی", "enabled": True},
                    {"field_key": "bedrooms", "label": "خواب", "enabled": False},
                    {"field_key": "static", "label": "توجه", "static_value": "تخفیف پای معامله", "enabled": True},
                ],
            },
            partial=False,
        )
        rendered = render_ad_with_template(
            template_dict=cleaned,
            property_data={
                "code": "APT-4001",
                "area": 110,
                "bedrooms": 2,
                "deal_type": "sale",
                "pricing": {"price": 6_000_000_000},
            },
            contact_ctx={"brand_name": "املاک کاشانه"},
        )
        text = rendered["rendered_text"]
        self.assertIn("مساحت مفید: 110 متر", text)
        self.assertIn("کد اختصاصی: APT-4001", text)
        self.assertIn("توجه: تخفیف پای معامله", text)
        self.assertNotIn("خواب", text)
        self.assertLess(text.index("مساحت مفید"), text.index("کد اختصاصی"))

    def test_backend_express_and_frontend_ad_template_parity(self) -> None:
        for py_rel in (
            "apps/cms_settings/ad_templates_services.py",
            "apps/cms_settings/ad_templates_views.py",
            "apps/cms_settings/chatbot_ad_tools.py",
            "apps/cms_settings/models.py",
            "apps/cms_settings/urls.py",
        ):
            src = (BACKEND_DIR / py_rel).read_text(encoding="utf-8")
            ast.parse(src, filename=py_rel)
            self.assertNotIn("\u200c", src, f"ZWNJ found in {py_rel}")

        contracts = (BACKEND_DIR / "docs/API_CONTRACTS.fa.txt").read_text(encoding="utf-8")
        self.assertNotIn("\u200c", contracts)
        for route in (
            "/api/v1/admin/ad-templates/",
            "/api/v1/admin/ad-templates/preview/",
            "/api/v1/admin/ad-templates/history/",
            "/api/v1/chatbot/ad-drafts/",
        ):
            self.assertIn(route, contracts)

        for ts_rel in (
            "server-ad-templates.ts",
            "server-chatbot-ads.ts",
            "server.ts",
            "src/pages/admin/AdminAdTemplatesPage.tsx",
            "src/pages/admin/AdminPropertyDetailPage.tsx",
            "src/pages/public/ChatbotPage.tsx",
            "src/components/admin/AdminLayout.tsx",
            "src/App.tsx",
        ):
            content = (ROOT_DIR / ts_rel).read_text(encoding="utf-8")
            self.assertNotIn("\u200c", content, f"ZWNJ found in {ts_rel}")

        app_src = (ROOT_DIR / "src/App.tsx").read_text(encoding="utf-8")
        self.assertIn('path="/admin/ads"', app_src)
        self.assertIn("AdminAdTemplatesPage", app_src)

        layout_src = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(encoding="utf-8")
        self.assertIn("'/admin/ads'", layout_src)
        self.assertIn("ad_templates", layout_src)
        self.assertIn("admin_ads", layout_src)

        chatbot_src = (ROOT_DIR / "src/pages/public/ChatbotPage.tsx").read_text(encoding="utf-8")
        self.assertIn("msg.adDraft", chatbot_src)
        self.assertIn("publishChatbotAdDraft", chatbot_src)
        self.assertIn("updateChatbotAdDraft", chatbot_src)


if __name__ == "__main__":
    unittest.main()
