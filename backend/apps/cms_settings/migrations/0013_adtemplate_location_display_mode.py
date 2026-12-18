# Generated manually for Kashaneh v7 OpenFreeMap ad template location controls
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cms_settings", "0012_chatbot_divar_prompt"),
    ]

    operations = [
        migrations.AddField(
            model_name="adtemplate",
            name="location_display_mode",
            field=models.CharField(default="approximate", max_length=24),
        ),
        migrations.AddField(
            model_name="adtemplate",
            name="include_map_link",
            field=models.BooleanField(default=True),
        ),
    ]
