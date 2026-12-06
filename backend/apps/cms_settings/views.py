"""Public read-only and admin-managed CMS views."""
from __future__ import annotations

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import AdminJWTAuthentication
from apps.accounts.permissions import HasAdminPermission
from apps.audit.models import AuditLog

from .models import HeroSlide, Testimonial
from .serializers import (
    AboutContactConfigSerializer,
    HeroSlideSerializer,
    HomepageConfigSerializer,
    HomepageWriteSerializer,
    PublicSiteContactSerializer,
    PublicTestimonialSerializer,
    TestimonialSerializer,
)
from .services import (
    build_public_homepage_payload,
    get_or_create_about_contact_config,
    get_or_create_cms_singletons,
    update_homepage_config,
)
from .settings_views import SiteSettingsAdminSerializer


class PublicHomepageView(APIView):
    """Public homepage returning strictly active slides, active properties, approved testimonials, and public contact info."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response(build_public_homepage_payload())


class PublicTestimonialsListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        approved = Testimonial.objects.filter(approved=True).order_by("sort_order", "-created_at")
        return Response(PublicTestimonialSerializer(approved, many=True).data)


class PublicAboutAndContactView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        homepage, site_settings, _ = get_or_create_cms_singletons()
        about_contact = get_or_create_about_contact_config()
        payload = AboutContactConfigSerializer(about_contact).data
        payload.update(
            {
                "about_heading": homepage.about_heading or about_contact.about_hero_title,
                "about_summary": homepage.about_summary or about_contact.about_hero_subtitle,
                "about_history_text": homepage.about_history_text,
                "footer_tagline": homepage.footer_tagline,
                "footer_legal_note": homepage.footer_legal_note,
                "contact": PublicSiteContactSerializer(site_settings).data,
            }
        )
        return Response(payload)


class AdminAboutAndContactView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        _, site_settings, _ = get_or_create_cms_singletons()
        about_contact = get_or_create_about_contact_config()
        data = AboutContactConfigSerializer(about_contact).data
        data["contact"] = PublicSiteContactSerializer(site_settings).data
        return Response(data)

    def put(self, request):
        homepage, site_settings, _ = get_or_create_cms_singletons()
        about_contact = get_or_create_about_contact_config()
        serializer = AboutContactConfigSerializer(about_contact, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()

        contact_patch = request.data.get("contact")
        if isinstance(contact_patch, dict) and contact_patch:
            site_serializer = SiteSettingsAdminSerializer(site_settings, data=contact_patch, partial=True)
            site_serializer.is_valid(raise_exception=True)
            site_settings = site_serializer.save()

        if "about_hero_title" in serializer.validated_data:
            homepage.about_heading = updated.about_hero_title[:160]
        if "about_hero_subtitle" in serializer.validated_data:
            homepage.about_summary = updated.about_hero_subtitle
        homepage.save()

        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="بروزرسانی تنظیمات صفحات درباره ما و تماس با ما",
            details="AboutContactConfig updated",
        )
        data = AboutContactConfigSerializer(updated).data
        data["contact"] = PublicSiteContactSerializer(site_settings).data
        return Response(data)

    def patch(self, request):
        return self.put(request)


class AdminHomepageView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        homepage, _, _ = get_or_create_cms_singletons()
        return Response(HomepageConfigSerializer(homepage).data)

    def put(self, request):
        serializer = HomepageWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = update_homepage_config(
            actor=request.user.account, data=serializer.validated_data
        )
        return Response(HomepageConfigSerializer(updated).data)

    def patch(self, request):
        return self.put(request)


class AdminHeroSlideCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        homepage, _, _ = get_or_create_cms_singletons()
        slides = HeroSlide.objects.filter(homepage=homepage).order_by("sort_order", "created_at")
        return Response(HeroSlideSerializer(slides, many=True).data)

    def post(self, request):
        homepage, _, _ = get_or_create_cms_singletons()
        serializer = HeroSlideSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        slide = serializer.save(homepage=homepage)
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="افزودن اسلاید/بنر صفحه اصلی",
            details=slide.title,
        )
        return Response(HeroSlideSerializer(slide).data, status=status.HTTP_201_CREATED)


class AdminHeroSlideDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def patch(self, request, slide_id):
        slide = get_object_or_404(HeroSlide, id=slide_id)
        serializer = HeroSlideSerializer(slide, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="ویرایش اسلاید صفحه اصلی",
            details=updated.title,
        )
        return Response(HeroSlideSerializer(updated).data)

    def put(self, request, slide_id):
        return self.patch(request, slide_id)

    def delete(self, request, slide_id):
        slide = get_object_or_404(HeroSlide, id=slide_id)
        title = slide.title
        slide.delete()
        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="حذف اسلاید صفحه اصلی",
            details=title,
        )
        return Response({"message": "اسلاید حذف شد."})


class AdminTestimonialCollectionView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def get(self, request):
        items = Testimonial.objects.all().order_by("sort_order", "-created_at")
        return Response(TestimonialSerializer(items, many=True).data)

    def post(self, request):
        serializer = TestimonialSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        obj = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="ثبت نظر مشتری جدید",
            details=f"{obj.author_name} (approved={obj.approved})",
        )
        return Response(TestimonialSerializer(obj).data, status=status.HTTP_201_CREATED)


class AdminTestimonialDetailView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [HasAdminPermission.for_keys("content")]

    def patch(self, request, testimonial_id):
        obj = get_object_or_404(Testimonial, id=testimonial_id)
        serializer = TestimonialSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        AuditLog.objects.create(
            level=AuditLog.Level.INFO,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="ویرایش/تغییر وضعیت تایید نظر مشتری",
            details=f"{updated.author_name} (approved={updated.approved})",
        )
        return Response(TestimonialSerializer(updated).data)

    def put(self, request, testimonial_id):
        return self.patch(request, testimonial_id)

    def delete(self, request, testimonial_id):
        obj = get_object_or_404(Testimonial, id=testimonial_id)
        author = obj.author_name
        obj.delete()
        AuditLog.objects.create(
            level=AuditLog.Level.WARNING,
            module="cms",
            actor_type="admin",
            actor_label=request.user.account.username,
            action="حذف نظر مشتری",
            details=author,
        )
        return Response({"message": "نظر مشتری حذف شد."})
