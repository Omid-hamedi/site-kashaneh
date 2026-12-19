"""Manageable homepage, testimonials, SEO, site settings, and commission parameters."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class SiteSettings(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    brand_name = models.CharField(max_length=120, default="املاک کاشانه")
    tagline = models.CharField(max_length=220, blank=True)
    brand_logo_url = models.CharField(max_length=500, blank=True)
    favicon_url = models.CharField(max_length=500, blank=True, default="")
    public_site_url = models.CharField(max_length=255, blank=True, default="")
    primary_color = models.CharField(max_length=16, default="#0B1F3A")
    secondary_color = models.CharField(max_length=16, default="#C59B27")

    main_phone = models.CharField(max_length=64, blank=True)
    support_phone = models.CharField(max_length=64, blank=True)
    office_phone = models.CharField(max_length=64, blank=True)
    support_email = models.EmailField(blank=True)
    office_address = models.TextField(blank=True)
    working_hours = models.CharField(max_length=180, blank=True)

    whatsapp_url = models.URLField(blank=True)
    telegram_url = models.URLField(blank=True)
    rubika_url = models.URLField(blank=True)
    instagram_url = models.URLField(blank=True)

    office_map_configured = models.BooleanField(default=False)
    default_map_center = models.CharField(max_length=40, default="38.0792,46.2887")
    default_map_zoom = models.PositiveSmallIntegerField(default=12)

    max_images_per_property = models.PositiveSmallIntegerField(default=30)
    max_video_size_mb = models.PositiveSmallIntegerField(default=100)
    items_per_page = models.PositiveSmallIntegerField(default=9)
    maintenance_mode = models.BooleanField(default=False)

    class Meta:
        db_table = "kashaneh_site_settings"


class CommissionConfig(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    sale_percent_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0.50)
    rent_month_factor = models.DecimalField(max_digits=5, decimal_places=2, default=0.25)
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=10.00)
    configurable_note = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_commission_configs"


class SeoSettings(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    site_title_template = models.CharField(max_length=160, default="{title} | املاک کاشانه")
    default_title = models.CharField(max_length=160, default="املاک کاشانه | سامانه هوشمند املاک تبریز")
    default_description = models.TextField(blank=True)
    default_keywords = models.JSONField(default=list, blank=True)
    og_site_name = models.CharField(max_length=120, default="املاک کاشانه")
    default_og_title = models.CharField(max_length=160, blank=True)
    default_og_description = models.TextField(blank=True)
    og_default_image = models.CharField(max_length=500, blank=True)
    property_title_pattern = models.CharField(
        max_length=200,
        default="{deal_type} {category} {area} متری در {district} {city} | املاک کاشانه",
    )
    property_description_pattern = models.TextField(
        default="{deal_type} {category} با کد {code} در محدوده {district} {city}. {price_text}. برای مشاهده تصاویر و جزییات کامل کلیک کنید."
    )
    default_schema_type = models.CharField(max_length=48, default="RealEstateAgent")
    enable_schema_markup = models.BooleanField(default=True)
    enable_canonical_urls = models.BooleanField(default=True)
    auto_generate_sitemap = models.BooleanField(default=True)
    robots_txt = models.TextField(blank=True)
    google_site_verification = models.CharField(max_length=160, blank=True, default="")

    class Meta:
        db_table = "kashaneh_seo_settings"


class HomepageConfig(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    hero_badge_text = models.CharField(max_length=140, blank=True)
    featured_title = models.CharField(max_length=140, default="فایل های ویژه کاشانه")
    featured_subtitle = models.CharField(max_length=220, blank=True)
    latest_title = models.CharField(max_length=140, default="جدیدترین فایل های ثبت شده")
    featured_properties = models.ManyToManyField(
        "properties.Property", related_name="featured_on_homepage", blank=True
    )
    latest_properties = models.ManyToManyField(
        "properties.Property", related_name="latest_on_homepage", blank=True
    )
    about_heading = models.CharField(max_length=160, blank=True)
    about_summary = models.TextField(blank=True)
    about_history_text = models.TextField(blank=True)
    footer_tagline = models.CharField(max_length=220, blank=True)
    footer_legal_note = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_homepage_configs"


class HeroSlide(UUIDTimeStampedModel):
    homepage = models.ForeignKey(
        HomepageConfig, on_delete=models.CASCADE, related_name="hero_slides"
    )
    title = models.CharField(max_length=180)
    subtitle = models.CharField(max_length=240, blank=True)
    cta_label = models.CharField(max_length=60, default="مشاهده فایل ها")
    cta_link = models.CharField(max_length=220, default="/properties")
    image_url = models.CharField(max_length=320, blank=True)
    property_code = models.CharField(max_length=32, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_hero_slides"
        ordering = ["sort_order", "created_at"]


class Testimonial(UUIDTimeStampedModel):
    author_name = models.CharField(max_length=120)
    role_or_district = models.CharField(max_length=120, blank=True)
    deal_summary = models.CharField(max_length=180, blank=True)
    quote = models.TextField()
    approved = models.BooleanField(default=False, db_index=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "kashaneh_testimonials"
        ordering = ["sort_order", "-created_at"]


class AndroidAppSettings(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    app_title = models.CharField(max_length=120, default="اپلیکیشن املاک کاشانه")
    version_name = models.CharField(max_length=32, blank=True)
    version_code = models.PositiveIntegerField(default=1)
    release_notes = models.TextField(blank=True)
    file_size_label = models.CharField(max_length=40, blank=True)
    sha256_checksum = models.CharField(max_length=64, blank=True)

    direct_download_enabled = models.BooleanField(default=False)
    apk_download_url = models.CharField(max_length=500, blank=True)

    bazaar_download_enabled = models.BooleanField(default=False)
    bazaar_url = models.CharField(max_length=500, blank=True)

    modal_open_count = models.PositiveIntegerField(default=0)
    direct_download_clicks = models.PositiveIntegerField(default=0)
    bazaar_redirect_clicks = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "kashaneh_android_app_settings"


class ChatbotSettings(UUIDTimeStampedModel):
    class ConnectionStatus(models.TextChoices):
        NOT_TESTED = "not_tested", "آزمایش نشده"
        CONNECTED = "connected", "متصل و آماده"
        ERROR = "error", "خطای اتصال"

    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    enabled = models.BooleanField(default=True)
    provider = models.CharField(max_length=32, default="gemini")
    api_base_url = models.CharField(
        max_length=300, default="https://generativelanguage.googleapis.com/v1beta"
    )
    api_key_encrypted = models.TextField(blank=True)
    model_name = models.CharField(max_length=120, default="gemini-3.5-flash-lite")
    max_tokens = models.PositiveIntegerField(default=900)
    rate_limit_per_minute = models.PositiveSmallIntegerField(default=12)
    rate_limit_per_day = models.PositiveIntegerField(default=100)
    welcome_message = models.TextField(
        default="سلام! من دستیار هوشمند املاک کاشانه هستم. درباره خرید، فروش، رهن و اجاره در تبریز و آذربایجان شرقی سوال خود را بپرسید."
    )
    system_prompt = models.TextField(
        default=(
            "شما دستیار هوشمند رسمی سامانه املاک کاشانه هستید و فقط در حوزه املاک، مسکن، خرید، فروش، پیش خرید، رهن و اجاره، "
            "مشارکت، اسناد ملکی و راهنمای بخش های سایت کاشانه به زبان فارسی پاسخ می دهید. به احوالپرسی پاسخ کوتاه و مودبانه "
            "بدهید و سوالات خارج از حوزه املاک را مودبانه رد کرده و کاربر را به موضوعات ملکی هدایت کنید."
        )
    )
    ad_prompt_master = models.TextField(
        default=(
            "متن آگهی ملک را با لحن حرفه ای، خوانا و منظم بازنویسی کن. "
            "تمام اعداد، قیمت ها، متراژ، تعداد اتاق، طبقه، کد ملک، آدرس محدوده و شماره تماس را دقیقا بدون تغییر یا حذف حفظ کن."
        )
    )
    ad_prompt_emoji_level = models.CharField(max_length=16, default="balanced")
    ad_prompt_paragraph_style = models.CharField(max_length=16, default="balanced")
    ad_prompt_tone_style = models.CharField(max_length=24, default="formal")
    ad_prompt_structure = models.JSONField(
        default=list,
        blank=True,
    )
    divar_prompt_master = models.TextField(
        default=(
            "متن آگهی ملک را با رعایت استانداردهای انتشار آگهی در پلتفرم دیوار بازنویسی کن: "
            "عنوان کوتاه، شفاف و دقیق (شامل نوع ملک، متراژ و محله)، متن بدنه خلاصه و ساختارمند بدون لینک کانال یا ربات، "
            "و حفظ دقیق تمام اعداد، قیمت، متراژ، طبقه، کد ملک و شرایط معامله بدون تغییر یا حذف."
        )
    )
    last_connection_status = models.CharField(
        max_length=24, choices=ConnectionStatus.choices, default=ConnectionStatus.NOT_TESTED
    )
    last_tested_at = models.DateTimeField(null=True, blank=True)
    last_error_message = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_chatbot_settings"


class ChatbotSuggestedQuestion(UUIDTimeStampedModel):
    question_text = models.CharField(max_length=280)
    is_active = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveSmallIntegerField(default=1, db_index=True)

    class Meta:
        db_table = "kashaneh_chatbot_suggested_questions"
        ordering = ["sort_order", "created_at"]


class ChatbotConversation(UUIDTimeStampedModel):
    class UserScope(models.TextChoices):
        CUSTOMER = "customer", "کاربر عضو"
        ADMIN = "admin", "مدیر"

    user_scope = models.CharField(max_length=16, choices=UserScope.choices, db_index=True)
    user_id = models.UUIDField(db_index=True)
    title = models.CharField(max_length=160, default="گفتگوی جدید")
    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "kashaneh_chatbot_conversations"
        ordering = ["-last_message_at", "-created_at"]
        indexes = [
            models.Index(fields=["user_scope", "user_id", "-last_message_at"]),
        ]


class ChatbotMessage(UUIDTimeStampedModel):
    class Role(models.TextChoices):
        USER = "user", "کاربر"
        ASSISTANT = "assistant", "چت بات"

    conversation = models.ForeignKey(
        ChatbotConversation, on_delete=models.CASCADE, related_name="messages"
    )
    role = models.CharField(max_length=16, choices=Role.choices)
    content = models.TextField()
    model_name = models.CharField(max_length=120, blank=True)
    tokens_used = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "kashaneh_chatbot_messages"
        ordering = ["created_at"]


class ChatbotUsageLog(UUIDTimeStampedModel):
    class EventType(models.TextChoices):
        CHAT = "chat", "پرسش و پاسخ"
        TEST_CONNECTION = "test_connection", "تست اتصال"
        RATE_LIMITED = "rate_limited", "محدودیت نرخ"
        ERROR = "error", "خطا"

    class Status(models.TextChoices):
        SUCCESS = "success", "موفق"
        FAILED = "failed", "ناموفق"

    user_scope = models.CharField(max_length=16, blank=True)
    user_id = models.UUIDField(null=True, blank=True, db_index=True)
    user_label = models.CharField(max_length=120, blank=True)
    event_type = models.CharField(max_length=24, choices=EventType.choices, db_index=True)
    provider = models.CharField(max_length=32, blank=True)
    model_name = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, db_index=True)
    latency_ms = models.PositiveIntegerField(default=0)
    tokens_used = models.PositiveIntegerField(default=0)
    error_detail = models.TextField(blank=True)

    class Meta:
        db_table = "kashaneh_chatbot_usage_logs"
        ordering = ["-created_at"]


class AboutContactConfig(UUIDTimeStampedModel):
    """Fully editable CMS configuration for public About Us and Contact Us pages."""

    singleton_key = models.CharField(max_length=24, unique=True, default="default")

    # About Us page
    about_hero_badge = models.CharField(max_length=160, default="درباره مجموعه املاک کاشانه")
    about_hero_title = models.CharField(
        max_length=220, default="کاشانه؛ مرجع تخصصی املاک و مستغلات تبریز"
    )
    about_hero_subtitle = models.TextField(
        default=(
            "سامانه یکپارچه املاک کاشانه با هدف شفاف سازی فرآیندهای خرید، فروش، پیش خرید، "
            "رهن، اجاره و مشارکت در ساخت، تجربه ای امن و حرفه ای را در استان آذربایجان شرقی ارائه می دهد."
        )
    )
    about_story_title = models.CharField(
        max_length=180, default="اصالت معاملات، مستندسازی دقیق و احترام به زمان مشتری"
    )
    about_story_paragraphs = models.JSONField(default=list, blank=True)
    about_goals_title = models.CharField(max_length=180, default="اهداف و خدمات کاشانه")
    about_goals_subtitle = models.CharField(
        max_length=240,
        default="چارچوب خدمات حضوری و دیجیتال مجموعه برای متقاضیان خرید، فروش و اجاره",
    )
    about_cards = models.JSONField(default=list, blank=True)
    about_office_image_url = models.CharField(max_length=500, blank=True)
    about_office_image_label = models.CharField(
        max_length=180, default="دفتر مرکزی املاک کاشانه - تبریز"
    )
    about_management_section_title = models.CharField(
        max_length=160, default="پیام مدیریت مجموعه"
    )
    about_management_role_title = models.CharField(
        max_length=160, default="مدیریت مجموعه املاک کاشانه"
    )
    about_management_name = models.CharField(max_length=140, blank=True)
    about_management_message = models.TextField(
        default=(
            "«هدف ما در کاشانه این است که هر خانواده یا سرمایه گذار پیش از هر تصمیم ملکی، "
            "به اطلاعات مستند، قیمت های واقعی و مشاوره صادقانه دسترسی داشته باشد. اعتماد شما سرمایه اصلی مجموعه ماست.»"
        )
    )
    about_management_image_url = models.CharField(max_length=500, blank=True)
    about_management_note = models.CharField(
        max_length=240, default="تصویر و متن پیام مدیریت از پنل مدیریت قابل ویرایش است."
    )

    # Contact Us page texts & labels (phones/address/links synced with SiteSettings)
    contact_hero_badge = models.CharField(max_length=140, default="ارتباط با دفتر مرکزی")
    contact_hero_title = models.CharField(max_length=180, default="تماس با املاک کاشانه")
    contact_hero_subtitle = models.TextField(
        default="برای هماهنگی بازدید، استعلام فایل های جدید یا مشاوره معاملات ملکی در تبریز با ما در ارتباط باشید."
    )
    contact_form_title = models.CharField(max_length=180, default="ارسال پیام و درخواست مشاوره")
    contact_form_subtitle = models.CharField(
        max_length=240,
        default="شماره تماس و پیام خود را ثبت کنید تا کارشناسان دفتر مرکزی با شما تماس بگیرند.",
    )
    contact_office_info_title = models.CharField(
        max_length=160, default="اطلاعات تماس و دفتر مرکزی"
    )
    contact_social_title = models.CharField(max_length=160, default="شبکه های اجتماعی کاشانه")
    contact_social_note = models.CharField(
        max_length=240,
        default="جهت دنبال کردن آگهی های جدید از لینک های رسمی زیر استفاده کنید.",
    )
    contact_map_title = models.CharField(max_length=160, default="موقعیت دفتر روی نقشه")
    contact_map_subtitle = models.CharField(
        max_length=220, default="نشانی تقریبی و محدوده دفتر مرکزی در تبریز"
    )

    class Meta:
        db_table = "kashaneh_about_contact_configs"


class AnnouncementMessage(UUIDTimeStampedModel):
    """Manageable system announcements, tutorials, warnings, and site updates."""

    class MessageType(models.TextChoices):
        ANNOUNCEMENT = "announcement", "اطلاعیه"
        TUTORIAL = "tutorial", "آموزش"
        WARNING = "warning", "هشدار"
        SITE_UPDATE = "site_update", "به روزرسانی سایت"

    class DisplayMode(models.TextChoices):
        TOP_BAR = "top_bar", "نوار اطلاع رسانی بالای صفحه"
        INLINE_CARD = "inline_card", "کارت اطلاعیه داخل صفحه"
        FLOATING_MODAL = "floating_modal", "پنجره شناور"
        TUTORIAL_BOX = "tutorial_box", "پیام آموزشی"

    class AppearanceTheme(models.TextChoices):
        AUTO = "auto", "خودکار بر اساس نوع پیام"
        NAVY = "navy", "آبی تیره کاشانه"
        GOLD = "gold", "طلایی کاشانه"
        EMERALD = "emerald", "سبز تایید"
        AMBER = "amber", "کهربایی هشدار"
        ROSE = "rose", "قرمز مهم"
        SKY = "sky", "آبی آموزشی"

    class Audience(models.TextChoices):
        ALL = "all", "همه کاربران"
        AUTHENTICATED = "authenticated", "فقط کاربران واردشده"
        GUESTS = "guests", "فقط کاربران مهمان"
        ADMINS = "admins", "مدیران پنل"

    class BehaviorMode(models.TextChoices):
        DISMISS_FOREVER = "dismiss_forever", "بستن دائمی برای کاربر تا انتشار نسخه جدید"
        RESHOW_NEXT_VISIT = "reshow_next_visit", "نمایش مجدد در بازدیدهای بعدی"

    title = models.CharField(max_length=180)
    body = models.TextField()
    message_type = models.CharField(
        max_length=24, choices=MessageType.choices, default=MessageType.ANNOUNCEMENT, db_index=True
    )
    display_mode = models.CharField(
        max_length=24, choices=DisplayMode.choices, default=DisplayMode.INLINE_CARD, db_index=True
    )
    appearance_theme = models.CharField(
        max_length=24, choices=AppearanceTheme.choices, default=AppearanceTheme.AUTO
    )
    cta_label = models.CharField(max_length=80, blank=True)
    cta_url = models.CharField(max_length=320, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    starts_at = models.DateTimeField(null=True, blank=True, db_index=True)
    ends_at = models.DateTimeField(null=True, blank=True, db_index=True)
    priority = models.PositiveSmallIntegerField(default=10, db_index=True)
    target_pages = models.JSONField(default=list, blank=True)
    audience = models.CharField(
        max_length=24, choices=Audience.choices, default=Audience.ALL, db_index=True
    )
    behavior_mode = models.CharField(
        max_length=24, choices=BehaviorMode.choices, default=BehaviorMode.DISMISS_FOREVER
    )
    dismissible = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=1)
    view_count = models.PositiveIntegerField(default=0)
    dismiss_count = models.PositiveIntegerField(default=0)
    created_by_id = models.UUIDField(null=True, blank=True)
    created_by_label = models.CharField(max_length=120, blank=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_announcement_messages"
        ordering = ["-priority", "-created_at"]


class AnnouncementUserState(UUIDTimeStampedModel):
    """Per-user and per-guest isolated dismissal & view state for announcements."""

    message = models.ForeignKey(
        AnnouncementMessage, on_delete=models.CASCADE, related_name="user_states"
    )
    actor_key = models.CharField(max_length=120, db_index=True)
    dismissed_version = models.PositiveIntegerField(default=0)
    dismissed_at = models.DateTimeField(null=True, blank=True)
    last_viewed_version = models.PositiveIntegerField(default=0)
    last_viewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kashaneh_announcement_user_states"
        constraints = [
            models.UniqueConstraint(
                fields=["message", "actor_key"],
                name="uniq_kashaneh_announcement_actor",
            )
        ]


class UiVisibilityRule(UUIDTimeStampedModel):
    """Database-backed per-device UI component visibility rules without deleting features or data."""

    class Category(models.TextChoices):
        NAV_MENU = "nav_menu", "منو و کشوی اصلی"
        NAV_SUBMENU = "nav_submenu", "زیرمنو"
        PUBLIC_PAGE = "public_page", "صفحه عمومی سایت"
        HOMEPAGE_SECTION = "homepage_section", "بخش و کارت صفحه اصلی"
        ACTION_BUTTON = "action_button", "دکمه و عملیات"
        UI_ICON = "ui_icon", "آیکون و ابزارک"
        OPTIONAL_FEATURE = "optional_feature", "قابلیت اختیاری"
        ADMIN_SECTION = "admin_section", "بخش پنل مدیریت"

    section_key = models.CharField(max_length=80, unique=True, db_index=True)
    title = models.CharField(max_length=140)
    category = models.CharField(
        max_length=32, choices=Category.choices, default=Category.PUBLIC_PAGE, db_index=True
    )
    location_label = models.CharField(max_length=160)
    parent_key = models.CharField(max_length=80, blank=True)
    route_path = models.CharField(max_length=160, blank=True)
    description = models.TextField(blank=True)
    desktop_visible = models.BooleanField(default=True)
    mobile_visible = models.BooleanField(default=True)
    default_desktop_visible = models.BooleanField(default=True)
    default_mobile_visible = models.BooleanField(default=True)
    is_protected_for_primary_admin = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=100, db_index=True)
    updated_by_label = models.CharField(max_length=120, blank=True)

    class Meta:
        db_table = "kashaneh_ui_visibility_rules"
        ordering = ["sort_order", "section_key"]


class AdTemplate(UUIDTimeStampedModel):
    """Centralized property ad formatting template used across Admin panel, Bots, and AI Chatbot."""

    key = models.CharField(max_length=80, unique=True, db_index=True)
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    category_slug = models.CharField(max_length=40, blank=True, db_index=True)
    deal_type = models.CharField(max_length=32, default="sale_presale", db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_default = models.BooleanField(default=False, db_index=True)
    is_system_core = models.BooleanField(default=False)
    header_text = models.CharField(max_length=240, blank=True)
    footer_text = models.TextField(blank=True)
    divider_text = models.CharField(max_length=64, default="------------------------")
    include_contact_info = models.BooleanField(default=True)
    include_social_links = models.BooleanField(default=True)
    include_site_url = models.BooleanField(default=True)
    include_media = models.BooleanField(default=True)
    max_images = models.PositiveSmallIntegerField(default=5)
    include_video = models.BooleanField(default=False)
    media_order = models.CharField(max_length=24, default="primary_first")
    location_display_mode = models.CharField(max_length=24, default="approximate")
    include_map_link = models.BooleanField(default=True)
    fields_config = models.JSONField(default=list, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=100, db_index=True)
    created_by_label = models.CharField(max_length=120, blank=True)
    updated_by_label = models.CharField(max_length=120, blank=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by_username = models.CharField(max_length=64, blank=True, default="")
    delete_reason = models.CharField(max_length=255, blank=True, default="")
    previous_state_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_ad_templates"
        ordering = ["sort_order", "name"]


class AdTemplateAuditLog(UUIDTimeStampedModel):
    """Complete audit history for ad template changes and chatbot draft/publish operations."""

    template = models.ForeignKey(
        AdTemplate, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs"
    )
    template_key = models.CharField(max_length=80, blank=True, db_index=True)
    template_name = models.CharField(max_length=160, blank=True)
    action = models.CharField(max_length=40, db_index=True)
    source = models.CharField(max_length=32, default="admin_panel", db_index=True)
    actor_type = models.CharField(max_length=24, default="admin")
    actor_label = models.CharField(max_length=120, blank=True)
    details = models.TextField(blank=True)
    before_snapshot = models.JSONField(default=dict, blank=True)
    after_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "kashaneh_ad_template_audit_logs"
        ordering = ["-created_at"]


class ChatbotAdDraft(UUIDTimeStampedModel):
    """Interactive chatbot ad preview, revision, and explicit-confirm bot publish draft."""

    conversation_id = models.UUIDField(null=True, blank=True, db_index=True)
    user_scope = models.CharField(max_length=16, default="admin", db_index=True)
    user_id = models.UUIDField(null=True, blank=True, db_index=True)
    actor_label = models.CharField(max_length=120, blank=True)
    template = models.ForeignKey(
        AdTemplate, on_delete=models.SET_NULL, null=True, blank=True, related_name="chatbot_drafts"
    )
    template_key = models.CharField(max_length=80, blank=True)
    template_name = models.CharField(max_length=160, blank=True)
    property_id = models.UUIDField(null=True, blank=True, db_index=True)
    property_code = models.CharField(max_length=40, blank=True)
    category_slug = models.CharField(max_length=40, blank=True)
    deal_type = models.CharField(max_length=32, blank=True)
    input_payload = models.JSONField(default=dict, blank=True)
    rendered_text = models.TextField()
    edited_text = models.TextField(blank=True)
    status = models.CharField(max_length=24, default="draft", db_index=True)
    published_platforms = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "kashaneh_chatbot_ad_drafts"
        ordering = ["-created_at"]


class FaqItem(UUIDTimeStampedModel):
    """Manageable public FAQ item controlled from Admin Site Content drawer."""

    category = models.CharField(max_length=120, default="عمومی")
    question = models.CharField(max_length=320)
    answer = models.TextField()
    is_active = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveSmallIntegerField(default=1, db_index=True)

    class Meta:
        db_table = "kashaneh_faq_items"
        ordering = ["sort_order", "created_at"]


class LegalContentItem(UUIDTimeStampedModel):
    """Manageable sections for Privacy Policy and Terms & Conditions pages."""

    class DocType(models.TextChoices):
        PRIVACY = "privacy", "حریم خصوصی"
        TERMS = "terms", "قوانین و مقررات"

    doc_type = models.CharField(max_length=16, choices=DocType.choices, db_index=True)
    title = models.CharField(max_length=220)
    summary = models.CharField(max_length=360, blank=True, default="")
    content = models.TextField()
    is_active = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveSmallIntegerField(default=1, db_index=True)
    version_label = models.CharField(max_length=80, blank=True, default="آذر ۱۴۰۴")

    class Meta:
        db_table = "kashaneh_legal_content_items"
        ordering = ["doc_type", "sort_order", "created_at"]

