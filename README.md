# سامانه تخصصی املاک کاشانه (Frontend + Backend)

این مستند راهنمای جامع معماری، ویرایش کد، مدیریت کلیدهای API، نصب، راه اندازی، نگهداری و توسعه آینده پروژه **املاک کاشانه** است. تمام مسیرها، نام کلاس ها و متغیرهای محیطی درج شده در این راهنما منطبق با ساختار واقعی مخزن کد هستند.

> **نکته امنیتی:** در این مخزن هیچ کلید، توکن یا رمز عبور واقعی ذخیره نشده است. تمام مقادیر نمونه به صورت placeholder مانند `CHANGE_ME_...` نوشته شده اند و فایل های `.env` واقعی در `.gitignore` مسدود شده اند.

---

## ۱. معرفی و ساختار کلی پروژه

پروژه املاک کاشانه از دو بخش مستقل اما همگام تشکیل شده است که در محیط تولید پشت یک Nginx Reverse Proxy روی دامنه مشترک سرویس دهی می شوند:

1. **بخش Frontend (`src/`)**: توسعه یافته با **React 19**، **TypeScript**، **Vite 8**، **Tailwind CSS v4** و **React Router v7** با پشتیبانی کامل از زبان فارسی، چیدمان راست به چپ (`dir="rtl"`)، تم روشن/تیره و اتصال به API بک اند از طریق `src/services/httpClient.ts` و `src/services/kashanehApi.ts`.
2. **بخش Backend (`backend/`)**: توسعه یافته با **Django 5.1+**، **Django REST Framework 3.15+**، **SimpleJWT**، **PostgreSQL 16** (پایگاه داده واحد `default`)، **Redis 7** و **Celery + Celery Beat** و سرور تولید **Gunicorn + Nginx**.

### ساختار پوشه ها و فایل های کلیدی ریشه

- `package.json`: تعریف وابستگی ها و اسکریپت های Frontend (`dev`، `build`، `preview`، `lint`)
- `vite.config.ts`: پیکربندی Vite، کپی دارایی های `src/assets` و alias مسیرها
- `index.html`: سند ورودی HTML، تنظیم `lang="fa" dir="rtl"`، متاتگ های SEO و بارگذاری فونت `Vazirmatn`
- `.env.example`: الگوی متغیرهای محیطی Frontend (`VITE_API_BASE_URL`، `VITE_REMOTE_API_ENABLED`)
- `Dockerfile.frontend`: ساخت نسخه نهایی Frontend و سرو فایل های استاتیک با Nginx
- `docker-compose.prod.yml`: ارکستراسیون کامل تولید شامل سرویس های `db`، `redis`، `web`، `celery_worker`، `celery_beat`، `frontend`، `nginx` و `certbot`
- `GUIDE_FA.md` و `DEPLOYMENT_FA.md`: مستندات تکمیلی راهنمای کاربری و استقرار سرور
- `src/main.tsx` و `src/App.tsx`: نقطه شروع React و مسیریابی کامل صفحات عمومی، احراز هویت و پنل مدیریت
- `src/index.css`: تعریف متغیرهای رنگ برند، فونت `Vazirmatn`، استایل اسلایدر بازه دوتایی (`.dual-range-input`) و قوانین RTL/دسترس پذیری
- `backend/manage.py`: نقطه ورود دستورات مدیریتی جنگو (`migrate`، `createsuperuser`، `check`)
- `backend/config/urls.py`: مسیریاب اصلی کل API تحت پیشوند `/api/v1/`
- `backend/config/settings/base.py`، `backend/config/settings/dev.py`، `backend/config/settings/prod.py`: تنظیمات پایه، توسعه و تولید جنگو
- `backend/config/central_config.py` و `backend/config/env.py`: بارگذاری و اعتبارسنجی متمرکز متغیرهای محیطی
- `backend/config/celery.py`: تنظیم Celery و زمان بندی وظایف دوره ای (Beat)
- `backend/docker-compose.yml` و `backend/Dockerfile`: اجرای کانتینری توسعه/آزمایش برای Backend و سرویس های وابسته

---

## ۲. راهنمای دقیق ویرایش در بخش Frontend

در تمام بخش های Frontend، چیدمان راست به چپ (`dir="rtl"`) رعایت شده است. هنگام ویرایش متن های فارسی از فاصله استاندارد استفاده کنید و از نیم فاصله (`\u200c`) استفاده نکنید.

### الف) متن ها، سرفصل ها، منوها و ناوبری

- **متن ها و سرفصل های صفحه اصلی (بخش Hero، عنوان بخش «ملک ها»، دسته بندی املاک کاشانه، ملک ویژه، مناطق و نظرات مشتریان)**:
  - `src/pages/public/HomePage.tsx` (منطق رندر بخش ها، اسلایدر Hero، کارت های نوع معامله `DEAL_CARDS` و اتصال به داده های CMS)
  - `src/services/seedData.ts` (`INITIAL_HOMEPAGE_CONFIG` و داده های پیش نمایش)
