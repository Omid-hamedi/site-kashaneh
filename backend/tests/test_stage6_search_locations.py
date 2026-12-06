"""Stage 6 verification tests: search parameter validation, pagination math, security, and location rules."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.properties.search_filters import (  # noqa: E402
    SearchFilterValidationError,
    compute_pagination_meta,
    validate_search_params,
)


class Stage6SearchAndLocationsUnitTests(unittest.TestCase):
    def test_valid_combined_filters_and_sorting(self) -> None:
        cleaned = validate_search_params(
            {
                "category": "apartment",
                "deal_type": "rent",
                "city": "تبریز",
                "district": "ولیعصر",
                "min_deposit": "100000000",
                "max_deposit": "500000000",
                "min_rent": "10000000",
                "max_rent": "35000000",
                "min_area": "90",
                "max_area": "160",
                "min_year": "1395",
                "max_year": "1404",
                "bedrooms": "2",
                "floor": "3",
                "document_type": "single_deed",
                "facilities": "has_elevator,parking_count,has_balcony",
                "has_photos": "true",
                "ordering": "price_asc",
            },
            valid_document_types={"single_deed", "contract", "تک برگ"},
        )
        self.assertEqual(cleaned.category, "apartment")
        self.assertEqual(cleaned.deal_type, "rent")
        self.assertEqual(cleaned.city, "تبریز")
        self.assertEqual(cleaned.bedrooms, 2)
        self.assertEqual(cleaned.floor, 3)
        self.assertEqual(cleaned.facilities, ("has_elevator", "parking_count", "has_balcony"))
        self.assertTrue(cleaned.has_photos)
        self.assertIsNone(cleaned.is_featured)
        self.assertEqual(cleaned.ordering, "price_asc")

        self.assertTrue(validate_search_params({"is_featured": "true"}).is_featured)
        self.assertFalse(validate_search_params({"is_featured": "false"}).is_featured)

    def test_rejects_invalid_category_deal_and_price_combinations(self) -> None:
        # Presale is only allowed for apartment
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "land", "deal_type": "presale"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "courtyard", "deal_type": "presale"})
        # Rent is not allowed for land or industrial
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "land", "deal_type": "rent"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "industrial", "deal_type": "mortgage"})
        # Incompatible price filters per deal type
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"deal_type": "mortgage", "min_rent": "1000000"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"deal_type": "mortgage", "min_price": "1000000"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"deal_type": "sale", "min_deposit": "1000000"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"deal_type": "rent", "max_price": "5000000000"})

    def test_rejects_category_incompatible_dynamic_filters_and_bounds(self) -> None:
        # Bedrooms not supported on land/shop/industrial
        for cat in ("land", "shop", "industrial"):
            with self.assertRaises(SearchFilterValidationError):
                validate_search_params({"category": cat, "bedrooms": "2"})
        # Floor not supported on land/courtyard/villa_garden/industrial
        for cat in ("land", "courtyard", "villa_garden", "industrial"):
            with self.assertRaises(SearchFilterValidationError):
                validate_search_params({"category": cat, "floor": "1"})
        # Facilities category compatibility
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "land", "facilities": "has_elevator"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "shop", "facilities": "has_balcony"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"category": "apartment", "facilities": "swimming_pool_fake"})
        # Negatives, inverted min>max, invalid ordering, invalid document_type
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"min_price": "-100"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"min_area": "200", "max_area": "100"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"min_year": "1403", "max_year": "1395"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params({"ordering": "random_hack"})
        with self.assertRaises(SearchFilterValidationError):
            validate_search_params(
                {"document_type": "unknown_doc"}, valid_document_types={"single_deed", "contract"}
            )

    def test_pagination_meta_computation(self) -> None:
        self.assertEqual(
            compute_pagination_meta(total_count=0, page=2, page_size=9),
            {"count": 0, "page": 1, "pageSize": 9, "totalPages": 1},
        )
        self.assertEqual(
            compute_pagination_meta(total_count=25, page=2, page_size=9),
            {"count": 25, "page": 2, "pageSize": 9, "totalPages": 3},
        )
        self.assertEqual(
            compute_pagination_meta(total_count=10, page=1, page_size=500),
            {"count": 10, "page": 1, "pageSize": 60, "totalPages": 1},
        )

    def test_search_and_locations_security_and_routing_invariants(self) -> None:
        search_src = (BACKEND_DIR / "apps" / "properties" / "search.py").read_text(encoding="utf-8")
        # Must NEVER search or expose confidential owner/location columns
        for forbidden in (
            "PropertyConfidential",
            "owner_name",
            "owner_phone",
            "exact_address",
            "exact_lat",
            "exact_lng",
            "alley_plaque",
            "internal_notes",
        ):
            self.assertNotIn(forbidden, search_src)
        # Must restrict strictly to active listings in East Azerbaijan
        self.assertIn("Property.Status.ACTIVE", search_src)
        self.assertIn("DEFAULT_PROVINCE", search_src)
        # Dynamic ranges computed via DB aggregation + Redis cache
        self.assertIn('Min("price")', search_src)
        self.assertIn('Max("price")', search_src)
        self.assertIn("cache.get(FILTER_RANGES_CACHE_KEY)", search_src)

        # URL route order: filter-ranges must precede <str:code_or_slug>
        urls_src = (BACKEND_DIR / "apps" / "properties" / "urls.py").read_text(encoding="utf-8")
        self.assertLess(
            urls_src.index("properties/filter-ranges/"),
            urls_src.index("properties/<str:code_or_slug>/"),
        )
        root_urls_src = (BACKEND_DIR / "config" / "urls.py").read_text(encoding="utf-8")
        self.assertIn('include("apps.locations.urls")', root_urls_src)

        # AST check for valid syntax across all Stage 6 files
        for rel in (
            "apps/properties/search_filters.py",
            "apps/properties/search.py",
            "apps/properties/pagination.py",
            "apps/properties/signals.py",
            "apps/properties/views.py",
            "apps/properties/urls.py",
            "apps/locations/selectors.py",
            "apps/locations/serializers.py",
            "apps/locations/views.py",
            "apps/locations/urls.py",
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
