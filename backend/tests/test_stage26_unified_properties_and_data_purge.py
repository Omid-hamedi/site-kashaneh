"""Stage 26 tests: Unified property SSOT, field parity, idempotency, optimistic locking, RBAC, and Data Purge lifecycle."""
from __future__ import annotations

import ast
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.media_files import storage as MEDIA_STORAGE  # noqa: E402


class Stage26UnifiedPropertiesAndDataPurgeTests(unittest.TestCase):
    def test_zero_zwnj_and_ui_safety_on_stage26_files(self) -> None:
        python_files = [
            "backend/apps/properties/models.py",
            "backend/apps/properties/serializers.py",
            "backend/apps/properties/services.py",
            "backend/apps/properties/views.py",
            "backend/apps/audit/models.py",
            "backend/apps/audit/data_purge_service.py",
            "backend/apps/audit/views.py",
            "backend/apps/audit/urls.py",
            "backend/apps/accounts/models.py",
            "backend/apps/accounts/permissions.py",
            "backend/apps/cms_settings/models.py",
            "backend/apps/cms_settings/settings_views.py",
            "backend/apps/cms_settings/seo_service.py",
            "backend/apps/cms_settings/chatbot_services.py",
            "backend/apps/coding/models.py",
            "backend/apps/requests_flow/models.py",
            "backend/apps/media_files/models.py",
            "backend/apps/media_files/storage.py",
        ]
        for rel in python_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing backend file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertIsNotNone(ast.parse(text), f"AST parse failed for {rel}")

        ts_files = [
            "server.ts",
            "server-properties.ts",
            "server-data-purge.ts",
            "server-admin-v7.ts",
            "src/types/kashaneh.ts",
            "src/services/kashanehApi.ts",
            "src/components/admin/AdminLayout.tsx",
            "src/pages/admin/AdminDataPurgePage.tsx",
            "src/pages/admin/AdminPropertyFormPage.tsx",
            "src/pages/admin/AdminPropertiesPage.tsx",
            "src/pages/admin/AdminPricingPage.tsx",
            "src/pages/admin/AdminUsersPage.tsx",
            "src/App.tsx",
        ]
        for rel in ts_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing frontend/express file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            if rel.startswith("src/"):
                self.assertNotIn("window.alert", text, f"Forbidden window.alert in {rel}")
                self.assertNotIn("window.confirm", text, f"Forbidden window.confirm in {rel}")
                self.assertNotIn("window.open", text, f"Forbidden window.open in {rel}")
                self.assertNotIn("dangerouslySetInnerHTML", text, f"Forbidden dangerouslySetInnerHTML in {rel}")

    def test_frontend_single_source_of_truth_no_local_split_brain(self) -> None:
        api_src = (ROOT_DIR / "src/services/kashanehApi.ts").read_text(encoding="utf-8")
        self.assertNotIn("STORAGE_KEYS.properties", api_src)
        self.assertNotIn("STORAGE_KEYS.customerRequests", api_src)
        self.assertNotIn("STORAGE_KEYS.adminExactLocations", api_src)
        self.assertNotIn("STORAGE_KEYS.confidentialLogs", api_src)
        self.assertNotIn("INITIAL_PROPERTIES", api_src)
        self.assertNotIn("INITIAL_CUSTOMER_REQUESTS", api_src)
        self.assertNotIn("INITIAL_CONFIDENTIAL_LOGS", api_src)

        self.assertIn("generateIdempotencyKey", api_src)
        self.assertIn("Idempotency-Key", api_src)
        self.assertIn("expectedVersion", api_src)
        self.assertIn("getDataPurgeSummary", api_src)
        self.assertIn("listDataPurgeCandidates", api_src)
        self.assertIn("listDataPurgeRecycleBin", api_src)
        self.assertIn("softDeleteDataPurge", api_src)
        self.assertIn("restoreDataPurge", api_src)
        self.assertIn("analyzeDataPurgeDependencies", api_src)
        self.assertIn("permanentDeleteDataPurge", api_src)
        self.assertIn("listDataPurgeAuditLogs", api_src)

        form_src = (ROOT_DIR / "src/pages/admin/AdminPropertyFormPage.tsx").read_text(encoding="utf-8")
        self.assertIn("propertyVersion", form_src)
        self.assertIn("409", form_src)

        pricing_src = (ROOT_DIR / "src/pages/admin/AdminPricingPage.tsx").read_text(encoding="utf-8")
        self.assertIn("expectedVersion: prop.version", pricing_src)

    def test_property_field_parity_and_public_confidential_isolation_contracts(self) -> None:
        models_src = (ROOT_DIR / "backend/apps/properties/models.py").read_text(encoding="utf-8")
        self.assertIn("video_url =", models_src)
        self.assertIn("video_title =", models_src)
        self.assertIn("version = models.PositiveIntegerField", models_src)
        self.assertIn("is_deleted =", models_src)
        self.assertIn("previous_state_snapshot =", models_src)

        ser_src = (ROOT_DIR / "backend/apps/properties/serializers.py").read_text(encoding="utf-8")
        self.assertIn('"video_url"', ser_src)
        self.assertIn('"video_title"', ser_src)
        self.assertIn('"version"', ser_src)
        # Ensure public serializer docstring and class never expose confidential owner fields
        pub_block = ser_src.split("class PropertyPublicSerializer")[1].split("class PropertyAdminListSerializer")[0]
        self.assertNotIn("owner_name", pub_block)
        self.assertNotIn("owner_phone", pub_block)
        self.assertNotIn("exact_address", pub_block)
        self.assertNotIn("negotiation_logs", pub_block)
        self.assertNotIn("exact_lat", pub_block)
        self.assertNotIn("exact_lng", pub_block)

        srv_props_src = (ROOT_DIR / "server-properties.ts").read_text(encoding="utf-8")
        self.assertIn("serializePublicProperty", srv_props_src)
        self.assertIn("serializeAdminProperty", srv_props_src)
        self.assertIn("videoUrl", srv_props_src)
        self.assertIn("videoTitle", srv_props_src)
        self.assertIn("checkExpressVersionLock", srv_props_src)
        self.assertIn("checkExpressIdempotency", srv_props_src)

    def test_rbac_data_purge_and_standalone_permanent_delete_contracts(self) -> None:
        acc_models = (ROOT_DIR / "backend/apps/accounts/models.py").read_text(encoding="utf-8")
        self.assertIn('"data_purge"', acc_models)
        self.assertIn('"permanent_purge_data"', acc_models)

        acc_perms = (ROOT_DIR / "backend/apps/accounts/permissions.py").read_text(encoding="utf-8")
        # permanent_purge_data must NOT be auto-inferred from general drawers
        legacy_fn = acc_perms.split("def _legacy_inferred_actions")[1].split("def resolve_effective_subsections")[0]
        self.assertNotIn("permanent_purge_data", legacy_fn)

        audit_views = (ROOT_DIR / "backend/apps/audit/views.py").read_text(encoding="utf-8")
        self.assertIn('admin_action="permanent_purge_data"', audit_views)

        srv_v7 = (ROOT_DIR / "server-admin-v7.ts").read_text(encoding="utf-8")
        self.assertIn("data_purge:", srv_v7)
        self.assertIn("'permanent_purge_data'", srv_v7)
        srv_main = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("'data_purge'", srv_main)

        layout_src = (ROOT_DIR / "src/components/admin/AdminLayout.tsx").read_text(encoding="utf-8")
        self.assertIn("/admin/data-purge", layout_src)
        self.assertIn("مدیریت پاک سازی اطلاعات", layout_src)

        purge_page_src = (ROOT_DIR / "src/pages/admin/AdminDataPurgePage.tsx").read_text(encoding="utf-8")
        self.assertIn("permanent_purge_data", purge_page_src)
        self.assertIn("حذف دائمی", purge_page_src)
        for pkey in (
            "data_purge_soft_delete",
            "data_purge_restore",
            "data_purge_permanent",
            "data_purge_audit_logs",
        ):
            self.assertIn(pkey, purge_page_src)

    def test_soft_delete_filters_across_public_seo_chatbot_and_media(self) -> None:
        seo_svc = (ROOT_DIR / "backend/apps/cms_settings/seo_service.py").read_text(encoding="utf-8")
        self.assertIn("is_deleted=False", seo_svc)

        chatbot_svc = (ROOT_DIR / "backend/apps/cms_settings/chatbot_services.py").read_text(encoding="utf-8")
        self.assertIn("is_deleted=False", chatbot_svc)

        purge_svc = (ROOT_DIR / "backend/apps/audit/data_purge_service.py").read_text(encoding="utf-8")
        self.assertIn("PERMANENT_CONFIRM_PHRASES", purge_svc)
        self.assertIn("UNIQUE_CONFLICT", purge_svc)
        self.assertIn("delete_storage_keys_strictly", purge_svc)
        self.assertIn("obj.allocated_codes.update(prefix_config=None)", purge_svc)

    def test_physical_media_deletion_and_cleanup_strict(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            k1 = MEDIA_STORAGE.generate_random_storage_key(
                property_id="prop-stage26",
                media_type="image",
                extension="jpg",
                variant="original",
            )
            k2 = MEDIA_STORAGE.generate_random_storage_key(
                property_id="prop-stage26",
                media_type="image",
                extension="webp",
                variant="optimized",
            )
            p1 = MEDIA_STORAGE.write_bytes_to_private_storage(k1, b"img-bytes-1", private_root=root)
            p2 = MEDIA_STORAGE.write_bytes_to_private_storage(k2, b"img-bytes-2", private_root=root)
            self.assertTrue(p1.exists())
            self.assertTrue(p2.exists())

            removed = MEDIA_STORAGE.delete_storage_keys_strictly([k1, k2], private_root=root)
            self.assertEqual(set(removed), {k1, k2})
            self.assertFalse(p1.exists())
            self.assertFalse(p2.exists())
            # Empty parent directories under root should also be cleaned up
            self.assertFalse((root / "properties" / "prop-stage26").exists())

            with self.assertRaises(MEDIA_STORAGE.PhysicalMediaDeletionError):
                MEDIA_STORAGE.delete_storage_keys_strictly(["../escape.jpg"], private_root=root)

    def test_optional_django_runtime_checks(self) -> None:
        try:
            import django  # noqa: F401
        except ImportError:
            return

        django.setup()
        from apps.accounts.models import AdminUser
        from apps.accounts.permissions import has_admin_action, has_admin_permission
        from apps.properties.services import VersionConflictError, check_expected_version

        prop_mock = SimpleNamespace(version=3)
        check_expected_version(prop_mock, 3)
        with self.assertRaises(VersionConflictError):
            check_expected_version(prop_mock, 2)

        sub_admin = AdminUser(
            username="sub_purge_viewer",
            role=AdminUser.Role.ADMIN,
            permissions=["data_purge"],
            granular_permissions={"actions": []},
            is_active=True,
        )
        self.assertTrue(has_admin_permission(sub_admin, "data_purge", "view"))
        self.assertFalse(has_admin_action(sub_admin, "permanent_purge_data"))


if __name__ == "__main__":
    unittest.main()