- **منوی اصلی هدر، منوی موبایل و منوی حساب کاربری**:
  - `src/components/layout/Navbar.tsx`:
    - آیتم های منوی اصلی شامل `صفحه اصلی`، `ملک ها`، `دسته بندی ها`، `ثبت آگهی`، `چت بات` (`/chatbot`)، `ابزارها`، `درباره ما` و `تماس با ما` در آرایه ناوبری تعریف شده اند.
    - برای مدیران، کارشناسان و ویراستاران دارای مجوز (`canAccessAdmin`)، گزینه **«بازگشت به پنل مدیریت»** (`/admin/dashboard`) در انتهای منوی حساب کاربری و دقیقاً بالای دکمه **«خروج از حساب»** نمایش داده می شود (هم در منوی دسکتاپ و هم در منوی کشویی موبایل). کاربران عادی (`role === 'user'`) این گزینه را نمی بینند.
- **پاورقی (Footer) و لینک های دسترسی سریع**:
  - `src/components/layout/Footer.tsx`: لینک های سریع (از جمله `/chatbot` با عنوان «چت بات هوشمند»)، اطلاعات تماس دفتر و لینک صفحات قوانین و حریم خصوصی.
- **پوسته عمومی و SEO سرصفحه ها**:
  - `src/components/layout/PublicLayout.tsx`: ترکیب `Navbar`، محتوای صفحه، `Footer` و ویجت های شناور (`FloatingSupportWidgets`).
  - `src/components/seo/SeoHead.tsx`: مدیریت پویای `<title>`، `<meta name="description">`، تگ های Open Graph و داده های ساختاریافته.

### ب) دکمه دانلود اپلیکیشن Android و ویجت های شناور

- `src/components/property/AndroidAppDownloadWidget.tsx`: دکمه شناور دایره ای با آیکون Android در گوشه **پایین سمت راست** صفحه اصلی با tooltip، پنجره انتخاب دانلود مستقیم APK یا کافه بازار و ثبت شمارنده کلیک.
- `src/components/property/FloatingSupportWidgets.tsx`: دکمه های شناور پشتیبانی در سایر صفحات عمومی.

### پ) کارت ملک، فیلتر پیشرفته، اسلایدر قیمت و صفحه لیست املاک

- **کارت نمایش ملک**: `src/components/property/PropertyCard.tsx`
- **نوار جستجوی سریع صفحه اصلی**: `src/components/property/PropertySearchBar.tsx`
- **اسلایدر بازه دوتایی و ورودی عددی دستی**: `src/components/ui/DualRangeSlider.tsx`
  - هر فیلد بازه ای به صورت دو کادر تمام عرض و پشته ای (1. کادر «حداقل ...» و 2. کادر «حداکثر ...») پیاده سازی شده تا در سایدبار باریک دسکتاپ و کشوی فیلتر موبایل دچار بیرون زدگی افقی نشود.
  - ورودی ها اعداد فارسی (`۰-۹`)، عربی (`٠-٩`) و انگلیسی (`0-9`) را از طریق توابع `toEnglishDigits` و `parseNumericInput` در `src/lib/formatters.ts` می پذیرند و خطای منطقی `حداقل > حداکثر` را با پیام فارسی واضح نمایش می دهند.
- **سایدبار فیلتر پیشرفته و اعتبارسنجی فیلترها**: `src/components/property/PropertyFilterSidebar.tsx` (شامل تابع `getFilterValidationError` و جلوگیری از اعمال فیلتر نامعتبر)
- **صفحه فهرست و جستجوی املاک**: `src/pages/public/PropertiesPage.tsx` (پارس پارامترهای URL از جمله مقدار `0`، چیپ های قابل حذف فیلترهای فعال، سایدبار دسکتاپ و کشوی فیلتر موبایل با `overflow-x-hidden`)
- **نقشه تعاملی موقعیت ملک**: `src/components/property/InteractiveLocationMap.tsx`

### ت) صفحات عمومی، چت بات هوش مصنوعی و احراز هویت

- **صفحه چت بات هوشمند (`/chatbot`)**: `src/pages/public/ChatbotPage.tsx` (اختصاصی کاربران احراز هویت شده؛ کاربران مهمان به صفحه ورود/ثبت نام هدایت می شوند؛ دارای فهرست گفتگوها، ایجاد گفتگوی جدید، حذف گفتگو و ارسال پیام از طریق Proxy سمت سرور)
- **جزئیات ملک**: `src/pages/public/PropertyDetailPage.tsx`
- **ثبت آگهی مشتری و پیگیری درخواست ها**: `src/pages/public/SubmitAdPage.tsx` و `src/pages/public/MyRequestsPage.tsx`
- **دسته بندی ها، مقایسه و علاقه مندی ها**: `src/pages/public/CategoryPage.tsx`، `src/pages/public/ComparePage.tsx`، `src/pages/public/FavoritesPage.tsx`
- **ابزارهای محاسبه قیمت و کمیسیون**: `src/pages/public/ToolsPage.tsx`، `src/pages/public/CalculatorToolPage.tsx`، `src/pages/public/CommissionToolPage.tsx`
- **درباره ما، تماس با ما، سوالات متداول، قوانین و حریم خصوصی**: `src/pages/public/AboutPage.tsx`، `src/pages/public/ContactPage.tsx`، `src/pages/public/FaqPage.tsx`، `src/pages/public/TermsPage.tsx`، `src/pages/public/PrivacyPage.tsx`
- **ورود، ثبت نام، فراموشی و بازنشانی رمز عبور**: `src/pages/auth/LoginPage.tsx`، `src/pages/auth/SignUpPage.tsx`، `src/pages/auth/ForgotPasswordPage.tsx`، `src/pages/auth/ResetPasswordPage.tsx` و پوسته `src/components/auth/AuthShell.tsx`
- **وضعیت احراز هویت و تایید نشست مدیر**: `src/contexts/AuthContext.tsx` (شامل `verifyAdminSession()` برای اطمینان از اعتبار نشست مدیر هنگام بازگشت به پنل بدون نیاز به ورود مجدد، در صورت معتبر بودن توکن در سرور)

