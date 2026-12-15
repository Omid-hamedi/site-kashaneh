# Generated migration for CustomerAdRequest soft-delete recycle bin metadata
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("requests_flow", "0002_price_per_meter"),
    ]

    operations = [
        migrations.AddField(
            model_name="customeradrequest",
            name="is_deleted",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="customeradrequest",
            name="deleted_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(
            model_name="customeradrequest",
            name="deleted_by_username",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="customeradrequest",
            name="delete_reason",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="customeradrequest",
            name="previous_state_snapshot",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
