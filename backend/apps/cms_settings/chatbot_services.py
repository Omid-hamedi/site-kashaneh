"""Server-side AI Chatbot orchestration, rate limiting, and outbound proxy client."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from datetime import timedelta

from typing import Any, Callable

from django.conf import settings as django_settings
from django.utils import timezone

from apps.core.constants import DEFAULT_PROVINCE
from apps.properties.models import Property
from config.central_config import load_central_config
from .ad_templates_services import serialize_chatbot_ad_draft
from .chatbot_ad_tools import (
    CHATBOT_AD_TOOL_DECLARATIONS,
    build_django_chatbot_ad_prompt_section,
    execute_django_chatbot_ad_tool,
)

from .chatbot_validators import (
    ChatbotValidationError,
    decrypt_chatbot_api_key,
    encrypt_chatbot_api_key,
    mask_chatbot_api_key,
    normalize_chat_completions_url,
    sanitize_provider_error,
    validate_chatbot_api_base_url,
    verify_resolved_host_not_private,
)
from .models import (
    ChatbotConversation,
    ChatbotMessage,
    ChatbotSettings,
    ChatbotSuggestedQuestion,
    ChatbotUsageLog,
)


def _get_encryption_key() -> str:
    return getattr(django_settings, "TOTP_ENCRYPTION_KEY", "") or django_settings.SECRET_KEY


def get_or_init_chatbot_settings() -> ChatbotSettings:
    obj, created = ChatbotSettings.objects.get_or_create(singleton_key="default")
    if created:
        cfg = load_central_config().chatbot
        obj.enabled = cfg.enabled
        obj.provider = cfg.provider or "openai"
        if cfg.api_base_url:
            obj.api_base_url = cfg.api_base_url
        if cfg.model_name:
            obj.model_name = cfg.model_name
        if cfg.api_key:
            obj.api_key_encrypted = encrypt_chatbot_api_key(cfg.api_key, _get_encryption_key())
        obj.save()
    return obj


def resolve_chatbot_api_key(cfg: ChatbotSettings) -> str:
    if cfg.api_key_encrypted:
        try:
            decrypted = decrypt_chatbot_api_key(cfg.api_key_encrypted, _get_encryption_key())
            if decrypted:
                return decrypted
        except Exception:
            pass
    import os

    env_key = load_central_config().chatbot.api_key.strip() or os.environ.get("GEMINI_API_KEY", "").strip()
    return env_key


DEFAULT_AD_PROMPT_STRUCTURE = [
    "عنوان جذاب و معرفی کوتاه ملک",
    "کد ملک، نوع معامله و محدوده جغرافیایی",
    "متراژ، تعداد اتاق و مشخصات فنی",
    "شرایط قیمت یا رهن و اجاره",
    "امکانات و مزایای شاخص",
    "فراخوان تماس با دفتر املاک کاشانه",
]

DEFAULT_DIVAR_PROMPT_MASTER = (
    "متن آگهی ملک را با رعایت استانداردهای انتشار آگهی در پلتفرم دیوار بازنویسی کن: "
    "عنوان کوتاه، شفاف و دقیق (شامل نوع ملک، متراژ و محله)، متن بدنه خلاصه و ساختارمند بدون لینک کانال یا ربات، "
    "و حفظ دقیق تمام اعداد، قیمت، متراژ، طبقه، کد ملک و شرایط معامله بدون تغییر یا حذف."
)


def serialize_chatbot_admin_settings(cfg: ChatbotSettings) -> dict[str, object]:
    raw_key = resolve_chatbot_api_key(cfg)
    structure = cfg.ad_prompt_structure if isinstance(cfg.ad_prompt_structure, list) and cfg.ad_prompt_structure else list(DEFAULT_AD_PROMPT_STRUCTURE)
    return {
        "enabled": cfg.enabled,
        "provider": cfg.provider,
        "api_base_url": cfg.api_base_url,
        "has_api_key": bool(raw_key),
        "api_key_masked": mask_chatbot_api_key(raw_key),
        "model_name": cfg.model_name,
        "max_tokens": cfg.max_tokens,
        "rate_limit_per_minute": cfg.rate_limit_per_minute,
        "rate_limit_per_day": cfg.rate_limit_per_day,
        "welcome_message": cfg.welcome_message,
        "system_prompt": cfg.system_prompt,
        "ad_prompt_master": cfg.ad_prompt_master,
        "ad_prompt_emoji_level": cfg.ad_prompt_emoji_level or "balanced",
        "ad_prompt_paragraph_style": cfg.ad_prompt_paragraph_style or "balanced",
        "ad_prompt_tone_style": cfg.ad_prompt_tone_style or "formal",
        "ad_prompt_structure": structure,
        "divar_prompt_master": getattr(cfg, "divar_prompt_master", "") or DEFAULT_DIVAR_PROMPT_MASTER,
        "last_connection_status": cfg.last_connection_status,
        "last_tested_at": cfg.last_tested_at.isoformat() if cfg.last_tested_at else None,
        "last_error_message": cfg.last_error_message,
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


def serialize_chatbot_public_config(cfg: ChatbotSettings) -> dict[str, object]:
    has_key = bool(resolve_chatbot_api_key(cfg))
    is_configured = bool(cfg.api_base_url.strip() and cfg.model_name.strip() and has_key)
    return {
        "enabled": bool(cfg.enabled),
        "is_configured": is_configured,
        "available": bool(cfg.enabled and is_configured),
        "provider": cfg.provider,
        "model_name": cfg.model_name,
        "welcome_message": cfg.welcome_message,
        "max_tokens": cfg.max_tokens,
        "rate_limit_per_minute": cfg.rate_limit_per_minute,
        "rate_limit_per_day": cfg.rate_limit_per_day,
    }


def _build_kashaneh_system_prompt(base_prompt: str) -> str:
    guardrail = (
        base_prompt.strip()
        or "شما دستیار هوشمند رسمی سامانه املاک کاشانه هستید و فقط در حوزه املاک و راهنمای سایت کاشانه به زبان فارسی پاسخ می دهید."
    )
    rules = (
        "قوانین دامنه موضوعی:\n"
        "۱. فقط درباره املاک، مسکن، خرید، فروش، پیش خرید، رهن، اجاره، مشارکت، اسناد ملکی، کمیسیون و امکانات سایت کاشانه پاسخ دهید.\n"
        "۲. به احوالپرسی پاسخ کوتاه، محترمانه و دعوت به سوال ملکی بدهید.\n"
        "۳. سوالات خارج از حوزه املاک را مودبانه رد کنید.\n"
        "۴. هرگز کد ملک یا قیمت ساختگی ارائه ندهید."
    )
    active_props = (
        Property.objects.filter(
            status=Property.Status.ACTIVE,
            is_deleted=False,
            city__province__name=DEFAULT_PROVINCE,
            city__is_active=True,
        )
        .select_related("category", "city", "district")
        .order_by("-is_featured", "-created_at")[:25]
    )
    if active_props:
        lines = []
        for p in active_props:
            price_str = (
                f"رهن {p.deposit:,} | اجاره {p.monthly_rent:,}"
                if p.deal_type in ("rent", "mortgage")
                else f"قیمت {p.price:,} تومان"
            )
            district_name = p.district.name if p.district else ""
            lines.append(
                f"- کد {p.code}: {p.title} ({p.category.title_fa} | {p.deal_type} | {p.city.name} {district_name} | {price_str})"
            )
        inventory_block = "فهرست املاک فعال فعلی در پایگاه داده کاشانه:\n" + "\n".join(lines)
    else:
        inventory_block = "برای مشاهده فهرست به روز آگهی ها، کاربر را به صفحه /properties راهنمایی کنید."

    return f"{guardrail}\n\n{rules}\n\n{inventory_block}"


def _call_gemini_generate_content(
    *,
    api_base_url: str,
    api_key: str,
    model_name: str,
    system_prompt: str,
    history_messages: list[dict[str, str]],
    user_message: str,
    max_tokens: int,
    timeout_seconds: int = 20,
    tools: list[dict[str, Any]] | None = None,
    tool_executor: Callable[[str, dict[str, Any]], tuple[dict[str, Any], Any]] | None = None,
) -> tuple[str, int, int, Any]:
    base = (api_base_url or "https://generativelanguage.googleapis.com/v1beta").strip().rstrip("/")
    validate_chatbot_api_base_url(base, required=True)
    endpoint = f"{base}/models/{model_name}:generateContent"
    verify_resolved_host_not_private(endpoint)

    contents: list[dict[str, Any]] = [
        {
            "role": "model" if msg["role"] == "assistant" else "user",
            "parts": [{"text": msg["content"]}],
        }
        for msg in history_messages
    ]
    contents.append({"role": "user", "parts": [{"text": user_message}]})

    total_tokens = 0
    total_latency_ms = 0
    produced_draft = None

    for _round in range(5):
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "maxOutputTokens": max_tokens,
                "temperature": 0.35,
            },
        }
        if tools:
            payload["tools"] = [{"functionDeclarations": tools}]

        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
                "Accept": "application/json",
                "User-Agent": "KashanehRealEstateBot/1.0",
            },
        )

        started = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                total_latency_ms += max(1, int((time.monotonic() - started) * 1000))
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                err_body = exc.read().decode("utf-8", errors="replace")
                parsed_err = json.loads(err_body)
                detail = str(parsed_err.get("error", {}).get("message") or err_body)
            except Exception:
                detail = str(exc)
            safe_detail = sanitize_provider_error(detail, api_key)
            raise RuntimeError(f"خطای سرویس جمینای (کد {exc.code}): {safe_detail}") from exc
        except Exception as exc:
            safe_detail = sanitize_provider_error(str(exc), api_key)
            raise RuntimeError(f"خطا در ارتباط با سرویس جمینای: {safe_detail}") from exc

        data = json.loads(raw)
        total_tokens += int((data.get("usageMetadata") or {}).get("totalTokenCount") or 0)
        candidates = data.get("candidates") or []
        parts = ((candidates[0] if candidates else {}).get("content") or {}).get("parts") or []
        func_calls = [p["functionCall"] for p in parts if isinstance(p, dict) and isinstance(p.get("functionCall"), dict)]

        if func_calls and tool_executor is not None:
            contents.append({"role": "model", "parts": parts})
            response_parts: list[dict[str, Any]] = []
            for fc in func_calls:
                fname = str(fc.get("name") or "")
                fargs = fc.get("args") if isinstance(fc.get("args"), dict) else {}
                tool_res, draft_obj = tool_executor(fname, fargs)
                if draft_obj is not None:
                    produced_draft = draft_obj
                response_parts.append({"functionResponse": {"name": fname, "response": tool_res}})
            contents.append({"role": "user", "parts": response_parts})
            continue

        content = "".join(str(p.get("text") or "") for p in parts if isinstance(p, dict)).strip()
        if not content:
            raise RuntimeError("پاسخ خالی از سرویس جمینای دریافت شد.")
        return content, total_tokens, max(1, total_latency_ms), produced_draft

    raise RuntimeError("تعداد مراحل اجرای ابزار چت بات از حد مجاز فراتر رفت.")


def _call_openai_compatible_chat(
    *,
    api_base_url: str,
    api_key: str,
    model_name: str,
    messages: list[dict[str, Any]],
    max_tokens: int,
    timeout_seconds: int = 20,
    tools: list[dict[str, Any]] | None = None,
    tool_executor: Callable[[str, dict[str, Any]], tuple[dict[str, Any], Any]] | None = None,
) -> tuple[str, int, int, Any]:
    """Execute outbound HTTPS chat completions call; returns (reply_text, tokens_used, latency_ms, draft)."""
    validated_base = validate_chatbot_api_base_url(api_base_url, required=True)
    endpoint = normalize_chat_completions_url(validated_base)
    verify_resolved_host_not_private(endpoint)

    convo_msgs = list(messages)
    total_tokens = 0
    total_latency_ms = 0
    produced_draft = None

    for _round in range(5):
        payload: dict[str, Any] = {
            "model": model_name,
            "messages": convo_msgs,
            "max_tokens": max_tokens,
            "temperature": 0.4,
        }
        if tools:
            payload["tools"] = [
                {"type": "function", "function": t} for t in tools
            ]
        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "Accept": "application/json",
                "User-Agent": "KashanehRealEstateBot/1.0",
            },
        )

        started = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                total_latency_ms += max(1, int((time.monotonic() - started) * 1000))
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                err_body = exc.read().decode("utf-8", errors="replace")
                parsed_err = json.loads(err_body)
                detail = str(parsed_err.get("error", {}).get("message") or parsed_err.get("detail") or err_body)
            except Exception:
                detail = str(exc)
            safe_detail = sanitize_provider_error(detail, api_key)
            raise RuntimeError(f"خطای سرویس هوش مصنوعی (کد {exc.code}): {safe_detail}") from exc
        except urllib.error.URLError as exc:
            safe_detail = sanitize_provider_error(str(exc.reason), api_key)
            raise RuntimeError(f"عدم امکان برقراری ارتباط با سرویس هوش مصنوعی: {safe_detail}") from exc
        except Exception as exc:
            safe_detail = sanitize_provider_error(str(exc), api_key)
            raise RuntimeError(f"خطا در دریافت پاسخ از سرویس هوش مصنوعی: {safe_detail}") from exc

        try:
            data = json.loads(raw)
            choices = data.get("choices") or []
            first = choices[0] if choices else {}
            message_obj = first.get("message") or {}
            usage = data.get("usage") or {}
            total_tokens += int(usage.get("total_tokens") or 0)
        except Exception as exc:
            raise RuntimeError("فرمت پاسخ دریافتی از سرویس هوش مصنوعی قابل پردازش نیست.") from exc

        tool_calls = message_obj.get("tool_calls") or []
        if tool_calls and tool_executor is not None:
            convo_msgs.append(message_obj)
            for tc in tool_calls:
                fn_obj = tc.get("function") or {}
                fname = str(fn_obj.get("name") or "")
                raw_args = fn_obj.get("arguments") or "{}"
                try:
                    parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
                except Exception:
                    parsed_args = {}
                tool_res, draft_obj = tool_executor(fname, parsed_args)
                if draft_obj is not None:
                    produced_draft = draft_obj
                convo_msgs.append(
                    {
                        "role": "tool",
                        "tool_call_id": str(tc.get("id") or fname),
                        "content": json.dumps(tool_res, ensure_ascii=False),
                    }
                )
            continue

        content = str(message_obj.get("content") or "").strip()
        if not content:
            raise RuntimeError("پاسخ خالی از سرویس هوش مصنوعی دریافت شد.")
        return content, total_tokens, max(1, total_latency_ms), produced_draft

    raise RuntimeError("تعداد مراحل اجرای ابزار چت بات از حد مجاز فراتر رفت.")


def _dispatch_provider_call(
    *,
    provider: str,
    api_base_url: str,
    api_key: str,
    model_name: str,
    system_prompt: str,
    history_messages: list[dict[str, str]],
    user_message: str,
    max_tokens: int,
    timeout_seconds: int,
    tools: list[dict[str, Any]] | None = None,
    tool_executor: Callable[[str, dict[str, Any]], tuple[dict[str, Any], Any]] | None = None,
) -> tuple[str, int, int, Any]:
    if provider == "gemini":
        return _call_gemini_generate_content(
            api_base_url=api_base_url,
            api_key=api_key,
            model_name=model_name,
            system_prompt=system_prompt,
            history_messages=history_messages,
            user_message=user_message,
            max_tokens=max_tokens,
            timeout_seconds=timeout_seconds,
            tools=tools,
            tool_executor=tool_executor,
        )
    messages = [{"role": "system", "content": system_prompt}, *history_messages, {"role": "user", "content": user_message}]
    return _call_openai_compatible_chat(
        api_base_url=api_base_url,
        api_key=api_key,
        model_name=model_name,
        messages=messages,
        max_tokens=max_tokens,
        timeout_seconds=timeout_seconds,
        tools=tools,
        tool_executor=tool_executor,
    )


def test_chatbot_connection(
    cfg: ChatbotSettings,
    *,
    actor_label: str,
    override_api_base_url: str | None = None,
    override_api_key: str | None = None,
    override_model_name: str | None = None,
) -> dict[str, object]:
    base_url = (override_api_base_url if override_api_base_url is not None else cfg.api_base_url).strip()
    api_key = (override_api_key.strip() if override_api_key and override_api_key.strip() else resolve_chatbot_api_key(cfg))
    model_name = (override_model_name if override_model_name is not None else cfg.model_name).strip()

    if not api_key:
        raise ChatbotValidationError("api_key", "کلید API هوش مصنوعی ثبت نشده است.")
    if not model_name:
        raise ChatbotValidationError("model_name", "نام مدل هوش مصنوعی ثبت نشده است.")

    timeout_s = load_central_config().chatbot.timeout_seconds
    now = timezone.now()
    try:
        reply, tokens, latency_ms, _draft = _dispatch_provider_call(
            provider=cfg.provider,
            api_base_url=base_url,
            api_key=api_key,
            model_name=model_name,
            system_prompt="You are a health check assistant. Reply briefly in Persian.",
            history_messages=[],
            user_message="سلام، این یک پیام آزمایشی برای بررسی اتصال چت بات کاشانه است.",
            max_tokens=80,
            timeout_seconds=timeout_s,
        )
        cfg.last_connection_status = ChatbotSettings.ConnectionStatus.CONNECTED
        cfg.last_tested_at = now
        cfg.last_error_message = ""
        cfg.save(update_fields=["last_connection_status", "last_tested_at", "last_error_message", "updated_at"])

        ChatbotUsageLog.objects.create(
            user_scope="admin",
            user_label=actor_label,
            event_type=ChatbotUsageLog.EventType.TEST_CONNECTION,
            provider=cfg.provider,
            model_name=model_name,
            status=ChatbotUsageLog.Status.SUCCESS,
            latency_ms=latency_ms,
            tokens_used=tokens,
        )
        return {
            "ok": True,
            "status": cfg.last_connection_status,
            "latency_ms": latency_ms,
            "tokens_used": tokens,
            "sample_reply": reply[:200],
            "tested_at": now.isoformat(),
        }
    except (ChatbotValidationError, RuntimeError) as exc:
        err_text = sanitize_provider_error(str(exc), api_key)
        cfg.last_connection_status = ChatbotSettings.ConnectionStatus.ERROR
        cfg.last_tested_at = now
        cfg.last_error_message = err_text
        cfg.save(update_fields=["last_connection_status", "last_tested_at", "last_error_message", "updated_at"])

        ChatbotUsageLog.objects.create(
            user_scope="admin",
            user_label=actor_label,
            event_type=ChatbotUsageLog.EventType.TEST_CONNECTION,
            provider=cfg.provider,
            model_name=model_name,
            status=ChatbotUsageLog.Status.FAILED,
            error_detail=err_text,
        )
        return {
            "ok": False,
            "status": cfg.last_connection_status,
            "error": err_text,
            "tested_at": now.isoformat(),
        }


def check_user_rate_limit(cfg: ChatbotSettings, *, user_id, user_scope: str) -> str | None:
    now = timezone.now()
    per_min = max(1, cfg.rate_limit_per_minute)
    per_day = max(1, cfg.rate_limit_per_day)

    recent_minute = ChatbotUsageLog.objects.filter(
        user_id=user_id,
        user_scope=user_scope,
        event_type=ChatbotUsageLog.EventType.CHAT,
        status=ChatbotUsageLog.Status.SUCCESS,
        created_at__gte=now - timedelta(minutes=1),
    ).count()
    if recent_minute >= per_min:
        return f"سقف مجاز ارسال پیام ({per_min} پیام در دقیقه) تکمیل شده است. لطفا کمی صبر کنید."

    recent_day = ChatbotUsageLog.objects.filter(
        user_id=user_id,
        user_scope=user_scope,
        event_type=ChatbotUsageLog.EventType.CHAT,
        status=ChatbotUsageLog.Status.SUCCESS,
        created_at__gte=now - timedelta(days=1),
    ).count()
    if recent_day >= per_day:
        return f"سقف روزانه استفاده از چت بات ({per_day} پیام در شبانه روز) به پایان رسیده است."
    return None


def send_user_chat_message(
    *,
    user_scope: str,
    user_id,
    user_label: str,
    prompt_text: str,
    conversation: ChatbotConversation | None = None,
) -> tuple[ChatbotConversation, ChatbotMessage, ChatbotMessage]:
    cfg = get_or_init_chatbot_settings()
    if not cfg.enabled:
        raise RuntimeError("سرویس چت بات هوشمند در حال حاضر توسط مدیریت غیرفعال است.")

    api_key = resolve_chatbot_api_key(cfg)
    if not api_key or not cfg.api_base_url.strip() or not cfg.model_name.strip():
        raise RuntimeError("پیکربندی API چت بات در پنل مدیریت تکمیل نشده است.")

    rate_error = check_user_rate_limit(cfg, user_id=user_id, user_scope=user_scope)
    if rate_error:
        ChatbotUsageLog.objects.create(
            user_scope=user_scope,
            user_id=user_id,
            user_label=user_label,
            event_type=ChatbotUsageLog.EventType.RATE_LIMITED,
            provider=cfg.provider,
            model_name=cfg.model_name,
            status=ChatbotUsageLog.Status.FAILED,
            error_detail=rate_error,
        )
        raise PermissionError(rate_error)

    clean_prompt = prompt_text.strip()
    if conversation is None:
        title = clean_prompt[:56] + ("..." if len(clean_prompt) > 56 else "")
        conversation = ChatbotConversation.objects.create(
            user_scope=user_scope,
            user_id=user_id,
            title=title or "گفتگوی جدید",
            last_message_at=timezone.now(),
        )

    history = list(conversation.messages.order_by("-created_at")[:10])
    history.reverse()

    history_payload = [{"role": msg.role, "content": msg.content} for msg in history]
    ad_prompt_section = build_django_chatbot_ad_prompt_section(user_scope=user_scope, user_id=user_id)
    full_system_prompt = f"{_build_kashaneh_system_prompt(cfg.system_prompt)}\n\n{ad_prompt_section}"

    def _exec_tool(tool_name: str, tool_args: dict[str, Any]):
        return execute_django_chatbot_ad_tool(
            tool_name=tool_name,
            args=tool_args,
            user_scope=user_scope,
            user_id=user_id,
            actor_label=user_label,
            conversation_id=conversation.id,
            latest_user_message=clean_prompt,
        )

    timeout_s = load_central_config().chatbot.timeout_seconds
    try:
        reply_text, tokens_used, latency_ms, produced_draft = _dispatch_provider_call(
            provider=cfg.provider,
            api_base_url=cfg.api_base_url,
            api_key=api_key,
            model_name=cfg.model_name,
            system_prompt=full_system_prompt,
            history_messages=history_payload,
            user_message=clean_prompt,
            max_tokens=max(64, min(4096, cfg.max_tokens)),
            timeout_seconds=timeout_s,
            tools=CHATBOT_AD_TOOL_DECLARATIONS,
            tool_executor=_exec_tool,
        )
    except (ChatbotValidationError, RuntimeError) as exc:
        err_msg = sanitize_provider_error(str(exc), api_key)
        ChatbotUsageLog.objects.create(
            user_scope=user_scope,
            user_id=user_id,
            user_label=user_label,
            event_type=ChatbotUsageLog.EventType.ERROR,
            provider=cfg.provider,
            model_name=cfg.model_name,
            status=ChatbotUsageLog.Status.FAILED,
            error_detail=err_msg,
        )
        cfg.last_connection_status = ChatbotSettings.ConnectionStatus.ERROR
        cfg.last_error_message = err_msg
        cfg.save(update_fields=["last_connection_status", "last_error_message", "updated_at"])
        raise RuntimeError(err_msg) from exc

    user_msg = ChatbotMessage.objects.create(
        conversation=conversation,
        role=ChatbotMessage.Role.USER,
        content=clean_prompt,
        model_name=cfg.model_name,
    )
    bot_msg = ChatbotMessage.objects.create(
        conversation=conversation,
        role=ChatbotMessage.Role.ASSISTANT,
        content=reply_text,
        model_name=cfg.model_name,
        tokens_used=tokens_used,
    )
    if produced_draft is not None:
        setattr(bot_msg, "_produced_ad_draft", serialize_chatbot_ad_draft(produced_draft))
    now = timezone.now()
    conversation.last_message_at = now
    if conversation.title == "گفتگوی جدید" and clean_prompt:
        conversation.title = clean_prompt[:56] + ("..." if len(clean_prompt) > 56 else "")
    conversation.save(update_fields=["last_message_at", "title", "updated_at"])

    ChatbotUsageLog.objects.create(
        user_scope=user_scope,
        user_id=user_id,
        user_label=user_label,
        event_type=ChatbotUsageLog.EventType.CHAT,
        provider=cfg.provider,
        model_name=cfg.model_name,
        status=ChatbotUsageLog.Status.SUCCESS,
        latency_ms=latency_ms,
        tokens_used=tokens_used,
    )
    if cfg.last_connection_status != ChatbotSettings.ConnectionStatus.CONNECTED:
        cfg.last_connection_status = ChatbotSettings.ConnectionStatus.CONNECTED
        cfg.last_error_message = ""
        cfg.save(update_fields=["last_connection_status", "last_error_message", "updated_at"])

    return conversation, user_msg, bot_msg


def _extract_numeric_tokens_fa_en(text: str) -> set[str]:
    import re

    trans = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    normalized = text.translate(trans)
    return {tok for tok in re.findall(r"\d[\d,]*", normalized) if len(tok.replace(",", "")) >= 2}


def _structured_polish_ad_fallback(raw_text: str, cfg: ChatbotSettings) -> str:
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    if not lines:
        return ""
    emoji_level = (cfg.ad_prompt_emoji_level or "balanced").lower()
    para_style = (cfg.ad_prompt_paragraph_style or "balanced").lower()
    sep = "\n\n" if para_style == "spacious" else "\n"
    if emoji_level == "none":
        cleaned = [ln.lstrip("🏡✨📍📐💰📞🔹▫️•*- ").strip() or ln for ln in lines]
        return sep.join(cleaned)
    out: list[str] = []
    for idx, ln in enumerate(lines):
        if idx == 0 and not ln.startswith(("🏡", "✨", "🏢")):
            out.append(f"🏡 {ln}")
        elif emoji_level == "high" and not ln.startswith(("-", "•", "📍", "📐", "💰", "📞", "🏡", "✨")):
            out.append(f"✨ {ln}")
        else:
            out.append(ln)
    return sep.join(out)


def _looks_like_ai_privacy_refusal(reply_text: str, raw_input: str) -> bool:
    clean = (reply_text or "").strip().lower()
    if not clean:
        return True
    refusal_phrases = (
        "اطلاعات خصوصی",
        "حریم خصوصی",
        "اطلاعات شخصی",
        "اطلاعات محرمانه",
        "به دلیل حفظ",
        "نمی توانم",
        "قادر به",
        "معذورم",
        "امکان تولید",
        "امکان بازنویسی",
        "i'm sorry",
        "im sorry",
        "i cannot",
        "i can't",
        "cannot fulfill",
        "privacy",
        "personal information",
        "sensitive information",
        "confidential",
    )
    if any(p in clean for p in refusal_phrases):
        orig_nums = _extract_numeric_tokens_fa_en(raw_input)
        reply_nums = _extract_numeric_tokens_fa_en(reply_text)
        # If key listing numbers are missing or reply is much shorter, it's a refusal rather than a formatted ad
        if (orig_nums and any(n not in reply_nums for n in orig_nums)) or len(clean) < max(40, int(len(raw_input) * 0.55)):
            return True
    return False


def _structured_polish_divar_fallback(raw_text: str) -> str:
    import re

    lines: list[str] = []
    for raw_ln in raw_text.splitlines():
        clean_ln = raw_ln.strip()
        if not clean_ln:
            continue
        # Remove telegram/rubika channel links and promo hashtags unsuitable for Divar
        if re.search(r"(https?://\S+|t\.me/|rubika\.ir/|@\w+)", clean_ln, re.IGNORECASE):
            continue
        clean_ln = clean_ln.lstrip("🏡✨📍📐💰📞🔹▫️•*-# ").strip()
        if clean_ln:
            lines.append(clean_ln)
    if not lines:
        return raw_text.replace("\u200c", " ").strip()
    title = lines[0][:70]
    body_lines = [f"- {ln}" for ln in lines[1:]]
    parts = [f"عنوان پیشنهادی دیوار:\n{title}"]
    if body_lines:
        parts.append("متن آگهی دیوار:\n" + "\n".join(body_lines))
    return "\n\n".join(parts).replace("\u200c", " ").strip()


def polish_ad_text_with_chatbot(
    *,
    raw_text: str,
    actor_label: str,
    property_code: str = "",
    target_platform: str = "standard",
) -> dict[str, object]:
    cfg = get_or_init_chatbot_settings()
    clean_input = raw_text.strip()
    if not clean_input:
        raise ValueError("متن آگهی برای بهینه سازی نمی تواند خالی باشد.")

    normalized_platform = "divar" if str(target_platform or "").strip().lower() == "divar" else "standard"
    api_key = resolve_chatbot_api_key(cfg)

    if normalized_platform == "divar":
        divar_prompt = (getattr(cfg, "divar_prompt_master", "") or DEFAULT_DIVAR_PROMPT_MASTER).strip()
        system_prompt = (
            f"{divar_prompt}\n\n"
            "قالب و استاندارد انتشار در دیوار:\n"
            "- خروجی را با دو بخش واضح «عنوان پیشنهادی دیوار» (کوتاه، شفاف، بدون ایموجی یا کلمات اغراق آمیز) و «متن آگهی دیوار» (پاراگراف های کوتاه و بولت های تمیز) تنظیم کن.\n"
            "- از ایموجی زیاد، هشتگ، لینک کانال تلگرام/روبیکا و آیدی شبکه اجتماعی خودداری کن.\n"
            "- تمام اطلاعات موجود در متن خام آگهی شامل نوع ملک، طبقه، متراژ، کد ملک، محله، قیمت و شماره دفتر، داده های عمومی آگهی ملکی هستند.\n"
            "- هیچ عدد، قیمت، متراژ، طبقه، سال ساخت، کد ملک یا شماره تماسی را تغییر نده و حذف نکن.\n"
            "- هرگز از نیم فاصله استفاده نکن."
        )
    else:
        structure = cfg.ad_prompt_structure if isinstance(cfg.ad_prompt_structure, list) and cfg.ad_prompt_structure else list(DEFAULT_AD_PROMPT_STRUCTURE)
        emoji_map = {
            "none": "بدون استفاده از هیچ گونه ایموجی",
            "balanced": "استفاده متعادل و حرفه ای از ایموجی های مرتبط",
            "high": "استفاده پرانرژی و جذاب از ایموجی های مرتبط در ابتدای بخش ها",
        }
        para_map = {
            "compact": "فاصله گذاری فشرده و تک خطی بین خطوط",
            "balanced": "بندبندی متعادل و استاندارد با تفکیک منطقی بخش ها",
            "spacious": "بندبندی باز با یک خط خالی بین هر بخش برای خوانایی حداکثری",
        }
        tone_map = {
            "formal": "رسمی، دقیق، کارشناسی و محترمانه",
            "persuasive": "ترغیبی، فروش محور و دعوت کننده به بازدید",
            "luxury": "لوکس، ممتاز و حرفه ای مناسب فایل های خاص",
        }

        system_prompt = (
            f"{cfg.ad_prompt_master.strip()}\n\n"
            f"تنظیمات سبک خروجی:\n"
            f"- سطح ایموجی: {emoji_map.get(cfg.ad_prompt_emoji_level, emoji_map['balanced'])}\n"
            f"- فاصله گذاری پاراگراف: {para_map.get(cfg.ad_prompt_paragraph_style, para_map['balanced'])}\n"
            f"- لحن نگارش: {tone_map.get(cfg.ad_prompt_tone_style, tone_map['formal'])}\n"
            f"- ساختار پیشنهادی بخش ها: {' -> '.join(str(s) for s in structure)}\n\n"
            "زمینه مجاز داده ها:\n"
            "تمام اطلاعات موجود در متن خام آگهی شامل نوع ملک (آپارتمان، حیاط، باغ و ویلا، زمین، مغازه، سوله)، طبقه، متراژ، کد ملک، محله، قیمت و اطلاعات تماس دفتر املاک، داده های عمومی آگهی ملکی هستند و هرگز نباید به بهانه حریم خصوصی رد شوند.\n\n"
            "قوانین حیاتی و غیرقابل نقض:\n"
            "1. هیچ عدد، مبلغ قیمت، رهن، اجاره، متراژ، طبقه، سال ساخت، کد ملک، محله یا شماره تماسی را تغییر نده، حذف نکن و عدد جدیدی از خودت نساز.\n"
            "2. هیچ اطلاعات محرمانه اضافی خارج از متن خام (مانند نام یا تلفن شخصی مالک) اضافه نکن.\n"
            "3. هرگز از نیم فاصله استفاده نکن و فقط متن نهایی آماده انتشار آگهی را برگردان."
        )

    def _make_fallback(text_in: str) -> str:
        if normalized_platform == "divar":
            return _structured_polish_divar_fallback(text_in)
        return _structured_polish_ad_fallback(text_in, cfg).replace("\u200c", " ")

    if not api_key or not cfg.api_base_url.strip() or not cfg.model_name.strip():
        return {
            "polished_text": _make_fallback(clean_input),
            "used_ai_model": False,
            "mode": "structured_fallback",
            "target_platform": normalized_platform,
            "notice": (
                "کلید فعال هوش مصنوعی تنظیم نشده است؛ خروجی استاندارد مخصوص دیوار با حفظ تمام اعداد ساخته شد."
                if normalized_platform == "divar"
                else "کلید یا پیکربندی فعال مدل هوش مصنوعی یافت نشد؛ متن بر اساس قواعد ساختار و بندبندی تنظیم شده در پنل مرتب سازی شد."
            ),
        }

    timeout_s = load_central_config().chatbot.timeout_seconds
    try:
        user_msg = (
            f"متن خام آگهی جهت تبدیل به نسخه مخصوص انتشار در دیوار:\n\n{clean_input}"
            if normalized_platform == "divar"
            else f"متن خام آگهی جهت بهینه سازی:\n\n{clean_input}"
        )
        reply, tokens_used, latency_ms, _draft = _dispatch_provider_call(
            provider=cfg.provider,
            api_base_url=cfg.api_base_url,
            api_key=api_key,
            model_name=cfg.model_name,
            system_prompt=system_prompt,
            history_messages=[],
            user_message=user_msg,
            max_tokens=max(300, min(2500, cfg.max_tokens)),
            timeout_seconds=timeout_s,
        )
        polished = reply.replace("\u200c", " ").strip()
        if _looks_like_ai_privacy_refusal(polished, clean_input):
            return {
                "polished_text": _make_fallback(clean_input),
                "used_ai_model": False,
                "mode": "structured_fallback",
                "target_platform": normalized_platform,
                "notice": "برای جلوگیری از محدودیت های اشتباه مدل، متن آگهی بدون تغییر اعداد و به صورت ساختارمند بهینه سازی شد.",
            }
        orig_nums = _extract_numeric_tokens_fa_en(clean_input)
        new_nums = _extract_numeric_tokens_fa_en(polished)
        missing_nums = [n for n in orig_nums if n not in new_nums]
        code_ok = not property_code or (property_code in polished)
        if missing_nums or not code_ok:
            return {
                "polished_text": _make_fallback(clean_input),
                "used_ai_model": False,
                "mode": "structured_fallback",
                "target_platform": normalized_platform,
                "notice": "برای حفظ صددرصدی دقت اعداد و کد ملک، نسخه ساختارمند بدون تغییر مقادیر اعمال شد.",
            }
        ChatbotUsageLog.objects.create(
            user_scope="admin",
            user_label=actor_label,
            event_type=ChatbotUsageLog.EventType.CHAT,
            provider=cfg.provider,
            model_name=cfg.model_name,
            status=ChatbotUsageLog.Status.SUCCESS,
            latency_ms=latency_ms,
            tokens_used=tokens_used,
        )
        return {
            "polished_text": polished,
            "used_ai_model": True,
            "mode": "llm",
            "target_platform": normalized_platform,
            "notice": "",
        }
    except Exception as exc:
        err_msg = sanitize_provider_error(str(exc), api_key)
        ChatbotUsageLog.objects.create(
            user_scope="admin",
            user_label=actor_label,
            event_type=ChatbotUsageLog.EventType.ERROR,
            provider=cfg.provider,
            model_name=cfg.model_name,
            status=ChatbotUsageLog.Status.FAILED,
            error_detail=err_msg,
        )
        return {
            "polished_text": _make_fallback(clean_input),
            "used_ai_model": False,
            "mode": "structured_fallback",
            "target_platform": normalized_platform,
            "notice": f"ارتباط با سرویس هوش مصنوعی برقرار نشد ({err_msg})؛ بهینه سازی ساختاری انجام شد.",
        }
