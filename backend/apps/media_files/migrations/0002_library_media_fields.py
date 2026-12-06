# Generated migration adding nullable property, scope, and title to PropertyMedia
from __future__ import annotations

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("media_files", "0001_initial"), ("properties", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="propertymedia",
            name="property",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="media_items",
                to="properties.property",
            ),
        ),
        migrations.AddField(
            model_name="propertymedia",
            name="scope",
            field=models.CharField(
                choices=[
                    ("property", "فایل ملک"),
                    ("library", "کتابخانه رسانه"),
                    ("cms", "اسلاید و صفحات سایت"),
                    ("brand_logo", "نشان برند"),
                    ("request", "درخواست مشتری"),
                ],
                db_index=True,
                default="property",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="propertymedia",
            name="title",
            field=models.CharField(blank=True, max_length=180),
        ),
    ]
