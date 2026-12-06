# Generated migration for Chatbot models in apps.cms_settings
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0002_android_app_settings")]

    operations = [
        migrations.CreateModel(
            name="ChatbotSettings",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("enabled", models.BooleanField(default=False)),
                ("provider", models.CharField(default="openai", max_length=32)),
                ("api_base_url", models.CharField(default="https://api.openai.com/v1", max_length=300)),
                ("api_key_encrypted", models.TextField(blank=True)),
                ("model_name", models.CharField(default="gpt-4o-mini", max_length=120)),
                ("max_tokens", models.PositiveIntegerField(default=700)),
                ("rate_limit_per_minute", models.PositiveSmallIntegerField(default=10)),
                ("rate_limit_per_day", models.PositiveIntegerField(default=60)),
                (
                    "welcome_message",
                    models.TextField(
                        default="سلام! من دستیار هوشمند املاک کاشانه هستم. درباره خرید، فروش، رهن و اجاره در تبریز و آذربایجان شرقی سوال خود را بپرسید."
                    ),
                ),
                (
                    "system_prompt",
                    models.TextField(
                        default="شما دستیار هوشمند و مودب سامانه املاک کاشانه هستید و به زبان فارسی پاسخ های دقیق، کوتاه و کاربردی درباره خرید، فروش، رهن، اجاره و راهنمای جست و جوی ملک ارائه می دهید."
                    ),
                ),
                (
                    "last_connection_status",
                    models.CharField(
                        choices=[
                            ("not_tested", "آزمایش نشده"),
                            ("connected", "متصل و آماده"),
                            ("error", "خطای اتصال"),
                        ],
                        default="not_tested",
                        max_length=24,
                    ),
                ),
                ("last_tested_at", models.DateTimeField(blank=True, null=True)),
                ("last_error_message", models.TextField(blank=True)),
            ],
            options={"db_table": "kashaneh_chatbot_settings"},
        ),
        migrations.CreateModel(
            name="ChatbotConversation",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "user_scope",
                    models.CharField(
                        choices=[("customer", "کاربر عضو"), ("admin", "مدیر")],
                        db_index=True,
                        max_length=16,
                    ),
                ),
                ("user_id", models.UUIDField(db_index=True)),
                ("title", models.CharField(default="گفتگوی جدید", max_length=160)),
                ("last_message_at", models.DateTimeField(blank=True, db_index=True, null=True)),
            ],
            options={
                "db_table": "kashaneh_chatbot_conversations",
                "ordering": ["-last_message_at", "-created_at"],
                "indexes": [
                    models.Index(
                        fields=["user_scope", "user_id", "-last_message_at"],
                        name="kashaneh_cb_scope_user_idx",
                    )
                ],
            },
        ),
        migrations.CreateModel(
            name="ChatbotMessage",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                (
                    "conversation",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="messages",
                        to="cms_settings.chatbotconversation",
                    ),
                ),
                (
                    "role",
                    models.CharField(
                        choices=[("user", "کاربر"), ("assistant", "چت بات")],
                        max_length=16,
                    ),
                ),
                ("content", models.TextField()),
                ("model_name", models.CharField(blank=True, max_length=120)),
                ("tokens_used", models.PositiveIntegerField(default=0)),
            ],
            options={"db_table": "kashaneh_chatbot_messages", "ordering": ["created_at"]},
        ),
        migrations.CreateModel(
            name="ChatbotUsageLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("user_scope", models.CharField(blank=True, max_length=16)),
                ("user_id", models.UUIDField(blank=True, db_index=True, null=True)),
                ("user_label", models.CharField(blank=True, max_length=120)),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("chat", "پرسش و پاسخ"),
                            ("test_connection", "تست اتصال"),
                            ("rate_limited", "محدودیت نرخ"),
                            ("error", "خطا"),
                        ],
                        db_index=True,
                        max_length=24,
                    ),
                ),
                ("provider", models.CharField(blank=True, max_length=32)),
                ("model_name", models.CharField(blank=True, max_length=120)),
                (
                    "status",
                    models.CharField(
                        choices=[("success", "موفق"), ("failed", "ناموفق")],
                        db_index=True,
                        max_length=16,
                    ),
                ),
                ("latency_ms", models.PositiveIntegerField(default=0)),
                ("tokens_used", models.PositiveIntegerField(default=0)),
                ("error_detail", models.TextField(blank=True)),
            ],
            options={"db_table": "kashaneh_chatbot_usage_logs", "ordering": ["-created_at"]},
        ),
    ]
