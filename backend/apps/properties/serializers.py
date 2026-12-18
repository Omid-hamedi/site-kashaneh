"""Public and admin serializers strictly enforcing confidential separation and deal-specific pricing."""
from __future__ import annotations

from rest_framework import serializers

from apps.core.constants import CATEGORY_BY_SLUG, DEAL_TYPE_LABELS_FA
from apps.media_files.serializers import PropertyMediaSerializer

from .dynamic_fields import serialize_public_dynamic_values
from .models import (
    DynamicFieldDefinition,
    DynamicFieldOption,
    Property,
    PropertyCategory,
    PropertyConfidential,
    PropertyNegotiationLog,
    PropertyPriceHistory,
    PropertyStatusHistory,
    SavedLocation,
)
from .pricing import format_public_pricing_payload


class PropertyCategorySerializer(serializers.ModelSerializer):
    allowed_deals = serializers.SerializerMethodField()
    prefix = serializers.SerializerMethodField()
    route_path = serializers.SerializerMethodField()
    count = serializers.SerializerMethodField()

    class Meta:
        model = PropertyCategory
        fields = (
            "id",
            "slug",
            "title_fa",
            "subtitle_fa",
            "description_fa",
            "prefix",
            "route_path",
            "allowed_deals",
            "count",
            "sort_order",
        )

    def get_allowed_deals(self, obj: PropertyCategory) -> list[str]:
        cat_def = CATEGORY_BY_SLUG.get(obj.slug)
        return list(cat_def.allowed_deals) if cat_def else ["sale", "partnership"]

    def get_prefix(self, obj: PropertyCategory) -> str:
        cat_def = CATEGORY_BY_SLUG.get(obj.slug)
        return cat_def.default_prefix if cat_def else obj.slug.upper()[:3]

    def get_route_path(self, obj: PropertyCategory) -> str:
        return f"/properties/category/{obj.slug}"

    def get_count(self, obj: PropertyCategory) -> int:
        annotated = getattr(obj, "active_count", None)
        if annotated is not None:
            return int(annotated)
        return obj.properties.filter(status=Property.Status.ACTIVE, is_deleted=False).count()


class PropertyPublicSerializer(serializers.ModelSerializer):
    """Public read-only serializer. NEVER includes owner/exact-location/internal fields."""

    category = serializers.CharField(source="category.slug", read_only=True)
    category_title = serializers.CharField(source="category.title_fa", read_only=True)
    deal_type_label = serializers.SerializerMethodField()
    city = serializers.CharField(source="city.name", read_only=True)
    province = serializers.CharField(source="city.province.name", read_only=True)
    district = serializers.SerializerMethodField()
    pricing = serializers.SerializerMethodField()
    dynamic_fields = serializers.SerializerMethodField()
    coordinates = serializers.SerializerMethodField()
    public_latitude = serializers.SerializerMethodField()
    public_longitude = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = (
            "id",
            "code",
            "prefix",
            "slug",
            "title",
            "category",
            "category_title",
            "deal_type",
            "deal_type_label",
            "is_featured",
            "pricing",
            "area",
            "land_area",
            "province",
            "city",
            "district",
            "public_location_label",
            "location_selected",
            "public_latitude",
            "public_longitude",
            "boundary_polygon",
            "coordinates",
            "description",
            "seo_title",
            "seo_description",
            "seo_keywords",
            "og_title",
            "og_description",
            "og_image_url",
            "canonical_url",
            "schema_type",
            "no_index",
            "dynamic_fields",
            "media",
            "video_url",
            "video_title",
            "version",
            "views_count",
            "created_at",
            "updated_at",
        )

    def get_deal_type_label(self, obj: Property) -> str:
        return DEAL_TYPE_LABELS_FA.get(obj.deal_type, obj.deal_type)

    def get_district(self, obj: Property) -> str:
        return obj.district.name if obj.district else ""

    def get_pricing(self, obj: Property) -> dict:
        return format_public_pricing_payload(
            deal_type=obj.deal_type,
            price=obj.price,
            deposit=obj.deposit,
            monthly_rent=obj.monthly_rent,
            price_per_meter=obj.price_per_meter,
            partnership_terms=obj.partnership_terms,
        )

    def get_dynamic_fields(self, obj: Property) -> list[dict]:
        return serialize_public_dynamic_values(obj)

    def get_media(self, obj: Property) -> list[dict]:
        items = sorted(
            [m for m in obj.media_items.all() if not getattr(m, "is_deleted", False)],
            key=lambda m: (m.sort_order, m.created_at),
        )
        return PropertyMediaSerializer(items, many=True).data

    def _resolved_public_lat_lng(self, obj: Property) -> tuple[float, float] | None:
        pub_lat = obj.public_latitude if obj.public_latitude is not None else obj.approx_lat
        pub_lng = obj.public_longitude if obj.public_longitude is not None else obj.approx_lng
        if pub_lat is None or pub_lng is None:
            return None
        if not obj.location_selected and obj.approx_lat is None:
            return None
        return float(pub_lat), float(pub_lng)

    def get_public_latitude(self, obj: Property) -> float | None:
        resolved = self._resolved_public_lat_lng(obj)
        return resolved[0] if resolved else None

    def get_public_longitude(self, obj: Property) -> float | None:
        resolved = self._resolved_public_lat_lng(obj)
        return resolved[1] if resolved else None

    def get_coordinates(self, obj: Property) -> dict | None:
        resolved = self._resolved_public_lat_lng(obj)
        if not resolved:
            return None
        return {
            "lat": resolved[0],
            "lng": resolved[1],
            "is_approximate": True,
            "location_selected": True,
        }


