"""Public and Admin views for dynamic Site Content (FAQ, Privacy Policy, Terms & Conditions)."""
from __future__ import annotations

from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission
from apps.audit.models import AuditLog

from .models import FaqItem, LegalContentItem

ALLOWED_RICH_TAGS = {
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "h2",
    "h3",
    "ul",
    "ol",
    "li",
    "blockquote",
    "a",
}
VOID_TAGS = {"br"}
SKIP_INNER_TAGS = {"script", "style", "iframe", "object", "embed", "svg"}

DEFAULT_FAQ_SEEDS = [
    {
        "category": "ساختار و دسته بندی",
        "question": "دسته بندی املاک در سامانه کاشانه چگونه است؟",
        "answer": (
            "املاک کاشانه از ۶ دسته اصلی تشکیل شده است: آپارتمان، حیاط، مغازه، باغ و ویلا، "
            "زمین و کلنگی، و سوله و کارخانه. نوع معامله پیش خرید تنها برای دسته آپارتمان نمایش داده می شود."
        ),
        "sort_order": 1,
    },
    {
        "category": "ثبت آگهی توسط کاربر",
        "question": "آیا پس از ثبت درخواست آگهی توسط کاربر، ملک فورا در سایت منتشر می شود؟",
        "answer": (
            "خیر. ارسال فرم ثبت آگهی به معنای ثبت درخواست بررسی است. کارشناسان و مدیران سامانه "
            "پس از بررسی مدارک و هماهنگی با متقاضی، نسبت به تایید و تبدیل درخواست به آگهی عمومی اقدام می کنند."
        ),
        "sort_order": 2,
    },
    {
        "category": "حریم خصوصی مالکان",
        "question": "چرا آدرس دقیق و شماره مالک در صفحه عمومی ملک نمایش داده نمی شود؟",
        "answer": (
            "به منظور حفظ حریم خصوصی مالکان و امنیت معاملات، آدرس دقیق، شماره تماس شخصی مالک و یادداشت های "
            "مذاکرات فقط در بخش اطلاعات محرمانه پنل مدیریت نگهداری می شوند و در صفحات عمومی صرفا محدوده تقریبی نمایش داده می شود."
        ),
        "sort_order": 3,
    },
]

DEFAULT_PRIVACY_SEEDS = [
    {
        "title": "۱. اطلاعات گردآوری شده",
        "summary": "داده های ضروری ثبت نام، جستجو و ارتباط با مشاوران",
        "content": (
            "<p>کاشانه تنها اطلاعات ضروری برای ارائه خدمات جستجو، احراز هویت و ارتباط با مشاوران "
            "شامل نام، شماره تماس، ایمیل و فهرست املاک نشان شده را ذخیره می کند.</p>"
        ),
        "sort_order": 1,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۲. امنیت و نگهداری داده ها",
        "summary": "مدیریت رمزنگاری شده نشست ها و منع واگذاری به غیر",
        "content": (
            "<p>نشست های کاربری با توکن های رمزنگاری شده مدیریت می شوند و اطلاعات شخصی کاربران به "
            "هیچ عنوان به اشخاص ثالث یا شرکت های تبلیغاتی واگذار یا فروخته نمی شود.</p>"
        ),
        "sort_order": 2,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۳. حریم خصوصی مالکان",
        "summary": "تفکیک اطلاعات محرمانه ملک از صفحه عمومی",
        "content": (
            "<p>نشانی دقیق پلاک ثبتی و شماره تماس شخصی مالکان در صفحات عمومی منتشر نمی شود و بازدید "
            "حضوری صرفا با هماهنگی مشاور مسئول فایل صورت می پذیرد.</p>"
        ),
        "sort_order": 3,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۴. درخواست حذف اطلاعات",
        "summary": "حق کاربر برای ویرایش یا حذف حساب کاربری",
        "content": (
            "<p>کاربران می توانند در هر زمان از طریق پشتیبانی رسمی کاشانه درخواست بروزرسانی یا حذف "
            "کامل اطلاعات حساب کاربری خود را ارسال کنند.</p>"
        ),
        "sort_order": 4,
        "version_label": "آذر ۱۴۰۴",
    },
]

