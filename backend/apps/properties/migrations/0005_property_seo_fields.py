"""Add per-property SEO, Open Graph, canonical URL, schema_type, and no_index fields."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0004_saved_location"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="seo_title",
            field=models.CharField(blank=True, max_length=160),
        ),
        migrations.AddField(
            model_name="property",
            name="seo_description",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="property",
            name="seo_keywords",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="property",
            name="og_title",
            field=models.CharField(blank=True, max_length=160),
        ),
        migrations.AddField(
            model_name="property",
            name="og_description",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="property",
            name="og_image_url",
            field=models.CharField(blank=True, max_length=500),
        ),
        migrations.AddField(
            model_name="property",
            name="canonical_url",
            field=models.CharField(blank=True, max_length=500),
        ),
        migrations.AddField(
            model_name="property",
            name="schema_type",
            field=models.CharField(blank=True, default="RealEstateListing", max_length=48),
        ),
        migrations.AddField(
            model_name="property",
            name="no_index",
            field=models.BooleanField(default=False),
        ),
    ]