class PropertyAdminListSerializer(PropertyPublicSerializer):
    """Admin serializer exposing lifecycle status and 24h pending deletion metadata."""

    assignee_username = serializers.SerializerMethodField()

    class Meta(PropertyPublicSerializer.Meta):
        fields = PropertyPublicSerializer.Meta.fields + (
            "status",
            "previous_publish_status",
            "pending_deletion_at",
            "scheduled_purge_at",
            "is_deleted",
            "deleted_at",
            "deleted_by_username",
            "delete_reason",
            "expires_at",
            "registration_date",
            "assignee_username",
        )

    def get_assignee_username(self, obj: Property) -> str:
        return obj.assignee_admin.username if obj.assignee_admin else ""


class PropertyWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=220)
    category = serializers.CharField(max_length=32)
    deal_type = serializers.ChoiceField(choices=Property.DealType.choices)
    status = serializers.ChoiceField(
        choices=Property.Status.choices, required=False, default=Property.Status.ACTIVE
    )
    is_featured = serializers.BooleanField(required=False, default=False)
    price = serializers.IntegerField(min_value=0, required=False, default=0)
    deposit = serializers.IntegerField(min_value=0, required=False, default=0)
    monthly_rent = serializers.IntegerField(min_value=0, required=False, default=0)
    price_per_meter = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    partnership_terms = serializers.DictField(required=False, default=dict)
    area = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    land_area = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    city_id = serializers.UUIDField()
    district_id = serializers.UUIDField(required=False, allow_null=True)
    public_location_label = serializers.CharField(max_length=220)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    expires_at = serializers.DateField(required=False, allow_null=True)
    registration_date = serializers.DateField(required=False, allow_null=True)
    assignee_admin_id = serializers.UUIDField(required=False, allow_null=True)
    dynamic_fields = serializers.DictField(required=False, default=dict)
    confidential = serializers.DictField(required=False, default=dict)
    location = serializers.DictField(required=False)
    latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    location_selected = serializers.BooleanField(required=False)
    boundary_polygon = serializers.ListField(required=False, default=list)
    slug = serializers.CharField(max_length=180, required=False, allow_blank=True)
    seo_title = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")
    seo_description = serializers.CharField(required=False, allow_blank=True, default="")
    seo_keywords = serializers.ListField(
        child=serializers.CharField(max_length=80), required=False, default=list
    )
    og_title = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")
    og_description = serializers.CharField(required=False, allow_blank=True, default="")
    og_image_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    canonical_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    schema_type = serializers.CharField(max_length=48, required=False, allow_blank=True, default="RealEstateListing")
    no_index = serializers.BooleanField(required=False, default=False)
    video_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    video_title = serializers.CharField(max_length=220, required=False, allow_blank=True, default="")
    version = serializers.IntegerField(min_value=1, required=False)
    expected_version = serializers.IntegerField(min_value=1, required=False)
    price_change_note = serializers.CharField(max_length=255, required=False, allow_blank=True)
    status_reason = serializers.CharField(max_length=255, required=False, allow_blank=True)


