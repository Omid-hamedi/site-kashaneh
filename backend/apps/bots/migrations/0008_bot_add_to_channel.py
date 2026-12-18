from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("bots", "0007_bot_token_encrypted"),
    ]

    operations = [
        migrations.AddField(
            model_name="botchannelconfig",
            name="add_to_channel_enabled",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="connected_channels",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
