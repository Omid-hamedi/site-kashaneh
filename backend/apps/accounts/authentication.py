"""Strict separation of CustomerJWTAuthentication and AdminJWTAuthentication for DRF."""
from __future__ import annotations

from django.utils import timezone
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import AdminUser, AuthSession, CustomerUser
from .tokens import ScopedTokenService, TokenValidationError


class _AuthenticatedPrincipalWrapper:
    """DRF-compatible wrapper exposing .is_authenticated and underlying account model."""

    def __init__(self, account: CustomerUser | AdminUser, scope: str, session_id: str) -> None:
        self.account = account
        self.scope = scope
        self.session_id = session_id
        self.id = account.id
        self.pk = account.id
        self.is_authenticated = True
        self.is_anonymous = False

    def __getattr__(self, item: str):
        return getattr(self.account, item)


def _extract_bearer_token(request) -> str | None:
    auth_header = request.META.get("HTTP_AUTHORIZATION", "")
    if not auth_header:
        return None
    parts = auth_header.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AuthenticationFailed("فرمت هدر Authorization باید Bearer باشد.")
    return parts[1]


class CustomerJWTAuthentication(BaseAuthentication):
    """Authenticates ONLY CustomerUser tokens (rejects admin tokens and revoked sessions)."""

    def authenticate(self, request):
        token = _extract_bearer_token(request)
        if not token:
            return None

        try:
            payload = ScopedTokenService().decode_jwt(
                token, expected_scope="customer", expected_token_type="access"
            )
        except TokenValidationError as exc:
            raise AuthenticationFailed(str(exc)) from exc

        session = AuthSession.objects.filter(
            id=payload.get("sid"),
            subject_type=AuthSession.SubjectType.CUSTOMER,
            subject_id=payload.get("sub"),
            is_revoked=False,
            expires_at__gt=timezone.now(),
        ).first()
        if not session:
            raise AuthenticationFailed("نشست کاربری معتبر نیست یا لغو شده است.")

        user = CustomerUser.objects.filter(id=payload.get("sub"), is_active=True).first()
        if not user:
            raise AuthenticationFailed("حساب کاربری یافت نشد یا غیرفعال است.")

        return (_AuthenticatedPrincipalWrapper(user, "customer", str(session.id)), payload)


class AdminJWTAuthentication(BaseAuthentication):
    """Authenticates ONLY AdminUser tokens (strictly blocks customer tokens on admin endpoints)."""

    def authenticate(self, request):
        token = _extract_bearer_token(request)
        if not token:
            return None

        try:
            payload = ScopedTokenService().decode_jwt(
                token, expected_scope="admin", expected_token_type="access"
            )
        except TokenValidationError as exc:
            raise AuthenticationFailed(str(exc)) from exc

        session = AuthSession.objects.filter(
            id=payload.get("sid"),
            subject_type=AuthSession.SubjectType.ADMIN,
            subject_id=payload.get("sub"),
            is_revoked=False,
            expires_at__gt=timezone.now(),
        ).first()
        if not session:
            raise AuthenticationFailed("نشست مدیریت معتبر نیست یا لغو شده است.")

        admin = AdminUser.objects.filter(id=payload.get("sub"), is_active=True).first()
        if not admin:
            raise AuthenticationFailed("حساب مدیریت یافت نشد یا غیرفعال است.")

        return (_AuthenticatedPrincipalWrapper(admin, "admin", str(session.id)), payload)
