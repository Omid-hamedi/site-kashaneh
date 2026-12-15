"""Dedicated SMS.ir v1 API client with X-API-KEY auth, Persian error codes, and delivery state mapping."""
from __future__ import annotations

import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

from config.env import env_str, is_placeholder_value

from .crypto import mask_phone_number

logger = logging.getLogger("kashaneh.sms")

SMSIR_API_BASE = "https://api.sms.ir/v1"

SMSIR_ERROR_MAP: dict[int, str] = {
    0: "خطای نامشخص در درگاه SMS.ir رخ داده است.",
    1: "عملیات با موفقیت انجام شد.",
    10: "کلید وب سرویس (X-API-KEY) درگاه پیامک نامعتبر است.",
    11: "کلید وب سرویس درگاه پیامک غیرفعال شده است.",
    12: "کلید وب سرویس فقط از IP های مجاز در پنل SMS.ir قابل استفاده است.",
    13: "حساب کاربری SMS.ir مسدود یا غیرفعال است.",
    14: "اعتبار پیامکی حساب کافی نیست. لطفا اعتبار حساب را شارژ کنید.",
    15: "سرویس پیامک در حال بروزرسانی است؛ لطفا کمی بعد تلاش کنید.",
    16: "درخواست نامعتبر است یا دسترسی به این متد وجود ندارد.",
    20: "تعداد درخواست های ارسالی بیش از سقف مجاز درگاه SMS.ir است.",
    101: "شماره خط ارسال کننده نامعتبر است.",
    102: "شماره خط با حساب کاربری مطابقت ندارد.",
    103: "متن پیامک یا قالب خالی است.",
    104: "متن پیامک بیش از حد مجاز طولانی است.",
    105: "تعداد گیرندگان بیش از سقف مجاز است.",
    106: "آرایه گیرندگان خالی است.",
    107: "فهرست گیرندگان معتبر نیست.",
    108: "قالب انتخاب شده یافت نشد یا شماره موبایل گیرنده نامعتبر است.",
    109: "فرمت زمان ارسال زمان بندی شده معتبر نیست.",
    110: "شناسه قالب (Template ID) نامعتبر است یا تعداد پارامترها مطابقت ندارد.",
    111: "خطای احراز هویت در ارسال با الگو رخ داد.",
    112: "قالب انتخابی برای این حساب تایید نشده یا فعال نیست.",
    113: "قالب انتخابی از نوع اعتبارسنجی (Verify) نیست یا پارامتر آن نادرست است.",
    114: "مقدار پارامتر پیامک بیش از حد مجاز یا نامعتبر است.",
    115: "شماره موبایل در لیست سیاه مخابرات یا نامعتبر است.",
    116: "نام پارامتر ارسالی با نام تعریف شده در قالب مطابقت ندارد.",
    117: "محتوای پیامک توسط فیلتر درگاه تایید نشد.",
    118: "تعداد پیامک های ارسالی بیش از سقف مجاز است.",
    119: "دسترسی استفاده از این قالب غیرفعال است.",
    120: "مقدار پارامتر ارسال پیامک خالی است.",
    121: "فرمت شماره موبایل گیرنده صحیح نیست.",
    122: "حساب کاربری در حالت سندباکس محدود شده است.",
    123: "خط اختصاصی انتخاب شده غیرفعال است.",
    124: "کد تایید بیش از سقف مجاز برای این شماره ارسال شده است.",
    125: "حساب کاربری نیاز به احراز هویت یا تکمیل مدارک در پنل SMS.ir دارد.",
}

SMSIR_DELIVERY_STATE_MAP: dict[int | None, str] = {
    None: "نامشخص / در صف بررسی",
    1: "رسیده به گوشی",
    2: "نرسیده به گوشی",
    3: "پردازش در مخابرات",
    4: "نرسیده به مخابرات",
    5: "رسیده به اپراتور",
    6: "ناموفق",
    7: "لیست سیاه مخابرات",
    8: "نامشخص / منقضی",
}

SMSIR_TEMPLATE_STATUS_LABELS: dict[int, str] = {
    1: "تایید شده (در انتظار / غیرقابل ویرایش)",
    2: "تایید شده و آماده ارسال OTP",
    3: "رد شده",
}


