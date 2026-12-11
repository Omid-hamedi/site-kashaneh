# راهنمای جامع استقرار و نگهداری Production سامانه املاک کاشانه

این سند راهنمای رسمی استقرار، امنیت، پشتیبان گیری، بازیابی آزمایشی، انتشار نسخه و پایش سامانه **املاک کاشانه** در محیط Production است.

> محدوده پوشش: وب سایت عمومی و پنل مدیریت (React + Vite + Nginx)، Backend و APIها (Django + DRF + Gunicorn)، پایگاه داده PostgreSQL (تک پایگاه داده)، Redis، Celery Worker و Celery Beat، ربات های تلگرام و روبیکا، و تنظیمات اتصال نسخه Android به API.
>
> **خارج از محدوده:** اپلیکیشن iOS و نرم افزار Windows به هیچ عنوان در محدوده این پروژه نیستند و نباید برای آن ها خروجی یا تنظیم انتشار ساخته شود.

---

## ۱. معماری Production و نمودار متنی ارتباط سرویس ها

```text
                        [ اینترنت عمومی: پورت 80 و 443 فقط روی Nginx ]
                                              |
                                              v
                     +-------------------------------------------------+
                     |   nginx (nginx:1.27-alpine) - Reverse Proxy     |
                     |   TLS 1.2/1.3 + HSTS + ACME + X-Accel-Redirect  |
                     +-------------------------------------------------+
                        |                       |                    |
        /${SITE_DOMAIN} |     /api/* و ${API_DOMAIN}                 | /internal-protected-media/
                        v                       v                    v
           +--------------------+    +---------------------+   [volume: private_media_data]
           | frontend           |    | web (Django +       |   [volume: static_data]
           | (SPA روی Nginx:80) |    | Gunicorn :8000)     |
           +--------------------+    +---------------------+
                                        |              |
                                        v              v
                     +-------------------+          +-----------------------+
                     | db (Postgres 16)  |          | redis (Redis 7 + Auth)|
                     | شبکه داخلی فقط    |          | شبکه داخلی فقط        |
                     +-------------------+          +-----------------------+
                                                       ^               ^
                                                       |               |
                                          +----------------+     +---------------+
                                          | celery_worker  |     | celery_beat   |
                                          | (انتشار/حذف/...) |     | (زمان بندی)    |
                                          +----------------+     +---------------+
                                                       |
                                                       v
                                          [Telegram / Rubika]
```

**اصول معماری:**
1. تمام داده های عمومی و محرمانه در یک پایگاه داده PostgreSQL واحد با جداسازی جدول ها، دسترسی ها و Serializerها نگهداری می شوند.
2. تنها پورت های باز به اینترنت عمومی پورت های `80` (فقط برای ریدایرکت به HTTPS و تمدید گواهی ACME) و `443` روی سرویس `nginx` هستند. سرویس های `db`، `redis`، `web` و `frontend` فقط روی شبکه ایزوله `kashaneh_internal` ارتباط دارند.
3. فایل های رسانه ای املاک در volume جداگانه `private_media_data` نگهداری می شوند و پس از کنترل مجوز در `web` از طریق هدر داخلی `X-Accel-Redirect` توسط `nginx` سرو می شوند.

---

## ۲. پیش نیازهای سرور و ایزوله سازی سیستم عامل

> **شفافیت منابع سرور:** بدون اندازه گیری ترافیک واقعی، تعداد کاربران همزمان و حجم ماهانه عکس و ویدیوی املاک، عدد منابع سرور به صورت قطعی اعلام نمی شود. مقادیر زیر صرفا نقطه شروع عملیاتی بر اساس معماری ۷ کانتینره پروژه هستند.

| سطح محیط | سیستم عامل پیشنهادی | CPU | RAM | دیسک (SSD/NVMe) | کاربرد |
| :--- | :--- | :--- | :--- | :--- | :--- |
| حداقل (شروع و تست بار کم) | Ubuntu 24.04 LTS یا Debian 12 (۶۴ بیتی) | ۲ هسته | ۴ گیگابایت | ۴۰ گیگابایت | اجرای کل سرویس ها برای ترافیک محدود |
| پیشنهادی (Production پایدار) | Ubuntu 24.04 LTS (۶۴ بیتی) | ۴ هسته | ۸ گیگابایت | ۸۰ تا ۱۵۰ گیگابایت | همزمانی چند مدیر، آپلود رسانه و Celery |

