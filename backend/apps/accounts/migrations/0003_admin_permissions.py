"""Add granular module permissions field to AdminUser."""
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_user_login_event"),
    ]

    operations = [
        migrations.AddField(
            model_name="adminuser",
            name="permissions",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
