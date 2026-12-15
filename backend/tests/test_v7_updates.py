"""Comprehensive tests for all 10 Kashaneh v7 upgrades (host unittest + Django APITestCase when Django is installed)."""
from __future__ import annotations

import ast
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
import zipfile
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.accounts import smsir as SMSIR  # noqa: E402
from apps.accounts.crypto import generate_numeric_otp, hash_otp_code, verify_otp_hash  # noqa: E402
from apps.properties import neshan_service as NESHAN  # noqa: E402

try:
    import django  # type: ignore

    django.setup()
    from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
    from django.test import TestCase  # noqa: E402
    from rest_framework.test import APIClient  # noqa: E402

    DJANGO_AVAILABLE = True
except Exception:  # pragma: no cover - host test runner without django package
    DJANGO_AVAILABLE = False


class V7UpgradesUnitAndContractTests(unittest.TestCase):
    def test_zero_zwnj_ast_and_dom_safety(self) -> None:
        py_files = [
            "backend/apps/properties/neshan_service.py",
            "backend/apps/properties/migrations/0008_add_ownership_document_type.py",
            "backend/apps/accounts/smsir.py",
            "backend/apps/accounts/sms.py",
            "backend/apps/cms_settings/site_content_views.py",
            "backend/apps/cms_settings/chatbot_services.py",
            "backend/apps/cms_settings/chatbot_views.py",
            "backend/apps/media_files/views.py",
            "backend/apps/media_files/urls.py",
            "backend/tests/test_v7_updates.py",
        ]
        for rel in py_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing python file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertIsNotNone(ast.parse(text), f"AST parse failed in {rel}")

        ts_files = [
            "server.ts",
            "server-sms.ts",
            "server-site-content.ts",
            "server-media-zip.ts",
            "server-chatbot-ads.ts",
            "src/types/kashaneh.ts",
            "src/services/kashanehApi.ts",
            "src/components/layout/MobileBottomNav.tsx",
            "src/components/layout/PublicLayout.tsx",
            "src/components/layout/Navbar.tsx",
            "src/components/layout/SocialBrandIcons.tsx",
            "src/components/property/FloatingSupportWidgets.tsx",
            "src/components/property/PropertySearchBar.tsx",
            "src/components/property/PropertyCard.tsx",
            "src/components/ui/JalaliDatePicker.tsx",
            "src/components/ui/FormControls.tsx",
            "src/components/ui/DualRangeSlider.tsx",
            "src/pages/public/HomePage.tsx",
            "src/pages/public/PropertiesPage.tsx",
            "src/pages/public/PropertyDetailPage.tsx",
            "src/pages/admin/AdminChatbotSettingsPage.tsx",
            "src/pages/admin/AdminAdTemplatesPage.tsx",
            "src/pages/admin/AdminSiteContentPage.tsx",
        ]
        for rel in ts_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing TS/TSX file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            if rel.startswith("src/"):
                self.assertNotIn("window.alert", text, f"Forbidden window.alert in {rel}")
                self.assertNotIn("window.confirm", text, f"Forbidden window.confirm in {rel}")
                self.assertNotIn("window.open", text, f"Forbidden window.open in {rel}")
                self.assertNotIn("dangerouslySetInnerHTML", text, f"Forbidden dangerouslySetInnerHTML in {rel}")

    def test_ownership_deed_option_present_in_backend_and_frontend(self) -> None:
        seed_src = (ROOT_DIR / "backend/apps/core/seed_service.py").read_text(encoding="utf-8")
        self.assertIn("مالکیت", seed_src)
        mig_src = (ROOT_DIR / "backend/apps/properties/migrations/0008_add_ownership_document_type.py").read_text(
            encoding="utf-8"
        )
        self.assertIn('"ownership"', mig_src)
        self.assertIn('"مالکیت"', mig_src)
        server_src = (ROOT_DIR / "server.ts").read_text(encoding="utf-8")
        self.assertIn("مالکیت", server_src)

    def test_neshan_v3_search_request_parsing_and_persian_errors(self) -> None:
        built = NESHAN.build_neshan_v3_search_url(term="ولیعصر", latitude=38.0792, longitude=46.2887)
        self.assertTrue(built.startswith("https://api.neshan.org/v3/search?"))
        parsed_q = urllib.parse.parse_qs(urllib.parse.urlparse(built).query)["q"][0]
        payload_q = json.loads(parsed_q)
        self.assertEqual(payload_q["term"], "ولیعصر")
        self.assertAlmostEqual(payload_q["center"]["latitude"], 38.0792, places=4)
        self.assertAlmostEqual(payload_q["center"]["longitude"], 46.2887, places=4)

        mock_resp = mock.MagicMock()
        mock_resp.read.return_value = json.dumps(
            {
                "count": 1,
                "items": [
                    {
                        "title": "فلکه همافر ولیعصر",
                        "address": "تبریز، ولیعصر",
                        "neighbourhood": "ولیعصر",
                        "region": "تبریز",
                        "type": "roundabout",
                        "category": "place",
                        "poiHash": "abc123",
                        "location": {"x": 46.3456, "y": 38.0612},
                    }
                ],
            }
        ).encode("utf-8")
        mock_cm = mock.MagicMock()
        mock_cm.__enter__.return_value = mock_resp
        mock_cm.__exit__.return_value = False

        captured: dict[str, object] = {}

        def fake_urlopen(req, timeout=8):
            captured["url"] = req.full_url
            captured["api_key"] = req.get_header("Api-key")
            captured["method"] = req.get_method()
            return mock_cm

        with mock.patch.object(NESHAN, "_resolve_server_neshan_key", return_value="service.test-key"):
            with mock.patch("urllib.request.urlopen", side_effect=fake_urlopen):
                res = NESHAN.search_neshan_places_v3(term="ولیعصر", lat=38.07, lng=46.29)

        self.assertEqual(captured["method"], "GET")
        self.assertEqual(captured["api_key"], "service.test-key")
        self.assertTrue(str(captured["url"]).startswith("https://api.neshan.org/v3/search?q="))
        self.assertEqual(res["count"], 1)
        self.assertEqual(res["items"][0]["lat"], 38.0612)
        self.assertEqual(res["items"][0]["lng"], 46.3456)

        with mock.patch.object(NESHAN, "_resolve_server_neshan_key", return_value="service.test-key"):
            err_482 = urllib.error.HTTPError("https://api.neshan.org/v3/search", 482, "Too Many", {}, None)
            with mock.patch("urllib.request.urlopen", side_effect=err_482):
                with self.assertRaises(NESHAN.NeshanUpstreamError) as ctx:
                    NESHAN.search_neshan_places_v3(term="ولیعصر")
                self.assertIn("سقف مجاز", str(ctx.exception))

        self.assertIn("معتبر نیست", NESHAN.map_neshan_status_error(480))

    def test_smsir_client_verify_header_sandbox_and_otp_hash(self) -> None:
        code = generate_numeric_otp(5)
        self.assertEqual(len(code), 5)
        self.assertTrue(code.isdigit())
        digest = hash_otp_code("09141234567", "login", code, "secret-pepper-for-test")
        self.assertTrue(verify_otp_hash("09141234567", "login", code, digest, "secret-pepper-for-test"))
        self.assertFalse(verify_otp_hash("09141234567", "login", "00000", digest, "secret-pepper-for-test"))

        mock_resp = mock.MagicMock()
        mock_resp.status = 200
        mock_resp.read.return_value = json.dumps(
            {"status": 1, "message": "موفق", "data": {"messageId": 987654}}
        ).encode("utf-8")
        mock_cm = mock.MagicMock()
        mock_cm.__enter__.return_value = mock_resp
        mock_cm.__exit__.return_value = False

        sent: dict[str, object] = {}

        def fake_urlopen(req, timeout=10):
            sent["url"] = req.full_url
            sent["method"] = req.get_method()
            sent["x_api_key"] = req.get_header("X-api-key")
            sent["body"] = json.loads(req.data.decode("utf-8"))
            return mock_cm

        client = SMSIR.SmsIrClient(api_key="real-smsir-key-1234")
        with mock.patch("urllib.request.urlopen", side_effect=fake_urlopen):
            res = client.send_verify(
                mobile="09141234567",
                template_id=100000,
                parameter_name="Code",
                value=code,
            )

        self.assertTrue(res.ok)
        self.assertEqual(res.message_id, "987654")
        self.assertEqual(sent["url"], "https://api.sms.ir/v1/send/verify")
        self.assertEqual(sent["method"], "POST")
        self.assertEqual(sent["x_api_key"], "real-smsir-key-1234")
        self.assertEqual(
            sent["body"],
            {
                "mobile": "09141234567",
                "templateId": 100000,
                "parameters": [{"name": "Code", "value": code}],
            },
        )
        self.assertIn("سندباکس", SMSIR.map_smsir_error(122))
        self.assertIn("تایید نشده", SMSIR.map_smsir_error(112))

    def test_frontend_portal_datepicker_price_words_rubika_logo_and_mobile_ui(self) -> None:
        dp_src = (ROOT_DIR / "src/components/ui/JalaliDatePicker.tsx").read_text(encoding="utf-8")
        self.assertIn("createPortal", dp_src)
        self.assertIn("document.body", dp_src)
        self.assertIn("zIndex: 9999", dp_src)

        price_src = (ROOT_DIR / "src/components/ui/FormControls.tsx").read_text(encoding="utf-8")
        self.assertIn("numberToPersianWords", price_src)
        self.assertIn("formatCommaSeparatedDigits", price_src)
        slider_src = (ROOT_DIR / "src/components/ui/DualRangeSlider.tsx").read_text(encoding="utf-8")
        self.assertIn("numberToPersianWords", slider_src)

        logo_path = ROOT_DIR / "public/assets/rubika-logo.png"
        self.assertTrue(logo_path.exists())
        self.assertGreater(logo_path.stat().st_size, 1024)
        brand_src = (ROOT_DIR / "src/components/layout/SocialBrandIcons.tsx").read_text(encoding="utf-8")
        self.assertIn("/assets/rubika-logo.png", brand_src)

        layout_src = (ROOT_DIR / "src/components/layout/PublicLayout.tsx").read_text(encoding="utf-8")
        self.assertIn("MobileBottomNav", layout_src)
        detail_src = (ROOT_DIR / "src/pages/public/PropertyDetailPage.tsx").read_text(encoding="utf-8")
        self.assertIn("bottom-14", detail_src)

        zip_server_src = (ROOT_DIR / "server-media-zip.ts").read_text(encoding="utf-8")
        self.assertIn("resolveContainedFile", zip_server_src)
        self.assertIn("0x0800", zip_server_src)


