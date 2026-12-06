"""Django integration tests for Stage 7 media upload, protection, physical purge, and Celery tasks."""
from __future__ import annotations

import io
import shutil
import tempfile
from datetime import timedelta
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.bots.models import PublicationJob
from apps.coding.models import PropertyCodeRegistry
from apps.core.seed_service import seed_all_base_data
from apps.locations.models import City
from apps.media_files.models import PropertyMedia
from apps.media_files.storage import PhysicalMediaDeletionError, resolve_private_media_path
from apps.properties.models import Property
from apps.properties.services import cancel_pending_deletion, change_property_status, create_property
from apps.properties.tasks import purge_expired_pending_deletions


def _make_test_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(15, 45, 90))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


class Stage7MediaAndPurgeIntegrationTests(APITestCase):
    def setUp(self) -> None:
        self.media_tmpdir = tempfile.mkdtemp(prefix="kashaneh_test_media_")
        self.override = override_settings(PRIVATE_MEDIA_ROOT=self.media_tmpdir)
        self.override.enable()

        seed_all_base_data()
        self.admin = AdminUser(
            username="media_admin", first_name="مدیر", last_name="رسانه", role="super_admin"
        )
        self.admin.set_password("StrongPass@1404")
        self.admin.save()

        res = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "media_admin", "password": "StrongPass@1404"},
            format="json",
        )
        self.token = res.data["access"]
        self.city = City.objects.get(name="تبریز")

        self.prop = create_property(
            actor=self.admin,
            data={
                "title": "آپارتمان آزمایشی رسانه",
                "category": "apartment",
                "deal_type": "sale",
                "status": "active",
                "price": 8_000_000_000,
                "area": 120,
                "city_id": self.city.id,
                "public_location_label": "تبریز، ولیعصر",
            },
        )

    def tearDown(self) -> None:
        self.override.disable()
        shutil.rmtree(self.media_tmpdir, ignore_errors=True)

    def test_upload_protect_non_public_and_physical_delete(self) -> None:
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")
        jpeg = _make_test_jpeg_bytes()
        upload_res = self.client.post(
            f"/api/v1/admin/properties/{self.prop.id}/media/",
            {"file": SimpleUploadedFile("../../evil.jpg", jpeg, content_type="image/jpeg")},
            format="multipart",
        )
        self.assertEqual(upload_res.status_code, status.HTTP_201_CREATED)
        media_id = upload_res.data["id"]
        media_obj = PropertyMedia.objects.get(id=media_id)
        self.assertNotIn("evil", media_obj.storage_key)
        self.assertTrue(resolve_private_media_path(media_obj.storage_key).exists())
        self.assertTrue(resolve_private_media_path(media_obj.optimized_key).exists())
        self.assertTrue(resolve_private_media_path(media_obj.thumbnail_key).exists())

        # Active property media is readable publicly
        self.client.credentials()
        pub_file = self.client.get(f"/api/v1/media/{media_id}/file/?variant=thumbnail")
        self.assertEqual(pub_file.status_code, status.HTTP_200_OK)

        # Inactive property media MUST be blocked publicly and allowed for admin
        change_property_status(prop=self.prop, new_status=Property.Status.INACTIVE, actor=self.admin)
        self.assertEqual(
            self.client.get(f"/api/v1/media/{media_id}/file/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")
        self.assertEqual(
            self.client.get(f"/api/v1/media/{media_id}/file/").status_code,
            status.HTTP_200_OK,
        )

        # Pending deletion queues bot post & sets 24h schedule, cancel restores cleanly
        PublicationJob.objects.create(
            property=self.prop,
            property_code_snapshot=self.prop.code,
            property_title_snapshot=self.prop.title,
            platform="telegram",
            destination="@kashaneh_test",
            external_message_id="999",
            status=PublicationJob.Status.SUCCESS,
            is_active_post=True,
        )
        change_property_status(
            prop=self.prop, new_status=Property.Status.PENDING_DELETION, actor=self.admin
        )
        job = PublicationJob.objects.get(property=self.prop)
        self.assertEqual(job.status, PublicationJob.Status.PENDING_DELETE)
        self.assertFalse(job.is_active_post)

        # Cancel restores active and skips purge
        cancel_pending_deletion(prop=self.prop, actor=self.admin)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.status, Property.Status.ACTIVE)
        self.assertIsNone(self.prop.scheduled_purge_at)

        # Sold property MUST NEVER be auto-purged
        sold_prop = create_property(
            actor=self.admin,
            data={
                "title": "آپارتمان فروخته شده",
                "category": "apartment",
                "deal_type": "sale",
                "status": "sold",
                "price": 6_000_000_000,
                "area": 100,
                "city_id": self.city.id,
                "public_location_label": "تبریز، ائل گلی",
            },
        )

        # Re-enter pending_deletion and expire timer -> Celery task physically purges files & row
        change_property_status(
            prop=self.prop, new_status=Property.Status.PENDING_DELETION, actor=self.admin
        )
        Property.objects.filter(id=self.prop.id).update(
            scheduled_purge_at=timezone.now() - timedelta(minutes=2)
        )

        # Simulated physical deletion failure rolls back DB delete cleanly
        with mock.patch(
            "apps.properties.deletion_service.delete_storage_keys_strictly",
            side_effect=PhysicalMediaDeletionError("disk locked"),
        ):
            fail_res = purge_expired_pending_deletions()
            self.assertEqual(fail_res["failed"], 1)
            self.assertTrue(Property.objects.filter(id=self.prop.id).exists())

        # Real execution removes Property, PropertyMedia, AND files on disk while keeping CodeRegistry
        code_keep = self.prop.code
        ok_res = purge_expired_pending_deletions()
        self.assertEqual(ok_res["purged"], 1)
        self.assertFalse(Property.objects.filter(id=self.prop.id).exists())
        self.assertFalse(PropertyMedia.objects.filter(id=media_id).exists())
        self.assertFalse(resolve_private_media_path(media_obj.storage_key).exists())
        self.assertFalse(resolve_private_media_path(media_obj.optimized_key).exists())
        self.assertTrue(PropertyCodeRegistry.objects.filter(code=code_keep).exists())
        self.assertTrue(Property.objects.filter(id=sold_prop.id).exists())