class PropertyLocationWriteSerializer(serializers.Serializer):
    property_id = serializers.UUIDField(required=False)
    latitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=-90,
        max_value=90,
        error_messages={
            "invalid": "فرمت عرض جغرافیایی نامعتبر است.",
            "min_value": "عرض جغرافیایی باید بین ۹۰- تا ۹۰+ درجه باشد.",
            "max_value": "عرض جغرافیایی باید بین ۹۰- تا ۹۰+ درجه باشد.",
            "required": "عرض جغرافیایی (latitude) الزامی است.",
        },
    )
    longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=-180,
        max_value=180,
        error_messages={
            "invalid": "فرمت طول جغرافیایی نامعتبر است.",
            "min_value": "طول جغرافیایی باید بین ۱۸۰- تا ۱۸۰+ درجه باشد.",
            "max_value": "طول جغرافیایی باید بین ۱۸۰- تا ۱۸۰+ درجه باشد.",
            "required": "طول جغرافیایی (longitude) الزامی است.",
        },
    )


class PropertyPriceUpdateSerializer(serializers.Serializer):
    price = serializers.IntegerField(min_value=0, required=False, default=0)
    deposit = serializers.IntegerField(min_value=0, required=False, default=0)
    monthly_rent = serializers.IntegerField(min_value=0, required=False, default=0)
    price_per_meter = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    version = serializers.IntegerField(min_value=1, required=False)
    expected_version = serializers.IntegerField(min_value=1, required=False)


class PropertyStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Property.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    version = serializers.IntegerField(min_value=1, required=False)
    expected_version = serializers.IntegerField(min_value=1, required=False)


class PropertyBulkStatusSerializer(serializers.Serializer):
    property_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100
    )
    status = serializers.ChoiceField(choices=Property.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class NegotiationLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.SerializerMethodField()

    class Meta:
        model = PropertyNegotiationLog
        fields = ("id", "summary", "actor_username", "created_at")

    def get_actor_username(self, obj: PropertyNegotiationLog) -> str:
        return obj.actor_admin.username if obj.actor_admin else ""


class PropertyConfidentialSerializer(serializers.ModelSerializer):
    negotiations = NegotiationLogSerializer(many=True, read_only=True)

    class Meta:
        model = PropertyConfidential
        fields = (
            "id",
            "owner_name",
            "owner_phone",
            "exact_address",
            "alley_plaque",
            "registry_section",
            "postal_code",
            "map_address",
            "map_notes",
            "latitude",
            "longitude",
            "exact_lat",
            "exact_lng",
            "geo_metadata",
            "parcel_polygon",
            "secondary_markers",
            "map_updated_at",
            "internal_notes",
            "negotiations",
            "updated_at",
        )


class PropertyConfidentialWriteSerializer(serializers.Serializer):
    owner_name = serializers.CharField(max_length=140, required=False, allow_blank=True)
    owner_phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    exact_address = serializers.CharField(required=False, allow_blank=True)
    alley_plaque = serializers.CharField(max_length=160, required=False, allow_blank=True)
    latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    exact_lat = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    exact_lng = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    geo_metadata = serializers.DictField(required=False, default=dict)
    parcel_polygon = serializers.ListField(required=False, default=list)
    secondary_markers = serializers.ListField(required=False, default=list)
    internal_notes = serializers.CharField(required=False, allow_blank=True)
    negotiation_summary = serializers.CharField(required=False, allow_blank=True)


class DynamicFieldOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = DynamicFieldOption
        fields = ("id", "value", "label_fa", "is_active", "sort_order")


class DynamicFieldDefinitionSerializer(serializers.ModelSerializer):
    category_slugs = serializers.SlugRelatedField(
        source="categories", slug_field="slug", many=True, read_only=True
    )
    options = DynamicFieldOptionSerializer(many=True, read_only=True)

    class Meta:
        model = DynamicFieldDefinition
        fields = (
            "id",
            "key",
            "label_fa",
            "field_type",
            "category_slugs",
            "is_active",
            "is_filterable",
            "is_public",
            "sort_order",
            "options",
        )


class DynamicFieldWriteSerializer(serializers.Serializer):
    key = serializers.SlugField(max_length=64)
    label_fa = serializers.CharField(max_length=120)
    field_type = serializers.ChoiceField(choices=DynamicFieldDefinition.FieldType.choices)
    category_slugs = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    is_active = serializers.BooleanField(default=True)
    is_filterable = serializers.BooleanField(default=False)
    is_public = serializers.BooleanField(default=True)
    sort_order = serializers.IntegerField(min_value=0, default=0)


class PropertyPriceHistorySerializer(serializers.ModelSerializer):
    changed_by_username = serializers.SerializerMethodField()

    class Meta:
        model = PropertyPriceHistory
        fields = (
            "id",
            "previous_price",
            "new_price",
            "previous_deposit",
            "new_deposit",
            "previous_monthly_rent",
            "new_monthly_rent",
            "changed_by_username",
            "note",
            "created_at",
        )

    def get_changed_by_username(self, obj: PropertyPriceHistory) -> str:
        return obj.changed_by.username if obj.changed_by else "system"


class PropertyStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_username = serializers.SerializerMethodField()

    class Meta:
        model = PropertyStatusHistory
        fields = ("id", "previous_status", "new_status", "changed_by_username", "reason", "created_at")

    def get_changed_by_username(self, obj: PropertyStatusHistory) -> str:
        return obj.changed_by.username if obj.changed_by else "system"


class SavedLocationSerializer(serializers.ModelSerializer):
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    created_by_username = serializers.SerializerMethodField()

    class Meta:
        model = SavedLocation
        fields = (
            "id",
            "name",
            "category",
            "address",
            "latitude",
            "longitude",
            "polygon",
            "description",
            "created_by",
            "created_by_username",
            "created_at",
            "updated_at",
        )

    def get_latitude(self, obj: SavedLocation) -> float:
        return float(obj.latitude)

    def get_longitude(self, obj: SavedLocation) -> float:
        return float(obj.longitude)

    def get_created_by_username(self, obj: SavedLocation) -> str:
        return obj.created_by.username if obj.created_by else ""


class SavedLocationWriteSerializer(serializers.Serializer):
    name = serializers.CharField(
        max_length=160,
        error_messages={
            "blank": "نام مکان الزامی است.",
            "required": "نام مکان الزامی است.",
            "max_length": "نام مکان نباید بیش از ۱۶۰ کاراکتر باشد.",
        },
    )
    latitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=-90,
        max_value=90,
        error_messages={
            "invalid": "فرمت عرض جغرافیایی نامعتبر است.",
            "min_value": "عرض جغرافیایی باید بین ۹۰- تا ۹۰+ درجه باشد.",
            "max_value": "عرض جغرافیایی باید بین ۹۰- تا ۹۰+ درجه باشد.",
            "required": "عرض جغرافیایی (latitude) الزامی است.",
        },
    )
    longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=-180,
        max_value=180,
        error_messages={
            "invalid": "فرمت طول جغرافیایی نامعتبر است.",
            "min_value": "طول جغرافیایی باید بین ۱۸۰- تا ۱۸۰+ درجه باشد.",
            "max_value": "طول جغرافیایی باید بین ۱۸۰- تا ۱۸۰+ درجه باشد.",
            "required": "طول جغرافیایی (longitude) الزامی است.",
        },
    )
    description = serializers.CharField(
        max_length=1000, required=False, allow_blank=True, default=""
    )
    category = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    address = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    polygon = serializers.ListField(required=False, default=list)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("نام مکان نمی تواند خالی باشد.")
        return clean

    def validate_description(self, value: str) -> str:
        return (value or "").strip()


