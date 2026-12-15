# Generated migration for DataPurgeAuditLog and IdempotencyRecord
from __future__ import annotations

import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("audit", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="DataPurgeAuditLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("action_type", models.CharField(choices=[("soft_delete", "انتقال به سطل بازیافت"), ("restore", "بازگرداندن از سطل بازیافت"), ("permanent_delete", "پاک کردن دائمی"), ("permanent_delete_blocked", "مسدودسازی حذف دائمی به دلیل وابستگی")], db_index=True, max_length=32)),
                ("entity_type", models.CharField(db_index=True, max_length=40)),
                ("entity_id", models.CharField(db_index=True, max_length=64)),
                ("entity_code", models.CharField(blank=True, default="", max_length=64)),
                ("entity_title", models.CharField(blank=True, default="", max_length=240)),
                ("actor_username", models.CharField(db_index=True, max_length=64)),
                ("actor_id", models.UUIDField(blank=True, null=True)),
                ("reason", models.CharField(blank=True, default="", max_length=255)),
                ("status", models.CharField(default="success", max_length=24)),
                ("details", models.TextField(blank=True, default="")),
                ("metadata", models.JSONField(blank=True, default=dict)),
            ],
            options={"db_table": "kashaneh_data_purge_audit_logs", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="IdempotencyRecord",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("idempotency_key", models.CharField(max_length=128)),
                ("scope", models.CharField(db_index=True, max_length=64)),
                ("actor_key", models.CharField(db_index=True, max_length=128)),
                ("request_hash", models.CharField(max_length=64)),
                ("status_code", models.PositiveSmallIntegerField(default=200)),
                ("response_payload", models.JSONField(blank=True, default=dict)),
            ],
            options={"db_table": "kashaneh_idempotency_records", "ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="idempotencyrecord",
            constraint=models.UniqueConstraint(
                fields=("idempotency_key", "scope", "actor_key"),
                name="uniq_idempotency_scope_actor",
            ),
        ),
    ]
