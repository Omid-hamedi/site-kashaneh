"""Pluggable central SMS gateway adapter without hardcoded providers or secrets."""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from dataclasses import dataclass

from config.central_config import SmsConfig, load_central_config
from config.env import is_placeholder_value

from .crypto import mask_phone_number

logger = logging.getLogger("kashaneh.sms")


@dataclass(frozen=True)
class SmsDeliveryResult:
    delivered: bool
    provider: str
    detail: str


class BaseSmsProvider:
    def send_otp(self, phone: str, code: str, purpose: str) -> SmsDeliveryResult:
        raise NotImplementedError


class ConsoleSmsProvider(BaseSmsProvider):
    """Development/testing adapter. Logs masked phone only and NEVER logs raw OTP codes."""

    def send_otp(self, phone: str, code: str, purpose: str) -> SmsDeliveryResult:
        masked = mask_phone_number(phone)
        logger.info("OTP dispatch simulated in console mode for phone=%s purpose=%s", masked, purpose)
        return SmsDeliveryResult(
            delivered=True,
            provider="console",
            detail="ارسال آزمایشی در حالت توسعه (بدون ثبت کد در لاگ)",
        )


class WebhookSmsProvider(BaseSmsProvider):
    """HTTP JSON adapter configured strictly via central SMS_* environment variables."""

    def __init__(self, sms_config: SmsConfig) -> None:
        self.cfg = sms_config

    def send_otp(self, phone: str, code: str, purpose: str) -> SmsDeliveryResult:
        if (
            not self.cfg.api_url
            or is_placeholder_value(self.cfg.api_url)
            or is_placeholder_value(self.cfg.api_key)
        ):
            logger.error("SMS gateway requested but central SMS credentials are placeholders.")
            return SmsDeliveryResult(
                delivered=False,
                provider=self.cfg.provider,
                detail="تنظیمات درگاه پیامک در پیکربندی مرکزی کامل نشده است.",
            )

        payload = json.dumps(
            {
                "recipient": phone,
                "sender": self.cfg.sender_number,
                "template_id": self.cfg.otp_template_id,
                "tokens": {"code": code},
                "purpose": purpose,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            self.cfg.api_url,
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.cfg.api_key}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:  # noqa: S310
                if 200 <= resp.status < 300:
                    return SmsDeliveryResult(
                        delivered=True,
                        provider=self.cfg.provider,
                        detail="پیامک تایید با موفقیت به درگاه تحویل داده شد.",
                    )
                return SmsDeliveryResult(
                    delivered=False,
                    provider=self.cfg.provider,
                    detail=f"خطای پاسخ درگاه پیامک (کد {resp.status}).",
                )
        except urllib.error.URLError:
            logger.warning("SMS gateway unreachable for phone=%s", mask_phone_number(phone))
            return SmsDeliveryResult(
                delivered=False,
                provider=self.cfg.provider,
                detail="ارتباط با درگاه پیامک برقرار نشد.",
            )


def get_sms_provider() -> BaseSmsProvider:
    cfg = load_central_config().sms
    if cfg.provider.lower() == "console":
        return ConsoleSmsProvider()
    return WebhookSmsProvider(cfg)
