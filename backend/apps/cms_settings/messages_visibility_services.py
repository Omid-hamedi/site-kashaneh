"""Services, validation, default UI visibility catalog, and actor isolation for Messages & Visibility."""
from __future__ import annotations

import re
from datetime import datetime, timezone as py_timezone
from typing import Any
from urllib.parse import urlparse

MESSAGE_TYPE_CHOICES: tuple[tuple[str, str], ...] = (
    ("announcement", "اطلاعیه"),
    ("tutorial", "آموزش"),
    ("warning", "هشدار"),
    ("site_update", "به روزرسانی سایت"),
)

DISPLAY_MODE_CHOICES: tuple[tuple[str, str], ...] = (
    ("top_bar", "نوار اطلاع رسانی بالای صفحه"),
    ("inline_card", "کارت اطلاعیه داخل صفحه"),
    ("floating_modal", "پنجره شناور"),
    ("tutorial_box", "پیام آموزشی"),
)

APPEARANCE_THEME_CHOICES: tuple[tuple[str, str], ...] = (
    ("auto", "خودکار بر اساس نوع پیام"),
    ("navy", "آبی تیره کاشانه"),
    ("gold", "طلایی کاشانه"),
    ("emerald", "سبز تایید"),
    ("amber", "کهربایی هشدار"),
    ("rose", "قرمز مهم"),
    ("sky", "آبی آموزشی"),
)

AUDIENCE_CHOICES: tuple[tuple[str, str], ...] = (
    ("all", "همه کاربران"),
    ("authenticated", "فقط کاربران واردشده"),
    ("guests", "فقط کاربران مهمان"),
    ("admins", "مدیران پنل"),
)

BEHAVIOR_MODE_CHOICES: tuple[tuple[str, str], ...] = (
    ("dismiss_forever", "بستن دائمی برای کاربر تا انتشار نسخه جدید"),
    ("reshow_next_visit", "نمایش مجدد در بازدیدهای بعدی"),
)

TARGET_PAGE_CATALOG: tuple[dict[str, str], ...] = (
    {"key": "all_public", "label": "همه صفحات عمومی سایت", "scope": "public"},
    {"key": "home", "label": "صفحه اصلی", "scope": "public"},
    {"key": "properties", "label": "فهرست املاک", "scope": "public"},
    {"key": "special_properties", "label": "ملک های ویژه", "scope": "public"},
    {"key": "property_detail", "label": "جزئیات ملک", "scope": "public"},
    {"key": "submit_ad", "label": "ثبت آگهی مشتری", "scope": "public"},
    {"key": "chatbot", "label": "چت بات هوشمند", "scope": "public"},
    {"key": "tools", "label": "ابزارهای محاسبه و کمیسیون", "scope": "public"},
    {"key": "about", "label": "درباره ما", "scope": "public"},
    {"key": "contact", "label": "تماس با ما", "scope": "public"},
    {"key": "favorites_compare", "label": "علاقه مندی ها و مقایسه", "scope": "public"},
    {"key": "my_requests", "label": "درخواست های من", "scope": "public"},
    {"key": "login", "label": "ورود و ثبت نام", "scope": "public"},
    {"key": "admin_all", "label": "همه صفحات پنل مدیریت", "scope": "admin"},
)

VALID_TARGET_PAGE_KEYS = {item["key"] for item in TARGET_PAGE_CATALOG}
VALID_MESSAGE_TYPES = {k for k, _ in MESSAGE_TYPE_CHOICES}
VALID_DISPLAY_MODES = {k for k, _ in DISPLAY_MODE_CHOICES}
VALID_APPEARANCE_THEMES = {k for k, _ in APPEARANCE_THEME_CHOICES}
VALID_AUDIENCES = {k for k, _ in AUDIENCE_CHOICES}
VALID_BEHAVIORS = {k for k, _ in BEHAVIOR_MODE_CHOICES}

