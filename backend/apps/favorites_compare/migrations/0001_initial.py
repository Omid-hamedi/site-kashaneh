# Generated initial migration for apps.favorites_compare
from __future__ import annotations

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("properties", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Favorite",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("property", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="favorited_by", to="properties.property")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="favorites", to="accounts.customeruser")),
            ],
            options={"db_table": "kashaneh_favorites", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="CompareList",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("properties", models.ManyToManyField(blank=True, to="properties.property")),
                ("user", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="compare_lists", to="accounts.customeruser")),
            ],
            options={"db_table": "kashaneh_compare_lists"},
        ),
        migrations.AddConstraint(
            model_name="favorite",
            constraint=models.UniqueConstraint(fields=("user", "property"), name="uniq_customer_favorite_property"),
        ),
    ]
