"""Management command to create an isolated AdminUser without hardcoded credentials."""
from __future__ import annotations

from getpass import getpass

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import AdminUser


class Command(BaseCommand):
    help = "ایجاد حساب مدیر مستقل بدون رمز پیش فرض در کد"

    def add_arguments(self, parser) -> None:
        parser.add_argument("--username", required=True, help="نام کاربری یکتا برای مدیر")
        parser.add_argument("--first-name", default="مدیر", help="نام")
        parser.add_argument("--last-name", default="سیستم", help="نام خانوادگی")
        parser.add_argument(
            "--role",
            default=AdminUser.Role.SUPER_ADMIN,
            choices=[c[0] for c in AdminUser.Role.choices],
            help="نقش مدیر",
        )
        parser.add_argument("--password", default=None, help="رمز عبور (در صورت عدم ارسال به صورت امن پرسیده می شود)")

    def handle(self, *args, **options) -> None:
        username = options["username"].strip().lower()
        if AdminUser.objects.filter(username=username).exists():
            raise CommandError(f"مدیر با نام کاربری {username} قبلا ثبت شده است.")

        raw_password = options["password"] or getpass("رمز عبور مدیر (حداقل ۸ کاراکتر): ")
        if len(raw_password) < 8:
            raise CommandError("رمز عبور باید حداقل ۸ کاراکتر باشد.")

        admin = AdminUser(
            username=username,
            first_name=options["first_name"].strip(),
            last_name=options["last_name"].strip(),
            role=options["role"],
            is_active=True,
        )
        admin.set_password(raw_password)
        admin.full_clean()
        admin.save()
        self.stdout.write(self.style.SUCCESS(f"حساب مدیر {admin.username} با موفقیت ایجاد شد."))
