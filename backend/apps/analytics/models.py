"""Property view analytics with deduplication per 24h day."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class PropertyViewEvent(UUIDTimeStampedModel):
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="view_events"
    )
    viewer_fingerprint_hash = models.CharField(max_length=64, db_index=True)
    view_date = models.DateField(db_index=True)

    class Meta:
        db_table = "kashaneh_property_view_events"
        constraints = [
            models.UniqueConstraint(
                fields=("property", "viewer_fingerprint_hash", "view_date"),
                name="uniq_daily_property_view_fingerprint",
            ),
        ]
