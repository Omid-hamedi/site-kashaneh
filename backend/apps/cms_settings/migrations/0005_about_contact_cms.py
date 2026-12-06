# Generated migration for AboutContactConfig
from __future__ import annotations

import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("cms_settings", "0004_chatbot_suggested_questions_and_logo")]

    operations = [
        migrations.CreateModel(
            name="AboutContactConfig",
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
                ("about_hero_badge", models.CharField(default="درباره مجموعه املاک کاشانه", max_length=160)),
                (
                    "about_hero_title",
                    models.CharField(
                        default="کاشانه؛ مرجع تخصصی املاک و مستغلات تبریز", max_length=220
                    ),
                ),
                (
                    "about_hero_subtitle",
                    models.TextField(
                        default="سامانه یکپارچه املاک کاشانه با هدف شفاف سازی فرآیندهای خرید، فروش، پیش خرید، رهن، اجاره و مشارکت در ساخت، تجربه ای امن و حرفه ای را در استان آذربایجان شرقی ارائه می دهد."
                    ),
                ),
                (
                    "about_story_title",
                    models.CharField(
                        default="اصالت معاملات، مستندسازی دقیق و احترام به زمان مشتری",
                        max_length=180,
                    ),
                ),
                ("about_story_paragraphs", models.JSONField(blank=True, default=list)),
                ("about_goals_title", models.CharField(default="اهداف و خدمات کاشانه", max_length=180)),
                (
                    "about_goals_subtitle",
                    models.CharField(
                        default="چارچوب خدمات حضوری و دیجیتال مجموعه برای متقاضیان خرید، فروش و اجاره",
                        max_length=240,
                    ),
                ),
                ("about_cards", models.JSONField(blank=True, default=list)),
                ("about_office_image_url", models.CharField(blank=True, max_length=500)),
                (
                    "about_office_image_label",
                    models.CharField(default="دفتر مرکزی املاک کاشانه - تبریز", max_length=180),
                ),
                (
                    "about_management_section_title",
                    models.CharField(default="پیام مدیریت مجموعه", max_length=160),
                ),
                (
                    "about_management_role_title",
                    models.CharField(default="مدیریت مجموعه املاک کاشانه", max_length=160),
                ),
                ("about_management_name", models.CharField(blank=True, max_length=140)),
                (
                    "about_management_message",
                    models.TextField(
                        default="«هدف ما در کاشانه این است که هر خانواده یا سرمایه گذار پیش از هر تصمیم ملکی، به اطلاعات مستند، قیمت های واقعی و مشاوره صادقانه دسترسی داشته باشد. اعتماد شما سرمایه اصلی مجموعه ماست.»"
                    ),
                ),
                ("about_management_image_url", models.CharField(blank=True, max_length=500)),
                (
                    "about_management_note",
                    models.CharField(
                        default="تصویر و متن پیام مدیریت از پنل مدیریت قابل ویرایش است.",
                        max_length=240,
                    ),
                ),
                ("contact_hero_badge", models.CharField(default="ارتباط با دفتر مرکزی", max_length=140)),
                ("contact_hero_title", models.CharField(default="تماس با املاک کاشانه", max_length=180)),
                (
                    "contact_hero_subtitle",
                    models.TextField(
                        default="برای هماهنگی بازدید، استعلام فایل های جدید یا مشاوره معاملات ملکی در تبریز با ما در ارتباط باشید."
                    ),
                ),
                (
                    "contact_form_title",
                    models.CharField(default="ارسال پیام و درخواست مشاوره", max_length=180),
                ),
                (
                    "contact_form_subtitle",
                    models.CharField(
                        default="شماره تماس و پیام خود را ثبت کنید تا کارشناسان دفتر مرکزی با شما تماس بگیرند.",
                        max_length=240,
                    ),
                ),
                (
                    "contact_office_info_title",
                    models.CharField(default="اطلاعات تماس و دفتر مرکزی", max_length=160),
                ),
                (
                    "contact_social_title",
                    models.CharField(default="شبکه های اجتماعی کاشانه", max_length=160),
                ),
                (
                    "contact_social_note",
                    models.CharField(
                        default="جهت دنبال کردن آگهی های جدید از لینک های رسمی زیر استفاده کنید.",
                        max_length=240,
                    ),
                ),
                (
                    "contact_map_title",
                    models.CharField(default="موقعیت دفتر روی نقشه", max_length=160),
                ),
                (
                    "contact_map_subtitle",
                    models.CharField(
                        default="نشانی تقریبی و محدوده دفتر مرکزی در تبریز", max_length=220
                    ),
                ),
            ],
            options={
                "db_table": "kashaneh_about_contact_configs",
            },
        ),
    ]
