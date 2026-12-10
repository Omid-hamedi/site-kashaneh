# Generated migration for AdTemplate, AdTemplateAuditLog, and ChatbotAdDraft
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0006_messages_and_visibility")]

    operations = [
        migrations.CreateModel(
            name="AdTemplate",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("key", models.CharField(db_index=True, max_length=80, unique=True)),
                ("name", models.CharField(max_length=160)),
                ("description", models.TextField(blank=True)),
                ("category_slug", models.CharField(blank=True, db_index=True, max_length=40)),
                ("deal_type", models.CharField(db_index=True, default="sale_presale", max_length=32)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("is_default", models.BooleanField(db_index=True, default=False)),
                ("is_system_core", models.BooleanField(default=False)),
                ("header_text", models.CharField(blank=True, max_length=240)),
                ("footer_text", models.TextField(blank=True)),
                ("divider_text", models.CharField(default="------------------------", max_length=64)),
                ("include_contact_info", models.BooleanField(default=True)),
                ("include_social_links", models.BooleanField(default=True)),
                ("include_site_url", models.BooleanField(default=True)),
                ("fields_config", models.JSONField(blank=True, default=list)),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=100)),
                ("created_by_label", models.CharField(blank=True, max_length=120)),
                ("updated_by_label", models.CharField(blank=True, max_length=120)),
            ],
            options={
                "db_table": "kashaneh_ad_templates",
                "ordering": ["sort_order", "name"],
            },
        ),
        migrations.CreateModel(
            name="AdTemplateAuditLog",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("template_key", models.CharField(blank=True, db_index=True, max_length=80)),
                ("template_name", models.CharField(blank=True, max_length=160)),
                ("action", models.CharField(db_index=True, max_length=40)),
                ("source", models.CharField(db_index=True, default="admin_panel", max_length=32)),
                ("actor_type", models.CharField(default="admin", max_length=24)),
                ("actor_label", models.CharField(blank=True, max_length=120)),
                ("details", models.TextField(blank=True)),
                ("before_snapshot", models.JSONField(blank=True, default=dict)),
                ("after_snapshot", models.JSONField(blank=True, default=dict)),
                (
                    "template",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="audit_logs",
                        to="cms_settings.adtemplate",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_ad_template_audit_logs",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="ChatbotAdDraft",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("conversation_id", models.UUIDField(blank=True, db_index=True, null=True)),
                ("user_scope", models.CharField(db_index=True, default="admin", max_length=16)),
                ("user_id", models.UUIDField(blank=True, db_index=True, null=True)),
                ("actor_label", models.CharField(blank=True, max_length=120)),
                ("template_key", models.CharField(blank=True, max_length=80)),
                ("template_name", models.CharField(blank=True, max_length=160)),
                ("property_id", models.UUIDField(blank=True, db_index=True, null=True)),
                ("property_code", models.CharField(blank=True, max_length=40)),
                ("category_slug", models.CharField(blank=True, max_length=40)),
                ("deal_type", models.CharField(blank=True, max_length=32)),
                ("input_payload", models.JSONField(blank=True, default=dict)),
                ("rendered_text", models.TextField()),
                ("edited_text", models.TextField(blank=True)),
                ("status", models.CharField(db_index=True, default="draft", max_length=24)),
                ("published_platforms", models.JSONField(blank=True, default=list)),
                (
                    "template",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="chatbot_drafts",
                        to="cms_settings.adtemplate",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_chatbot_ad_drafts",
                "ordering": ["-created_at"],
            },
        ),
    ]