### ث) پنل مدیریت (Admin Panel)

- **قالب و منوی کناری پنل مدیریت**: `src/components/admin/AdminLayout.tsx` (اجرای `verifyAdminSession()` هنگام ورود به پنل و تعریف آیتم های `ADMIN_NAV` از جمله `/admin/chatbot`)
- **صفحات پنل مدیریت در `src/pages/admin/`**:
  - `AdminLoginPage.tsx`: ورود مدیران (نام کاربری/شماره + رمز + TOTP)
  - `AdminOverviewPage.tsx`: پیشخوان کلی آمار
  - `AdminPropertiesPage.tsx`, `AdminPropertyDetailPage.tsx`, `AdminPropertyFormPage.tsx`: مدیریت، ثبت، ویرایش و حذف املاک
  - `AdminConfidentialPage.tsx`: اطلاعات محرمانه مالک و مذاکرات
  - `AdminCodingPage.tsx`: مدیریت کدینگ اختصاصی و پیشوندها
  - `AdminCustomerRequestsPage.tsx`, `AdminCustomerRequestDetailPage.tsx`: بررسی و تایید آگهی های ثبت شده مشتریان (همراه با برچسب های «فروش» و «پیش فروش» و قیمت هر متر مربع)
  - `AdminHomepagePage.tsx`: مدیریت متن ها، اسلایدر Hero، املاک ویژه و بخش های صفحه اصلی
  - `AdminAboutContactSettingsPage.tsx`: مدیریت جامع محتوا، کارت های خدمات، تصاویر دفتر و مدیریت، اطلاعات تماس و نقشه صفحات درباره ما و تماس با ما (`/admin/about-contact-settings`)
  - `AdminChatbotSettingsPage.tsx`: تنظیمات چت بات هوش مصنوعی (فعال/غیرفعال سازی، انتخاب Provider، آدرس HTTPS سرویس دهنده، کلید API نوشتن-فقط/ماسک شده، مدل، محدودیت تعداد پیام کاربر در دقیقه و روز، تست اتصال و جدول لاگ خطا و مصرف)
  - `AdminBotsPage.tsx`: مدیریت بات های تلگرام و روبیکا
  - `AdminCommunicationsPage.tsx`: تنظیمات راه های ارتباطی و اپلیکیشن Android
  - `AdminSettingsPage.tsx`, `AdminPricingPage.tsx`, `AdminSeoPage.tsx`, `AdminMediaPage.tsx`: تنظیمات سایت، کمیسیون، SEO خودکار و رسانه ها
  - `AdminUsersPage.tsx`, `AdminUserLoginsPage.tsx`, `AdminSecurityPage.tsx`, `AdminReportsPage.tsx`, `AdminLogsPage.tsx`: کاربران، ممیزی ورود کاربران (`/admin/user-logins`)، سطوح دسترسی، امنیت دو مرحله ای، گزارش ها و لاگ های ممیزی
  - `AdminSavedLocationsPage.tsx` (`/admin/saved-locations`): جستجو روی نقشه نشان و مدیریت مکان های ذخیره شده به صورت مستقل از مختصات املاک (بدون تغییر در پلاک یا موقعیت ملک ها)

### ج) فونت، پالت رنگ، تصاویر و استایل های سراسری

- **فونت فارسی `Vazirmatn`**: در `index.html` بارگذاری و در `src/index.css` برای `html` و `body` تنظیم شده است.
- **متغیرهای رنگ برند (`--kashaneh-navy`، `--kashaneh-gold` و تم روشن/تیره)**: در `:root` و `.dark` داخل `src/index.css`.
- **تصاویر محلی و آیکون ها**: تصاویر پیش فرض در `src/assets/images/` و نمایش ایمن تصاویر در `src/components/ui/SafeImage.tsx`؛ آیکون ها از پکیج `lucide-react`.

---

## ۳. راهنمای دقیق بخش Backend

کل منطق تجاری، امنیت، پردازش تصویر، احراز هویت و ارتباط با سرویس های بیرونی در پوشه `backend/` پیاده سازی شده است و از یک پایگاه داده واحد PostgreSQL (`DATABASES["default"]`) استفاده می کند.

### الف) مسیریابی API (`backend/config/urls.py` و `backend/apps/*/urls.py`)

تمامی endpoint ها زیر پیشوند `/api/v1/` ثبت شده اند:

- سلامت سرویس: `GET /api/v1/health/` (`backend/apps/core/health.py`)
- احراز هویت مشتریان و مدیران: `backend/apps/accounts/urls.py` (از جمله `GET /api/v1/admin/auth/session-check/` برای بررسی نشست مدیر، `POST /api/v1/auth/login/`، `POST /api/v1/admin/auth/login/` و مدیریت TOTP)
- املاک عمومی و مدیریتی: `backend/apps/properties/urls.py`
- کدینگ و پیشوند املاک: `backend/apps/coding/urls.py`
- استان، شهر و محله: `backend/apps/locations/urls.py`
- رسانه های عمومی و خصوصی: `backend/apps/media_files/urls.py`
- علاقه مندی و مقایسه: `backend/apps/favorites_compare/urls.py`
- آمار بازدید و گزارش ها: `backend/apps/analytics/urls.py`
- تنظیمات CMS، کمیسیون، SEO، اپلیکیشن Android و چت بات: `backend/apps/cms_settings/urls.py`
- بات های شبکه های اجتماعی: `backend/apps/bots/urls.py`
- لاگ های ممیزی و دسترسی محرمانه: `backend/apps/audit/urls.py`