**آماده سازی اولیه سرور (فقط با دسترسی SSH مجاز):**
```bash
# ۱. به روزرسانی بسته های امنیتی و تنظیم زمان رسمی ایران
sudo apt-get update && sudo apt-get upgrade -y
sudo timedatectl set-timezone Asia/Tehran
sudo apt-get install -y ufw curl openssl chrony
sudo systemctl enable --now chrony
timedatectl status

# ۲. تنظیم فایروال با حداقل دسترسی لازم (فقط SSH، HTTP، HTTPS)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

**سخت سازی SSH:**
- ورود با کلید عمومی (`PubkeyAuthentication yes`) را فعال و ورود با رمز عبور (`PasswordAuthentication no`) و ورود مستقیم `root` (`PermitRootLogin no`) را پس از تست دسترسی کاربر مدیر غیرفعال کنید.
- کلید خصوصی SSH را هرگز در مخزن Git یا سرورهای واسط قرار ندهید.

---

## ۳. روش نصب Docker و Docker Compose v2

در Ubuntu/Debian از مخزن رسمی Docker استفاده کنید (روی همین سرور فقط یک بار اجرا می شود):

```bash
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
docker --version
docker compose version
```

---

## ۴. ساخت و اجرای سرویس ها با Image Tag مشخص

فایل Compose محیط Production در ریشه پروژه با نام `docker-compose.prod.yml` قرار دارد و از محیط توسعه (`backend/docker-compose.yml`) کاملا جدا است.

1. کپی الگوی متغیرهای محیطی Production روی سرور و محدودسازی دسترسی:
```bash
cp backend/.env.prod.example backend/.env
chmod 600 backend/.env
# مقادیر واقعی را در backend/.env وارد کنید (هرگز به Git اضافه نشود)
```

2. تعیین نسخه انتشار (Tag) به جای تکیه بر `latest` (مثلا `KASHANEH_RELEASE_TAG=1.0.0` در `backend/.env`):
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml build --pull
```

3. بالا آوردن پایگاه داده و Redis و سپس اجرای کنترل شده Migrationها و جمع آوری Static:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d db redis
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py migrate --noinput
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py collectstatic --noinput
```

4. ایجاد حساب مدیر کل اولیه (در صورت خالی بودن دیتابیس) به صورت امن و تعاملی:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py createsuperuser
```

5. اجرای کامل تمام سرویس ها:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d
docker compose --env-file backend/.env -f docker-compose.prod.yml ps
```

---

## ۵. فهرست متغیرهای محیطی (`backend/.env` و `.env.prod.example`)

تمامی متغیرهای حساس فقط در فایل `backend/.env` روی سرور ذخیره می شوند و فایل `backend/.env.prod.example` فقط شامل placeholder است.

### الف) متغیرهای زیرساخت، دامنه و انتشار

| نام متغیر | کاربرد | وضعیت | محل دریافت / روش تولید |
| :--- | :--- | :--- | :--- |
| `KASHANEH_RELEASE_TAG` | تگ نسخه imageهای Docker | اجباری | تگ Git یا شماره نسخه انتشار (مثلا `1.0.0`) |
| `SITE_DOMAIN` | دامنه اصلی وب سایت و پنل | اجباری | ثبت کننده دامنه و تنظیم مالک |
| `API_DOMAIN` | دامنه یا زیردامنه API | اجباری | پنل DNS مالک (در صورت تک دامنه ای، برابر `SITE_DOMAIN`) |
| `LETSENCRYPT_EMAIL` | ایمیل هشدار انقضای گواهی TLS | اجباری | ایمیل عملیاتی مالک |
| `NGINX_TEMPLATE` | الگوی فعال Nginx | اجباری | حین صدور اولیه گواهی `nginx.prod.http.conf.template` و پس از آن `nginx.prod.ssl.conf.template` |
| `VITE_API_BASE_URL` | آدرس پایه API در build فرانت اند | اختیاری/توصیه شده | برای زیردامنه مجزا: `https://<API_DOMAIN>` و برای مسیر `/api` هم دامنه: خالی `""` |
| `VITE_REMOTE_API_ENABLED` | فعال سازی حالت API واقعی به جای پیش نمایش | اجباری | در Production مقدار `true` |

