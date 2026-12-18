"""Central domain rules for Kashaneh Real Estate (single source of truth)."""
from __future__ import annotations

from dataclasses import dataclass

DEFAULT_PROVINCE = "آذربایجان شرقی"
DEFAULT_CITY = "تبریز"

CURRENCY_UNIT = "تومان"
CURRENCY_CODE = "IRT"


@dataclass(frozen=True)
class CategoryDefinition:
    slug: str
    label_fa: str
    default_prefix: str
    supports_floor: bool
    supports_bedrooms: bool
    allowed_deals: tuple[str, ...]


ORDERED_CATEGORY_DEFINITIONS: tuple[CategoryDefinition, ...] = (
    CategoryDefinition(
        slug="apartment",
        label_fa="آپارتمان",
        default_prefix="APT",
        supports_floor=True,
        supports_bedrooms=True,
        allowed_deals=("sale", "sell", "presale", "pre_sell", "mortgage", "rent", "partnership"),
    ),
    CategoryDefinition(
        slug="courtyard",
        label_fa="حیاط",
        default_prefix="HAY",
        supports_floor=False,
        supports_bedrooms=True,
        allowed_deals=("sale", "sell", "mortgage", "rent", "partnership"),
    ),
    CategoryDefinition(
        slug="shop",
        label_fa="مغازه",
        default_prefix="MAG",
        supports_floor=True,
        supports_bedrooms=False,
        allowed_deals=("sale", "sell", "mortgage", "rent", "partnership"),
    ),
    CategoryDefinition(
        slug="villa_garden",
        label_fa="باغ و ویلا",
        default_prefix="BAG",
        supports_floor=False,
        supports_bedrooms=True,
        allowed_deals=("sale", "sell", "mortgage", "rent", "partnership"),
    ),
    CategoryDefinition(
        slug="land",
        label_fa="زمین و کلنگی",
        default_prefix="ZAM",
        supports_floor=False,
        supports_bedrooms=False,
        allowed_deals=("sale", "sell", "partnership"),
    ),
    CategoryDefinition(
        slug="industrial",
        label_fa="سوله و کارخانه",
        default_prefix="SUL",
        supports_floor=False,
        supports_bedrooms=False,
        allowed_deals=("sale", "sell", "partnership"),
    ),
)

CATEGORY_BY_SLUG: dict[str, CategoryDefinition] = {
    item.slug: item for item in ORDERED_CATEGORY_DEFINITIONS
}

DEAL_TYPE_LABELS_FA: dict[str, str] = {
    "sale": "خرید",
    "sell": "به فروش",
    "presale": "پیش خرید",
    "pre_sell": "پیش فروش",
    "mortgage": "رهن کامل",
    "rent": "رهن و اجاره",
    "partnership": "مشارکت",
}

PROPERTY_STATUS_LABELS_FA: dict[str, str] = {
    "active": "فعال",
    "inactive": "غیرفعال",
    "sold": "فروخته شده",
    "rented": "اجاره رفته",
    "archived": "آرشیوشده",
    "pending_deletion": "در انتظار حذف",
}

PUBLIC_PUBLISHABLE_STATUSES: tuple[str, ...] = ("active",)


def validate_category_and_deal_type(category: str, deal_type: str) -> None:
    """Enforce central category/deal rules on create, update, and search filters."""
    category_def = CATEGORY_BY_SLUG.get(category)
    if category_def is None:
        raise ValueError(f"دسته ملک نامعتبر است: {category}")
    if deal_type not in DEAL_TYPE_LABELS_FA:
        raise ValueError(f"نوع معامله نامعتبر است: {deal_type}")
    if deal_type not in category_def.allowed_deals:
        if deal_type == "presale":
            raise ValueError("نوع معامله پیش خرید فقط برای دسته آپارتمان مجاز است.")
        raise ValueError(
            f"نوع معامله «{DEAL_TYPE_LABELS_FA[deal_type]}» برای دسته «{category_def.label_fa}» مجاز نیست."
        )