> فهرست کامل و قرارداد دقیق ورودی/خروجی تمام API ها در `backend/docs/API_CONTRACTS.fa.txt` مستند شده است.

### ب) مدل های پایگاه داده (اپلیکیشن های `backend/apps/`)

- `backend/apps/accounts/models.py`: `CustomerUser`، `AdminUser` (نقش های `super_admin`، `admin`، `editor`، `advisor`)، `AdminTOTPConfig`، `AdminRecoveryCode`، `OTPChallenge`، `AuthSession`
- `backend/apps/properties/models.py`: `PropertyCategory`، `Property`، `PropertyConfidential`، `PropertyNegotiationLog`، `DynamicFieldDefinition`، `DynamicFieldOption`، `PropertyDynamicValue`، `PropertyPriceHistory`، `PropertyStatusHistory`
- `backend/apps/coding/models.py`: `PropertyPrefixConfig`، `PropertyCodeRegistry`
- `backend/apps/locations/models.py`: `Province`، `City`، `District`
- `backend/apps/media_files/models.py`: `PropertyMedia`
- `backend/apps/favorites_compare/models.py`: `Favorite`، `CompareList`
- `backend/apps/requests_flow/models.py`: `CustomerAdRequest`
- `backend/apps/analytics/models.py`: `PropertyViewEvent`
- `backend/apps/cms_settings/models.py`: `SiteSettings`، `CommissionConfig`، `SeoSettings`، `HomepageConfig`، `HeroSlide`، `Testimonial`، `AndroidAppSettings`، `ChatbotSettings`، `ChatbotConversation`، `ChatbotMessage`، `ChatbotUsageLog`
- `backend/apps/bots/models.py`: `BotChannelConfig`، `PublicationJob`
- `backend/apps/audit/models.py`: `AuditLog`، `ConfidentialAccessLog`

### پ) سرویس ها، امنیت، رسانه، چت بات و وظایف پس زمینه

- **احراز هویت دوحوزه ای و RBAC**: کلاس های `CustomerJWTAuthentication` و `AdminJWTAuthentication` در `backend/apps/accounts/authentication.py` و مجوزهای نقش محور (`IsSuperAdmin`، `IsAdminOrSuperAdmin`، `CanManageProperties`، `CanAccessConfidential`) در `backend/apps/accounts/permissions.py`.
- **رمزنگاری اسرار در پایگاه داده**: ماژول `backend/apps/accounts/crypto.py` برای رمزنگاری کلیدهای TOTP و کلید API چت بات در دیتابیس.
- **مدیریت رسانه و فایل های محرمانه**: `backend/apps/media_files/processor.py`، `backend/apps/media_files/validators.py` و `backend/apps/media_files/views.py` با پشتیبانی از `X-Accel-Redirect` در Nginx تولید.
- **فرآیند حذف نرم و پاکسازی خودکار ملک**: `backend/apps/properties/deletion_service.py` و `backend/apps/properties/tasks.py`.
- **Proxy امن چت بات هوش مصنوعی**:
  - `backend/apps/cms_settings/chatbot_validators.py`: اعتبارسنجی provider (`openai`، `openrouter`، `gemini`، `custom`)، الزام پروتکل HTTPS، مسدودسازی آدرس های داخلی و جلوگیری از SSRF (از جمله بررسی DNS در `verify_resolved_host_not_private`)، ماسک کردن کلید API و پاکسازی پیام های خطا.
  - `backend/apps/cms_settings/chatbot_services.py`: محدودیت نرخ درخواست برای هر کاربر (در دقیقه و در روز)، ارسال درخواست به سرویس دهنده انتخاب شده از سمت سرور بدون افشای کلید در مرورگر، تست اتصال (`test_chatbot_connection`) و ذخیره گفتگوها و لاگ مصرف.
  - `backend/apps/cms_settings/chatbot_views.py`: دسترسی کاربران احراز هویت شده به `/api/v1/chatbot/...` و دسترسی انحصاری مدیران به `/api/v1/admin/chatbot/...`.
- **Celery و Celery Beat**: تسک های دوره ای در `backend/config/celery.py` شامل پاکسازی املاک منقضی شده در صف حذف (`purge_expired_pending_deletions` هر ۵ دقیقه) و پاکسازی کدهای OTP منقضی شده (`cleanup_expired_otp_challenges` هر ساعت).

---

## ۴. راهنمای مدیریت توکن ها، کلیدهای API و سرویس های خارجی

تمام تنظیمات حساس و توکن ها در سطح سرور از طریق فایل `.env` بک اند (مستندشده در `backend/.env.example` و `backend/.env.prod.example`) و یا به صورت رمزنگاری شده از طریق پنل مدیریت نگهداری می شوند. هیچ کلیدی نباید در کد Frontend (`src/`) قرار بگیرد.

