"""Platform-specific bot caption formatting, welcome message, confidential-leak guard, and bot menus."""
from __future__ import annotations

from typing import Any

CUSTOMER_BOT_MENU: tuple[dict[str, str], ...] = (
    {"command": "/search", "label": "جستجوی ملک"},
    {"command": "/latest", "label": "جدیدترین املاک"},
    {"command": "/sale", "label": "فروش و خرید"},
    {"command": "/rent", "label": "رهن و اجاره"},
    {"command": "/contact", "label": "تماس با ما"},
    {"command": "/about", "label": "درباره ما"},
)

ADMIN_BOT_MENU: tuple[dict[str, str], ...] = (
    {"command": "/admin_status", "label": "وضعیت ربات ها و آمار"},
    {"command": "/admin_pending", "label": "فایل های در انتظار حذف"},
)

CONFIDENTIAL_FORBIDDEN_KEYS: tuple[str, ...] = (
    "owner_name",
    "owner_phone",
    "exact_address",
    "alley_plaque",
    "exact_lat",
    "exact_lng",
    "internal_notes",
)


class ConfidentialLeakDetectedError(RuntimeError):
    """Raised if an outgoing bot payload accidentally references confidential values."""


def assert_no_confidential_leak(
    *, rendered_text: str, confidential_values: dict[str, Any] | None = None
) -> None:
    lowered = rendered_text.lower()
    for key in CONFIDENTIAL_FORBIDDEN_KEYS:
        if key in lowered:
            raise ConfidentialLeakDetectedError("افشای کلید محرمانه در خروجی ربات شناسایی شد.")

    if confidential_values:
        for k in ("owner_name", "owner_phone", "exact_address", "alley_plaque"):
            val = str(confidential_values.get(k) or "").strip()
            if len(val) >= 4 and val in rendered_text:
                raise ConfidentialLeakDetectedError(
                    "اطلاعات محرمانه مالک یا آدرس دقیق نباید در ربات منتشر شود."
                )


def _format_price_lines(pricing: dict[str, Any]) -> str:
    if not isinstance(pricing, dict):
        return "قیمت: توافقی"
    if pricing.get("price"):
        line = f"قیمت کل: {pricing['price']:,} تومان"
        if pricing.get("price_per_meter"):
            line += f" (متری {pricing['price_per_meter']:,} تومان)"
        return line
    if pricing.get("deposit") and pricing.get("monthly_rent"):
        return f"ودیعه: {pricing['deposit']:,} تومان | اجاره ماهانه: {pricing['monthly_rent']:,} تومان"
    if pricing.get("deposit"):
        return f"رهن کامل: {pricing['deposit']:,} تومان"
    return "شرایط مالی: توافقی"


def format_property_caption(
    *,
    platform: str,
    property_data: dict[str, Any],
    include_price: bool = True,
    public_site_url: str = "",
    confidential_values: dict[str, Any] | None = None,
) -> str:
    """Format strictly public property text tailored for Telegram or Rubika."""
    code = str(property_data.get("code") or "")
    title = str(property_data.get("title") or "")
    category_title = str(property_data.get("category_title") or "")
    deal_label = str(property_data.get("deal_type_label") or "")
    city = str(property_data.get("city") or "تبریز")
    district = str(property_data.get("district") or "")
    loc_label = str(property_data.get("public_location_label") or "")
    area = property_data.get("area") or property_data.get("land_area")
    slug = str(property_data.get("slug") or code)

    location_str = f"{city}" + (f" - {district}" if district else "")
    if loc_label and loc_label not in location_str:
        location_str = f"{location_str} ({loc_label})"

    lines = [
        f"املاک کاشانه | کد {code}",
        f"{title}",
        f"دسته: {category_title} | معامله: {deal_label}",
        f"محدوده: {location_str}",
    ]
    if area:
        lines.append(f"متراژ: {area} متر مربع")
    if include_price:
        lines.append(_format_price_lines(property_data.get("pricing") or {}))

    if public_site_url:
        lines.append(f"مشاهده جزئیات: {public_site_url.rstrip('/')}/properties/{slug}")

    if platform == "telegram":
        header = "✨ " + lines[0]
        body = "\n".join([header] + lines[1:])
    else:
        body = "\n".join(lines)

    assert_no_confidential_leak(rendered_text=body, confidential_values=confidential_values)
    return body


def format_welcome_message(
    *,
    brand_name: str = "املاک کاشانه",
    public_site_url: str = "",
    is_admin: bool = False,
) -> str:
    """Build Persian welcome text for /start across Telegram and Rubika without ZWNJ."""
    lines = [
        f"سلام! به ربات رسمی {brand_name} خوش آمدید.",
        "",
        "این ربات مرجع رسمی معرفی و جستجوی فایل های ملکی فعال در تبریز و استان آذربایجان شرقی است.",
        "",
        "امکانات و خدمات ربات:",
        "- جستجوی سریع ملک بر اساس کد، عنوان یا محله",
        "- مشاهده جدیدترین املاک ثبت شده",
        "- تفکیک فایل های خرید و فروش و رهن و اجاره",
        "- دریافت اطلاعات تماس و نشانی دفتر مرکزی",
        "",
        "دستورات اصلی منو:",
        "/latest - جدیدترین املاک",
        "/sale - فایل های فروش و خرید",
        "/rent - فایل های رهن و اجاره",
        "/search <عبارت> - جستجوی ملک (مثال: /search ولیعصر)",
        "/contact - تماس با ما",
        "/about - درباره املاک کاشانه",
    ]
    if is_admin:
        lines.extend(
            [
                "",
                "دستورات مدیریتی مجاز برای شناسه شما:",
                "/admin_status - وضعیت ربات ها و آمار کل",
                "/admin_pending - تعداد فایل های در انتظار حذف",
            ]
        )
    if public_site_url:
        lines.extend(["", f"وب سایت رسمی: {public_site_url.rstrip('/')}"])
    return "\n".join(lines)


def format_contact_message(contact: dict[str, Any]) -> str:
    brand = str(contact.get("brand_name") or "املاک کاشانه")
    main_phone = str(contact.get("main_phone") or "تنظیم نشده")
    support_phone = str(contact.get("support_phone") or "")
    address = str(contact.get("office_address") or "تنظیم نشده")
    hours = str(contact.get("working_hours") or "تنظیم نشده")

    lines = [
        f"اطلاعات تماس {brand}",
        f"تلفن دفتر مرکزی: {main_phone}",
    ]
    if support_phone and support_phone != main_phone and not support_phone.startswith("CHANGE_ME"):
        lines.append(f"تلفن پشتیبانی: {support_phone}")
    lines.extend(
        [
            f"نشانی دفتر: {address}",
            f"ساعات کاری: {hours}",
        ]
    )
    return "\n".join(lines)


def format_about_message(about: dict[str, Any]) -> str:
    heading = str(about.get("heading") or "درباره املاک کاشانه")
    summary = str(about.get("summary") or "").strip()
    if not summary:
        summary = "سامانه تخصصی مشاوره خرید، فروش، پیش خرید، رهن و اجاره و مشارکت در تبریز و آذربایجان شرقی."
    return f"{heading}\n\n{summary}"
