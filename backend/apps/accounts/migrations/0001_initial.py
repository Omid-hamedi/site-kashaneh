# Generated initial migration for apps.accounts
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="CustomerUser",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("first_name", models.CharField(max_length=80)),
                ("last_name", models.CharField(max_length=80)),
                ("phone", models.CharField(db_index=True, max_length=15, unique=True)),
                ("is_phone_verified", models.BooleanField(default=False)),
                ("password", models.CharField(max_length=255)),
                ("is_active", models.BooleanField(default=True)),
                ("last_login_at", models.DateTimeField(blank=True, null=True)),
            ],
            options={
                "db_table": "kashaneh_customer_users",
                "verbose_name": "کاربر عادی",
                "verbose_name_plural": "کاربران عادی",
            },
        ),
        migrations.CreateModel(
            name="AdminUser",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("username", models.CharField(db_index=True, max_length=64, unique=True)),
                ("first_name", models.CharField(max_length=80)),
                ("last_name", models.CharField(max_length=80)),
                ("phone", models.CharField(blank=True, max_length=15)),
                ("role", models.CharField(choices=[("super_admin", "مدیر کل"), ("admin", "مدیر سیستم"), ("editor", "اپراتور / ویرایشگر"), ("advisor", "کارشناس فایل")], default="editor", max_length=20)),
                ("password", models.CharField(max_length=255)),
                ("is_active", models.BooleanField(default=True)),
                ("failed_login_attempts", models.PositiveSmallIntegerField(default=0)),
                ("locked_until", models.DateTimeField(blank=True, null=True)),
                ("last_login_at", models.DateTimeField(blank=True, null=True)),
            ],
            options={
                "db_table": "kashaneh_admin_users",
                "verbose_name": "مدیر سیستم",
                "verbose_name_plural": "مدیران سیستم",
            },
        ),
        migrations.CreateModel(
            name="AdminTOTPConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("secret_encrypted", models.TextField()),
                ("is_enabled", models.BooleanField(default=False)),
                ("enabled_at", models.DateTimeField(blank=True, null=True)),
                ("admin_user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="totp_config", to="accounts.adminuser")),
            ],
            options={"db_table": "kashaneh_admin_totp_configs"},
        ),
        migrations.CreateModel(
            name="AdminRecoveryCode",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("code_hash", models.CharField(max_length=255)),
                ("is_used", models.BooleanField(default=False)),
                ("used_at", models.DateTimeField(blank=True, null=True)),
                ("admin_user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="recovery_codes", to="accounts.adminuser")),
            ],
            options={"db_table": "kashaneh_admin_recovery_codes"},
        ),
        migrations.CreateModel(
            name="OTPChallenge",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("phone", models.CharField(db_index=True, max_length=15)),
                ("purpose", models.CharField(choices=[("register_verify", "تایید ثبت نام"), ("login_otp", "ورود پیامکی"), ("password_reset", "بازیابی رمز عبور")], max_length=24)),
                ("code_hash", models.CharField(max_length=255)),
                ("attempts_count", models.PositiveSmallIntegerField(default=0)),
                ("max_attempts", models.PositiveSmallIntegerField(default=5)),
                ("expires_at", models.DateTimeField(db_index=True)),
                ("consumed_at", models.DateTimeField(blank=True, null=True)),
            ],
            options={
                "db_table": "kashaneh_otp_challenges",
                "indexes": [models.Index(fields=("phone", "purpose", "expires_at"), name="kashaneh_ot_phone_6b1c8c_idx")],
            },
        ),
        migrations.CreateModel(
            name="AuthSession",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("subject_type", models.CharField(choices=[("customer", "کاربر عادی"), ("admin", "مدیر سیستم")], db_index=True, max_length=16)),
                ("subject_id", models.UUIDField(db_index=True)),
                ("refresh_jti", models.CharField(max_length=128, unique=True)),
                ("device_label", models.CharField(blank=True, max_length=160)),
                ("ip_masked", models.CharField(blank=True, max_length=64)),
                ("is_revoked", models.BooleanField(db_index=True, default=False)),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("expires_at", models.DateTimeField()),
                ("last_active_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "kashaneh_auth_sessions",
                "indexes": [models.Index(fields=("subject_type", "subject_id", "is_revoked"), name="kashaneh_au_subject_3d74a1_idx")],
            },
        ),
    ]