| سرویس | متغیرهای محیطی (`.env`) | فایل خواندن تنظیمات | محل مصرف در کد Backend | امکان مدیریت از پنل مدیریت | روش آزمایش اتصال |
| --- | --- | --- | --- | --- | --- |
| **چت بات هوش مصنوعی (AI Chatbot)** | `AI_CHATBOT_ENABLED`, `AI_CHATBOT_PROVIDER`, `AI_CHATBOT_BASE_URL`, `AI_CHATBOT_API_KEY`, `AI_CHATBOT_MODEL`, `AI_CHATBOT_TIMEOUT_SECONDS` | `backend/config/central_config.py` و `backend/apps/cms_settings/models.py` (`ChatbotSettings`) | `backend/apps/cms_settings/chatbot_services.py` و `chatbot_validators.py` | بله؛ در `/admin/chatbot` (کلید با رمزنگاری ذخیره و به صورت ماسک شده برگردانده می شود) | دکمه «تست اتصال» در `/admin/chatbot` یا فراخوانی `POST /api/v1/admin/chatbot/test/` |
| **بات تلگرام** | `TELEGRAM_BOT_ENABLED`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_DEFAULT_CHAT_ID`, `TELEGRAM_ADMIN_IDS` | `backend/config/central_config.py` و `backend/apps/bots/models.py` (`BotChannelConfig`) | `backend/apps/bots/adapters.py`, `services.py`, `tasks.py` | بله؛ در `/admin/bots` | پیش نمایش و ارسال تست از صفحه `/admin/bots` یا endpointهای `/api/v1/admin/bots/` |
| **بات روبیکا** | `RUBIKA_BOT_ENABLED`, `RUBIKA_BOT_TOKEN`, `RUBIKA_DEFAULT_TARGET_ID`, `RUBIKA_ADMIN_IDS` | `backend/config/central_config.py` و `backend/apps/bots/models.py` | `backend/apps/bots/adapters.py`, `services.py` | بله؛ در `/admin/bots` | تست ارسال و بررسی لاگ صف انتشار در `/admin/bots` |
| **درگاه پیامک و OTP** | `SMS_PROVIDER`, `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER_NUMBER`, `SMS_OTP_TEMPLATE_ID` | `backend/config/central_config.py` | `backend/apps/accounts/sms.py` | خیر (تنظیم امن در `.env` سرور؛ حالت پیش فرض توسعه `console`) | درخواست OTP با `/api/v1/auth/otp/request/` و بررسی خروجی لاگ در حالت `console` یا درگاه واقعی |
| **سرویس نقشه** | `MAP_PROVIDER`, `MAP_API_KEY`, `DEFAULT_MAP_CENTER_LAT`, `DEFAULT_MAP_CENTER_LNG`, `DEFAULT_MAP_ZOOM` | `backend/config/central_config.py` | `backend/apps/properties/geo.py` و `src/components/property/InteractiveLocationMap.tsx` | مختصات پیش فرض و تنظیمات نمایش قابل پیکربندی؛ کلید در `.env` سرور | باز کردن نقشه در صفحه ثبت/جزئیات ملک |
| **لینک دانلود اپلیکیشن Android** | `ANDROID_APP_TITLE`, `ANDROID_APP_VERSION`, `ANDROID_APP_VERSION_CODE`, `ANDROID_DIRECT_APK_ENABLED`, `ANDROID_DIRECT_APK_URL`, `ANDROID_BAZAAR_ENABLED`, `ANDROID_BAZAAR_URL` | `backend/config/central_config.py` و `backend/apps/cms_settings/models.py` (`AndroidAppSettings`) | `backend/apps/cms_settings/android_app_views.py` و `android_app_validators.py` | بله؛ در بخش تنظیمات اپلیکیشن پنل مدیریت (`/admin/communications`) | بررسی `GET /api/v1/app/android/` و تست کلیک روی دکمه شناور گوشه پایین راست |
| **کلیدهای امنیت، JWT و بکاپ** | `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `TOTP_ENCRYPTION_KEY`, `BACKUP_ENCRYPTION_KEY`, `BOTS_INTERNAL_SECRET` | `backend/config/settings/*.py` و `backend/config/central_config.py` | `backend/apps/accounts/crypto.py`, `tokens.py` و `backend/scripts/backup_postgres.sh` | خیر (فقط در `.env` سرور تعریف و نگهداری می شود) | اجرای `python manage.py check --deploy` و بررسی پاسخ `GET /api/v1/health/` |

### نمونه ایمن پیکربندی `.env` در `backend/.env` (بدون مقدار واقعی)

```env
DJANGO_SECRET_KEY=CHANGE_ME_GENERATE_AT_LEAST_50_RANDOM_CHARS
JWT_SIGNING_KEY=CHANGE_ME_SEPARATE_JWT_SIGNING_KEY
TOTP_ENCRYPTION_KEY=CHANGE_ME_32BYTE_URLSAFE_FERNET_KEY
POSTGRES_PASSWORD=CHANGE_ME_STRONG_DB_PASSWORD
AI_CHATBOT_ENABLED=false
AI_CHATBOT_PROVIDER=openai
AI_CHATBOT_BASE_URL=https://api.openai.com/v1
AI_CHATBOT_API_KEY=CHANGE_ME_AI_CHATBOT_API_KEY
AI_CHATBOT_MODEL=gpt-4o-mini
```

