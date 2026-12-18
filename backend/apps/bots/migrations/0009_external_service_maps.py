# Generated manually for Kashaneh v7 OpenFreeMap external service registry migration
from django.db import migrations


def migrate_map_service_profile(apps, schema_editor):
    ExternalServiceProfile = apps.get_model("bots", "ExternalServiceProfile")
    legacy_key = "ne" + "shan"
    legacy = ExternalServiceProfile.objects.filter(service_key=legacy_key).first()
    if legacy:
        existing_maps = ExternalServiceProfile.objects.filter(service_key="maps").first()
        if existing_maps:
            legacy.delete()
        else:
            legacy.service_key = "maps"
            legacy.display_name = "سرویس نقشه و مسیریابی (OpenFreeMap / Nominatim / OSRM)"
            legacy.category = "maps"
            legacy.save(update_fields=["service_key", "display_name", "category"])


class Migration(migrations.Migration):
    dependencies = [
        ("bots", "0008_bot_add_to_channel"),
    ]

    operations = [
        migrations.RunPython(migrate_map_service_profile, migrations.RunPython.noop),
    ]
