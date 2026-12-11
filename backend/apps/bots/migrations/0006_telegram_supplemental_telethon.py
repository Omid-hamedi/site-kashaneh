# Migration adding telegram_supplemental platform choice and encrypted TelethonAccountConfig model
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("bots", "0005_telegramproxyendpoint_mtproto_protocol"),
    ]

    operations = [
        migrations.AlterField(
            model_name="botchannelconfig",
            name="platform",
            field=models.CharField(
                choices=[
                    ("telegram", "تلگرام"),
                    ("rubika", "روبیکا"),
                    ("telegram_supplemental", "تلگرام مکمل (Telethon)"),
                ],
                max_length=32,
                unique=True,
            ),
        ),
        migrations.AlterField(
            model_name="publicationjob",
            name="platform",
            field=models.CharField(
                choices=[
                    ("telegram", "تلگرام"),
                    ("rubika", "روبیکا"),
                    ("telegram_supplemental", "تلگرام مکمل (Telethon)"),
                ],
                max_length=32,
            ),
        ),
        migrations.AlterField(
            model_name="telegramproxyendpoint",
            name="protocol",
            field=models.CharField(
                choices=[
                    ("socks5", "SOCKS5"),
                    ("socks5h", "SOCKS5 (DNS از طریق پروکسی)"),
                    ("http", "HTTP Proxy"),
                    ("https", "HTTPS Proxy"),
                    ("mtproto", "MTProto (قابل استفاده در تلگرام مکمل Telethon)"),
                ],
                default="socks5",
                max_length=16,
            ),
        ),
        migrations.CreateModel(
            name="TelethonAccountConfig",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "auth_mode",
                    models.CharField(
                        choices=[
                            ("bot_token", "ربات Telethon (Bot Token)"),
                            ("user_session", "نشست کاربری (StringSession)"),
                        ],
                        default="bot_token",
                        max_length=24,
                    ),
                ),
                (
                    "proxy_mode",
                    models.CharField(
                        choices=[
                            ("central", "استفاده از پروکسی مرکزی"),
                            ("mtproto_first", "اولویت MTProto و سپس پروکسی مرکزی"),
                            ("direct", "اتصال مستقیم بدون پروکسی"),
                        ],
                        default="central",
                        max_length=24,
                    ),
                ),
                ("api_id_encrypted", models.TextField(blank=True)),
                ("api_hash_encrypted", models.TextField(blank=True)),
                ("session_string_encrypted", models.TextField(blank=True)),
                ("bot_token_encrypted", models.TextField(blank=True)),
                ("phone_number_encrypted", models.TextField(blank=True)),
                (
                    "session_name",
                    models.CharField(default="kashaneh_telegram_supplemental", max_length=120),
                ),
                ("device_model", models.CharField(default="Kashaneh MTProto Server", max_length=80)),
                ("system_version", models.CharField(default="Linux", max_length=80)),
                ("app_version", models.CharField(default="7.0.0", max_length=40)),
                ("use_large_media_upload", models.BooleanField(default=True)),
                ("auto_reconnect", models.BooleanField(default=True)),
                ("flood_sleep_threshold", models.PositiveSmallIntegerField(default=60)),
                ("last_dc_id", models.PositiveSmallIntegerField(blank=True, null=True)),
                (
                    "channel",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="telethon_config",
                        to="bots.botchannelconfig",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_telethon_account_configs",
            },
        ),
    ]
