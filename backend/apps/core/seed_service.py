"""Idempotent base-data seeding specifications and Django ORM loader for Stage 3."""
from __future__ import annotations

from dataclasses import dataclass

from apps.core.constants import (
    DEFAULT_CITY,
    DEFAULT_PROVINCE,
    ORDERED_CATEGORY_DEFINITIONS,
)
from config.central_config import load_central_config


@dataclass(frozen=True)
class DynamicFieldSeedSpec:
    key: str
    label_fa: str
    field_type: str
    categories: tuple[str, ...]
    is_filterable: bool
    sort_order: int
    options: tuple[tuple[str, str], ...] = ()


BASE_DYNAMIC_FIELDS: tuple[DynamicFieldSeedSpec, ...] = (
    DynamicFieldSeedSpec(
        key="bedrooms",
        label_fa="تعداد اتاق خواب",
        field_type="integer",
        categories=("apartment", "courtyard", "villa_garden"),
        is_filterable=True,
        sort_order=1,
    ),
    DynamicFieldSeedSpec(
        key="bathrooms",
        label_fa="تعداد سرویس بهداشتی",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden"),
        is_filterable=False,
        sort_order=2,
    ),
    DynamicFieldSeedSpec(
        key="parking_count",
        label_fa="تعداد پارکینگ",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden", "industrial"),
        is_filterable=True,
        sort_order=3,
    ),
    DynamicFieldSeedSpec(
        key="storage_count",
        label_fa="تعداد انباری",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden", "industrial"),
        is_filterable=True,
        sort_order=4,
    ),
    DynamicFieldSeedSpec(
        key="has_elevator",
        label_fa="آسانسور",
        field_type="boolean",
        categories=("apartment", "shop"),
        is_filterable=True,
        sort_order=5,
    ),
    DynamicFieldSeedSpec(
        key="has_balcony",
        label_fa="بالکن",
        field_type="boolean",
        categories=("apartment", "courtyard", "villa_garden"),
        is_filterable=True,
        sort_order=6,
    ),
    DynamicFieldSeedSpec(
        key="year_built",
        label_fa="سال ساخت",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden", "industrial"),
        is_filterable=True,
        sort_order=7,
    ),
    DynamicFieldSeedSpec(
        key="floor",
        label_fa="طبقه",
        field_type="integer",
        categories=("apartment", "shop"),
        is_filterable=True,
        sort_order=8,
    ),
    DynamicFieldSeedSpec(
        key="total_floors",
        label_fa="تعداد کل طبقات",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden"),
        is_filterable=False,
        sort_order=9,
    ),
    DynamicFieldSeedSpec(
        key="document_type",
        label_fa="نوع سند",
        field_type="select",
        categories=("apartment", "courtyard", "shop", "villa_garden", "land", "industrial"),
        is_filterable=True,
        sort_order=10,
        options=(
            ("single_deed", "تک برگ"),
            ("ownership", "مالکیت"),
            ("contract", "قولنامه ای"),
            ("shared_deed", "مشاع"),
            ("endowment", "اوقافی"),
            ("goodwill", "سرقفلی"),
        ),
    ),
    DynamicFieldSeedSpec(
        key="extra_notes",
        label_fa="توضیحات اضافه",
        field_type="text",
        categories=("apartment", "courtyard", "shop", "villa_garden", "land", "industrial"),
        is_filterable=False,
        sort_order=11,
    ),
    DynamicFieldSeedSpec(
        key="car_accessible_alley",
        label_fa="کوچه ماشین رو",
        field_type="boolean",
        categories=("courtyard",),
        is_filterable=True,
        sort_order=12,
    ),
    DynamicFieldSeedSpec(
        key="habitable",
        label_fa="وضعیت سکونت",
        field_type="boolean",
        categories=("courtyard",),
        is_filterable=True,
        sort_order=13,
    ),
    DynamicFieldSeedSpec(
        key="utilities",
        label_fa="انشعابات",
        field_type="text",
        categories=("shop", "courtyard", "villa_garden", "industrial", "land"),
        is_filterable=False,
        sort_order=14,
    ),
    DynamicFieldSeedSpec(
        key="has_villa",
        label_fa="ویلا دارد؟",
        field_type="boolean",
        categories=("villa_garden",),
        is_filterable=True,
        sort_order=15,
    ),
    DynamicFieldSeedSpec(
        key="fruit_garden",
        label_fa="باغ میوه",
        field_type="boolean",
        categories=("villa_garden",),
        is_filterable=True,
        sort_order=16,
    ),
    DynamicFieldSeedSpec(
        key="plantable_land",
        label_fa="زمین خالی مناسب برای کاشت",
        field_type="boolean",
        categories=("villa_garden",),
        is_filterable=True,
        sort_order=17,
    ),
    DynamicFieldSeedSpec(
        key="water_channels_count",
        label_fa="تعداد راه آب",
        field_type="integer",
        categories=("apartment", "courtyard", "shop", "villa_garden", "land", "industrial"),
        is_filterable=False,
        sort_order=18,
    ),
)

BOT_DEFAULT_COMMANDS: list[dict[str, object]] = [
    {"command": "/search", "description": "جستجوی ملک", "enabled": True},
    {"command": "/latest", "description": "جدیدترین املاک", "enabled": True},
    {"command": "/sale", "description": "فروش و خرید", "enabled": True},
    {"command": "/rent", "description": "رهن و اجاره", "enabled": True},
    {"command": "/contact", "description": "تماس با ما", "enabled": True},
    {"command": "/about", "description": "درباره ما", "enabled": True},
]


