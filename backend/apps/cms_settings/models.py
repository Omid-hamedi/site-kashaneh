"""Manageable homepage, testimonials, SEO, site settings, and commission parameters."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class SiteSettings(UUIDTimeStampedModel):
    singleton_key = models.CharField(max_length=24, unique=True, default="default")
    brand_name = models.CharField(max_length=120, default="املاک کاشانه")
    tagline = models.CharField(max_length=220, blank=True)
    brand_logo_url = models.CharField(max_length=500, blank=True)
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
    og_site_name = models.CharField(max_length=120, default="املاک کاشانه")
    enable_schema_markup = models.BooleanField(default=True)
    enable_canonical_urls = models.BooleanField(default=True)
    auto_generate_sitemap = models.BooleanField(default=True)
    robots_txt = models.TextField(blank=True)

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