برای راهنمای جزئی تر متغیرها، فایل `backend/docs/CONFIGURATION.fa.txt` را مطالعه کنید.

---

## ۵. راهنمای کامل نصب، راه اندازی و اجرا

### پیش نیازهای نرم افزاری (تطبیق یافته با فایل های پروژه)

- **Node.js**: نسخه `20` یا `22` LTS به همراه `npm` (برای Frontend Vite 8 / TypeScript)
- **Python**: نسخه `3.11` (مطابق `backend/Dockerfile`) به همراه `pip` و `venv`
- **PostgreSQL**: نسخه `16` (مطابق `postgres:16-alpine` در Compose)
- **Redis**: نسخه `7` (مطابق `redis:7-alpine` در Compose)
- **Docker و Docker Compose v2**: برای اجرای یکپارچه سرویس ها در محیط توسعه یا تولید
- **ابزارهای سیستمی بک اند در اجرای بدون داکر**: `libpq-dev`، `libmagic1` و `ffmpeg`

### الف) راه اندازی بخش Frontend (محیط توسعه محلی)

```bash
cp .env.example .env
npm install
npm run dev
```

- آدرس دسترسی محلی Frontend: `http://localhost:3000`
- برای ساخت نسخه تولید Frontend:

```bash
npm run build
npm run lint
```

- اگر Frontend به بک اند Django واقعی متصل است، در `.env` مقدار `VITE_REMOTE_API_ENABLED="true"` و `VITE_API_BASE_URL` را تنظیم کنید (در استقرار پشت Nginx هم دامنه، `VITE_API_BASE_URL=""` باقی می ماند تا مسیر `/api/` به صورت هم مبدا ارسال شود).

### ب) راه اندازی بخش Backend با محیط مجازی Python (توسعه محلی بدون Docker)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

پس از تنظیم مشخصات PostgreSQL و Redis در `backend/.env`:

```bash
python manage.py makemigrations --check --dry-run
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 0.0.0.0:8000
```

در دو ترمینال مجزا (با فعال بودن `.venv`) سرویس های Celery Worker و Beat را اجرا کنید:

```bash
celery -A config worker -l info --concurrency=2
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

- آدرس API محلی Backend: `http://localhost:8000/api/v1/`
- بررسی سلامت Backend: `http://localhost:8000/api/v1/health/`

### پ) راه اندازی کل پشته با Docker Compose

**۱) محیط توسعه/تست Backend (`backend/docker-compose.yml`):**

```bash
cp backend/.env.example backend/.env
docker compose -f backend/docker-compose.yml up -d --build
docker compose -f backend/docker-compose.yml exec web python manage.py migrate
docker compose -f backend/docker-compose.yml exec web python manage.py createsuperuser
```

پورت ها در این حالت: Backend روی `8000` و Nginx داخلی روی `8080`.

**۲) محیط تولید کامل (`docker-compose.prod.yml` در ریشه پروژه):**

```bash
cp backend/.env.prod.example backend/.env
# مقادیر واقعی رمز پایگاه داده، Redis، کلیدهای رمزنگاری، SITE_DOMAIN و API_DOMAIN را تنظیم کنید
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.prod.yml exec web python manage.py collectstatic --noinput
docker compose -f docker-compose.prod.yml exec web python manage.py createsuperuser
bash backend/scripts/verify_deploy.sh
```

پورت های تولید روی هاست: `80` (HTTP) و `443` (HTTPS از طریق `kashaneh_prod_nginx`).

---

## ۶. راهنمای نگهداری و توسعه آینده

### الف) افزودن صفحه یا مسیر جدید در Frontend

1. کامپوننت صفحه جدید را در `src/pages/public/` یا `src/pages/admin/` ایجاد کنید.
2. در `src/App.tsx` با استفاده از `lazy(...)` صفحه را وارد کرده و `<Route path="..." element={<... />} />` را ثبت کنید.
3. در صورت نیاز به نمایش در منو، لینک صفحه را در `src/components/layout/Navbar.tsx` (یا برای پنل مدیریت در آرایه `ADMIN_NAV` داخل `src/components/admin/AdminLayout.tsx`) اضافه کنید.
4. در پایان، فرمان های `npm run lint` و `npm run build` را برای تایید تایپ ها و خروجی بیلد اجرا کنید.

### ب) افزودن API یا مدل جدید در Backend

1. مدل جدید را در `backend/apps/<app_name>/models.py` تعریف و مایگریشن آن را با `python manage.py makemigrations` بسازید.
2. اعتبارسنجی ها، Serializerها و منطق سرویس را در ماژول های جداگانه (`validators.py`، `serializers.py`، `services.py`) پیاده سازی کنید و برای هر عملیات حساس، سطح دسترسی را در `views.py` صراحتاً مشخص کنید.
3. مسیر جدید را در `backend/apps/<app_name>/urls.py` ثبت کنید و قرارداد آن را در `backend/docs/API_CONTRACTS.fa.txt` به روز نگه دارید (تست حسابرسی `backend/tests/test_stage10_final_audit.py` تطابق تمام مسیرهای URL با این فایل مستند را بررسی می کند).
4. تست واحد متناظر را در `backend/tests/` بنویسید و با `python3 -m unittest discover -s backend/tests -t backend -v` اجرا کنید.

### پ) نسخه پشتیبان (Backup) و بازیابی (Restore) پایگاه داده PostgreSQL

