"""Django APITestCase integration tests for Stage 6 search, dynamic ranges, cache invalidation, and locations."""
from __future__ import annotations

from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.core.seed_service import seed_all_base_data
from apps.locations.models import City, District, Province
from apps.media_files.models import PropertyMedia
from apps.properties.models import Property
from apps.properties.services import change_property_status, create_property, update_property_price_only


class Stage6SearchLocationsIntegrationTests(APITestCase):
    def setUp(self) -> None:
        cache.clear()
        seed_all_base_data()
        self.admin = AdminUser(username="search_admin", first_name="مدیر", last_name="جستجو", role="admin")
        self.admin.set_password("StrongPass@1404")
        self.admin.save()

        self.province = Province.objects.get(name="آذربایجان شرقی")
        self.tabriz = City.objects.get(name="تبریز")
        self.maragheh = City.objects.create(
            province=self.province, name="مراغه", slug="maragheh", is_default=False, is_active=True
        )
        other_prov = Province.objects.create(name="استان دیگر", slug="other-province", is_active=True)
        self.outside_city = City.objects.create(
            province=other_prov, name="شهر خارج استان", slug="outside-city", is_active=True
        )

        self.valiasr = District.objects.create(
            city=self.tabriz, name="ولیعصر", slug="valiasr", is_featured=True, is_active=True
        )
        self.elgoli = District.objects.create(
            city=self.tabriz, name="ائل گلی", slug="elgoli", is_featured=True, is_active=True
        )
        self.maragheh_center = District.objects.create(
            city=self.maragheh, name="مرکز شهر", slug="maragheh-center", is_featured=False, is_active=True
        )

        # Property 1: Active featured apartment sale with photos, elevator, 3 bedrooms, single_deed
        self.p_apt_sale = create_property(
            actor=self.admin,
            data={
                "title": "آپارتمان لوکس ولیعصر",
                "category": "apartment",
                "deal_type": "sale",
                "status": "active",
                "is_featured": True,
                "price": 12_000_000_000,
                "area": 150,
                "city_id": self.tabriz.id,
                "district_id": self.valiasr.id,
                "public_location_label": "تبریز، ولیعصر",
                "dynamic_fields": {
                    "bedrooms": 3,
                    "floor": 4,
                    "year_built": 1402,
                    "has_elevator": True,
                    "has_balcony": True,
                    "parking_count": 1,
                    "document_type": "single_deed",
                },
            },
        )
        PropertyMedia.objects.create(
            property=self.p_apt_sale,
            media_type=PropertyMedia.MediaType.IMAGE,
            storage_key="properties/sample/main.jpg",
            mime_type="image/jpeg",
            is_primary=True,
        )

        # Property 2: Active non-featured apartment rent
        self.p_apt_rent = create_property(
            actor=self.admin,
            data={
                "title": "آپارتمان اجاره ائل گلی",
                "category": "apartment",
                "deal_type": "rent",
                "status": "active",
                "is_featured": False,
                "deposit": 500_000_000,
                "monthly_rent": 25_000_000,
                "area": 110,
                "city_id": self.tabriz.id,
                "district_id": self.elgoli.id,
                "public_location_label": "تبریز، ائل گلی",
                "dynamic_fields": {
                    "bedrooms": 2,
                    "floor": 2,
                    "year_built": 1398,
                    "has_elevator": False,
                    "document_type": "contract",
                },
            },
        )

        # Property 3: Active land sale in Maragheh
        self.p_land = create_property(
            actor=self.admin,
            data={
                "title": "زمین مرکز مراغه",
                "category": "land",
                "deal_type": "sale",
                "status": "active",
                "is_featured": False,
                "price": 4_000_000_000,
                "land_area": 420,
                "city_id": self.maragheh.id,
                "district_id": self.maragheh_center.id,
                "public_location_label": "مراغه، مرکز شهر",
                "dynamic_fields": {"document_type": "single_deed"},
            },
        )

        # Inactive & outside-province listings must never appear in public endpoints
        self.p_inactive = create_property(
            actor=self.admin,
            data={
                "title": "آپارتمان غیرفعال",
                "category": "apartment",
                "deal_type": "sale",
                "status": "inactive",
                "price": 50_000_000_000,
                "area": 300,
                "city_id": self.tabriz.id,
                "district_id": self.valiasr.id,
                "public_location_label": "تبریز، ولیعصر",
            },
        )
        create_property(
            actor=self.admin,
            data={
                "title": "آگهی خارج از استان",
                "category": "apartment",
                "deal_type": "sale",
                "status": "active",
                "price": 9_000_000_000,
                "area": 120,
                "city_id": self.outside_city.id,
                "public_location_label": "شهر دیگر",
            },
        )

    def test_combined_filters_sorting_and_pagination(self) -> None:
        res = self.client.get(
            "/api/v1/properties/",
            {
                "category": "apartment",
                "city": "تبریز",
                "district": "ولیعصر",
                "bedrooms": "3",
                "facilities": "has_elevator,parking_count",
                "document_type": "single_deed",
                "has_photos": "true",
                "min_area": "100",
                "max_area": "200",
                "ordering": "price_desc",
                "page_size": "5",
            },
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["page"], 1)
        self.assertEqual(res.data["pageSize"], 5)
        self.assertEqual(res.data["results"][0]["code"], self.p_apt_sale.code)

        # Sorting price_asc across all active East Azerbaijan properties
        sorted_res = self.client.get("/api/v1/properties/", {"ordering": "price_asc"})
        self.assertEqual(sorted_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sorted_res.data["count"], 3)
        codes = [item["code"] for item in sorted_res.data["results"]]
        self.assertEqual(codes[0], self.p_apt_rent.code)

    def test_invalid_filter_combinations_return_400(self) -> None:
        self.assertEqual(
            self.client.get("/api/v1/properties/", {"category": "land", "deal_type": "presale"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get("/api/v1/properties/", {"category": "land", "bedrooms": "2"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get("/api/v1/properties/", {"category": "land", "facilities": "has_elevator"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get("/api/v1/properties/", {"deal_type": "mortgage", "min_rent": "5000000"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get("/api/v1/properties/filter-ranges/", {"category": "land", "deal_type": "rent"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_separate_featured_and_public_publishing_rules(self) -> None:
        pub_all = self.client.get("/api/v1/properties/")
        self.assertEqual(pub_all.data["count"], 3)
        non_featured_only = self.client.get("/api/v1/properties/", {"is_featured": "false"})
        self.assertEqual(non_featured_only.status_code, status.HTTP_200_OK)
        self.assertEqual(non_featured_only.data["count"], 2)
        self.assertTrue(all(not item["is_featured"] for item in non_featured_only.data["results"]))

        featured_only = self.client.get("/api/v1/properties/featured/", {"is_featured": "false"})
        self.assertEqual(featured_only.status_code, status.HTTP_200_OK)
        self.assertEqual(featured_only.data["count"], 1)
        self.assertEqual(featured_only.data["results"][0]["code"], self.p_apt_sale.code)

        cats_res = self.client.get("/api/v1/categories/")
        self.assertEqual(cats_res.status_code, status.HTTP_200_OK)
        apt_cat = next(c for c in cats_res.data if c["slug"] == "apartment")
        self.assertEqual(apt_cat["route_path"], "/properties/category/apartment")
        self.assertEqual(apt_cat["count"], 2)

    def test_dynamic_filter_ranges_and_cache_invalidation(self) -> None:
        r1 = self.client.get("/api/v1/properties/filter-ranges/")
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        apt_sale_range = r1.data["price_ranges_by_category_deal"]["apartment"]["sale"]
        # Excludes inactive 50B and outside-province 9B!
        self.assertEqual(apt_sale_range["min_price"], 12_000_000_000)
        self.assertEqual(apt_sale_range["max_price"], 12_000_000_000)
        apt_rent_range = r1.data["price_ranges_by_category_deal"]["apartment"]["rent"]
        self.assertEqual(apt_rent_range["min_rent"], 25_000_000)
        self.assertEqual(r1.data["area_ranges_by_category"]["land"]["max_area"], 420)

        # Update price & verify cache invalidation updates dynamic range immediately
        update_property_price_only(prop=self.p_apt_sale, actor=self.admin, price=15_500_000_000)
        r2 = self.client.get("/api/v1/properties/filter-ranges/")
        self.assertEqual(
            r2.data["price_ranges_by_category_deal"]["apartment"]["sale"]["max_price"],
            15_500_000_000,
        )

        # Moving listing to pending_deletion removes it from range & public locations cache
        change_property_status(
            prop=self.p_land, new_status=Property.Status.PENDING_DELETION, actor=self.admin
        )
        r3 = self.client.get("/api/v1/properties/filter-ranges/")
        self.assertIsNone(r3.data["area_ranges_by_category"]["land"]["max_area"])

    def test_locations_available_strictly_real_east_azerbaijan_data(self) -> None:
        loc_res = self.client.get("/api/v1/locations/available/")
        self.assertEqual(loc_res.status_code, status.HTTP_200_OK)
        self.assertEqual(loc_res.data["province"], "آذربایجان شرقی")
        self.assertEqual(loc_res.data["default_city"], "تبریز")
        self.assertEqual(loc_res.data["cities"][0], "تبریز")
        self.assertIn("مراغه", loc_res.data["cities"])
        self.assertNotIn("شهر خارج استان", loc_res.data["cities"])
        self.assertIn("ولیعصر", loc_res.data["districts_by_city"]["تبریز"])
