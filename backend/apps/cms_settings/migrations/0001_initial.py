# Generated initial migration for apps.cms_settings
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [("properties", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="SiteSettings",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("brand_name", models.CharField(default="املاک کاشانه", max_length=120)),
                ("tagline", models.CharField(blank=True, max_length=220)),
                ("primary_color", models.CharField(default="#0B1F3A", max_length=16)),
                ("secondary_color", models.CharField(default="#C59B27", max_length=16)),
                ("main_phone", models.CharField(blank=True, max_length=64)),
                ("support_phone", models.CharField(blank=True, max_length=64)),
                ("office_phone", models.CharField(blank=True, max_length=64)),
                ("support_email", models.EmailField(blank=True, max_length=254)),
                ("office_address", models.TextField(blank=True)),
                ("working_hours", models.CharField(blank=True, max_length=180)),
                ("whatsapp_url", models.URLField(blank=True)),
                ("telegram_url", models.URLField(blank=True)),
                ("rubika_url", models.URLField(blank=True)),
                ("instagram_url", models.URLField(blank=True)),
                ("office_map_configured", models.BooleanField(default=False)),
                ("default_map_center", models.CharField(default="38.0792,46.2887", max_length=40)),
                ("default_map_zoom", models.PositiveSmallIntegerField(default=12)),
                ("max_images_per_property", models.PositiveSmallIntegerField(default=30)),
                ("max_video_size_mb", models.PositiveSmallIntegerField(default=100)),
                ("items_per_page", models.PositiveSmallIntegerField(default=9)),
                ("maintenance_mode", models.BooleanField(default=False)),
            ],
            options={"db_table": "kashaneh_site_settings"},
        ),
        migrations.CreateModel(
            name="CommissionConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("sale_percent_rate", models.DecimalField(decimal_places=2, default=0.5, max_digits=5)),
                ("rent_month_factor", models.DecimalField(decimal_places=2, default=0.25, max_digits=5)),
                ("tax_percent", models.DecimalField(decimal_places=2, default=10.0, max_digits=5)),
                ("configurable_note", models.TextField(blank=True)),
            ],
            options={"db_table": "kashaneh_commission_configs"},
        ),
        migrations.CreateModel(
            name="SeoSettings",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("site_title_template", models.CharField(default="{title} | املاک کاشانه", max_length=160)),
                ("default_title", models.CharField(default="املاک کاشانه | سامانه هوشمند املاک تبریز", max_length=160)),
                ("default_description", models.TextField(blank=True)),
                ("og_site_name", models.CharField(default="املاک کاشانه", max_length=120)),
                ("enable_schema_markup", models.BooleanField(default=True)),
                ("enable_canonical_urls", models.BooleanField(default=True)),
                ("auto_generate_sitemap", models.BooleanField(default=True)),
                ("robots_txt", models.TextField(blank=True)),
            ],
            options={"db_table": "kashaneh_seo_settings"},
        ),
        migrations.CreateModel(
            name="HomepageConfig",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("singleton_key", models.CharField(default="default", max_length=24, unique=True)),
                ("hero_badge_text", models.CharField(blank=True, max_length=140)),
                ("featured_title", models.CharField(default="فایل های ویژه کاشانه", max_length=140)),
                ("featured_subtitle", models.CharField(blank=True, max_length=220)),
                ("latest_title", models.CharField(default="جدیدترین فایل های ثبت شده", max_length=140)),
                ("about_heading", models.CharField(blank=True, max_length=160)),
                ("about_summary", models.TextField(blank=True)),
                ("about_history_text", models.TextField(blank=True)),
                ("footer_tagline", models.CharField(blank=True, max_length=220)),
                ("footer_legal_note", models.TextField(blank=True)),
                ("featured_properties", models.ManyToManyField(blank=True, related_name="featured_on_homepage", to="properties.property")),
                ("latest_properties", models.ManyToManyField(blank=True, related_name="latest_on_homepage", to="properties.property")),
            ],
            options={"db_table": "kashaneh_homepage_configs"},
        ),
        migrations.CreateModel(
            name="HeroSlide",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=180)),
                ("subtitle", models.CharField(blank=True, max_length=240)),
                ("cta_label", models.CharField(default="مشاهده فایل ها", max_length=60)),
                ("cta_link", models.CharField(default="/properties", max_length=220)),
                ("image_url", models.CharField(blank=True, max_length=320)),
                ("property_code", models.CharField(blank=True, max_length=32)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
                ("is_active", models.BooleanField(default=True)),
                ("homepage", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="hero_slides", to="cms_settings.homepageconfig")),
            ],
            options={"db_table": "kashaneh_hero_slides", "ordering": ["sort_order", "created_at"]},
        ),
        migrations.CreateModel(
            name="Testimonial",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("author_name", models.CharField(max_length=120)),
                ("role_or_district", models.CharField(blank=True, max_length=120)),
                ("deal_summary", models.CharField(blank=True, max_length=180)),
                ("quote", models.TextField()),
                ("approved", models.BooleanField(db_index=True, default=False)),
                ("sort_order", models.PositiveSmallIntegerField(default=0)),
            ],
            options={"db_table": "kashaneh_testimonials", "ordering": ["sort_order", "-created_at"]},
        ),
    ]
