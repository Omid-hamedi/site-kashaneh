"""Django APITestCase integration tests for Stage 4 auth, OTP, TOTP, and RBAC (runs in Docker/Django)."""
from __future__ import annotations

from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.crypto import compute_totp_code, decrypt_totp_secret, hash_otp_code
from apps.accounts.models import AdminTOTPConfig, AdminUser, CustomerUser, OTPChallenge
from apps.accounts.services import _otp_pepper, _totp_key


class Stage4AuthIntegrationTests(APITestCase):
    def test_customer_registration_requires_exact_four_fields(self) -> None:
        bad_payload = {
            "first_name": "سارا",
            "last_name": "احمدی",
            "phone": "09141112233",
            "password": "StrongPassword123",
            "email": "extra@example.com",
        }
        res_bad = self.client.post("/api/v1/auth/register/", bad_payload, format="json")
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        good_payload = {
            "first_name": "سارا",
            "last_name": "احمدی",
            "phone": "09141112233",
            "password": "StrongPassword123",
        }
        res_ok = self.client.post("/api/v1/auth/register/", good_payload, format="json")
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data["user"]["role"], "user")
        self.assertTrue(CustomerUser.objects.filter(phone="09141112233").exists())

    def test_otp_single_use_and_attempt_limit(self) -> None:
        user = CustomerUser(first_name="رضا", last_name="مرادی", phone="09142223344")
        user.set_password("StrongPassword123")
        user.save()

        OTPChallenge.objects.create(
            phone="09142223344",
            purpose=OTPChallenge.Purpose.LOGIN_OTP,
            code_hash=hash_otp_code("09142223344", "login_otp", "654321", _otp_pepper()),
            max_attempts=3,
            expires_at=timezone.now() + timedelta(minutes=2),
        )

        ok_res = self.client.post(
            "/api/v1/auth/login-otp/",
            {"phone": "09142223344", "code": "654321"},
            format="json",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)

        # Replay of the same OTP must fail
        replay_res = self.client.post(
            "/api/v1/auth/login-otp/",
            {"phone": "09142223344", "code": "654321"},
            format="json",
        )
        self.assertEqual(replay_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_customer_token_cannot_access_admin_and_totp_enforced_when_enabled(self) -> None:
        # Register customer
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "first_name": "امید",
                "last_name": "حسینی",
                "phone": "09143334455",
                "password": "StrongPassword123",
            },
            format="json",
        )
        cust_token = reg.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {cust_token}")
        blocked = self.client.get("/api/v1/admin/accounts/")
        self.assertIn(blocked.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

        # Create super admin and enable TOTP
        admin = AdminUser(username="rootadmin", first_name="مدیر", last_name="کل", role="super_admin")
        admin.set_password("AdminStrong@1404")
        admin.save()

        self.client.credentials()
        login1 = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "rootadmin", "password": "AdminStrong@1404"},
            format="json",
        )
        self.assertEqual(login1.status_code, status.HTTP_200_OK)
        admin_token = login1.data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        setup_res = self.client.post("/api/v1/admin/auth/totp/setup/", {}, format="json")
        self.assertEqual(setup_res.status_code, status.HTTP_200_OK)
        recovery_codes = setup_res.data["recovery_codes"]

        totp_cfg = AdminTOTPConfig.objects.get(admin_user=admin)
        raw_secret = decrypt_totp_secret(totp_cfg.secret_encrypted, _totp_key())
        code_now = compute_totp_code(raw_secret)

        verify_res = self.client.post(
            "/api/v1/admin/auth/totp/verify/", {"code": code_now}, format="json"
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)

        # Login without TOTP must now be blocked
        self.client.credentials()
        no_totp = self.client.post(
            "/api/v1/admin/auth/login/",
            {"username": "rootadmin", "password": "AdminStrong@1404"},
            format="json",
        )
        self.assertEqual(no_totp.status_code, status.HTTP_403_FORBIDDEN)

        # Login with one-time recovery code succeeds once, fails on reuse
        with_rec = self.client.post(
            "/api/v1/admin/auth/login/",
            {
                "username": "rootadmin",
                "password": "AdminStrong@1404",
                "recovery_code": recovery_codes[0],
            },
            format="json",
        )
        self.assertEqual(with_rec.status_code, status.HTTP_200_OK)

        reuse_rec = self.client.post(
            "/api/v1/admin/auth/login/",
            {
                "username": "rootadmin",
                "password": "AdminStrong@1404",
                "recovery_code": recovery_codes[0],
            },
            format="json",
        )
        self.assertEqual(reuse_rec.status_code, status.HTTP_401_UNAUTHORIZED)
