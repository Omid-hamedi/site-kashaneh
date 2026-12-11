"""Single source of truth for Kashaneh Backend configuration and secret masking."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path

from .env import (
    env_bool,
    env_float,
    env_int,
    env_list,
    env_str,
    is_placeholder_value,
    load_dotenv_file,
    mask_secret,
)

BACKEND_ROOT = Path(__file__).resolve().parent.parent
load_dotenv_file(BACKEND_ROOT / ".env")


@dataclass(frozen=True)
class SmsConfig:
    provider: str
    api_url: str
    api_key: str
    sender_number: str
    otp_template_id: str


@dataclass(frozen=True)
class BotPlatformConfig:
    enabled: bool
    token_or_secret: str
    default_destination: str
    admin_ids: tuple[str, ...]


@dataclass(frozen=True)
class TelethonPlatformConfig:
    enabled: bool
    auth_mode: str
    proxy_mode: str
    api_id: str
    api_hash: str
    bot_token: str
    session_string: str
    phone_number: str
    default_destination: str
    admin_ids: tuple[str, ...]
    token_or_secret: str
    session_dir: str


@dataclass(frozen=True)
class MediaPolicyConfig:
    max_images_per_property: int
    default_max_video_size_mb: int
    allowed_image_extensions: tuple[str, ...]
    allowed_video_extensions: tuple[str, ...]
    use_x_accel_redirect: bool
    storage_quota_mb: int


@dataclass(frozen=True)
class CommissionDefaults:
    sale_percent_rate: float
    rent_month_factor: float
    tax_percent: float


@dataclass(frozen=True)
class AndroidAppConfig:
    app_title: str
    version_name: str
    version_code: int
    release_notes: str
    file_size_label: str
    direct_download_enabled: bool
    apk_download_url: str
    bazaar_download_enabled: bool
    bazaar_url: str


@dataclass(frozen=True)
class ChatbotDefaultsConfig:
    enabled: bool
    provider: str
    api_base_url: str
    api_key: str
    model_name: str
    timeout_seconds: int


@dataclass(frozen=True)
class TelegramProxyDefaultsConfig:
    enabled: bool
    proxy_url: str
    auto_failover: bool
    fallback_to_direct: bool
    timeout_seconds: int
    allow_localhost: bool


@dataclass(frozen=True)
class CentralBackendConfig:
    env: str
    debug: bool
    public_site_url: str
    backend_public_url: str
    brand_name: str
    default_province: str
    default_city: str
    office_main_phone: str
    office_support_phone: str
    office_address: str
    office_working_hours: str
    map_provider: str
    map_api_key: str
    neshan_search_api_key: str
    default_map_center_lat: float
    default_map_center_lng: float
    default_map_zoom: int
    max_admin_accounts: int
    otp_expiry_seconds: int
    otp_resend_cooldown_seconds: int
    otp_max_attempts: int
    admin_login_max_attempts: int
    admin_lockout_seconds: int
    pending_deletion_hours: int
    backup_retention_days: int
    sms: SmsConfig
    telegram: BotPlatformConfig
    rubika: BotPlatformConfig
    telegram_supplemental: TelethonPlatformConfig
    bot_polling_interval_seconds: int
    bot_long_poll_timeout_seconds: int
    bot_heartbeat_ttl_seconds: int
    bot_heartbeat_interval_seconds: int
    media: MediaPolicyConfig
    commission: CommissionDefaults
    android_app: AndroidAppConfig
    chatbot: ChatbotDefaultsConfig
    telegram_proxy: TelegramProxyDefaultsConfig

    def to_masked_admin_dict(self) -> dict[str, object]:
        """Return central settings safe for Admin panel inspection with secrets masked."""
        data = asdict(self)
        data["map_api_key"] = mask_secret(self.map_api_key)
        data["neshan_search_api_key"] = mask_secret(self.neshan_search_api_key)
        data["sms"]["api_key"] = mask_secret(self.sms.api_key)
        data["telegram"]["token_or_secret"] = mask_secret(self.telegram.token_or_secret)
        data["rubika"]["token_or_secret"] = mask_secret(self.rubika.token_or_secret)
        data["telegram_supplemental"]["api_id"] = mask_secret(self.telegram_supplemental.api_id)
        data["telegram_supplemental"]["api_hash"] = mask_secret(self.telegram_supplemental.api_hash)
        data["telegram_supplemental"]["bot_token"] = mask_secret(self.telegram_supplemental.bot_token)
        data["telegram_supplemental"]["session_string"] = mask_secret(
            self.telegram_supplemental.session_string
        )
        data["telegram_supplemental"]["phone_number"] = mask_secret(
            self.telegram_supplemental.phone_number
        )
        data["telegram_supplemental"]["token_or_secret"] = mask_secret(
            self.telegram_supplemental.token_or_secret
        )
        data["chatbot"]["api_key"] = mask_secret(self.chatbot.api_key)
        data["telegram_proxy"]["proxy_url"] = mask_secret(self.telegram_proxy.proxy_url)
        return data

    def validate_production_secrets(self) -> list[str]:
        """Return list of secret keys that still use placeholder values."""
        problems: list[str] = []
        checks = {
            "DJANGO_SECRET_KEY": env_str("DJANGO_SECRET_KEY"),
            "POSTGRES_PASSWORD": env_str("POSTGRES_PASSWORD"),
            "JWT_SIGNING_KEY": env_str("JWT_SIGNING_KEY"),
            "TOTP_ENCRYPTION_KEY": env_str("TOTP_ENCRYPTION_KEY"),
            "BOTS_INTERNAL_SECRET": env_str("BOTS_INTERNAL_SECRET"),
            "BACKUP_ENCRYPTION_KEY": env_str("BACKUP_ENCRYPTION_KEY"),
        }
        for key, value in checks.items():
            if is_placeholder_value(value):
                problems.append(key)
        return problems


def _load_telethon_platform_config() -> TelethonPlatformConfig:
    raw_auth_mode = env_str("TELEGRAM_SUPPLEMENTAL_AUTH_MODE", "bot_token").strip().lower()
    auth_mode = raw_auth_mode if raw_auth_mode in {"bot_token", "user_session"} else "bot_token"

    raw_proxy_mode = env_str("TELEGRAM_SUPPLEMENTAL_PROXY_MODE", "central").strip().lower()
    proxy_mode = (
        raw_proxy_mode
        if raw_proxy_mode in {"central", "mtproto_first", "direct"}
        else "central"
    )

    api_id = env_str("TELEGRAM_SUPPLEMENTAL_API_ID", "").strip()
    api_hash = env_str("TELEGRAM_SUPPLEMENTAL_API_HASH", "").strip()
    bot_token = env_str("TELEGRAM_SUPPLEMENTAL_BOT_TOKEN", "").strip()
    session_string = env_str("TELEGRAM_SUPPLEMENTAL_SESSION_STRING", "").strip()
    phone_number = env_str("TELEGRAM_SUPPLEMENTAL_PHONE_NUMBER", "").strip()
    token_or_secret = bot_token if auth_mode == "bot_token" else session_string

    return TelethonPlatformConfig(
        enabled=env_bool("TELEGRAM_SUPPLEMENTAL_ENABLED", False),
        auth_mode=auth_mode,
        proxy_mode=proxy_mode,
        api_id=api_id,
        api_hash=api_hash,
        bot_token=bot_token,
        session_string=session_string,
        phone_number=phone_number,
        default_destination=env_str("TELEGRAM_SUPPLEMENTAL_DEFAULT_CHAT_ID", "").strip(),
        admin_ids=tuple(env_list("TELEGRAM_SUPPLEMENTAL_ADMIN_IDS", ())),
        token_or_secret=token_or_secret,
        session_dir=env_str(
            "TELEGRAM_SUPPLEMENTAL_SESSION_DIR",
            str(BACKEND_ROOT / "telethon_sessions"),
        ).strip(),
    )


def load_central_config() -> CentralBackendConfig:
    return CentralBackendConfig(
        env=env_str("DJANGO_ENV", "development"),
        debug=env_bool("DJANGO_DEBUG", True),
        public_site_url=env_str("PUBLIC_SITE_URL", "http://localhost:3000"),
        backend_public_url=env_str("BACKEND_PUBLIC_URL", "http://localhost:8000"),
        brand_name=env_str("BRAND_NAME", "املاک کاشانه"),
        default_province=env_str("OFFICE_PROVINCE", "آذربایجان شرقی"),
        default_city=env_str("DEFAULT_CITY", "تبریز"),
        office_main_phone=env_str("OFFICE_MAIN_PHONE", "CHANGE_ME_OFFICE_PHONE"),
        office_support_phone=env_str("OFFICE_SUPPORT_PHONE", "CHANGE_ME_SUPPORT_PHONE"),
        office_address=env_str("OFFICE_ADDRESS", "CHANGE_ME_OFFICE_ADDRESS"),
        office_working_hours=env_str(
            "OFFICE_WORKING_HOURS", "شنبه تا پنجشنبه ۹ الی ۱۹ (قابل تغییر از پنل)"
        ),
        map_provider=env_str("MAP_PROVIDER", "neshan"),
        map_api_key=env_str("MAP_API_KEY", ""),
        neshan_search_api_key=(
            env_str("NESHAN_SEARCH_API_KEY", "")
            or env_str("NESHAN_SERVICE_API_KEY", "")
            or env_str("MAP_API_KEY", "")
        ),
        default_map_center_lat=env_float("DEFAULT_MAP_CENTER_LAT", 38.0792),
        default_map_center_lng=env_float("DEFAULT_MAP_CENTER_LNG", 46.2887),
        default_map_zoom=env_int("DEFAULT_MAP_ZOOM", 13),
        max_admin_accounts=env_int("MAX_ADMIN_ACCOUNTS", 100),
        otp_expiry_seconds=env_int("OTP_EXPIRY_SECONDS", 120),
        otp_resend_cooldown_seconds=env_int("OTP_RESEND_COOLDOWN_SECONDS", 60),
        otp_max_attempts=env_int("OTP_MAX_ATTEMPTS", 5),
        admin_login_max_attempts=env_int("ADMIN_LOGIN_MAX_ATTEMPTS", 5),
        admin_lockout_seconds=env_int("ADMIN_LOCKOUT_SECONDS", 900),
        pending_deletion_hours=env_int("PENDING_DELETION_HOURS", 24),
        backup_retention_days=env_int("BACKUP_RETENTION_DAYS", 14),
        sms=SmsConfig(
            provider=env_str("SMS_PROVIDER", "console"),
            api_url=env_str("SMS_API_URL", ""),
            api_key=env_str("SMS_API_KEY", ""),
            sender_number=env_str("SMS_SENDER_NUMBER", ""),
            otp_template_id=env_str("SMS_OTP_TEMPLATE_ID", ""),
        ),
        telegram=BotPlatformConfig(
            enabled=env_bool("TELEGRAM_BOT_ENABLED", False),
            token_or_secret=env_str("TELEGRAM_BOT_TOKEN", ""),
            default_destination=env_str("TELEGRAM_DEFAULT_CHAT_ID", ""),
            admin_ids=tuple(env_list("TELEGRAM_ADMIN_IDS", ())),
        ),
        rubika=BotPlatformConfig(
            enabled=env_bool("RUBIKA_BOT_ENABLED", False),
            token_or_secret=env_str("RUBIKA_BOT_TOKEN", ""),
            default_destination=env_str("RUBIKA_DEFAULT_TARGET_ID", ""),
            admin_ids=tuple(env_list("RUBIKA_ADMIN_IDS", ())),
        ),
        telegram_supplemental=_load_telethon_platform_config(),
        bot_polling_interval_seconds=min(30, max(1, env_int("BOT_POLLING_INTERVAL_SECONDS", 2))),
        bot_long_poll_timeout_seconds=min(50, max(5, env_int("BOT_LONG_POLL_TIMEOUT_SECONDS", 25))),
        bot_heartbeat_ttl_seconds=min(300, max(20, env_int("BOT_HEARTBEAT_TTL_SECONDS", 60))),
        bot_heartbeat_interval_seconds=min(60, max(5, env_int("BOT_HEARTBEAT_INTERVAL_SECONDS", 15))),
        media=MediaPolicyConfig(
            max_images_per_property=min(30, max(1, env_int("MAX_IMAGES_PER_PROPERTY", 30))),
            default_max_video_size_mb=max(1, env_int("DEFAULT_MAX_VIDEO_SIZE_MB", 100)),
            allowed_image_extensions=tuple(
                env_list("ALLOWED_IMAGE_EXTENSIONS", ("jpg", "jpeg", "png", "webp"))
            ),
            allowed_video_extensions=tuple(
                env_list("ALLOWED_VIDEO_EXTENSIONS", ("mp4", "webm"))
            ),
            use_x_accel_redirect=env_bool("USE_X_ACCEL_REDIRECT", False),
            storage_quota_mb=env_int("STORAGE_QUOTA_MB", 20480),
        ),
        commission=CommissionDefaults(
            sale_percent_rate=env_float("COMMISSION_SALE_PERCENT", 0.5),
            rent_month_factor=env_float("COMMISSION_RENT_MONTH_FACTOR", 0.25),
            tax_percent=env_float("COMMISSION_TAX_PERCENT", 10.0),
        ),
        android_app=AndroidAppConfig(
            app_title=env_str("ANDROID_APP_TITLE", "اپلیکیشن املاک کاشانه"),
            version_name=env_str("ANDROID_APP_VERSION", ""),
            version_code=max(1, env_int("ANDROID_APP_VERSION_CODE", 1)),
            release_notes=env_str("ANDROID_APP_RELEASE_NOTES", ""),
            file_size_label=env_str("ANDROID_APP_FILE_SIZE_LABEL", ""),
            direct_download_enabled=env_bool("ANDROID_DIRECT_APK_ENABLED", False),
            apk_download_url=env_str("ANDROID_DIRECT_APK_URL", ""),
            bazaar_download_enabled=env_bool("ANDROID_BAZAAR_ENABLED", False),
            bazaar_url=env_str("ANDROID_BAZAAR_URL", ""),
        ),
        chatbot=ChatbotDefaultsConfig(
            enabled=env_bool("AI_CHATBOT_ENABLED", True),
            provider=env_str("AI_CHATBOT_PROVIDER", "gemini"),
            api_base_url=env_str(
                "AI_CHATBOT_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
            ),
            api_key=env_str("AI_CHATBOT_API_KEY", "") or env_str("GEMINI_API_KEY", ""),
            model_name=env_str("AI_CHATBOT_MODEL", "gemini-3.5-flash-lite"),
            timeout_seconds=min(60, max(5, env_int("AI_CHATBOT_TIMEOUT_SECONDS", 20))),
        ),
        telegram_proxy=TelegramProxyDefaultsConfig(
            enabled=env_bool("TELEGRAM_PROXY_ENABLED", False),
            proxy_url=env_str("TELEGRAM_PROXY_URL", ""),
            auto_failover=env_bool("TELEGRAM_PROXY_AUTO_FAILOVER", True),
            fallback_to_direct=env_bool("TELEGRAM_PROXY_FALLBACK_DIRECT", False),
            timeout_seconds=min(60, max(3, env_int("TELEGRAM_PROXY_TIMEOUT_SECONDS", 12))),
            allow_localhost=env_bool("TELEGRAM_PROXY_ALLOW_LOCALHOST", False),
        ),
    )
