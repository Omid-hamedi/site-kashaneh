"""Authenticated user favorites and property comparison models."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class Favorite(UUIDTimeStampedModel):
    """Favorites bound strictly to authenticated CustomerUser (no guest storage)."""

    user = models.ForeignKey(
        "accounts.CustomerUser", on_delete=models.CASCADE, related_name="favorites"
    )
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="favorited_by"
    )

    class Meta:
        db_table = "kashaneh_favorites"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("user", "property"), name="uniq_customer_favorite_property"
            ),
        ]


class CompareList(UUIDTimeStampedModel):
    user = models.ForeignKey(
        "accounts.CustomerUser",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="compare_lists",
    )
    properties = models.ManyToManyField("properties.Property", blank=True)

    class Meta:
        db_table = "kashaneh_compare_lists"
