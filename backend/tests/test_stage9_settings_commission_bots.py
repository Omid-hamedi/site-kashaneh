"""Stage 9 unit & security tests: commission tariff calculator, bot templates/capabilities, and secret masking."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.bots.adapters import PLATFORM_CAPABILITIES  # noqa: E402
from apps.bots.templates import (  # noqa: E402
    CUSTOMER_BOT_MENU,
    ConfidentialLeakDetectedError,
    assert_no_confidential_leak,
    format_property_caption,
)
from apps.cms_settings.commission import compute_commission_breakdown  # noqa: E402
from apps.core.jalali import (  # noqa: E402
    format_jalali_date,
    gregorian_to_jalali,
    jalali_to_gregorian,
    parse_date_flexible,
)


class Stage9SettingsCommissionBotsUnitTests(unittest.TestCase):
    def test_commission_calculation_for_sale_mortgage_and_rent(self) -> None:
        sale_res = compute_commission_breakdown(
            deal_type="sale",
            sale_percent_rate=0.5,
            rent_month_factor=0.25,
            tax_percent=10.0,
            price=10_000_000_000,
            parties_count=2,
        )
        self.assertEqual(sale_res.base_commission_toman, 50_000_000)
        self.assertEqual(sale_res.tax_toman, 5_000_000)
        self.assertEqual(sale_res.total_commission_toman, 55_000_000)
        self.assertEqual(sale_res.per_party_toman, 27_500_000)

        mortgage_res = compute_commission_breakdown(
            deal_type="mortgage",
            sale_percent_rate=0.5,
            rent_month_factor=0.25,
            tax_percent=10.0,
            deposit=1_000_000_000,
        )
        self.assertEqual(mortgage_res.base_commission_toman, 7_500_000)
        self.assertEqual(mortgage_res.total_commission_toman, 8_250_000)

        rent_res = compute_commission_breakdown(
            deal_type="rent",
            sale_percent_rate=0.5,
            rent_month_factor=0.25,
            tax_percent=10.0,
            deposit=500_000_000,
            monthly_rent=20_000_000,
        )
        self.assertEqual(rent_res.base_commission_toman, 8_750_000)
        self.assertEqual(rent_res.total_commission_toman, 9_625_000)

        with self.assertRaises(ValueError):
            compute_commission_breakdown(
                deal_type="sale",
                sale_percent_rate=0.5,
                rent_month_factor=0.25,
                tax_percent=10.0,
                price=-1000,
            )
        with self.assertRaises(ValueError):
            compute_commission_breakdown(
                deal_type="invalid",
                sale_percent_rate=0.5,
                rent_month_factor=0.25,
                tax_percent=10.0,
                price=1_000_000,
            )

    def test_bot_templates_menus_and_confidential_leak_guard(self) -> None:
        sample_prop = {
            "code": "APT-1005",
            "slug": "apt-1005",
            "title": "آپارتمان ۱۵۰ متری ولیعصر",
            "category_title": "آپارتمان",
            "deal_type_label": "خرید",
            "city": "تبریز",
            "district": "ولیعصر",
            "public_location_label": "محدوده فلکه بزرگ ولیعصر",
            "area": 150,
            "pricing": {"price": 12_000_000_000, "price_per_meter": 80_000_000},
        }
        tg = format_property_caption(
            platform="telegram",
            property_data=sample_prop,
            public_site_url="https://example.ir",
            confidential_values={
                "owner_name": "حسین محرمانه",
                "owner_phone": "09141234567",
                "exact_address": "کوچه خصوصی پلاک ۱۹",
            },
        )
        self.assertIn("APT-1005", tg)
        self.assertNotIn("09141234567", tg)
        self.assertNotIn("پلاک ۱۹", tg)

        with self.assertRaises(ConfidentialLeakDetectedError):
            assert_no_confidential_leak(
                rendered_text="شماره مالک: 09141234567",
                confidential_values={"owner_phone": "09141234567"},
            )

        # Customer bot menu must be strictly read-only lookup & contact/about (no inquiry or AI chat)
        commands = {item["command"] for item in CUSTOMER_BOT_MENU}
        self.assertEqual(commands, {"/search", "/latest", "/sale", "/rent", "/contact", "/about"})

    def test_bot_capabilities_and_stage9_security_invariants(self) -> None:
        self.assertTrue(PLATFORM_CAPABILITIES["telegram"].supports_remote_delete)
        self.assertNotIn("whatsapp", PLATFORM_CAPABILITIES)
        self.assertEqual(PLATFORM_CAPABILITIES["telegram"].library_name, "pyTelegramBotAPI")
        self.assertEqual(PLATFORM_CAPABILITIES["rubika"].library_name, "rubiko")

    def test_jalali_conversion_and_formatting(self) -> None:
        from datetime import date

        jy, jm, jd = gregorian_to_jalali(2025, 3, 21)
        self.assertEqual((jy, jm, jd), (1404, 1, 1))
        self.assertEqual(jalali_to_gregorian(1404, 1, 1), date(2025, 3, 21))
        self.assertEqual(parse_date_flexible("1404/01/01"), date(2025, 3, 21))
        self.assertIn("فروردین", format_jalali_date(date(2025, 3, 21)))

        for rel in (
            "apps/cms_settings/settings_views.py",
            "apps/bots/views.py",
            "apps/audit/views.py",
        ):
            src = (BACKEND_DIR / rel).read_text(encoding="utf-8")
            tree = ast.parse(src, filename=rel)
            for node in tree.body:
                if isinstance(node, ast.ClassDef) and node.name.startswith("Admin"):
                    seg = ast.get_source_segment(src, node) or ""
                    self.assertIn("AdminJWTAuthentication", seg, f"{node.name} missing AdminJWTAuthentication")

        settings_src = (BACKEND_DIR / "apps" / "cms_settings" / "settings_views.py").read_text(encoding="utf-8")
        self.assertIn("to_masked_admin_dict", settings_src)
        self.assertIn("IsSuperAdmin", settings_src)

        bots_views_src = (BACKEND_DIR / "apps" / "bots" / "views.py").read_text(encoding="utf-8")
        self.assertIn("hmac.compare_digest", bots_views_src)
        self.assertIn("HTTP_X_KASHANEH_BOT_SECRET", bots_views_src)

        for rel in (
            "apps/cms_settings/commission.py",
            "apps/cms_settings/settings_views.py",
            "apps/cms_settings/urls.py",
            "apps/bots/templates.py",
            "apps/bots/adapters.py",
            "apps/bots/serializers.py",
            "apps/bots/services.py",
            "apps/bots/tasks.py",
            "apps/bots/views.py",
            "apps/bots/urls.py",
            "apps/audit/views.py",
            "apps/audit/urls.py",
        ):
            src = (BACKEND_DIR / rel).read_text(encoding="utf-8")
            ast.parse(src, filename=rel)

    def test_zero_zwnj_across_backend(self) -> None:
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*.py"):
            if "\u200c" in path.read_text(encoding="utf-8"):
                hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [])


if __name__ == "__main__":
    unittest.main()