DEFAULT_VISIBILITY_SECTIONS: tuple[dict[str, Any], ...] = (
    # 1. Main navigation & drawers
    {
        "section_key": "nav_home",
        "title": "منوی صفحه اصلی",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و منوی کشویی موبایل",
        "parent_key": "",
        "route_path": "/",
        "description": "لینک مستقیم بازگشت به صفحه نخست در منوی هدر سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 10,
    },
    {
        "section_key": "nav_properties",
        "title": "منو و کشوی ملک ها",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و منوی کشویی موبایل",
        "parent_key": "",
        "route_path": "/properties",
        "description": "گزینه اصلی فهرست همه املاک همراه با منوی بازشوی دسته ها و معاملات.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 20,
    },
    {
        "section_key": "nav_special_properties",
        "title": "منو و کشوی ملک های ویژه",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و منوی کشویی موبایل",
        "parent_key": "",
        "route_path": "/properties/special",
        "description": "منوی تخصصی املاک ویژه به همراه زیرمنوی دسته بندی های ویژه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 30,
    },
    {
        "section_key": "nav_submit_ad",
        "title": "منوی ثبت آگهی",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و منوی کشویی موبایل",
        "parent_key": "",
        "route_path": "/submit-ad",
        "description": "دکمه و لینک ثبت آگهی توسط کاربران و مالکان در هدر سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 40,
    },
    {
        "section_key": "nav_chatbot",
        "title": "منوی چت بات هوشمند",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و فوتر",
        "parent_key": "",
        "route_path": "/chatbot",
        "description": "لینک دسترسی سریع به دستیار هوشمند ملکی کاشانه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 50,
    },
    {
        "section_key": "nav_tools",
        "title": "منوی ابزارهای ملکی",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و فوتر",
        "parent_key": "",
        "route_path": "/tools",
        "description": "لینک صفحه ابزارهای تبدیل رهن و اجاره و محاسبه کمیسیون.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 60,
    },
    {
        "section_key": "nav_contact",
        "title": "منوی تماس با ما",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و فوتر",
        "parent_key": "",
        "route_path": "/contact",
        "description": "لینک صفحه تماس با دفتر مرکزی کاشانه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 70,
    },
    {
        "section_key": "nav_about",
        "title": "منوی درباره ما",
        "category": "nav_menu",
        "location_label": "نوار بالای سایت و فوتر",
        "parent_key": "",
        "route_path": "/about",
        "description": "لینک معرفی مجموعه و پیام مدیریت املاک کاشانه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 80,
    },
    # 2. Submenus & header actions
    {
        "section_key": "submenu_properties_categories",
        "title": "زیرمنوی دسته بندی در کشوی ملک ها",
        "category": "nav_submenu",
        "location_label": "کشوی بازشوی منوی ملک ها و ملک های ویژه",
        "parent_key": "nav_properties",
        "route_path": "/properties",
        "description": "نمایش فهرست ۶ دسته استاندارد ملک هنگام بازشدن کشوی منو.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 90,
    },
    {
        "section_key": "submenu_properties_deals",
        "title": "زیرمنوی نوع معامله در کشوی ملک ها",
        "category": "nav_submenu",
        "location_label": "ستون دوم کشوی منوی ملک ها",
        "parent_key": "submenu_properties_categories",
        "route_path": "/properties",
        "description": "نمایش انواع معامله مجاز (فروش، رهن و اجاره، پیش خرید) درون کشو.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 100,
    },
    {
        "section_key": "nav_favorites",
        "title": "آیکون علاقه مندی ها در هدر",
        "category": "ui_icon",
        "location_label": "نوار ابزار بالای سایت",
        "parent_key": "",
        "route_path": "/favorites",
        "description": "دکمه آیکون قلب و لینک علاقه مندی ها در منوی کشویی و هدر.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 110,
    },
    {
        "section_key": "nav_compare",
        "title": "گزینه مقایسه املاک در منو",
        "category": "nav_submenu",
        "location_label": "منوی کاربر و کشوی موبایل",
        "parent_key": "",
        "route_path": "/compare",
        "description": "لینک دسترسی به صفحه مقایسه املاک از منوی حساب کاربری و موبایل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 120,
    },
    {
        "section_key": "nav_theme_toggle",
        "title": "دکمه تغییر حالت روشن و تاریک",
        "category": "action_button",
        "location_label": "نوار ابزار بالای سایت و کشوی موبایل",
        "parent_key": "",
        "route_path": "",
        "description": "کنترل تغییر پوسته روشن و تاریک برای بازدیدکنندگان سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 130,
    },
    {
        "section_key": "nav_auth_button",
        "title": "دکمه ورود و ثبت نام در هدر",
        "category": "action_button",
        "location_label": "نوار ابزار بالای سایت",
        "parent_key": "",
        "route_path": "/login",
        "description": "دکمه ورود و ثبت نام کاربران در نوار بالای سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 140,
    },
    # 3. Footer sections
    {
        "section_key": "footer_categories_links",
        "title": "ستون دسته بندی املاک در فوتر",
        "category": "nav_submenu",
        "location_label": "فوتر پایین تمام صفحات",
        "parent_key": "",
        "route_path": "",
        "description": "فهرست پیوندهای ۶ دسته بندی ملک در فوتر سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 150,
    },
    {
        "section_key": "footer_quick_links",
        "title": "ستون دسترسی سریع در فوتر",
        "category": "nav_submenu",
        "location_label": "فوتر پایین تمام صفحات",
        "parent_key": "",
        "route_path": "",
        "description": "لینک های دسترسی سریع صفحات اصلی در فوتر سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 160,
    },
    {
        "section_key": "footer_social_icons",
        "title": "آیکون های رسمی شبکه های اجتماعی فوتر",
        "category": "ui_icon",
        "location_label": "فوتر پایین تمام صفحات",
        "parent_key": "",
        "route_path": "",
        "description": "آیکون های رسمی اینستاگرام، تلگرام، واتساپ و روبیکا در فوتر.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 170,
    },
    # 4. Homepage sections & cards
    {
        "section_key": "home_hero_section",
        "title": "بخش اسلایدر و جستجوی سریع صفحه اصلی",
        "category": "homepage_section",
        "location_label": "بالای صفحه اصلی",
        "parent_key": "",
        "route_path": "/",
        "description": "بنر اصلی معرفی مجموعه به همراه اسلایدر و نوار جستجوی سریع املاک.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 180,
    },
    {
        "section_key": "feature_submit_ad_cta",
        "title": "دکمه ثبت آگهی در بنر صفحه اصلی",
        "category": "action_button",
        "location_label": "بنر صفحه اصلی",
        "parent_key": "home_hero_section",
        "route_path": "/submit-ad",
        "description": "دکمه فراخوان ثبت آگهی ملک شما در بخش نخست صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 190,
    },
    {
        "section_key": "home_deal_cards",
        "title": "کارت های سه گانه ورود سریع معاملات",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - زیر بنر",
        "parent_key": "",
        "route_path": "/",
        "description": "سه کارت خرید و فروش، رهن و اجاره، و پیش خرید و مشارکت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 200,
    },
    {
        "section_key": "home_regular_properties",
        "title": "اسلایدر آگهی های عادی صفحه اصلی",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - بخش ملک ها",
        "parent_key": "",
        "route_path": "/",
        "description": "نمایش سه کارت اخیر آگهی های عادی با دکمه ورق زدن در صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 210,
    },
    {
        "section_key": "home_categories_grid",
        "title": "شبکه ۶ دسته بندی املاک صفحه اصلی",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - بخش دسته بندی ها",
        "parent_key": "",
        "route_path": "/",
        "description": "کارت های ۶ دسته رسمی املاک با شمارنده فایل های فعال.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 220,
    },
    {
        "section_key": "home_special_card",
        "title": "کارت قابل انتخاب ملک ویژه در صفحه اصلی",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - کنار دسته بندی ها",
        "parent_key": "home_categories_grid",
        "route_path": "/properties/special",
        "description": "کارت طلایی ملک ویژه که با کلیک پنل فایل های ویژه را باز می کند.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 230,
    },
    {
        "section_key": "home_locations_section",
        "title": "بخش محدوده ها و محله های دارای فایل",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - میانه صفحه",
        "parent_key": "",
        "route_path": "/",
        "description": "کارت محله ها و شهرهای فعال آذربایجان شرقی در صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 240,
    },
    {
        "section_key": "home_latest_section",
        "title": "بخش جدیدترین فایل های ثبت شده",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - پایین صفحه",
        "parent_key": "",
        "route_path": "/",
        "description": "فهرست تازه ترین آگهی های تایید شده در صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 250,
    },
    {
        "section_key": "home_about_section",
        "title": "بخش معرفی مجموعه کاشانه در صفحه اصلی",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - بخش درباره کاشانه",
        "parent_key": "",
        "route_path": "/about",
        "description": "تصویر دفتر، آمار و دکمه های آشنایی با مجموعه در صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 260,
    },
    {
        "section_key": "home_testimonials_section",
        "title": "بخش دیدگاه مشتریان و مالکان",
        "category": "homepage_section",
        "location_label": "صفحه اصلی - انتهای صفحه",
        "parent_key": "",
        "route_path": "/",
        "description": "نمایش نظرات تایید شده مشتریان و مالکان در صفحه اصلی.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 270,
    },
    # 5. Buttons, icons & optional features
    {
        "section_key": "widget_android_download",
        "title": "آیکون و پنجره دانلود اپلیکیشن اندروید",
        "category": "ui_icon",
        "location_label": "گوشه پایین راست صفحه اصلی",
        "parent_key": "",
        "route_path": "/",
        "description": "دکمه دایره ای شناور دانلود مستقیم و کافه بازار نسخه اندروید.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 280,
    },
    {
        "section_key": "widget_floating_contact",
        "title": "دکمه شناور تماس با کاشانه",
        "category": "action_button",
        "location_label": "گوشه پایین چپ صفحات عمومی",
        "parent_key": "",
        "route_path": "/contact",
        "description": "دکمه ثابت دسترسی سریع به تماس با مجموعه در گوشه صفحه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 290,
    },
    {
        "section_key": "widget_floating_compare",
        "title": "دکمه شناور مقایسه املاک",
        "category": "ui_icon",
        "location_label": "گوشه پایین چپ بالای دکمه تماس",
        "parent_key": "",
        "route_path": "/compare",
        "description": "دکمه شناور شمارنده املاک انتخاب شده برای مقایسه.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 300,
    },
    {
        "section_key": "feature_favorites_button",
        "title": "آیکون نشان کردن روی کارت املاک",
        "category": "ui_icon",
        "location_label": "کارت های ملک در صفحات عمومی",
        "parent_key": "",
        "route_path": "/favorites",
        "description": "دکمه آیکون قلب روی تصویر کارت هر ملک برای افزودن به علاقه مندی ها.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 310,
    },
    {
        "section_key": "feature_compare_button",
        "title": "آیکون مقایسه روی کارت املاک",
        "category": "ui_icon",
        "location_label": "کارت های ملک در صفحات عمومی",
        "parent_key": "",
        "route_path": "/compare",
        "description": "دکمه آیکون مقایسه روی تصویر کارت هر ملک.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 320,
    },
    {
        "section_key": "feature_chatbot",
        "title": "صفحه و بخش چت بات هوش مصنوعی",
        "category": "optional_feature",
        "location_label": "مسیر /chatbot و دسترسی منو",
        "parent_key": "",
        "route_path": "/chatbot",
        "description": "نمایش قابلیت گفتگوی هوشمند ملکی در رابط کاربری سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 330,
    },
    {
        "section_key": "feature_tools_calculator",
        "title": "بخش ماشین حساب تبدیل رهن و اجاره",
        "category": "optional_feature",
        "location_label": "صفحه ابزارها و مسیر /tools/calculator",
        "parent_key": "",
        "route_path": "/tools/calculator",
        "description": "نمایش ابزار محاسبه و تبدیل رهن به اجاره در بخش ابزارهای سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 340,
    },
    {
        "section_key": "feature_tools_commission",
        "title": "بخش محاسبه گر کمیسیون املاک",
        "category": "optional_feature",
        "location_label": "صفحه ابزارها و مسیر /tools/commission",
        "parent_key": "",
        "route_path": "/tools/commission",
        "description": "نمایش ابزار محاسبه حق الزحمه معاملات ملکی در سایت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 350,
    },
    # 6. Admin panel sections (Primary admin retains protected access)
    {
        "section_key": "admin_overview",
        "title": "بخش داشبورد پنل مدیریت",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/dashboard",
        "description": "نمایش آیتم داشبورد و نمای کلی در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 400,
    },
    {
        "section_key": "admin_properties",
        "title": "بخش مدیریت املاک در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/properties",
        "description": "نمایش آیتم مدیریت املاک و فایل ها در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 410,
    },
    {
        "section_key": "admin_ads",
        "title": "بخش آگهی ها و قالب های انتشار در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/ads",
        "description": "نمایش بخش مستقل مدیریت قالب ها و ساختار متن آگهی ها در پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 415,
    },
    {
        "section_key": "admin_saved_locations",
        "title": "بخش مکان های ذخیره شده در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/saved-locations",
        "description": "نمایش آیتم مکان های ذخیره شده نقشه در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 420,
    },
    {
        "section_key": "admin_map_settings",
        "title": "بخش مدیریت و تنظیمات نقشه در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/map-settings",
        "description": "نمایش آیتم مدیریت استایل ها و تنظیمات سیستم نقشه OpenFreeMap در پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 425,
    },
    {
        "section_key": "admin_confidential",
        "title": "بخش اطلاعات محرمانه در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/private-information",
        "description": "نمایش آیتم اطلاعات محرمانه در منوی کناری پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 430,
    },
    {
        "section_key": "admin_coding",
        "title": "بخش انواع ملک و کدگذاری در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/categories",
        "description": "نمایش آیتم انواع ملک و کدگذاری در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 440,
    },
    {
        "section_key": "admin_reports",
        "title": "بخش آمار و گزارش ها در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/reports",
        "description": "نمایش آیتم آمار و گزارش ها در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 450,
    },
    {
        "section_key": "admin_homepage",
        "title": "بخش مدیریت صفحه اصلی در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/homepage",
        "description": "نمایش آیتم مدیریت صفحه اصلی در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 460,
    },
    {
        "section_key": "admin_about_contact",
        "title": "بخش تنظیمات درباره ما و تماس با ما در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/about-contact-settings",
        "description": "نمایش آیتم تنظیمات صفحات درباره ما و تماس با ما در پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 470,
    },
    {
        "section_key": "admin_messages",
        "title": "بخش مدیریت پیام ها و اطلاعیه ها در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/messages",
        "description": "نمایش آیتم مدیریت پیام ها، اطلاعیه ها و آموزش ها در پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 475,
    },
    {
        "section_key": "admin_integrations",
        "title": "بخش ارتباطات، شبکه ها و ربات ها در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/integrations",
        "description": "نمایش آیتم ربات های تلگرام و روبیکا در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 480,
    },
    {
        "section_key": "admin_external_connections",
        "title": "بخش مدیریت ارتباطات خارجی و پروکسی",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/external-connections",
        "description": "نمایش آیتم مدیریت ارتباطات خارجی و پروکسی تلگرام در پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 490,
    },
    {
        "section_key": "admin_chatbot",
        "title": "بخش تنظیمات چت بات در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/chatbot",
        "description": "نمایش آیتم تنظیمات چت بات هوش مصنوعی در منوی پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 500,
    },
    {
        "section_key": "admin_requests",
        "title": "بخش ثبت درخواست مشتری در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/customer-requests",
        "description": "نمایش آیتم درخواست های ثبت شده مشتریان در منوی پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 510,
    },
    {
        "section_key": "admin_user_logins",
        "title": "بخش ورود کاربران در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/user-logins",
        "description": "نمایش آیتم گزارش ورود و خروج کاربران در منوی پنل.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 520,
    },
    {
        "section_key": "admin_settings",
        "title": "بخش تنظیمات عمومی سامانه در پنل",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/settings",
        "description": "نمایش آیتم تنظیمات عمومی سامانه در منوی پنل مدیریت.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": False,
        "sort_order": 530,
    },
    {
        "section_key": "admin_visibility",
        "title": "بخش پنهان کردن (محافظت شده برای مدیر اصلی)",
        "category": "admin_section",
        "location_label": "منوی کناری پنل مدیریت",
        "parent_key": "",
        "route_path": "/admin/visibility",
        "description": "این بخش جهت جلوگیری از قفل شدن دسترسی مدیر اصلی همیشه برای مدیر اصلی قابل دسترسی می ماند.",
        "desktop_visible": True,
        "mobile_visible": True,
        "is_protected_for_primary_admin": True,
        "sort_order": 540,
    },
)

