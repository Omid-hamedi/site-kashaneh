"""Stage 31 verification tests for Ad copy placement, AdminLogin UI, Confidential Map, and Secure Sharing."""
from __future__ import annotations

import pathlib
import py_compile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]


def read_text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


class Stage31ConfidentialMapAndUiTests(unittest.TestCase):
    def test_zero_zwnj_in_touched_files(self) -> None:
        files = [
            "src/pages/admin/AdminAdTemplatesPage.tsx",
            "src/pages/admin/AdminLoginPage.tsx",
            "src/components/property/InteractiveLocationMap.tsx",
            "src/pages/admin/AdminConfidentialPage.tsx",
            "src/pages/shared/SharedConfidentialMapPage.tsx",
            "src/App.tsx",
            "src/types/kashaneh.ts",
            "src/services/kashanehApi.ts",
            "server-properties.ts",
            "server.ts",
            "backend/apps/properties/models.py",
            "backend/apps/properties/migrations/0010_confidential_map_and_share_links.py",
            "backend/apps/properties/serializers.py",
            "backend/apps/properties/services.py",
            "backend/apps/properties/views.py",
            "backend/apps/properties/urls.py",
        ]
        for rel in files:
            content = read_text(rel)
            self.assertNotIn("\u200c", content, f"Found forbidden ZWNJ in {rel}")

    def test_python_files_compile_cleanly(self) -> None:
        py_files = [
            "backend/apps/properties/models.py",
            "backend/apps/properties/migrations/0010_confidential_map_and_share_links.py",
            "backend/apps/properties/serializers.py",
            "backend/apps/properties/services.py",
            "backend/apps/properties/views.py",
            "backend/apps/properties/urls.py",
        ]
        for rel in py_files:
            py_compile.compile(str(ROOT / rel), doraise=True)

    def test_copy_button_moved_inside_preview_container(self) -> None:
        tpl = read_text("src/pages/admin/AdminAdTemplatesPage.tsx")
        header_idx = tpl.index('title="پیش نمایش زنده خروجی نهایی آگهی"')
        preview_box_idx = tpl.index('<pre className="max-h-72 overflow-y-auto')
        copy_btn_idx = tpl.index("onClick={() => void handleCopyPreview()}")
        main_box_start = tpl.index(
            '<div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">'
        )
        self.assertGreater(copy_btn_idx, main_box_start)
        self.assertLess(copy_btn_idx, preview_box_idx)
        self.assertGreater(main_box_start, header_idx)

    def test_admin_login_username_password_and_demo_credentials_removed(self) -> None:
        login_src = read_text("src/pages/admin/AdminLoginPage.tsx")
        self.assertNotIn("admin-username", login_src)
        self.assertNotIn("admin-password", login_src)
        self.assertNotIn("حساب آزمایشی", login_src)
        self.assertNotIn("Kashaneh@1404", login_src)
        self.assertIn("canAccessAdmin", login_src)

    def test_lockable_map_and_confidential_dossier_controls(self) -> None:
        map_src = read_text("src/components/property/InteractiveLocationMap.tsx")
        self.assertIn("locked = false", map_src)
        self.assertIn("lockedRef", map_src)
        self.assertIn("dragging: !lockedRef.current", map_src)
        self.assertIn("scrollWheelZoom: !lockedRef.current", map_src)
        self.assertIn("نمای ثابت · نقشه قفل است", map_src)

        conf_src = read_text("src/pages/admin/AdminConfidentialPage.tsx")
        self.assertIn("ویرایش نقشه", conf_src)
        self.assertIn("ذخیره تغییرات", conf_src)
        self.assertIn("اشتراک گذاری نقشه", conf_src)
        self.assertIn("locked={!isMapEditing}", conf_src)
        self.assertIn("getAdminConfidentialMap", conf_src)
        self.assertIn("saveAdminConfidentialMap", conf_src)
        self.assertIn("createConfidentialMapShare", conf_src)

        app_src = read_text("src/App.tsx")
        self.assertIn("/shared/confidential-map/:token", app_src)

    def test_backend_security_and_scoping_invariants(self) -> None:
        server_src = read_text("server.ts")
        self.assertIn("/api/v1/admin/properties/:id/confidential-map/", server_src)
        self.assertIn("/api/v1/admin/properties/:id/confidential-map/shares/", server_src)
        self.assertIn("/api/v1/admin/confidential-map-shares/:shareId/", server_src)
        self.assertIn("/api/v1/shared-confidential-map/:token/", server_src)
        self.assertIn("/api/v1/shared-confidential-map/:token/verify/", server_src)
        self.assertIn("timingSafeEqual", server_src)
        self.assertIn("NEVER exposes ownerName, ownerPhone", server_src)

        dj_services = read_text("backend/apps/properties/services.py")
        self.assertIn("ConfidentialMapShareLink", dj_services)
        self.assertIn("make_password", dj_services)
        self.assertIn("NEVER includes owner_name, owner_phone", dj_services)


if __name__ == "__main__":
    unittest.main()
