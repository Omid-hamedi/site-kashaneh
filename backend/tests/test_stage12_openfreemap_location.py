"""Unit and contract tests for OpenFreeMap + MapLibre GL JS location services, privacy, and saved locations isolation."""
from __future__ import annotations

import ast
import pathlib
import sys
import unittest
from decimal import Decimal

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

try:
    from apps.properties import map_service as MAP_SERVICE  # noqa: E402
except ModuleNotFoundError:  # pragma: no cover - host python without requests package
    MAP_SERVICE = None  # type: ignore[assignment]
from apps.properties.geo import coarsen_coordinates, validate_coordinates  # noqa: E402


class OpenFreeMapLocationValidationTests(unittest.TestCase):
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


class OpenFreeMapContractAndIsolationTests(unittest.TestCase):
    def test_default_map_settings_use_openfreemap_liberty_never_3d(self) -> None:
        settings_src = (BACKEND_DIR / "apps/properties/map_service.py").read_text(encoding="utf-8")
        self.assertIn("https://tiles.openfreemap.org/styles/liberty", settings_src)
        self.assertNotIn("api.neshan.org", settings_src)
        self.assertNotIn("/styles/3d", settings_src)
        self.assertNotIn("\u200c", settings_src)
        if MAP_SERVICE is not None:
            self.assertTrue(
                hasattr(MAP_SERVICE, "get_public_map_config")
                or hasattr(MAP_SERVICE, "DEFAULT_MAP_STYLES")
            )

    def test_map_search_and_measure_symbols_exist(self) -> None:
        src = (BACKEND_DIR / "apps/properties/map_service.py").read_text(encoding="utf-8")
        tree = ast.parse(src)
        func_names = {node.name for node in tree.body if isinstance(node, ast.FunctionDef)}
        self.assertTrue(any("search" in n for n in func_names))
        self.assertTrue(any("reverse" in n for n in func_names))
        self.assertTrue(any("province" in n for n in func_names))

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
