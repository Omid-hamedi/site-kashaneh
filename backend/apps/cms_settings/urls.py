"""URL routes for public published CMS content and admin CMS management."""
from __future__ import annotations

from django.urls import path

from .ad_templates_views import (
    AdminAdTemplateDetailView,
    AdminAdTemplateHistoryView,
    AdminAdTemplateListCreateView,
    AdminAdTemplatePolishWithAiView,
    AdminAdTemplatePreviewView,
    AdminAdTemplateSetDefaultView,
    ChatbotAdDraftDetailView,
    ChatbotAdDraftPublishView,
)
from .android_app_views import (
    AdminAndroidAppSettingsView,
    PublicAndroidAppInfoView,
    PublicAndroidAppTrackView,
    PublicAndroidBazaarRedirectView,
    PublicAndroidDirectRedirectView,
)
from .chatbot_views import (
    AdminChatbotLogsView,
    AdminChatbotSettingsView,
    AdminChatbotSuggestedQuestionDetailView,
    AdminChatbotSuggestedQuestionListCreateView,
    AdminChatbotSuggestedQuestionReorderView,
    AdminChatbotTestConnectionView,
    ChatbotConversationDetailView,
    ChatbotConversationListCreateView,
    ChatbotSendMessageView,
    ChatbotUserConfigView,
    PublicChatbotSuggestedQuestionsView,
)
from .messages_visibility_views import (
    AdminMessageDetailView,
    AdminMessageRepublishView,
    AdminMessagesListCreateView,
    AdminVisibilityDetailView,
    AdminVisibilityListUpdateView,
    AdminVisibilityResetView,
    PublicActiveMessagesView,
    PublicMessageDismissView,
    PublicMessageViewTrackView,
    PublicVisibilityRulesView,
)
from .settings_views import (
    AdminCentralConfigMaskedView,
    AdminCommissionConfigView,
    AdminSeoAnalyzeView,
    AdminSeoBulkAltView,
    AdminSeoSettingsView,
    AdminSeoSuggestView,
    AdminSiteSettingsView,
    PublicCommissionCalculateView,
    PublicCommissionConfigView,
    PublicRobotsTxtView,
    PublicSiteSettingsView,
    PublicSitemapDataView,
    PublicSitemapXmlView,
)
from .views import (
    AdminAboutAndContactView,
    AdminHeroSlideCollectionView,
    AdminHeroSlideDetailView,
    AdminHomepageView,
    AdminTestimonialCollectionView,
    AdminTestimonialDetailView,
    PublicAboutAndContactView,
    PublicHomepageView,
    PublicTestimonialsListView,
)
from .site_content_views import (
    AdminFaqDetailView,
    AdminFaqListCreateView,
    AdminFaqReorderView,
    AdminLegalDetailView,
    AdminLegalListCreateView,
    AdminLegalReorderView,
    PublicSiteContentView,
)