_SAFE_GUEST_TOKEN_RE = re.compile(r"^[a-zA-Z0-9_-]{8,64}$")


def sanitize_safe_cta_url(raw_url: str | None) -> str:
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith("/") and not cleaned.startswith("//"):
        return cleaned[:320]
    parsed = urlparse(cleaned)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return cleaned[:320]
    raise ValueError("لینک دکمه پیام باید مسیر داخلی (/...) یا نشانی معتبر با https:// یا http:// باشد.")


def parse_optional_iso_datetime(raw_val: Any, field_label: str) -> datetime | None:
    if raw_val in (None, "", "null"):
        return None
    if isinstance(raw_val, datetime):
        dt = raw_val
    else:
        txt = str(raw_val).strip()
        if txt.endswith("Z"):
            txt = txt[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(txt)
        except ValueError as exc:
            raise ValueError(f"فرمت تاریخ و ساعت {field_label} معتبر نیست.") from exc
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=py_timezone.utc)
    return dt


def validate_announcement_payload(data: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}

    if "title" in data or not partial:
        title = str(data.get("title") or "").strip()
        if not title:
            raise ValueError("عنوان پیام الزامی است.")
        if len(title) > 180:
            raise ValueError("عنوان پیام نباید بیش از ۱۸۰ کاراکتر باشد.")
        cleaned["title"] = title

    if "body" in data or not partial:
        body = str(data.get("body") or "").strip()
        if not body:
            raise ValueError("متن پیام الزامی است.")
        if len(body) > 4000:
            raise ValueError("متن پیام نباید بیش از ۴۰۰۰ کاراکتر باشد.")
        cleaned["body"] = body

    if "message_type" in data or not partial:
        mtype = str(data.get("message_type") or "announcement").strip()
        if mtype not in VALID_MESSAGE_TYPES:
            raise ValueError("نوع پیام معتبر نیست.")
        cleaned["message_type"] = mtype

    if "display_mode" in data or not partial:
        dmode = str(data.get("display_mode") or "inline_card").strip()
        if dmode not in VALID_DISPLAY_MODES:
            raise ValueError("نحوه نمایش پیام معتبر نیست.")
        cleaned["display_mode"] = dmode

    if "appearance_theme" in data or not partial:
        theme = str(data.get("appearance_theme") or "auto").strip()
        if theme not in VALID_APPEARANCE_THEMES:
            raise ValueError("رنگ یا ظاهر انتخاب شده معتبر نیست.")
        cleaned["appearance_theme"] = theme

    if "cta_label" in data or not partial:
        cleaned["cta_label"] = str(data.get("cta_label") or "").strip()[:80]

    if "cta_url" in data or not partial:
        cleaned["cta_url"] = sanitize_safe_cta_url(str(data.get("cta_url") or ""))

    if "is_active" in data or not partial:
        cleaned["is_active"] = bool(data.get("is_active", True))

    if "priority" in data or not partial:
        try:
            prio = int(data.get("priority", 10))
        except (TypeError, ValueError) as exc:
            raise ValueError("اولویت پیام باید عدد صحیح باشد.") from exc
        cleaned["priority"] = max(1, min(999, prio))

    if "target_pages" in data or not partial:
        raw_pages = data.get("target_pages")
        if raw_pages is None:
            pages = ["all_public"]
        elif isinstance(raw_pages, list):
            pages = [str(p).strip() for p in raw_pages if str(p).strip() in VALID_TARGET_PAGE_KEYS]
        else:
            raise ValueError("فهرست صفحات هدف باید به صورت آرایه ارسال شود.")
        if not pages:
            raise ValueError("حداقل یک صفحه یا گروه صفحات برای نمایش پیام انتخاب کنید.")
        cleaned["target_pages"] = list(dict.fromkeys(pages))

    if "audience" in data or not partial:
        aud = str(data.get("audience") or "all").strip()
        if aud not in VALID_AUDIENCES:
            raise ValueError("مخاطب هدف پیام معتبر نیست.")
        cleaned["audience"] = aud

    if "behavior_mode" in data or not partial:
        beh = str(data.get("behavior_mode") or "dismiss_forever").strip()
        if beh not in VALID_BEHAVIORS:
            raise ValueError("رفتار پس از بستن پیام معتبر نیست.")
        cleaned["behavior_mode"] = beh

    if "dismissible" in data or not partial:
        cleaned["dismissible"] = bool(data.get("dismissible", True))

    if "starts_at" in data or not partial:
        cleaned["starts_at"] = parse_optional_iso_datetime(data.get("starts_at"), "شروع انتشار")

    if "ends_at" in data or not partial:
        cleaned["ends_at"] = parse_optional_iso_datetime(data.get("ends_at"), "پایان انتشار")

    starts = cleaned.get("starts_at")
    ends = cleaned.get("ends_at")
    if starts is not None and ends is not None and ends <= starts:
        raise ValueError("تاریخ پایان انتشار باید بعد از تاریخ شروع انتشار باشد.")

    return cleaned


