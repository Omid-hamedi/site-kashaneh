"""Stage 3 verification tests: AST schema, migrations DAG, constraints, and seed specs."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.core.constants import ORDERED_CATEGORY_DEFINITIONS  # noqa: E402
from apps.core.seed_service import BASE_DYNAMIC_FIELDS, BOT_DEFAULT_COMMANDS  # noqa: E402

MODEL_APPS = [
    "accounts",
    "locations",
    "coding",
    "properties",
    "media_files",
    "favorites_compare",
    "requests_flow",
    "analytics",
    "cms_settings",
    "bots",
    "audit",
]


def _extract_class_names(py_path: Path) -> list[str]:
    tree = ast.parse(py_path.read_text(encoding="utf-8"))
    return [node.name for node in tree.body if isinstance(node, ast.ClassDef)]


def _extract_migration_info(mig_path: Path) -> tuple[list[tuple[str, str]], list[str]]:
    tree = ast.parse(mig_path.read_text(encoding="utf-8"))
    deps: list[tuple[str, str]] = []
    created_models: list[str] = []

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == "dependencies":
                    if isinstance(node.value, ast.List):
                        for elt in node.value.elts:
                            if isinstance(elt, ast.Tuple) and len(elt.elts) == 2:
                                app_name = ast.literal_eval(elt.elts[0])
                                mig_name = ast.literal_eval(elt.elts[1])
                                deps.append((app_name, mig_name))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr == "CreateModel":
                for kw in node.keywords:
                    if kw.arg == "name":
                        created_models.append(ast.literal_eval(kw.value))
    return deps, created_models


class Stage3ModelsAndMigrationsTests(unittest.TestCase):
    def test_all_model_apps_have_models_and_initial_migrations(self) -> None:
        for app in MODEL_APPS:
            models_file = BACKEND_DIR / "apps" / app / "models.py"
            mig_dir = BACKEND_DIR / "apps" / app / "migrations"
            mig_init = mig_dir / "__init__.py"
            mig_0001 = mig_dir / "0001_initial.py"
            self.assertTrue(models_file.exists(), f"Missing models.py in {app}")
            self.assertTrue(mig_init.exists(), f"Missing migrations/__init__.py in {app}")
            self.assertTrue(mig_0001.exists(), f"Missing 0001_initial.py in {app}")

            mig_models: list[str] = []
            for mig_file in sorted(mig_dir.glob("[0-9]*.py")):
                _, file_models = _extract_migration_info(mig_file)
                mig_models.extend(file_models)

            model_classes = _extract_class_names(models_file)
            for cls_name in model_classes:
                self.assertIn(
                    cls_name,
                    mig_models,
                    f"Model {app}.{cls_name} is missing CreateModel in {app}/migrations/",
                )

    def test_migration_dependency_graph_is_acyclic(self) -> None:
        graph: dict[str, set[str]] = {}
        for app in MODEL_APPS:
            mig_dir = BACKEND_DIR / "apps" / app / "migrations"
            app_deps: set[str] = set()
            for mig_file in sorted(mig_dir.glob("[0-9]*.py")):
                deps, _ = _extract_migration_info(mig_file)
                for dep_app, _ in deps:
                    if dep_app != app:
                        app_deps.add(dep_app)
            graph[app] = app_deps

        visiting: set[str] = set()
        visited: set[str] = set()

        def dfs(node: str) -> None:
            self.assertNotIn(node, visiting, f"Cycle detected in migration graph at {node}")
            if node in visited:
                return
            visiting.add(node)
            for dep in graph.get(node, set()):
                self.assertIn(dep, graph, f"Unknown migration dependency app: {dep}")
                dfs(dep)
            visiting.remove(node)
            visited.add(node)

        for app in MODEL_APPS:
            dfs(app)

    def test_confidential_table_is_isolated_from_public_property_model(self) -> None:
        prop_source = (BACKEND_DIR / "apps" / "properties" / "models.py").read_text(encoding="utf-8")
        prop_tree = ast.parse(prop_source)
        property_cls = next(
            n for n in prop_tree.body if isinstance(n, ast.ClassDef) and n.name == "Property"
        )
        property_fields = {
            stmt.targets[0].id
            for stmt in property_cls.body
            if isinstance(stmt, ast.Assign) and isinstance(stmt.targets[0], ast.Name)
        }
        for forbidden in ("owner_name", "owner_phone", "exact_address", "exact_lat", "exact_lng", "alley_plaque"):
            self.assertNotIn(forbidden, property_fields)

        conf_cls = next(
            n for n in prop_tree.body if isinstance(n, ast.ClassDef) and n.name == "PropertyConfidential"
        )
        conf_fields = {
            stmt.targets[0].id
            for stmt in conf_cls.body
            if isinstance(stmt, ast.Assign) and isinstance(stmt.targets[0], ast.Name)
        }
        for required in ("owner_name", "owner_phone", "exact_address", "exact_lat", "exact_lng", "internal_notes"):
            self.assertIn(required, conf_fields)

    def test_seed_specifications_cover_6_categories_and_dynamic_fields(self) -> None:
        self.assertEqual(len(ORDERED_CATEGORY_DEFINITIONS), 6)
        keys = {f.key: f for f in BASE_DYNAMIC_FIELDS}
        self.assertIn("document_type", keys)
        self.assertIn("floor", keys)
        self.assertEqual(keys["floor"].categories, ("apartment", "shop"))
        self.assertEqual(keys["bedrooms"].categories, ("apartment", "courtyard", "villa_garden"))
        self.assertGreaterEqual(len(keys["document_type"].options), 5)
        self.assertGreaterEqual(len(BOT_DEFAULT_COMMANDS), 6)

    def test_zero_zwnj_across_stage3_files(self) -> None:
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*"):
            if path.is_file() and path.suffix in {".py", ".txt", ".md"}:
                if "\u200c" in path.read_text(encoding="utf-8"):
                    hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [])


if __name__ == "__main__":
    unittest.main()