### ب) هسته Django، دیتابیس و Redis

| نام متغیر | کاربرد | وضعیت | محل دریافت / روش تولید |
| :--- | :--- | :--- | :--- |
| `DJANGO_ENV` | حالت اجرایی | اجباری | مقدار `production` |
| `DJANGO_SETTINGS_MODULE` | ماژول تنظیمات | اجباری | مقدار `config.settings.prod` |
| `DJANGO_DEBUG` | دیباگ Django | اجباری | مقدار `false` |
| `DJANGO_SECRET_KEY` | کلید رمزنگاری جلسات و توکن ها | اجباری | تولید تصادفی روی سرور (`openssl rand -base64 48`) |
| `DJANGO_SECURE_SSL_REDIRECT` | هدایت اجباری به HTTPS | اجباری | مقدار `true` |
| `DJANGO_ALLOWED_HOSTS` | میزبان های مجاز Django | اجباری | لیست جداشده با ویرگول شامل `SITE_DOMAIN` و `API_DOMAIN` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | مبداهای معتبر CSRF | اجباری | `https://<SITE_DOMAIN>,https://<API_DOMAIN>` |
| `DJANGO_CORS_ALLOWED_ORIGINS` | مبداهای مجاز CORS | اجباری | `https://<SITE_DOMAIN>` |
| `PUBLIC_SITE_URL` | آدرس عمومی وب سایت | اجباری | `https://<SITE_DOMAIN>` |
| `BACKEND_PUBLIC_URL` | آدرس عمومی API | اجباری | `https://<API_DOMAIN>` |
| `POSTGRES_DB` | نام پایگاه داده | اجباری | پیش فرض `kashaneh_db` |
| `POSTGRES_USER` | نام کاربری دیتابیس | اجباری | پیش فرض `kashaneh_user` |
| `POSTGRES_PASSWORD` | رمز عبور PostgreSQL | اجباری | تولید تصادفی قوی روی سرور |
| `DATABASE_URL` | رشته اتصال PostgreSQL | اجباری | هماهنگ با `POSTGRES_*` و میزبان `db` |
| `REDIS_PASSWORD` | رمز عبور Redis | اجباری | تولید تصادفی قوی روی سرور |
| `REDIS_URL` | آدرس کش Redis | اجباری | `redis://:<REDIS_PASSWORD>@redis:6379/0` |
| `CELERY_BROKER_URL` | آدرس صف Celery | اجباری | `redis://:<REDIS_PASSWORD>@redis:6379/1` |
| `CELERY_RESULT_BACKEND` | ذخیره نتایج Celery | اجباری | `redis://:<REDIS_PASSWORD>@redis:6379/2` |
| `CELERY_TIMEZONE` | منطقه زمانی | اجباری | `Asia/Tehran` |

### پ) احراز هویت، پیامک، رسانه و نقشه

| نام متغیر | کاربرد | وضعیت | محل دریافت / روش تولید |
| :--- | :--- | :--- | :--- |
| `JWT_SIGNING_KEY` | کلید امضای توکن JWT | اجباری | کلید مستقل تصادفی (`openssl rand -base64 48`) |
| `TOTP_ENCRYPTION_KEY` | رمزنگاری کلیدهای 2FA مدیران | اجباری | کلید Fernet معتبر ۳۲ بایتی URL-safe |
| `SMS_PROVIDER` و `SMS_API_URL` و `SMS_API_KEY` و `SMS_SENDER_NUMBER` و `SMS_OTP_TEMPLATE_ID` | درگاه واقعی ارسال OTP | اجباری برای OTP زنده | پنل سرویس دهنده پیامک مالک |
| `EMAIL_*` و `DEFAULT_FROM_EMAIL` | ارسال ایمیل سیستم | اختیاری | اطلاعات SMTP مالک |
| `USE_X_ACCEL_REDIRECT` | سرو امن رسانه از طریق Nginx | اجباری | مقدار `true` در Production |
| `MAP_PROVIDER` و `MAP_API_KEY` | نقشه ثبت و نمایش | اختیاری (`osm` پیش فرض) | در صورت استفاده از نقشه پولی، کلید از مالک |
| `OFFICE_MAIN_PHONE` و `OFFICE_SUPPORT_PHONE` و `OFFICE_ADDRESS` | مشخصات واقعی دفتر | اجباری | مالک سامانه |

