"""Kashaneh Backend config package."""
from __future__ import annotations

try:
    from .celery import app as celery_app
except ImportError:
    celery_app = None  # Allows importing config.central_config before installing Celery

__all__ = ("celery_app",)
