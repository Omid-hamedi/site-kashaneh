# Migration removing WhatsApp bot platform choice and purging legacy whatsapp rows
from __future__ import annotations

from django.db import migrations, models


def purge_whatsapp_bot_rows(apps, schema_editor):
    BotChannelConfig = apps.get_model("bots", "BotChannelConfig")
    PublicationJob = apps.get_model("bots", "PublicationJob")
    PublicationJob.objects.filter(platform="whatsapp").delete()
    BotChannelConfig.objects.filter(platform="whatsapp").delete()


class Migration(migrations.Migration):
    dependencies = [("bots", "0001_initial")]

    operations = [
        migrations.RunPython(purge_whatsapp_bot_rows, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="botchannelconfig",
            name="platform",
            field=models.CharField(
                choices=[("telegram", "تلگرام"), ("rubika", "روبیکا")],
                max_length=16,
                unique=True,
            ),
        ),
        migrations.AlterField(
            model_name="publicationjob",
            name="platform",
            field=models.CharField(
                choices=[("telegram", "تلگرام"), ("rubika", "روبیکا")],
                max_length=16,
            ),
        ),
    ]
