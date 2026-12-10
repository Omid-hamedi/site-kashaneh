# Generated migration for AnnouncementMessage, AnnouncementUserState, and UiVisibilityRule
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0005_about_contact_cms")]

    operations = [
        migrations.CreateModel(
            name="AnnouncementMessage",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("title", models.CharField(max_length=180)),
                ("body", models.TextField()),
                (
                    "message_type",
                    models.CharField(
                        choices=[
                            ("announcement", "اطلاعیه"),
                            ("tutorial", "آموزش"),
                            ("warning", "هشدار"),
                            ("site_update", "به روزرسانی سایت"),
                        ],
                        db_index=True,
                        default="announcement",
                        max_length=24,
                    ),
                ),
                (
                    "display_mode",
                    models.CharField(
                        choices=[
                            ("top_bar", "نوار اطلاع رسانی بالای صفحه"),
                            ("inline_card", "کارت اطلاعیه داخل صفحه"),
                            ("floating_modal", "پنجره شناور"),
                            ("tutorial_box", "پیام آموزشی"),
                        ],
                        db_index=True,
                        default="inline_card",
                        max_length=24,
                    ),
                ),
                (
                    "appearance_theme",
                    models.CharField(
                        choices=[
                            ("auto", "خودکار بر اساس نوع پیام"),
                            ("navy", "آبی تیره کاشانه"),
                            ("gold", "طلایی کاشانه"),
                            ("emerald", "سبز تایید"),
                            ("amber", "کهربایی هشدار"),
                            ("rose", "قرمز مهم"),
                            ("sky", "آبی آموزشی"),
                        ],
                        default="auto",
                        max_length=24,
                    ),
                ),
                ("cta_label", models.CharField(blank=True, max_length=80)),
                ("cta_url", models.CharField(blank=True, max_length=320)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("starts_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("ends_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("priority", models.PositiveSmallIntegerField(db_index=True, default=10)),
                ("target_pages", models.JSONField(blank=True, default=list)),
                (
                    "audience",
                    models.CharField(
                        choices=[
                            ("all", "همه کاربران"),
                            ("authenticated", "فقط کاربران واردشده"),
                            ("guests", "فقط کاربران مهمان"),
                            ("admins", "مدیران پنل"),
                        ],
                        db_index=True,
                        default="all",
                        max_length=24,
                    ),
                ),
                (
                    "behavior_mode",
                    models.CharField(
                        choices=[
                            ("dismiss_forever", "بستن دائمی برای کاربر تا انتشار نسخه جدید"),
                            ("reshow_next_visit", "نمایش مجدد در بازدیدهای بعدی"),
                        ],
                        default="dismiss_forever",
                        max_length=24,
                    ),
                ),
                ("dismissible", models.BooleanField(default=True)),
                ("version", models.PositiveIntegerField(default=1)),
                ("view_count", models.PositiveIntegerField(default=0)),
                ("dismiss_count", models.PositiveIntegerField(default=0)),
                ("created_by_id", models.UUIDField(blank=True, null=True)),
                ("created_by_label", models.CharField(blank=True, max_length=120)),
            ],
            options={
                "db_table": "kashaneh_announcement_messages",
                "ordering": ["-priority", "-created_at"],
            },
        ),
        migrations.CreateModel(
            name="UiVisibilityRule",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("section_key", models.CharField(db_index=True, max_length=80, unique=True)),
                ("title", models.CharField(max_length=140)),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("nav_menu", "منو و کشوی اصلی"),
                            ("nav_submenu", "زیرمنو"),
                            ("public_page", "صفحه عمومی سایت"),
                            ("homepage_section", "بخش و کارت صفحه اصلی"),
                            ("action_button", "دکمه و عملیات"),
                            ("ui_icon", "آیکون و ابزارک"),
                            ("optional_feature", "قابلیت اختیاری"),
                            ("admin_section", "بخش پنل مدیریت"),
                        ],
                        db_index=True,
                        default="public_page",
                        max_length=32,
                    ),
                ),
                ("location_label", models.CharField(max_length=160)),
                ("parent_key", models.CharField(blank=True, max_length=80)),
                ("route_path", models.CharField(blank=True, max_length=160)),
                ("description", models.TextField(blank=True)),
                ("desktop_visible", models.BooleanField(default=True)),
                ("mobile_visible", models.BooleanField(default=True)),
                ("default_desktop_visible", models.BooleanField(default=True)),
                ("default_mobile_visible", models.BooleanField(default=True)),
                ("is_protected_for_primary_admin", models.BooleanField(default=False)),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=100)),
                ("updated_by_label", models.CharField(blank=True, max_length=120)),
            ],
            options={
                "db_table": "kashaneh_ui_visibility_rules",
                "ordering": ["sort_order", "section_key"],
            },
        ),
        migrations.CreateModel(
            name="AnnouncementUserState",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("actor_key", models.CharField(db_index=True, max_length=120)),
                ("dismissed_version", models.PositiveIntegerField(default=0)),
                ("dismissed_at", models.DateTimeField(blank=True, null=True)),
                ("last_viewed_version", models.PositiveIntegerField(default=0)),
                ("last_viewed_at", models.DateTimeField(blank=True, null=True)),
                (
                    "message",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="user_states",
                        to="cms_settings.announcementmessage",
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_announcement_user_states",
            },
        ),
        migrations.AddConstraint(
            model_name="announcementuserstate",
            constraint=models.UniqueConstraint(
                fields=("message", "actor_key"),
                name="uniq_kashaneh_announcement_actor",
            ),
        ),
    ]
