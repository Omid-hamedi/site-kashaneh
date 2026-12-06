"""Stage 7 unit & security tests: media validation, randomized storage, strict physical deletion, Celery purge invariants."""
from __future__ import annotations

import ast
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.media_files.storage import (  # noqa: E402
    PhysicalMediaDeletionError,
    delete_storage_keys_strictly,
    generate_random_storage_key,
    resolve_private_media_path,
    write_bytes_to_private_storage,
)
from apps.media_files.validators import (  # noqa: E402
    HARD_MAX_IMAGES_PER_PROPERTY,
    MediaValidationError,
    validate_media_upload,
)


class Stage7MediaAndCeleryUnitTests(unittest.TestCase):
    def test_valid_image_and_video_magic_signatures(self) -> None:
        jpeg_header = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01"
        res_jpg = validate_media_upload(
            filename="room_photo.jpg",
            declared_mime="image/jpeg",
            file_size_bytes=1024 * 500,
            header_bytes=jpeg_header,
            existing_image_count=0,
        )
        self.assertEqual(res_jpg.media_type, "image")
        self.assertEqual(res_jpg.detected_mime, "image/jpeg")

        png_header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        res_png = validate_media_upload(
            filename="plan.png",
            declared_mime="image/png",
            file_size_bytes=200_000,
            header_bytes=png_header,
        )
        self.assertEqual(res_png.media_type, "image")

        webp_header = b"RIFF\x24\x00\x00\x00WEBP"
        res_webp = validate_media_upload(
            filename="facade.webp",
            declared_mime="image/webp",
            file_size_bytes=150_000,
            header_bytes=webp_header,
        )
        self.assertEqual(res_webp.detected_mime, "image/webp")

        mp4_header = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00"
        res_mp4 = validate_media_upload(
            filename="tour.mp4",
            declared_mime="video/mp4",
            file_size_bytes=25 * 1024 * 1024,
            header_bytes=mp4_header,
            max_video_size_mb=100,
        )
        self.assertEqual(res_mp4.media_type, "video")

        webm_header = b"\x1a\x45\xdf\xa3\x9fB\x86\x81\x01B\xf7\x81webm"
        res_webm = validate_media_upload(
            filename="walkthrough.webm",
            declared_mime="video/webm",
            file_size_bytes=10 * 1024 * 1024,
            header_bytes=webm_header,
            max_video_size_mb=100,
        )
        self.assertEqual(res_webm.detected_mime, "video/webm")

    def test_rejects_spoofed_files_oversize_videos_and_30_image_cap(self) -> None:
        jpeg_header = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01"
        # Disguised HTML payload with .jpg extension
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="evil.jpg",
                declared_mime="image/jpeg",
                file_size_bytes=120,
                header_bytes=b"<html><script>alert(1)</script></html>",
            )
        # Disallowed extension
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="vector.svg",
                declared_mime="image/svg+xml",
                file_size_bytes=512,
                header_bytes=b"<svg xmlns='http://www.w3.org/2000/svg'>",
            )
        # Mismatched declared MIME
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="photo.jpg",
                declared_mime="image/png",
                file_size_bytes=5000,
                header_bytes=jpeg_header,
            )
        # Zero-byte upload
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="empty.jpg",
                declared_mime="image/jpeg",
                file_size_bytes=0,
                header_bytes=jpeg_header,
            )
        # Hard cap of 30 images even if higher setting passed
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="photo31.jpg",
                declared_mime="image/jpeg",
                file_size_bytes=5000,
                header_bytes=jpeg_header,
                existing_image_count=HARD_MAX_IMAGES_PER_PROPERTY,
                max_images_limit=99,
            )
        # Replacing an existing image succeeds at cap=30
        ok_replace = validate_media_upload(
            filename="photo30_new.jpg",
            declared_mime="image/jpeg",
            file_size_bytes=5000,
            header_bytes=jpeg_header,
            existing_image_count=HARD_MAX_IMAGES_PER_PROPERTY,
            replacing_existing_image=True,
        )
        self.assertEqual(ok_replace.media_type, "image")

        # Video exceeding configured 100 MB ceiling rejected
        mp4_header = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00"
        with self.assertRaises(MediaValidationError):
            validate_media_upload(
                filename="huge.mp4",
                declared_mime="video/mp4",
                file_size_bytes=101 * 1024 * 1024,
                header_bytes=mp4_header,
                max_video_size_mb=100,
            )

    def test_randomized_storage_path_safety_and_strict_physical_deletion(self) -> None:
        key = generate_random_storage_key(
            property_id="11111111-1111-1111-1111-111111111111",
            media_type="image",
            extension="jpg",
            variant="original",
        )
        self.assertNotIn("..", key)
        self.assertTrue(key.startswith("properties/11111111-1111-1111-1111-111111111111/image/"))
        self.assertTrue(key.endswith("_original.jpg"))

        with tempfile.TemporaryDirectory() as tmpdir:
            with self.assertRaises(ValueError):
                resolve_private_media_path("../../etc/passwd", private_root=tmpdir)
            with self.assertRaises(ValueError):
                resolve_private_media_path("/etc/passwd", private_root=tmpdir)

            written_path = write_bytes_to_private_storage(key, b"test-bytes", private_root=tmpdir)
            self.assertTrue(written_path.exists())

            deleted = delete_storage_keys_strictly([key], private_root=tmpdir)
            self.assertEqual(deleted, [key])
            self.assertFalse(written_path.exists())

            # Simulate unlink failure where file still exists -> MUST raise PhysicalMediaDeletionError
            write_bytes_to_private_storage(key, b"still-here", private_root=tmpdir)
            with mock.patch("pathlib.Path.unlink", side_effect=PermissionError("denied")):
                with self.assertRaises(PhysicalMediaDeletionError):
                    delete_storage_keys_strictly([key], private_root=tmpdir)
            # Clean up real file cleanly after mock
            delete_storage_keys_strictly([key], private_root=tmpdir)

    def test_media_protection_deletion_race_and_celery_routing_invariants(self) -> None:
        media_views_src = (BACKEND_DIR / "apps" / "media_files" / "views.py").read_text(encoding="utf-8")
        self.assertIn("Property.Status.ACTIVE", media_views_src)
        self.assertIn("AdminJWTAuthentication", media_views_src)
        self.assertIn("X-Accel-Redirect", media_views_src)

        del_src = (BACKEND_DIR / "apps" / "properties" / "deletion_service.py").read_text(encoding="utf-8")
        self.assertIn("select_for_update(skip_locked=True)", del_src)
        self.assertIn("Property.Status.PENDING_DELETION", del_src)
        self.assertIn("delete_storage_keys_strictly", del_src)
        self.assertIn("mark_bot_posts_for_deletion", del_src)

        celery_src = (BACKEND_DIR / "config" / "celery.py").read_text(encoding="utf-8")
        self.assertIn("apps.properties.tasks.purge_expired_pending_deletions", celery_src)

        root_urls_src = (BACKEND_DIR / "config" / "urls.py").read_text(encoding="utf-8")
        self.assertIn('include("apps.media_files.urls")', root_urls_src)

        for rel in (
            "apps/media_files/validators.py",
            "apps/media_files/storage.py",
            "apps/media_files/processor.py",
            "apps/media_files/serializers.py",
            "apps/media_files/services.py",
            "apps/media_files/tasks.py",
            "apps/media_files/views.py",
            "apps/media_files/urls.py",
            "apps/properties/deletion_service.py",
            "apps/properties/tasks.py",
        ):
            src = (BACKEND_DIR / rel).read_text(encoding="utf-8")
            ast.parse(src, filename=rel)

    def test_zero_zwnj_across_backend(self) -> None:
        hits: list[str] = []
        for path in BACKEND_DIR.rglob("*.py"):
            if "\u200c" in path.read_text(encoding="utf-8"):
                hits.append(str(path.relative_to(BACKEND_DIR)))
        self.assertEqual(hits, [])


if __name__ == "__main__":
    unittest.main()