class ConfidentialMapWriteSerializer(serializers.Serializer):
    latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=-90, max_value=90, required=False, allow_null=True
    )
    longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=-180, max_value=180, required=False, allow_null=True
    )
    clear_location = serializers.BooleanField(required=False, default=False)
    plaque_number = serializers.CharField(max_length=160, required=False, allow_blank=True)
    registry_section = serializers.CharField(max_length=160, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=32, required=False, allow_blank=True)
    map_address = serializers.CharField(max_length=500, required=False, allow_blank=True)
    map_notes = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    geo_metadata = serializers.DictField(required=False)
    parcel_polygon = serializers.ListField(required=False)
    secondary_markers = serializers.ListField(required=False)


class ConfidentialMapShareCreateSerializer(serializers.Serializer):
    access_mode = serializers.ChoiceField(
        choices=["authorized_admin", "passcode_protected"],
        default="authorized_admin",
    )
    passcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    expires_in_days = serializers.IntegerField(min_value=1, max_value=365, required=False, allow_null=True)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)
    label = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs.get("access_mode") == "passcode_protected":
            passcode = (attrs.get("passcode") or "").strip()
            if len(passcode) < 4:
                raise serializers.ValidationError(
                    {"passcode": "کد دسترسی برای لینک رمزدار باید حداقل ۴ کاراکتر باشد."}
                )
            attrs["passcode"] = passcode
        exp_at = attrs.get("expires_at")
        if exp_at is not None:
            from django.utils import timezone

            if exp_at <= timezone.now():
                raise serializers.ValidationError(
                    {"expires_at": "تاریخ انقضای لینک باید در آینده باشد."}
                )
        return attrs


class ConfidentialMapSharePatchSerializer(serializers.Serializer):
    is_active = serializers.BooleanField(required=False)
    label = serializers.CharField(max_length=140, required=False, allow_blank=True)


