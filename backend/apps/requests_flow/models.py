"""Customer property submission request model."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class CustomerAdRequest(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING_REVIEW = "pending_review", "در انتظار بررسی"
        COORDINATING = "coordinating", "در حال هماهنگی"
        NEEDS_INFO = "needs_info", "نیازمند تکمیل اطلاعات"
        APPROVED = "approved", "تایید شده"
        REJECTED = "rejected", "رد شده"
        CONVERTED = "converted", "تبدیل شده به آگهی"

    tracking_code = models.CharField(max_length=32, unique=True, db_index=True)
    user = models.ForeignKey(
        "accounts.CustomerUser", on_delete=models.CASCADE, related_name="ad_requests"
    )
    requester_name = models.CharField(max_length=140)
    requester_phone = models.CharField(max_length=15)

    category = models.ForeignKey("properties.PropertyCategory", on_delete=models.PROTECT)
    deal_type = models.CharField(max_length=20)
    city = models.ForeignKey("locations.City", on_delete=models.PROTECT)
    district_name = models.CharField(max_length=120, blank=True)
    area = models.PositiveIntegerField(null=True, blank=True)
    proposed_price = models.BigIntegerField(default=0)
    proposed_price_per_meter = models.BigIntegerField(default=0)
    deposit = models.BigIntegerField(default=0)
    monthly_rent = models.BigIntegerField(default=0)
    year_built = models.PositiveSmallIntegerField(null=True, blank=True)
    document_type_label = models.CharField(max_length=80, blank=True)
    features = models.JSONField(default=list, blank=True)
    additional_description = models.TextField(blank=True)

    # Confidential submission details accessible only to authorized admins
    exact_address = models.TextField()
    exact_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    exact_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    internal_notes = models.TextField(blank=True)

    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.PENDING_REVIEW, db_index=True
    )
    status_reason_or_note = models.TextField(blank=True)
    converted_property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="source_requests",
    )
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_customer_ad_requests"
        ordering = ["-created_at"]