### ت) ربات ها، بکاپ و اپلیکیشن Android

| نام متغیر | کاربرد | وضعیت | محل دریافت / روش تولید |
| :--- | :--- | :--- | :--- |
| `BOTS_INTERNAL_SECRET` | کلید داخلی درگاه ربات | اجباری | کلید تصادفی قوی روی سرور |
| `TELEGRAM_BOT_ENABLED` و `TELEGRAM_BOT_TOKEN` و `TELEGRAM_DEFAULT_CHAT_ID` | ربات اصلی تلگرام (Bot API) | اختیاری (فعال با توکن واقعی) | `@BotFather` و شناسه کانال مالک |
| `TELEGRAM_SUPPLEMENTAL_*` | ربات تلگرام مکمل (Telethon / MTProto) | اختیاری | `my.telegram.org` (`API_ID`/`API_HASH`) + توکن یا StringSession |
| `RUBIKA_BOT_ENABLED` و `RUBIKA_BOT_TOKEN` و `RUBIKA_DEFAULT_TARGET_ID` | انتشار در روبیکا | اختیاری (فعال با توکن واقعی) | پنل ربات روبیکای مالک |
| `BACKUP_DIR` | مسیر ذخیره بکاپ های سرور | اجباری | پیش فرض `/var/backups/kashaneh` |
| `BACKUP_ENCRYPTION_KEY` | کلید رمزنگاری AES-256-CBC بکاپ | اجباری | کلید مستقل حداقل ۱۶ کاراکتری قوی |
| `BACKUP_RETENTION_DAYS` | مدت نگهداری بکاپ (روز) | اجباری | پیش فرض `14` |
| `ANDROID_*` | لینک دانلود مستقیم APK و کافه بازار | اختیاری | از `.env` یا پنل مدیریت قابل تغییر بدون تغییر کد Frontend |

---

## ۶. تنظیم دامنه، زیردامنه و رکوردهای DNS

مقادیر واقعی IP و دامنه باید از مالک دریافت و در پنل DNS ثبت شوند:

| نوع رکورد | نام (Host/Name) | مقدار (Value) | TTL | توضیح |
| :--- | :--- | :--- | :--- | :--- |
| `A` | `@` (یا `<SITE_DOMAIN>`) | `<SERVER_PUBLIC_IPV4>` | `300` | وب سایت اصلی و پنل مدیریت |
| `A` | `www` | `<SERVER_PUBLIC_IPV4>` | `300` | هدایت یا سرویس دهی www |
| `A` | `api` (برای `<API_DOMAIN>`) | `<SERVER_PUBLIC_IPV4>` | `300` | سرویس دهی APIهای Backend |

پیش از درخواست گواهی SSL، انتشار DNS را بررسی کنید:
```bash
dig +short <SITE_DOMAIN> A
dig +short <API_DOMAIN> A
```

---

## ۷. فعال سازی HTTPS با Let's Encrypt / Certbot و تمدید خودکار

برای آن که Nginx پیش از وجود گواهی با خطا متوقف نشود، صدور اولیه در دو گام انجام می شود:

**گام اول: بالا آوردن موقت Nginx در حالت Bootstrap HTTP**
در `backend/.env` موقتا `NGINX_TEMPLATE=nginx.prod.http.conf.template` قرار دهید و Nginx را اجرا کنید:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d frontend web nginx
```

**گام دوم: صدور گواهی SAN برای دامنه اصلی و زیردامنه API**
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml --profile ssl run --rm certbot \
  certonly --webroot -w /var/www/certbot \
  --cert-name "<SITE_DOMAIN>" \
  -d "<SITE_DOMAIN>" -d "<API_DOMAIN>" \
  --email "<LETSENCRYPT_EMAIL>" --agree-tos --no-eff-email
```
*(اگر `SITE_DOMAIN` و `API_DOMAIN` یکسان هستند، فقط `-d "<SITE_DOMAIN>"` را قرار دهید.)*

