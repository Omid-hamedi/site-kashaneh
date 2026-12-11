"""Add advanced 13-point SEO settings fields to SeoSettings."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0007_ad_templates_and_chatbot_drafts"),
    ]

    operations = [
        migrations.AddField(
            model_name="seosettings",
            name="default_keywords",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="default_og_title",
            field=models.CharField(blank=True, max_length=160),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="default_og_description",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="og_default_image",
            field=models.CharField(blank=True, max_length=500),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="property_title_pattern",
            field=models.CharField(
                default="{deal_type} {category} {area} متری در {district} {city} | املاک کاشانه",
                max_length=200,
            ),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="property_description_pattern",
            field=models.TextField(
                default="{deal_type} {category} با کد {code} در محدوده {district} {city}. {price_text}. برای مشاهده تصاویر و جزییات کامل کلیک کنید."
            ),
        ),
        migrations.AddField(
            model_name="seosettings",
            name="default_schema_type",
            field=models.CharField(default="RealEstateAgent", max_length=48),
        ),
    ]
