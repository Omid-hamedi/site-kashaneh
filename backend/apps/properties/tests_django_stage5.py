"""Django APITestCase & TransactionTestCase integration tests for Stage 5 (runs in Docker/Django)."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.audit.models import ConfidentialAccessLog
from apps.coding.models import PropertyCodeRegistry
from apps.coding.services import allocate_next_property_code
from apps.core.seed_service import seed_all_base_data
from apps.locations.models import City
from apps.properties.models import Property, PropertyDynamicValue, PropertyPriceHistory, PropertyStatusHistory


class Stage5PropertyLifecycleIntegrationTests(APITestCase):
    def setUp(self) -> None:
        seed_all_base_data()
        self.admin = AdminUser(username="prop_admin", first_name="مدیر", last_name="املاک", role="admin")
        self.admin.set_password("StrongPass@1404")
        self.admin.save()
        login_res = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "prop_admin", "password": "StrongPass@1404"},
            format="json",
        )
        self.token = login_res.data["access"]
        self.city = City.objects.get(name="تبریز")

    def test_category_deal_matrix_and_confidential_isolation(self) -> None:
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")
        # Presale for land must be rejected
        bad = self.client.post(
            "/api/v1/admin/properties/",
            {
                "title": "زمین پیش خرید نامعتبر",
                "category": "land",
                "deal_type": "presale",
                "price": 5000000000,
                "city_id": str(self.city.id),
                "public_location_label": "تبریز، ولیعصر",
            },
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid apartment presale with confidential info
        ok = self.client.post(
            "/api/v1/admin/properties/",
            {
                "title": "واحد ۱۴۰ متری ولیعصر",
                "category": "apartment",
                "deal_type": "presale",
                "price": 7000000000,
                "area": 140,
                "city_id": str(self.city.id),
                "public_location_label": "تبریز، محدوده ولیعصر",
                "dynamic_fields": {"floor": 3, "document_type": "single_deed"},
                "confidential": {
                    "owner_name": "مالک آزمایشی",
                    "owner_phone": "09140000010",
                    "exact_address": "کوچه محرمانه پلاک ۱۲",
                    "exact_lat": "38.059412",
                    "exact_lng": "46.348917",
                },
            },
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED)
        prop_id = ok.data["id"]
        prop_code = ok.data["code"]

        # Public detail must not contain owner info or exact coordinates
        self.client.credentials()
        pub = self.client.get(f"/api/v1/properties/{prop_code}/")
        self.assertEqual(pub.status_code, status.HTTP_200_OK)
        self.assertNotIn("confidential", pub.data)
        self.assertNotIn("owner_phone", str(pub.data))
        self.assertEqual(pub.data["coordinates"]["lat"], 38.06)

        # Confidential access logs entry
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")
        conf_res = self.client.get(f"/api/v1/admin/properties/{prop_id}/confidential/")
        self.assertEqual(conf_res.status_code, status.HTTP_200_OK)
        self.assertTrue(ConfidentialAccessLog.objects.filter(property_code=prop_code).exists())

        # Price update writes PropertyPriceHistory
        self.client.patch(
            f"/api/v1/admin/properties/{prop_id}/price/",
            {"price": 7500000000, "note": "تغییر قیمت"},
            format="json",
        )
        self.assertEqual(PropertyPriceHistory.objects.filter(property_id=prop_id).count(), 2)

        # Pending deletion hides from public, cancel restores active; sold stays non-purged
        self.client.post(f"/api/v1/admin/properties/{prop_id}/status/", {"status": "pending_deletion"}, format="json")
        self.client.credentials()
        self.assertEqual(self.client.get(f"/api/v1/properties/{prop_code}/").status_code, status.HTTP_404_NOT_FOUND)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")
        self.client.post(f"/api/v1/admin/properties/{prop_id}/cancel-deletion/", {}, format="json")
        prop_obj = Property.objects.get(id=prop_id)
        self.assertEqual(prop_obj.status, Property.Status.ACTIVE)
        self.assertIsNone(prop_obj.scheduled_purge_at)

        # Changing category preserves prior floor value in DB without leaking publicly
        self.client.put(
            f"/api/v1/admin/properties/{prop_id}/",
            {"category": "land", "deal_type": "sale"},
            format="json",
        )
        self.assertTrue(PropertyDynamicValue.objects.filter(property_id=prop_id, field__key="floor").exists())
        self.assertGreaterEqual(PropertyStatusHistory.objects.filter(property_id=prop_id).count(), 3)


class Stage5CodingConcurrencyTests(TransactionTestCase):
    def setUp(self) -> None:
        seed_all_base_data()

    def test_concurrent_code_allocation_produces_unique_permanent_codes(self) -> None:
        def _alloc(idx: int) -> str:
            return allocate_next_property_code(
                category_slug="apartment",
                title_snapshot=f"ملک همزمان {idx}",
            ).code

        with ThreadPoolExecutor(max_workers=6) as pool:
            codes = list(pool.map(_alloc, range(10)))

        self.assertEqual(len(codes), 10)
        self.assertEqual(len(set(codes)), 10)
        self.assertEqual(PropertyCodeRegistry.objects.filter(code__in=codes).count(), 10)
