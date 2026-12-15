"""Add favicon scope choice and SHA-256 content_hash index to PropertyMedia."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("media_files", "0002_library_media_fields"),
    ]

    operations = [
        migrations.AlterField(
            model_name="propertymedia",
            name="scope",
            field=models.CharField(
                choices=[
                    ("property", "فایل ملک"),
                    ("library", "کتابخانه رسانه"),
                    ("cms", "اسلاید و صفحات سایت"),
                    ("brand_logo", "نشان برند"),
                    ("favicon", "آیکون سایت (Favicon)"),
                    ("request", "درخواست مشتری"),
                ],
                db_index=True,
                default="property",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="propertymedia",
            name="content_hash",
            field=models.CharField(blank=True, db_index=True, max_length=64),
        ),
    ]
