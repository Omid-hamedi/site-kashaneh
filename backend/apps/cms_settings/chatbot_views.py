"""DRF views for authenticated AI Chatbot usage and Admin AI configuration/testing."""
from __future__ import annotations

from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication, CustomerJWTAuthentication
from apps.accounts.models import AdminUser, CustomerUser
from apps.accounts.permissions import HasAdminPermission, IsAdminOrSuperAdmin
from apps.audit.models import AuditLog

from .chatbot_services import (
    _get_encryption_key,
    get_or_init_chatbot_settings,
    send_user_chat_message,
    serialize_chatbot_admin_settings,
    serialize_chatbot_public_config,
    test_chatbot_connection,
)
from .chatbot_validators import (
    ChatbotValidationError,
    encrypt_chatbot_api_key,
    validate_chatbot_api_base_url,
    validate_chatbot_provider,
)
from .models import (
    ChatbotConversation,
    ChatbotMessage,
    ChatbotSuggestedQuestion,
    ChatbotUsageLog,
)


class IsAuthenticatedChatbotUser(BasePermission):
    """Allows ONLY authenticated active customers or active admins; strictly rejects guests."""

    message = "برای استفاده از چت بات هوشمند باید وارد حساب کاربری خود شوید."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not getattr(user, "is_authenticated", False):
            return False
        scope = getattr(user, "scope", None)
        account = getattr(user, "account", user)
        if scope == "customer":
            return isinstance(account, CustomerUser) and account.is_active
        if scope == "admin":
            return isinstance(account, AdminUser) and account.is_active
        return False


def _chatbot_user_identity(request) -> tuple[str, object, str]:
    scope = getattr(request.user, "scope", "customer")
    account = getattr(request.user, "account", request.user)
    if scope == "admin":
        label = getattr(account, "username", "") or getattr(account, "full_name", "admin")
        return ChatbotConversation.UserScope.ADMIN, account.id, f"admin:{label}"
    label = getattr(account, "phone", "") or getattr(account, "full_name", "user")
    return ChatbotConversation.UserScope.CUSTOMER, account.id, f"user:{label}"


class ChatbotAdminUpdateSerializer(serializers.Serializer):
    enabled = serializers.BooleanField(required=False)
    provider = serializers.CharField(max_length=32, required=False)
    api_base_url = serializers.CharField(max_length=300, required=False, allow_blank=True)
    api_key = serializers.CharField(max_length=500, required=False, allow_blank=True, write_only=True)
    clear_api_key = serializers.BooleanField(required=False, default=False)
    model_name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    max_tokens = serializers.IntegerField(min_value=64, max_value=4096, required=False)
    rate_limit_per_minute = serializers.IntegerField(min_value=1, max_value=120, required=False)
    rate_limit_per_day = serializers.IntegerField(min_value=1, max_value=5000, required=False)
    welcome_message = serializers.CharField(max_length=1200, required=False, allow_blank=True)
    system_prompt = serializers.CharField(max_length=2500, required=False, allow_blank=True)
    ad_prompt_master = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    ad_prompt_emoji_level = serializers.ChoiceField(
        choices=["none", "balanced", "high"], required=False
    )
    ad_prompt_paragraph_style = serializers.ChoiceField(
        choices=["compact", "balanced", "spacious"], required=False
    )
    ad_prompt_tone_style = serializers.ChoiceField(
        choices=["formal", "persuasive", "luxury"], required=False
    )
    ad_prompt_structure = serializers.ListField(
        child=serializers.CharField(max_length=120, trim_whitespace=True),
        required=False,
    )
    divar_prompt_master = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class ChatbotAdminTestSerializer(serializers.Serializer):
    api_base_url = serializers.CharField(max_length=300, required=False, allow_blank=True)
    api_key = serializers.CharField(max_length=500, required=False, allow_blank=True, write_only=True)
    model_name = serializers.CharField(max_length=120, required=False, allow_blank=True)


class ChatbotSendMessageSerializer(serializers.Serializer):
    conversation_id = serializers.UUIDField(required=False, allow_null=True)
    message = serializers.CharField(min_length=1, max_length=2000, trim_whitespace=True)


class ChatbotConversationCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=160, required=False, default="گفتگوی جدید")


def _serialize_message(msg: ChatbotMessage) -> dict[str, object]:
    return {
        "id": str(msg.id),
        "role": msg.role,
        "content": msg.content,
        "model_name": msg.model_name,
        "tokens_used": msg.tokens_used,
        "created_at": msg.created_at.isoformat(),
    }


def _serialize_conversation(conv: ChatbotConversation, include_messages: bool = False) -> dict[str, object]:
    data: dict[str, object] = {
        "id": str(conv.id),
        "title": conv.title,
        "last_message_at": conv.last_message_at.isoformat() if conv.last_message_at else conv.created_at.isoformat(),
        "created_at": conv.created_at.isoformat(),
    }
    if include_messages:
        data["messages"] = [_serialize_message(m) for m in conv.messages.order_by("created_at")]
    return data


class ChatbotUserConfigView(APIView):
    """Returns non-secret chatbot status and limits for authenticated users only."""

    authentication_classes = [CustomerJWTAuthentication, AdminJWTAuthentication]
    permission_classes = [IsAuthenticatedChatbotUser]

    def get(self, request):
        cfg = get_or_init_chatbot_settings()
        return Response(serialize_chatbot_public_config(cfg))


class ChatbotConversationListCreateView(APIView):
    authentication_classes = [CustomerJWTAuthentication, AdminJWTAuthentication]
    permission_classes = [IsAuthenticatedChatbotUser]

    def get(self, request):
        scope, user_id, _ = _chatbot_user_identity(request)
        convs = ChatbotConversation.objects.filter(user_scope=scope, user_id=user_id).order_by(
            "-last_message_at", "-created_at"
        )[:30]
        return Response({"results": [_serialize_conversation(c) for c in convs]})

    def post(self, request):
        serializer = ChatbotConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        scope, user_id, _ = _chatbot_user_identity(request)
        conv = ChatbotConversation.objects.create(
            user_scope=scope,
            user_id=user_id,
            title=serializer.validated_data["title"] or "گفتگوی جدید",
        )
        return Response(_serialize_conversation(conv, include_messages=True), status=status.HTTP_201_CREATED)


