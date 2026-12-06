# Generated initial migration for apps.audit
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="AuditLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("level", models.CharField(choices=[("info", "اطلاعات"), ("warning", "هشدار"), ("error", "خطا")], default="info", max_length=12)),
                ("module", models.CharField(db_index=True, max_length=40)),
                ("actor_type", models.CharField(default="system", max_length=16)),
                ("actor_label", models.CharField(max_length=140)),
                ("action", models.CharField(max_length=180)),
                ("details", models.TextField(blank=True)),
                ("ip_masked", models.CharField(blank=True, max_length=64)),
            ],
            options={"db_table": "kashaneh_audit_logs", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="ConfidentialAccessLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("actor_username", models.CharField(max_length=64)),
                ("property_id", models.UUIDField(db_index=True)),
                ("property_code", models.CharField(db_index=True, max_length=32)),
                ("action", models.CharField(max_length=180)),
                ("details", models.TextField(blank=True)),
                ("admin_user", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="confidential_access_logs", to="accounts.adminuser")),
            ],
            options={"db_table": "kashaneh_confidential_access_logs", "ordering": ["-created_at"]},
        ),
    ]