- گرفتن بکاپ رمزنگاری شده از PostgreSQL:

```bash
bash backend/scripts/backup_postgres.sh
```

- بازیابی بکاپ در شرایط اضطراری:

```bash
bash backend/scripts/restore_postgres.sh <PATH_TO_ENCRYPTED_BACKUP>
```

### ت) چک لیست بروزرسانی بدون قطعی (Zero-Downtime Deployment)

1. گرفتن بکاپ فوری با `bash backend/scripts/backup_postgres.sh` پیش از هر تغییر در دیتابیس.
2. دریافت نسخه جدید کد و بررسی تغییرات فایل های `.env.example` / `.env.prod.example`.
3. ساخت ایمیج های جدید بدون توقف سرویس های فعال (`docker compose -f docker-compose.prod.yml build`).
4. اعمال مایگریشن های سازگار رو به عقب (`python manage.py migrate --noinput`) و `collectstatic --noinput`.
5. جایگزینی تدریجی کانتینرها (`up -d --no-deps --build web celery_worker celery_beat frontend nginx`).
6. اجرای بررسی سلامت با `bash backend/scripts/verify_deploy.sh` و بررسی `/api/v1/health/`.

### ث) بررسی لاگ ها و عیب یابی مشکلات رایج

- **مشاهده لاگ سرویس های داکر**: `docker compose -f docker-compose.prod.yml logs -f web celery_worker nginx`
- **مشاهده لاگ ممیزی و استفاده چت بات در پنل**: مسیر `/admin/logs` و در چت بات جدول گزارش های `/admin/chatbot` (`GET /api/v1/admin/chatbot/logs/`).

| مشکل رایج | علت احتمالی | راه حل پیشنهادی |
| --- | --- | --- |
| کاربر مدیر پس از کلیک «بازگشت به پنل مدیریت» به صفحه ورود هدایت می شود | انقضای توکن JWT ادمین یا نبود دسترسی مجاز در `GET /api/v1/admin/auth/session-check/` | ورود مجدد در `/admin/login` و بررسی مقدار `ADMIN_JWT_ACCESS_MINUTES` در `backend/.env` |
| خطای اتصال یا تایم اوت در چت بات هوش مصنوعی | کلید نامعتبر، آدرس غیراستاندارد HTTP به جای HTTPS، مسدودشدن در لایه anti-SSRF یا قطع شبکه سرور | بررسی آدرس HTTPS، وارد کردن مجدد کلید و زدن دکمه «تست اتصال» در `/admin/chatbot` |
| خطای محدودیت درخواست (`429`) در چت بات | عبور کاربر از سقف مجاز پیام در دقیقه یا روز | تنظیم `rateLimitPerMinute` و `rateLimitPerDay` در `/admin/chatbot` |
| محدودیت ورودی قیمت یا پیام خطای بازه در فیلتر | ورود مقدار حداقل بزرگ تر از حداکثر | اصلاح مقدار حداقل به عددی کوچک تر یا مساوی حداکثر (اعداد فارسی، عربی و انگلیسی هر سه پشتیبانی می شوند) |
| عدم نمایش تصاویر آپلودشده یا خطای `403/404` در فایل های محرمانه | ناهماهنگی مسیر volume های `media_data` / `private_media_data` یا تنظیم `USE_X_ACCEL_REDIRECT` | تطبیق volume ها در `docker-compose.prod.yml` و فایل تنظیم Nginx (`backend/docker/nginx.prod.ssl.conf.template`) |

---

## ۷. جدول مرجع سریع (Quick Reference)

