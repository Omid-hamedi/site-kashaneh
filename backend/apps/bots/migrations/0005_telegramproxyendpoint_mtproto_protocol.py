# Generated migration for storing MTProto reference entries cleanly in TelegramProxyEndpoint
from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("bots", "0004_external_connections_proxy"),
    ]

    operations = [
        migrations.AlterField(
            model_name="telegramproxyendpoint",
            name="protocol",
            field=models.CharField(
                choices=[
                    ("socks5", "SOCKS5"),
                    ("socks5h", "SOCKS5 (DNS از طریق پروکسی)"),
                    ("http", "HTTP Proxy"),
                    ("https", "HTTPS Proxy"),
                    ("mtproto", "MTProto (کلاینت تلگرام - عدم پشتیبانی Bot API)"),
                ],
                default="socks5",
                max_length=16,
            ),
        ),
    ]
