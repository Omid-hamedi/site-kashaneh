"""Add SmsIrConfig, SmsIrSandboxTemplate, and SmsIrMessageLog tables and seed default sandbox config."""
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


def seed_default_smsir_records(apps, schema_editor):
    SmsIrConfig = apps.get_model("accounts", "SmsIrConfig")
    SmsIrSandboxTemplate = apps.get_model("accounts", "SmsIrSandboxTemplate")
    SmsIrConfig.objects.get_or_create(
        singleton_key="default",
        defaults={
            "enabled": True,
            "environment": "sandbox",
            "sandbox_template_id": 123456,
            "parameter_name": "Code",
            "otp_length": 5,
            "otp_expiry_seconds": 120,
            "otp_resend_cooldown_seconds": 60,
            "otp_max_attempts": 5,
            "otp_max_resends_per_window": 5,
            "last_test_status": "not_tested",
        },
    )
    SmsIrSandboxTemplate.objects.get_or_create(
        template_id=123456,
        defaults={
            "name": "قالب پیش فرض تایید سندباکس SMS.ir",
            "content": "کد تایید شما در سامانه املاک کاشانه: #Code#",
            "parameter_name": "Code",
            "template_type": 1,
            "status": 2,
            "is_active": True,
        },
    )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_roles_and_panel_preferences"),
    ]

    operations = [
        migrations.CreateModel(
            name="SmsIrConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("enabled", models.BooleanField(default=True)),
                (
                    "environment",
                    models.CharField(
                        choices=[("sandbox", "سندباکس (تست)"), ("production", "عملیاتی (پروداکشن)")],
                        default="sandbox",
                        max_length=16,
                    ),
                ),
                ("sandbox_api_key_encrypted", models.TextField(blank=True)),
                ("production_api_key_encrypted", models.TextField(blank=True)),
                ("sandbox_template_id", models.PositiveIntegerField(default=123456)),
                ("production_template_id", models.PositiveIntegerField(blank=True, null=True)),
                ("parameter_name", models.CharField(default="Code", max_length=40)),
                ("selected_line_number", models.CharField(blank=True, max_length=32)),
                ("otp_length", models.PositiveSmallIntegerField(default=5)),
                ("otp_expiry_seconds", models.PositiveIntegerField(default=120)),
                ("otp_resend_cooldown_seconds", models.PositiveIntegerField(default=60)),
                ("otp_max_attempts", models.PositiveSmallIntegerField(default=5)),
                ("otp_max_resends_per_window", models.PositiveSmallIntegerField(default=5)),
                ("last_tested_at", models.DateTimeField(blank=True, null=True)),
                ("last_test_status", models.CharField(default="not_tested", max_length=24)),
                ("last_error_message", models.TextField(blank=True)),
            ],
            options={
                "db_table": "kashaneh_smsir_config",
                "verbose_name": "تنظیمات درگاه SMS.ir",
                "verbose_name_plural": "تنظیمات درگاه SMS.ir",
            },
        ),
        migrations.CreateModel(
            name="SmsIrSandboxTemplate",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("template_id", models.PositiveIntegerField(unique=True)),
                ("name", models.CharField(max_length=120)),
                ("content", models.TextField()),
                ("parameter_name", models.CharField(default="Code", max_length=40)),
                ("template_type", models.PositiveSmallIntegerField(default=1)),
                ("status", models.PositiveSmallIntegerField(default=2)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={
                "db_table": "kashaneh_smsir_sandbox_templates",
                "ordering": ["template_id"],
            },
        ),
        migrations.CreateModel(
            name="SmsIrMessageLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("message_id", models.CharField(blank=True, db_index=True, max_length=64)),
                ("phone_masked", models.CharField(db_index=True, max_length=24)),
                ("purpose", models.CharField(default="login_otp", max_length=32)),
                (
                    "environment",
                    models.CharField(
                        choices=[("sandbox", "سندباکس (تست)"), ("production", "عملیاتی (پروداکشن)")],
                        default="sandbox",
                        max_length=16,
                    ),
                ),
                ("template_id", models.PositiveIntegerField(blank=True, null=True)),
                ("template_name_snapshot", models.CharField(blank=True, max_length=140)),
                ("line_number", models.CharField(blank=True, max_length=32)),
                ("send_status", models.CharField(default="pending", max_length=24)),
                ("gateway_status_code", models.IntegerField(blank=True, null=True)),
                ("delivery_state", models.PositiveSmallIntegerField(blank=True, null=True)),
                ("delivery_label", models.CharField(blank=True, max_length=120)),
                ("error_message", models.TextField(blank=True)),
                ("last_checked_at", models.DateTimeField(blank=True, null=True)),
                (
                    "otp_challenge",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="sms_logs",
                        to="accounts.otpchallenge",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_smsir_message_logs",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="smsirmessagelog",
            index=models.Index(
                fields=["environment", "-created_at"], name="kashaneh_sm_environ_c8f53d_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="smsirmessagelog",
            index=models.Index(
                fields=["send_status", "-created_at"], name="kashaneh_sm_send_st_632bc8_idx"
            ),
        ),
        migrations.RunPython(seed_default_smsir_records, reverse_code=migrations.RunPython.noop),
    ]
