"""Permanent property coding prefixes and immutable code registry."""
from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.models import UUIDTimeStampedModel


class PropertyPrefixConfig(UUIDTimeStampedModel):
    prefix = models.CharField(max_length=12, unique=True)
    category_slug = models.CharField(max_length=40, unique=True)
    title_fa = models.CharField(max_length=80)
    digits_count = models.PositiveSmallIntegerField(default=4)
    next_sequence = models.PositiveIntegerField(default=1001)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_property_prefix_configs"
        verbose_name = "تنظیم پیشوند کد"
        verbose_name_plural = "تنظیمات پیشوند کد"
        constraints = [
            models.CheckConstraint(
                condition=Q(digits_count__gte=3) & Q(digits_count__lte=8),
                name="chk_prefix_digits_range",
            ),
            models.CheckConstraint(
                condition=Q(next_sequence__gte=1),
                name="chk_prefix_next_seq_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.prefix} ({self.title_fa})"


class PropertyCodeRegistry(UUIDTimeStampedModel):
    """Permanent registry ensuring allocated codes are never reused even after permanent property deletion."""

    code = models.CharField(max_length=32, unique=True, db_index=True)
    prefix_config = models.ForeignKey(
        PropertyPrefixConfig, on_delete=models.PROTECT, related_name="allocated_codes"
    )
    prefix = models.CharField(max_length=12, db_index=True)
    sequence_number = models.PositiveIntegerField()
    property_id = models.UUIDField(null=True, blank=True, db_index=True)
    property_title_snapshot = models.CharField(max_length=220)
    allocated_by = models.ForeignKey(
        "accounts.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="allocated_property_codes",
    )

    class Meta:
        db_table = "kashaneh_property_code_registry"
        verbose_name = "سابقه کد ملک"
        verbose_name_plural = "سوابق کد ملک"
        constraints = [
            models.UniqueConstraint(
                fields=("prefix", "sequence_number"),
                name="uniq_prefix_sequence_code",
            ),
        ]

    def __str__(self) -> str:
        return self.code
