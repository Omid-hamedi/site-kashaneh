"""Property, dynamic fields, price/status history, and isolated confidential models."""
from __future__ import annotations

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.constants import validate_category_and_deal_type
from apps.core.models import UUIDTimeStampedModel


class PropertyCategory(UUIDTimeStampedModel):
    slug = models.CharField(max_length=32, unique=True)
    title_fa = models.CharField(max_length=80)
    subtitle_fa = models.CharField(max_length=160, blank=True)
    description_fa = models.TextField(blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_property_categories"
        ordering = ["sort_order", "title_fa"]
        verbose_name = "دسته ملک"
        verbose_name_plural = "دسته های ملک"

    def __str__(self) -> str:
        return self.title_fa


class Property(UUIDTimeStampedModel):
    """Publicly addressable property record (contains ZERO confidential owner/address fields)."""

    class DealType(models.TextChoices):
        SALE = "sale", "خرید"
        PRESALE = "presale", "پیش خرید"
        MORTGAGE = "mortgage", "رهن کامل"
        RENT = "rent", "رهن و اجاره"
        PARTNERSHIP = "partnership", "مشارکت"

    class Status(models.TextChoices):
        ACTIVE = "active", "فعال"
        INACTIVE = "inactive", "غیرفعال"
        SOLD = "sold", "فروخته شده"
        RENTED = "rented", "اجاره رفته"
        ARCHIVED = "archived", "آرشیوشده"
        PENDING_DELETION = "pending_deletion", "در انتظار حذف"

    code = models.CharField(max_length=32, unique=True, db_index=True)
    prefix = models.CharField(max_length=12, db_index=True)
    slug = models.SlugField(max_length=180, unique=True, allow_unicode=True)
    title = models.CharField(max_length=220)
    category = models.ForeignKey(
        PropertyCategory, on_delete=models.PROTECT, related_name="properties"
    )
    deal_type = models.CharField(max_length=20, choices=DealType.choices, db_index=True)
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.ACTIVE, db_index=True
    )
    previous_publish_status = models.CharField(max_length=24, blank=True)
    is_featured = models.BooleanField(default=False, db_index=True)

    # Uniform currency unit: Toman (IRT)
    price = models.BigIntegerField(default=0)
    deposit = models.BigIntegerField(default=0)
    monthly_rent = models.BigIntegerField(default=0)
    price_per_meter = models.BigIntegerField(default=0)
    partnership_terms = models.JSONField(default=dict, blank=True)

    area = models.PositiveIntegerField(null=True, blank=True)
    land_area = models.PositiveIntegerField(null=True, blank=True)

    city = models.ForeignKey(
        "locations.City", on_delete=models.PROTECT, related_name="properties"
    )
    district = models.ForeignKey(
        "locations.District",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="properties",
    )
    public_location_label = models.CharField(max_length=220)
    location_selected = models.BooleanField(default=False, db_index=True)
    # Approximate public coordinates ONLY (rounded/coarse; never exact plaque coordinate)
    public_latitude = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    public_longitude = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    approx_lat = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    approx_lng = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)

    description = models.TextField(blank=True)
    seo_title = models.CharField(max_length=160, blank=True)
    seo_description = models.TextField(blank=True)
    seo_keywords = models.JSONField(default=list, blank=True)
    og_title = models.CharField(max_length=160, blank=True)
    og_description = models.TextField(blank=True)
    og_image_url = models.CharField(max_length=500, blank=True)
    canonical_url = models.CharField(max_length=500, blank=True)
    schema_type = models.CharField(max_length=48, default="RealEstateListing", blank=True)
    no_index = models.BooleanField(default=False)
    views_count = models.PositiveIntegerField(default=0)
    version = models.PositiveIntegerField(default=1)
    video_url = models.CharField(max_length=500, blank=True, default="")
    video_title = models.CharField(max_length=220, blank=True, default="")
    expires_at = models.DateField(null=True, blank=True)
    pending_deletion_at = models.DateTimeField(null=True, blank=True)
    scheduled_purge_at = models.DateTimeField(null=True, blank=True, db_index=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    created_by_admin = models.ForeignKey(
        "accounts.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_properties",
    )
    assignee_admin = models.ForeignKey(
        "accounts.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_properties",
    )

    class Meta:
        db_table = "kashaneh_properties"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=("status", "is_featured", "-created_at")),
            models.Index(fields=("category", "deal_type", "status")),
            models.Index(fields=("city", "district", "status")),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name="chk_prop_price_nonneg"),
            models.CheckConstraint(condition=Q(deposit__gte=0), name="chk_prop_deposit_nonneg"),
            models.CheckConstraint(
                condition=Q(monthly_rent__gte=0), name="chk_prop_monthly_rent_nonneg"
            ),
            models.CheckConstraint(
                condition=Q(price_per_meter__gte=0), name="chk_prop_ppm_nonneg"
            ),
        ]

    def clean(self) -> None:
        super().clean()
        if self.category_id:
            try:
                validate_category_and_deal_type(self.category.slug, self.deal_type)
            except ValueError as exc:
                raise ValidationError({"deal_type": str(exc)}) from exc

        if self.deal_type == self.DealType.MORTGAGE and self.monthly_rent > 0:
            raise ValidationError({"monthly_rent": "در رهن کامل مبلغ اجاره ماهانه باید صفر باشد."})

    def __str__(self) -> str:
        return f"{self.code} - {self.title}"


