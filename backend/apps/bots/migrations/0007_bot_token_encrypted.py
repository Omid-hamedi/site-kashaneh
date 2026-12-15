# Migration adding encrypted bot_token_encrypted column to BotChannelConfig
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("bots", "0006_telegram_supplemental_telethon"),
    ]

    operations = [
        migrations.AddField(
            model_name="botchannelconfig",
            name="bot_token_encrypted",
            field=models.TextField(blank=True),
        ),
    ]
