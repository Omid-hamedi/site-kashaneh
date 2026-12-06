"""Django management command to run the persistent Rubika polling bot worker."""
from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.bots.runner import BotPollingRunner


class Command(BaseCommand):
    help = "Run the persistent Rubika Bot API v3 polling listener for Kashaneh bot."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--once",
            action="store_true",
            help="Run a single polling handshake/cycle and exit (for diagnostics or tests).",
        )

    def handle(self, *args, **options) -> None:
        runner = BotPollingRunner("rubika", run_once=bool(options.get("once")))
        exit_code = runner.run_forever()
        if exit_code:
            raise SystemExit(exit_code)