def seed_all_base_data() -> dict[str, int]:
    """Populate initial non-fictional regional, category, coding, dynamic field, and settings records."""
    from django.db import transaction

    from apps.bots.models import BotChannelConfig
    from apps.cms_settings.models import (
        CommissionConfig,
        HomepageConfig,
        SeoSettings,
        SiteSettings,
    )
    from apps.coding.models import PropertyPrefixConfig
    from apps.locations.models import City, Province
    from apps.properties.models import (
        DynamicFieldDefinition,
        DynamicFieldOption,
        PropertyCategory,
    )

    cfg = load_central_config()
    summary: dict[str, int] = {"categories": 0, "prefixes": 0, "dynamic_fields": 0, "bots": 0}

    with transaction.atomic():
        province, _ = Province.objects.get_or_create(
            name=DEFAULT_PROVINCE,
            defaults={"slug": "east-azerbaijan", "is_active": True},
        )
        City.objects.get_or_create(
            province=province,
            name=DEFAULT_CITY,
            defaults={"slug": "tabriz", "is_default": True, "is_active": True},
        )

        category_map: dict[str, PropertyCategory] = {}
        for idx, cat_def in enumerate(ORDERED_CATEGORY_DEFINITIONS, start=1):
            cat_obj, created = PropertyCategory.objects.get_or_create(
                slug=cat_def.slug,
                defaults={
                    "title_fa": cat_def.label_fa,
                    "subtitle_fa": f"کدهای {cat_def.default_prefix}",
                    "description_fa": f"دسته رسمی {cat_def.label_fa} در املاک کاشانه",
                    "sort_order": idx,
                    "is_active": True,
                },
            )
            category_map[cat_def.slug] = cat_obj
            if created:
                summary["categories"] += 1

            _, p_created = PropertyPrefixConfig.objects.get_or_create(
                category_slug=cat_def.slug,
                defaults={
                    "prefix": cat_def.default_prefix,
                    "title_fa": cat_def.label_fa,
                    "digits_count": 4,
                    "next_sequence": 1001,
                    "is_active": True,
                },
            )
            if p_created:
                summary["prefixes"] += 1

        for field_spec in BASE_DYNAMIC_FIELDS:
            field_obj, f_created = DynamicFieldDefinition.objects.get_or_create(
                key=field_spec.key,
                defaults={
                    "label_fa": field_spec.label_fa,
                    "field_type": field_spec.field_type,
                    "is_active": True,
                    "is_filterable": field_spec.is_filterable,
                    "is_public": True,
                    "sort_order": field_spec.sort_order,
                },
            )
            field_obj.categories.set([category_map[slug] for slug in field_spec.categories])
            if f_created:
                summary["dynamic_fields"] += 1

            for opt_idx, (opt_val, opt_label) in enumerate(field_spec.options, start=1):
                DynamicFieldOption.objects.get_or_create(
                    field=field_obj,
                    value=opt_val,
                    defaults={
                        "label_fa": opt_label,
                        "is_active": True,
                        "sort_order": opt_idx,
                    },
                )

        SiteSettings.objects.get_or_create(
            singleton_key="default",
            defaults={
                "brand_name": cfg.brand_name,
                "tagline": "سامانه تخصصی املاک تبریز و آذربایجان شرقی",
                "main_phone": cfg.office_main_phone,
                "support_phone": cfg.office_support_phone,
                "office_address": cfg.office_address,
                "working_hours": cfg.office_working_hours,
                "default_map_center": f"{cfg.default_map_center_lat},{cfg.default_map_center_lng}",
                "default_map_zoom": cfg.default_map_zoom,
                "max_images_per_property": cfg.media.max_images_per_property,
                "max_video_size_mb": cfg.media.default_max_video_size_mb,
            },
        )
        CommissionConfig.objects.get_or_create(
            singleton_key="default",
            defaults={
                "sale_percent_rate": cfg.commission.sale_percent_rate,
                "rent_month_factor": cfg.commission.rent_month_factor,
                "tax_percent": cfg.commission.tax_percent,
                "configurable_note": "نرخ ها از پنل مدیریت قابل تنظیم هستند.",
            },
        )
        SeoSettings.objects.get_or_create(
            singleton_key="default",
            defaults={
                "default_description": "مشاوره تخصصی خرید، پیش خرید، رهن و اجاره و مشارکت در تبریز و آذربایجان شرقی",
                "robots_txt": "User-agent: *\nAllow: /\nDisallow: /admin/\n",
            },
        )
        HomepageConfig.objects.get_or_create(
            singleton_key="default",
            defaults={
                "hero_badge_text": "سامانه تخصصی املاک تبریز",
                "about_heading": "درباره املاک کاشانه",
                "about_summary": "ارائه شفاف فایل های تاییدشده در تبریز و استان آذربایجان شرقی",
                "footer_tagline": "املاک کاشانه - تبریز، آذربایجان شرقی",
            },
        )

        from apps.bots.models import TelethonAccountConfig

        bot_specs = (
            ("telegram", "ربات تلگرام کاشانه"),
            ("rubika", "ربات روبیکا کاشانه"),
            ("telegram_supplemental", "ربات تلگرام مکمل (Telethon)"),
        )
        for platform, display_name in bot_specs:
            bot_obj, b_created = BotChannelConfig.objects.get_or_create(
                platform=platform,
                defaults={
                    "name": display_name,
                    "enabled": False,
                    "connection_status": BotChannelConfig.ConnectionStatus.DISCONNECTED,
                    "commands_config": BOT_DEFAULT_COMMANDS,
                    "last_report": "در انتظار تنظیم توکن و راه اندازی سرویس دریافت پیام.",
                },
            )
            if platform == "telegram_supplemental":
                TelethonAccountConfig.objects.get_or_create(channel=bot_obj)
            if b_created:
                summary["bots"] += 1

    return summary