if DJANGO_AVAILABLE:

    class V7DjangoIntegrationTests(TestCase):
        def test_django_site_content_sanitization_and_public_sync(self) -> None:
            from apps.cms_settings.site_content_views import sanitize_rich_content

            dirty = '<p>سلام</p><script>alert(1)</script><a href="javascript:alert(2)" onclick="hack()">لینک</a><a href="https://kashaneh.ir">کاشانه</a>'
            cleaned = sanitize_rich_content(dirty)
            self.assertNotIn("<script>", cleaned)
            self.assertNotIn("javascript:", cleaned)
            self.assertNotIn("onclick", cleaned)
            self.assertIn("<p>سلام</p>", cleaned)
            self.assertIn('href="https://kashaneh.ir"', cleaned)

            client = APIClient()
            resp = client.get("/api/v1/content/public/")
            self.assertEqual(resp.status_code, 200)
            data = resp.json()
            self.assertIn("faqs", data)
            self.assertIn("privacy", data)
            self.assertIn("terms", data)

        def test_django_ad_polisher_numeric_guardrail_fallback(self) -> None:
            from apps.cms_settings.chatbot_services import (
                get_or_init_chatbot_settings,
                polish_ad_text_with_chatbot,
            )

            cfg = get_or_init_chatbot_settings()
            cfg.api_base_url = "https://api.openai.com/v1"
            cfg.model_name = "gpt-4o-mini"
            cfg.save()

            raw_ad = "کد ملک: APT-2026\nمتراژ: ۱۴۵ متر\nقیمت: ۸,۵۰۰,۰۰۰,۰۰۰ تومان"
            with mock.patch(
                "apps.cms_settings.chatbot_services.resolve_chatbot_api_key",
                return_value="sk-test-1234",
            ):
                # LLM corrupts the price -> strict guardrail must activate structured fallback
                with mock.patch(
                    "apps.cms_settings.chatbot_services._dispatch_provider_call",
                    return_value=("کد ملک: APT-2026\nمتراژ: ۱۴۵ متر\nقیمت: ۱,۰۰۰ تومان", 20, 50, None),
                ):
                    res = polish_ad_text_with_chatbot(
                        raw_text=raw_ad,
                        actor_label="admin",
                        property_code="APT-2026",
                    )
            self.assertFalse(res["used_ai_model"])
            self.assertEqual(res["mode"], "structured_fallback")
            self.assertIn("۸,۵۰۰,۰۰۰,۰۰۰", str(res["polished_text"]))
            self.assertIn("APT-2026", str(res["polished_text"]))

        def test_django_property_media_zip_strict_scoping(self) -> None:
            from django.conf import settings

            from apps.accounts.models import AdminUser
            from apps.locations.models import City, Province
            from apps.media_files.models import PropertyMedia
            from apps.properties.models import Property, PropertyCategory

            admin = AdminUser.objects.create(
                username="zip_admin",
                first_name="مدیر",
                last_name="تست",
                role=AdminUser.Role.SUPER_ADMIN,
                is_active=True,
            )
            prov = Province.objects.create(name="آذربایجان شرقی", slug="east-azerbaijan")
            city = City.objects.create(province=prov, name="تبریز", slug="tabriz")
            cat = PropertyCategory.objects.create(title_fa="آپارتمان", slug="apartment")

            prop_a = Property.objects.create(
                code="APT-9001",
                prefix="APT",
                slug="apt-9001",
                title="ملک اول",
                category=cat,
                deal_type="sale",
                city=city,
                public_location_label="تبریز - ولیعصر",
                price=5000000000,
                area=120,
            )
            prop_b = Property.objects.create(
                code="APT-9002",
                prefix="APT",
                slug="apt-9002",
                title="ملک دوم",
                category=cat,
                deal_type="sale",
                city=city,
                public_location_label="تبریز - آبرسان",
                price=6000000000,
                area=130,
            )

            with tempfile.TemporaryDirectory() as tmp_media:
                with mock.patch.object(settings, "PRIVATE_MEDIA_ROOT", tmp_media):
                    (Path(tmp_media) / "a.jpg").write_bytes(b"IMG-A")
                    (Path(tmp_media) / "b.jpg").write_bytes(b"IMG-B")
                    PropertyMedia.objects.create(
                        property=prop_a,
                        title="photo-a",
                        media_type="image",
                        storage_key="a.jpg",
                        mime_type="image/jpeg",
                    )
                    PropertyMedia.objects.create(
                        property=prop_b,
                        title="photo-b",
                        media_type="image",
                        storage_key="b.jpg",
                        mime_type="image/jpeg",
                    )
                    PropertyMedia.objects.create(
                        property=prop_a,
                        title="deleted-a",
                        media_type="image",
                        storage_key="b.jpg",
                        mime_type="image/jpeg",
                        is_deleted=True,
                    )

                    client = APIClient()
                    client.force_authenticate(user=type("P", (), {"is_authenticated": True, "account": admin})())
                    resp = client.get(f"/api/v1/admin/properties/{prop_a.id}/media-zip/")
                    self.assertEqual(resp.status_code, 200)
                    self.assertEqual(resp["Content-Type"], "application/zip")

                    zf = zipfile.ZipFile(io.BytesIO(resp.content))
                    names = zf.namelist()
                    self.assertEqual(len(names), 1)
                    self.assertEqual(zf.read(names[0]), b"IMG-A")


if __name__ == "__main__":
    unittest.main()
