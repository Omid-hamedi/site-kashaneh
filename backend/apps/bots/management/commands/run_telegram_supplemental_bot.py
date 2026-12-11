"""Django management command to run the independent Telethon (MTProto) supplemental Telegram bot."""
from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.bots.telethon_runner import TelethonBotRunner


class Command(BaseCommand):
    help = "Run the persistent Telethon (MTProto) listener for the supplemental Telegram bot."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--once",
            action="store_true",
            help="Run a single Telethon MTProto handshake check and exit cleanly.",
        )

    def handle(self, *args, **options) -> None:
        runner = TelethonBotRunner(run_once=bool(options.get("once")))
        exit_code = runner.run_forever()
        if exit_code:
            raise SystemExit(exit_code)
