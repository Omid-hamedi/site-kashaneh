"""Scoped HS256 JWT token issuer and verifier separating customer and admin scopes."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from config.env import env_int, env_str


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + padding)


class TokenValidationError(ValueError):
    """Raised when a JWT token is malformed, expired, invalid, or wrong scope."""


class ScopedTokenService:
    """Issues and validates JWTs with explicit scope ('customer' or 'admin') and session_id."""

    def __init__(self, signing_key: str | None = None) -> None:
        self._signing_key = signing_key or env_str(
            "JWT_SIGNING_KEY",
            env_str("DJANGO_SECRET_KEY", "CHANGE_ME_DEV_ONLY_FALLBACK_KEY_NOT_FOR_PROD"),
        )

    def _encode_jwt(self, payload: dict[str, Any]) -> str:
        header = {"alg": "HS256", "typ": "JWT"}
        header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
        payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        signature = hmac.new(
            self._signing_key.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        return f"{header_b64}.{payload_b64}.{_b64url_encode(signature)}"

    def decode_jwt(
        self,
        token: str,
        *,
        expected_scope: str | None = None,
        expected_token_type: str = "access",
        now_ts: int | None = None,
    ) -> dict[str, Any]:
        parts = (token or "").split(".")
        if len(parts) != 3:
            raise TokenValidationError("ساختار توکن احراز هویت نامعتبر است.")

        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            self._signing_key.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        try:
            provided_sig = _b64url_decode(sig_b64)
            header = json.loads(_b64url_decode(header_b64))
            payload = json.loads(_b64url_decode(payload_b64))
        except Exception as exc:
            raise TokenValidationError("امضای توکن یا محتوای آن قابل خواندن نیست.") from exc

        if header.get("alg") != "HS256" or not hmac.compare_digest(provided_sig, expected_sig):
            raise TokenValidationError("امضای توکن معتبر نیست.")

        current_time = int(now_ts if now_ts is not None else time.time())
        if int(payload.get("exp", 0)) <= current_time:
            raise TokenValidationError("اعتبار توکن به پایان رسیده است.")

        if expected_token_type and payload.get("token_type") != expected_token_type:
            raise TokenValidationError("نوع توکن با درخواست مطابقت ندارد.")

        if expected_scope and payload.get("scope") != expected_scope:
            raise TokenValidationError("حوزه دسترسی توکن برای این بخش مجاز نیست.")

        return payload

    def issue_token_pair(
        self,
        *,
        subject_id: str,
        scope: str,
        role: str,
        session_id: str,
        refresh_jti: str | None = None,
        now_ts: int | None = None,
    ) -> dict[str, Any]:
        if scope not in {"customer", "admin"}:
            raise ValueError("Invalid token scope")
        if scope == "customer" and role != "user":
            raise ValueError("Customer token cannot hold non-user role")

        current_time = int(now_ts if now_ts is not None else time.time())
        access_minutes = (
            env_int("ADMIN_JWT_ACCESS_MINUTES", 20)
            if scope == "admin"
            else env_int("JWT_ACCESS_MINUTES", 30)
        )
        refresh_days = env_int("JWT_REFRESH_DAYS", 7)

        access_jti = secrets.token_hex(16)
        ref_jti = refresh_jti or secrets.token_hex(16)

        access_payload = {
            "sub": str(subject_id),
            "scope": scope,
            "role": role,
            "sid": str(session_id),
            "jti": access_jti,
            "token_type": "access",
            "iat": current_time,
            "exp": current_time + access_minutes * 60,
        }
        refresh_payload = {
            "sub": str(subject_id),
            "scope": scope,
            "role": role,
            "sid": str(session_id),
            "jti": ref_jti,
            "token_type": "refresh",
            "iat": current_time,
            "exp": current_time + refresh_days * 86400,
        }
        return {
            "access": self._encode_jwt(access_payload),
            "refresh": self._encode_jwt(refresh_payload),
            "refresh_jti": ref_jti,
            "refresh_expires_ts": refresh_payload["exp"],
        }
