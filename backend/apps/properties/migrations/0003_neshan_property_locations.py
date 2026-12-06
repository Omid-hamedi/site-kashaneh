# Backward-compatible migration adding Neshan Maps public & exact location fields
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

from django.db import migrations, models


def backfill_property_locations(apps, schema_editor) -> None:
    Property = apps.get_model("properties", "Property")
    PropertyConfidential = apps.get_model("properties", "PropertyConfidential")

    conf_by_prop = {
        c.property_id: c
        for c in PropertyConfidential.objects.all()
    }

    for prop in Property.objects.all():
        conf = conf_by_prop.get(prop.id)
        exact_lat = getattr(conf, "exact_lat", None) if conf else None
        exact_lng = getattr(conf, "exact_lng", None) if conf else None

        if conf and exact_lat is not None and exact_lng is not None:
            conf.latitude = exact_lat
            conf.longitude = exact_lng
            conf.save(update_fields=["latitude", "longitude"])

        pub_lat = prop.approx_lat
        pub_lng = prop.approx_lng
        if pub_lat is None and exact_lat is not None:
            pub_lat = Decimal(str(exact_lat)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if pub_lng is None and exact_lng is not None:
            pub_lng = Decimal(str(exact_lng)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        has_location = (
            (pub_lat is not None and pub_lng is not None)
            or (exact_lat is not None and exact_lng is not None)
        )
        prop.public_latitude = pub_lat
        prop.public_longitude = pub_lng
        prop.approx_lat = pub_lat
        prop.approx_lng = pub_lng
        prop.location_selected = bool(has_location)
        prop.save(
            update_fields=[
                "public_latitude",
                "public_longitude",
                "approx_lat",
                "approx_lng",
                "location_selected",
            ]
        )


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0002_remove_partnership_deed_option"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="location_selected",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="property",
            name="public_latitude",
            field=models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True),
        ),
        migrations.AddField(
            model_name="property",
            name="public_longitude",
            field=models.DecimalField(blank=True, decimal_places=3, max_digits=7, null=True),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="latitude",
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="longitude",
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True),
        ),
        migrations.RunPython(backfill_property_locations, migrations.RunPython.noop),
    ]
