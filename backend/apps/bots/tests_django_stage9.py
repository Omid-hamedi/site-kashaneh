"""Django integration tests for Stage 9 commission, masked central settings, and 2-bot lifecycle."""
from __future__ import annotations

import os
from unittest import mock

from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.audit.models import AuditLog
from apps.bots.models import BotChannelConfig, PublicationJob
from apps.bots.services import delete_bot_posts_for_property, publish_property_to_platform
from apps.core.seed_service import seed_all_base_data
from apps.locations.models import City
from apps.properties.services import create_property


class Stage9SettingsCommissionBotsIntegrationTests(APITestCase):
    def setUp(self) -> None:
        seed_all_base_data()
        self.super_admin = AdminUser(
            username="root_cfg", first_name="مدیر", last_name="کل", role="super_admin"
        )
        self.super_admin.set_password("StrongPass@1404")
        self.super_admin.save()

        self.editor = AdminUser(
            username="editor_cfg", first_name="ویرایشگر", last_name="سایت", role="editor"
        )
        self.editor.set_password("StrongPass@1404")
        self.editor.save()

        self.super_token = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "root_cfg", "password": "StrongPass@1404"},
            format="json",
        ).data["access"]
        self.editor_token = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "editor_cfg", "password": "StrongPass@1404"},
            format="json",
        ).data["access"]

        self.city = City.objects.get(name="تبریز")
        self.prop = create_property(
            actor=self.super_admin,
            data={
                "title": "آپارتمان نمونه ربات",
                "category": "apartment",
                "deal_type": "sale",
                "status": "active",
                "is_featured": True,
                "price": 10_000_000_000,
                "area": 135,
                "city_id": self.city.id,
                "public_location_label": "تبریز، ولیعصر",
                "confidential": {
                    "owner_name": "مالک محرمانه ربات",
                    "owner_phone": "09149998877",
                    "exact_address": "کوچه مخفی پلاک ۹۹",
                },
            },
        )

    def test_commission_endpoints_and_masked_central_settings(self) -> None:
        # Editor cannot access masked central config or change commission rates
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.editor_token}")
        self.assertEqual(
            self.client.get("/api/v1/admin/settings/central/").status_code, status.HTTP_403_FORBIDDEN
        )
        self.assertEqual(
            self.client.patch("/api/v1/admin/commission/", {"sale_percent_rate": 0.75}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # SuperAdmin views central config with secrets strictly masked
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.super_token}")
        with mock.patch.dict(os.environ, {"TELEGRAM_BOT_TOKEN": "123456:REAL_SECRET_TOKEN_XYZ"}):
            c_res = self.client.get("/api/v1/admin/settings/central/")
            self.assertEqual(c_res.status_code, status.HTTP_200_OK)
            self.assertNotIn("REAL_SECRET_TOKEN_XYZ", str(c_res.data))

        # Update commission rate and verify public calculator uses updated tariff
        self.client.patch(
            "/api/v1/admin/commission/",
            {"sale_percent_rate": 1.0, "tax_percent": 10.0},
            format="json",
        )
        self.client.credentials()
        calc = self.client.post(
            "/api/v1/commission/calculate/",
            {"deal_type": "sale", "price": 5_000_000_000},
            format="json",
        )
        self.assertEqual(calc.status_code, status.HTTP_200_OK)
        self.assertEqual(calc.data["base_commission_toman"], 50_000_000)
        self.assertEqual(calc.data["total_commission_toman"], 55_000_000)

        # SiteSettings enforces max 30 images cap
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.super_token}")
        bad_site = self.client.patch(
            "/api/v1/admin/settings/site/",
            {"max_images_per_property": 45},
            format="json",
        )
        self.assertEqual(bad_site.status_code, status.HTTP_400_BAD_REQUEST)

    def test_bot_dedup_publishing_honest_delete_failure_and_read_only_gateway(self) -> None:
        BotChannelConfig.objects.filter(platform="telegram").update(
            enabled=True, destination="@kashaneh_tg", allowed_admin_ids=["tg_admin_1"]
        )
        BotChannelConfig.objects.filter(platform="rubika").update(
            enabled=True, destination="rubika_channel_1"
        )

        # Telegram publishes once, duplicate publish returns existing job without calling send_post twice
        with mock.patch("apps.bots.adapters.TelegramAdapter.send_post", return_value="77001") as send_mock:
            j1 = publish_property_to_platform(
                prop=self.prop, platform="telegram", actor_label="root_cfg"
            )
            j2 = publish_property_to_platform(
                prop=self.prop, platform="telegram", actor_label="root_cfg"
            )
            self.assertEqual(send_mock.call_count, 1)
            self.assertEqual(j1.id, j2.id)
            self.assertEqual(j1.external_message_id, "77001")
            # Ensure confidential owner data never passed to Telegram caption
            caption_arg = send_mock.call_args.kwargs["caption"]
            self.assertNotIn("09149998877", caption_arg)
            self.assertNotIn("پلاک ۹۹", caption_arg)

        # Rubika publishes, then deletion reports DELETE_FAILED honestly since Rubika delete is unsupported
        with mock.patch("apps.bots.adapters.RubikaAdapter.send_post", return_value="rbk.123"):
            rb_job = publish_property_to_platform(
                prop=self.prop, platform="rubika", actor_label="root_cfg"
            )
            self.assertEqual(rb_job.status, PublicationJob.Status.SUCCESS)

        with mock.patch("apps.bots.adapters.TelegramAdapter.delete_post", return_value=None):
            del_summary = delete_bot_posts_for_property(prop_id=self.prop.id, actor_label="celery")
            self.assertEqual(del_summary["deleted"], 1)
            self.assertEqual(del_summary["delete_failed"], 1)

        tg_after = PublicationJob.objects.get(property=self.prop, platform="telegram")
        rb_after = PublicationJob.objects.get(property=self.prop, platform="rubika")
        self.assertEqual(tg_after.status, PublicationJob.Status.DELETED)
        self.assertEqual(rb_after.status, PublicationJob.Status.DELETE_FAILED)
        self.assertTrue(AuditLog.objects.filter(module="bots", level=AuditLog.Level.WARNING).exists())

        # Internal read-only gateway validates secret and admin IDs
        with mock.patch.dict(os.environ, {"BOTS_INTERNAL_SECRET": "SuperInternalBotSecret2026"}):
            unauth = self.client.post(
                "/api/v1/bots/internal/telegram/command/",
                {"sender_id": "user1", "command": "/latest"},
                format="json",
            )
            self.assertEqual(unauth.status_code, status.HTTP_403_FORBIDDEN)

            ok_latest = self.client.post(
                "/api/v1/bots/internal/telegram/command/",
                {"sender_id": "user1", "command": "/latest"},
                format="json",
                HTTP_X_KASHANEH_BOT_SECRET="SuperInternalBotSecret2026",
            )
            self.assertEqual(ok_latest.status_code, status.HTTP_200_OK)
            self.assertEqual(ok_latest.data["count"], 1)
            self.assertNotIn("09149998877", str(ok_latest.data))

            denied_admin = self.client.post(
                "/api/v1/bots/internal/telegram/command/",
                {"sender_id": "user1", "command": "/admin_status"},
                format="json",
                HTTP_X_KASHANEH_BOT_SECRET="SuperInternalBotSecret2026",
            )
            self.assertFalse(denied_admin.data["authorized"])

            ok_admin = self.client.post(
                "/api/v1/bots/internal/telegram/command/",
                {"sender_id": "tg_admin_1", "command": "/admin_status"},
                format="json",
                HTTP_X_KASHANEH_BOT_SECRET="SuperInternalBotSecret2026",
            )
            self.assertTrue(ok_admin.data["authorized"])
