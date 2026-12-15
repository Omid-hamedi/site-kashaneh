"""Property, library, CMS, and brand emblem media models with random storage keys."""
from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.models import UUIDTimeStampedModel


class PropertyMedia(UUIDTimeStampedModel):
    class MediaType(models.TextChoices):
        IMAGE = "image", "تصویر"
        VIDEO = "video", "ویدئو"

    class Scope(models.TextChoices):
        PROPERTY = "property", "فایل ملک"
        LIBRARY = "library", "کتابخانه رسانه"
        CMS = "cms", "اسلاید و صفحات سایت"
        BRAND_LOGO = "brand_logo", "نشان برند"
        FAVICON = "favicon", "آیکون سایت (Favicon)"
        REQUEST = "request", "درخواست مشتری"

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.CASCADE,
        related_name="media_items",
        null=True,
        blank=True,
    )
    scope = models.CharField(
        max_length=20,
        choices=Scope.choices,
        default=Scope.PROPERTY,
        db_index=True,
    )
    title = models.CharField(max_length=180, blank=True)
    media_type = models.CharField(max_length=12, choices=MediaType.choices)
    storage_key = models.CharField(max_length=255, unique=True)
    optimized_key = models.CharField(max_length=255, blank=True)
    thumbnail_key = models.CharField(max_length=255, blank=True)
    mime_type = models.CharField(max_length=64)
    file_size_bytes = models.BigIntegerField(default=0)
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    duration_sec = models.PositiveIntegerField(null=True, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_primary = models.BooleanField(default=False)
    alt_text = models.CharField(max_length=220, blank=True)
    content_hash = models.CharField(max_length=64, blank=True, db_index=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_property_media"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(file_size_bytes__gte=0),
                name="chk_media_size_nonneg",
            ),
        ]

    def __str__(self) -> str:
        prefix = self.property.code if self.property_id else self.scope
        return f"{prefix} - {self.title or self.media_type} ({self.sort_order})"
