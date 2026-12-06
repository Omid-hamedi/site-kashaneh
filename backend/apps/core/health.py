"""Health check endpoint verifying PostgreSQL and Redis readiness."""
from __future__ import annotations

from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check_view(request):
    db_ok = False
    redis_ok = False
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1;")
        db_ok = True
    except Exception:
        db_ok = False

    try:
        cache.set("kashaneh:health", "ok", timeout=5)
        redis_ok = cache.get("kashaneh:health") == "ok"
    except Exception:
        redis_ok = False

    overall_ok = db_ok and redis_ok
    return Response(
        {
            "service": "kashaneh-backend",
            "version": "1.0.0",
            "status": "ok" if overall_ok else "degraded",
            "database": "up" if db_ok else "down",
            "redis": "up" if redis_ok else "down",
            "timestamp": timezone.now().isoformat(),
        },
        status=status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
    )
