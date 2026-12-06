"""Django APITestCase integration tests for Stage 8 favorites, compare, view deduplication, analytics, and CMS."""
from __future__ import annotations

from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser, CustomerUser
from apps.core.seed_service import seed_all_base_data
from apps.locations.models import City
from apps.properties.services import create_property


class Stage8FavoritesAnalyticsCmsIntegrationTests(APITestCase):
    def setUp(self) -> None:
        cache.clear()
        seed_all_base_data()
        self.admin = AdminUser(
            username="cms_analytics_admin", first_name="مدیر", last_name="محتوا", role="admin"
        )
        self.admin.set_password("StrongPass@1404")
        self.admin.save()
        admin_res = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "cms_analytics_admin", "password": "StrongPass@1404"},
            format="json",
        )
        self.admin_token = admin_res.data["access"]

        self.customer = CustomerUser(
            first_name="امید", last_name="کاربر", phone="09141112233", is_phone_verified=True
        )
        self.customer.set_password("Customer@1404")
        self.customer.save()
        cust_res = self.client.post(
            "/api/v1/auth/login/",
            {"phone": "09141112233", "password": "Customer@1404"},
            format="json",
        )
        self.customer_token = cust_res.data["access"]
        self.customer_refresh = cust_res.data["refresh"]

        self.city = City.objects.get(name="تبریز")
        self.props = [
            create_property(
                actor=self.admin,
                data={
                    "title": f"ملک نمونه {idx}",
                    "category": "apartment",
                    "deal_type": "sale",
                    "status": "active",
                    "is_featured": idx == 1,
                    "price": 5_000_000_000 + idx * 1_000_000_000,
                    "area": 100 + idx * 10,
                    "city_id": self.city.id,
                    "public_location_label": "تبریز، ولیعصر",
                },
            )
            for idx in range(1, 6)
        ]

    def test_favorites_require_auth_and_persist_across_relogin(self) -> None:
        p1 = self.props[0]
        # Guest access blocked (no guest favorites)
        self.assertEqual(self.client.get("/api/v1/favorites/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.post(f"/api/v1/favorites/{p1.id}/").status_code, status.HTTP_401_UNAUTHORIZED
        )

        # Admin JWT blocked from customer-only favorite endpoint
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(self.client.get("/api/v1/favorites/").status_code, status.HTTP_401_UNAUTHORIZED)

        # Customer adds favorite, logs out, logs back in -> favorite persists
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.customer_token}")
        add_res = self.client.post(f"/api/v1/favorites/{p1.id}/")
        self.assertEqual(add_res.status_code, status.HTTP_201_CREATED)
        self.client.post("/api/v1/auth/logout/", {"refresh": self.customer_refresh}, format="json")

        relogin = self.client.post(
            "/api/v1/auth/login/",
            {"phone": "09141112233", "password": "Customer@1404"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {relogin.data['access']}")
        fav_list = self.client.get("/api/v1/favorites/")
        self.assertEqual(fav_list.status_code, status.HTTP_200_OK)
        self.assertEqual(fav_list.data["count"], 1)
        self.assertEqual(fav_list.data["results"][0]["code"], p1.code)

    def test_compare_limit_and_view_deduplication_and_admin_analytics(self) -> None:
        self.client.credentials()
        # 5 properties rejected (max 4)
        too_many = self.client.post(
            "/api/v1/compare/",
            {"property_ids": [str(p.id) for p in self.props]},
            format="json",
        )
        self.assertEqual(too_many.status_code, status.HTTP_400_BAD_REQUEST)

        # 2 properties succeeds
        ok_cmp = self.client.post(
            "/api/v1/compare/",
            {"property_ids": [str(self.props[0].id), str(self.props[1].id)]},
            format="json",
        )
        self.assertEqual(ok_cmp.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_cmp.data["count"], 2)

        # Repeated view hits from same UA+IP count once per 24h
        p1 = self.props[0]
        self.client.get(f"/api/v1/properties/{p1.code}/", HTTP_USER_AGENT="BrowserA/1.0")
        self.client.get(f"/api/v1/properties/{p1.code}/", HTTP_USER_AGENT="BrowserA/1.0")
        self.client.post(f"/api/v1/properties/{p1.code}/view/", HTTP_USER_AGENT="BrowserA/1.0")
        p1.refresh_from_db()
        self.assertEqual(p1.views_count, 1)

        # Distinct visitor increments by 1
        self.client.get(f"/api/v1/properties/{p1.code}/", HTTP_USER_AGENT="BrowserB/2.0")
        p1.refresh_from_db()
        self.assertEqual(p1.views_count, 2)

        # Admin analytics overview & CSV export
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        ov = self.client.get("/api/v1/admin/analytics/overview/?days=30")
        self.assertEqual(ov.status_code, status.HTTP_200_OK)
        self.assertEqual(ov.data["totals"]["total_properties"], 5)
        self.assertEqual(ov.data["totals"]["total_views"], 2)

        csv_res = self.client.get("/api/v1/admin/analytics/export/?output=csv&days=30")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertNotIn("owner_phone", csv_res.content.decode("utf-8"))

    def test_cms_public_filters_only_approved_and_active_content(self) -> None:
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        # Create unapproved testimonial & inactive slide -> MUST NOT appear publicly
        t_res = self.client.post(
            "/api/v1/admin/cms/testimonials/",
            {"author_name": "مشتری تاییدنشده", "quote": "متن آزمایشی", "approved": False},
            format="json",
        )
        self.assertEqual(t_res.status_code, status.HTTP_201_CREATED)
        tid = t_res.data["id"]

        self.client.post(
            "/api/v1/admin/cms/slides/",
            {"title": "اسلاید غیرفعال", "is_active": False},
            format="json",
        )
        self.client.post(
            "/api/v1/admin/cms/slides/",
            {"title": "اسلاید فعال تبریز", "is_active": True},
            format="json",
        )

        self.client.credentials()
        home = self.client.get("/api/v1/cms/homepage/")
        self.assertEqual(home.status_code, status.HTTP_200_OK)
        self.assertEqual(home.data["sections_layout"][:2], ["properties", "categories_with_featured"])
        self.assertEqual(len(home.data["regular_properties"]), 5)
        self.assertEqual(home.data["featured_count"], 1)
        self.assertEqual(len(home.data["featured_properties"]), 1)
        self.assertTrue(all(item["is_featured"] for item in home.data["featured_properties"]))
        self.assertEqual(len(home.data["testimonials"]), 0)
        self.assertEqual(len(home.data["hero_slides"]), 1)
        self.assertEqual(home.data["hero_slides"][0]["title"], "اسلاید فعال تبریز")

        # Approve testimonial -> now visible publicly
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.client.patch(f"/api/v1/admin/cms/testimonials/{tid}/", {"approved": True}, format="json")
        self.client.credentials()
        pub_t = self.client.get("/api/v1/cms/testimonials/")
        self.assertEqual(len(pub_t.data), 1)

    def test_android_app_download_config_validation_and_tracking(self) -> None:
        self.client.credentials()
        initial = self.client.get("/api/v1/app/android/")
        self.assertEqual(initial.status_code, status.HTTP_200_OK)
        self.assertFalse(initial.data["direct"]["available"])
        self.assertFalse(initial.data["bazaar"]["available"])
        self.assertEqual(initial.data["direct"]["url"], "")
        self.assertEqual(initial.data["bazaar"]["url"], "")

        # Disabled/unconfigured redirect or track returns 404 / 400
        self.assertEqual(self.client.get("/api/v1/app/android/direct/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            self.client.post("/api/v1/app/android/track/", {"action": "direct_download"}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Unauthenticated admin update rejected
        self.assertEqual(
            self.client.put("/api/v1/admin/app/android/", {"version_name": "1.0.0"}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Admin rejects unsafe APK URL & non-Bazaar host
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        bad_apk = self.client.put(
            "/api/v1/admin/app/android/",
            {"direct_download_enabled": True, "apk_download_url": "http://insecure.ir/app.exe"},
            format="json",
        )
        self.assertEqual(bad_apk.status_code, status.HTTP_400_BAD_REQUEST)

        bad_bazaar = self.client.put(
            "/api/v1/admin/app/android/",
            {"bazaar_download_enabled": True, "bazaar_url": "https://evil.example/app"},
            format="json",
        )
        self.assertEqual(bad_bazaar.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin saves valid HTTPS .apk and cafebazaar.ir links
        ok_save = self.client.put(
            "/api/v1/admin/app/android/",
            {
                "version_name": "1.2.0",
                "version_code": 12,
                "file_size_label": "28 MB",
                "release_notes": "نسخه رسمی املاک کاشانه",
                "direct_download_enabled": True,
                "apk_download_url": "https://cdn.kashaneh.ir/releases/kashaneh-1.2.0.apk",
                "bazaar_download_enabled": True,
                "bazaar_url": "https://cafebazaar.ir/app/ir.kashaneh.app",
            },
            format="json",
        )
        self.assertEqual(ok_save.status_code, status.HTTP_200_OK)
        self.assertTrue(ok_save.data["direct"]["available"])
        self.assertTrue(ok_save.data["bazaar"]["available"])

        # Public track + redirect counters increment cleanly
        self.client.credentials()
        self.assertEqual(
            self.client.post("/api/v1/app/android/track/", {"action": "modal_open"}, format="json").status_code,
            status.HTTP_200_OK,
        )
        direct_redir = self.client.get("/api/v1/app/android/direct/")
        self.assertEqual(direct_redir.status_code, status.HTTP_302_FOUND)
        self.assertEqual(direct_redir["Location"], "https://cdn.kashaneh.ir/releases/kashaneh-1.2.0.apk")

        bazaar_redir = self.client.get("/api/v1/app/android/bazaar/")
        self.assertEqual(bazaar_redir.status_code, status.HTTP_302_FOUND)
        self.assertEqual(bazaar_redir["Location"], "https://cafebazaar.ir/app/ir.kashaneh.app")

        refetched = self.client.get("/api/v1/app/android/")
        self.assertEqual(refetched.data["stats"]["modal_open_count"], 1)
        self.assertEqual(refetched.data["stats"]["direct_download_clicks"], 1)
        self.assertEqual(refetched.data["stats"]["bazaar_redirect_clicks"], 1)

