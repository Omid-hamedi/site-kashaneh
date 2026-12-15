"""Stage 25 tests: Dedicated باغ و ویلا (villa_garden) template, independent document section, conditional has_villa specs, general water_channels_count + description across all categories, and zero ZWNJ."""
from __future__ import annotations

import ast
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from apps.cms_settings.ad_templates_services import (  # noqa: E402
    AVAILABLE_AD_FIELD_CATALOG,
    DEFAULT_AD_TEMPLATES,
    _field,
    render_property_with_central_template,
)
from apps.core.seed_service import BASE_DYNAMIC_FIELDS  # noqa: E402
from apps.properties.dynamic_fields import serialize_public_dynamic_values  # noqa: E402


ALL_SIX_CATEGORIES = (
    "apartment",
    "courtyard",
    "shop",
    "villa_garden",
    "land",
    "industrial",
)


class _DummyCategoryQueryset:
    def __init__(self, category_ids: set[int]):
        self._ids = category_ids

    def filter(self, *, id: int):
        return SimpleNamespace(exists=lambda: id in self._ids)


class _DummyDynamicFieldValue:
    def __init__(
        self,
        key: str,
        label_fa: str,
        field_type: str,
        *,
        value_int: int | None = None,
        value_bool: bool | None = None,
        value_text: str = "",
        selected_option_val: str | None = None,
        selected_option_label: str | None = None,
        allowed_cat_ids: set[int] | None = None,
        is_active: bool = True,
        is_public: bool = True,
    ):
        self.field = SimpleNamespace(
            key=key,
            label_fa=label_fa,
            field_type=field_type,
            is_active=is_active,
            is_public=is_public,
            categories=_DummyCategoryQueryset(allowed_cat_ids or {1}),
        )
        self.value_int = value_int
        self.value_bool = value_bool
        self.value_text = value_text
        if selected_option_val is not None:
            self.selected_option_id = 10
            self.selected_option = SimpleNamespace(
                is_active=True,
                value=selected_option_val,
                label_fa=selected_option_label or selected_option_val,
            )
        else:
            self.selected_option_id = None
            self.selected_option = None


class _DummyDynamicValueManager:
    def __init__(self, rows: list[_DummyDynamicFieldValue]):
        self._rows = rows

    def select_related(self, *args):
        return self

    def prefetch_related(self, *args):
        return list(self._rows)


class _DummyPropertyForDynamic:
    def __init__(self, category_id: int, category_slug: str, rows: list[_DummyDynamicFieldValue]):
        self.category_id = category_id
        self.category = SimpleNamespace(id=category_id, slug=category_slug)
        self.dynamic_values = _DummyDynamicValueManager(rows)


