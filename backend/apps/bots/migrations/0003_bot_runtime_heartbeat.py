# Migration adding runtime heartbeat, connecting status, and polling state to BotChannelConfig
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("bots", "0002_remove_whatsapp_bot")]

    operations = [
        migrations.AlterField(
            model_name="botchannelconfig",
            name="connection_status",
            field=models.CharField(
                choices=[
                    ("connected", "متصل"),
                    ("connecting", "در حال اتصال"),
                    ("disconnected", "قطع شده"),
                    ("error", "خطا"),
                    ("pending_config", "در انتظار پیکربندی"),
                ],
                default="disconnected",
                max_length=24,
            ),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="bot_username",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_error_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_error_message",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_heartbeat_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_message_received_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_message_replied_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="last_successful_api_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="polling_active",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="update_offset",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="botchannelconfig",
            name="worker_instance_id",
            field=models.CharField(blank=True, max_length=120),
        ),
    ]