**گام سوم: سوییچ به قالب SSL سخت سازی شده**
در `backend/.env` مقدار `NGINX_TEMPLATE=nginx.prod.ssl.conf.template` را تنظیم کنید و Nginx را بازآفرینی کنید:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d --force-recreate nginx
```

**تمدید خودکار TLS (Cron هفتگی سرور):**
```bash
0 3 * * 1 cd /opt/kashaneh && docker compose --env-file backend/.env -f docker-compose.prod.yml --profile ssl run --rm certbot renew --quiet && docker compose --env-file backend/.env -f docker-compose.prod.yml exec -T nginx nginx -s reload
```

پس از فعال شدن HTTPS، حتما موارد زیر را بررسی کنید:
- تطابق `DJANGO_CORS_ALLOWED_ORIGINS` و `DJANGO_CSRF_TRUSTED_ORIGINS` با آدرس های `https://...`
- مقدار `VITE_API_BASE_URL` (در build فرانت اند) و نمایش صحیح رسانه های `/api/v1/media/<id>/`
- فعال بودن `SESSION_COOKIE_SECURE=True` و `CSRF_COOKIE_SECURE=True` و هدر `Strict-Transport-Security`.

---

## ۸. راه اندازی و بررسی PostgreSQL، Redis و Celery

```bash
# وضعیت سلامت سرویس ها
docker compose --env-file backend/.env -f docker-compose.prod.yml ps

# بررسی اتصال PostgreSQL از داخل شبکه داخلی
docker compose --env-file backend/.env -f docker-compose.prod.yml exec -T db \
  pg_isready -U kashaneh_user -d kashaneh_db

# بررسی Redis با احراز هویت رمز عبور
docker compose --env-file backend/.env -f docker-compose.prod.yml exec -T redis \
  sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli ping'

# بررسی Celery Worker و Beat
docker compose --env-file backend/.env -f docker-compose.prod.yml exec -T celery_worker \
  celery -A config inspect ping
docker compose --env-file backend/.env -f docker-compose.prod.yml logs --tail=50 celery_beat
```

---

## ۹. راه اندازی ربات های تلگرام، تلگرام مکمل (Telethon) و روبیکا

سرویس ربات ها در کنار یکدیگر و به صورت ایزوله اجرا می شوند و برای فعال شدن به اعتبارنامه واقعی مالک نیاز دارند:
1. **تلگرام اصلی (`telegram_bot`)**: دریافت توکن از `@BotFather`، عضوکردن ربات به عنوان ادمین کانال و ثبت `TELEGRAM_BOT_ENABLED=true`، `TELEGRAM_BOT_TOKEN` و `TELEGRAM_DEFAULT_CHAT_ID`. در تلگرام ارسال، ویرایش کپشن/متن و حذف پیام پشتیبانی می شود.
2. **تلگرام مکمل (`telegram_supplemental_bot` - مبتنی بر Telethon / MTProto)**: دریافت `API_ID` و `API_HASH` از `my.telegram.org` به همراه `BOT_TOKEN` یا `STRING_SESSION` و ثبت در `backend/.env` یا بخش رمزنگاری شده پنل مدیریت. این کانتینر با حجم مجزای `telethon_session_data` در کنار ربات اصلی اجرا شده و از پروکسی های MTProto و SOCKS5/HTTP نیز پشتیبانی می کند.
3. **روبیکا (`rubika_bot`)**: دریافت توکن ربات و شناسه کانال/گروه (`RUBIKA_BOT_ENABLED=true`). مطابق مستندات آداپتور `rubiko`، قابلیت حذف/ویرایش به سطح دسترسی مدیر کانال و نسخه API روبیکا وابسته است.

---

## ۱۰. اتصال اپلیکیشن Android به API Production

- آدرس API Production برای پیکربندی اپلیکیشن Android برابر `https://<API_DOMAIN>/api/v1` (یا در حالت تک دامنه ای `https://<SITE_DOMAIN>/api/v1`) است.
- تنظیم لینک دانلود مستقیم فایل APK و لینک فروشگاه کافه بازار و شماره نسخه در صفحه دانلود وب سایت از طریق متغیرهای `ANDROID_*` در `backend/.env` و تنظیمات پنل مدیریت انجام می شود و نیازی به تغییر کد Frontend ندارد.
- بارگذاری فایل APK در مسیر مجاز دانلود یا ثبت لینک معتبر کافه بازار بر عهده مالک است. ساخت یا انتشار نسخه iOS و Windows انجام نمی شود.

