"""Centralized Property Ad Template engine, seed catalog, CRUD, auditing, and unified renderer."""
from __future__ import annotations

import copy
import re
from typing import Any

try:
    from django.conf import settings  # type: ignore
    from django.db import transaction  # type: ignore
except ImportError:
    settings = None  # type: ignore
    transaction = None  # type: ignore

from apps.bots.templates import (
    ConfidentialLeakDetectedError,
    assert_no_confidential_leak,
)

# All built-in fields available to include/reorder/relabel inside ad templates
AVAILABLE_AD_FIELD_CATALOG: tuple[dict[str, Any], ...] = (
    {"field_key": "code", "default_label": "کد ملک", "kind": "core"},
    {"field_key": "title", "default_label": "عنوان آگهی", "kind": "core"},
    {"field_key": "category_title", "default_label": "نوع ملک", "kind": "core"},
    {"field_key": "deal_type_label", "default_label": "نوع معامله", "kind": "core"},
    {"field_key": "location", "default_label": "محدوده", "kind": "core"},
    {"field_key": "city_district", "default_label": "شهر و محله", "kind": "core"},
    {"field_key": "province", "default_label": "استان", "kind": "location"},
    {"field_key": "city", "default_label": "شهر", "kind": "location"},
    {"field_key": "neighbourhood", "default_label": "محله", "kind": "location"},
    {"field_key": "street", "default_label": "خیابان یا گذر عمومی", "kind": "location"},
    {"field_key": "public_address", "default_label": "نشانی عمومی ملک", "kind": "location"},
    {"field_key": "location_notes", "default_label": "توضیحات موقعیت مکانی", "kind": "location"},
    {"field_key": "coordinates", "default_label": "مختصات جغرافیایی", "kind": "location"},
    {"field_key": "map_link", "default_label": "لینک نقشه OpenStreetMap", "kind": "location"},
    {"field_key": "location_link", "default_label": "لینک مشاهده موقعیت ملک", "kind": "location"},
    {"field_key": "map_preview", "default_label": "خلاصه موقعیت روی نقشه", "kind": "location"},
    {"field_key": "boundary", "default_label": "وضعیت محدوده و مرز ثبت شده", "kind": "location"},
    {"field_key": "area", "default_label": "متراژ", "kind": "core", "default_suffix": "متر مربع"},
    {"field_key": "land_area", "default_label": "مساحت زمین", "kind": "core", "default_suffix": "متر مربع"},
    {"field_key": "bedrooms", "default_label": "تعداد خواب", "kind": "core", "default_suffix": "خواب"},
    {"field_key": "bathrooms", "default_label": "سرویس و حمام", "kind": "core"},
    {"field_key": "floor", "default_label": "طبقه", "kind": "core"},
    {"field_key": "total_floors", "default_label": "تعداد طبقات", "kind": "core"},
    {"field_key": "has_elevator", "default_label": "آسانسور", "kind": "boolean"},
    {"field_key": "has_parking", "default_label": "پارکینگ", "kind": "boolean"},
    {"field_key": "year_built", "default_label": "سال ساخت", "kind": "core"},
    {"field_key": "car_accessible_alley", "default_label": "وضعیت کوچه", "kind": "boolean"},
    {"field_key": "habitable", "default_label": "وضعیت سکونت", "kind": "boolean"},
    {"field_key": "has_villa", "default_label": "ویلا دارد", "kind": "boolean"},
    {"field_key": "fruit_garden", "default_label": "باغ میوه", "kind": "boolean"},
    {"field_key": "plantable_land", "default_label": "زمین خالی مناسب برای کاشت", "kind": "boolean"},
    {"field_key": "water_channels_count", "default_label": "تعداد راه آب", "kind": "dynamic"},
    {"field_key": "utilities", "default_label": "انشعابات", "kind": "dynamic"},
    {"field_key": "document_type", "default_label": "نوع سند", "kind": "dynamic"},
    {"field_key": "features", "default_label": "امکانات ویژه", "kind": "list"},
    {"field_key": "price", "default_label": "قیمت کل", "kind": "financial", "deal_scope": "sale_only"},
    {"field_key": "price_per_meter", "default_label": "قیمت هر متر", "kind": "financial", "deal_scope": "sale_only"},
    {"field_key": "deposit", "default_label": "رهن", "kind": "financial", "deal_scope": "rent_only"},
    {"field_key": "monthly_rent", "default_label": "اجاره", "kind": "financial", "deal_scope": "rent_only"},
    {"field_key": "full_mortgage", "default_label": "رهن کامل", "kind": "financial", "deal_scope": "mortgage_only"},
    {"field_key": "description", "default_label": "توضیحات", "kind": "text"},
    {"field_key": "divider", "default_label": "خط جداکننده", "kind": "static"},
    {"field_key": "office_address", "default_label": "آدرس دفتر", "kind": "contact"},
    {"field_key": "office_phones", "default_label": "تلفن دفتر", "kind": "contact"},
    {"field_key": "contact_links", "default_label": "لینک ها و راه های ارتباطی", "kind": "contact"},
    {"field_key": "site_link", "default_label": "لینک مشاهده آگهی در سایت", "kind": "contact"},
    {"field_key": "static", "default_label": "متن یا فیلد سفارشی", "kind": "static"},
)


def _field(
    field_key: str,
    label: str,
    *,
    enabled: bool = True,
    show_label: bool = True,
    prefix_text: str = "",
    suffix_text: str = "",
    static_value: str = "",
    deal_scope: str = "all",
    boolean_true_text: str = "دارد",
    boolean_false_text: str = "ندارد",
    source_type: str = "auto",
) -> dict[str, Any]:
    return {
        "id": field_key,
        "field_key": field_key,
        "label": label,
        "enabled": enabled,
        "show_label": show_label,
        "prefix_text": prefix_text,
        "suffix_text": suffix_text,
        "static_value": static_value,
        "deal_scope": deal_scope,
        "boolean_true_text": boolean_true_text,
        "boolean_false_text": boolean_false_text,
        "source_type": source_type,
    }