class ChatbotConversationDetailView(APIView):
    authentication_classes = [CustomerJWTAuthentication, AdminJWTAuthentication]
    permission_classes = [IsAuthenticatedChatbotUser]

    def get(self, request, conversation_id):
        scope, user_id, _ = _chatbot_user_identity(request)
        conv = ChatbotConversation.objects.filter(
            id=conversation_id, user_scope=scope, user_id=user_id
        ).first()
        if not conv:
            return Response(
                {"detail": "گفتگوی مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND
            )
        return Response(_serialize_conversation(conv, include_messages=True))

    def delete(self, request, conversation_id):
        scope, user_id, _ = _chatbot_user_identity(request)
        deleted_count, _ = ChatbotConversation.objects.filter(
            id=conversation_id, user_scope=scope, user_id=user_id
        ).delete()
        if deleted_count == 0:
            return Response(
                {"detail": "گفتگوی مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND
            )
        return Response({"message": "گفتگو با موفقیت حذف شد."})


class ChatbotSendMessageView(APIView):
    authentication_classes = [CustomerJWTAuthentication, AdminJWTAuthentication]
    permission_classes = [IsAuthenticatedChatbotUser]

    def post(self, request):
        serializer = ChatbotSendMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        scope, user_id, user_label = _chatbot_user_identity(request)

        conv = None
        if d.get("conversation_id"):
            conv = ChatbotConversation.objects.filter(
                id=d["conversation_id"], user_scope=scope, user_id=user_id
            ).first()
            if not conv:
                return Response(
                    {"detail": "گفتگوی انتخاب شده یافت نشد یا متعلق به شما نیست."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        try:
            conv, user_msg, bot_msg = send_user_chat_message(
                user_scope=scope,
                user_id=user_id,
                user_label=user_label,
                prompt_text=d["message"],
                conversation=conv,
            )
        except PermissionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        except RuntimeError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        assistant_payload = _serialize_message(bot_msg)
        produced_draft = getattr(bot_msg, "_produced_ad_draft", None)
        if produced_draft is not None:
            assistant_payload["ad_draft"] = produced_draft

        return Response(
            {
                "conversation": _serialize_conversation(conv, include_messages=False),
                "user_message": _serialize_message(user_msg),
                "assistant_message": assistant_payload,
                "ad_draft": produced_draft,
            },
            status=status.HTTP_200_OK,
        )


class AdminChatbotSettingsView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot", legacy_contract=IsAdminOrSuperAdmin)]

    def get(self, request):
        cfg = get_or_init_chatbot_settings()
        return Response(serialize_chatbot_admin_settings(cfg))

    def put(self, request):
        cfg = get_or_init_chatbot_settings()
        serializer = ChatbotAdminUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            if "provider" in d:
                cfg.provider = validate_chatbot_provider(d["provider"])
            if "api_base_url" in d:
                cfg.api_base_url = validate_chatbot_api_base_url(
                    d["api_base_url"], required=bool(d.get("enabled", cfg.enabled))
                )
            elif d.get("enabled") and not cfg.api_base_url.strip():
                validate_chatbot_api_base_url("", required=True)
        except ChatbotValidationError as exc:
            raise ValidationError({exc.field: [exc.message]}) from exc

        if "enabled" in d:
            cfg.enabled = bool(d["enabled"])
        if "model_name" in d:
            cfg.model_name = d["model_name"].strip()
        if "max_tokens" in d:
            cfg.max_tokens = d["max_tokens"]
        if "rate_limit_per_minute" in d:
            cfg.rate_limit_per_minute = d["rate_limit_per_minute"]
        if "rate_limit_per_day" in d:
            cfg.rate_limit_per_day = d["rate_limit_per_day"]
        if "welcome_message" in d and d["welcome_message"].strip():
            cfg.welcome_message = d["welcome_message"].strip()
        if "system_prompt" in d:
            cfg.system_prompt = d["system_prompt"].strip()
        if "ad_prompt_master" in d:
            cfg.ad_prompt_master = d["ad_prompt_master"].strip()
        if "ad_prompt_emoji_level" in d:
            cfg.ad_prompt_emoji_level = d["ad_prompt_emoji_level"]
        if "ad_prompt_paragraph_style" in d:
            cfg.ad_prompt_paragraph_style = d["ad_prompt_paragraph_style"]
        if "ad_prompt_tone_style" in d:
            cfg.ad_prompt_tone_style = d["ad_prompt_tone_style"]
        if "ad_prompt_structure" in d:
            cfg.ad_prompt_structure = [item for item in d["ad_prompt_structure"] if item]
        if "divar_prompt_master" in d:
            cfg.divar_prompt_master = d["divar_prompt_master"].strip()

        if d.get("clear_api_key"):
            cfg.api_key_encrypted = ""
        elif d.get("api_key", "").strip():
            cfg.api_key_encrypted = encrypt_chatbot_api_key(d["api_key"], _get_encryption_key())

        cfg.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="settings",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تنظیمات چت بات هوشمند",
            details=f"enabled={cfg.enabled}, provider={cfg.provider}, model={cfg.model_name}",
        )
        return Response(serialize_chatbot_admin_settings(cfg))

    def patch(self, request):
        return self.put(request)


class AdminChatbotTestConnectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot")]

    def post(self, request):
        serializer = ChatbotAdminTestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        cfg = get_or_init_chatbot_settings()

        try:
            result = test_chatbot_connection(
                cfg,
                actor_label=request.user.account.username,
                override_api_base_url=d.get("api_base_url") or None,
                override_api_key=d.get("api_key") or None,
                override_model_name=d.get("model_name") or None,
            )
        except ChatbotValidationError as exc:
            raise ValidationError({exc.field: [exc.message]}) from exc

        code = status.HTTP_200_OK if result.get("ok") else status.HTTP_502_BAD_GATEWAY
        return Response(result, status=code)


class AdminChatbotLogsView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot")]

    def get(self, request):
        logs = ChatbotUsageLog.objects.all().order_by("-created_at")[:50]
        total_requests = ChatbotUsageLog.objects.filter(
            event_type=ChatbotUsageLog.EventType.CHAT
        ).count()
        success_requests = ChatbotUsageLog.objects.filter(
            event_type=ChatbotUsageLog.EventType.CHAT,
            status=ChatbotUsageLog.Status.SUCCESS,
        ).count()
        failed_requests = ChatbotUsageLog.objects.filter(
            status=ChatbotUsageLog.Status.FAILED
        ).count()
        return Response(
            {
                "summary": {
                    "total_chat_requests": total_requests,
                    "successful_chat_requests": success_requests,
                    "failed_events": failed_requests,
                },
                "results": [
                    {
                        "id": str(log.id),
                        "user_label": log.user_label,
                        "event_type": log.event_type,
                        "provider": log.provider,
                        "model_name": log.model_name,
                        "status": log.status,
                        "latency_ms": log.latency_ms,
                        "tokens_used": log.tokens_used,
                        "error_detail": log.error_detail,
                        "created_at": log.created_at.isoformat(),
                    }
                    for log in logs
                ],
            }
        )


def _serialize_suggested_question(q: ChatbotSuggestedQuestion) -> dict[str, object]:
    return {
        "id": str(q.id),
        "question_text": q.question_text,
        "is_active": q.is_active,
        "sort_order": q.sort_order,
        "created_at": q.created_at.isoformat(),
        "updated_at": q.updated_at.isoformat(),
    }


class SuggestedQuestionWriteSerializer(serializers.Serializer):
    question_text = serializers.CharField(max_length=280, trim_whitespace=True)
    is_active = serializers.BooleanField(required=False, default=True)
    sort_order = serializers.IntegerField(min_value=1, max_value=999, required=False)


class PublicChatbotSuggestedQuestionsView(APIView):
    authentication_classes = [CustomerJWTAuthentication, AdminJWTAuthentication]
    permission_classes = []

    def get(self, request):
        questions = ChatbotSuggestedQuestion.objects.filter(is_active=True).order_by(
            "sort_order", "created_at"
        )
        return Response({"results": [_serialize_suggested_question(q) for q in questions]})


class AdminChatbotSuggestedQuestionListCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot")]

    def get(self, request):
        questions = ChatbotSuggestedQuestion.objects.all().order_by("sort_order", "created_at")
        return Response({"results": [_serialize_suggested_question(q) for q in questions]})

    def post(self, request):
        serializer = SuggestedQuestionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        max_order = (
            ChatbotSuggestedQuestion.objects.order_by("-sort_order")
            .values_list("sort_order", flat=True)
            .first()
            or 0
        )
        item = ChatbotSuggestedQuestion.objects.create(
            question_text=d["question_text"],
            is_active=d.get("is_active", True),
            sort_order=d.get("sort_order") or (max_order + 1),
        )
        return Response(_serialize_suggested_question(item), status=status.HTTP_201_CREATED)


class AdminChatbotSuggestedQuestionDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot")]

    def patch(self, request, question_id):
        item = ChatbotSuggestedQuestion.objects.filter(id=question_id).first()
        if not item:
            return Response({"detail": "سوال یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        serializer = SuggestedQuestionWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if "question_text" in d:
            item.question_text = d["question_text"]
        if "is_active" in d:
            item.is_active = d["is_active"]
        if "sort_order" in d:
            item.sort_order = d["sort_order"]
        item.save()
        return Response(_serialize_suggested_question(item))

    def delete(self, request, question_id):
        deleted, _ = ChatbotSuggestedQuestion.objects.filter(id=question_id).delete()
        if deleted == 0:
            return Response({"detail": "سوال یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"deleted": True, "id": str(question_id)})


class AdminChatbotSuggestedQuestionReorderView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("chatbot")]

    def post(self, request):
        ordered_ids = request.data.get("ordered_ids") or []
        if not isinstance(ordered_ids, list):
            raise ValidationError({"ordered_ids": "لیست شناسه ها نامعتبر است."})
        for idx, qid in enumerate(ordered_ids, start=1):
            ChatbotSuggestedQuestion.objects.filter(id=qid).update(sort_order=idx)
        questions = ChatbotSuggestedQuestion.objects.all().order_by("sort_order", "created_at")
        return Response({"results": [_serialize_suggested_question(q) for q in questions]})