def compute_announcement_status(
    *,
    is_active: bool,
    starts_at: datetime | None,
    ends_at: datetime | None,
    now: datetime | None = None,
) -> str:
    current = now or datetime.now(py_timezone.utc)
    if starts_at and starts_at.tzinfo is None:
        starts_at = starts_at.replace(tzinfo=py_timezone.utc)
    if ends_at and ends_at.tzinfo is None:
        ends_at = ends_at.replace(tzinfo=py_timezone.utc)

    if not is_active:
        return "inactive"
    if starts_at and starts_at > current:
        return "scheduled"
    if ends_at and ends_at < current:
        return "expired"
    return "active"


def is_page_matched(target_pages: list[str] | tuple[str, ...], page_key: str) -> bool:
    clean_key = (page_key or "home").strip()
    pages = set(target_pages or [])
    if not pages:
        return False
    if clean_key == "admin_all" or clean_key.startswith("admin_"):
        return "admin_all" in pages or clean_key in pages
    if "all_public" in pages:
        return True
    return clean_key in pages


def is_audience_matched(
    audience: str,
    *,
    is_customer: bool,
    is_admin: bool,
) -> bool:
    if audience == "admins":
        return is_admin
    if audience == "authenticated":
        return is_customer or is_admin
    if audience == "guests":
        return not is_customer and not is_admin
    return not is_admin or audience == "all"