class PropertyConfidential(UUIDTimeStampedModel):
    """Strictly isolated confidential owner and exact location table within PostgreSQL."""

    property = models.OneToOneField(
        Property, on_delete=models.CASCADE, related_name="confidential"
    )
    owner_name = models.CharField(max_length=140)
    owner_phone = models.CharField(max_length=32)
    exact_address = models.TextField()
    alley_plaque = models.CharField(max_length=160, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    exact_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    exact_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    internal_notes = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_property_confidential"
        verbose_name = "اطلاعات محرمانه ملک"
        verbose_name_plural = "اطلاعات محرمانه املاک"

    def __str__(self) -> str:
        return f"Confidential({self.property.code})"


class PropertyNegotiationLog(UUIDTimeStampedModel):
    confidential = models.ForeignKey(
        PropertyConfidential, on_delete=models.CASCADE, related_name="negotiations"
    )
    summary = models.TextField()
    actor_admin = models.ForeignKey(
        "accounts.AdminUser", on_delete=models.SET_NULL, null=True, blank=True
    )
    recorded_at_label = models.CharField(max_length=40, blank=True)

    class Meta:
        db_table = "kashaneh_property_negotiations"
        ordering = ["-created_at"]


class DynamicFieldDefinition(UUIDTimeStampedModel):
    class FieldType(models.TextChoices):
        INTEGER = "integer", "عددی"
        BOOLEAN = "boolean", "بله / خیر"
        SELECT = "select", "گزینه ای"
        TEXT = "text", "متنی"

    key = models.CharField(max_length=64, unique=True)
    label_fa = models.CharField(max_length=120)
    field_type = models.CharField(max_length=16, choices=FieldType.choices)
    categories = models.ManyToManyField(
        PropertyCategory, related_name="dynamic_fields", blank=True
    )
    is_active = models.BooleanField(default=True)
    is_filterable = models.BooleanField(default=False)
    is_public = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "kashaneh_dynamic_field_definitions"
        ordering = ["sort_order", "key"]

    def __str__(self) -> str:
        return f"{self.label_fa} ({self.key})"


class DynamicFieldOption(UUIDTimeStampedModel):
    field = models.ForeignKey(
        DynamicFieldDefinition, on_delete=models.CASCADE, related_name="options"
    )
    value = models.CharField(max_length=80)
    label_fa = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "kashaneh_dynamic_field_options"
        ordering = ["sort_order", "label_fa"]
        constraints = [
            models.UniqueConstraint(
                fields=("field", "value"), name="uniq_dynamic_option_value"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.field.key}:{self.label_fa}"


class PropertyDynamicValue(UUIDTimeStampedModel):
    """Stores dynamic attribute values safely without losing prior values when a field is disabled."""

    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="dynamic_values"
    )
    field = models.ForeignKey(
        DynamicFieldDefinition, on_delete=models.PROTECT, related_name="property_values"
    )
    value_int = models.IntegerField(null=True, blank=True)
    value_bool = models.BooleanField(null=True, blank=True)
    value_text = models.TextField(blank=True)
    selected_option = models.ForeignKey(
        DynamicFieldOption, on_delete=models.PROTECT, null=True, blank=True
    )

    class Meta:
        db_table = "kashaneh_property_dynamic_values"
        constraints = [
            models.UniqueConstraint(
                fields=("property", "field"), name="uniq_property_dynamic_field"
            ),
        ]


class PropertyPriceHistory(UUIDTimeStampedModel):
    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="price_history"
    )
    previous_price = models.BigIntegerField(default=0)
    new_price = models.BigIntegerField(default=0)
    previous_deposit = models.BigIntegerField(default=0)
    new_deposit = models.BigIntegerField(default=0)
    previous_monthly_rent = models.BigIntegerField(default=0)
    new_monthly_rent = models.BigIntegerField(default=0)
    changed_by = models.ForeignKey(
        "accounts.AdminUser", on_delete=models.SET_NULL, null=True, blank=True
    )
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = "kashaneh_property_price_history"
        ordering = ["-created_at"]


class PropertyStatusHistory(UUIDTimeStampedModel):
    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="status_history"
    )
    previous_status = models.CharField(max_length=24)
    new_status = models.CharField(max_length=24)
    changed_by = models.ForeignKey(
        "accounts.AdminUser", on_delete=models.SET_NULL, null=True, blank=True
    )
    reason = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = "kashaneh_property_status_history"
        ordering = ["-created_at"]


class SavedLocation(UUIDTimeStampedModel):
    """Independent administrative saved locations table (never coupled to Property rows)."""

    name = models.CharField(max_length=160, db_index=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        "accounts.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="saved_locations",
    )
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_saved_locations"
        ordering = ["-created_at"]
        verbose_name = "مکان ذخیره شده"
        verbose_name_plural = "مکان های ذخیره شده"

    def __str__(self) -> str:
        return f"{self.name} ({self.latitude}, {self.longitude})"