class Stage25VillaGardenTemplateTests(unittest.TestCase):
    def test_seed_dynamic_fields_schema_and_categories(self) -> None:
        by_key = {item.key: item for item in BASE_DYNAMIC_FIELDS}

        self.assertIn("villa_garden", by_key["total_floors"].categories)
        self.assertNotIn("villa_garden", by_key["floor"].categories)

        for villa_key in ("has_villa", "fruit_garden", "plantable_land"):
            self.assertIn(villa_key, by_key)
            self.assertEqual(by_key[villa_key].categories, ("villa_garden",))
            self.assertEqual(by_key[villa_key].field_type, "boolean")

        self.assertIn("water_channels_count", by_key)
        self.assertEqual(by_key["water_channels_count"].field_type, "integer")
        self.assertEqual(tuple(by_key["water_channels_count"].categories), ALL_SIX_CATEGORIES)

        self.assertIn("extra_notes", by_key)
        self.assertEqual(tuple(by_key["extra_notes"].categories), ALL_SIX_CATEGORIES)

    def test_dynamic_fields_serialization_conditional_villa_branches(self) -> None:
        villa_cat_id = 4
        shared_rows = [
            _DummyDynamicFieldValue(
                "floor", "طبقه", "integer", value_int=2, allowed_cat_ids={1, 3}
            ),
            _DummyDynamicFieldValue(
                "total_floors", "تعداد طبقات", "integer", value_int=2, allowed_cat_ids={1, 2, 3, 4}
            ),
            _DummyDynamicFieldValue(
                "bedrooms", "تعداد اتاق خواب", "integer", value_int=3, allowed_cat_ids={1, 2, 4}
            ),
            _DummyDynamicFieldValue(
                "bathrooms", "سرویس بهداشتی", "integer", value_int=2, allowed_cat_ids={1, 2, 4}
            ),
            _DummyDynamicFieldValue(
                "year_built", "سال ساخت", "integer", value_int=1401, allowed_cat_ids={1, 2, 3, 4, 6}
            ),
            _DummyDynamicFieldValue(
                "fruit_garden", "باغ میوه", "boolean", value_bool=True, allowed_cat_ids={4}
            ),
            _DummyDynamicFieldValue(
                "plantable_land",
                "زمین خالی مناسب برای کاشت",
                "boolean",
                value_bool=True,
                allowed_cat_ids={4},
            ),
            _DummyDynamicFieldValue(
                "water_channels_count",
                "تعداد راه آب",
                "integer",
                value_int=2,
                allowed_cat_ids={1, 2, 3, 4, 5, 6},
            ),
            _DummyDynamicFieldValue(
                "document_type",
                "نوع سند",
                "select",
                selected_option_val="تک برگ",
                selected_option_label="تک برگ",
                allowed_cat_ids={1, 2, 3, 4, 5, 6},
            ),
        ]

        prop_with_villa = _DummyPropertyForDynamic(
            villa_cat_id,
            "villa_garden",
            [
                _DummyDynamicFieldValue(
                    "has_villa", "ویلا دارد؟", "boolean", value_bool=True, allowed_cat_ids={4}
                ),
                *shared_rows,
            ],
        )
        out_with_villa = {item["key"]: item for item in serialize_public_dynamic_values(prop_with_villa)}
        self.assertEqual(out_with_villa["has_villa"]["display"], "بله")
        self.assertIn("total_floors", out_with_villa)
        self.assertIn("bedrooms", out_with_villa)
        self.assertIn("bathrooms", out_with_villa)
        self.assertIn("year_built", out_with_villa)
        self.assertIn("water_channels_count", out_with_villa)
        self.assertIn("document_type", out_with_villa)
        self.assertNotIn("floor", out_with_villa)
        self.assertNotIn("fruit_garden", out_with_villa)
        self.assertNotIn("plantable_land", out_with_villa)

        prop_without_villa = _DummyPropertyForDynamic(
            villa_cat_id,
            "villa_garden",
            [
                _DummyDynamicFieldValue(
                    "has_villa", "ویلا دارد؟", "boolean", value_bool=False, allowed_cat_ids={4}
                ),
                *shared_rows,
            ],
        )
        out_without_villa = {item["key"]: item for item in serialize_public_dynamic_values(prop_without_villa)}
        self.assertEqual(out_without_villa["has_villa"]["display"], "خیر")
        self.assertIn("fruit_garden", out_without_villa)
        self.assertIn("plantable_land", out_without_villa)
        self.assertIn("water_channels_count", out_without_villa)
        self.assertIn("document_type", out_without_villa)
        self.assertNotIn("floor", out_without_villa)
        self.assertNotIn("total_floors", out_without_villa)
        self.assertNotIn("bedrooms", out_without_villa)
        self.assertNotIn("bathrooms", out_without_villa)
        self.assertNotIn("year_built", out_without_villa)

    def test_ad_template_rendering_for_villa_garden_and_general_water_channels(self) -> None:
        catalog_keys = {item["field_key"] for item in AVAILABLE_AD_FIELD_CATALOG}
        for key in ("has_villa", "fruit_garden", "plantable_land", "water_channels_count"):
            self.assertIn(key, catalog_keys)

        villa_tmpl = next(t for t in DEFAULT_AD_TEMPLATES if t["key"] == "sale_villa_garden")
        villa_field_keys = {f["field_key"] for f in villa_tmpl["fields_config"] if f.get("enabled", True)}
        for expected_field in (
            "document_type",
            "has_villa",
            "total_floors",
            "bedrooms",
            "bathrooms",
            "year_built",
            "fruit_garden",
            "plantable_land",
            "water_channels_count",
        ):
            self.assertIn(expected_field, villa_field_keys)

        villa_yes_res = render_property_with_central_template(
            property_data_or_model={
                "code": "BAG-9101",
                "title": "باغ ویلا دوبلکس باسمنج",
                "category_slug": "villa_garden",
                "deal_type": "sale",
                "city": "تبریز",
                "district": "باسمنج",
                "area": 220,
                "land_area": 1000,
                "document_type": "تک برگ",
                "has_villa": True,
                "total_floors": 2,
                "bedrooms": 3,
                "bathrooms": 2,
                "year_built": 1401,
                "floor": 4,
                "fruit_garden": True,
                "plantable_land": True,
                "water_channels_count": 2,
                "pricing": {"price": 18_500_000_000},
                "description": "باغ ویلا با انشعابات کامل و راه آب اختصاصی.",
            }
        )
        txt_yes = villa_yes_res["rendered_text"]
        self.assertIn("تک برگ", txt_yes)
        self.assertIn("ویلا دارد: بله", txt_yes)
        self.assertIn("تعداد طبقات: 2", txt_yes)
        self.assertIn("تعداد خواب: 3", txt_yes)
        self.assertIn("تعداد سرویس بهداشتی: 2", txt_yes)
        self.assertIn("سال ساخت: 1401", txt_yes)
        self.assertIn("تعداد راه آب: 2", txt_yes)
        self.assertIn("باغ ویلا با انشعابات کامل", txt_yes)
        self.assertNotIn("باغ میوه:", txt_yes)
        self.assertNotIn("زمین خالی مناسب برای کاشت", txt_yes)
        self.assertNotIn("طبقه: 4", txt_yes)

        villa_no_res = render_property_with_central_template(
            property_data_or_model={
                "code": "BAG-9102",
                "title": "باغ میوه مستقل شادباد",
                "category_slug": "villa_garden",
                "deal_type": "sale",
                "city": "تبریز",
                "district": "شادباد",
                "land_area": 1500,
                "document_type": "قولنامه معتبر",
                "has_villa": False,
                "total_floors": 2,
                "bedrooms": 3,
                "bathrooms": 2,
                "year_built": 1401,
                "fruit_garden": True,
                "plantable_land": True,
                "water_channels_count": 3,
                "pricing": {"price": 9_000_000_000},
                "description": "قطعه باغ دارای درختان بارده و زمین مناسب کاشت.",
            }
        )
        txt_no = villa_no_res["rendered_text"]
        self.assertIn("قولنامه معتبر", txt_no)
        self.assertIn("ویلا دارد: خیر", txt_no)
        self.assertIn("باغ میوه: دارد", txt_no)
        self.assertIn("زمین خالی مناسب برای کاشت: دارد", txt_no)
        self.assertIn("تعداد راه آب: 3", txt_no)
        self.assertIn("قطعه باغ دارای درختان بارده", txt_no)
        self.assertNotIn("تعداد طبقات:", txt_no)
        self.assertNotIn("تعداد خواب:", txt_no)
        self.assertNotIn("تعداد سرویس بهداشتی:", txt_no)
        self.assertNotIn("سال ساخت:", txt_no)

        land_res = render_property_with_central_template(
            property_data_or_model={
                "code": "ZAM-4401",
                "title": "زمین کشاورزی آبیاری دار",
                "category_slug": "land",
                "deal_type": "sale",
                "city": "تبریز",
                "district": "سردرود",
                "land_area": 2000,
                "water_channels_count": 4,
                "pricing": {"price": 12_000_000_000},
                "description": "زمین با حقابه و چهار راه آب عمومی.",
            },
            template_override={
                "key": "sale_land_custom",
                "category_slug": "land",
                "fields_config": [
                    _field("code", "کد ملک"),
                    _field("title", "عنوان آگهی"),
                    _field("land_area", "مساحت زمین", suffix_text="متر مربع"),
                    _field("water_channels_count", "تعداد راه آب"),
                    _field("price", "قیمت کل", suffix_text="تومان", deal_scope="sale_only"),
                    _field("description", "توضیحات"),
                ],
            },
        )
        self.assertIn("تعداد راه آب: 4", land_res["rendered_text"])
        self.assertIn("چهار راه آب عمومی", land_res["rendered_text"])

    def test_frontend_template_structure_and_zero_zwnj_across_all_touched_files(self) -> None:
        form_src = (ROOT_DIR / "src/pages/admin/AdminPropertyFormPage.tsx").read_text(encoding="utf-8")
        # Price & area sections preserved
        self.assertIn('data-field="price"', form_src)
        self.assertIn('data-field="pricePerMeter"', form_src)
        self.assertIn('data-field="deposit"', form_src)
        self.assertIn('data-field="monthlyRent"', form_src)
        self.assertIn('data-field="area"', form_src)
        self.assertIn('data-field="landArea"', form_src)

        # Dedicated villa_garden template structure & general fields
        self.assertIn("categoryIsVillaGarden(category)", form_src)
        self.assertIn("بخش سند ملک", form_src)
        self.assertIn('label="ویلا دارد؟"', form_src)
        self.assertIn('label="تعداد طبقات"', form_src)
        self.assertIn('label="تعداد اتاق خواب"', form_src)
        self.assertIn('label="تعداد سرویس بهداشتی"', form_src)
        self.assertIn('label="سال ساخت"', form_src)
        self.assertIn('label="باغ میوه"', form_src)
        self.assertIn('label="زمین خالی مناسب برای کاشت"', form_src)
        self.assertIn('label="تعداد راه آب"', form_src)
        self.assertIn('label="توضیحات تکمیلی عمومی ملک"', form_src)

        python_files = [
            "backend/apps/core/seed_service.py",
            "backend/apps/properties/dynamic_fields.py",
            "backend/apps/properties/services.py",
            "backend/apps/properties/migrations/0006_villa_garden_template_fields.py",
            "backend/apps/cms_settings/ad_templates_services.py",
            "backend/apps/cms_settings/chatbot_ad_tools.py",
            "backend/tests/test_stage25_villa_garden_template.py",
        ]
        for rel in python_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertIsNotNone(ast.parse(text), f"Python AST error in {rel}")

        ts_files = [
            "src/types/kashaneh.ts",
            "src/lib/formatters.ts",
            "src/services/seedData.ts",
            "src/services/kashanehApi.ts",
            "src/pages/admin/AdminPropertyFormPage.tsx",
            "src/pages/admin/AdminPropertyDetailPage.tsx",
            "src/pages/public/PropertyDetailPage.tsx",
            "src/components/property/PropertyCard.tsx",
            "server.ts",
            "server-ad-templates.ts",
            "server-bots.ts",
            "server-chatbot-ads.ts",
        ]
        for rel in ts_files:
            path = ROOT_DIR / rel
            self.assertTrue(path.exists(), f"Missing file: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("\u200c", text, f"Forbidden ZWNJ in {rel}")
            self.assertNotIn("window.alert", text, f"Forbidden window.alert in {rel}")
            self.assertNotIn("window.confirm", text, f"Forbidden window.confirm in {rel}")
            self.assertNotIn("window.open", text, f"Forbidden window.open in {rel}")
            self.assertNotIn("dangerouslySetInnerHTML", text, f"Forbidden dangerouslySetInnerHTML in {rel}")


if __name__ == "__main__":
    unittest.main()