DEFAULT_TERMS_SEEDS = [
    {
        "title": "۱. پذیرش قوانین",
        "summary": "شرایط استفاده از خدمات وب سایت و سامانه کاشانه",
        "content": (
            "<p>استفاده از خدمات وب سایت کاشانه، ثبت نام در سامانه یا برقراری ارتباط با مشاوران به "
            "معنای مطالعه و پذیرش کامل قوانین مندرج در این صفحه است.</p>"
        ),
        "sort_order": 1,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۲. صحت اطلاعات املاک",
        "summary": "بررسی کارشناسی و استعلام نهایی پیش از عقد قرارداد",
        "content": (
            "<p>تمامی فایل های منتشر شده توسط کارشناسان کاشانه بررسی می شوند؛ با این حال قیمت ها و "
            "وضعیت موجودی ملک تا لحظه امضای قرارداد قطعی امکان تغییر دارد و استعلام نهایی پیش از "
            "عقد قرارداد الزامی است.</p>"
        ),
        "sort_order": 2,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۳. حقوق مالکیت معنوی",
        "summary": "حفاظت از محتوا، تصاویر اختصاصی و ساختار نرم افزاری",
        "content": (
            "<p>تمامی تصاویر اختصاصی، متون تخصصی، کدهای نرم افزاری و طراحی رابط کاربری متعلق به "
            "مجموعه کاشانه است و هرگونه کپی برداری تجاری بدون مجوز کتبی ممنوع خواهد بود.</p>"
        ),
        "sort_order": 3,
        "version_label": "آذر ۱۴۰۴",
    },
    {
        "title": "۴. مسئولیت حساب کاربری",
        "summary": "محرمانگی رمز عبور و گزارش دسترسی غیرمجاز",
        "content": (
            "<p>حفظ محرمانگی رمز عبور و اطلاعات دسترسی حساب کاربری بر عهده کاربر است و در صورت "
            "مشاهده دسترسی غیرمجاز باید بلافاصله مراتب به پشتیبانی کاشانه اطلاع داده شود.</p>"
        ),
        "sort_order": 4,
        "version_label": "آذر ۱۴۰۴",
    },
]


