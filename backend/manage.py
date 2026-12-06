#!/usr/bin/env python
"""Django administrative command-line utility for Kashaneh Backend."""
import os
import sys


def main() -> None:
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Django is not installed in the active Python environment. "
            "Install backend/requirements.lock or run via Docker Compose."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