---

## ۱۱. پشتیبان گیری رمزنگاری شده، سیاست حذف رسانه و بازیابی آزمایشی

### الف) سیاست امنیتی پشتیبان گیری و حذف دائمی رسانه
- اسکریپت `backend/scripts/backup_postgres.sh` **فقط از PostgreSQL** پشتیبان تهیه می کند و خروجی را با `gzip` فشرده و با `openssl enc -aes-256-cbc -pbkdf2 -iter 100000` رمزنگاری می کند.
- **حفظ حریم خصوصی و حذف دائمی:** پوشه رسانه های خصوصی (`private_media/`) در بکاپ دیتابیس آرشیو نمی شود تا پس از حذف دائمی یک آگهی توسط مدیر، هیچ آرشیو پنهانی برای دور زدن حذف فیزیکی رسانه ایجاد نشود. فایل های بکاپ دیتابیس نیز پس از `BACKUP_RETENTION_DAYS` (پیش فرض ۱۴ روز) به صورت خودکار پاک سازی می شوند.
- تمام رخدادها و خطاهای بکاپ (بدون چاپ رمزها) در مسیر `/var/backups/kashaneh/backup.log` با دسترسی `600` ثبت می شوند.

### ب) زمان بندی خودکار بکاپ روزانه (Cron روی سرور)
```bash
30 2 * * * /opt/kashaneh/backend/scripts/backup_postgres.sh
```

### پ) دستورالعمل گام به گام بازیابی آزمایشی (Backup Restore Drill)
**هرگز صرف وجود فایل بکاپ را به معنای سلامت آن نگیرید.** بازیابی را ابتدا در یک دیتابیس یا سرور آزمایشی انجام دهید:

1. تهیه یک بکاپ آزمایشی یا انتخاب آخرین فایل `.sql.gz.enc` در `/var/backups/kashaneh/`:
```bash
sudo ls -lh /var/backups/kashaneh/
```
2. در محیط آزمایشی (یا روی یک نمونه Postgres تمیز)، اسکریپت بازیابی را به همراه بررسی جدول ها اجرا کنید:
```bash
./backend/scripts/restore_postgres.sh /var/backups/kashaneh/kashaneh_db_<TIMESTAMP>.sql.gz.enc --verify-schema
```
3. بررسی سلامت جدول ها، کاربران، آگهی ها و پاسخ گویی APIها پس از بازیابی:
```bash
./backend/scripts/verify_deploy.sh
```
4. ثبت تاریخ، زمان شروع/پایان، حجم فایل بکاپ و نتیجه در دفترچه عملیات سرور.

**زمان تقریبی و محدودیت ها:**
- برای دیتابیس با حجم کم تا متوسط (چند ده مگابایت SQL)، فرایند رمزگشایی و بازیابی معمولا بین **۱ تا ۵ دقیقه** زمان می برد. در صورت رشد دیتابیس به چند گیگابایت، زمان بازیابی متناسب با سرعت دیسک و I/O افزایش می یابد.
- اگر کلید `BACKUP_ENCRYPTION_KEY` گم شود، فایل `.sql.gz.enc` قابل رمزگشایی نیست؛ بنابراین یک نسخه از این کلید را در مدیر رمز امن خارج از سرور نگهداری کنید.

---

## ۱۲. انتشار نسخه جدید و بازگشت (Rollback)

### انتشار نسخه جدید با Tag مشخص
1. قبل از تغییر، یک بکاپ فوری بگیرید:
```bash
./backend/scripts/backup_postgres.sh
```
2. کد تاییدشده را دریافت و `KASHANEH_RELEASE_TAG=<NEW_TAG>` را در `backend/.env` به روزرسانی کنید:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml build web frontend
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py migrate --plan
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py migrate --noinput
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py collectstatic --noinput
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d --no-deps web celery_worker celery_beat frontend nginx
```
3. اجرای اسکریپت بررسی پس از انتشار:
```bash
HEALTH_URL="https://<API_DOMAIN>/api/v1/health/" ./backend/scripts/verify_deploy.sh
```

### روش بازگشت سریع (Rollback)
1. در صورت نیاز به بازگشت Migration (فقط در صورت ناسازگاری طرح جدول):
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml run --rm web python manage.py migrate <app_name> <previous_migration_name>
```
2. برگرداندن کد/Tag به `<PREVIOUS_TAG>` در `backend/.env` و اجرای مجدد سرویس ها بدون نیاز به پاک کردن Volumeها:
```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up -d --no-deps web celery_worker celery_beat frontend nginx
```
3. در صورت فساد یا تغییر غیرقابل بازگشت داده ها، بازیابی از بکاپ پیش از انتشار با `restore_postgres.sh` انجام شود.