class _SafeRichHtmlSanitizer(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip_depth = 0
        self.open_stack: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower = tag.lower()
        if lower in SKIP_INNER_TAGS:
            self.skip_depth += 1
            return
        if self.skip_depth > 0 or lower not in ALLOWED_RICH_TAGS:
            return
        if lower in VOID_TAGS:
            self.parts.append(f"<{lower}>")
            return
        if lower == "a":
            href = ""
            for k, v in attrs:
                if k.lower() == "href" and v:
                    candidate = v.strip()
                    if candidate.startswith("/"):
                        href = candidate
                    else:
                        parsed = urlparse(candidate)
                        if parsed.scheme in ("http", "https") and parsed.netloc:
                            href = candidate
                    break
            if href:
                self.parts.append(f'<a href="{escape(href, quote=True)}">')
            else:
                self.parts.append("<a>")
        else:
            self.parts.append(f"<{lower}>")
        self.open_stack.append(lower)

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in SKIP_INNER_TAGS:
            if self.skip_depth > 0:
                self.skip_depth -= 1
            return
        if self.skip_depth > 0 or lower not in ALLOWED_RICH_TAGS or lower in VOID_TAGS:
            return
        if lower in self.open_stack:
            while self.open_stack:
                top = self.open_stack.pop()
                self.parts.append(f"</{top}>")
                if top == lower:
                    break

    def handle_data(self, data: str) -> None:
        if self.skip_depth == 0:
            self.parts.append(escape(data, quote=False))


def sanitize_rich_content(raw_value: str) -> str:
    text = (raw_value or "").strip()
    if not text:
        return ""
    if "<" not in text and ">" not in text:
        return text
    parser = _SafeRichHtmlSanitizer()
    parser.feed(text)
    parser.close()
    while parser.open_stack:
        top = parser.open_stack.pop()
        parser.parts.append(f"</{top}>")
    return "".join(parser.parts).strip()


def ensure_site_content_seeded() -> None:
    if not FaqItem.objects.exists():
        for row in DEFAULT_FAQ_SEEDS:
            FaqItem.objects.create(
                category=row["category"],
                question=row["question"],
                answer=row["answer"],
                is_active=True,
                sort_order=row["sort_order"],
            )
    if not LegalContentItem.objects.filter(doc_type=LegalContentItem.DocType.PRIVACY).exists():
        for row in DEFAULT_PRIVACY_SEEDS:
            LegalContentItem.objects.create(
                doc_type=LegalContentItem.DocType.PRIVACY,
                title=row["title"],
                summary=row["summary"],
                content=row["content"],
                is_active=True,
                sort_order=row["sort_order"],
                version_label=row["version_label"],
            )
    if not LegalContentItem.objects.filter(doc_type=LegalContentItem.DocType.TERMS).exists():
        for row in DEFAULT_TERMS_SEEDS:
            LegalContentItem.objects.create(
                doc_type=LegalContentItem.DocType.TERMS,
                title=row["title"],
                summary=row["summary"],
                content=row["content"],
                is_active=True,
                sort_order=row["sort_order"],
                version_label=row["version_label"],
            )


def _serialize_faq(item: FaqItem) -> dict[str, object]:
    return {
        "id": str(item.id),
        "category": item.category,
        "question": item.question,
        "answer": item.answer,
        "is_active": item.is_active,
        "sort_order": item.sort_order,
        "created_at": item.created_at.isoformat(),
        "updated_at": item.updated_at.isoformat(),
    }


def _serialize_legal(item: LegalContentItem) -> dict[str, object]:
    return {
        "id": str(item.id),
        "doc_type": item.doc_type,
        "title": item.title,
        "summary": item.summary,
        "content": item.content,
        "is_active": item.is_active,
        "sort_order": item.sort_order,
        "version_label": item.version_label,
        "created_at": item.created_at.isoformat(),
        "updated_at": item.updated_at.isoformat(),
    }


class FaqWriteSerializer(serializers.Serializer):
    category = serializers.CharField(max_length=120, trim_whitespace=True)
    question = serializers.CharField(max_length=320, trim_whitespace=True)
    answer = serializers.CharField(min_length=1, max_length=8000, trim_whitespace=True)
    is_active = serializers.BooleanField(required=False, default=True)
    sort_order = serializers.IntegerField(min_value=1, max_value=999, required=False)


class LegalWriteSerializer(serializers.Serializer):
    doc_type = serializers.ChoiceField(choices=LegalContentItem.DocType.choices)
    title = serializers.CharField(max_length=220, trim_whitespace=True)
    summary = serializers.CharField(max_length=360, required=False, allow_blank=True, default="")
    content = serializers.CharField(min_length=1, max_length=20000, trim_whitespace=True)
    is_active = serializers.BooleanField(required=False, default=True)
    sort_order = serializers.IntegerField(min_value=1, max_value=999, required=False)
    version_label = serializers.CharField(max_length=80, required=False, allow_blank=True, default="آذر ۱۴۰۴")


class PublicSiteContentView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        ensure_site_content_seeded()
        doc_type = str(request.query_params.get("doc_type") or "").strip().lower()
        faqs = FaqItem.objects.filter(is_active=True).order_by("sort_order", "created_at")
        privacy = LegalContentItem.objects.filter(
            doc_type=LegalContentItem.DocType.PRIVACY, is_active=True
        ).order_by("sort_order", "created_at")
        terms = LegalContentItem.objects.filter(
            doc_type=LegalContentItem.DocType.TERMS, is_active=True
        ).order_by("sort_order", "created_at")

        payload: dict[str, object] = {
            "faqs": [_serialize_faq(f) for f in faqs],
            "privacy": [_serialize_legal(p) for p in privacy],
            "terms": [_serialize_legal(t) for t in terms],
        }
        if doc_type == "faq":
            return Response({"faqs": payload["faqs"]})
        if doc_type == "privacy":
            return Response({"privacy": payload["privacy"]})
        if doc_type == "terms":
            return Response({"terms": payload["terms"]})
        return Response(payload)


class AdminFaqListCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        ensure_site_content_seeded()
        items = FaqItem.objects.all().order_by("sort_order", "created_at")
        return Response({"results": [_serialize_faq(i) for i in items]})

    def post(self, request):
        ensure_site_content_seeded()
        serializer = FaqWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        sanitized_answer = sanitize_rich_content(d["answer"])
        if not sanitized_answer:
            raise ValidationError({"answer": ["پاسخ سوال نمی تواند خالی باشد."]})
        max_order = FaqItem.objects.order_by("-sort_order").values_list("sort_order", flat=True).first() or 0
        item = FaqItem.objects.create(
            category=d["category"],
            question=d["question"],
            answer=sanitized_answer,
            is_active=d.get("is_active", True),
            sort_order=d.get("sort_order") or (max_order + 1),
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="افزودن سوال متداول سایت",
            details=item.question[:120],
        )
        return Response(_serialize_faq(item), status=status.HTTP_201_CREATED)


class AdminFaqDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def patch(self, request, faq_id):
        item = FaqItem.objects.filter(id=faq_id).first()
        if not item:
            return Response({"detail": "سوال مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        serializer = FaqWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if "category" in d:
            item.category = d["category"]
        if "question" in d:
            item.question = d["question"]
        if "answer" in d:
            sanitized_answer = sanitize_rich_content(d["answer"])
            if not sanitized_answer:
                raise ValidationError({"answer": ["پاسخ سوال نمی تواند خالی باشد."]})
            item.answer = sanitized_answer
        if "is_active" in d:
            item.is_active = d["is_active"]
        if "sort_order" in d:
            item.sort_order = d["sort_order"]
        item.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="ویرایش سوال متداول سایت",
            details=item.question[:120],
        )
        return Response(_serialize_faq(item))

    def put(self, request, faq_id):
        return self.patch(request, faq_id)

    def delete(self, request, faq_id):
        item = FaqItem.objects.filter(id=faq_id).first()
        if not item:
            return Response({"detail": "سوال مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        question_title = item.question[:120]
        item.delete()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="حذف سوال متداول سایت",
            details=question_title,
        )
        return Response({"deleted": True, "id": str(faq_id)})


class AdminFaqReorderView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def post(self, request):
        ordered_ids = request.data.get("ordered_ids") or []
        if not isinstance(ordered_ids, list):
            raise ValidationError({"ordered_ids": ["لیست شناسه ها نامعتبر است."]})
        for idx, fid in enumerate(ordered_ids, start=1):
            FaqItem.objects.filter(id=fid).update(sort_order=idx)
        items = FaqItem.objects.all().order_by("sort_order", "created_at")
        return Response({"results": [_serialize_faq(i) for i in items]})


class AdminLegalListCreateView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        ensure_site_content_seeded()
        doc_type = str(request.query_params.get("doc_type") or "").strip().lower()
        qs = LegalContentItem.objects.all()
        if doc_type in ("privacy", "terms"):
            qs = qs.filter(doc_type=doc_type)
        items = qs.order_by("doc_type", "sort_order", "created_at")
        return Response({"results": [_serialize_legal(i) for i in items]})

    def post(self, request):
        ensure_site_content_seeded()
        serializer = LegalWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        sanitized_content = sanitize_rich_content(d["content"])
        if not sanitized_content:
            raise ValidationError({"content": ["متن بخش نمی تواند خالی باشد."]})
        max_order = (
            LegalContentItem.objects.filter(doc_type=d["doc_type"])
            .order_by("-sort_order")
            .values_list("sort_order", flat=True)
            .first()
            or 0
        )
        item = LegalContentItem.objects.create(
            doc_type=d["doc_type"],
            title=d["title"],
            summary=d.get("summary", ""),
            content=sanitized_content,
            is_active=d.get("is_active", True),
            sort_order=d.get("sort_order") or (max_order + 1),
            version_label=d.get("version_label") or "آذر ۱۴۰۴",
        )
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="افزودن بند محتوای حقوقی سایت",
            details=f"{item.doc_type}: {item.title[:100]}",
        )
        return Response(_serialize_legal(item), status=status.HTTP_201_CREATED)


class AdminLegalDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def patch(self, request, item_id):
        item = LegalContentItem.objects.filter(id=item_id).first()
        if not item:
            return Response({"detail": "بند مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        serializer = LegalWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        if "doc_type" in d:
            item.doc_type = d["doc_type"]
        if "title" in d:
            item.title = d["title"]
        if "summary" in d:
            item.summary = d["summary"]
        if "content" in d:
            sanitized_content = sanitize_rich_content(d["content"])
            if not sanitized_content:
                raise ValidationError({"content": ["متن بخش نمی تواند خالی باشد."]})
            item.content = sanitized_content
        if "is_active" in d:
            item.is_active = d["is_active"]
        if "sort_order" in d:
            item.sort_order = d["sort_order"]
        if "version_label" in d:
            item.version_label = d["version_label"]
        item.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="ویرایش بند محتوای حقوقی سایت",
            details=f"{item.doc_type}: {item.title[:100]}",
        )
        return Response(_serialize_legal(item))

    def put(self, request, item_id):
        return self.patch(request, item_id)

    def delete(self, request, item_id):
        item = LegalContentItem.objects.filter(id=item_id).first()
        if not item:
            return Response({"detail": "بند مورد نظر یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
        details = f"{item.doc_type}: {item.title[:100]}"
        item.delete()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="حذف بند محتوای حقوقی سایت",
            details=details,
        )
        return Response({"deleted": True, "id": str(item_id)})


class AdminLegalReorderView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def post(self, request):
        ordered_ids = request.data.get("ordered_ids") or []
        doc_type = str(request.data.get("doc_type") or "").strip().lower()
        if not isinstance(ordered_ids, list):
            raise ValidationError({"ordered_ids": ["لیست شناسه ها نامعتبر است."]})
        for idx, lid in enumerate(ordered_ids, start=1):
            qs = LegalContentItem.objects.filter(id=lid)
            if doc_type in ("privacy", "terms"):
                qs = qs.filter(doc_type=doc_type)
            qs.update(sort_order=idx)
        qs = LegalContentItem.objects.all()
        if doc_type in ("privacy", "terms"):
            qs = qs.filter(doc_type=doc_type)
        items = qs.order_by("doc_type", "sort_order", "created_at")
        return Response({"results": [_serialize_legal(i) for i in items]})