DEFAULT_AD_TEMPLATES: tuple[dict[str, Any], ...] = (
    {
        "key": "sale_apartment",
        "name": "فروش آپارتمان",
        "description": "قالب استاندارد فروش و پیش فروش آپارتمان با مشخصات امکانات و قیمت کل",
        "category_slug": "apartment",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش آپارتمان | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 10,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("bedrooms", "تعداد خواب", suffix_text="خواب"),
            _field("has_elevator", "آسانسور", boolean_true_text="دارد", boolean_false_text="ندارد"),
            _field("has_parking", "پارکینگ", boolean_true_text="دارد", boolean_false_text="ندارد"),
            _field("year_built", "سال ساخت"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_courtyard",
        "name": "فروش حیاط",
        "description": "قالب استاندارد فروش خانه ویلایی و حیاط با وضعیت کوچه و سکونت",
        "category_slug": "courtyard",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش حیاط | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 20,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field(
                "car_accessible_alley",
                "وضعیت کوچه",
                boolean_true_text="ماشین رو",
                boolean_false_text="ماشین نرو",
            ),
            _field(
                "habitable",
                "وضعیت سکونت",
                boolean_true_text="قابل سکونت است",
                boolean_false_text="قابل سکونت نیست",
            ),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_villa_garden",
        "name": "فروش باغ و ویلا",
        "description": "قالب استاندارد فروش باغ و ویلا با اطلاعات سند، وضعیت ویلا و راه آب",
        "category_slug": "villa_garden",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش باغ و ویلا | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 30,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("land_area", "مساحت زمین", suffix_text="متر مربع"),
            _field("document_type", "نوع سند"),
            _field("has_villa", "ویلا دارد", boolean_true_text="بله", boolean_false_text="خیر"),
            _field("total_floors", "تعداد طبقات"),
            _field("bedrooms", "تعداد خواب", suffix_text="خواب"),
            _field("bathrooms", "تعداد سرویس بهداشتی"),
            _field("year_built", "سال ساخت"),
            _field("fruit_garden", "باغ میوه", boolean_true_text="دارد", boolean_false_text="ندارد"),
            _field(
                "plantable_land",
                "زمین خالی مناسب برای کاشت",
                boolean_true_text="دارد",
                boolean_false_text="ندارد",
            ),
            _field("water_channels_count", "تعداد راه آب"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_land",
        "name": "فروش زمین",
        "description": "قالب استاندارد فروش زمین",
        "category_slug": "land",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش زمین | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 40,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_shop",
        "name": "فروش مغازه",
        "description": "قالب استاندارد فروش مغازه و واحد تجاری با انشعابات و نوع سند",
        "category_slug": "shop",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش مغازه | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 50,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("utilities", "انشعابات"),
            _field("document_type", "نوع سند"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_industrial",
        "name": "فروش سوله و کارخانه",
        "description": "قالب استاندارد فروش سوله، انبار و ملک صنعتی",
        "category_slug": "industrial",
        "deal_type": "sale_presale",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "فروش سوله و کارخانه | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 60,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "sale_kolangi",
        "name": "فروش کلنگی",
        "description": "قالب اختصاصی ملک های کلنگی و زمین دارای بنای فرسوده",
        "category_slug": "land",
        "deal_type": "sale",
        "is_active": True,
        "is_default": False,
        "is_system_core": True,
        "header_text": "فروش کلنگی | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 70,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("location", "محدوده"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("description", "توضیحات"),
            _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "rent_apartment",
        "name": "رهن و اجاره آپارتمان",
        "description": "قالب رهن و اجاره یا رهن کامل آپارتمان با تفکیک خودکار شرایط مالی",
        "category_slug": "apartment",
        "deal_type": "rent_mortgage",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "رهن و اجاره آپارتمان | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 80,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("city_district", "شهر و محله"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("bedrooms", "تعداد خواب", suffix_text="خواب"),
            _field("deposit", "رهن", suffix_text="تومان", deal_scope="rent_only"),
            _field("monthly_rent", "اجاره", suffix_text="تومان", deal_scope="rent_only"),
            _field(
                "divider",
                "خط جداکننده",
                show_label=False,
                static_value="------------------------",
                deal_scope="rent_only",
                source_type="static",
            ),
            _field("full_mortgage", "رهن کامل", suffix_text="تومان", deal_scope="mortgage_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "rent_courtyard",
        "name": "رهن و اجاره حیاط",
        "description": "قالب رهن و اجاره یا رهن کامل حیاط با تفکیک خودکار شرایط مالی",
        "category_slug": "courtyard",
        "deal_type": "rent_mortgage",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "رهن و اجاره حیاط | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 90,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("city_district", "شهر و محله"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("deposit", "رهن", suffix_text="تومان", deal_scope="rent_only"),
            _field("monthly_rent", "اجاره", suffix_text="تومان", deal_scope="rent_only"),
            _field(
                "divider",
                "خط جداکننده",
                show_label=False,
                static_value="------------------------",
                deal_scope="rent_only",
                source_type="static",
            ),
            _field("full_mortgage", "رهن کامل", suffix_text="تومان", deal_scope="mortgage_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
    {
        "key": "rent_shop",
        "name": "رهن و اجاره مغازه",
        "description": "قالب رهن و اجاره یا رهن کامل مغازه با انشعابات",
        "category_slug": "shop",
        "deal_type": "rent_mortgage",
        "is_active": True,
        "is_default": True,
        "is_system_core": True,
        "header_text": "رهن و اجاره مغازه | املاک کاشانه",
        "footer_text": "",
        "divider_text": "------------------------",
        "include_contact_info": True,
        "include_social_links": True,
        "include_site_url": True,
        "sort_order": 100,
        "fields_config": [
            _field("code", "کد ملک"),
            _field("city_district", "شهر و محله"),
            _field("area", "متراژ", suffix_text="متر مربع"),
            _field("utilities", "انشعابات"),
            _field("deposit", "رهن", suffix_text="تومان", deal_scope="rent_only"),
            _field("monthly_rent", "اجاره", suffix_text="تومان", deal_scope="rent_only"),
            _field(
                "divider",
                "خط جداکننده",
                show_label=False,
                static_value="------------------------",
                deal_scope="rent_only",
                source_type="static",
            ),
            _field("full_mortgage", "رهن کامل", suffix_text="تومان", deal_scope="mortgage_only"),
            _field("description", "توضیحات"),
            _field("office_address", "آدرس دفتر"),
            _field("contact_links", "راه های ارتباطی", show_label=False),
        ],
    },
)

VALID_DEAL_SCOPES = {"all", "sale_only", "rent_only", "mortgage_only"}
VALID_TEMPLATE_DEAL_TYPES = {"all", "sale_presale", "sale", "presale", "rent_mortgage", "rent", "mortgage", "partnership"}
VALID_LOCATION_DISPLAY_MODES = {"none", "city_neighbourhood", "approximate", "link_only", "exact_internal"}


def _orm_ready() -> bool:
    try:
        return bool(getattr(settings, "configured", False))
    except Exception:
        return False


def normalize_fields_config(raw_fields: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_fields, list):
        raise ValueError("ساختار فیلدهای قالب باید به صورت آرایه ارسال شود.")
    normalized: list[dict[str, Any]] = []
    seen_ids: dict[str, int] = {}
    for idx, item in enumerate(raw_fields):
        if not isinstance(item, dict):
            continue
        fkey = str(item.get("field_key") or item.get("fieldKey") or "").strip()[:80]
        if not fkey:
            continue
        label = str(item.get("label") or fkey).strip()[:120] or fkey
        base_id = str(item.get("id") or fkey).strip()[:90] or f"{fkey}_{idx}"
        count = seen_ids.get(base_id, 0) + 1
        seen_ids[base_id] = count
        uid = base_id if count == 1 else f"{base_id}_{count}"
        scope = str(item.get("deal_scope") or item.get("dealScope") or "all").strip()
        if scope not in VALID_DEAL_SCOPES:
            scope = "all"
        normalized.append(
            {
                "id": uid,
                "field_key": fkey,
                "label": label,
                "enabled": bool(item.get("enabled", True)),
                "show_label": bool(item.get("show_label", item.get("showLabel", True))),
                "prefix_text": str(item.get("prefix_text") or item.get("prefixText") or "").strip()[:120],
                "suffix_text": str(item.get("suffix_text") or item.get("suffixText") or "").strip()[:120],
                "static_value": str(item.get("static_value") or item.get("staticValue") or "").strip()[:500],
                "deal_scope": scope,
                "boolean_true_text": str(
                    item.get("boolean_true_text") or item.get("booleanTrueText") or "دارد"
                ).strip()[:60],
                "boolean_false_text": str(
                    item.get("boolean_false_text") or item.get("booleanFalseText") or "ندارد"
                ).strip()[:60],
                "source_type": str(item.get("source_type") or item.get("sourceType") or "auto").strip()[:24],
            }
        )
    if not normalized:
        raise ValueError("قالب آگهی باید حداقل یک فیلد معتبر داشته باشد.")
    return normalized


def normalize_template_payload(data: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}
    if "name" in data or not partial:
        name = str(data.get("name") or "").strip()[:160]
        if not name:
            raise ValueError("نام قالب آگهی الزامی است.")
        cleaned["name"] = name

    if "key" in data or not partial:
        raw_key = str(data.get("key") or "").strip().lower()
        if not raw_key and "name" in cleaned:
            slugified = re.sub(r"[^a-z0-9_]+", "_", cleaned["name"].lower()).strip("_")
            raw_key = slugified or "custom_template"
        raw_key = re.sub(r"[^a-z0-9_-]+", "_", raw_key).strip("_")[:80]
        if not raw_key:
            raise ValueError("شناسه کلیدی قالب نامعتبر است.")
        cleaned["key"] = raw_key

    if "description" in data or not partial:
        cleaned["description"] = str(data.get("description") or "").strip()[:500]

    if "category_slug" in data or "categorySlug" in data or not partial:
        cleaned["category_slug"] = str(
            data.get("category_slug") if "category_slug" in data else data.get("categorySlug") or ""
        ).strip()[:40]

    if "deal_type" in data or "dealType" in data or not partial:
        dt = str(
            data.get("deal_type") if "deal_type" in data else data.get("dealType") or "sale_presale"
        ).strip()
        if dt not in VALID_TEMPLATE_DEAL_TYPES:
            raise ValueError("نوع معامله انتخاب شده برای قالب معتبر نیست.")
        cleaned["deal_type"] = dt

    if "is_active" in data or "isActive" in data or not partial:
        val = data.get("is_active") if "is_active" in data else data.get("isActive")
        cleaned["is_active"] = bool(True if val is None and not partial else val)

    if "is_default" in data or "isDefault" in data or not partial:
        val = data.get("is_default") if "is_default" in data else data.get("isDefault")
        cleaned["is_default"] = bool(False if val is None and not partial else val)

    if "header_text" in data or "headerText" in data or not partial:
        cleaned["header_text"] = str(
            data.get("header_text") if "header_text" in data else data.get("headerText") or ""
        ).strip()[:240]

    if "footer_text" in data or "footerText" in data or not partial:
        cleaned["footer_text"] = str(
            data.get("footer_text") if "footer_text" in data else data.get("footerText") or ""
        ).strip()[:600]

    if "divider_text" in data or "dividerText" in data or not partial:
        div = str(
            data.get("divider_text")
            if "divider_text" in data
            else data.get("dividerText") or "------------------------"
        ).strip()[:64]
        cleaned["divider_text"] = div or "------------------------"

    if "include_contact_info" in data or "includeContactInfo" in data or not partial:
        val = (
            data.get("include_contact_info")
            if "include_contact_info" in data
            else data.get("includeContactInfo")
        )
        cleaned["include_contact_info"] = bool(True if val is None and not partial else val)

    if "include_social_links" in data or "includeSocialLinks" in data or not partial:
        val = (
            data.get("include_social_links")
            if "include_social_links" in data
            else data.get("includeSocialLinks")
        )
        cleaned["include_social_links"] = bool(True if val is None and not partial else val)

    if "include_site_url" in data or "includeSiteUrl" in data or not partial:
        val = data.get("include_site_url") if "include_site_url" in data else data.get("includeSiteUrl")
        cleaned["include_site_url"] = bool(True if val is None and not partial else val)

    if "include_media" in data or "includeMedia" in data or not partial:
        val = data.get("include_media") if "include_media" in data else data.get("includeMedia")
        cleaned["include_media"] = bool(True if val is None and not partial else val)

    if "max_images" in data or "maxImages" in data or not partial:
        raw_max = data.get("max_images") if "max_images" in data else data.get("maxImages")
        try:
            cleaned["max_images"] = max(0, min(10, int(5 if raw_max is None else raw_max)))
        except (TypeError, ValueError) as exc:
            raise ValueError("حداکثر تعداد تصاویر قالب باید عدد صحیح بین ۰ تا ۱۰ باشد.") from exc

    if "include_video" in data or "includeVideo" in data or not partial:
        val = data.get("include_video") if "include_video" in data else data.get("includeVideo")
        cleaned["include_video"] = bool(False if val is None and not partial else val)

    if "media_order" in data or "mediaOrder" in data or not partial:
        raw_mo = str(
            (data.get("media_order") if "media_order" in data else data.get("mediaOrder"))
            or "primary_first"
        ).strip()
        if raw_mo not in {"primary_first", "gallery_order", "videos_first"}:
            raise ValueError("ترتیب پیوست رسانه قالب معتبر نیست.")
        cleaned["media_order"] = raw_mo

    if "location_display_mode" in data or "locationDisplayMode" in data or not partial:
        raw_lm = str(
            (
                data.get("location_display_mode")
                if "location_display_mode" in data
                else data.get("locationDisplayMode")
            )
            or "approximate"
        ).strip()
        if raw_lm not in VALID_LOCATION_DISPLAY_MODES:
            raise ValueError("حالت نمایش موقعیت مکانی در قالب آگهی معتبر نیست.")
        cleaned["location_display_mode"] = raw_lm

    if "include_map_link" in data or "includeMapLink" in data or not partial:
        val = (
            data.get("include_map_link")
            if "include_map_link" in data
            else data.get("includeMapLink")
        )
        cleaned["include_map_link"] = bool(True if val is None and not partial else val)

    if "sort_order" in data or "sortOrder" in data or not partial:
        raw_sort = data.get("sort_order") if "sort_order" in data else data.get("sortOrder")
        try:
            cleaned["sort_order"] = max(1, min(999, int(100 if raw_sort is None else raw_sort)))
        except (TypeError, ValueError) as exc:
            raise ValueError("ترتیب نمایش قالب باید عدد صحیح باشد.") from exc

    if "fields_config" in data or "fieldsConfig" in data or not partial:
        raw_fc = data.get("fields_config") if "fields_config" in data else data.get("fieldsConfig")
        cleaned["fields_config"] = normalize_fields_config(raw_fc)

    return cleaned


def serialize_ad_template(obj: Any) -> dict[str, Any]:
    if isinstance(obj, dict):
        d = copy.deepcopy(obj)
        d.setdefault("include_media", True)
        d.setdefault("max_images", 5)
        d.setdefault("include_video", False)
        d.setdefault("media_order", "primary_first")
        d.setdefault("location_display_mode", "approximate")
        d.setdefault("include_map_link", True)
        return d
    loc_mode = str(getattr(obj, "location_display_mode", "approximate") or "approximate")
    if loc_mode not in VALID_LOCATION_DISPLAY_MODES:
        loc_mode = "approximate"
    return {
        "id": str(obj.id),
        "key": obj.key,
        "name": obj.name,
        "description": obj.description,
        "category_slug": obj.category_slug,
        "deal_type": obj.deal_type,
        "is_active": bool(obj.is_active),
        "is_default": bool(obj.is_default),
        "is_system_core": bool(obj.is_system_core),
        "header_text": obj.header_text,
        "footer_text": obj.footer_text,
        "divider_text": obj.divider_text,
        "include_contact_info": bool(obj.include_contact_info),
        "include_social_links": bool(obj.include_social_links),
        "include_site_url": bool(obj.include_site_url),
        "include_media": bool(getattr(obj, "include_media", True)),
        "max_images": int(getattr(obj, "max_images", 5)),
        "include_video": bool(getattr(obj, "include_video", False)),
        "media_order": str(getattr(obj, "media_order", "primary_first") or "primary_first"),
        "location_display_mode": loc_mode,
        "include_map_link": bool(getattr(obj, "include_map_link", True)),
        "fields_config": copy.deepcopy(obj.fields_config or []),
        "sort_order": int(obj.sort_order),
        "created_by_label": obj.created_by_label,
        "updated_by_label": obj.updated_by_label,
        "created_at": obj.created_at.isoformat() if getattr(obj, "created_at", None) else "",
        "updated_at": obj.updated_at.isoformat() if getattr(obj, "updated_at", None) else "",
    }


def serialize_ad_template_audit(obj: Any) -> dict[str, Any]:
    return {
        "id": str(obj.id),
        "template_id": str(obj.template_id) if obj.template_id else None,
        "template_key": obj.template_key,
        "template_name": obj.template_name,
        "action": obj.action,
        "source": obj.source,
        "actor_type": obj.actor_type,
        "actor_label": obj.actor_label,
        "details": obj.details,
        "before_snapshot": obj.before_snapshot or {},
        "after_snapshot": obj.after_snapshot or {},
        "created_at": obj.created_at.isoformat() if getattr(obj, "created_at", None) else "",
    }


def serialize_chatbot_ad_draft(obj: Any) -> dict[str, Any]:
    return {
        "id": str(obj.id),
        "conversation_id": str(obj.conversation_id) if obj.conversation_id else None,
        "template_id": str(obj.template_id) if obj.template_id else None,
        "template_key": obj.template_key,
        "template_name": obj.template_name,
        "property_id": str(obj.property_id) if obj.property_id else None,
        "property_code": obj.property_code,
        "category_slug": obj.category_slug,
        "deal_type": obj.deal_type,
        "rendered_text": obj.rendered_text,
        "edited_text": obj.edited_text,
        "effective_text": (obj.edited_text or obj.rendered_text or "").strip(),
        "status": obj.status,
        "published_platforms": list(obj.published_platforms or []),
        "created_at": obj.created_at.isoformat() if getattr(obj, "created_at", None) else "",
        "updated_at": obj.updated_at.isoformat() if getattr(obj, "updated_at", None) else "",
    }


def ensure_default_ad_templates_in_db() -> None:
    if not _orm_ready():
        return
    from .models import AdTemplate

    existing_keys = set(AdTemplate.objects.values_list("key", flat=True))
    to_create: list[AdTemplate] = []
    for seed in DEFAULT_AD_TEMPLATES:
        if seed["key"] not in existing_keys:
            to_create.append(
                AdTemplate(
                    key=seed["key"],
                    name=seed["name"],
                    description=seed["description"],
                    category_slug=seed["category_slug"],
                    deal_type=seed["deal_type"],
                    is_active=bool(seed["is_active"]),
                    is_default=bool(seed["is_default"]),
                    is_system_core=bool(seed["is_system_core"]),
                    header_text=seed["header_text"],
                    footer_text=seed["footer_text"],
                    divider_text=seed["divider_text"],
                    include_contact_info=bool(seed["include_contact_info"]),
                    include_social_links=bool(seed["include_social_links"]),
                    include_site_url=bool(seed["include_site_url"]),
                    include_media=bool(seed.get("include_media", True)),
                    max_images=int(seed.get("max_images", 5)),
                    include_video=bool(seed.get("include_video", False)),
                    media_order=str(seed.get("media_order", "primary_first") or "primary_first"),
                    location_display_mode=str(seed.get("location_display_mode", "approximate") or "approximate"),
                    include_map_link=bool(seed.get("include_map_link", True)),
                    fields_config=copy.deepcopy(list(seed["fields_config"])),
                    sort_order=int(seed["sort_order"]),
                    created_by_label="system",
                    updated_by_label="system",
                )
            )
    if to_create:
        AdTemplate.objects.bulk_create(to_create, ignore_conflicts=True)

    villa_seed = next((item for item in DEFAULT_AD_TEMPLATES if item["key"] == "sale_villa_garden"), None)
    if villa_seed:
        villa_obj = AdTemplate.objects.filter(key="sale_villa_garden").first()
        if villa_obj:
            legacy_keys = [
                "code",
                "location",
                "area",
                "price",
                "description",
                "office_address",
                "contact_links",
            ]
            current_keys = [
                str(f.get("field_key") or "")
                for f in (villa_obj.fields_config or [])
                if isinstance(f, dict)
            ]
            if current_keys == legacy_keys:
                villa_obj.fields_config = copy.deepcopy(list(villa_seed["fields_config"]))
                villa_obj.save(update_fields=["fields_config", "updated_at"])


def _deal_matches_template(prop_deal: str, tmpl_deal: str) -> bool:
    pd = (prop_deal or "").strip().lower()
    td = (tmpl_deal or "").strip().lower()
    if not td or td == "all":
        return True
    if pd == td:
        return True
    if td == "sale_presale" and pd in {"sale", "presale", "sale_presale"}:
        return True
    if td == "rent_mortgage" and pd in {"rent", "mortgage", "rent_mortgage"}:
        return True
    if td == "sale" and pd in {"sale", "presale"}:
        return True
    if td == "rent" and pd == "rent":
        return True
    if td == "mortgage" and pd == "mortgage":
        return True
    if td == "partnership" and pd == "partnership":
        return True
    return False


def _detect_kolangi_hint(property_data: dict[str, Any] | None) -> bool:
    if not isinstance(property_data, dict):
        return False
    if str(property_data.get("template_key") or "").strip().lower() == "sale_kolangi":
        return True
    if str(property_data.get("subcategory") or property_data.get("property_type") or "").strip().lower() in {
        "kolangi",
        "کلنگی",
    }:
        return True
    haystack = " ".join(
        [
            str(property_data.get("title") or ""),
            str(property_data.get("description") or ""),
            str(property_data.get("category_title") or ""),
            " ".join(str(x) for x in (property_data.get("features") or [])),
        ]
    )
    return "کلنگی" in haystack


def resolve_template_from_list(
    templates: list[dict[str, Any]],
    *,
    category_slug: str,
    deal_type: str,
    property_data: dict[str, Any] | None = None,
    template_key: str | None = None,
    template_id: str | None = None,
) -> dict[str, Any]:
    active = [t for t in templates if bool(t.get("is_active", True))]
    if template_id:
        for t in templates:
            if str(t.get("id") or "") == str(template_id):
                return t
    if template_key:
        for t in templates:
            if str(t.get("key") or "") == str(template_key):
                return t

    cat = (category_slug or "").strip().lower()
    deal = (deal_type or "sale").strip().lower()

    if cat == "land" and deal in {"sale", "presale", "sale_presale"} and _detect_kolangi_hint(property_data):
        for t in active:
            if t.get("key") == "sale_kolangi":
                return t

    exact_default = [
        t
        for t in active
        if str(t.get("category_slug") or "").lower() == cat
        and _deal_matches_template(deal, str(t.get("deal_type") or ""))
        and bool(t.get("is_default"))
    ]
    if exact_default:
        exact_default.sort(key=lambda item: int(item.get("sort_order") or 100))
        return exact_default[0]

    exact_any = [
        t
        for t in active
        if str(t.get("category_slug") or "").lower() == cat
        and _deal_matches_template(deal, str(t.get("deal_type") or ""))
    ]
    if exact_any:
        exact_any.sort(key=lambda item: int(item.get("sort_order") or 100))
        return exact_any[0]

    deal_fallback = [t for t in active if _deal_matches_template(deal, str(t.get("deal_type") or ""))]
    if deal_fallback:
        deal_fallback.sort(key=lambda item: (0 if item.get("is_default") else 1, int(item.get("sort_order") or 100)))
        return deal_fallback[0]

    if active:
        return active[0]
    if templates:
        return templates[0]
    return copy.deepcopy(DEFAULT_AD_TEMPLATES[0])


def resolve_default_ad_template(
    *,
    category_slug: str,
    deal_type: str,
    property_data: dict[str, Any] | None = None,
    template_key: str | None = None,
    template_id: str | None = None,
) -> dict[str, Any]:
    templates = list_ad_templates()
    return resolve_template_from_list(
        templates,
        category_slug=category_slug,
        deal_type=deal_type,
        property_data=property_data,
        template_key=template_key,
        template_id=template_id,
    )


def get_dynamic_contact_context(public_site_url: str = "") -> dict[str, Any]:
    site_url = (public_site_url or "").strip().rstrip("/")
    ctx: dict[str, Any] = {
        "brand_name": "املاک کاشانه",
        "office_address": "",
        "main_phone": "",
        "support_phone": "",
        "working_hours": "",
        "telegram_url": "",
        "instagram_url": "",
        "rubika_url": "",
        "whatsapp_url": "",
        "public_site_url": site_url,
    }
    if not _orm_ready():
        return ctx
    try:
        from config.central_config import load_central_config
        from .models import SiteSettings

        cfg = load_central_config()
        s = SiteSettings.objects.filter(singleton_key="default").first()
        if not site_url:
            if s and (s.public_site_url or "").strip():
                site_url = str(s.public_site_url).strip().rstrip("/")
            else:
                site_url = str(cfg.public_site_url or "").strip().rstrip("/")
        ctx["public_site_url"] = site_url
        if s:
            ctx["brand_name"] = s.brand_name or ctx["brand_name"]
            ctx["office_address"] = s.office_address or cfg.office_address or ""
            ctx["main_phone"] = s.main_phone or cfg.office_main_phone or ""
            ctx["support_phone"] = s.support_phone or cfg.office_support_phone or ""
            ctx["working_hours"] = s.working_hours or cfg.office_working_hours or ""
            ctx["telegram_url"] = s.telegram_url or ""
            ctx["instagram_url"] = s.instagram_url or ""
            ctx["rubika_url"] = s.rubika_url or ""
            ctx["whatsapp_url"] = s.whatsapp_url or ""
        else:
            ctx["office_address"] = cfg.office_address or ""
            ctx["main_phone"] = cfg.office_main_phone or ""
            ctx["support_phone"] = cfg.office_support_phone or ""
            ctx["working_hours"] = cfg.office_working_hours or ""
    except Exception:
        pass
    return ctx


def _build_dynamic_lookup(property_data: dict[str, Any]) -> dict[str, Any]:
    lookup: dict[str, Any] = {}
    dyn = property_data.get("dynamic_values") or []
    if isinstance(dyn, list):
        for item in dyn:
            if not isinstance(item, dict):
                continue
            key = str(item.get("field_key") or item.get("fieldKey") or "").strip()
            if not key:
                continue
            val = (
                item.get("display_value")
                or item.get("value_text")
                or item.get("valueText")
                or item.get("value")
            )
            if item.get("value_boolean") is not None:
                val = item.get("value_boolean")
            elif item.get("value_number") is not None and val in (None, ""):
                val = item.get("value_number")
            if val not in (None, "", []):
                lookup[key] = val
    elif isinstance(dyn, dict):
        for k, v in dyn.items():
            if v not in (None, "", []):
                lookup[str(k)] = v

    extra = property_data.get("custom_fields") or property_data.get("extra_fields") or {}
    if isinstance(extra, dict):
        for k, v in extra.items():
            if v not in (None, "", []):
                lookup[str(k)] = v
    return lookup


def _infer_effective_deal_mode(property_data: dict[str, Any], pricing: dict[str, Any]) -> str:
    raw = str(property_data.get("deal_type") or property_data.get("dealType") or "").strip().lower()
    if raw in {"sale", "presale", "sale_presale"}:
        return "sale"
    if raw == "mortgage":
        return "mortgage"
    if raw == "rent":
        return "rent"

    # Infer from pricing or deal_type_label when deal_type omitted
    label = str(property_data.get("deal_type_label") or "").strip()
    if pricing.get("price"):
        return "sale"
    if pricing.get("deposit") and pricing.get("monthly_rent"):
        return "rent"
    if pricing.get("full_mortgage") or (pricing.get("deposit") and not pricing.get("monthly_rent")):
        return "mortgage"
    if "رهن کامل" in label:
        return "mortgage"
    if "رهن" in label or "اجاره" in label:
        return "rent"
    return "sale"


def _format_int_str(raw: Any) -> str:
    if raw is None or raw == "" or isinstance(raw, bool):
        return ""
    try:
        num = float(raw)
        if num <= 0:
            return ""
        if num.is_integer():
            return f"{int(num):,}"
        return f"{num:,.2f}".rstrip("0").rstrip(".")
    except (TypeError, ValueError):
        return str(raw).strip()


def _format_bool_str(val: Any, true_text: str, false_text: str) -> str:
    if val is None or val == "":
        return ""
    if isinstance(val, bool):
        return true_text if val else false_text
    if isinstance(val, (int, float)):
        return true_text if val else false_text
    s = str(val).strip().lower()
    if s in {"true", "1", "yes", "بله", "دارد", "ماشین رو", "قابل سکونت است", "قابل سکونت"}:
        return true_text
    if s in {"false", "0", "no", "خیر", "ندارد", "ماشین نرو", "قابل سکونت نیست"}:
        return false_text
    return str(val).strip()


def _resolve_property_field_value(
    *,
    field: dict[str, Any],
    property_data: dict[str, Any],
    pricing: dict[str, Any],
    dynamic_lookup: dict[str, Any],
    contact_ctx: dict[str, Any],
    template_dict: dict[str, Any],
    include_price: bool,
    deal_mode: str,
) -> tuple[str, bool]:
    """Return (formatted_value, is_already_complete_block)."""
    fkey = str(field.get("field_key") or "").strip()
    true_txt = str(field.get("boolean_true_text") or "دارد").strip() or "دارد"
    false_txt = str(field.get("boolean_false_text") or "ندارد").strip() or "ندارد"

    if fkey == "divider":
        return str(field.get("static_value") or template_dict.get("divider_text") or "------------------------"), True

    if fkey == "static" or field.get("source_type") == "static":
        return str(field.get("static_value") or "").strip(), False

    if fkey == "code":
        return str(property_data.get("code") or "").strip(), False
    if fkey == "title":
        return str(property_data.get("title") or "").strip(), False
    if fkey == "category_title":
        return str(property_data.get("category_title") or property_data.get("categoryTitle") or "").strip(), False
    if fkey == "deal_type_label":
        return str(property_data.get("deal_type_label") or property_data.get("dealTypeLabel") or "").strip(), False
    raw_loc_mode = str(
        template_dict.get("location_display_mode")
        or template_dict.get("locationDisplayMode")
        or "approximate"
    ).strip()
    if raw_loc_mode not in VALID_LOCATION_DISPLAY_MODES:
        raw_loc_mode = "approximate"
    allow_exact = bool(property_data.get("__allowExactLocation"))
    effective_loc_mode = "approximate" if (raw_loc_mode == "exact_internal" and not allow_exact) else raw_loc_mode

    def _safe_float(val: Any) -> float | None:
        try:
            if val is None or val == "" or isinstance(val, bool):
                return None
            num = float(val)
            return num if abs(num) <= 180.0 else None
        except (TypeError, ValueError):
            return None

    pub_lat = _safe_float(property_data.get("public_latitude") if property_data.get("public_latitude") is not None else property_data.get("publicLatitude"))
    pub_lng = _safe_float(property_data.get("public_longitude") if property_data.get("public_longitude") is not None else property_data.get("publicLongitude"))
    loc_selected = bool(property_data.get("location_selected") if property_data.get("location_selected") is not None else property_data.get("locationSelected"))
    has_pub_coords = loc_selected and pub_lat is not None and pub_lng is not None

    exact_lat = _safe_float(property_data.get("exact_lat") if property_data.get("exact_lat") is not None else property_data.get("latitude"))
    exact_lng = _safe_float(property_data.get("exact_lng") if property_data.get("exact_lng") is not None else property_data.get("longitude"))
    has_exact_coords = allow_exact and exact_lat is not None and exact_lng is not None

    chosen_lat = exact_lat if has_exact_coords else (pub_lat if has_pub_coords else None)
    chosen_lng = exact_lng if has_exact_coords else (pub_lng if has_pub_coords else None)
    if chosen_lat is not None and chosen_lng is not None:
        prec = 6 if has_exact_coords else 2
        zoom = 16 if has_exact_coords else 13
        lat_s = f"{chosen_lat:.{prec}f}"
        lng_s = f"{chosen_lng:.{prec}f}"
        osm_url = f"https://www.openstreetmap.org/?mlat={lat_s}&mlon={lng_s}#map={zoom}/{lat_s}/{lng_s}"
    else:
        osm_url = ""

    site_url = str(contact_ctx.get("public_site_url") or "").strip().rstrip("/")
    prop_slug = str(property_data.get("slug") or property_data.get("code") or "").strip()
    site_map_url = f"{site_url}/properties/{prop_slug}#map" if (site_url and prop_slug) else osm_url

    if fkey == "province":
        if effective_loc_mode == "none":
            return "", False
        return str(property_data.get("province") or "آذربایجان شرقی").strip(), False
    if fkey == "city":
        if effective_loc_mode == "none":
            return "", False
        return str(property_data.get("city") or "تبریز").strip(), False
    if fkey == "neighbourhood":
        if effective_loc_mode == "none":
            return "", False
        return str(property_data.get("district") or property_data.get("neighbourhood") or "").strip(), False
    if fkey == "street":
        if effective_loc_mode in {"none", "city_neighbourhood"}:
            return "", False
        return str(property_data.get("street") or property_data.get("main_street") or "").strip(), False
    if fkey == "public_address":
        if effective_loc_mode == "none":
            return "", False
        return str(property_data.get("public_location_label") or property_data.get("publicLocationLabel") or "").strip(), False
    if fkey == "location_notes":
        if effective_loc_mode == "none":
            return "", False
        return str(property_data.get("location_notes") or property_data.get("locationNotes") or "").strip(), False
    if fkey == "coordinates":
        if effective_loc_mode in {"none", "city_neighbourhood"} or chosen_lat is None or chosen_lng is None:
            return "", False
        prec = 6 if has_exact_coords else 2
        suffix_note = " (دقیق داخلی)" if has_exact_coords else " (محدوده تقریبی)"
        return f"{chosen_lat:.{prec}f}, {chosen_lng:.{prec}f}{suffix_note}", False
    if fkey == "map_link":
        if effective_loc_mode in {"none", "city_neighbourhood"}:
            return "", False
        return osm_url, False
    if fkey == "location_link":
        if effective_loc_mode in {"none", "city_neighbourhood"}:
            return "", False
        return site_map_url, False
    if fkey == "map_preview":
        if effective_loc_mode in {"none", "city_neighbourhood"}:
            return "", False
        lbl = str(property_data.get("public_location_label") or property_data.get("publicLocationLabel") or "").strip()
        parts_mp = [p for p in (lbl, osm_url) if p]
        return " - ".join(parts_mp), False
    if fkey == "boundary":
        if effective_loc_mode in {"none", "city_neighbourhood"}:
            return "", False
        poly = property_data.get("boundary_polygon") if property_data.get("boundary_polygon") is not None else property_data.get("boundaryPolygon")
        if isinstance(poly, list) and len(poly) >= 3:
            return f"محدوده مرزی روی نقشه مشخص شده ({len(poly)} نقطه)", False
        return "", False

    if fkey in {"location", "city_district"}:
        if effective_loc_mode == "none":
            return "", False
        city = str(property_data.get("city") or "تبریز").strip()
        district = str(property_data.get("district") or "").strip()
        loc_label = str(
            property_data.get("public_location_label") or property_data.get("publicLocationLabel") or ""
        ).strip()
        base = f"{city} - {district}" if district else city
        if fkey == "location" and loc_label and loc_label not in base and effective_loc_mode != "city_neighbourhood":
            return f"{base} ({loc_label})", False
        return base, False
    if fkey == "area":
        val = property_data.get("area") or property_data.get("land_area") or property_data.get("landArea")
        return _format_int_str(val), False
    if fkey == "land_area":
        val = property_data.get("land_area") or property_data.get("landArea")
        return _format_int_str(val), False
    cat_slug = str(
        property_data.get("category_slug")
        or property_data.get("categorySlug")
        or property_data.get("category")
        or ""
    ).strip().lower()
    raw_has_villa = (
        property_data.get("has_villa")
        if property_data.get("has_villa") is not None
        else property_data.get("hasVilla")
    )
    if raw_has_villa is None:
        raw_has_villa = dynamic_lookup.get("has_villa")
    parsed_has_villa: bool | None = None
    if isinstance(raw_has_villa, bool):
        parsed_has_villa = raw_has_villa
    elif isinstance(raw_has_villa, (int, float)):
        parsed_has_villa = raw_has_villa != 0
    elif isinstance(raw_has_villa, str) and raw_has_villa.strip():
        s_hv = raw_has_villa.strip().lower()
        if s_hv in {"true", "1", "yes", "بله", "دارد"}:
            parsed_has_villa = True
        elif s_hv in {"false", "0", "no", "خیر", "ندارد"}:
            parsed_has_villa = False

    if cat_slug == "villa_garden":
        if fkey == "floor":
            return "", False
        if parsed_has_villa is True and fkey in {"fruit_garden", "plantable_land"}:
            return "", False
        if parsed_has_villa is False and fkey in {"total_floors", "bedrooms", "bathrooms", "year_built"}:
            return "", False

    if fkey in {"bedrooms", "bathrooms", "floor", "total_floors", "year_built", "water_channels_count"}:
        camel = "".join(p.capitalize() if i else p for i, p in enumerate(fkey.split("_")))
        val = property_data.get(fkey)
        if val is None:
            val = property_data.get(camel)
        if val is None:
            val = dynamic_lookup.get(fkey)
        if val is None or val == "" or val == 0:
            return "", False
        if fkey == "year_built":
            return str(val).strip(), False
        return _format_int_str(val), False
    if fkey in {"has_elevator", "elevator"}:
        val = property_data.get("has_elevator")
        if val is None:
            val = property_data.get("hasElevator")
        if val is None:
            val = dynamic_lookup.get("has_elevator") or dynamic_lookup.get("elevator")
        if val is None and isinstance(property_data.get("features"), list):
            if any("آسانسور" in str(x) for x in property_data["features"]):
                val = True
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey in {"has_parking", "parking"}:
        val = property_data.get("has_parking")
        if val is None:
            val = property_data.get("hasParking")
        if val is None:
            p_cnt = property_data.get("parking_count") if property_data.get("parking_count") is not None else property_data.get("parkingCount")
            if p_cnt is not None:
                val = int(p_cnt) > 0
        if val is None:
            val = dynamic_lookup.get("has_parking") or dynamic_lookup.get("parking")
        if val is None and isinstance(property_data.get("features"), list):
            if any("پارکینگ" in str(x) for x in property_data["features"]):
                val = True
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey == "car_accessible_alley":
        val = (
            property_data.get("car_accessible_alley")
            if property_data.get("car_accessible_alley") is not None
            else property_data.get("carAccessibleAlley")
        )
        if val is None:
            val = dynamic_lookup.get("car_accessible_alley")
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey == "habitable":
        val = (
            property_data.get("habitable")
            if property_data.get("habitable") is not None
            else dynamic_lookup.get("habitable")
        )
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey == "has_villa":
        hv_true = str(field.get("boolean_true_text") or "بله").strip() or "بله"
        hv_false = str(field.get("boolean_false_text") or "خیر").strip() or "خیر"
        return _format_bool_str(parsed_has_villa if parsed_has_villa is not None else raw_has_villa, hv_true, hv_false), False
    if fkey == "fruit_garden":
        val = (
            property_data.get("fruit_garden")
            if property_data.get("fruit_garden") is not None
            else property_data.get("fruitGarden")
        )
        if val is None:
            val = dynamic_lookup.get("fruit_garden")
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey == "plantable_land":
        val = (
            property_data.get("plantable_land")
            if property_data.get("plantable_land") is not None
            else property_data.get("plantableLand")
        )
        if val is None:
            val = dynamic_lookup.get("plantable_land")
        return _format_bool_str(val, true_txt, false_txt), False
    if fkey == "utilities":
        val = (
            property_data.get("utilities")
            if property_data.get("utilities") not in (None, "")
            else dynamic_lookup.get("utilities")
        )
        if isinstance(val, list):
            return "، ".join(str(x).strip() for x in val if str(x).strip()), False
        return str(val or "").strip(), False
    if fkey == "document_type":
        val = (
            property_data.get("document_type")
            or property_data.get("documentType")
            or dynamic_lookup.get("document_type")
        )
        return str(val or "").strip(), False
    if fkey == "features":
        feats = property_data.get("features") or []
        if isinstance(feats, list):
            return "، ".join(str(x).strip() for x in feats if str(x).strip()), False
        return str(feats or "").strip(), False
    if fkey == "description":
        return str(property_data.get("description") or "").strip(), False

    # Mutually exclusive financial fields
    if fkey == "price":
        if not include_price or deal_mode != "sale":
            return "", False
        return _format_int_str(pricing.get("price") if pricing.get("price") is not None else property_data.get("price")), False
    if fkey == "price_per_meter":
        if not include_price or deal_mode != "sale":
            return "", False
        return _format_int_str(
            pricing.get("price_per_meter")
            if pricing.get("price_per_meter") is not None
            else property_data.get("price_per_meter") or property_data.get("pricePerMeter")
        ), False
    if fkey == "deposit":
        if not include_price or deal_mode != "rent":
            return "", False
        return _format_int_str(
            pricing.get("deposit") if pricing.get("deposit") is not None else property_data.get("deposit")
        ), False
    if fkey == "monthly_rent":
        if not include_price or deal_mode != "rent":
            return "", False
        return _format_int_str(
            pricing.get("monthly_rent")
            if pricing.get("monthly_rent") is not None
            else property_data.get("monthly_rent") or property_data.get("monthlyRent")
        ), False
    if fkey == "full_mortgage":
        if not include_price or deal_mode != "mortgage":
            return "", False
        raw_m = (
            pricing.get("full_mortgage")
            if pricing.get("full_mortgage") is not None
            else (pricing.get("deposit") if pricing.get("deposit") is not None else property_data.get("deposit"))
        )
        return _format_int_str(raw_m), False

    # Contact & links from SiteSettings
    if fkey == "office_address":
        if not bool(template_dict.get("include_contact_info", True)):
            return "", False
        return str(contact_ctx.get("office_address") or "").strip(), False
    if fkey == "office_phones":
        if not bool(template_dict.get("include_contact_info", True)):
            return "", False
        phones = [
            str(contact_ctx.get("main_phone") or "").strip(),
            str(contact_ctx.get("support_phone") or "").strip(),
        ]
        unique = [p for i, p in enumerate(phones) if p and p not in phones[:i]]
        return " | ".join(unique), False
    if fkey == "site_link":
        if not bool(template_dict.get("include_site_url", True)):
            return "", False
        site_url = str(contact_ctx.get("public_site_url") or "").strip().rstrip("/")
        slug = str(property_data.get("slug") or property_data.get("code") or "").strip()
        if site_url and slug:
            return f"{site_url}/properties/{slug}", False
        return "", False
    if fkey == "contact_links":
        parts: list[str] = []
        if bool(template_dict.get("include_contact_info", True)):
            main_phone = str(contact_ctx.get("main_phone") or "").strip()
            support_phone = str(contact_ctx.get("support_phone") or "").strip()
            if main_phone:
                parts.append(f"تماس: {main_phone}")
            if support_phone and support_phone != main_phone:
                parts.append(f"پشتیبانی: {support_phone}")
        if bool(template_dict.get("include_site_url", True)):
            site_url = str(contact_ctx.get("public_site_url") or "").strip().rstrip("/")
            slug = str(property_data.get("slug") or property_data.get("code") or "").strip()
            if site_url and slug:
                parts.append(f"مشاهده جزئیات: {site_url}/properties/{slug}")
            elif site_url:
                parts.append(f"وب سایت: {site_url}")
        if bool(template_dict.get("include_social_links", True)):
            socials: list[str] = []
            for key_name, label_fa in (
                ("telegram_url", "تلگرام"),
                ("rubika_url", "روبیکا"),
                ("instagram_url", "اینستاگرام"),
                ("whatsapp_url", "واتساپ"),
            ):
                u = str(contact_ctx.get(key_name) or "").strip()
                if u:
                    socials.append(f"{label_fa}: {u}")
            if socials:
                parts.append(" | ".join(socials))
        return "\n".join(parts), True

    # Fallback: check property_data directly or dynamic_lookup
    raw_fallback = property_data.get(fkey)
    if raw_fallback is None:
        raw_fallback = dynamic_lookup.get(fkey)
    if raw_fallback is None:
        return "", False
    if isinstance(raw_fallback, bool):
        return _format_bool_str(raw_fallback, true_txt, false_txt), False
    if isinstance(raw_fallback, list):
        return "، ".join(str(x).strip() for x in raw_fallback if str(x).strip()), False
    return str(raw_fallback).strip(), False


def render_ad_with_template(
    *,
    template_dict: dict[str, Any],
    property_data: dict[str, Any],
    contact_ctx: dict[str, Any] | None = None,
    include_price: bool = True,
    confidential_values: dict[str, Any] | None = None,
    allow_exact_location: bool = False,
) -> dict[str, Any]:
    """Render property ad text strictly using a single centralized AdTemplate definition."""
    ctx = contact_ctx if contact_ctx is not None else get_dynamic_contact_context()
    effective_data = dict(property_data)
    loc_mode = str(
        template_dict.get("location_display_mode")
        or template_dict.get("locationDisplayMode")
        or "approximate"
    ).strip()
    if loc_mode not in VALID_LOCATION_DISPLAY_MODES:
        loc_mode = "approximate"
    # Never allow level-5 exact coordinates when confidential values are checked on public paths
    effective_allow_exact = bool(allow_exact_location) and (loc_mode == "exact_internal")
    effective_data["__allowExactLocation"] = effective_allow_exact

    pricing = effective_data.get("pricing") if isinstance(effective_data.get("pricing"), dict) else {}
    dynamic_lookup = _build_dynamic_lookup(effective_data)
    deal_mode = _infer_effective_deal_mode(effective_data, pricing)

    fields_cfg = template_dict.get("fields_config") or []
    lines: list[str] = []
    used_fields: list[str] = []
    skipped_fields: list[str] = []

    header = str(template_dict.get("header_text") or "").strip()
    if header:
        lines.append(header)

    for raw_field in fields_cfg:
        if not isinstance(raw_field, dict):
            continue
        fkey = str(raw_field.get("field_key") or "").strip()
        if not raw_field.get("enabled", True):
            skipped_fields.append(fkey)
            continue

        scope = str(raw_field.get("deal_scope") or "all").strip()
        if scope == "sale_only" and deal_mode != "sale":
            skipped_fields.append(fkey)
            continue
        if scope == "rent_only" and deal_mode != "rent":
            skipped_fields.append(fkey)
            continue
        if scope == "mortgage_only" and deal_mode != "mortgage":
            skipped_fields.append(fkey)
            continue

        val_str, is_complete_block = _resolve_property_field_value(
            field=raw_field,
            property_data=effective_data,
            pricing=pricing,
            dynamic_lookup=dynamic_lookup,
            contact_ctx=ctx,
            template_dict=template_dict,
            include_price=include_price,
            deal_mode=deal_mode,
        )
        if not val_str:
            skipped_fields.append(fkey)
            continue

        prefix = str(raw_field.get("prefix_text") or "").strip()
        suffix = str(raw_field.get("suffix_text") or "").strip()
        show_label = bool(raw_field.get("show_label", True))
        label = str(raw_field.get("label") or fkey).strip()

        if is_complete_block:
            line = val_str
            if prefix:
                line = f"{prefix} {line}"
            if suffix:
                line = f"{line} {suffix}"
        else:
            body_part = f"{val_str} {suffix}".strip() if suffix else val_str
            if prefix:
                body_part = f"{prefix} {body_part}".strip()
            line = f"{label}: {body_part}" if (show_label and label) else body_part

        lines.append(line)
        used_fields.append(fkey)

    include_map_link = bool(template_dict.get("include_map_link", template_dict.get("includeMapLink", True)))
    wants_auto_link = (
        include_map_link
        and (loc_mode in {"approximate", "link_only"} or (loc_mode == "exact_internal" and effective_allow_exact))
        and ("map_link" not in used_fields)
        and ("location_link" not in used_fields)
    )
    if wants_auto_link:
        try:
            pub_lat_raw = effective_data.get("public_latitude") if effective_data.get("public_latitude") is not None else effective_data.get("publicLatitude")
            pub_lng_raw = effective_data.get("public_longitude") if effective_data.get("public_longitude") is not None else effective_data.get("publicLongitude")
            loc_sel = bool(effective_data.get("location_selected") if effective_data.get("location_selected") is not None else effective_data.get("locationSelected"))
            if loc_sel and pub_lat_raw is not None and pub_lng_raw is not None:
                p_lat = float(pub_lat_raw)
                p_lng = float(pub_lng_raw)
                osm_url = f"https://www.openstreetmap.org/?mlat={p_lat:.2f}&mlon={p_lng:.2f}#map=13/{p_lat:.2f}/{p_lng:.2f}"
                lines.append(f"مشاهده محدوده روی نقشه: {osm_url}")
        except (TypeError, ValueError):
            pass

    footer = str(template_dict.get("footer_text") or "").strip()
    if footer:
        lines.append(footer)

    rendered = "\n".join(line for line in lines if line.strip()).strip()
    public_values = [
        str(effective_data.get("city") or ""),
        str(effective_data.get("district") or ""),
        str(effective_data.get("public_location_label") or effective_data.get("publicLocationLabel") or ""),
        str(effective_data.get("title") or ""),
        str(ctx.get("office_address") or ""),
        str(ctx.get("main_phone") or ""),
        str(ctx.get("support_phone") or ""),
    ]
    assert_no_confidential_leak(
        rendered_text=rendered,
        confidential_values=confidential_values,
        public_values=[v for v in public_values if v],
    )
    return {
        "rendered_text": rendered,
        "template_id": str(template_dict.get("id") or ""),
        "template_key": str(template_dict.get("key") or ""),
        "template_name": str(template_dict.get("name") or ""),
        "deal_mode": deal_mode,
        "location_display_mode": loc_mode,
        "used_fields": used_fields,
        "skipped_fields": skipped_fields,
    }


def _property_model_to_ad_dict(prop: Any) -> dict[str, Any]:
    from apps.properties.serializers import PropertyPublicSerializer

    data = dict(PropertyPublicSerializer(prop).data)
    dyn = _build_dynamic_lookup(data)
    # Extract helpful fields directly from ORM or dynamic values
    if getattr(prop, "city_id", None) and getattr(prop.city, "province_id", None):
        data.setdefault("province", prop.city.province.name)
    data.setdefault("province", "آذربایجان شرقی")
    data.setdefault("public_latitude", getattr(prop, "public_latitude", None))
    data.setdefault("public_longitude", getattr(prop, "public_longitude", None))
    data.setdefault("boundary_polygon", list(getattr(prop, "boundary_polygon", []) or []))
    data.setdefault("location_selected", bool(getattr(prop, "location_selected", False)))
    data.setdefault("description", getattr(prop, "description", "") or "")
    data.setdefault("video_url", getattr(prop, "video_url", "") or "")
    data.setdefault("video_title", getattr(prop, "video_title", "") or "")
    data.setdefault("year_built", getattr(prop, "year_built", None))
    data.setdefault("bathrooms", getattr(prop, "bathrooms", None))
    data.setdefault("floor", getattr(prop, "floor", None))
    data.setdefault("total_floors", getattr(prop, "total_floors", None))
    data.setdefault("land_area", getattr(prop, "land_area", None))
    data.setdefault("parking_count", getattr(prop, "parking_count", None))
    if "has_parking" not in data and getattr(prop, "parking_count", None) is not None:
        data["has_parking"] = int(prop.parking_count or 0) > 0
    for key in (
        "bedrooms",
        "bathrooms",
        "floor",
        "total_floors",
        "year_built",
        "has_elevator",
        "has_parking",
        "car_accessible_alley",
        "habitable",
        "has_villa",
        "fruit_garden",
        "plantable_land",
        "water_channels_count",
        "utilities",
        "document_type",
    ):
        if key in dyn and data.get(key) is None:
            data[key] = dyn[key]
    return data


def _collect_archive_media_entries(property_data_or_model: Any) -> list[dict[str, Any]]:
    raw_items: list[dict[str, Any]] = []
    if not isinstance(property_data_or_model, dict) and hasattr(property_data_or_model, "id") and _orm_ready():
        try:
            from apps.media_files.models import PropertyMedia
            from apps.media_files.serializers import PropertyMediaSerializer

            qs = PropertyMedia.objects.filter(
                property=property_data_or_model, is_deleted=False
            ).order_by("-is_primary", "sort_order", "created_at")
            serialized = PropertyMediaSerializer(qs, many=True).data
            for item in serialized:
                raw_items.append(
                    {
                        "id": str(item.get("id") or ""),
                        "title": str(item.get("title") or item.get("alt_text") or "رسانه ملک"),
                        "media_type": str(item.get("media_type") or "image"),
                        "is_primary": bool(item.get("is_primary", False)),
                        "sort_order": int(item.get("sort_order") or 0),
                        "url": str(item.get("optimized_url") or item.get("url") or ""),
                        "thumbnail_url": str(item.get("thumbnail_url") or item.get("url") or ""),
                        "alt_text": str(item.get("alt_text") or ""),
                    }
                )
            return raw_items
        except Exception:
            pass

    if isinstance(property_data_or_model, dict):
        media_list = property_data_or_model.get("media") or property_data_or_model.get("media_items") or []
        if isinstance(media_list, list):
            for idx, item in enumerate(media_list):
                if not isinstance(item, dict):
                    continue
                url = str(item.get("optimized_url") or item.get("url") or "").strip()
                if not url:
                    continue
                raw_items.append(
                    {
                        "id": str(item.get("id") or f"m_{idx}"),
                        "title": str(item.get("title") or item.get("alt_text") or item.get("alt") or f"رسانه {idx + 1}"),
                        "media_type": str(item.get("media_type") or item.get("mediaType") or "image"),
                        "is_primary": bool(item.get("is_primary", item.get("isPrimary", idx == 0))),
                        "sort_order": int(item.get("sort_order", item.get("sortOrder", idx)) or idx),
                        "url": url,
                        "thumbnail_url": str(item.get("thumbnail_url") or item.get("thumbnailUrl") or url),
                        "alt_text": str(item.get("alt_text") or item.get("alt") or ""),
                    }
                )
    return raw_items


def select_property_media_for_ad(
    property_data_or_model: Any,
    template_dict: dict[str, Any],
    *,
    explicit_media_ids: list[str] | None = None,
) -> dict[str, Any]:
    include_media = bool(template_dict.get("include_media", True))
    max_images = max(0, min(10, int(template_dict.get("max_images", 5) or 0)))
    include_video = bool(template_dict.get("include_video", False))
    media_order = str(template_dict.get("media_order") or "primary_first").strip()
    if media_order not in {"primary_first", "gallery_order", "videos_first"}:
        media_order = "primary_first"

    policy = {
        "include_media": include_media,
        "max_images": max_images,
        "include_video": include_video,
        "media_order": media_order,
    }
    available = _collect_archive_media_entries(property_data_or_model)
    if media_order == "gallery_order":
        ordered_all = sorted(available, key=lambda x: (int(x.get("sort_order") or 0), 0 if x.get("is_primary") else 1))
    elif media_order == "videos_first":
        ordered_all = sorted(
            available,
            key=lambda x: (0 if x.get("media_type") == "video" else 1, 0 if x.get("is_primary") else 1, int(x.get("sort_order") or 0)),
        )
    else:
        ordered_all = sorted(
            available,
            key=lambda x: (0 if x.get("is_primary") else 1, 0 if x.get("media_type") == "image" else 1, int(x.get("sort_order") or 0)),
        )

    if explicit_media_ids is not None:
        by_id = {str(item["id"]): item for item in ordered_all if item.get("id")}
        chosen: list[dict[str, Any]] = []
        seen: set[str] = set()
        for raw_id in explicit_media_ids:
            sid = str(raw_id).strip()
            if not sid:
                continue
            if sid not in by_id:
                raise ValueError("شناسه رسانه انتخاب شده به این ملک تعلق ندارد.")
            if sid not in seen:
                seen.add(sid)
                chosen.append(by_id[sid])
        return {
            "media_items": chosen,
            "available_media": ordered_all,
            "media_policy": policy,
        }

    if not include_media:
        return {
            "media_items": [],
            "available_media": ordered_all,
            "media_policy": policy,
        }

    selected_images = [item for item in ordered_all if item.get("media_type") != "video"][:max_images]
    selected_videos = [item for item in ordered_all if item.get("media_type") == "video"] if include_video else []
    if media_order == "videos_first":
        combined = selected_videos + selected_images
    else:
        combined = selected_images + selected_videos
    return {
        "media_items": combined,
        "available_media": ordered_all,
        "media_policy": policy,
    }


def render_property_with_central_template(
    *,
    property_data_or_model: Any,
    template_id: str | None = None,
    template_key: str | None = None,
    template_override: dict[str, Any] | None = None,
    include_price: bool = True,
    public_site_url: str = "",
    confidential_values: dict[str, Any] | None = None,
    explicit_media_ids: list[str] | None = None,
) -> dict[str, Any]:
    if isinstance(property_data_or_model, dict):
        prop_dict = dict(property_data_or_model)
    else:
        prop_dict = _property_model_to_ad_dict(property_data_or_model)

    if template_override:
        tmpl = normalize_template_payload(template_override, partial=True)
        base = copy.deepcopy(DEFAULT_AD_TEMPLATES[0])
        base.update(tmpl)
        tmpl_dict = base
    else:
        cat_slug = str(
            prop_dict.get("category_slug")
            or prop_dict.get("categorySlug")
            or prop_dict.get("category")
            or ""
        ).strip()
        if not cat_slug:
            # Resolve from Persian category_title when standalone dict provided
            cat_title = str(prop_dict.get("category_title") or "").strip()
            title_map = {
                "آپارتمان": "apartment",
                "حیاط": "courtyard",
                "خانه و حیاط": "courtyard",
                "ویلا": "villa_garden",
                "باغ و ویلا": "villa_garden",
                "باغ ویلا": "villa_garden",
                "زمین": "land",
                "زمین و کلنگی": "land",
                "کلنگی": "land",
                "مغازه": "shop",
                "تجاری": "shop",
                "سوله": "industrial",
                "صنعتی": "industrial",
                "سوله و کارخانه": "industrial",
            }
            cat_slug = title_map.get(cat_title, "apartment")
        deal_type = str(prop_dict.get("deal_type") or prop_dict.get("dealType") or "").strip()
        if not deal_type:
            deal_label = str(prop_dict.get("deal_type_label") or "").strip()
            if "رهن کامل" in deal_label:
                deal_type = "mortgage"
            elif "رهن" in deal_label or "اجاره" in deal_label:
                deal_type = "rent"
            elif "پیش" in deal_label:
                deal_type = "presale"
            else:
                deal_type = "sale"
        tmpl_dict = resolve_default_ad_template(
            category_slug=cat_slug,
            deal_type=deal_type,
            property_data=prop_dict,
            template_key=template_key,
            template_id=template_id,
        )

    contact_ctx = get_dynamic_contact_context(public_site_url=public_site_url)
    rendered = render_ad_with_template(
        template_dict=tmpl_dict,
        property_data=prop_dict,
        contact_ctx=contact_ctx,
        include_price=include_price,
        confidential_values=confidential_values,
    )
    media_source = prop_dict if isinstance(property_data_or_model, dict) else property_data_or_model
    media_sel = select_property_media_for_ad(
        media_source,
        tmpl_dict,
        explicit_media_ids=explicit_media_ids,
    )
    rendered["media_items"] = media_sel["media_items"]
    rendered["available_media"] = media_sel["available_media"]
    rendered["media_policy"] = media_sel["media_policy"]
    rendered["media_count"] = len(media_sel["media_items"])
    return rendered


def list_ad_templates(*, include_inactive: bool = True) -> list[dict[str, Any]]:
    if not _orm_ready():
        return [copy.deepcopy(item) for item in DEFAULT_AD_TEMPLATES]
    try:
        from .models import AdTemplate

        ensure_default_ad_templates_in_db()
        qs = AdTemplate.objects.filter(is_deleted=False).order_by("sort_order", "name")
        if not include_inactive:
            qs = qs.filter(is_active=True)
        return [serialize_ad_template(row) for row in qs]
    except Exception:
        return [copy.deepcopy(item) for item in DEFAULT_AD_TEMPLATES]


def record_ad_template_audit(
    *,
    action: str,
    source: str,
    actor_type: str,
    actor_label: str,
    details: str,
    template: Any = None,
    template_key: str = "",
    template_name: str = "",
    before_snapshot: dict[str, Any] | None = None,
    after_snapshot: dict[str, Any] | None = None,
) -> None:
    if not _orm_ready():
        return
    try:
        from apps.audit.models import AuditLog
        from .models import AdTemplateAuditLog

        tkey = template_key or (getattr(template, "key", "") if template else "")
        tname = template_name or (getattr(template, "name", "") if template else "")
        AdTemplateAuditLog.objects.create(
            template=template if hasattr(template, "pk") else None,
            template_key=tkey[:80],
            template_name=tname[:160],
            action=action[:40],
            source=source[:32],
            actor_type=actor_type[:24],
            actor_label=actor_label[:120],
            details=details,
            before_snapshot=before_snapshot or {},
            after_snapshot=after_snapshot or {},
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="ad_templates",
            actor_type=actor_type[:24],
            actor_label=actor_label[:120],
            action=f"{action} ({tname or tkey})",
            details=details[:500],
        )
    except Exception:
        pass


def create_ad_template(
    *,
    payload: dict[str, Any],
    actor_label: str = "admin",
    source: str = "admin_panel",
) -> dict[str, Any]:
    from .models import AdTemplate

    ensure_default_ad_templates_in_db()
    cleaned = normalize_template_payload(payload, partial=False)
    base_key = cleaned["key"]
    unique_key = base_key
    suffix = 2
    while AdTemplate.objects.filter(key=unique_key).exists():
        unique_key = f"{base_key[:70]}_{suffix}"
        suffix += 1
    cleaned["key"] = unique_key

    with transaction.atomic():
        if cleaned.get("is_default") and cleaned.get("category_slug"):
            AdTemplate.objects.filter(
                category_slug=cleaned["category_slug"],
                deal_type=cleaned["deal_type"],
                is_default=True,
            ).update(is_default=False)

        obj = AdTemplate.objects.create(
            key=cleaned["key"],
            name=cleaned["name"],
            description=cleaned.get("description", ""),
            category_slug=cleaned.get("category_slug", ""),
            deal_type=cleaned.get("deal_type", "sale_presale"),
            is_active=bool(cleaned.get("is_active", True)),
            is_default=bool(cleaned.get("is_default", False)),
            is_system_core=False,
            header_text=cleaned.get("header_text", ""),
            footer_text=cleaned.get("footer_text", ""),
            divider_text=cleaned.get("divider_text", "------------------------"),
            include_contact_info=bool(cleaned.get("include_contact_info", True)),
            include_social_links=bool(cleaned.get("include_social_links", True)),
            include_site_url=bool(cleaned.get("include_site_url", True)),
            include_media=bool(cleaned.get("include_media", True)),
            max_images=int(cleaned.get("max_images", 5)),
            include_video=bool(cleaned.get("include_video", False)),
            media_order=str(cleaned.get("media_order", "primary_first") or "primary_first"),
            location_display_mode=str(cleaned.get("location_display_mode", "approximate") or "approximate"),
            include_map_link=bool(cleaned.get("include_map_link", True)),
            fields_config=cleaned["fields_config"],
            sort_order=int(cleaned.get("sort_order", 100)),
            created_by_label=actor_label[:120],
            updated_by_label=actor_label[:120],
        )
        snap = serialize_ad_template(obj)
        record_ad_template_audit(
            action="create",
            source=source,
            actor_type="admin",
            actor_label=actor_label,
            details=f"ایجاد قالب جدید آگهی: {obj.name}",
            template=obj,
            after_snapshot=snap,
        )
        return snap


def update_ad_template(
    *,
    template_id_or_key: str,
    payload: dict[str, Any],
    actor_label: str = "admin",
    source: str = "admin_panel",
) -> dict[str, Any]:
    from .models import AdTemplate

    ensure_default_ad_templates_in_db()
    obj = (
        AdTemplate.objects.filter(key=template_id_or_key, is_deleted=False).first()
        or AdTemplate.objects.filter(id=template_id_or_key, is_deleted=False).first()
    )
    if not obj:
        raise ValueError("قالب آگهی مورد نظر یافت نشد.")

    before = serialize_ad_template(obj)
    cleaned = normalize_template_payload(payload, partial=True)
    # System core templates retain their canonical key
    if obj.is_system_core:
        cleaned.pop("key", None)

    with transaction.atomic():
        if cleaned.get("is_default"):
            cat = cleaned.get("category_slug", obj.category_slug)
            dt = cleaned.get("deal_type", obj.deal_type)
            if cat:
                AdTemplate.objects.filter(
                    category_slug=cat, deal_type=dt, is_default=True
                ).exclude(id=obj.id).update(is_default=False)

        for field_name, val in cleaned.items():
            setattr(obj, field_name, val)
        obj.updated_by_label = actor_label[:120]
        obj.save()
        after = serialize_ad_template(obj)
        record_ad_template_audit(
            action="update",
            source=source,
            actor_type="admin",
            actor_label=actor_label,
            details=f"ویرایش قالب آگهی: {obj.name}",
            template=obj,
            before_snapshot=before,
            after_snapshot=after,
        )
        return after


def set_default_ad_template(
    *,
    template_id: str,
    actor_label: str = "admin",
    source: str = "admin_panel",
) -> dict[str, Any]:
    from .models import AdTemplate

    obj = AdTemplate.objects.filter(id=template_id, is_deleted=False).first()
    if not obj:
        raise ValueError("قالب آگهی مورد نظر یافت نشد.")
    before = serialize_ad_template(obj)
    with transaction.atomic():
        AdTemplate.objects.filter(
            category_slug=obj.category_slug, deal_type=obj.deal_type, is_default=True
        ).exclude(id=obj.id).update(is_default=False)
        obj.is_default = True
        obj.is_active = True
        obj.updated_by_label = actor_label[:120]
        obj.save(update_fields=["is_default", "is_active", "updated_by_label", "updated_at"])
        after = serialize_ad_template(obj)
        record_ad_template_audit(
            action="set_default",
            source=source,
            actor_type="admin",
            actor_label=actor_label,
            details=f"تعیین به عنوان قالب پیش فرض ({obj.category_slug} / {obj.deal_type})",
            template=obj,
            before_snapshot=before,
            after_snapshot=after,
        )
        return after


def delete_ad_template(
    *,
    template_id: str,
    actor_label: str = "admin",
    source: str = "admin_panel",
) -> None:
    from .models import AdTemplate

    obj = AdTemplate.objects.filter(id=template_id, is_deleted=False).first()
    if not obj:
        raise ValueError("قالب آگهی مورد نظر یافت نشد.")
    if obj.is_system_core:
        raise PermissionError("قالب های پایه سیستم قابل حذف نیستند؛ می توانید آن ها را ویرایش یا غیرفعال کنید.")
    before = serialize_ad_template(obj)
    record_ad_template_audit(
        action="delete",
        source=source,
        actor_type="admin",
        actor_label=actor_label,
        details=f"حذف قالب آگهی: {obj.name}",
        template=None,
        template_key=obj.key,
        template_name=obj.name,
        before_snapshot=before,
    )
    obj.delete()


def list_ad_template_history(*, template_id: str | None = None, limit: int = 80) -> list[dict[str, Any]]:
    from .models import AdTemplateAuditLog

    qs = AdTemplateAuditLog.objects.all().order_by("-created_at")
    if template_id:
        qs = qs.filter(template_id=template_id)
    return [serialize_ad_template_audit(item) for item in qs[:limit]]