def filter_active_messages_for_viewer(
    messages: list[dict[str, Any]],
    *,
    page_key: str,
    is_customer: bool,
    is_admin: bool,
    dismissed_versions: dict[str, int],
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    current = now or datetime.now(py_timezone.utc)
    result: list[dict[str, Any]] = []
    for msg in messages:
        status = compute_announcement_status(
            is_active=bool(msg.get("is_active", False)),
            starts_at=parse_optional_iso_datetime(msg.get("starts_at"), "شروع")
            if isinstance(msg.get("starts_at"), str)
            else msg.get("starts_at"),
            ends_at=parse_optional_iso_datetime(msg.get("ends_at"), "پایان")
            if isinstance(msg.get("ends_at"), str)
            else msg.get("ends_at"),
            now=current,
        )
        if status != "active":
            continue
        if not is_page_matched(msg.get("target_pages") or [], page_key):
            continue
        if not is_audience_matched(
            str(msg.get("audience") or "all"),
            is_customer=is_customer,
            is_admin=is_admin,
        ):
            continue
        msg_id = str(msg.get("id") or "")
        version = int(msg.get("version") or 1)
        behavior = str(msg.get("behavior_mode") or "dismiss_forever")
        if behavior == "dismiss_forever":
            if int(dismissed_versions.get(msg_id, 0)) >= version:
                continue
        result.append(msg)

    result.sort(
        key=lambda m: (
            int(m.get("priority") or 0),
            str(m.get("created_at") or ""),
        ),
        reverse=True,
    )
    return result


def normalize_guest_token(raw_token: str | None) -> str | None:
    cleaned = (raw_token or "").strip()
    if not cleaned:
        return None
    if cleaned.startswith(("customer:", "admin:")):
        return None
    if not _SAFE_GUEST_TOKEN_RE.match(cleaned):
        return None
    return cleaned


def resolve_effective_visibility_map(
    rules: list[dict[str, Any]],
    *,
    is_primary_admin: bool = False,
) -> dict[str, dict[str, Any]]:
    """Resolve effective visibility including parent hierarchy while protecting primary admin routes."""
    by_key: dict[str, dict[str, Any]] = {str(r["section_key"]): dict(r) for r in rules}

    def _effective(key: str, device_field: str, visited: set[str]) -> bool:
        rule = by_key.get(key)
        if not rule:
            return True
        if is_primary_admin and bool(rule.get("is_protected_for_primary_admin")):
            return True
        if is_primary_admin and str(rule.get("category")) == "admin_section":
            # Primary admin never loses access to hidden admin sections' routes/settings
            return bool(rule.get(device_field, True))
        own = bool(rule.get(device_field, True))
        if not own:
            return False
        parent = str(rule.get("parent_key") or "").strip()
        if parent and parent in by_key and parent not in visited:
            visited.add(key)
            return _effective(parent, device_field, visited)
        return True

    resolved: dict[str, dict[str, Any]] = {}
    for key, rule in by_key.items():
        copy_rule = dict(rule)
        copy_rule["effective_desktop_visible"] = _effective(key, "desktop_visible", set())
        copy_rule["effective_mobile_visible"] = _effective(key, "mobile_visible", set())
        resolved[key] = copy_rule
    return resolved


# --- Django ORM helpers (lazy-imported so pure unit tests work cleanly) ---
def ensure_default_visibility_rules_in_db() -> None:
    from .models import UiVisibilityRule

    existing_keys = set(UiVisibilityRule.objects.values_list("section_key", flat=True))
    to_create: list[UiVisibilityRule] = []
    for item in DEFAULT_VISIBILITY_SECTIONS:
        if item["section_key"] not in existing_keys:
            to_create.append(
                UiVisibilityRule(
                    section_key=item["section_key"],
                    title=item["title"],
                    category=item["category"],
                    location_label=item["location_label"],
                    parent_key=item["parent_key"],
                    route_path=item["route_path"],
                    description=item["description"],
                    desktop_visible=bool(item["desktop_visible"]),
                    mobile_visible=bool(item["mobile_visible"]),
                    default_desktop_visible=bool(item["desktop_visible"]),
                    default_mobile_visible=bool(item["mobile_visible"]),
                    is_protected_for_primary_admin=bool(item["is_protected_for_primary_admin"]),
                    sort_order=int(item["sort_order"]),
                )
            )
    if to_create:
        UiVisibilityRule.objects.bulk_create(to_create, ignore_conflicts=True)
