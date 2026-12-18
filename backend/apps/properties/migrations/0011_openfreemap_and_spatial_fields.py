"""OpenFreeMap + MapLibre migration: spatial polygon/marker fields, geo_metadata rename, MapSettingsConfig."""
from __future__ import annotations

import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0010_confidential_map_and_share_links"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="boundary_polygon",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.RenameField(
            model_name="propertyconfidential",
            old_name="neshan_metadata",
            new_name="geo_metadata",
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="parcel_polygon",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="propertyconfidential",
            name="secondary_markers",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="savedlocation",
            name="address",
            field=models.CharField(blank=True, default="", max_length=300),
        ),
        migrations.AddField(
            model_name="savedlocation",
            name="category",
            field=models.CharField(blank=True, default="", max_length=80),
        ),
        migrations.AddField(
            model_name="savedlocation",
            name="polygon",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.CreateModel(
            name="MapSettingsConfig",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("singleton_key", models.CharField(default="default", max_length=32, unique=True)),
                ("active_style_id", models.CharField(default="liberty", max_length=80)),
                ("styles", models.JSONField(blank=True, default=list)),
                ("default_center_lat", models.FloatField(default=38.0792)),
                ("default_center_lng", models.FloatField(default=46.2887)),
                ("default_zoom", models.PositiveSmallIntegerField(default=12)),
                ("min_zoom", models.PositiveSmallIntegerField(default=3)),
                ("max_zoom", models.PositiveSmallIntegerField(default=19)),
                ("default_pitch", models.FloatField(default=0.0)),
                ("default_bearing", models.FloatField(default=0.0)),
                ("allow_rotation", models.BooleanField(default=True)),
                ("allow_pitch", models.BooleanField(default=True)),
                ("show_labels", models.BooleanField(default=True)),
                ("show_street_names", models.BooleanField(default=True)),
                ("show_place_names", models.BooleanField(default=True)),
                ("show_3d_buildings", models.BooleanField(default=True)),
                ("show_markers", models.BooleanField(default=True)),
                ("show_controls", models.BooleanField(default=True)),
                ("show_zoom_control", models.BooleanField(default=True)),
                ("show_compass_control", models.BooleanField(default=True)),
                ("show_fullscreen_control", models.BooleanField(default=True)),
                ("show_scale_control", models.BooleanField(default=True)),
                ("enable_geolocation", models.BooleanField(default=True)),
                ("enable_routing", models.BooleanField(default=True)),
                ("enable_measurement", models.BooleanField(default=True)),
                ("enable_polygon_draw", models.BooleanField(default=True)),
                ("enable_boundary_overlay", models.BooleanField(default=True)),
                ("mobile_default_zoom", models.PositiveSmallIntegerField(default=11)),
                ("mobile_compact_controls", models.BooleanField(default=True)),
                ("mobile_show_tools", models.BooleanField(default=True)),
                ("geocoding_provider", models.CharField(default="nominatim", max_length=24)),
                ("custom_geocoding_url", models.CharField(blank=True, default="", max_length=400)),
                ("routing_provider", models.CharField(default="osrm", max_length=24)),
                ("custom_routing_url", models.CharField(blank=True, default="", max_length=400)),
                ("updated_by_label", models.CharField(blank=True, default="", max_length=120)),
            ],
            options={
                "verbose_name": "تنظیمات نقشه OpenFreeMap",
                "verbose_name_plural": "تنظیمات نقشه OpenFreeMap",
                "db_table": "kashaneh_map_settings_config",
            },
        ),
    ]
