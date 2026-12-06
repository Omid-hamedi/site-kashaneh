# Kashaneh Real Estate Platform — Backend (Django & DRF)

این دایرکتوری شامل پیاده سازی مستقل سمت سرور (Backend) سامانه املاک کاشانه بر پایه Python 3.11+، Django 5.1، Django REST Framework، یک پایگاه داده PostgreSQL واحد، Redis، Celery و Docker Compose است.

## مستندات اصلی (به زبان فارسی)
- راهنمای جامع پروژه، نصب، اجرا، امنیت، Git، بکاپ، بازیابی و استقرار: [`docs/PROJECT_GUIDE.fa.txt`](docs/PROJECT_GUIDE.fa.txt)
- مستندات کامل قراردادهای API (همراه با نمونه درخواست، پاسخ، خطاها و مجوزها): [`docs/API_CONTRACTS.fa.txt`](docs/API_CONTRACTS.fa.txt)
- راهنمای کامل متغیرهای محیطی و تنظیمات مرکزی: [`docs/CONFIGURATION.fa.txt`](docs/CONFIGURATION.fa.txt)
- الگوی متغیرهای محیطی (بدون کلید واقعی): [`.env.example`](.env.example)

## شروع سریع با Docker Compose و بررسی سلامت
```bash
cp .env.example .env
# مقادیر واقعی را فقط در فایل .env وارد کنید (هرگز .env را commit نکنید)
docker compose up -d --build
docker compose exec web python manage.py migrate
docker compose exec web python manage.py seed_base_data
docker compose exec web python manage.py create_admin_user --username admin
./scripts/verify_deploy.sh
```
