# Migration adding extensible ExternalServiceProfile and TelegramProxyEndpoint models
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("bots", "0003_bot_runtime_heartbeat")]

    operations = [
        migrations.CreateModel(
            name="ExternalServiceProfile",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("service_key", models.CharField(db_index=True, max_length=32, unique=True)),
                ("display_name", models.CharField(max_length=120)),
                ("category", models.CharField(default="messenger", max_length=32)),
                ("is_managed", models.BooleanField(default=False)),
                ("proxy_enabled", models.BooleanField(default=False)),
                ("auto_failover_enabled", models.BooleanField(default=True)),
                ("fallback_to_direct", models.BooleanField(default=False)),
                ("max_failover_attempts", models.PositiveSmallIntegerField(default=3)),
                ("cooldown_seconds", models.PositiveSmallIntegerField(default=90)),
                ("last_failover_at", models.DateTimeField(blank=True, null=True)),
                ("last_health_check_at", models.DateTimeField(blank=True, null=True)),
                ("last_error_message", models.TextField(blank=True)),
                ("extra_config", models.JSONField(blank=True, default=dict)),
            ],
            options={
                "db_table": "kashaneh_external_service_profiles",
                "ordering": ["service_key"],
            },
        ),
        migrations.CreateModel(
            name="TelegramProxyEndpoint",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=120)),
                (
                    "protocol",
                    models.CharField(
                        choices=[
                            ("socks5", "SOCKS5"),
                            ("socks5h", "SOCKS5 (DNS از طریق پروکسی)"),
                            ("http", "HTTP Proxy"),
                            ("https", "HTTPS Proxy"),
                        ],
                        default="socks5",
                        max_length=16,
                    ),
                ),
                ("host", models.CharField(max_length=255)),
                ("port", models.PositiveIntegerField()),
                ("username", models.CharField(blank=True, max_length=120)),
                ("password_encrypted", models.TextField(blank=True)),
                ("priority", models.PositiveSmallIntegerField(default=10)),
                ("is_enabled", models.BooleanField(default=True)),
                ("is_default", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=False)),
                (
                    "health_status",
                    models.CharField(
                        choices=[
                            ("unknown", "بررسی نشده"),
                            ("healthy", "سالم و متصل"),
                            ("unhealthy", "ناموفق / قطع"),
                            ("disabled", "غیرفعال"),
                        ],
                        default="unknown",
                        max_length=16,
                    ),
                ),
                ("last_latency_ms", models.PositiveIntegerField(blank=True, null=True)),
                ("last_checked_at", models.DateTimeField(blank=True, null=True)),
                ("last_error_message", models.TextField(blank=True)),
                ("consecutive_failures", models.PositiveSmallIntegerField(default=0)),
                ("cooldown_until", models.DateTimeField(blank=True, null=True)),
                (
                    "service",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="proxies",
                        to="bots.externalserviceprofile",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_telegram_proxy_endpoints",
                "ordering": ["priority", "created_at"],
                "indexes": [
                    models.Index(
                        fields=("service", "is_enabled", "priority"),
                        name="kashaneh_te_service_7b2294_idx",
                    ),
                ],
            },
        ),
        migrations.AddField(
            model_name="externalserviceprofile",
            name="active_proxy",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="active_for_services",
                to="bots.telegramproxyendpoint",
            ),
        ),
    ]
