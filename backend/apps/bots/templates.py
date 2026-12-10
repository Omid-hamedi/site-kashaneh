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


def format_property_caption(
    *,
    platform: str,
    property_data: dict[str, Any],
    include_price: bool = True,
    public_site_url: str = "",
    confidential_values: dict[str, Any] | None = None,
    template_id: str | None = None,
    template_key: str | None = None,
) -> str:
    """Format strictly public property text via the single centralized Ad Template engine."""
    from apps.cms_settings.ad_templates_services import render_property_with_central_template

    result = render_property_with_central_template(
        property_data_or_model=property_data,
        template_id=template_id,
        template_key=template_key,
        include_price=include_price,
        public_site_url=public_site_url,
        confidential_values=confidential_values,
    )
    body = str(result.get("rendered_text") or "").strip()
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
