"""Management command to seed required East Azerbaijan/Tabriz, categories, coding, and dynamic fields."""
from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.core.seed_service import seed_all_base_data


class Command(BaseCommand):
    help = "ایجاد داده های پایه ضروری سامانه املاک کاشانه به صورت idempotent"

    def handle(self, *args, **options) -> None:
        result = seed_all_base_data()
        self.stdout.write(
            self.style.SUCCESS(
                f"داده های پایه با موفقیت بررسی و ثبت شدند: {result}"
            )
        )
