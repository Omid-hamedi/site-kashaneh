"""Stage 8 unit & security tests: favorites/compare rules, view fingerprinting, analytics CSV/ranges, CMS safety."""
from __future__ import annotations

import ast
import sys
import unittest
import uuid
from datetime import date
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.analytics.fingerprint import (  # noqa: E402
    compute_viewer_fingerprint_hash,
    parse_analytics_date_range,
    sanitize_csv_cell,
)
from apps.favorites_compare.compare_logic import (  # noqa: E402
    MAX_COMPARE_ITEMS,
    build_comparison_rows,
    validate_compare_property_ids,
)


class Stage8FavoritesAnalyticsCmsUnitTests(unittest.TestCase):
    def test_compare_validation_limit_and_matrix(self) -> None:
        ids = [str(uuid.uuid4()) for _ in range(3)]
        # Deduplicates preserving order
        cleaned = validate_compare_property_ids([ids[0], ids[1], ids[0], ids[2]])
        self.assertEqual(cleaned, ids)

        with self.assertRaises(ValueError):
            validate_compare_property_ids([])
        with self.assertRaises(ValueError):
            validate_compare_property_ids(["not-a-uuid"])
        with self.assertRaises(ValueError):
            validate_compare_property_ids([str(uuid.uuid4()) for _ in range(MAX_COMPARE_ITEMS + 1)])

        rows = build_comparison_rows(
            [
                {
                    "code": "APT-1001",
                    "category_title": "آپارتمان",
                    "deal_type_label": "خرید",
                    "pricing": {"price": 8_000_000_000},
                    "area": 120,
                    "land_area": None,
                    "city": "تبریز",
                    "district": "ولیعصر",
                    "dynamic_fields": [{"key": "bedrooms", "label": "اتاق خواب", "display": "2"}],
                },
                {
                    "code": "APT-1002",
                    "category_title": "آپارتمان",
                    "deal_type_label": "رهن و اجاره",
                    "pricing": {"deposit": 500_000_000, "monthly_rent": 25_000_000},
                    "area": 145,
                    "land_area": None,
                    "city": "تبریز",
                    "district": "ائل گلی",
                    "dynamic_fields": [{"key": "bedrooms", "label": "اتاق خواب", "display": "3"}],
                },
            ]
        )
        dyn_row = next(r for r in rows if r["key"] == "dyn_bedrooms")
        self.assertEqual(dyn_row["values"], ["2", "3"])

    def test_analytics_fingerprint_date_range_and_csv_sanitization(self) -> None:
        fp1 = compute_viewer_fingerprint_hash(ip_address="192.0.2.10", user_agent="Mozilla/5.0", pepper="k1")
        fp2 = compute_viewer_fingerprint_hash(ip_address="192.0.2.10", user_agent="Mozilla/5.0", pepper="k1")
        fp3 = compute_viewer_fingerprint_hash(ip_address="192.0.2.11", user_agent="Mozilla/5.0", pepper="k1")
        self.assertEqual(fp1, fp2)
        self.assertNotEqual(fp1, fp3)
        self.assertNotIn("192.0.2.10", fp1)
        self.assertEqual(len(fp1), 64)

        s, e = parse_analytics_date_range(days_raw="7", today=date(2026, 5, 10))
        self.assertEqual((s, e), (date(2026, 5, 4), date(2026, 5, 10)))

        with self.assertRaises(ValueError):
            parse_analytics_date_range(start_date_raw="2026-05-10", end_date_raw="2026-05-01")
        with self.assertRaises(ValueError):
            parse_analytics_date_range(days_raw="0")
        with self.assertRaises(ValueError):
            parse_analytics_date_range(start_date_raw="invalid-date")

        self.assertEqual(sanitize_csv_cell("=HYPERLINK(\"http://evil\")"), "'=HYPERLINK(\"http://evil\")")
        self.assertEqual(sanitize_csv_cell("+1+1"), "'+1+1")
        self.assertEqual(sanitize_csv_cell("-2"), "'-2")
        self.assertEqual(sanitize_csv_cell("@SUM(A1)"), "'@SUM(A1)")
        self.assertEqual(sanitize_csv_cell("آپارتمان تبریز"), "آپارتمان تبریز")

    def test_favorites_analytics_cms_security_invariants(self) -> None:
        fav_src = (BACKEND_DIR / "apps" / "favorites_compare" / "views.py").read_text(encoding="utf-8")
        fav_tree = ast.parse(fav_src)
        for node in fav_tree.body:
            if isinstance(node, ast.ClassDef) and node.name.startswith("Favorite"):
                seg = ast.get_source_segment(fav_src, node) or ""
                self.assertIn("CustomerJWTAuthentication", seg)
                self.assertIn("IsCustomerAuthenticated", seg)
                self.assertNotIn("AllowAny", seg)

        ana_views_src = (BACKEND_DIR / "apps" / "analytics" / "views.py").read_text(encoding="utf-8")
        ana_tree = ast.parse(ana_views_src)
        for node in ana_tree.body:
            if isinstance(node, ast.ClassDef) and node.name.startswith("Admin"):
                seg = ast.get_source_segment(ana_views_src, node) or ""
                self.assertIn("AdminJWTAuthentication", seg)
                self.assertIn("IsAdminAuthenticated", seg)

        ana_srv_src = (BACKEND_DIR / "apps" / "analytics" / "services.py").read_text(encoding="utf-8")
        for forbidden in ("owner_name", "owner_phone", "exact_address", "exact_lat", "exact_lng"):
            self.assertNotIn(forbidden, ana_srv_src)

        cms_views_src = (BACKEND_DIR / "apps" / "cms_settings" / "views.py").read_text(encoding="utf-8")
        cms_tree = ast.parse(cms_views_src)
        for node in cms_tree.body:
            if isinstance(node, ast.ClassDef) and node.name.startswith("Admin"):
                seg = ast.get_source_segment(cms_views_src, node) or ""
                self.assertIn("AdminJWTAuthentication", seg)

        cms_srv_src = (BACKEND_DIR / "apps" / "cms_settings" / "services.py").read_text(encoding="utf-8")
        self.assertIn("approved=True", cms_srv_src)
        self.assertIn("is_active=True", cms_srv_src)
        self.assertIn("is_featured=True", cms_srv_src)
        self.assertIn("sections_layout", cms_srv_src)
        self.assertIn("regular_properties", cms_srv_src)
        self.assertIn("featured_count", cms_srv_src)

        for rel in (
            "apps/favorites_compare/compare_logic.py",
            "apps/favorites_compare/serializers.py",
            "apps/favorites_compare/services.py",
            "apps/favorites_compare/views.py",
            "apps/favorites_compare/urls.py",
            "apps/analytics/fingerprint.py",
            "apps/analytics/services.py",
            "apps/analytics/views.py",
            "apps/analytics/urls.py",
            "apps/cms_settings/serializers.py",
            "apps/cms_settings/services.py",
            "apps/cms_settings/views.py",
            "apps/cms_settings/urls.py",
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
