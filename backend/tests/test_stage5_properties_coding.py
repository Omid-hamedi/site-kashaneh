"""Stage 5 verification tests: pricing matrix, geo coarsening, dynamic fields, and serializer safety."""
from __future__ import annotations

import ast
import sys
import unittest
from decimal import Decimal
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.properties.dynamic_fields import validate_dynamic_field_input_key  # noqa: E402
from apps.properties.geo import coarsen_coordinates  # noqa: E402
from apps.properties.pricing import (  # noqa: E402
    format_public_pricing_payload,
    validate_and_normalize_pricing,
)


class Stage5PropertiesAndCodingTests(unittest.TestCase):
    def test_pricing_validation_enforces_deal_rules_and_rejects_negatives(self) -> None:
        sale = validate_and_normalize_pricing(deal_type="sale", price=10_000_000_000, area=200)
        self.assertEqual(sale.price, 10_000_000_000)
        self.assertEqual(sale.price_per_meter, 50_000_000)
        self.assertEqual(sale.deposit, 0)
        self.assertEqual(sale.monthly_rent, 0)

        mortgage = validate_and_normalize_pricing(deal_type="mortgage", deposit=2_000_000_000)
        self.assertEqual(mortgage.deposit, 2_000_000_000)
        self.assertEqual(mortgage.monthly_rent, 0)

        rent = validate_and_normalize_pricing(
            deal_type="rent", deposit=500_000_000, monthly_rent=35_000_000
        )
        self.assertEqual(rent.deposit, 500_000_000)
        self.assertEqual(rent.monthly_rent, 35_000_000)

        # Reject negatives or incompatible pricing
        with self.assertRaises(ValueError):
            validate_and_normalize_pricing(deal_type="sale", price=-100)
        with self.assertRaises(ValueError):
            validate_and_normalize_pricing(deal_type="sale", price=1_000_000, deposit=500_000)
        with self.assertRaises(ValueError):
            validate_and_normalize_pricing(
                deal_type="mortgage", deposit=1_000_000, monthly_rent=10_000
            )
        with self.assertRaises(ValueError):
            validate_and_normalize_pricing(deal_type="rent", price=1_000_000, monthly_rent=10_000)

        pub_mortgage = format_public_pricing_payload(
            deal_type="mortgage", price=0, deposit=2_000_000_000, monthly_rent=0, price_per_meter=0
        )
        self.assertNotIn("monthly_rent", pub_mortgage)
        self.assertEqual(pub_mortgage["currency_unit"], "تومان")

    def test_coarsen_coordinates_prevents_exact_location_inference(self) -> None:
        approx_lat, approx_lng = coarsen_coordinates(Decimal("38.059412"), Decimal("46.348917"))
        self.assertEqual(approx_lat, Decimal("38.06"))
        self.assertEqual(approx_lng, Decimal("46.35"))
        # Different houses on the same street collapse to same coarse cell
        lat2, lng2 = coarsen_coordinates(Decimal("38.057801"), Decimal("46.346100"))
        self.assertEqual((approx_lat, approx_lng), (lat2, lng2))
        self.assertEqual(coarsen_coordinates(None, None), (None, None))

    def test_dynamic_field_category_and_active_validation(self) -> None:
        validate_dynamic_field_input_key(
            field_key="floor",
            category_slug="apartment",
            allowed_category_slugs={"apartment", "shop"},
            is_active=True,
        )
        with self.assertRaises(ValueError):
            validate_dynamic_field_input_key(
                field_key="floor",
                category_slug="land",
                allowed_category_slugs={"apartment", "shop"},
                is_active=True,
            )
        with self.assertRaises(ValueError):
            validate_dynamic_field_input_key(
                field_key="floor",
                category_slug="apartment",
                allowed_category_slugs={"apartment", "shop"},
                is_active=False,
            )

    def test_public_serializer_never_contains_confidential_fields(self) -> None:
        ser_src = (BACKEND_DIR / "apps" / "properties" / "serializers.py").read_text(encoding="utf-8")
        tree = ast.parse(ser_src)
        pub_cls = next(
            n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "PropertyPublicSerializer"
        )
        cls_src = ast.get_source_segment(ser_src, pub_cls) or ""
        for forbidden in (
            "owner_name",
            "owner_phone",
            "exact_address",
            "exact_lat",
            "exact_lng",
            "alley_plaque",
            "internal_notes",
            "confidential",
        ):
            self.assertNotIn(forbidden, cls_src)

    def test_coding_and_property_admin_views_enforce_admin_jwt_and_audit(self) -> None:
        for rel in ("apps/coding/views.py", "apps/properties/views.py"):
            src = (BACKEND_DIR / rel).read_text(encoding="utf-8")
            tree = ast.parse(src)
            for node in tree.body:
                if isinstance(node, ast.ClassDef) and node.name.startswith("Admin"):
                    seg = ast.get_source_segment(src, node) or ""
                    self.assertIn("AdminJWTAuthentication", seg, f"{node.name} missing AdminJWTAuthentication")

        services_src = (BACKEND_DIR / "apps" / "properties" / "services.py").read_text(encoding="utf-8")
        self.assertIn("ConfidentialAccessLog.objects.create", services_src)
        self.assertIn("select_for_update", (BACKEND_DIR / "apps" / "coding" / "services.py").read_text(encoding="utf-8"))

    def test_zero_zwnj_across_stage5_files(self) -> None:
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*.py"):
            if "\u200c" in path.read_text(encoding="utf-8"):
                hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [])


if __name__ == "__main__":
    unittest.main()
