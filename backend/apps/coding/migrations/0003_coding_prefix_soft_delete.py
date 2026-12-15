# Generated migration for PropertyPrefixConfig soft-delete recycle bin metadata
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("coding", "0002_coding_structure_and_templates"),
    ]

    operations = [
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="is_deleted",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="deleted_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="deleted_by_username",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="delete_reason",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="propertyprefixconfig",
            name="previous_state_snapshot",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
