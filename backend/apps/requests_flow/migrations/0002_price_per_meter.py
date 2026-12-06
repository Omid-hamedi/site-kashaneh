# Generated migration for CustomerAdRequest.proposed_price_per_meter
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("requests_flow", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="customeradrequest",
            name="proposed_price_per_meter",
            field=models.BigIntegerField(default=0),
        ),
    ]
