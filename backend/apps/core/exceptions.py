"""Standardized DRF exception handler preventing stack trace or confidential data leaks."""
from __future__ import annotations

import logging
from typing import Any

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger("kashaneh.errors")


def kashaneh_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled server exception in view=%s", context.get("view"))
        return Response(
            {
                "error": {
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "خطای داخلی سرور رخ داده است. لطفا با پشتیبانی تماس بگیرید.",
                    "field_errors": {},
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    raw_data = response.data
    message = "درخواست نامعتبر است."
    field_errors: dict[str, str] = {}

    if isinstance(raw_data, dict):
        if "detail" in raw_data:
            message = str(raw_data["detail"])
        elif "non_field_errors" in raw_data and isinstance(raw_data["non_field_errors"], list):
            message = str(raw_data["non_field_errors"][0])
        for key, value in raw_data.items():
            if key in {"detail", "non_field_errors"}:
                continue
            field_errors[key] = str(value[0]) if isinstance(value, list) and value else str(value)
    elif isinstance(raw_data, list) and raw_data:
        message = str(raw_data[0])

    response.data = {
        "error": {
            "code": getattr(exc, "default_code", "API_ERROR").upper(),
            "message": message,
            "field_errors": field_errors,
        }
    }
    return response