class SmsIrError(RuntimeError):
    """Raised when SMS.ir API returns an error or invalid payload."""

    def __init__(self, message: str, *, status_code: int | None = None, http_status: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.http_status = http_status


@dataclass(frozen=True)
class SmsIrSendVerifyResult:
    ok: bool
    message_id: str
    gateway_status_code: int
    message: str


def map_smsir_error(status_code: int | None, fallback_message: str = "") -> str:
    if status_code is not None and status_code in SMSIR_ERROR_MAP:
        return SMSIR_ERROR_MAP[status_code]
    clean = (fallback_message or "").strip()
    if clean and re.search(r"[\u0600-\u06FF]", clean):
        return clean
    if status_code is not None:
        return f"خطای درگاه SMS.ir (کد {status_code})."
    return "ارتباط با درگاه پیامک SMS.ir با خطا مواجه شد."


def map_smsir_delivery_state(delivery_state: int | None) -> str:
    if delivery_state is None:
        return SMSIR_DELIVERY_STATE_MAP[None]
    return SMSIR_DELIVERY_STATE_MAP.get(delivery_state, f"وضعیت {delivery_state}")


def mask_smsir_api_key(raw: str) -> str:
    clean = (raw or "").strip()
    if not clean or is_placeholder_value(clean):
        return ""
    if len(clean) <= 8:
        return "*" * len(clean)
    return f"{clean[:4]}****{clean[-4:]}"


def extract_template_parameter_names(content: str) -> list[str]:
    found = re.findall(r"#([A-Za-z0-9_]+)#", content or "")
    seen: list[str] = []
    for item in found:
        if item not in seen:
            seen.append(item)
    return seen


def validate_smsir_base_url(raw_url: str | None = None) -> str:
    candidate = (raw_url or env_str("SMSIR_API_BASE_URL", SMSIR_API_BASE) or SMSIR_API_BASE).strip()
    parsed = urllib.parse.urlparse(candidate)
    if parsed.scheme != "https" or not parsed.netloc:
        raise SmsIrError("آدرس سرویس SMS.ir باید با پروتکل امن HTTPS تنظیم شود.")
    return candidate.rstrip("/")


class SmsIrClient:
    """Strict HTTPS client for SMS.ir REST API v1 using X-API-KEY header."""

    def __init__(self, *, api_key: str, base_url: str | None = None, timeout: int = 10) -> None:
        clean_key = (api_key or "").strip()
        if not clean_key or is_placeholder_value(clean_key):
            raise SmsIrError("کلید وب سرویس (X-API-KEY) برای درگاه SMS.ir تنظیم نشده است.")
        self.api_key = clean_key
        self.base_url = validate_smsir_base_url(base_url)
        self.timeout = timeout

    def _request(self, method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        data_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            url,
            data=data_bytes,
            method=method.upper(),
            headers={
                "X-API-KEY": self.api_key,
                "Accept": "application/json",
                "Content-Type": "application/json",
                "User-Agent": "KashanehRealEstateServer/1.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:  # noqa: S310
                raw = resp.read().decode("utf-8", errors="replace")
                http_code = int(getattr(resp, "status", 200))
                payload = json.loads(raw) if raw else {}
                if not isinstance(payload, dict):
                    raise SmsIrError("ساختار پاسخ دریافتی از SMS.ir معتبر نیست.", http_status=http_code)
                gw_status = payload.get("status")
                try:
                    gw_code = int(gw_status) if gw_status is not None else (1 if 200 <= http_code < 300 else 0)
                except (TypeError, ValueError):
                    gw_code = 0
                if not (200 <= http_code < 300) or gw_code != 1:
                    raise SmsIrError(
                        map_smsir_error(gw_code, str(payload.get("message") or "")),
                        status_code=gw_code,
                        http_status=http_code,
                    )
                return payload
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            gw_code: int | None = None
            err_msg = ""
            try:
                parsed = json.loads(err_body) if err_body else {}
                if isinstance(parsed, dict):
                    if parsed.get("status") is not None:
                        gw_code = int(parsed["status"])
                    err_msg = str(parsed.get("message") or "")
            except Exception:
                pass
            if gw_code is None and exc.code in {401, 403}:
                gw_code = 10
            elif gw_code is None and exc.code == 429:
                gw_code = 20
            raise SmsIrError(
                map_smsir_error(gw_code, err_msg),
                status_code=gw_code,
                http_status=int(exc.code),
            ) from exc
        except urllib.error.URLError as exc:
            raise SmsIrError("امکان برقراری ارتباط با سرورهای SMS.ir وجود ندارد.") from exc
        except json.JSONDecodeError as exc:
            raise SmsIrError("پاسخ دریافتی از SMS.ir قابل پردازش نیست.") from exc

    def get_credit(self) -> float:
        payload = self._request("GET", "/credit")
        try:
            return float(payload.get("data") or 0)
        except (TypeError, ValueError):
            return 0.0

    def get_lines(self) -> list[str]:
        payload = self._request("GET", "/line")
        raw = payload.get("data")
        if not isinstance(raw, list):
            return []
        lines: list[str] = []
        for item in raw:
            val = str(item.get("lineNumber") or item.get("number") or "") if isinstance(item, dict) else str(item or "")
            clean = val.strip()
            if clean and clean not in lines:
                lines.append(clean)
        return lines

    def list_templates(self) -> list[dict[str, Any]]:
        payload = self._request("GET", "/templates")
        raw = payload.get("data")
        if not isinstance(raw, list):
            return []
        return [normalize_smsir_template(item) for item in raw if isinstance(item, dict)]

    def get_template(self, template_id: int) -> dict[str, Any]:
        payload = self._request("GET", f"/templates/{int(template_id)}")
        data = payload.get("data")
        if not isinstance(data, dict):
            raise SmsIrError("قالب پیامک یافت نشد.")
        return normalize_smsir_template(data)

    def create_template(self, *, name: str, content: str) -> dict[str, Any]:
        payload = self._request(
            "POST",
            "/templates",
            {"name": name.strip(), "content": content.strip()},
        )
        data = payload.get("data")
        return normalize_smsir_template(data if isinstance(data, dict) else {})

    def update_template(self, template_id: int, *, name: str, content: str) -> dict[str, Any]:
        payload = self._request(
            "PUT",
            f"/templates/{int(template_id)}",
            {"name": name.strip(), "content": content.strip()},
        )
        data = payload.get("data")
        return normalize_smsir_template(data if isinstance(data, dict) else {"id": template_id, "name": name, "content": content})

    def delete_template(self, template_id: int) -> bool:
        self._request("DELETE", f"/templates/{int(template_id)}")
        return True

    def send_verify(
        self,
        *,
        mobile: str,
        template_id: int,
        parameter_name: str,
        value: str,
    ) -> SmsIrSendVerifyResult:
        # Strict SMS.ir /v1/send/verify contract: mobile, templateId, parameters=[{name,value}] only
        payload = self._request(
            "POST",
            "/send/verify",
            {
                "mobile": mobile,
                "templateId": int(template_id),
                "parameters": [
                    {
                        "name": (parameter_name or "Code").strip(),
                        "value": str(value),
                    }
                ],
            },
        )
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        message_id = str(data.get("messageId") or "").strip()
        logger.info("SMS.ir verify dispatched to phone=%s template_id=%s message_id=%s", mask_phone_number(mobile), template_id, message_id or "-")
        return SmsIrSendVerifyResult(
            ok=True,
            message_id=message_id,
            gateway_status_code=int(payload.get("status") or 1),
            message="پیامک کد تایید با موفقیت به درگاه SMS.ir تحویل شد.",
        )

    def get_message_report(self, message_id: str) -> dict[str, Any]:
        clean_id = urllib.parse.quote(str(message_id).strip(), safe="")
        payload = self._request("GET", f"/send/{clean_id}")
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        raw_state = data.get("deliveryState")
        try:
            delivery_state = int(raw_state) if raw_state is not None else None
        except (TypeError, ValueError):
            delivery_state = None
        return {
            "messageId": str(data.get("messageId") or message_id),
            "deliveryState": delivery_state,
            "deliveryLabel": map_smsir_delivery_state(delivery_state),
            "cost": data.get("cost"),
            "deliveryDateTime": data.get("deliveryDateTime"),
        }


def normalize_smsir_template(raw: dict[str, Any]) -> dict[str, Any]:
    raw_id = raw.get("templateId") or raw.get("id") or 0
    try:
        tpl_id = int(raw_id)
    except (TypeError, ValueError):
        tpl_id = 0
    content = str(raw.get("content") or raw.get("template") or "").strip()
    params = extract_template_parameter_names(content)
    try:
        status_code = int(raw.get("status") or 2)
    except (TypeError, ValueError):
        status_code = 2
    try:
        type_code = int(raw.get("type") or raw.get("templateType") or 1)
    except (TypeError, ValueError):
        type_code = 1
    return {
        "id": tpl_id,
        "templateId": tpl_id,
        "name": str(raw.get("name") or raw.get("title") or f"قالب {tpl_id}").strip(),
        "content": content,
        "parameterName": str(raw.get("parameterName") or (params[0] if params else "Code")),
        "parameters": params,
        "type": type_code,
        "typeLabel": "اعتبارسنجی (OTP)" if type_code == 1 else "غیراعتبارسنجی",
        "status": status_code,
        "statusLabel": SMSIR_TEMPLATE_STATUS_LABELS.get(status_code, f"وضعیت {status_code}"),
        "editable": status_code != 1,
        "selectableForOtp": status_code == 2 and type_code == 1,
        "isActive": bool(raw.get("isActive", True)),
    }