| کار / هدف نگهداری | مسیر دقیق فایل یا فایل ها | توضیح کوتاه |
| --- | --- | --- |
| تغییر منوی اصلی و گزینه «بازگشت به پنل مدیریت» | `src/components/layout/Navbar.tsx` | آیتم های ناوبری و جایگاه دقیق بالای «خروج از حساب» |
| ویرایش پاورقی و لینک چت بات در فوتر | `src/components/layout/Footer.tsx` | لینک های سریع و اطلاعات تماس پایین سایت |
| ویرایش بخش های صفحه اصلی (Hero، ملک ها، دسته بندی ها) | `src/pages/public/HomePage.tsx` | ساختار اصلی صفحه اول و چیدمان بخش ها |
| تغییر دکمه شناور دانلود اپلیکیشن Android | `src/components/property/AndroidAppDownloadWidget.tsx` | موقعیت پایین راست و مودال دانلود مستقیم/کافه بازار |
| اصلاح فیلتر پیشرفته، اعتبارسنجی بازه و چیپ های فعال | `src/components/ui/DualRangeSlider.tsx`, `src/components/property/PropertyFilterSidebar.tsx`, `src/pages/public/PropertiesPage.tsx` | کادرهای پشته ای حداقل/حداکثر، جلوگیری از overflow و چیپ حذف فیلتر |
| تبدیل اعداد فارسی/عربی به انگلیسی و فرمت قیمت | `src/lib/formatters.ts` | توابع `toEnglishDigits`, `parseNumericInput`, `formatToman` |
| صفحه چت بات هوش مصنوعی کاربران | `src/pages/public/ChatbotPage.tsx` | محیط گفتگو، تاریخچه و قفل مهمان |
| صفحه تنظیمات چت بات در پنل مدیریت | `src/pages/admin/AdminChatbotSettingsPage.tsx` | تنظیم Provider، مدل، کلید رمزنگاری شده، تست اتصال و لاگ ها |
| منو و گارد نشست پنل مدیریت | `src/components/admin/AdminLayout.tsx`, `src/contexts/AuthContext.tsx` | فراخوانی `verifyAdminSession()` و تعریف منوی `/admin/*` |
| مسیریاب کل صفحات Frontend | `src/App.tsx` | ثبت مسیرهای عمومی، احراز هویت و پنل مدیریت |
| تنظیم فونت فارسی، متغیرهای رنگ و استایل پایه | `index.html`, `src/index.css` | فونت `Vazirmatn`، جهت RTL و رنگ های `--kashaneh-*` |
| کلاینت ارتباط با API و توکن Bearer | `src/services/httpClient.ts`, `src/services/kashanehApi.ts` | ارسال درخواست ها به `/api/v1/` و مدیریت fallback پیش نمایش |
| مسیریابی کل APIهای Backend | `backend/config/urls.py` | تجمیع مسیرهای تمام اپلیکیشن های جنگو |
| تنظیمات محیط، پایگاه داده و امنیت Backend | `backend/config/settings/base.py`, `backend/config/settings/prod.py`, `backend/config/central_config.py` | تنظیم تک دیتابیس PostgreSQL، Redis، JWT و متغیرها |
| تایید نشست مدیر در Backend | `backend/apps/accounts/views.py`, `backend/apps/accounts/urls.py` | کلاس `AdminSessionVerifyView` در `/api/v1/admin/auth/session-check/` |
| سطوح دسترسی RBAC مدیران و مشتریان | `backend/apps/accounts/permissions.py`, `backend/apps/accounts/authentication.py` | تفکیک `CustomerUser` و `AdminUser` |
| مدل ها و منطق املاک و فیلتر جستجو | `backend/apps/properties/models.py`, `backend/apps/properties/search_filters.py`, `backend/apps/properties/views.py` | مدل ملک، مشخصات محرمانه و فیلترهای چندگانه |
| بک اند چت بات، رمزنگاری کلید و ضد SSRF | `backend/apps/cms_settings/chatbot_validators.py`, `backend/apps/cms_settings/chatbot_services.py`, `backend/apps/cms_settings/chatbot_views.py` | Proxy امن سمت سرور، rate limit و لاگ مصرف |
| مدیریت فایل های عمومی و خصوصی و X-Accel-Redirect | `backend/apps/media_files/views.py`, `backend/apps/media_files/processor.py` | پردازش تصویر، واترمرک و تحویل امن رسانه |
| یکپارچه سازی بات تلگرام و روبیکا | `backend/apps/bots/adapters.py`, `backend/apps/bots/services.py`, `backend/apps/bots/tasks.py` | ارسال خودکار آگهی و مدیریت صف انتشار در تلگرام و روبیکا |
| ممیزی ورود کاربران | `src/pages/admin/AdminUserLoginsPage.tsx`, `backend/apps/accounts/models.py` (`UserLoginEvent`) | ثبت و نمایش غیرحساس ورود، ثبت نام و خروج کاربران در `/admin/user-logins` |
| تنظیمات درباره ما و تماس با ما | `src/pages/admin/AdminAboutContactSettingsPage.tsx`, `src/pages/public/AboutPage.tsx`, `src/pages/public/ContactPage.tsx` | ویرایش یکپارچه متون، تصاویر دفتر/مدیریت و مختصات دفتر در `/admin/about-contact-settings` |
| زمان بندی کارهای پس زمینه Celery | `backend/config/celery.py` | حذف خودکار آگهی های منقضی و پاکسازی OTP |
| نقشه OpenFreeMap و MapLibre GL JS، تنظیمات نقشه و مکان های ذخیره شده | `src/components/property/InteractiveLocationMap.tsx`, `src/pages/admin/AdminMapSettingsPage.tsx`, `src/pages/admin/AdminSavedLocationsPage.tsx`, `backend/apps/properties/map_service.py` | موتور نقشه برداری OpenFreeMap بدون نیاز به کلید API، تنظیمات زنده استایل و ابزارهای اندازه گیری و مسیریابی، Proxy امن جستجو/تبدیل نشانی (Nominatim/Photon/OSRM) و CRUD مکان های مستقل مدیران |
| الگوهای متغیر محیطی سرور | `.env.example`, `backend/.env.example`, `backend/.env.prod.example` | الگوی امن بدون مقدار واقعی برای توسعه و تولید (`MAP_PROVIDER`, `MAP_STYLE_URL`, `NOMINATIM_BASE_URL`, `PHOTON_BASE_URL`, `OSRM_BASE_URL`) |
| تنظیمات داکر و وب سرور Nginx | `docker-compose.prod.yml`, `backend/docker-compose.yml`, `backend/docker/nginx.prod.ssl.conf.template` | ارکستراسیون سرویس ها، SSL و پروکسی `/api/` |
| اسکریپت های بکاپ، بازیابی و تایید استقرار | `backend/scripts/backup_postgres.sh`, `backend/scripts/restore_postgres.sh`, `backend/scripts/verify_deploy.sh` | عملیات نگهداری پایگاه داده و سلامت دیپلوی |
| مجموعه تست های خودکار Backend | `backend/tests/` | تست های واحد، قرارداد API و ممیزی نبود نیم فاصله |