---

## ۱۳. بررسی Healthcheck، چرخش لاگ ها و پایش

- **نقطه سلامت Backend + PostgreSQL + Redis:** مسیر `GET /api/v1/health/` (در صورت قطع Postgres یا Redis کد `503` برمی گرداند).
- **نقطه سلامت Frontend:** مسیر `GET /healthz`.
- **نقطه سلامت Nginx:** مسیر `GET /nginx-health`.
- **چرخش لاگ ها:** در `docker-compose.prod.yml` و `backend/docker-compose.yml` درایور `json-file` با محدودیت `max-size: 20m` و `max-file: 5` برای هر سرویس تنظیم شده است تا دیسک سرور پر نشود.
- **پایش بدون ابزار پولی خارجی:** استفاده از Cron دوره ای روی سرور برای بررسی خروجی `curl -fsS https://<API_DOMAIN>/api/v1/health/`، فضای دیسک (`df -h /`) و آخرین خط `/var/backups/kashaneh/backup.log`.

---

## ۱۴. عیب یابی خطاهای متداول

1. **خطای `ImproperlyConfigured: Placeholder or missing production secrets detected` هنگام بالا آمدن `web`:**
   یکی از متغیرهای بحرانی (`DJANGO_SECRET_KEY`، `POSTGRES_PASSWORD`، `JWT_SIGNING_KEY`، `TOTP_ENCRYPTION_KEY`، `BOTS_INTERNAL_SECRET`، `BACKUP_ENCRYPTION_KEY`) در `backend/.env` هنوز مقدار `CHANGE_ME_*` دارد یا خالی است.
2. **خطای `502 Bad Gateway` از Nginx:**
   وضعیت `kashaneh_prod_web` یا `kashaneh_prod_frontend` را با `docker compose ... ps` و `logs --tail=100 web` بررسی کنید.
3. **باز نشدن تصاویر و ویدیوها با کد `403` یا `404`:**
   مطمئن شوید `USE_X_ACCEL_REDIRECT=true` است، حجم `private_media_data` به هر دو کانتینر `web` و `nginx` متصل شده است، و برای آگهی های غیرفعال با توکن مدیر درخواست می شود.
4. **خطای احراز هویت Redis در `web` یا Celery:**
   تطابق `REDIS_PASSWORD` با رمز داخل `REDIS_URL`، `CELERY_BROKER_URL` و `CELERY_RESULT_BACKEND` را بررسی کنید.
5. **خطای CORS یا CSRF هنگام ورود به پنل:**
   دقیق بودن پروتکل `https://` در `DJANGO_CORS_ALLOWED_ORIGINS` و `DJANGO_CSRF_TRUSTED_ORIGINS` و مطابقت آن با `SITE_DOMAIN` را چک کنید.

---

## ۱۵. فهرست کارهایی که فقط مالک یا مدیر زیرساخت باید انجام دهد

1. تامین سرور Production با دسترسی SSH کلیدی و مشخص کردن IP عمومی.
2. ارائه دامنه اصلی، زیردامنه API و تنظیم رکوردهای DNS.
3. تکمیل مقادیر محرمانه در `backend/.env` روی سرور (رمز دیتابیس، رمز Redis، کلیدهای Django/JWT/TOTP/Backup).
4. ارائه اطلاعات درگاه واقعی پیامک (SMS OTP) برای ورود واقعی کاربران.
5. در صورت تمایل به انتشار خودکار در شبکه های اجتماعی: ارائه توکن و شناسه مقصد واقعی ربات های تلگرام و روبیکا.
6. قرار دادن فایل APK امضاشده در آدرس دانلود یا ثبت لینک کافه بازار در تنظیمات Android.
7. تایید اجرای اولین استقرار، صدور گواهی SSL و انجام بازیابی آزمایشی بکاپ روی محیط امن.