urlpatterns = [
    path("cms/homepage/", PublicHomepageView.as_view(), name="public-cms-homepage"),
    path("cms/testimonials/", PublicTestimonialsListView.as_view(), name="public-cms-testimonials"),
    path("cms/about-contact/", PublicAboutAndContactView.as_view(), name="public-cms-about-contact"),
    path("commission/config/", PublicCommissionConfigView.as_view(), name="public-commission-config"),
    path(
        "commission/calculate/",
        PublicCommissionCalculateView.as_view(),
        name="public-commission-calculate",
    ),
    path("settings/public/site/", PublicSiteSettingsView.as_view(), name="public-site-settings"),
    path("seo/robots.txt", PublicRobotsTxtView.as_view(), name="public-seo-robots"),
    path("seo/sitemap.json", PublicSitemapDataView.as_view(), name="public-seo-sitemap"),
    path("seo/sitemap.xml", PublicSitemapXmlView.as_view(), name="public-seo-sitemap-xml"),
    path("admin/cms/homepage/", AdminHomepageView.as_view(), name="admin-cms-homepage"),
    path(
        "admin/cms/about-contact/",
        AdminAboutAndContactView.as_view(),
        name="admin-cms-about-contact",
    ),
    path("admin/cms/slides/", AdminHeroSlideCollectionView.as_view(), name="admin-cms-slides"),
    path(
        "admin/cms/slides/<uuid:slide_id>/",
        AdminHeroSlideDetailView.as_view(),
        name="admin-cms-slide-detail",
    ),
    path(
        "admin/cms/testimonials/",
        AdminTestimonialCollectionView.as_view(),
        name="admin-cms-testimonials",
    ),
    path(
        "admin/cms/testimonials/<uuid:testimonial_id>/",
        AdminTestimonialDetailView.as_view(),
        name="admin-cms-testimonial-detail",
    ),
    path("admin/settings/site/", AdminSiteSettingsView.as_view(), name="admin-settings-site"),
    path("admin/settings/seo/", AdminSeoSettingsView.as_view(), name="admin-settings-seo"),
    path("admin/seo/analyze/", AdminSeoAnalyzeView.as_view(), name="admin-seo-analyze"),
    path("admin/seo/suggest/", AdminSeoSuggestView.as_view(), name="admin-seo-suggest"),
    path("admin/seo/bulk-alt/", AdminSeoBulkAltView.as_view(), name="admin-seo-bulk-alt"),
    path(
        "admin/settings/central/",
        AdminCentralConfigMaskedView.as_view(),
        name="admin-settings-central",
    ),
    path("admin/commission/", AdminCommissionConfigView.as_view(), name="admin-commission"),
    path("app/android/", PublicAndroidAppInfoView.as_view(), name="public-android-app-info"),
    path(
        "app/android/track/",
        PublicAndroidAppTrackView.as_view(),
        name="public-android-app-track",
    ),
    path(
        "app/android/direct/",
        PublicAndroidDirectRedirectView.as_view(),
        name="public-android-app-direct",
    ),
    path(
        "app/android/bazaar/",
        PublicAndroidBazaarRedirectView.as_view(),
        name="public-android-app-bazaar",
    ),
    path(
        "admin/app/android/",
        AdminAndroidAppSettingsView.as_view(),
        name="admin-android-app-settings",
    ),
    path("chatbot/config/", ChatbotUserConfigView.as_view(), name="chatbot-config"),
    path(
        "chatbot/conversations/",
        ChatbotConversationListCreateView.as_view(),
        name="chatbot-conversations",
    ),
    path(
        "chatbot/conversations/<uuid:conversation_id>/",
        ChatbotConversationDetailView.as_view(),
        name="chatbot-conversation-detail",
    ),
    path("chatbot/messages/", ChatbotSendMessageView.as_view(), name="chatbot-messages"),
    path(
        "chatbot/suggested-questions/",
        PublicChatbotSuggestedQuestionsView.as_view(),
        name="chatbot-suggested-questions",
    ),
    path(
        "admin/chatbot/settings/",
        AdminChatbotSettingsView.as_view(),
        name="admin-chatbot-settings",
    ),
    path(
        "admin/chatbot/test/",
        AdminChatbotTestConnectionView.as_view(),
        name="admin-chatbot-test",
    ),
    path("admin/chatbot/logs/", AdminChatbotLogsView.as_view(), name="admin-chatbot-logs"),
    path(
        "admin/chatbot/suggested-questions/",
        AdminChatbotSuggestedQuestionListCreateView.as_view(),
        name="admin-chatbot-suggested-questions",
    ),
    path(
        "admin/chatbot/suggested-questions/reorder/",
        AdminChatbotSuggestedQuestionReorderView.as_view(),
        name="admin-chatbot-suggested-questions-reorder",
    ),
    path(
        "admin/chatbot/suggested-questions/<uuid:question_id>/",
        AdminChatbotSuggestedQuestionDetailView.as_view(),
        name="admin-chatbot-suggested-question-detail",
    ),
    path("messages/active/", PublicActiveMessagesView.as_view(), name="public-messages-active"),
    path(
        "messages/<uuid:message_id>/view/",
        PublicMessageViewTrackView.as_view(),
        name="public-message-view-track",
    ),
    path(
        "messages/<uuid:message_id>/dismiss/",
        PublicMessageDismissView.as_view(),
        name="public-message-dismiss",
    ),
    path(
        "admin/messages/",
        AdminMessagesListCreateView.as_view(),
        name="admin-messages-list-create",
    ),
    path(
        "admin/messages/<uuid:message_id>/",
        AdminMessageDetailView.as_view(),
        name="admin-message-detail",
    ),
    path(
        "admin/messages/<uuid:message_id>/republish/",
        AdminMessageRepublishView.as_view(),
        name="admin-message-republish",
    ),
    path("visibility/", PublicVisibilityRulesView.as_view(), name="public-visibility-rules"),
    path(
        "admin/visibility/",
        AdminVisibilityListUpdateView.as_view(),
        name="admin-visibility-list-update",
    ),
    path(
        "admin/visibility/reset/",
        AdminVisibilityResetView.as_view(),
        name="admin-visibility-reset",
    ),
    path(
        "admin/visibility/<str:section_key>/",
        AdminVisibilityDetailView.as_view(),
        name="admin-visibility-detail",
    ),
    path(
        "admin/ad-templates/",
        AdminAdTemplateListCreateView.as_view(),
        name="admin-ad-templates-list-create",
    ),
    path(
        "admin/ad-templates/preview/",
        AdminAdTemplatePreviewView.as_view(),
        name="admin-ad-templates-preview",
    ),
    path(
        "admin/ad-templates/polish-with-ai/",
        AdminAdTemplatePolishWithAiView.as_view(),
        name="admin-ad-templates-polish-with-ai",
    ),
    path(
        "admin/ad-templates/history/",
        AdminAdTemplateHistoryView.as_view(),
        name="admin-ad-templates-history",
    ),
    path(
        "admin/ad-templates/<uuid:template_id>/",
        AdminAdTemplateDetailView.as_view(),
        name="admin-ad-template-detail",
    ),
    path(
        "admin/ad-templates/<uuid:template_id>/set-default/",
        AdminAdTemplateSetDefaultView.as_view(),
        name="admin-ad-template-set-default",
    ),
    path(
        "chatbot/ad-drafts/<uuid:draft_id>/",
        ChatbotAdDraftDetailView.as_view(),
        name="chatbot-ad-draft-detail",
    ),
    path(
        "chatbot/ad-drafts/<uuid:draft_id>/publish/",
        ChatbotAdDraftPublishView.as_view(),
        name="chatbot-ad-draft-publish",
    ),
    path("content/public/", PublicSiteContentView.as_view(), name="public-site-content"),
    path("admin/site-content/faqs/", AdminFaqListCreateView.as_view(), name="admin-site-content-faqs"),
    path(
        "admin/site-content/faqs/reorder/",
        AdminFaqReorderView.as_view(),
        name="admin-site-content-faqs-reorder",
    ),
    path(
        "admin/site-content/faqs/<uuid:faq_id>/",
        AdminFaqDetailView.as_view(),
        name="admin-site-content-faq-detail",
    ),
    path(
        "admin/site-content/legal/",
        AdminLegalListCreateView.as_view(),
        name="admin-site-content-legal",
    ),
    path(
        "admin/site-content/legal/reorder/",
        AdminLegalReorderView.as_view(),
        name="admin-site-content-legal-reorder",
    ),
    path(
        "admin/site-content/legal/<uuid:item_id>/",
        AdminLegalDetailView.as_view(),
        name="admin-site-content-legal-detail",
    ),
]
