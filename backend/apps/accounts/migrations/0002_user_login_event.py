# Generated migration for UserLoginEvent
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="UserLoginEvent",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("user_name", models.CharField(blank=True, max_length=160)),
                ("phone", models.CharField(db_index=True, max_length=15)),
                ("role", models.CharField(default="user", max_length=20)),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("login_password", "ورود با رمز عبور"),
                            ("login_otp", "ورود با کد یکبار مصرف"),
                            ("register", "ثبت نام و ورود"),
                            ("logout", "خروج از حساب"),
                        ],
                        db_index=True,
                        default="login_password",
                        max_length=24,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[("success", "موفق"), ("failed", "ناموفق")],
                        db_index=True,
                        default="success",
                        max_length=16,
                    ),
                ),
                ("method_label", models.CharField(blank=True, max_length=80)),
                ("ip_masked", models.CharField(blank=True, max_length=64)),
                ("device_label", models.CharField(blank=True, max_length=160)),
                (
                    "customer",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="login_events",
                        to="accounts.customeruser",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_user_login_events",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=("phone", "-created_at"), name="kashaneh_ul_phone_created_idx"),
                    models.Index(
                        fields=("event_type", "-created_at"), name="kashaneh_ul_evt_created_idx"
                    ),
                ],
            },
        ),
    ]
