"""Unit & contract tests for Neshan Maps location privacy, search proxy, and saved locations isolation."""
from __future__ import annotations

import ast
import json
import pathlib
import sys
import unittest
from decimal import Decimal
from unittest.mock import patch

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.properties.geo import coarsen_coordinates, validate_coordinates  # noqa: E402
from apps.properties.neshan_service import (  # noqa: E402
    NeshanConfigError,
    reverse_geocode_neshan,
    search_neshan_places,
)


class _DummyHTTPResponse:
    def __init__(self, payload: dict) -> None:
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self) -> _DummyHTTPResponse:
        return self

    def __exit__(self, *_args) -> None:
        return None


class NeshanLocationValidationTests(unittest.TestCase):
    def test_validate_coordinates_accepts_tabriz_bounds(self) -> None:
        lat, lng = validate_coordinates(38.079214, 46.288732)
        self.assertEqual(lat, Decimal("38.079214"))
        self.assertEqual(lng, Decimal("46.288732"))

    def test_validate_coordinates_rejects_out_of_range(self) -> None:
        with self.assertRaises(ValueError):
            validate_coordinates(95.0, 46.28)
        with self.assertRaises(ValueError):
            validate_coordinates(38.07, -185.0)
        with self.assertRaises(ValueError):
            validate_coordinates("not-a-number", 46.28)
        with self.assertRaises(ValueError):
            validate_coordinates(None, 46.28)

    def test_coarsen_coordinates_hides_exact_plaque_precision(self) -> None:
        exact_lat, exact_lng = validate_coordinates("38.059412", "46.348921")
        pub_lat, pub_lng = coarsen_coordinates(exact_lat, exact_lng)
        self.assertIsNotNone(pub_lat)
        self.assertIsNotNone(pub_lng)
        self.assertEqual(pub_lat, Decimal("38.06"))
        self.assertEqual(pub_lng, Decimal("46.35"))
        self.assertNotEqual(pub_lat, exact_lat)
        self.assertNotEqual(pub_lng, exact_lng)


class NeshanSearchAndSavedLocationsContractTests(unittest.TestCase):
    def test_search_rejects_short_or_oversized_terms(self) -> None:
        with self.assertRaises(ValueError):
            search_neshan_places(term="ا")
        with self.assertRaises(ValueError):
            search_neshan_places(term="x" * 121)

    def test_search_raises_config_error_when_key_missing_or_placeholder(self) -> None:
        with patch.dict(
            "os.environ",
            {"NESHAN_SEARCH_API_KEY": "CHANGE_ME_NESHAN_SEARCH_KEY", "MAP_API_KEY": ""},
            clear=False,
        ):
            with self.assertRaises(NeshanConfigError):
                search_neshan_places(term="ولیعصر تبریز")

    def test_search_parses_neshan_xy_coordinates_into_lat_lng(self) -> None:
        fake_upstream = {
            "count": 2,
            "items": [
                {
                    "title": "فلکه ولیعصر تبریز",
                    "address": "تبریز، کوی ولیعصر",
                    "neighbourhood": "ولیعصر",
                    "region": "آذربایجان شرقی",
                    "type": "primary",
                    "category": "place",
                    "location": {"x": 46.351234, "y": 38.061234},
                },
                {
                    "title": "آیتم با مختصات نامعتبر",
                    "location": {"x": 999, "y": 999},
                },
            ],
        }
        with patch.dict(
            "os.environ",
            {"NESHAN_SEARCH_API_KEY": "service.test_valid_key"},
            clear=False,
        ):
            with patch(
                "apps.properties.neshan_service.urllib.request.urlopen",
                return_value=_DummyHTTPResponse(fake_upstream),
            ):
                results = search_neshan_places(term="ولیعصر")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["title"], "فلکه ولیعصر تبریز")
        self.assertAlmostEqual(results[0]["lat"], 38.061234, places=6)
        self.assertAlmostEqual(results[0]["lng"], 46.351234, places=6)

    def test_reverse_geocode_parses_persian_address_fields(self) -> None:
        fake_reverse = {
            "formatted_address": "تبریز، ولیعصر، خیابان شهریار",
            "neighbourhood": "ولیعصر",
            "route_name": "خیابان شهریار",
            "city": "تبریز",
            "state": "آذربایجان شرقی",
        }
        with patch.dict(
            "os.environ",
            {"NESHAN_SEARCH_API_KEY": "service.test_valid_key"},
            clear=False,
        ):
            with patch(
                "apps.properties.neshan_service.urllib.request.urlopen",
                return_value=_DummyHTTPResponse(fake_reverse),
            ):
                res = reverse_geocode_neshan(lat=38.061234, lng=46.351234)
        self.assertEqual(res["neighbourhood"], "ولیعصر")
        self.assertEqual(res["city"], "تبریز")
        self.assertIn("شهریار", res["formattedAddress"])

    def test_saved_location_model_is_isolated_from_property(self) -> None:
        models_src = (BACKEND_DIR / "apps/properties/models.py").read_text(encoding="utf-8")
        tree = ast.parse(models_src)
        saved_loc_cls = next(
            (
                node
                for node in tree.body
                if isinstance(node, ast.ClassDef) and node.name == "SavedLocation"
            ),
            None,
        )
        self.assertIsNotNone(saved_loc_cls, "SavedLocation model must exist")
        relation_targets: list[str] = []
        for node in ast.walk(saved_loc_cls):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr in {"ForeignKey", "OneToOneField", "ManyToManyField"}
                and node.args
            ):
                arg0 = node.args[0]
                if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str):
                    relation_targets.append(arg0.value)
                elif isinstance(arg0, ast.Name):
                    relation_targets.append(arg0.id)
        self.assertEqual(relation_targets, ["accounts.AdminUser"])

    def test_saved_location_admin_views_enforce_admin_auth(self) -> None:
        views_src = (BACKEND_DIR / "apps/properties/views.py").read_text(encoding="utf-8")
        for cls_name in ("AdminSavedLocationCollectionView", "AdminSavedLocationDetailView"):
            self.assertIn(cls_name, views_src)
        self.assertIn("AdminJWTAuthentication", views_src)
        self.assertIn("IsAdminAuthenticated", views_src)


if __name__ == "__main__":
    unittest.main()
