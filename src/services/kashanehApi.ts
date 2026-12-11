import {
  INITIAL_ABOUT_CONTACT_CONFIG,
  INITIAL_ADMIN_SESSIONS,
  INITIAL_ANDROID_APP_CONFIG,
  INITIAL_CODE_HISTORY,
  INITIAL_CONFIDENTIAL_LOGS,
  INITIAL_CUSTOMER_REQUESTS,
  INITIAL_HOMEPAGE_CONFIG,
  INITIAL_LOCATIONS,
  INITIAL_LOGS,
  INITIAL_PREFIX_CONFIGS,
  INITIAL_PROPERTIES,
  INITIAL_PUBLICATION_HISTORY,
  INITIAL_SEO,
  INITIAL_SITE_SETTINGS,
  INITIAL_SOCIAL_CHANNELS,
  INITIAL_USER_LOGIN_EVENTS,
  INITIAL_USERS,
} from './seedData';
import {
  ApiRequestError,
  drfFetch,
  getApiBaseUrl,
  getStoredAccessToken,
  isRemoteBackendConfigured,
  sameOriginFetch,
  uploadFormDataWithProgress,
} from './httpClient';
import {
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  categoryLabel,
  dealTypeLabel,
  prefixFromCategory,
} from '../lib/formatters';
import { dateToJalali, formatJalaliMonthYear, parseAnyDate } from '../lib/jalali';
import type {
  AboutContactConfig,
  AboutServiceCard,
  AdTemplate,
  AdTemplateAuditLogItem,
  AdTemplateDealScope,
  AdTemplateDealType,
  AdTemplateFieldCatalogItem,
  AdTemplateFieldConfig,
  AdTemplatePreviewResult,
  AdTemplateWritePayload,
  AdminCrudAction,
  AdminOverviewStats,
  AdminPanelPreferences,
  AdminPermissionKey,
  AdminSecuritySession,
  AdminStandaloneActionKey,
  AndroidAppDownloadConfig,
  AndroidAppDownloadStats,
  AndroidAppTrackAction,
  AndroidAppUpdatePayload,
  AnnouncementAudience,
  AnnouncementBehaviorMode,
  AnnouncementCatalog,
  AnnouncementDisplayMode,
  AnnouncementMessage,
  AnnouncementPublishStatus,
  AnnouncementType,
  AnnouncementAppearanceTheme,
  AnnouncementWritePayload,
  AuthSession,
  BotConnectionCheckResult,
  BotPlatform,
  BotPreviewResult,
  CategoryInfo,
  ChatbotAdDraft,
  ChatbotAdminSettings,
  ChatbotAdminUpdatePayload,
  ChatbotConnectionStatus,
  ChatbotConversationItem,
  ChatbotLogsResponse,
  ChatbotMessageItem,
  ChatbotProvider,
  ChatbotPublicConfig,
  ChatbotSuggestedQuestion,
  ChatbotTestResult,
  ChatbotUsageLogItem,
  CodeHistoryEntry,
  CodingDependencyInfo,
  CodingTemplate,
  ConfidentialAccessLog,
  CrudGrantMap,
  CustomAdminRole,
  CustomerAdRequest,
  CustomerRequestStatus,
  DealType,
  ExternalConnectionEvent,
  ExternalConnectionsOverview,
  ExternalServiceProfile,
  GranularPermissionsPayload,
  HomepageConfig,
  LocationItem,
  MediaAsset,
  MediaBatchActionResult,
  MediaDependencyInfo,
  MediaLinkedProperty,
  MtprotoSupportInfo,
  NeshanReverseResult,
  NeshanSearchResult,
  NextPropertyCodePreview,
  PaginatedResponse,
  PanelLayoutGroup,
  Property,
  PropertyConfidentialInfo,
  PropertyFilters,
  PropertyLocationAdmin,
  PropertyLocationPublic,
  PropertyPrefix,
  PropertyStatus,
  PropertyTypePrefixConfig,
  ProxyProtocolCapability,
  PublicationHistoryItem,
  PublishJobStatus,
  RoleAuditLogItem,
  SavedLocationItem,
  SeoAnalysisResult,
  SeoSettings,
  SeoSuggestionResult,
  SiteSettings,
  SocialChannelConfig,
  SystemLog,
  TelegramProxyConfig,
  TelegramProxyEndpoint,
  TelegramProxyProbeResult,
  TelegramProxyProtocol,
  TelegramProxyWritePayload,
  TelethonChannelConfig,
  TelethonWritePayload,
  UiVisibilityCategory,
  UiVisibilityCategoryOption,
  UiVisibilityRule,
  UiVisibilityUpdateItem,
  UserAccount,
  UserLoginEvent,
  UserLoginEventSummary,
  UserRole,
} from '../types/kashaneh';
import { ADMIN_ACTION_KEYS, ADMIN_PERMISSION_KEYS } from '../types/kashaneh';

const STORAGE_KEYS = {
  properties: 'kashaneh_properties_v3',
  adminExactLocations: 'kashaneh_admin_exact_locations_v1',
  users: 'kashaneh_users_v3',
  media: 'kashaneh_media_v3',
  seo: 'kashaneh_seo_v3',
  logs: 'kashaneh_logs_v3',
  settings: 'kashaneh_settings_v3',
  favorites: 'kashaneh_favorites_v3',
  passwords: 'kashaneh_passwords_v3',
  prefixes: 'kashaneh_prefixes_v3',
  codeHistory: 'kashaneh_code_history_v3',
  homepage: 'kashaneh_homepage_v3',
  social: 'kashaneh_social_v3',
  pubHistory: 'kashaneh_pub_history_v3',
  confidentialLogs: 'kashaneh_confidential_logs_v3',
  customerRequests: 'kashaneh_customer_requests_v3',
  adminSessions: 'kashaneh_admin_sessions_v3',
  androidApp: 'kashaneh_android_app_v1',
  chatbotSettings: 'kashaneh_chatbot_settings_v1',
  chatbotConversations: 'kashaneh_chatbot_conversations_v1',
  chatbotLogs: 'kashaneh_chatbot_logs_v1',
};

function coarsenPublicCoord(value: number): number {
  return Number(value.toFixed(2));
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore restricted storage errors
  }
}

function appendLocalLog(
  level: SystemLog['level'],
  module: SystemLog['module'],
  actor: string,
  action: string,
  details: string
): void {
  const logs = readStorage<SystemLog[]>(STORAGE_KEYS.logs, INITIAL_LOGS);
  const next: SystemLog = {
    id: `log-${Date.now()}`,
    timestamp: new Date().toISOString(),
    level,
    module,
    actor,
    action,
    details,
  };
  writeStorage(STORAGE_KEYS.logs, [next, ...logs].slice(0, 120));
}

function getDefaultPasswords(): Record<string, string> {
  return readStorage<Record<string, string>>(STORAGE_KEYS.passwords, {
    admin: 'Kashaneh@1404',
    editor: 'Editor@1404',
    '09140000001': 'Kashaneh@1404',
    '09140000002': 'Editor@1404',
    '09140000099': 'User@1404',
  });
}

function effectivePropertyPrice(p: Property): number {
  if (p.dealType === 'sale' || p.dealType === 'presale' || p.dealType === 'partnership') {
    return p.price;
  }
  if (p.dealType === 'mortgage') return p.deposit;
  return p.deposit + p.monthlyRent * 33;
}

const DEFAULT_OFFICE_ADVISOR = {
  id: 'office-kashaneh',
  name: 'دفتر مرکزی املاک کاشانه',
  title: 'مشاوره رسمی معاملات املاک',
  phone: '',
  email: '',
};

const EMPTY_CONFIDENTIAL = {
  ownerName: '',
  ownerPhone: '',
  exactAddress: '',
  internalNotes: '',
  negotiationHistory: [],
};

function normalizeRemoteProperty(raw: Record<string, unknown>): Property {
  const pricing = (raw.pricing as Record<string, unknown> | undefined) ?? {};
  const dynamicFields = Array.isArray(raw.dynamic_fields)
    ? (raw.dynamic_fields as Array<Record<string, unknown>>)
    : [];
  const rawMedia = Array.isArray(raw.media)
    ? (raw.media as Array<Record<string, unknown>>)
    : Array.isArray(raw.images)
    ? (raw.images as Array<Record<string, unknown>>)
    : [];

  const findDynamicVal = (key: string): unknown =>
    dynamicFields.find((f) => f.key === key)?.value;
  const findDynamicDisplay = (key: string): string | undefined => {
    const val = dynamicFields.find((f) => f.key === key)?.display;
    return val !== undefined && val !== null ? String(val) : undefined;
  };

  const featuresFromDyn = dynamicFields
    .filter((f) => f.value === true && typeof f.label === 'string')
    .map((f) => String(f.label));

  const categorySlug = String(raw.category ?? 'apartment') as Property['category'];
  const coords = raw.coordinates as Record<string, unknown> | undefined;
  const rawPubLat = raw.public_latitude ?? raw.publicLatitude ?? coords?.lat;
  const rawPubLng = raw.public_longitude ?? raw.publicLongitude ?? coords?.lng;
  const parsedPubLat =
    typeof rawPubLat === 'number' && Number.isFinite(rawPubLat)
      ? coarsenPublicCoord(rawPubLat)
      : null;
  const parsedPubLng =
    typeof rawPubLng === 'number' && Number.isFinite(rawPubLng)
      ? coarsenPublicCoord(rawPubLng)
      : null;
  const hasPubCoords = parsedPubLat !== null && parsedPubLng !== null;
  const locationSelected =
    raw.location_selected !== undefined
      ? Boolean(raw.location_selected) && hasPubCoords
      : raw.locationSelected !== undefined
      ? Boolean(raw.locationSelected) && hasPubCoords
      : hasPubCoords;

  return {
    id: String(raw.id ?? ''),
    code: String(raw.code ?? ''),
    prefix: String(raw.prefix ?? prefixFromCategory(categorySlug)),
    slug: String(raw.slug ?? raw.code ?? raw.id ?? ''),
    title: String(raw.title ?? ''),
    dealType: String(raw.deal_type ?? raw.dealType ?? 'sale') as Property['dealType'],
    category: categorySlug,
    status: String(raw.status ?? 'active') as Property['status'],
    price: Number(pricing.price ?? raw.price ?? 0) || 0,
    deposit: Number(pricing.deposit ?? raw.deposit ?? 0) || 0,
    monthlyRent: Number(pricing.monthly_rent ?? raw.monthlyRent ?? 0) || 0,
    pricePerMeter: Number(pricing.price_per_meter ?? raw.pricePerMeter ?? 0) || 0,
    area: raw.area !== undefined && raw.area !== null ? Number(raw.area) : undefined,
    landArea:
      raw.land_area !== undefined && raw.land_area !== null
        ? Number(raw.land_area)
        : raw.landArea !== undefined && raw.landArea !== null
        ? Number(raw.landArea)
        : undefined,
    bedrooms:
      typeof raw.bedrooms === 'number'
        ? raw.bedrooms
        : typeof findDynamicVal('bedrooms') === 'number'
        ? (findDynamicVal('bedrooms') as number)
        : undefined,
    floor:
      typeof raw.floor === 'number'
        ? raw.floor
        : typeof findDynamicVal('floor') === 'number'
        ? (findDynamicVal('floor') as number)
        : undefined,
    yearBuilt:
      typeof raw.yearBuilt === 'number'
        ? raw.yearBuilt
        : typeof findDynamicVal('year_built') === 'number'
        ? (findDynamicVal('year_built') as number)
        : undefined,
    documentType:
      typeof raw.documentType === 'string'
        ? raw.documentType
        : findDynamicDisplay('document_type'),
    city: String(raw.city ?? 'تبریز'),
    province: String(raw.province ?? 'آذربایجان شرقی'),
    district: String(raw.district ?? ''),
    publicLocationLabel: String(
      raw.public_location_label ?? raw.publicLocationLabel ?? `${String(raw.city ?? 'تبریز')}${raw.district ? `، ${String(raw.district)}` : ''}`
    ),
    locationSelected,
    publicLatitude: locationSelected ? parsedPubLat : null,
    publicLongitude: locationSelected ? parsedPubLng : null,
    coordinates:
      locationSelected && parsedPubLat !== null && parsedPubLng !== null
        ? { lat: parsedPubLat, lng: parsedPubLng }
        : undefined,
    description: String(raw.description ?? ''),
    features: Array.isArray(raw.features)
      ? (raw.features as string[])
      : featuresFromDyn,
    images: rawMedia.map((m, idx) => {
      const rawUrl = String(m.url ?? m.optimized_url ?? m.thumbnail_url ?? '');
      const base = getApiBaseUrl();
      const resolvedUrl = rawUrl.startsWith('/api/') && base ? `${base}${rawUrl}` : rawUrl;
      return {
        id: String(m.id ?? `img-${idx}`),
        url: resolvedUrl,
        alt: String(m.alt ?? m.alt_text ?? raw.title ?? 'تصویر ملک'),
        isPrimary: Boolean(m.isPrimary ?? m.is_primary ?? idx === 0),
        order: typeof m.order === 'number' ? m.order : typeof m.sort_order === 'number' ? m.sort_order : idx,
      };
    }),
    advisor: (raw.advisor as Property['advisor']) ?? DEFAULT_OFFICE_ADVISOR,
    assigneeName: raw.assignee_username ? String(raw.assignee_username) : undefined,
    confidential: (raw.confidential as Property['confidential']) ?? EMPTY_CONFIDENTIAL,
    isFeatured: Boolean(raw.is_featured ?? raw.isFeatured),
    viewsCount: Number(raw.views_count ?? raw.viewsCount ?? 0) || 0,
    expiresAt: raw.expires_at ? String(raw.expires_at) : undefined,
    seoTitle: raw.seo_title ? String(raw.seo_title) : raw.seoTitle ? String(raw.seoTitle) : undefined,
    seoDescription: raw.seo_description
      ? String(raw.seo_description)
      : raw.seoDescription
      ? String(raw.seoDescription)
      : undefined,
    seoKeywords: Array.isArray(raw.seo_keywords ?? raw.seoKeywords)
      ? ((raw.seo_keywords ?? raw.seoKeywords) as unknown[]).map((k) => String(k)).filter(Boolean)
      : undefined,
    ogTitle: raw.og_title ? String(raw.og_title) : raw.ogTitle ? String(raw.ogTitle) : undefined,
    ogDescription: raw.og_description
      ? String(raw.og_description)
      : raw.ogDescription
      ? String(raw.ogDescription)
      : undefined,
    ogImageUrl: raw.og_image_url
      ? String(raw.og_image_url)
      : raw.ogImageUrl
      ? String(raw.ogImageUrl)
      : undefined,
    canonicalUrl: raw.canonical_url
      ? String(raw.canonical_url)
      : raw.canonicalUrl
      ? String(raw.canonicalUrl)
      : undefined,
    schemaType: raw.schema_type
      ? String(raw.schema_type)
      : raw.schemaType
      ? String(raw.schemaType)
      : undefined,
    noIndex: Boolean(raw.no_index ?? raw.noIndex ?? false),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? new Date().toISOString()),
  };
}

function normalizeAdTemplateField(raw: Record<string, unknown>, idx: number): AdTemplateFieldConfig {
  return {
    id: String(raw.id ?? `fld_${idx}`),
    fieldKey: String(raw.field_key ?? raw.fieldKey ?? ''),
    label: String(raw.label ?? ''),
    enabled: Boolean(raw.enabled ?? true),
    showLabel: raw.show_label !== undefined ? Boolean(raw.show_label) : Boolean(raw.showLabel ?? true),
    prefixText: String(raw.prefix_text ?? raw.prefixText ?? ''),
    suffixText: String(raw.suffix_text ?? raw.suffixText ?? ''),
    staticValue: String(raw.static_value ?? raw.staticValue ?? ''),
    dealScope: String(raw.deal_scope ?? raw.dealScope ?? 'all') as AdTemplateDealScope,
    booleanTrueText: String(raw.boolean_true_text ?? raw.booleanTrueText ?? 'دارد'),
    booleanFalseText: String(raw.boolean_false_text ?? raw.booleanFalseText ?? 'ندارد'),
    sourceType: String(raw.source_type ?? raw.sourceType ?? 'auto'),
  };
}

function normalizeAdTemplate(raw: Record<string, unknown>): AdTemplate {
  const rawFields = Array.isArray(raw.fields_config ?? raw.fieldsConfig)
    ? ((raw.fields_config ?? raw.fieldsConfig) as Array<Record<string, unknown>>)
    : [];
  return {
    id: String(raw.id ?? ''),
    key: String(raw.key ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    categorySlug: String(raw.category_slug ?? raw.categorySlug ?? ''),
    dealType: String(raw.deal_type ?? raw.dealType ?? 'sale_presale') as AdTemplateDealType,
    isActive: Boolean(raw.is_active ?? raw.isActive ?? true),
    isDefault: Boolean(raw.is_default ?? raw.isDefault),
    isSystemCore: Boolean(raw.is_system_core ?? raw.isSystemCore),
    headerText: String(raw.header_text ?? raw.headerText ?? ''),
    footerText: String(raw.footer_text ?? raw.footerText ?? ''),
    dividerText: String(raw.divider_text ?? raw.dividerText ?? '------------------------'),
    includeContactInfo: Boolean(raw.include_contact_info ?? raw.includeContactInfo ?? true),
    includeSocialLinks: Boolean(raw.include_social_links ?? raw.includeSocialLinks ?? true),
    includeSiteUrl: Boolean(raw.include_site_url ?? raw.includeSiteUrl ?? true),
    fieldsConfig: rawFields.map(normalizeAdTemplateField),
    sortOrder: Number(raw.sort_order ?? raw.sortOrder ?? 100) || 100,
    createdByLabel: String(raw.created_by_label ?? raw.createdByLabel ?? 'system'),
    updatedByLabel: String(raw.updated_by_label ?? raw.updatedByLabel ?? 'system'),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? new Date().toISOString()),
  };
}

function toAdTemplateSnakePayload(payload: Partial<AdTemplateWritePayload>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (payload.key !== undefined) out.key = payload.key;
  if (payload.name !== undefined) out.name = payload.name;
  if (payload.description !== undefined) out.description = payload.description;
  if (payload.categorySlug !== undefined) out.category_slug = payload.categorySlug;
  if (payload.dealType !== undefined) out.deal_type = payload.dealType;
  if (payload.isActive !== undefined) out.is_active = payload.isActive;
  if (payload.isDefault !== undefined) out.is_default = payload.isDefault;
  if (payload.headerText !== undefined) out.header_text = payload.headerText;
  if (payload.footerText !== undefined) out.footer_text = payload.footerText;
  if (payload.dividerText !== undefined) out.divider_text = payload.dividerText;
  if (payload.includeContactInfo !== undefined) out.include_contact_info = payload.includeContactInfo;
  if (payload.includeSocialLinks !== undefined) out.include_social_links = payload.includeSocialLinks;
  if (payload.includeSiteUrl !== undefined) out.include_site_url = payload.includeSiteUrl;
  if (payload.sortOrder !== undefined) out.sort_order = payload.sortOrder;
  if (payload.fieldsConfig !== undefined) {
    out.fields_config = payload.fieldsConfig.map((f) => ({
      id: f.id,
      field_key: f.fieldKey,
      label: f.label,
      enabled: f.enabled,
      show_label: f.showLabel,
      prefix_text: f.prefixText,
      suffix_text: f.suffixText,
      static_value: f.staticValue,
      deal_scope: f.dealScope,
      boolean_true_text: f.booleanTrueText,
      boolean_false_text: f.booleanFalseText,
      source_type: f.sourceType,
    }));
  }
  return out;
}

function normalizeChatbotAdDraft(raw: Record<string, unknown>): ChatbotAdDraft {
  const rendered = String(raw.rendered_text ?? raw.renderedText ?? '');
  const edited = String(raw.edited_text ?? raw.editedText ?? '');
  return {
    id: String(raw.id ?? ''),
    conversationId: raw.conversation_id
      ? String(raw.conversation_id)
      : raw.conversationId
      ? String(raw.conversationId)
      : null,
    templateId: raw.template_id
      ? String(raw.template_id)
      : raw.templateId
      ? String(raw.templateId)
      : null,
    templateKey: String(raw.template_key ?? raw.templateKey ?? ''),
    templateName: String(raw.template_name ?? raw.templateName ?? ''),
    propertyId: raw.property_id
      ? String(raw.property_id)
      : raw.propertyId
      ? String(raw.propertyId)
      : null,
    propertyCode: String(raw.property_code ?? raw.propertyCode ?? ''),
    categorySlug: String(raw.category_slug ?? raw.categorySlug ?? ''),
    dealType: String(raw.deal_type ?? raw.dealType ?? ''),
    renderedText: rendered,
    editedText: edited,
    effectiveText: String(raw.effective_text ?? raw.effectiveText ?? (edited || rendered)),
    status: String(raw.status ?? 'draft'),
    publishedPlatforms: Array.isArray(raw.published_platforms ?? raw.publishedPlatforms)
      ? ((raw.published_platforms ?? raw.publishedPlatforms) as unknown[]).map((x) => String(x))
      : [],
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? new Date().toISOString()),
  };
}


function normalizeRemotePaginatedProperties(
  raw: Record<string, unknown>
): PaginatedResponse<Property> {
  const results = Array.isArray(raw.results)
    ? (raw.results as Array<Record<string, unknown>>).map(normalizeRemoteProperty)
    : [];
  const pageSize = Number(raw.pageSize ?? raw.page_size ?? 9) || 9;
  const count = Number(raw.count ?? results.length) || 0;
  return {
    results,
    count,
    page: Number(raw.page ?? 1) || 1,
    pageSize,
    totalPages: Number(raw.totalPages ?? raw.total_pages ?? Math.max(1, Math.ceil(count / pageSize))) || 1,
  };
}

function normalizeRemoteCategory(raw: Record<string, unknown>): CategoryInfo {
  const slug = String(raw.slug ?? 'apartment') as CategoryInfo['slug'];
  const title = String(raw.title ?? raw.title_fa ?? categoryLabel(slug));
  const prefix = String(raw.prefix ?? prefixFromCategory(slug));
  return {
    slug,
    routePath: String(raw.routePath ?? raw.route_path ?? `/properties/category/${slug}`),
    prefix,
    title,
    subtitle: String(raw.subtitle ?? raw.subtitle_fa ?? `کدهای ${prefix}`),
    description: String(raw.description ?? raw.description_fa ?? `فهرست فایل های فعال در دسته ${title}`),
    allowedDeals: (Array.isArray(raw.allowedDeals)
      ? raw.allowedDeals
      : Array.isArray(raw.allowed_deals)
      ? raw.allowed_deals
      : allowedDealTypesForCategory(slug)) as CategoryInfo['allowedDeals'],
    count: Number(raw.count ?? 0) || 0,
  };
}

function normalizeRemoteHomepageConfig(raw: Record<string, unknown>): HomepageConfig {
  const hp = (raw.homepage as Record<string, unknown> | undefined) ?? raw;
  const slidesRaw = Array.isArray(raw.hero_slides)
    ? (raw.hero_slides as Array<Record<string, unknown>>)
    : Array.isArray(hp.heroSlides)
    ? (hp.heroSlides as Array<Record<string, unknown>>)
    : [];
  const testimonialsRaw = Array.isArray(raw.testimonials)
    ? (raw.testimonials as Array<Record<string, unknown>>)
    : Array.isArray(hp.testimonials)
    ? (hp.testimonials as Array<Record<string, unknown>>)
    : [];

  return {
    ...INITIAL_HOMEPAGE_CONFIG,
    heroBadgeText: String(hp.hero_badge_text ?? hp.heroBadgeText ?? INITIAL_HOMEPAGE_CONFIG.heroBadgeText),
    featuredTitle: String(hp.featured_title ?? hp.featuredTitle ?? INITIAL_HOMEPAGE_CONFIG.featuredTitle),
    featuredSubtitle: String(hp.featured_subtitle ?? hp.featuredSubtitle ?? INITIAL_HOMEPAGE_CONFIG.featuredSubtitle),
    latestTitle: String(hp.latest_title ?? hp.latestTitle ?? INITIAL_HOMEPAGE_CONFIG.latestTitle),
    aboutHeading: String(hp.about_heading ?? hp.aboutHeading ?? INITIAL_HOMEPAGE_CONFIG.aboutHeading),
    aboutSummary: String(hp.about_summary ?? hp.aboutSummary ?? INITIAL_HOMEPAGE_CONFIG.aboutSummary),
    aboutHistoryText: String(hp.about_history_text ?? hp.aboutHistoryText ?? INITIAL_HOMEPAGE_CONFIG.aboutHistoryText),
    footerTagline: String(hp.footer_tagline ?? hp.footerTagline ?? INITIAL_HOMEPAGE_CONFIG.footerTagline),
    footerLegalNote: String(hp.footer_legal_note ?? hp.footerLegalNote ?? INITIAL_HOMEPAGE_CONFIG.footerLegalNote),
    featuredPropertyIds: Array.isArray(hp.featured_property_ids)
      ? (hp.featured_property_ids as string[])
      : Array.isArray(hp.featuredPropertyIds)
      ? (hp.featuredPropertyIds as string[])
      : [],
    latestPropertyIds: Array.isArray(hp.latest_property_ids)
      ? (hp.latest_property_ids as string[])
      : Array.isArray(hp.latestPropertyIds)
      ? (hp.latestPropertyIds as string[])
      : [],
    sectionsLayout: Array.isArray(raw.sections_layout)
      ? (raw.sections_layout as string[])
      : ['properties', 'categories_with_featured', 'locations', 'latest', 'about', 'testimonials'],
    featuredCount: typeof raw.featured_count === 'number' ? raw.featured_count : undefined,
    regularProperties: Array.isArray(raw.regular_properties)
      ? (raw.regular_properties as Array<Record<string, unknown>>).map(normalizeRemoteProperty)
      : undefined,
    featuredProperties: Array.isArray(raw.featured_properties)
      ? (raw.featured_properties as Array<Record<string, unknown>>)
          .map(normalizeRemoteProperty)
          .filter((item) => item.isFeatured)
      : undefined,
    latestProperties: Array.isArray(raw.latest_properties)
      ? (raw.latest_properties as Array<Record<string, unknown>>).map(normalizeRemoteProperty)
      : undefined,
    heroSlides:
      slidesRaw.length > 0
        ? slidesRaw.map((s, idx) => ({
            id: String(s.id ?? `slide-${idx}`),
            title: String(s.title ?? ''),
            subtitle: String(s.subtitle ?? ''),
            ctaLabel: String(s.cta_label ?? s.ctaLabel ?? 'مشاهده همه ملک ها'),
            ctaLink: String(s.cta_link ?? s.ctaLink ?? '/properties'),
            imageUrl: String(s.image_url ?? s.imageUrl ?? INITIAL_HOMEPAGE_CONFIG.heroSlides[0].imageUrl),
            propertyCode: s.property_code ? String(s.property_code) : undefined,
          }))
        : INITIAL_HOMEPAGE_CONFIG.heroSlides,
    testimonials: testimonialsRaw.map((t, idx) => ({
      id: String(t.id ?? `test-${idx}`),
      authorName: String(t.author_name ?? t.authorName ?? ''),
      roleOrDistrict: String(t.role_or_district ?? t.roleOrDistrict ?? ''),
      dealSummary: String(t.deal_summary ?? t.dealSummary ?? ''),
      quote: String(t.quote ?? ''),
      approved: t.approved === undefined ? true : Boolean(t.approved),
    })),
  };
}

function buildPropertyQueryParams(filters: PropertyFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('search', filters.q);
  if (filters.code) params.set('code', filters.code);
  if (filters.dealType && filters.dealType !== 'all') params.set('deal_type', filters.dealType);
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.city) params.set('city', filters.city);
  if (filters.district) params.set('district', filters.district);
  if (typeof filters.minPrice === 'number' && filters.minPrice > 0) params.set('min_price', String(filters.minPrice));
  if (typeof filters.maxPrice === 'number' && filters.maxPrice > 0) params.set('max_price', String(filters.maxPrice));
  if (typeof filters.minDeposit === 'number' && filters.minDeposit > 0) params.set('min_deposit', String(filters.minDeposit));
  if (typeof filters.maxDeposit === 'number' && filters.maxDeposit > 0) params.set('max_deposit', String(filters.maxDeposit));
  if (typeof filters.minRent === 'number' && filters.minRent > 0) params.set('min_rent', String(filters.minRent));
  if (typeof filters.maxRent === 'number' && filters.maxRent > 0) params.set('max_rent', String(filters.maxRent));
  if (typeof filters.minArea === 'number' && filters.minArea > 0) params.set('min_area', String(filters.minArea));
  if (typeof filters.maxArea === 'number' && filters.maxArea > 0) params.set('max_area', String(filters.maxArea));
  if (typeof filters.bedrooms === 'number' && filters.bedrooms > 0) params.set('bedrooms', String(filters.bedrooms));
  if (typeof filters.minYear === 'number' && filters.minYear > 0) params.set('min_year', String(filters.minYear));
  if (typeof filters.maxYear === 'number' && filters.maxYear > 0) params.set('max_year', String(filters.maxYear));
  if (filters.documentType) params.set('document_type', filters.documentType);
  if (filters.floor) params.set('floor', filters.floor);
  if (filters.facilities && filters.facilities.length > 0) params.set('facilities', filters.facilities.join(','));
  if (filters.onlyWithPhotos) params.set('has_photos', 'true');
  if (filters.onlySpecial === true) params.set('is_featured', 'true');
  else if (filters.onlySpecial === false) params.set('is_featured', 'false');
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.pageSize) params.set('page_size', String(filters.pageSize));
  return params;
}

export const kashanehApi = {
  // ---------------- PUBLIC PROPERTIES ----------------
  async listFeaturedProperties(filters: PropertyFilters = {}): Promise<PaginatedResponse<Property>> {
    if (isRemoteBackendConfigured()) {
      const params = buildPropertyQueryParams({ ...filters, onlySpecial: undefined });
      const query = params.toString();
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/properties/featured/${query ? `?${query}` : ''}`
      );
      const normalized = normalizeRemotePaginatedProperties(raw);
      return {
        ...normalized,
        results: normalized.results.filter((p) => p.isFeatured),
      };
    }

    return this.listProperties({
      ...filters,
      onlySpecial: true,
      includeAllStatuses: false,
    });
  },

  async listProperties(filters: PropertyFilters = {}): Promise<PaginatedResponse<Property>> {
    if (isRemoteBackendConfigured()) {
      if (filters.includeAllStatuses) {
        const params = new URLSearchParams();
        if (filters.q) params.set('search', filters.q);
        if (filters.category && filters.category !== 'all') params.set('category', filters.category);
        const query = params.toString();
        const rawList = await drfFetch<Array<Record<string, unknown>>>(
          `/api/v1/admin/properties/${query ? `?${query}` : ''}`
        );
        let mapped = rawList.map(normalizeRemoteProperty);
        if (filters.dealType && filters.dealType !== 'all') {
          mapped = mapped.filter((p) => p.dealType === filters.dealType);
        }
        if (filters.onlySpecial === true) mapped = mapped.filter((p) => p.isFeatured);
        else if (filters.onlySpecial === false) mapped = mapped.filter((p) => !p.isFeatured);
        const page = Math.max(1, filters.page ?? 1);
        const pageSize = Math.max(1, filters.pageSize ?? 50);
        const count = mapped.length;
        const totalPages = Math.max(1, Math.ceil(count / pageSize));
        const safePage = Math.min(page, totalPages);
        const start = (safePage - 1) * pageSize;
        return {
          results: mapped.slice(start, start + pageSize),
          count,
          page: safePage,
          pageSize,
          totalPages,
        };
      }
      if (filters.onlySpecial === true) {
        return this.listFeaturedProperties(filters);
      }
      const params = buildPropertyQueryParams(filters);
      const query = params.toString();
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/properties/${query ? `?${query}` : ''}`
      );
      return normalizeRemotePaginatedProperties(raw);
    }

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    let filtered = filters.includeAllStatuses
      ? [...all]
      : all.filter((item) => item.status === 'active');

    if (filters.onlySpecial === true) {
      filtered = filtered.filter((p) => p.isFeatured === true);
    } else if (filters.onlySpecial === false) {
      filtered = filtered.filter((p) => !p.isFeatured);
    }

    if (filters.onlyWithPhotos) {
      filtered = filtered.filter((p) => p.images && p.images.length > 0);
    }

    if (filters.q?.trim()) {
      const needle = filters.q.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(needle) ||
          p.district.toLowerCase().includes(needle) ||
          p.city.toLowerCase().includes(needle) ||
          p.code.toLowerCase().includes(needle) ||
          p.description.toLowerCase().includes(needle)
      );
    }

    if (filters.code?.trim()) {
      const c = filters.code.trim().toLowerCase();
      filtered = filtered.filter((p) => p.code.toLowerCase().includes(c));
    }

    if (filters.dealType && filters.dealType !== 'all') {
      filtered = filtered.filter((p) => p.dealType === filters.dealType);
    }
    if (filters.category && filters.category !== 'all') {
      filtered = filtered.filter((p) => p.category === filters.category);
    }
    if (filters.province?.trim()) {
      filtered = filtered.filter((p) => (p.province ?? 'آذربایجان شرقی').includes(filters.province!.trim()));
    }
    if (filters.city?.trim() && filters.city !== 'all') {
      filtered = filtered.filter((p) => p.city === filters.city);
    }
    if (filters.district?.trim() && filters.district !== 'all') {
      filtered = filtered.filter((p) => p.district.includes(filters.district!.trim()));
    }

    if (typeof filters.minPrice === 'number' && filters.minPrice > 0) {
      filtered = filtered.filter((p) => effectivePropertyPrice(p) >= filters.minPrice!);
    }
    if (typeof filters.maxPrice === 'number' && filters.maxPrice > 0) {
      filtered = filtered.filter((p) => effectivePropertyPrice(p) <= filters.maxPrice!);
    }
    if (typeof filters.minDeposit === 'number' && filters.minDeposit > 0) {
      filtered = filtered.filter((p) => p.deposit >= filters.minDeposit!);
    }
    if (typeof filters.maxDeposit === 'number' && filters.maxDeposit > 0) {
      filtered = filtered.filter((p) => p.deposit <= filters.maxDeposit!);
    }
    if (typeof filters.minRent === 'number' && filters.minRent > 0) {
      filtered = filtered.filter((p) => p.monthlyRent >= filters.minRent!);
    }
    if (typeof filters.maxRent === 'number' && filters.maxRent > 0) {
      filtered = filtered.filter((p) => p.monthlyRent <= filters.maxRent!);
    }

    if (typeof filters.minArea === 'number' && filters.minArea > 0) {
      filtered = filtered.filter((p) => (p.area ?? p.landArea ?? 0) >= filters.minArea!);
    }
    if (typeof filters.maxArea === 'number' && filters.maxArea > 0) {
      filtered = filtered.filter((p) => (p.area ?? p.landArea ?? 0) <= filters.maxArea!);
    }
    if (typeof filters.bedrooms === 'number' && filters.bedrooms > 0) {
      filtered = filtered.filter((p) => (p.bedrooms ?? 0) >= filters.bedrooms!);
    }
    if (typeof filters.minYear === 'number' && filters.minYear > 0) {
      filtered = filtered.filter((p) => !p.yearBuilt || p.yearBuilt >= filters.minYear!);
    }
    if (typeof filters.maxYear === 'number' && filters.maxYear > 0) {
      filtered = filtered.filter((p) => !p.yearBuilt || p.yearBuilt <= filters.maxYear!);
    }
    if (filters.documentType?.trim()) {
      filtered = filtered.filter((p) => (p.documentType ?? '').includes(filters.documentType!.trim()));
    }
    if (filters.floor?.trim()) {
      const fNum = Number(filters.floor);
      if (Number.isFinite(fNum)) {
        filtered = filtered.filter((p) => p.floor === fNum);
      }
    }
    if (filters.habitableOnly) {
      filtered = filtered.filter((p) => p.habitable === true);
    }
    if (filters.carAccessibleAlleyOnly) {
      filtered = filtered.filter((p) => p.carAccessibleAlley === true);
    }
    if (filters.facilities && filters.facilities.length > 0) {
      filtered = filtered.filter((p) =>
        filters.facilities!.every((fac) => p.features.some((f) => f.includes(fac)))
      );
    }

    switch (filters.sort) {
      case 'price_asc':
        filtered.sort((a, b) => effectivePropertyPrice(a) - effectivePropertyPrice(b));
        break;
      case 'price_desc':
        filtered.sort((a, b) => effectivePropertyPrice(b) - effectivePropertyPrice(a));
        break;
      case 'newest':
      default:
        filtered.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        break;
    }

    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, filters.pageSize ?? 9);
    const count = filtered.length;
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      results: filtered.slice(start, start + pageSize),
      count,
      page: safePage,
      pageSize,
      totalPages,
    };
  },

  async getAvailableLocationsMetadata(): Promise<{
    cities: string[];
    districtsByCity: Record<string, string[]>;
  }> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<{
        cities?: Array<{ name?: string } | string>;
        districts_by_city?: Record<string, string[]>;
        districts?: Array<{ name?: string; city_slug?: string; city?: string }>;
      }>('/api/v1/locations/available/');
      const cities = (raw.cities ?? [])
        .map((c) => (typeof c === 'string' ? c : String(c.name ?? '')))
        .filter(Boolean);
      if (raw.districts_by_city && typeof raw.districts_by_city === 'object') {
        return { cities, districtsByCity: raw.districts_by_city };
      }
      const districtsByCity: Record<string, string[]> = {};
      for (const d of raw.districts ?? []) {
        const cityName = d.city ? String(d.city) : cities[0] || 'تبریز';
        const dName = d.name ? String(d.name) : '';
        if (!dName) continue;
        if (!districtsByCity[cityName]) districtsByCity[cityName] = [];
        if (!districtsByCity[cityName].includes(dName)) {
          districtsByCity[cityName].push(dName);
        }
      }
      return { cities, districtsByCity };
    }

    const active = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES).filter(
      (p) => p.status === 'active'
    );
    const cities = Array.from(new Set(active.map((p) => p.city).filter(Boolean)));
    const districtsByCity: Record<string, string[]> = {};
    for (const p of active) {
      if (!districtsByCity[p.city]) districtsByCity[p.city] = [];
      if (p.district && !districtsByCity[p.city].includes(p.district)) {
        districtsByCity[p.city].push(p.district);
      }
    }
    return { cities, districtsByCity };
  },

  async getPropertyById(idOrSlug: string): Promise<Property> {
    if (isRemoteBackendConfigured()) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
      try {
        const raw = await drfFetch<Record<string, unknown>>(
          `/api/v1/properties/${encodeURIComponent(idOrSlug)}/`
        );
        return normalizeRemoteProperty(raw);
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 404 && isUuid && getStoredAccessToken()) {
          const rawAdmin = await drfFetch<Record<string, unknown>>(
            `/api/v1/admin/properties/${encodeURIComponent(idOrSlug)}/`
          );
          return normalizeRemoteProperty(rawAdmin);
        }
        throw err;
      }
    }

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const found = all.find(
      (p) => p.id === idOrSlug || p.slug === idOrSlug || p.code.toLowerCase() === idOrSlug.toLowerCase()
    );
    if (!found) {
      throw new ApiRequestError('ملک مورد نظر یافت نشد یا حذف شده است.', 404);
    }
    return found;
  },

  async getPublicPropertyLocation(idOrSlug: string): Promise<PropertyLocationPublic> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/properties/${encodeURIComponent(idOrSlug)}/location/`
      );
      const selected = Boolean(raw.location_selected ?? raw.locationSelected);
      const pubLat = raw.public_latitude ?? raw.publicLatitude;
      const pubLng = raw.public_longitude ?? raw.publicLongitude;
      const hasValid =
        selected &&
        typeof pubLat === 'number' &&
        Number.isFinite(pubLat) &&
        typeof pubLng === 'number' &&
        Number.isFinite(pubLng);
      return {
        propertyId: String(raw.property_id ?? raw.propertyId ?? idOrSlug),
        locationSelected: hasValid,
        publicLatitude: hasValid ? Number(pubLat.toFixed(2)) : null,
        publicLongitude: hasValid ? Number(pubLng.toFixed(2)) : null,
        isApproximate: true,
      };
    }

    try {
      const raw = await sameOriginFetch<Record<string, unknown>>(
        `/api/v1/properties/${encodeURIComponent(idOrSlug)}/location/`
      );
      if (raw.explicitlyCleared === true) {
        return {
          propertyId: String(raw.propertyId ?? raw.property_id ?? idOrSlug),
          locationSelected: false,
          publicLatitude: null,
          publicLongitude: null,
          isApproximate: true,
        };
      }
      const selected = Boolean(raw.locationSelected ?? raw.location_selected);
      const pubLat = raw.publicLatitude ?? raw.public_latitude;
      const pubLng = raw.publicLongitude ?? raw.public_longitude;
      if (
        selected &&
        typeof pubLat === 'number' &&
        Number.isFinite(pubLat) &&
        typeof pubLng === 'number' &&
        Number.isFinite(pubLng)
      ) {
        return {
          propertyId: String(raw.propertyId ?? raw.property_id ?? idOrSlug),
          locationSelected: true,
          publicLatitude: coarsenPublicCoord(pubLat),
          publicLongitude: coarsenPublicCoord(pubLng),
          isApproximate: true,
        };
      }
    } catch {
      // Fallback below checks public-safe approximate cache in localStorage
    }

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const found = all.find(
      (p) =>
        p.id === idOrSlug ||
        p.slug === idOrSlug ||
        p.code.toLowerCase() === idOrSlug.toLowerCase()
    );
    const fallbackLat = found?.publicLatitude ?? found?.coordinates?.lat ?? null;
    const fallbackLng = found?.publicLongitude ?? found?.coordinates?.lng ?? null;
    const hasCoords =
      found?.locationSelected !== false &&
      typeof fallbackLat === 'number' &&
      Number.isFinite(fallbackLat) &&
      typeof fallbackLng === 'number' &&
      Number.isFinite(fallbackLng);

    return {
      propertyId: found?.id ?? idOrSlug,
      locationSelected: hasCoords,
      publicLatitude: hasCoords ? coarsenPublicCoord(fallbackLat!) : null,
      publicLongitude: hasCoords ? coarsenPublicCoord(fallbackLng!) : null,
      isApproximate: true,
    };
  },

  async getAdminPropertyLocation(propertyId: string): Promise<PropertyLocationAdmin> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`
      );
      const lat = raw.latitude;
      const lng = raw.longitude;
      const pubLat = raw.public_latitude ?? raw.publicLatitude;
      const pubLng = raw.public_longitude ?? raw.publicLongitude;
      const hasExact =
        Boolean(raw.location_selected ?? raw.locationSelected) &&
        typeof lat === 'number' &&
        Number.isFinite(lat) &&
        typeof lng === 'number' &&
        Number.isFinite(lng);
      return {
        propertyId: String(raw.property_id ?? raw.propertyId ?? propertyId),
        locationSelected: hasExact,
        latitude: hasExact ? lat : null,
        longitude: hasExact ? lng : null,
        publicLatitude: typeof pubLat === 'number' ? pubLat : null,
        publicLongitude: typeof pubLng === 'number' ? pubLng : null,
        updatedAt: raw.updated_at ? String(raw.updated_at) : null,
      };
    }

    try {
      const raw = await sameOriginFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`
      );
      const selected = Boolean(raw.locationSelected ?? raw.location_selected);
      const lat = raw.latitude;
      const lng = raw.longitude;
      const pubLat = raw.publicLatitude ?? raw.public_latitude;
      const pubLng = raw.publicLongitude ?? raw.public_longitude;
      if (
        selected &&
        typeof lat === 'number' &&
        Number.isFinite(lat) &&
        typeof lng === 'number' &&
        Number.isFinite(lng)
      ) {
        return {
          propertyId: String(raw.propertyId ?? propertyId),
          locationSelected: true,
          latitude: lat,
          longitude: lng,
          publicLatitude: typeof pubLat === 'number' ? pubLat : coarsenPublicCoord(lat),
          publicLongitude: typeof pubLng === 'number' ? pubLng : coarsenPublicCoord(lng),
          updatedAt: raw.updatedAt ? String(raw.updatedAt) : null,
        };
      }
      if (raw.updatedAt) {
        return {
          propertyId: String(raw.propertyId ?? propertyId),
          locationSelected: false,
          latitude: null,
          longitude: null,
          publicLatitude: null,
          publicLongitude: null,
          updatedAt: String(raw.updatedAt),
        };
      }
    } catch {
      // Fall back to local admin cache if offline or session refreshed
    }

    const adminMap = readStorage<Record<string, PropertyLocationAdmin>>(
      STORAGE_KEYS.adminExactLocations,
      {}
    );
    if (adminMap[propertyId]) {
      return adminMap[propertyId];
    }

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const found = all.find((p) => p.id === propertyId);
    const initLat = found?.coordinates?.lat ?? found?.publicLatitude ?? null;
    const initLng = found?.coordinates?.lng ?? found?.publicLongitude ?? null;
    const hasInit =
      found?.locationSelected !== false &&
      typeof initLat === 'number' &&
      Number.isFinite(initLat) &&
      typeof initLng === 'number' &&
      Number.isFinite(initLng);
    return {
      propertyId,
      locationSelected: hasInit,
      latitude: hasInit ? initLat : null,
      longitude: hasInit ? initLng : null,
      publicLatitude: hasInit ? coarsenPublicCoord(initLat!) : null,
      publicLongitude: hasInit ? coarsenPublicCoord(initLng!) : null,
      updatedAt: null,
    };
  },

  async saveAdminPropertyLocation(
    propertyId: string,
    coords: { latitude: number; longitude: number; code?: string }
  ): Promise<PropertyLocationAdmin> {
    if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
      throw new ApiRequestError('مختصات جغرافیایی نامعتبر است.', 400);
    }
    if (coords.latitude < -90 || coords.latitude > 90 || coords.longitude < -180 || coords.longitude > 180) {
      throw new ApiRequestError('محدوده مختصات جغرافیایی مجاز نیست.', 400);
    }
    const exactLat = Number(coords.latitude.toFixed(6));
    const exactLng = Number(coords.longitude.toFixed(6));
    const pubLat = coarsenPublicCoord(exactLat);
    const pubLng = coarsenPublicCoord(exactLng);

    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`,
        {
          method: 'PUT',
          body: JSON.stringify({
            property_id: propertyId,
            latitude: exactLat,
            longitude: exactLng,
          }),
        }
      );
      return {
        propertyId: String(raw.property_id ?? propertyId),
        locationSelected: Boolean(raw.location_selected ?? true),
        latitude: Number(raw.latitude ?? exactLat),
        longitude: Number(raw.longitude ?? exactLng),
        publicLatitude: Number(raw.public_latitude ?? pubLat),
        publicLongitude: Number(raw.public_longitude ?? pubLng),
        updatedAt: raw.updated_at ? String(raw.updated_at) : new Date().toISOString(),
      };
    }

    const result: PropertyLocationAdmin = {
      propertyId,
      locationSelected: true,
      latitude: exactLat,
      longitude: exactLng,
      publicLatitude: pubLat,
      publicLongitude: pubLng,
      updatedAt: new Date().toISOString(),
    };

    try {
      const raw = await sameOriginFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`,
        {
          method: 'PUT',
          body: JSON.stringify({
            propertyId,
            code: coords.code,
            latitude: exactLat,
            longitude: exactLng,
          }),
        }
      );
      result.latitude = Number(raw.latitude ?? exactLat);
      result.longitude = Number(raw.longitude ?? exactLng);
      result.publicLatitude = Number(raw.publicLatitude ?? pubLat);
      result.publicLongitude = Number(raw.publicLongitude ?? pubLng);
      result.updatedAt = raw.updatedAt ? String(raw.updatedAt) : result.updatedAt;
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403 || err.status === 400)) {
        throw err;
      }
    }

    const adminMap = readStorage<Record<string, PropertyLocationAdmin>>(
      STORAGE_KEYS.adminExactLocations,
      {}
    );
    adminMap[propertyId] = result;
    writeStorage(STORAGE_KEYS.adminExactLocations, adminMap);

    // Keep public property list strictly approximate (never exact coords)
    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const updatedList = all.map((p) =>
      p.id === propertyId
        ? {
            ...p,
            locationSelected: true,
            publicLatitude: result.publicLatitude,
            publicLongitude: result.publicLongitude,
            coordinates:
              result.publicLatitude !== null && result.publicLongitude !== null
                ? { lat: result.publicLatitude, lng: result.publicLongitude }
                : undefined,
            updatedAt: new Date().toISOString(),
          }
        : p
    );
    writeStorage(STORAGE_KEYS.properties, updatedList);
    void syncCatalogSnapshot(updatedList);
    return result;
  },

  async deleteAdminPropertyLocation(propertyId: string): Promise<PropertyLocationAdmin> {
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`,
        { method: 'DELETE' }
      );
      return {
        propertyId,
        locationSelected: false,
        latitude: null,
        longitude: null,
        publicLatitude: null,
        publicLongitude: null,
        updatedAt: new Date().toISOString(),
      };
    }

    try {
      await sameOriginFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${encodeURIComponent(propertyId)}/location/`,
        { method: 'DELETE' }
      );
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
        throw err;
      }
    }

    const adminMap = readStorage<Record<string, PropertyLocationAdmin>>(
      STORAGE_KEYS.adminExactLocations,
      {}
    );
    const cleared: PropertyLocationAdmin = {
      propertyId,
      locationSelected: false,
      latitude: null,
      longitude: null,
      publicLatitude: null,
      publicLongitude: null,
      updatedAt: new Date().toISOString(),
    };
    adminMap[propertyId] = cleared;
    writeStorage(STORAGE_KEYS.adminExactLocations, adminMap);

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const updatedList = all.map((p) =>
      p.id === propertyId
        ? {
            ...p,
            locationSelected: false,
            publicLatitude: null,
            publicLongitude: null,
            coordinates: undefined,
            updatedAt: new Date().toISOString(),
          }
        : p
    );
    writeStorage(STORAGE_KEYS.properties, updatedList);
    void syncCatalogSnapshot(updatedList);
    return cleared;
  },

  async searchNeshanPlaces(
    query: string,
    biasCoords?: { lat: number; lng: number }
  ): Promise<NeshanSearchResult[]> {
    const cleanQuery = query.trim();
    if (cleanQuery.length < 2) {
      throw new ApiRequestError('برای جستجوی مکان حداقل ۲ کاراکتر وارد کنید.', 400);
    }
    const params = new URLSearchParams({ q: cleanQuery });
    if (
      biasCoords &&
      Number.isFinite(biasCoords.lat) &&
      Number.isFinite(biasCoords.lng)
    ) {
      params.set('lat', biasCoords.lat.toFixed(6));
      params.set('lng', biasCoords.lng.toFixed(6));
    }
    const endpoint = `/api/v1/neshan/search/?${params.toString()}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rawItems = Array.isArray(raw?.results)
      ? (raw.results as Array<Record<string, unknown>>)
      : [];
    return rawItems
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return {
          title: String(item.title ?? '').trim() || 'مکان بدون عنوان',
          address: String(item.address ?? '').trim(),
          neighbourhood: String(item.neighbourhood ?? '').trim(),
          region: String(item.region ?? '').trim(),
          type: String(item.type ?? '').trim(),
          category: String(item.category ?? '').trim(),
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        };
      })
      .filter((x): x is NeshanSearchResult => x !== null);
  },

  async reverseGeocodeNeshan(lat: number, lng: number): Promise<NeshanReverseResult> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new ApiRequestError('مختصات جغرافیایی نامعتبر است.', 400);
    }
    const params = new URLSearchParams({
      lat: lat.toFixed(6),
      lng: lng.toFixed(6),
    });
    const endpoint = `/api/v1/neshan/reverse/?${params.toString()}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    return {
      formattedAddress: String(raw.formattedAddress ?? raw.formatted_address ?? '').trim(),
      neighbourhood: String(raw.neighbourhood ?? '').trim(),
      routeName: String(raw.routeName ?? raw.route_name ?? '').trim(),
      city: String(raw.city ?? '').trim(),
      state: String(raw.state ?? '').trim(),
      lat: Number(raw.lat ?? lat),
      lng: Number(raw.lng ?? lng),
    };
  },

  async listAdminSavedLocations(search?: string): Promise<SavedLocationItem[]> {
    const cleanSearch = search?.trim() ?? '';
    const params = new URLSearchParams();
    if (cleanSearch) params.set('search', cleanSearch);
    const queryStr = params.toString();
    const endpoint = `/api/v1/admin/saved-locations/${queryStr ? `?${queryStr}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rawItems = Array.isArray(raw?.results)
      ? (raw.results as Array<Record<string, unknown>>)
      : [];
    return rawItems.map(normalizeSavedLocation);
  },

  async createAdminSavedLocation(payload: {
    name: string;
    latitude: number;
    longitude: number;
    description?: string;
  }): Promise<SavedLocationItem> {
    const endpoint = '/api/v1/admin/saved-locations/';
    const body = JSON.stringify({
      name: payload.name.trim(),
      latitude: Number(payload.latitude.toFixed(6)),
      longitude: Number(payload.longitude.toFixed(6)),
      description: payload.description?.trim() ?? '',
    });
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body });
    return normalizeSavedLocation(raw);
  },

  async updateAdminSavedLocation(
    id: string,
    payload: {
      name: string;
      latitude: number;
      longitude: number;
      description?: string;
    }
  ): Promise<SavedLocationItem> {
    const endpoint = `/api/v1/admin/saved-locations/${encodeURIComponent(id)}/`;
    const body = JSON.stringify({
      name: payload.name.trim(),
      latitude: Number(payload.latitude.toFixed(6)),
      longitude: Number(payload.longitude.toFixed(6)),
      description: payload.description?.trim() ?? '',
    });
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PUT', body })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PUT', body });
    return normalizeSavedLocation(raw);
  },

  async deleteAdminSavedLocation(id: string): Promise<void> {
    const endpoint = `/api/v1/admin/saved-locations/${encodeURIComponent(id)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' });
      return;
    }
    await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' });
  },

  async listLocations(): Promise<LocationItem[]> {
    if (isRemoteBackendConfigured()) {
      const rawList = await drfFetch<Array<Record<string, unknown>>>('/api/v1/locations/');
      return rawList.map((loc, idx) => {
        const slug = String(loc.slug ?? `loc-${idx}`);
        const fallbackLoc = INITIAL_LOCATIONS.find((item) => item.slug === slug) ?? INITIAL_LOCATIONS[0];
        return {
          slug,
          name: String(loc.name ?? ''),
          city: String(loc.city ?? 'تبریز'),
          province: String(loc.province ?? 'آذربایجان شرقی'),
          description: String(loc.description ?? fallbackLoc?.description ?? ''),
          propertyCount: Number(loc.propertyCount ?? loc.property_count ?? 0) || 0,
          imageUrl: String(loc.imageUrl ?? loc.image_url ?? fallbackLoc?.imageUrl ?? ''),
        };
      });
    }
    return INITIAL_LOCATIONS;
  },

  async listCategories(): Promise<CategoryInfo[]> {
    if (isRemoteBackendConfigured()) {
      const rawList = await drfFetch<Array<Record<string, unknown>>>('/api/v1/categories/');
      return rawList.map(normalizeRemoteCategory);
    }
    const active = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES).filter(
      (p) => p.status === 'active'
    );
    return ORDERED_CATEGORIES.map((cat) => ({
      slug: cat.slug,
      routePath: `/properties/category/${cat.slug}`,
      prefix: cat.prefix,
      title: cat.label,
      subtitle: `کدهای ${cat.prefix}`,
      description: `فهرست فایل های فعال در دسته ${cat.label}`,
      allowedDeals: allowedDealTypesForCategory(cat.slug),
      count: active.filter((p) => p.category === cat.slug).length,
    }));
  },

  async getHomepageConfig(): Promise<HomepageConfig> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>('/api/v1/cms/homepage/');
      return normalizeRemoteHomepageConfig(raw);
    }
    const stored = readStorage<HomepageConfig>(STORAGE_KEYS.homepage, INITIAL_HOMEPAGE_CONFIG);
    const active = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES)
      .filter((p) => p.status === 'active')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const activeFeatured = active.filter((p) => p.isFeatured === true);
    const curatedFeatured = stored.featuredPropertyIds
      ?.map((id) => activeFeatured.find((p) => p.id === id))
      .filter((p): p is Property => Boolean(p));
    const featuredProperties =
      curatedFeatured && curatedFeatured.length > 0 ? curatedFeatured : activeFeatured;
    const curatedLatest = stored.latestPropertyIds
      ?.map((id) => active.find((p) => p.id === id))
      .filter((p): p is Property => Boolean(p));

    return {
      ...stored,
      sectionsLayout: [
        'properties',
        'categories_with_featured',
        'locations',
        'latest',
        'about',
        'testimonials',
      ],
      featuredCount: activeFeatured.length,
      regularProperties: active.slice(0, 12),
      featuredProperties,
      latestProperties:
        curatedLatest && curatedLatest.length > 0 ? curatedLatest : active.slice(0, 6),
    };
  },

  async updateHomepageConfig(config: HomepageConfig): Promise<HomepageConfig> {
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>('/api/v1/admin/cms/homepage/', {
        method: 'PUT',
        body: JSON.stringify({
          hero_badge_text: config.heroBadgeText,
          featured_title: config.featuredTitle,
          featured_subtitle: config.featuredSubtitle,
          latest_title: config.latestTitle,
          about_heading: config.aboutHeading,
          about_summary: config.aboutSummary,
          about_history_text: config.aboutHistoryText,
          footer_tagline: config.footerTagline,
          footer_legal_note: config.footerLegalNote,
          featured_property_ids: config.featuredPropertyIds,
          latest_property_ids: config.latestPropertyIds,
        }),
      });
      return this.getHomepageConfig();
    }
    writeStorage(STORAGE_KEYS.homepage, config);
    appendLocalLog('info', 'homepage', 'مدیر سیستم', 'بروزرسانی چیدمان صفحه اصلی', 'اسلایدر، درباره ما، نظرات و فوتر ذخیره شد.');
    return config;
  },

  // ---------------- AUTHENTICATION ----------------
  async loginWithPhonePassword(phone: string, password: string): Promise<AuthSession> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<AuthSession>('/api/v1/auth/login/', {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      });
    }

    const users = readStorage<UserAccount[]>(STORAGE_KEYS.users, INITIAL_USERS);
    const passwords = getDefaultPasswords();
    const cleanPhone = phone.trim();
    const user = users.find((u) => u.phone === cleanPhone);

    if (!user || passwords[cleanPhone] !== password) {
      void this.recordAuthEvent({
        userId: user?.id ?? '',
        userName: user?.fullName ?? cleanPhone,
        phone: cleanPhone,
        role: user?.role ?? 'user',
        eventType: 'failed_login',
        status: 'failed',
        methodLabel: 'ورود با رمز عبور (ناموفق)',
      });
      throw new ApiRequestError('شماره تلفن یا رمز عبور نادرست است.', 401);
    }
    if (!user.isActive) {
      throw new ApiRequestError('حساب کاربری شما غیرفعال شده است.', 403);
    }

    const updatedUser = { ...user, lastLoginAt: new Date().toISOString() };
    writeStorage(
      STORAGE_KEYS.users,
      users.map((u) => (u.id === user.id ? updatedUser : u))
    );
    appendLocalLog('info', 'auth', updatedUser.phone, 'ورود کاربر با رمز عبور', 'نشست کاربری صادر شد.');
    if (updatedUser.role === 'user') {
      void this.recordAuthEvent({
        userId: updatedUser.id,
        userName: updatedUser.fullName,
        phone: updatedUser.phone,
        role: updatedUser.role,
        eventType: 'login',
        status: 'success',
        methodLabel: 'ورود با رمز عبور',
      });
    }

    return {
      access: `kashaneh_jwt_${Date.now()}`,
      refresh: `kashaneh_ref_${Date.now()}`,
      user: updatedUser,
    };
  },

  async loginWithOtpUi(phone: string, otpCode: string): Promise<AuthSession> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<AuthSession>('/api/v1/auth/login-otp/', {
        method: 'POST',
        body: JSON.stringify({ phone, code: otpCode }),
      });
    }

    const cleanPhone = phone.trim();
    if (otpCode.trim().length < 4) {
      throw new ApiRequestError('کد تایید پیامکی باید حداقل ۴ رقم باشد.', 400);
    }

    const users = readStorage<UserAccount[]>(STORAGE_KEYS.users, INITIAL_USERS);
    let user = users.find((u) => u.phone === cleanPhone);

    if (!user) {
      user = {
        id: `usr-${Date.now()}`,
        firstName: 'کاربر',
        lastName: 'گرامی',
        fullName: 'کاربر گرامی',
        phone: cleanPhone,
        role: 'user',
        isActive: true,
        joinedAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      };
      writeStorage(STORAGE_KEYS.users, [user, ...users]);
    } else if (!user.isActive) {
      throw new ApiRequestError('حساب کاربری غیرفعال است.', 403);
    }

    appendLocalLog('info', 'auth', cleanPhone, 'ورود آزمایشی با کد یکبار مصرف (OTP)', 'شبیه سازی تایید کد پیامکی انجام شد.');
    if (user.role === 'user') {
      void this.recordAuthEvent({
        userId: user.id,
        userName: user.fullName,
        phone: user.phone,
        role: user.role,
        eventType: 'login',
        status: 'success',
        methodLabel: 'ورود با کد یکبار مصرف',
      });
    }
    return {
      access: `kashaneh_otp_jwt_${Date.now()}`,
      refresh: `kashaneh_otp_ref_${Date.now()}`,
      user,
    };
  },

  async adminLogin(username: string, password: string): Promise<AuthSession> {
    const endpoint = '/api/v1/admin/auth/login/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });

    const userRaw = (raw.user as Record<string, unknown> | undefined) ?? {};
    const normalizedUser = normalizeRemoteAdminUser(userRaw);
    appendLocalLog(
      'info',
      'auth',
      normalizedUser.username || normalizedUser.fullName,
      'ورود مدیر به پنل مدیریت',
      'نشست مدیریتی سرور فعال شد.'
    );
    return {
      access: String(raw.access ?? ''),
      refresh: String(raw.refresh ?? ''),
      user: normalizedUser,
    };
  },

  async verifyAdminSession(): Promise<{
    authenticated: boolean;
    canAccessAdmin: boolean;
    user?: UserAccount;
  }> {
    const endpoint = '/api/v1/admin/auth/session-check/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<{
          authenticated?: boolean;
          can_access_admin?: boolean;
          canAccessAdmin?: boolean;
          user?: Record<string, unknown>;
        }>(endpoint)
      : await sameOriginFetch<{
          authenticated?: boolean;
          can_access_admin?: boolean;
          canAccessAdmin?: boolean;
          user?: Record<string, unknown>;
        }>(endpoint);
    return {
      authenticated: Boolean(raw.authenticated),
      canAccessAdmin: Boolean(raw.can_access_admin ?? raw.canAccessAdmin),
      user: raw.user ? normalizeRemoteAdminUser(raw.user) : undefined,
    };
  },

  async adminLogout(explicitToken?: string): Promise<void> {
    const endpoint = '/api/v1/admin/auth/logout/';
    const headers: HeadersInit = explicitToken ? { Authorization: `Bearer ${explicitToken}` } : {};
    try {
      if (isRemoteBackendConfigured()) {
        await drfFetch(endpoint, { method: 'POST', headers });
      } else {
        await sameOriginFetch(endpoint, { method: 'POST', headers });
      }
    } catch {
      // Ignore logout network error on cleanup
    }
  },

  async register(payload: {
    firstName: string;
    lastName: string;
    phone: string;
    password: string;
  }): Promise<AuthSession> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<AuthSession>('/api/v1/auth/register/', {
        method: 'POST',
        body: JSON.stringify({
          first_name: payload.firstName,
          last_name: payload.lastName,
          phone: payload.phone,
          password: payload.password,
        }),
      });
    }

    const users = readStorage<UserAccount[]>(STORAGE_KEYS.users, INITIAL_USERS);
    const cleanPhone = payload.phone.trim();
    if (users.some((u) => u.phone === cleanPhone)) {
      throw new ApiRequestError('این شماره تلفن قبلا در سامانه ثبت شده است.', 400, {
        phone: 'شماره تلفن تکراری است.',
      });
    }

    const fullName = `${payload.firstName.trim()} ${payload.lastName.trim()}`.trim();
    const newUser: UserAccount = {
      id: `usr-${Date.now()}`,
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      fullName,
      phone: cleanPhone,
      role: 'user',
      isActive: true,
      joinedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };

    const passwords = getDefaultPasswords();
    passwords[cleanPhone] = payload.password;
    writeStorage(STORAGE_KEYS.passwords, passwords);
    writeStorage(STORAGE_KEYS.users, [newUser, ...users]);
    appendLocalLog('info', 'auth', cleanPhone, 'ثبت نام کاربر جدید', fullName);
    void this.recordAuthEvent({
      userId: newUser.id,
      userName: newUser.fullName,
      phone: newUser.phone,
      role: newUser.role,
      eventType: 'register',
      status: 'success',
      methodLabel: 'ثبت نام حساب کاربری',
    });

    return {
      access: `kashaneh_jwt_${Date.now()}`,
      refresh: `kashaneh_ref_${Date.now()}`,
      user: newUser,
    };
  },

  async requestPasswordReset(phone: string): Promise<{ message: string }> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<{ message: string }>('/api/v1/auth/password-reset/', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
    }
    appendLocalLog('info', 'auth', phone, 'درخواست بازیابی رمز عبور', 'رابط درخواست بازیابی ثبت شد.');
    return {
      message: 'در نسخه متصل به سرور، کد تایید بازیابی به شماره تلفن شما پیامک می شود.',
    };
  },

  async confirmPasswordReset(payload: {
    phone: string;
    token: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<{ message: string }>('/api/v1/auth/password-reset/confirm/', {
        method: 'POST',
        body: JSON.stringify({
          phone: payload.phone,
          token: payload.token,
          new_password: payload.newPassword,
        }),
      });
    }

    const users = readStorage<UserAccount[]>(STORAGE_KEYS.users, INITIAL_USERS);
    const cleanPhone = payload.phone.trim();
    const user = users.find((u) => u.phone === cleanPhone);
    if (!user) {
      throw new ApiRequestError('حساب کاربری با این شماره تلفن یافت نشد.', 404);
    }
    if (payload.token.trim().length < 4) {
      throw new ApiRequestError('کد بازیابی نامعتبر است.', 400);
    }

    const passwords = getDefaultPasswords();
    passwords[cleanPhone] = payload.newPassword;
    writeStorage(STORAGE_KEYS.passwords, passwords);
    appendLocalLog('info', 'auth', cleanPhone, 'تغییر رمز عبور کاربر', 'رمز عبور جدید ذخیره شد.');
    return { message: 'رمز عبور جدید با موفقیت تنظیم شد. اکنون می توانید وارد شوید.' };
  },

  // ---------------- FAVORITES (PER USER) ----------------
  getFavoriteIds(userId?: string): string[] {
    if (!userId) return [];
    const map = readStorage<Record<string, string[]>>(STORAGE_KEYS.favorites, {
      'usr-user-1': ['prop-101', 'prop-105'],
      'usr-admin-1': ['prop-101'],
    });
    return map[userId] ?? [];
  },

  async toggleFavorite(propertyId: string, userId: string): Promise<string[]> {
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>('/api/v1/favorites/toggle/', {
        method: 'POST',
        body: JSON.stringify({ property_id: propertyId }),
      });
      const favList = await drfFetch<{ results?: Array<{ id?: string }> }>('/api/v1/favorites/');
      const nextIds = (favList.results ?? []).map((item) => String(item.id ?? '')).filter(Boolean);
      const map = readStorage<Record<string, string[]>>(STORAGE_KEYS.favorites, {});
      map[userId] = nextIds;
      writeStorage(STORAGE_KEYS.favorites, map);
      return nextIds;
    }
    const map = readStorage<Record<string, string[]>>(STORAGE_KEYS.favorites, {
      'usr-user-1': ['prop-101', 'prop-105'],
    });
    const current = map[userId] ?? [];
    const next = current.includes(propertyId)
      ? current.filter((id) => id !== propertyId)
      : [...current, propertyId];
    map[userId] = next;
    writeStorage(STORAGE_KEYS.favorites, map);
    return next;
  },

  // ---------------- CUSTOMER AD REQUESTS ----------------
  async createCustomerRequest(
    payload: Omit<
      CustomerAdRequest,
      'id' | 'trackingCode' | 'isSampleTracking' | 'status' | 'createdAt' | 'updatedAt'
    >
  ): Promise<CustomerAdRequest> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<CustomerAdRequest>('/api/v1/customer-requests/', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          proposed_price_per_meter: payload.proposedPricePerMeter ?? 0,
        }),
      });
    }
    const all = readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    );
    const now = new Date().toISOString();
    const randomNum = Math.floor(200 + Math.random() * 799);
    const created: CustomerAdRequest = {
      ...payload,
      id: `req-${Date.now()}`,
      trackingCode: `REQ-SAMPLE-${randomNum} (نمونه)`,
      isSampleTracking: true,
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    };
    writeStorage(STORAGE_KEYS.customerRequests, [created, ...all]);
    appendLocalLog(
      'info',
      'requests',
      payload.requesterName,
      `ثبت درخواست مشتری ${created.trackingCode}`,
      `${categoryLabel(created.category)} - ${created.city}`
    );
    return created;
  },

  async listMyCustomerRequests(userId: string): Promise<CustomerAdRequest[]> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<CustomerAdRequest[]>('/api/v1/customer-requests/mine/');
    }
    const all = readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    );
    return all
      .filter((r) => r.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async listAdminCustomerRequests(): Promise<CustomerAdRequest[]> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<CustomerAdRequest[]>('/api/v1/admin/customer-requests/');
    }
    return readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async getAdminCustomerRequestById(id: string): Promise<CustomerAdRequest> {
    if (isRemoteBackendConfigured()) {
      return drfFetch<CustomerAdRequest>(`/api/v1/admin/customer-requests/${id}/`);
    }
    const all = readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    );
    const found = all.find((r) => r.id === id);
    if (!found) {
      throw new ApiRequestError('درخواست مورد نظر یافت نشد.', 404);
    }
    return found;
  },

  async updateAdminCustomerRequest(
    id: string,
    patch: {
      status?: CustomerRequestStatus;
      statusReasonOrNote?: string;
      internalNotes?: string;
      convertedPropertyId?: string;
    },
    actor = 'مدیر سیستم'
  ): Promise<CustomerAdRequest> {
    const all = readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    );
    const idx = all.findIndex((r) => r.id === id);
    if (idx === -1) throw new ApiRequestError('درخواست یافت نشد.', 404);
    const updated: CustomerAdRequest = {
      ...all[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    writeStorage(STORAGE_KEYS.customerRequests, all);
    appendLocalLog(
      'info',
      'requests',
      actor,
      `بروزرسانی درخواست مشتری ${updated.trackingCode}`,
      `وضعیت: ${updated.status}`
    );
    return updated;
  },

  // ---------------- ADMIN OVERVIEW & REPORTS ----------------
  async getAdminOverview(range?: {
    startDate?: string;
    endDate?: string;
  }): Promise<AdminOverviewStats> {
    if (isRemoteBackendConfigured()) {
      const params = new URLSearchParams();
      if (range?.startDate) params.set('start_date', range.startDate);
      if (range?.endDate) params.set('end_date', range.endDate);
      const query = params.toString();
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/analytics/overview/${query ? `?${query}` : ''}`
      );
      return normalizeRemoteAdminOverview(raw);
    }

    const allProperties = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const allRequests = readStorage<CustomerAdRequest[]>(
      STORAGE_KEYS.customerRequests,
      INITIAL_CUSTOMER_REQUESTS
    );
    const allUsers = readStorage<UserAccount[]>(STORAGE_KEYS.users, INITIAL_USERS);

    const startBound = range?.startDate ? parseAnyDate(range.startDate) : null;
    const endBound = range?.endDate ? parseAnyDate(range.endDate) : null;
    if (startBound) startBound.setHours(0, 0, 0, 0);
    if (endBound) endBound.setHours(23, 59, 59, 999);

    const inRange = (iso?: string) => {
      if (!startBound && !endBound) return true;
      const dt = parseAnyDate(iso);
      if (!dt) return false;
      if (startBound && dt < startBound) return false;
      if (endBound && dt > endBound) return false;
      return true;
    };

    const properties = allProperties.filter((p) => inRange(p.createdAt));
    const requests = allRequests.filter((r) => inRange(r.createdAt));
    const total = properties.length;

    const categoryDistribution = ORDERED_CATEGORIES.map((cat) => {
      const count = properties.filter((p) => p.category === cat.slug).length;
      return {
        label: cat.label,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });

    const dealKeys: DealType[] = ['sale', 'presale', 'mortgage', 'rent', 'partnership'];
    const dealDistribution = dealKeys
      .map((dt) => {
        const count = properties.filter((p) => p.dealType === dt).length;
        return {
          dealType: dt,
          label: dealTypeLabel(dt),
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0,
        };
      })
      .filter((item) => item.count > 0 || total === 0);

    // Group real properties into Jalali month buckets
    const bucketMap = new Map<string, { sortKey: number; month: string; listings: number; views: number }>();
    for (const p of properties) {
      const dt = parseAnyDate(p.createdAt);
      if (!dt) continue;
      const j = dateToJalali(dt);
      const sortKey = j.jy * 100 + j.jm;
      const key = String(sortKey);
      const existing = bucketMap.get(key) ?? {
        sortKey,
        month: formatJalaliMonthYear(j.jy, j.jm),
        listings: 0,
        views: 0,
      };
      existing.listings += 1;
      existing.views += Number(p.viewsCount || 0);
      bucketMap.set(key, existing);
    }
    const monthlySeries = Array.from(bucketMap.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map(({ month, listings, views }) => ({ month, listings, views }));

    const activeProperties = properties.filter((p) => p.status === 'active').length;
    const inactiveProperties = properties.filter((p) => p.status !== 'active').length;

    return {
      totalProperties: total,
      activeProperties,
      inactiveProperties,
      registeredUsersCount: allUsers.length,
      totalRequestsCount: requests.length,
      saleCount: properties.filter(
        (p) => p.dealType === 'sale' || p.dealType === 'presale' || p.dealType === 'partnership'
      ).length,
      rentMortgageCount: properties.filter(
        (p) => p.dealType === 'rent' || p.dealType === 'mortgage'
      ).length,
      featuredCount: properties.filter((p) => p.isFeatured).length,
      soldCount: properties.filter((p) => p.status === 'sold').length,
      rentedCount: properties.filter((p) => p.status === 'rented').length,
      pendingDeletionCount: properties.filter((p) => p.status === 'pending_deletion').length,
      pendingRequestsCount: requests.filter(
        (r) => r.status === 'pending_review' || r.status === 'coordinating'
      ).length,
      totalViews: properties.reduce((acc, item) => acc + item.viewsCount, 0),
      isSampleData: false,
      startDate: range?.startDate,
      endDate: range?.endDate,
      monthlySeries,
      dealDistribution,
      categoryDistribution,
    };
  },

  // ---------------- ADMIN PROPERTIES & BULK ----------------
  async saveProperty(
    payload: Omit<Property, 'id' | 'createdAt' | 'updatedAt' | 'viewsCount'> & { id?: string },
    actor = 'مدیر سیستم'
  ): Promise<Property> {
    const hasPickedCoords =
      payload.locationSelected !== false &&
      Boolean(
        payload.coordinates &&
          Number.isFinite(payload.coordinates.lat) &&
          Number.isFinite(payload.coordinates.lng)
      );

    if (isRemoteBackendConfigured()) {
      const body: Record<string, unknown> = {
        title: payload.title,
        category: payload.category,
        deal_type: payload.dealType,
        status: payload.status,
        is_featured: payload.isFeatured,
        price: payload.price ?? 0,
        price_per_meter: payload.pricePerMeter ?? 0,
        deposit: payload.deposit ?? 0,
        monthly_rent: payload.monthlyRent ?? 0,
        area: payload.area ?? null,
        land_area: payload.landArea ?? null,
        public_location_label: payload.publicLocationLabel || `${payload.city}، ${payload.district}`.trim(),
        location_selected: hasPickedCoords,
        latitude: hasPickedCoords ? payload.coordinates!.lat : null,
        longitude: hasPickedCoords ? payload.coordinates!.lng : null,
        description: payload.description ?? '',
        expires_at: payload.expiresAt ?? null,
        slug: payload.slug ?? '',
        seo_title: payload.seoTitle ?? '',
        seo_description: payload.seoDescription ?? '',
        seo_keywords: payload.seoKeywords ?? [],
        og_title: payload.ogTitle ?? '',
        og_description: payload.ogDescription ?? '',
        og_image_url: payload.ogImageUrl ?? '',
        canonical_url: payload.canonicalUrl ?? '',
        schema_type: payload.schemaType ?? 'RealEstateListing',
        no_index: Boolean(payload.noIndex),
      };
      if (payload.id) {
        const raw = await drfFetch<Record<string, unknown>>(
          `/api/v1/admin/properties/${payload.id}/`,
          {
            method: 'PATCH',
            body: JSON.stringify(body),
          }
        );
        return normalizeRemoteProperty(raw);
      }
      const raw = await drfFetch<Record<string, unknown>>('/api/v1/admin/properties/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return normalizeRemoteProperty(raw);
    }

    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const now = new Date().toISOString();
    const publicLat = hasPickedCoords ? coarsenPublicCoord(payload.coordinates!.lat) : null;
    const publicLng = hasPickedCoords ? coarsenPublicCoord(payload.coordinates!.lng) : null;
    const publicCoords =
      hasPickedCoords && publicLat !== null && publicLng !== null
        ? { lat: publicLat, lng: publicLng }
        : undefined;

    if (payload.id) {
      const index = all.findIndex((p) => p.id === payload.id);
      if (index === -1) {
        throw new ApiRequestError('ملک مورد نظر برای ویرایش یافت نشد.', 404);
      }
      const updated: Property = {
        ...all[index],
        ...payload,
        locationSelected: hasPickedCoords,
        publicLatitude: publicLat,
        publicLongitude: publicLng,
        coordinates: publicCoords,
        prefix: payload.prefix ?? prefixFromCategory(payload.category),
        updatedAt: now,
      };
      all[index] = updated;
      writeStorage(STORAGE_KEYS.properties, all);
      if (hasPickedCoords && payload.coordinates) {
        void this.saveAdminPropertyLocation(updated.id, {
          latitude: payload.coordinates.lat,
          longitude: payload.coordinates.lng,
          code: updated.code,
        }).catch(() => {});
      } else {
        void this.deleteAdminPropertyLocation(updated.id).catch(() => {});
      }
      void syncCatalogSnapshot(all);
      appendLocalLog('info', 'properties', actor, `ویرایش ملک ${updated.code}`, updated.title);
      return updated;
    }

    const created: Property = {
      ...payload,
      id: `prop-${Date.now()}`,
      locationSelected: hasPickedCoords,
      publicLatitude: publicLat,
      publicLongitude: publicLng,
      coordinates: publicCoords,
      prefix: payload.prefix ?? prefixFromCategory(payload.category),
      viewsCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const nextList = [created, ...all];
    writeStorage(STORAGE_KEYS.properties, nextList);
    if (hasPickedCoords && payload.coordinates) {
      void this.saveAdminPropertyLocation(created.id, {
        latitude: payload.coordinates.lat,
        longitude: payload.coordinates.lng,
        code: created.code,
      }).catch(() => {});
    }
    void syncCatalogSnapshot(nextList);
    appendLocalLog('info', 'properties', actor, `ثبت ملک جدید ${created.code}`, created.title);

    const history = readStorage<CodeHistoryEntry[]>(STORAGE_KEYS.codeHistory, INITIAL_CODE_HISTORY);
    writeStorage(STORAGE_KEYS.codeHistory, [
      {
        id: `ch-${Date.now()}`,
        code: created.code,
        prefix: created.prefix,
        propertyTitle: created.title,
        createdAt: now,
        createdBy: actor,
      },
      ...history,
    ]);
    void sameOriginFetch('/api/v1/admin/coding/allocate/', {
      method: 'POST',
      body: JSON.stringify({
        category: created.category,
        prefix: created.prefix,
        code: created.code,
        propertyId: created.id,
        propertyTitle: created.title,
        actor,
      }),
    }).catch(() => {});
    return created;
  },

  async duplicateProperty(id: string, actor = 'مدیر سیستم'): Promise<Property> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${id}/duplicate/`,
        { method: 'POST' }
      );
      return normalizeRemoteProperty(raw);
    }
    const original = await this.getPropertyById(id);
    const newCode = `${original.prefix}-${Math.floor(1055 + Math.random() * 8900)}`;
    return this.saveProperty(
      {
        ...original,
        id: undefined,
        code: newCode,
        slug: `${original.slug}-copy-${Date.now()}`,
        title: `${original.title} (رونوشت)`,
        status: 'active',
        isFeatured: false,
      },
      actor
    );
  },

  async cancelPendingDeletion(id: string, actor = 'مدیر سیستم'): Promise<Property> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${id}/cancel-deletion/`,
        { method: 'POST' }
      );
      return normalizeRemoteProperty(raw);
    }
    const original = await this.getPropertyById(id);
    const updated = await this.saveProperty(
      {
        ...original,
        status: 'active',
        deletionCountdownDays: undefined,
        deletionDeadlineAt: undefined,
      },
      actor
    );
    appendLocalLog('info', 'properties', actor, `لغو حذف ملک ${updated.code}`, 'وضعیت ملک به موجود و فعال بازگشت.');
    return updated;
  },

  async bulkUpdatePropertyStatus(
    ids: string[],
    status: PropertyStatus,
    actor = 'مدیر سیستم'
  ): Promise<void> {
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>('/api/v1/admin/properties/bulk-status/', {
        method: 'POST',
        body: JSON.stringify({ property_ids: ids, status }),
      });
      return;
    }
    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const updated = all.map((p) =>
      ids.includes(p.id)
        ? {
            ...p,
            status,
            deletionCountdownDays: status === 'pending_deletion' ? 7 : undefined,
            updatedAt: new Date().toISOString(),
          }
        : p
    );
    writeStorage(STORAGE_KEYS.properties, updated);
    appendLocalLog(
      status === 'pending_deletion' ? 'warning' : 'info',
      'properties',
      actor,
      `تغییر گروهی وضعیت ${ids.length} ملک`,
      `وضعیت جدید: ${status}`
    );
  },

  async deleteProperty(id: string, actor = 'مدیر سیستم'): Promise<void> {
    if (isRemoteBackendConfigured()) {
      await drfFetch(`/api/v1/admin/properties/${id}/`, { method: 'DELETE' });
      return;
    }
    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const target = all.find((p) => p.id === id);
    const remaining = all.filter((p) => p.id !== id);
    writeStorage(STORAGE_KEYS.properties, remaining);
    void syncCatalogSnapshot(remaining);
    if (target) {
      appendLocalLog('warning', 'properties', actor, `حذف ملک ${target.code}`, target.title);
    }
  },

  async updatePropertyPrice(
    id: string,
    pricing: { price: number; deposit: number; monthlyRent: number; pricePerMeter?: number },
    actor = 'مدیر سیستم'
  ): Promise<Property> {
    if (isRemoteBackendConfigured()) {
      const body: Record<string, unknown> = {
        price: pricing.price,
        deposit: pricing.deposit,
        monthly_rent: pricing.monthlyRent,
      };
      if (pricing.pricePerMeter !== undefined && pricing.pricePerMeter > 0) {
        body.price_per_meter = pricing.pricePerMeter;
      }
      const raw = await drfFetch<Record<string, unknown>>(`/api/v1/admin/properties/${id}/price/`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return normalizeRemoteProperty(raw);
    }
    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) throw new ApiRequestError('ملک یافت نشد.', 404);
    const prop = all[idx];
    const areaVal = prop.area ?? prop.landArea ?? 0;
    const isSaleLike =
      prop.dealType === 'sale' || prop.dealType === 'presale' || prop.dealType === 'partnership';
    const pricePerMeter =
      isSaleLike && pricing.pricePerMeter !== undefined && pricing.pricePerMeter > 0
        ? Math.round(pricing.pricePerMeter)
        : isSaleLike && areaVal > 0
        ? Math.round(pricing.price / areaVal)
        : 0;

    const updated: Property = {
      ...prop,
      price: pricing.price,
      deposit: pricing.deposit,
      monthlyRent: pricing.monthlyRent,
      pricePerMeter,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    writeStorage(STORAGE_KEYS.properties, all);
    void syncCatalogSnapshot(all);
    appendLocalLog('info', 'properties', actor, `بروزرسانی قیمت ${updated.code}`, updated.title);
    return updated;
  },

  // ---------------- CONFIDENTIAL INFO ----------------
  async updateConfidentialInfo(
    propertyId: string,
    confidential: PropertyConfidentialInfo,
    actor = 'مدیر سیستم'
  ): Promise<Property> {
    if (isRemoteBackendConfigured()) {
      const latestNeg = confidential.negotiationHistory?.[0]?.summary ?? '';
      const rawConf = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/properties/${propertyId}/confidential/`,
        {
          method: 'PUT',
          body: JSON.stringify({
            owner_name: confidential.ownerName,
            owner_phone: confidential.ownerPhone,
            exact_address: confidential.exactAddress,
            internal_notes: confidential.internalNotes,
            negotiation_summary: latestNeg,
          }),
        }
      );
      const prop = await this.getPropertyById(propertyId);
      return {
        ...prop,
        confidential: normalizeRemoteConfidential(rawConf),
      };
    }
    const all = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const idx = all.findIndex((p) => p.id === propertyId);
    if (idx === -1) throw new ApiRequestError('ملک یافت نشد.', 404);
    all[idx] = {
      ...all[idx],
      confidential,
      updatedAt: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.properties, all);

    const cl = readStorage<ConfidentialAccessLog[]>(
      STORAGE_KEYS.confidentialLogs,
      INITIAL_CONFIDENTIAL_LOGS
    );
    writeStorage(STORAGE_KEYS.confidentialLogs, [
      {
        id: `clog-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor,
        propertyCode: all[idx].code,
        action: 'ویرایش اطلاعات محرمانه و سابقه مذاکره',
      },
      ...cl,
    ]);
    appendLocalLog('info', 'confidential', actor, `ویرایش محرمانه ${all[idx].code}`, 'اطلاعات مالک بروزرسانی شد.');
    return all[idx];
  },

  async listConfidentialLogs(): Promise<ConfidentialAccessLog[]> {
    if (isRemoteBackendConfigured()) {
      const rawList = await drfFetch<Array<Record<string, unknown>>>(
        '/api/v1/admin/confidential-logs/'
      );
      return rawList.map((row, idx) => ({
        id: String(row.id ?? `clog-${idx}`),
        timestamp: String(row.created_at ?? row.timestamp ?? new Date().toISOString()),
        actor: String(row.actor_username ?? row.actor ?? 'admin'),
        propertyCode: String(row.property_code ?? row.propertyCode ?? ''),
        action: String(row.action ?? ''),
      }));
    }
    return readStorage<ConfidentialAccessLog[]>(
      STORAGE_KEYS.confidentialLogs,
      INITIAL_CONFIDENTIAL_LOGS
    );
  },

  // ---------------- CODING, PREFIXES & TEMPLATES ----------------
  async listPrefixConfigs(): Promise<PropertyTypePrefixConfig[]> {
    const fetchList = isRemoteBackendConfigured()
      ? drfFetch<Array<Record<string, unknown>>>('/api/v1/admin/coding/prefixes/')
      : sameOriginFetch<Array<Record<string, unknown>>>('/api/v1/admin/coding/prefixes/');
    try {
      const rawList = await fetchList;
      const normalized: PropertyTypePrefixConfig[] = rawList.map((item) => ({
        id: String(item.id ?? item.prefix ?? ''),
        prefix: String(item.prefix ?? ''),
        category: String(item.category_slug ?? item.category ?? ''),
        title: String(item.title_fa ?? item.title ?? ''),
        digitsCount: Number(item.digits_count ?? item.digitsCount ?? 4) || 4,
        nextSequence: Number(item.next_sequence ?? item.nextSequence ?? 1001) || 1001,
        separator: String(item.separator ?? '-'),
        pattern: String(item.pattern ?? '{PREFIX}{SEP}{SEQ}'),
        suffix: String(item.suffix ?? ''),
        includeYear:
          item.include_year === undefined
            ? Boolean(item.includeYear ?? false)
            : Boolean(item.include_year),
        description: String(item.description ?? ''),
        templateId:
          item.template_id ?? item.templateId ? String(item.template_id ?? item.templateId) : null,
        sampleCode: item.sample_code ?? item.sampleCode ? String(item.sample_code ?? item.sampleCode) : undefined,
        usageCount:
          item.usage_count !== undefined || item.usageCount !== undefined
            ? Number(item.usage_count ?? item.usageCount ?? 0)
            : undefined,
        isActive: item.is_active === undefined ? Boolean(item.isActive ?? true) : Boolean(item.is_active),
        createdAt: item.created_at ? String(item.created_at) : item.createdAt ? String(item.createdAt) : undefined,
        updatedAt: item.updated_at ? String(item.updated_at) : item.updatedAt ? String(item.updatedAt) : undefined,
      }));
      writeStorage(STORAGE_KEYS.prefixes, normalized);
      return normalized;
    } catch (err) {
      if (isRemoteBackendConfigured()) throw err;
      return readStorage<PropertyTypePrefixConfig[]>(STORAGE_KEYS.prefixes, INITIAL_PREFIX_CONFIGS);
    }
  },

  async updatePrefixConfig(
    idOrPrefix: string,
    patch: Partial<PropertyTypePrefixConfig>
  ): Promise<PropertyTypePrefixConfig[]> {
    const body: Record<string, unknown> = {};
    if (patch.prefix !== undefined) body.prefix = patch.prefix;
    if (patch.category !== undefined) body.category_slug = patch.category;
    if (patch.title !== undefined) body.title_fa = patch.title;
    if (patch.digitsCount !== undefined) body.digits_count = patch.digitsCount;
    if (patch.nextSequence !== undefined) body.next_sequence = patch.nextSequence;
    if (patch.separator !== undefined) body.separator = patch.separator;
    if (patch.pattern !== undefined) body.pattern = patch.pattern;
    if (patch.suffix !== undefined) body.suffix = patch.suffix;
    if (patch.includeYear !== undefined) body.include_year = patch.includeYear;
    if (patch.description !== undefined) body.description = patch.description;
    if (patch.templateId !== undefined) body.template_id = patch.templateId;
    if (patch.isActive !== undefined) body.is_active = patch.isActive;

    const endpoint = `/api/v1/admin/coding/prefixes/${encodeURIComponent(String(idOrPrefix))}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    } else {
      await sameOriginFetch<Record<string, unknown>>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    }
    return this.listPrefixConfigs();
  },

  async addPrefixConfig(payload: {
    prefix: string;
    category?: string;
    title: string;
    digitsCount: number;
    nextSequence: number;
    separator?: string;
    pattern?: string;
    suffix?: string;
    includeYear?: boolean;
    description?: string;
    templateId?: string | null;
    isActive?: boolean;
  }): Promise<PropertyTypePrefixConfig[]> {
    const cleanPrefix = payload.prefix.trim().toUpperCase();
    const cleanCategory = (payload.category || cleanPrefix).trim().toLowerCase();
    const body = {
      prefix: cleanPrefix,
      category_slug: cleanCategory,
      title_fa: payload.title.trim(),
      digits_count: payload.digitsCount,
      next_sequence: payload.nextSequence,
      separator: payload.separator ?? '-',
      pattern: payload.pattern ?? '{PREFIX}{SEP}{SEQ}',
      suffix: payload.suffix ?? '',
      include_year: Boolean(payload.includeYear),
      description: payload.description ?? '',
      template_id: payload.templateId ?? null,
      is_active: payload.isActive !== false,
    };
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>('/api/v1/admin/coding/prefixes/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    } else {
      await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/coding/prefixes/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }
    return this.listPrefixConfigs();
  },

  async getPrefixDependencies(idOrPrefix: string): Promise<CodingDependencyInfo> {
    const endpoint = `/api/v1/admin/coding/prefixes/${encodeURIComponent(idOrPrefix)}/dependencies/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rawProps = Array.isArray(raw.linkedProperties ?? raw.linked_properties)
      ? ((raw.linkedProperties ?? raw.linked_properties) as Array<Record<string, unknown>>)
      : [];
    return {
      id: String(raw.id ?? ''),
      prefix: String(raw.prefix ?? ''),
      categorySlug: String(raw.categorySlug ?? raw.category_slug ?? ''),
      title: String(raw.title ?? raw.title_fa ?? ''),
      isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : Boolean(raw.is_active ?? true),
      totalPropertiesCount: Number(raw.totalPropertiesCount ?? raw.total_properties_count ?? 0),
      activePropertiesCount: Number(raw.activePropertiesCount ?? raw.active_properties_count ?? 0),
      registryCount: Number(raw.registryCount ?? raw.registry_count ?? 0),
      hasDependencies: Boolean(raw.hasDependencies ?? raw.has_dependencies ?? false),
      canDeleteDirectly: Boolean(raw.canDeleteDirectly ?? raw.can_delete_directly ?? true),
      linkedProperties: rawProps.map((p) => ({
        id: String(p.id ?? ''),
        code: String(p.code ?? ''),
        title: String(p.title ?? ''),
        status: String(p.status ?? ''),
        category: String(p.category ?? ''),
      })),
    };
  },

  async deletePrefixConfig(
    idOrPrefix: string,
    options?: { safeDetach?: boolean }
  ): Promise<{ configs: PropertyTypePrefixConfig[]; preservedPropertiesCount: number }> {
    const query = options?.safeDetach ? '?safe_detach=true' : '';
    const endpoint = `/api/v1/admin/coding/prefixes/${encodeURIComponent(idOrPrefix)}/${query}`;
    const res = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' });
    const configs = await this.listPrefixConfigs();
    return {
      configs,
      preservedPropertiesCount: Number(
        res.preservedPropertiesCount ?? res.preserved_properties_count ?? 0
      ),
    };
  },

  async listCodingTemplates(): Promise<CodingTemplate[]> {
    const endpoint = '/api/v1/admin/coding/templates/';
    const rawList = isRemoteBackendConfigured()
      ? await drfFetch<Array<Record<string, unknown>>>(endpoint)
      : await sameOriginFetch<Array<Record<string, unknown>>>(endpoint);
    return rawList.map((t) => ({
      id: String(t.id ?? ''),
      key: String(t.key ?? ''),
      name: String(t.name ?? ''),
      description: String(t.description ?? ''),
      prefixSuggestion: String(t.prefixSuggestion ?? t.prefix_suggestion ?? 'OFC'),
      categorySlug: String(t.categorySlug ?? t.category_slug ?? ''),
      titleSuggestion: String(t.titleSuggestion ?? t.title_suggestion ?? ''),
      separator: String(t.separator ?? '-'),
      pattern: String(t.pattern ?? '{PREFIX}{SEP}{SEQ}'),
      digitsCount: Number(t.digitsCount ?? t.digits_count ?? 4) || 4,
      startSequence: Number(t.startSequence ?? t.start_sequence ?? 1001) || 1001,
      suffix: String(t.suffix ?? ''),
      includeYear: Boolean(t.includeYear ?? t.include_year ?? false),
      isSystemDefault: Boolean(t.isSystemDefault ?? t.is_system_default ?? false),
      isActive: t.isActive !== undefined ? Boolean(t.isActive) : Boolean(t.is_active ?? true),
      sampleCode: String(t.sampleCode ?? t.sample_code ?? ''),
      createdAt: String(t.createdAt ?? t.created_at ?? new Date().toISOString()),
      updatedAt: String(t.updatedAt ?? t.updated_at ?? new Date().toISOString()),
    }));
  },

  async createCodingTemplate(payload: {
    name: string;
    description?: string;
    prefixSuggestion: string;
    categorySlug?: string;
    titleSuggestion?: string;
    separator: string;
    pattern: string;
    digitsCount: number;
    startSequence: number;
    suffix?: string;
    includeYear?: boolean;
    isActive?: boolean;
  }): Promise<CodingTemplate[]> {
    const body = {
      name: payload.name.trim(),
      description: payload.description?.trim() ?? '',
      prefix_suggestion: payload.prefixSuggestion.trim().toUpperCase(),
      category_slug: (payload.categorySlug || payload.prefixSuggestion).trim().toLowerCase(),
      title_suggestion: payload.titleSuggestion?.trim() ?? '',
      separator: payload.separator,
      pattern: payload.pattern,
      digits_count: payload.digitsCount,
      start_sequence: payload.startSequence,
      suffix: payload.suffix?.trim().toUpperCase() ?? '',
      include_year: Boolean(payload.includeYear),
      is_active: payload.isActive !== false,
    };
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>('/api/v1/admin/coding/templates/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    } else {
      await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/coding/templates/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }
    return this.listCodingTemplates();
  },

  async updateCodingTemplate(
    templateId: string,
    payload: Partial<{
      name: string;
      description: string;
      prefixSuggestion: string;
      categorySlug: string;
      titleSuggestion: string;
      separator: string;
      pattern: string;
      digitsCount: number;
      startSequence: number;
      suffix: string;
      includeYear: boolean;
      isActive: boolean;
    }>
  ): Promise<CodingTemplate[]> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) body.name = payload.name.trim();
    if (payload.description !== undefined) body.description = payload.description.trim();
    if (payload.prefixSuggestion !== undefined) body.prefix_suggestion = payload.prefixSuggestion.trim().toUpperCase();
    if (payload.categorySlug !== undefined) body.category_slug = payload.categorySlug.trim().toLowerCase();
    if (payload.titleSuggestion !== undefined) body.title_suggestion = payload.titleSuggestion.trim();
    if (payload.separator !== undefined) body.separator = payload.separator;
    if (payload.pattern !== undefined) body.pattern = payload.pattern;
    if (payload.digitsCount !== undefined) body.digits_count = payload.digitsCount;
    if (payload.startSequence !== undefined) body.start_sequence = payload.startSequence;
    if (payload.suffix !== undefined) body.suffix = payload.suffix.trim().toUpperCase();
    if (payload.includeYear !== undefined) body.include_year = Boolean(payload.includeYear);
    if (payload.isActive !== undefined) body.is_active = Boolean(payload.isActive);

    const endpoint = `/api/v1/admin/coding/templates/${encodeURIComponent(templateId)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    } else {
      await sameOriginFetch<Record<string, unknown>>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    }
    return this.listCodingTemplates();
  },

  async deleteCodingTemplate(templateId: string): Promise<CodingTemplate[]> {
    const endpoint = `/api/v1/admin/coding/templates/${encodeURIComponent(templateId)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' });
    } else {
      await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'DELETE' });
    }
    return this.listCodingTemplates();
  },

  async getNextPropertyCodePreview(params: {
    category?: string;
    prefix?: string;
  }): Promise<NextPropertyCodePreview> {
    const qs = new URLSearchParams();
    if (params.category?.trim()) qs.set('category', params.category.trim());
    if (params.prefix?.trim()) qs.set('prefix', params.prefix.trim());
    const endpoint = `/api/v1/admin/coding/next-code/${qs.toString() ? `?${qs.toString()}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    return {
      id: raw.id ? String(raw.id) : undefined,
      prefix: String(raw.prefix ?? ''),
      categorySlug: String(raw.categorySlug ?? raw.category_slug ?? ''),
      title: raw.title ?? raw.title_fa ? String(raw.title ?? raw.title_fa) : undefined,
      digitsCount: raw.digitsCount ?? raw.digits_count ? Number(raw.digitsCount ?? raw.digits_count) : undefined,
      nextSequence: Number(raw.nextSequence ?? raw.next_sequence ?? 1001),
      separator: raw.separator !== undefined ? String(raw.separator) : undefined,
      pattern: raw.pattern ? String(raw.pattern) : undefined,
      suffix: raw.suffix !== undefined ? String(raw.suffix) : undefined,
      includeYear:
        raw.includeYear !== undefined || raw.include_year !== undefined
          ? Boolean(raw.includeYear ?? raw.include_year)
          : undefined,
      isActive:
        raw.isActive !== undefined || raw.is_active !== undefined
          ? Boolean(raw.isActive ?? raw.is_active)
          : undefined,
      code: String(raw.code ?? ''),
      configured: Boolean(raw.configured ?? true),
    };
  },

  async listCodeHistory(search?: string): Promise<CodeHistoryEntry[]> {
    const q = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const endpoint = `/api/v1/admin/coding/history/${q}`;
    try {
      const rawList = isRemoteBackendConfigured()
        ? await drfFetch<Array<Record<string, unknown>>>(endpoint)
        : await sameOriginFetch<Array<Record<string, unknown>>>(endpoint);
      return rawList.map((entry, idx) => ({
        id: String(entry.id ?? `ch-${idx}`),
        code: String(entry.code ?? ''),
        prefix: String(entry.prefix ?? ''),
        sequenceNumber:
          entry.sequence_number !== undefined || entry.sequenceNumber !== undefined
            ? Number(entry.sequence_number ?? entry.sequenceNumber)
            : undefined,
        propertyId: entry.property_id ?? entry.propertyId ? String(entry.property_id ?? entry.propertyId) : undefined,
        propertyTitle: String(entry.property_title_snapshot ?? entry.propertyTitle ?? ''),
        createdAt: String(entry.created_at ?? entry.createdAt ?? new Date().toISOString()),
        createdBy: String(entry.allocated_by_username ?? entry.createdBy ?? 'system'),
      }));
    } catch (err) {
      if (isRemoteBackendConfigured()) throw err;
      return readStorage<CodeHistoryEntry[]>(STORAGE_KEYS.codeHistory, INITIAL_CODE_HISTORY);
    }
  },

  // ---------------- MEDIA (REAL SERVER UPLOAD, FILTERS, DEPENDENCIES, DOWNLOAD, BATCH) ----------------
  async listMedia(filters?: {
    scope?: string;
    mediaType?: string;
    propertyCode?: string;
    category?: string;
    dealType?: string;
    propertyStatus?: string;
    q?: string;
  }): Promise<MediaAsset[]> {
    const params = new URLSearchParams();
    if (filters?.scope && filters.scope !== 'all') params.set('scope', filters.scope);
    if (filters?.mediaType && filters.mediaType !== 'all') params.set('mediaType', filters.mediaType);
    if (filters?.propertyCode?.trim()) params.set('propertyCode', filters.propertyCode.trim());
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.dealType && filters.dealType !== 'all') params.set('dealType', filters.dealType);
    if (filters?.propertyStatus && filters.propertyStatus !== 'all') {
      params.set('propertyStatus', filters.propertyStatus);
    }
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const query = params.toString();
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<{ results?: Array<Record<string, unknown>> }>(
          `/api/v1/admin/media/${query ? `?${query}` : ''}`
        )
      : await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>(
          `/api/v1/admin/media/${query ? `?${query}` : ''}`
        );
    return (raw.results ?? []).map(normalizeMediaAsset);
  },

  async getMediaDependencies(id: string): Promise<MediaDependencyInfo> {
    const endpoint = `/api/v1/admin/media/${encodeURIComponent(id)}/dependencies/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const linkedRaw = Array.isArray(raw.linkedProperties ?? raw.linked_properties)
      ? ((raw.linkedProperties ?? raw.linked_properties) as Array<Record<string, unknown>>)
      : [];
    const linkedProperties: MediaLinkedProperty[] = linkedRaw.map((p) => ({
      id: String(p.id ?? ''),
      code: String(p.code ?? ''),
      title: String(p.title ?? ''),
      category: String(p.category ?? ''),
      dealType: String(p.dealType ?? p.deal_type ?? ''),
      status: String(p.status ?? 'active'),
    }));
    const cmsUsages = Array.isArray(raw.cmsUsages ?? raw.cms_usages)
      ? ((raw.cmsUsages ?? raw.cms_usages) as unknown[]).map((x) => String(x))
      : [];
    const activeCount = Number(
      raw.activeCount ?? raw.active_count ?? linkedProperties.filter((p) => p.status === 'active').length
    );
    return {
      id: String(raw.id ?? id),
      title: String(raw.title ?? ''),
      url: String(raw.url ?? ''),
      linkedProperties,
      cmsUsages,
      usageCount: Number(raw.usageCount ?? raw.usage_count ?? linkedProperties.length + cmsUsages.length),
      activeCount,
      hasBlockingDependencies: Boolean(
        raw.hasBlockingDependencies ?? raw.has_blocking_dependencies ?? (activeCount > 0 || cmsUsages.length > 0)
      ),
    };
  },

  async downloadMediaOriginal(asset: MediaAsset): Promise<void> {
    const base = isRemoteBackendConfigured() ? getApiBaseUrl() : '';
    const token = getStoredAccessToken();
    const endpoint = `${base}/api/v1/admin/media/${encodeURIComponent(asset.id)}/download/`;
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(endpoint, { headers });
    if (!response.ok) {
      throw new ApiRequestError('امکان دانلود فایل اصلی وجود ندارد.', response.status);
    }
    const blob = await response.blob();
    const ext = asset.url.split('.').pop()?.split('?')[0] || (asset.mediaType === 'video' ? 'mp4' : 'jpg');
    const filename = `${(asset.title || asset.id).replace(/[^\w\u0600-\u06FF.-]+/g, '_')}.${ext}`;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  },

  async batchMediaAction(payload: {
    action: 'delete' | 'update_alt' | 'link_property';
    mediaIds: string[];
    alt?: string;
    propertyCode?: string;
    forceUnlink?: boolean;
  }): Promise<MediaBatchActionResult> {
    const endpoint = '/api/v1/admin/media/batch/';
    const body = {
      action: payload.action,
      media_ids: payload.mediaIds,
      mediaIds: payload.mediaIds,
      alt: payload.alt,
      property_code: payload.propertyCode,
      propertyCode: payload.propertyCode,
      force_unlink: Boolean(payload.forceUnlink),
      forceUnlink: Boolean(payload.forceUnlink),
    };
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
    const unlinkedUrls = Array.isArray(raw.unlinkedUrls ?? raw.unlinked_urls)
      ? ((raw.unlinkedUrls ?? raw.unlinked_urls) as unknown[]).map((u) => String(u))
      : [];
    if (unlinkedUrls.length > 0 && !isRemoteBackendConfigured()) {
      const props = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
      const nextProps = props.map((p) => ({
        ...p,
        images: p.images.filter((img) => !unlinkedUrls.includes(img.url)),
        videoUrl: p.videoUrl && unlinkedUrls.includes(p.videoUrl) ? undefined : p.videoUrl,
      }));
      writeStorage(STORAGE_KEYS.properties, nextProps);
      void syncCatalogSnapshot(nextProps);
    }
    return {
      action: String(raw.action ?? payload.action) as MediaBatchActionResult['action'],
      updatedCount: Number(raw.updatedCount ?? raw.updated_count ?? 0),
      deletedCount: Number(raw.deletedCount ?? raw.deleted_count ?? 0),
      deletedIds: Array.isArray(raw.deletedIds ?? raw.deleted_ids)
        ? ((raw.deletedIds ?? raw.deleted_ids) as unknown[]).map((x) => String(x))
        : [],
      unlinkedUrls,
    };
  },

  async uploadMediaFile(
    file: File,
    options: {
      title?: string;
      alt?: string;
      scope?: MediaAsset['scope'];
      propertyCode?: string;
      dimensions?: string;
    } = {},
    onProgress?: (percent: number) => void
  ): Promise<MediaAsset> {
    const formData = new FormData();
    formData.append('file', file);
    if (options.title?.trim()) formData.append('title', options.title.trim());
    if (options.alt?.trim()) formData.append('alt', options.alt.trim());
    formData.append('scope', options.scope ?? 'library');
    if (options.propertyCode?.trim()) formData.append('propertyCode', options.propertyCode.trim());
    if (options.dimensions?.trim()) formData.append('dimensions', options.dimensions.trim());

    const raw = await uploadFormDataWithProgress<Record<string, unknown>>(
      '/api/v1/media/upload/',
      formData,
      onProgress
    );
    return normalizeMediaAsset(raw);
  },

  async updateMediaMetadata(
    id: string,
    patch: { title?: string; alt?: string; propertyCode?: string }
  ): Promise<MediaAsset> {
    const body: Record<string, unknown> = { ...patch };
    if (patch.propertyCode !== undefined) {
      body.property_code = patch.propertyCode;
    }
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(`/api/v1/admin/media/${encodeURIComponent(id)}/`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      : await sameOriginFetch<Record<string, unknown>>(
          `/api/v1/admin/media/${encodeURIComponent(id)}/`,
          {
            method: 'PATCH',
            body: JSON.stringify(body),
          }
        );
    return normalizeMediaAsset(raw);
  },

  async updateMediaAlt(id: string, alt: string): Promise<MediaAsset> {
    return this.updateMediaMetadata(id, { alt });
  },

  async replaceMediaFile(
    id: string,
    file: File,
    options: { dimensions?: string } = {},
    onProgress?: (percent: number) => void
  ): Promise<MediaAsset> {
    const formData = new FormData();
    formData.append('file', file);
    if (options.dimensions?.trim()) formData.append('dimensions', options.dimensions.trim());
    const raw = await uploadFormDataWithProgress<Record<string, unknown>>(
      `/api/v1/admin/media/${encodeURIComponent(id)}/replace/`,
      formData,
      onProgress
    );
    return normalizeMediaAsset(raw);
  },

  async deleteMedia(id: string, forceUnlink = false): Promise<void> {
    const query = forceUnlink ? '?force_unlink=true' : '';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(
          `/api/v1/admin/media/${encodeURIComponent(id)}/${query}`,
          { method: 'DELETE' }
        )
      : await sameOriginFetch<Record<string, unknown>>(
          `/api/v1/admin/media/${encodeURIComponent(id)}/${query}`,
          { method: 'DELETE' }
        );
    const unlinkedUrl = raw?.unlinkedUrl ?? raw?.unlinked_url;
    if (typeof unlinkedUrl === 'string' && unlinkedUrl && !isRemoteBackendConfigured()) {
      const props = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
      const nextProps = props.map((p) => ({
        ...p,
        images: p.images.filter((img) => img.url !== unlinkedUrl),
        videoUrl: p.videoUrl === unlinkedUrl ? undefined : p.videoUrl,
      }));
      writeStorage(STORAGE_KEYS.properties, nextProps);
      void syncCatalogSnapshot(nextProps);
    }
  },

  // ---------------- USERS, CUSTOM RBAC ROLES & PANEL LAYOUT PREFERENCES ----------------
  async listUsers(): Promise<UserAccount[]> {
    const rawList = isRemoteBackendConfigured()
      ? await drfFetch<Array<Record<string, unknown>>>('/api/v1/admin/accounts/')
      : await sameOriginFetch<Array<Record<string, unknown>>>('/api/v1/admin/accounts/');
    return (Array.isArray(rawList) ? rawList : []).map(normalizeRemoteAdminUser);
  },

  async createOrUpdateAdminUser(payload: {
    id?: string;
    firstName: string;
    lastName: string;
    username: string;
    phone: string;
    role: UserRole;
    customRoleId?: string | null;
    permissions?: AdminPermissionKey[];
    granularPermissions?: GranularPermissionsPayload;
    password?: string;
    isActive: boolean;
  }): Promise<UserAccount> {
    if (isRemoteBackendConfigured()) {
      const backendRole =
        payload.role === 'advisor' ? 'operator' : payload.role === 'user' ? 'operator' : payload.role;
      const body: Record<string, unknown> = {
        username: payload.username.trim(),
        first_name: payload.firstName.trim(),
        last_name: payload.lastName.trim(),
        phone: payload.phone.trim(),
        role: backendRole,
        is_active: payload.isActive,
      };
      if (payload.permissions !== undefined) {
        body.permissions = payload.permissions;
      }
      if (payload.customRoleId !== undefined) {
        body.custom_role_id = payload.customRoleId;
      }
      if (payload.granularPermissions !== undefined) {
        body.granular_permissions = payload.granularPermissions;
      }
      if (payload.password && payload.password.trim().length >= 8) {
        body.password = payload.password.trim();
      }
      const raw = payload.id
        ? await drfFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${payload.id}/`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : await drfFetch<Record<string, unknown>>('/api/v1/admin/accounts/', {
            method: 'POST',
            body: JSON.stringify(body),
          });
      return normalizeRemoteAdminUser(raw);
    }

    const expressRole = payload.role === 'user' ? 'editor' : payload.role;
    const body: Record<string, unknown> = {
      username: payload.username.trim(),
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      phone: payload.phone.trim(),
      role: expressRole,
      isActive: payload.isActive,
      permissions: payload.permissions ?? [],
    };
    if (payload.customRoleId !== undefined) body.customRoleId = payload.customRoleId;
    if (payload.granularPermissions !== undefined) {
      body.granularPermissions = payload.granularPermissions;
    }
    if (payload.password && payload.password.trim()) {
      body.password = payload.password.trim();
    }
    const raw = payload.id
      ? await sameOriginFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${payload.id}/`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      : await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/accounts/', {
          method: 'POST',
          body: JSON.stringify(body),
        });
    const updated = normalizeRemoteAdminUser(raw);
    appendLocalLog(
      'info',
      'auth',
      'مدیر اصلی',
      payload.id ? `ویرایش حساب مدیر ${updated.username}` : `افزودن حساب مدیر ${updated.username}`,
      updated.fullName
    );
    return updated;
  },

  async updateUserAccess(
    id: string,
    patch: {
      role?: UserRole;
      isActive?: boolean;
      permissions?: AdminPermissionKey[];
      customRoleId?: string | null;
      granularPermissions?: GranularPermissionsPayload;
    }
  ): Promise<UserAccount> {
    if (isRemoteBackendConfigured()) {
      const body: Record<string, unknown> = {};
      if (patch.role !== undefined) {
        body.role = patch.role === 'advisor' || patch.role === 'user' ? 'operator' : patch.role;
      }
      if (patch.isActive !== undefined) {
        body.is_active = patch.isActive;
      }
      if (patch.permissions !== undefined) {
        body.permissions = patch.permissions;
      }
      if (patch.customRoleId !== undefined) {
        body.custom_role_id = patch.customRoleId;
      }
      if (patch.granularPermissions !== undefined) {
        body.granular_permissions = patch.granularPermissions;
      }
      const raw = await drfFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${id}/`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return normalizeRemoteAdminUser(raw);
    }

    const body: Record<string, unknown> = {};
    if (patch.role !== undefined) {
      body.role = patch.role === 'user' ? 'editor' : patch.role;
    }
    if (patch.isActive !== undefined) {
      body.isActive = patch.isActive;
    }
    if (patch.permissions !== undefined) {
      body.permissions = patch.permissions;
    }
    if (patch.customRoleId !== undefined) {
      body.customRoleId = patch.customRoleId;
    }
    if (patch.granularPermissions !== undefined) {
      body.granularPermissions = patch.granularPermissions;
    }
    const raw = await sameOriginFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return normalizeRemoteAdminUser(raw);
  },

  async deleteAdminUser(id: string): Promise<void> {
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${id}/`, {
        method: 'DELETE',
      });
    } else {
      await sameOriginFetch<Record<string, unknown>>(`/api/v1/admin/accounts/${id}/`, {
        method: 'DELETE',
      });
    }
    appendLocalLog('warning', 'auth', 'مدیر اصلی', 'حذف حساب مدیر فرعی', id);
  },

  async listAdminRoles(): Promise<{
    results: CustomAdminRole[];
    subsectionCatalog: Record<string, string[]>;
  }> {
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>('/api/v1/admin/roles/')
      : await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/roles/');
    const results = Array.isArray(raw.results)
      ? (raw.results as Array<Record<string, unknown>>).map(normalizeCustomRole)
      : [];
    const subsectionCatalog =
      (raw.subsectionCatalog ?? raw.subsection_catalog ?? {}) as Record<string, string[]>;
    return { results, subsectionCatalog };
  },

  async saveAdminRole(payload: {
    id?: string;
    name: string;
    key?: string;
    description?: string;
    permissions: AdminPermissionKey[];
    crudPermissions: Record<string, CrudGrantMap>;
    actionPermissions: Record<AdminStandaloneActionKey, boolean>;
    subsectionPermissions?: Record<string, Record<string, boolean>>;
    isActive?: boolean;
  }): Promise<CustomAdminRole> {
    const body = {
      name: payload.name,
      key: payload.key,
      description: payload.description ?? '',
      permissions: payload.permissions,
      crud_permissions: payload.crudPermissions,
      crudPermissions: payload.crudPermissions,
      action_permissions: payload.actionPermissions,
      actionPermissions: payload.actionPermissions,
      subsection_permissions: payload.subsectionPermissions ?? {},
      subsectionPermissions: payload.subsectionPermissions ?? {},
      is_active: payload.isActive ?? true,
      isActive: payload.isActive ?? true,
    };
    const endpoint = payload.id ? `/api/v1/admin/roles/${payload.id}/` : '/api/v1/admin/roles/';
    const method = payload.id ? 'PATCH' : 'POST';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method, body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method,
          body: JSON.stringify(body),
        });
    return normalizeCustomRole(raw);
  },

  async deleteAdminRole(id: string): Promise<void> {
    const endpoint = `/api/v1/admin/roles/${encodeURIComponent(id)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch(endpoint, { method: 'DELETE' });
    } else {
      await sameOriginFetch(endpoint, { method: 'DELETE' });
    }
  },

  async listRoleAuditLogs(): Promise<RoleAuditLogItem[]> {
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<{ results?: Array<Record<string, unknown>> }>('/api/v1/admin/roles/audit/')
      : await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>('/api/v1/admin/roles/audit/');
    return (raw.results ?? []).map((item, idx) => ({
      id: String(item.id ?? `rlog-${idx}`),
      timestamp: String(item.timestamp ?? item.created_at ?? new Date().toISOString()),
      actor: String(item.actor ?? item.actor_label ?? 'مدیر'),
      action: String(item.action ?? ''),
      target: String(item.target ?? item.details ?? ''),
      details: String(item.details ?? ''),
    }));
  },

  async getPanelPreferences(): Promise<AdminPanelPreferences> {
    const endpoint = '/api/v1/admin/panel-preferences/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    return normalizePanelPreferences(raw);
  },

  async updatePanelPreferences(patch: Partial<AdminPanelPreferences>): Promise<AdminPanelPreferences> {
    const endpoint = '/api/v1/admin/panel-preferences/';
    const body = {
      pinned_drawers: patch.pinnedDrawers,
      pinnedDrawers: patch.pinnedDrawers,
      layout_config: patch.layoutConfig,
      layoutConfig: patch.layoutConfig,
    };
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
    const normalized = normalizePanelPreferences(raw);
    window.dispatchEvent(new CustomEvent('kashaneh:panel-preferences-updated', { detail: normalized }));
    return normalized;
  },

  async resetPanelPreferences(): Promise<AdminPanelPreferences> {
    const endpoint = '/api/v1/admin/panel-preferences/reset/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST' })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST' });
    const normalized = normalizePanelPreferences(raw);
    window.dispatchEvent(new CustomEvent('kashaneh:panel-preferences-updated', { detail: normalized }));
    return normalized;
  },

  async listAdminSecuritySessions(): Promise<AdminSecuritySession[]> {
    const rawList = isRemoteBackendConfigured()
      ? await drfFetch<Array<Record<string, unknown>>>('/api/v1/admin/auth/sessions/')
      : await sameOriginFetch<Array<Record<string, unknown>>>('/api/v1/admin/auth/sessions/');
    return (Array.isArray(rawList) ? rawList : []).map((s, idx) => ({
      id: String(s.id ?? `sess-${idx}`),
      adminName: String(s.fullName ?? s.full_name ?? s.subject_id ?? s.username ?? 'مدیر سامانه'),
      username: String(s.username ?? s.subject_id ?? 'admin'),
      deviceLabel: String(s.deviceLabel ?? s.device_label ?? 'مرورگر وب'),
      ipMasked: String(s.ipMasked ?? s.ip_masked ?? '—'),
      status: Boolean(s.isRevoked ?? s.is_revoked) ? 'expired' : 'active',
      lastActiveAt: String(
        s.lastActiveAt ?? s.last_active_at ?? s.createdAt ?? s.created_at ?? new Date().toISOString()
      ),
      eventNote: Boolean(s.isRevoked ?? s.is_revoked) ? 'لغو شده' : 'نشست فعال',
    }));
  },

  async terminateAdminSessionUi(id: string): Promise<AdminSecuritySession[]> {
    const endpoint = `/api/v1/admin/auth/sessions/${id}/revoke/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST' });
    } else {
      await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST' });
    }
    appendLocalLog('warning', 'auth', 'مدیر اصلی', 'لغو نشست مدیریتی', id);
    return this.listAdminSecuritySessions();
  },

  // ---------------- COMMUNICATIONS & BOTS (TELEGRAM / RUBIKA) ----------------
  async listSocialChannels(): Promise<SocialChannelConfig[]> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<{ bots?: Array<Record<string, unknown>> }>('/api/v1/admin/bots/');
      const bots = Array.isArray(raw.bots) ? raw.bots : [];
      return bots.map(normalizeRemoteBotChannel);
    }
    try {
      const raw = await sameOriginFetch<{ bots?: Array<Record<string, unknown>> }>(
        '/api/v1/admin/bots/'
      );
      const bots = Array.isArray(raw.bots) ? raw.bots : [];
      return bots.map(normalizeRemoteBotChannel);
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
        throw err;
      }
      return readStorage<SocialChannelConfig[]>(STORAGE_KEYS.social, INITIAL_SOCIAL_CHANNELS);
    }
  },

  async updateSocialChannel(
    id: string,
    patch: Partial<SocialChannelConfig> & { telethonPatch?: TelethonWritePayload }
  ): Promise<SocialChannelConfig> {
    let platform = patch.platform;
    if (!platform) {
      if (id === 'telegram' || id === 'rubika' || id === 'telegram_supplemental') {
        platform = id;
      } else {
        const all = await this.listSocialChannels();
        platform = all.find((c) => c.id === id)?.platform;
      }
    }
    const body: Record<string, unknown> = {};
    if (patch.name !== undefined) body.name = patch.name;
    if (patch.enabled !== undefined) body.enabled = patch.enabled;
    if (patch.destination !== undefined) body.destination = patch.destination;
    if (patch.secondaryDestination !== undefined) {
      body.secondary_destination = patch.secondaryDestination;
    }
    if (patch.autoShareFeatured !== undefined) {
      body.auto_share_featured = patch.autoShareFeatured;
    }
    if (patch.notifyOnPriceChange !== undefined) {
      body.notify_on_price_change = patch.notifyOnPriceChange;
    }
    if (patch.includePriceInCaption !== undefined) {
      body.include_price_in_caption = patch.includePriceInCaption;
    }
    if (patch.commands !== undefined) {
      body.commands_config = patch.commands;
    }
    if (patch.telethonPatch && platform === 'telegram_supplemental') {
      const tp = patch.telethonPatch;
      const tBody: Record<string, unknown> = {};
      if (tp.authMode !== undefined) tBody.auth_mode = tp.authMode;
      if (tp.proxyMode !== undefined) tBody.proxy_mode = tp.proxyMode;
      if (tp.apiId !== undefined && tp.apiId.trim()) tBody.api_id = tp.apiId.trim();
      if (tp.apiHash !== undefined && tp.apiHash.trim()) tBody.api_hash = tp.apiHash.trim();
      if (tp.botToken !== undefined && tp.botToken.trim()) tBody.bot_token = tp.botToken.trim();
      if (tp.sessionString !== undefined && tp.sessionString.trim()) {
        tBody.session_string = tp.sessionString.trim();
      }
      if (tp.phoneNumber !== undefined && tp.phoneNumber.trim()) {
        tBody.phone_number = tp.phoneNumber.trim();
      }
      if (tp.sessionName !== undefined && tp.sessionName.trim()) {
        tBody.session_name = tp.sessionName.trim();
      }
      if (tp.deviceModel !== undefined && tp.deviceModel.trim()) {
        tBody.device_model = tp.deviceModel.trim();
      }
      if (tp.systemVersion !== undefined && tp.systemVersion.trim()) {
        tBody.system_version = tp.systemVersion.trim();
      }
      if (tp.appVersion !== undefined && tp.appVersion.trim()) {
        tBody.app_version = tp.appVersion.trim();
      }
      if (tp.useLargeMediaUpload !== undefined) {
        tBody.use_large_media_upload = tp.useLargeMediaUpload;
      }
      if (tp.autoReconnect !== undefined) {
        tBody.auto_reconnect = tp.autoReconnect;
      }
      if (tp.floodSleepThreshold !== undefined) {
        tBody.flood_sleep_threshold = tp.floodSleepThreshold;
      }
      if (tp.clearAllCredentials) tBody.clear_all_credentials = true;
      if (tp.clearBotToken) tBody.clear_bot_token = true;
      if (tp.clearSessionString) tBody.clear_session_string = true;
      if (tp.clearPhoneNumber) tBody.clear_phone_number = true;
      if (Object.keys(tBody).length > 0) {
        body.telethon = tBody;
      }
    }

    if (isRemoteBackendConfigured()) {
      if (!platform) throw new ApiRequestError('بستر ربات مشخص نیست.', 400);
      const raw = await drfFetch<Record<string, unknown>>(`/api/v1/admin/bots/${platform}/`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      return normalizeRemoteBotChannel(raw);
    }

    if (platform) {
      try {
        const raw = await sameOriginFetch<Record<string, unknown>>(
          `/api/v1/admin/bots/${platform}/`,
          {
            method: 'PATCH',
            body: JSON.stringify(body),
          }
        );
        return normalizeRemoteBotChannel(raw);
      } catch (err) {
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403 || err.status === 400)) {
          throw err;
        }
      }
    }

    const { telethonPatch: _omitSecrets, ...safePatch } = patch;
    const list = readStorage<SocialChannelConfig[]>(STORAGE_KEYS.social, INITIAL_SOCIAL_CHANNELS);
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new ApiRequestError('کانال یافت نشد.', 404);
    list[idx] = { ...list[idx], ...safePatch };
    writeStorage(STORAGE_KEYS.social, list);
    appendLocalLog('info', 'communications', 'مدیر سیستم', `ویرایش ${list[idx].name}`, list[idx].destination);
    return list[idx];
  },

  async checkBotConnection(platform: BotPlatform): Promise<BotConnectionCheckResult> {
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(`/api/v1/admin/bots/${platform}/check/`, {
          method: 'POST',
          body: JSON.stringify({}),
        })
      : await sameOriginFetch<Record<string, unknown>>(`/api/v1/admin/bots/${platform}/check/`, {
          method: 'POST',
          body: JSON.stringify({}),
        });

    return {
      platform: (String(raw.platform ?? platform) as BotPlatform),
      apiReachable: Boolean(raw.api_reachable ?? raw.apiReachable),
      listenerActive: Boolean(raw.listener_active ?? raw.listenerActive),
      connectionStatus: String(raw.connection_status ?? 'disconnected') as SocialChannelConfig['connectionStatus'],
      statusReason: String(raw.status_reason ?? ''),
      botUsername: raw.bot_username ? String(raw.bot_username) : undefined,
      webhookUrl: raw.webhook_url ? String(raw.webhook_url) : undefined,
      error: raw.error ? String(raw.error) : undefined,
      checkedAt: String(raw.checked_at ?? new Date().toISOString()),
      bot:
        raw.bot && typeof raw.bot === 'object'
          ? normalizeRemoteBotChannel(raw.bot as Record<string, unknown>)
          : undefined,
    };
  },

  // ---------------- EXTERNAL CONNECTIONS & TELEGRAM PROXY MANAGER ----------------
  async getExternalConnections(): Promise<ExternalConnectionsOverview> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/external-connections/'
    );
    return normalizeExternalConnectionsOverview(raw);
  },

  async updateTelegramProxyConfig(patch: {
    proxyEnabled?: boolean;
    autoFailoverEnabled?: boolean;
    fallbackToDirect?: boolean;
    maxFailoverAttempts?: number;
    cooldownSeconds?: number;
    activeProxyId?: string | null;
  }): Promise<ExternalConnectionsOverview> {
    const body: Record<string, unknown> = {};
    if (patch.proxyEnabled !== undefined) body.proxy_enabled = patch.proxyEnabled;
    if (patch.autoFailoverEnabled !== undefined) {
      body.auto_failover_enabled = patch.autoFailoverEnabled;
    }
    if (patch.fallbackToDirect !== undefined) {
      body.fallback_to_direct = patch.fallbackToDirect;
    }
    if (patch.maxFailoverAttempts !== undefined) {
      body.max_failover_attempts = patch.maxFailoverAttempts;
    }
    if (patch.cooldownSeconds !== undefined) {
      body.cooldown_seconds = patch.cooldownSeconds;
    }
    if (patch.activeProxyId !== undefined) {
      body.active_proxy_id = patch.activeProxyId;
    }
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/external-connections/telegram/config/',
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    return normalizeExternalConnectionsOverview(raw);
  },

  async createTelegramProxy(payload: TelegramProxyWritePayload): Promise<{
    proxy: TelegramProxyEndpoint;
    testResult: TelegramProxyProbeResult | null;
    overview: ExternalConnectionsOverview;
  }> {
    const isMtproto = payload.protocol === 'mtproto';
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/external-connections/telegram/proxies/',
      {
        method: 'POST',
        body: JSON.stringify({
          name: payload.name,
          protocol: payload.protocol,
          host: payload.host,
          port: payload.port,
          username: isMtproto ? '' : payload.username ?? '',
          password: isMtproto ? '' : payload.password ?? '',
          secret: isMtproto ? payload.secret ?? '' : '',
          priority: payload.priority ?? 10,
          is_enabled: isMtproto ? false : payload.isEnabled ?? true,
          is_default: isMtproto ? false : payload.isDefault ?? false,
          activate_after_test: isMtproto ? false : payload.activateAfterTest ?? false,
        }),
      }
    );
    return {
      proxy: normalizeTelegramProxyEndpoint((raw.proxy as Record<string, unknown>) ?? {}),
      testResult:
        raw.test_result && typeof raw.test_result === 'object'
          ? normalizeTelegramProxyProbe(raw.test_result as Record<string, unknown>)
          : null,
      overview: normalizeExternalConnectionsOverview(
        (raw.overview as Record<string, unknown>) ?? {}
      ),
    };
  },

  async updateTelegramProxy(
    proxyId: string,
    payload: Partial<TelegramProxyWritePayload>
  ): Promise<{
    proxy: TelegramProxyEndpoint;
    overview: ExternalConnectionsOverview;
  }> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) body.name = payload.name;
    if (payload.protocol !== undefined) body.protocol = payload.protocol;
    if (payload.host !== undefined) body.host = payload.host;
    if (payload.port !== undefined) body.port = payload.port;
    if (payload.username !== undefined) body.username = payload.username;
    if (payload.password !== undefined) body.password = payload.password;
    if (payload.secret !== undefined) body.secret = payload.secret;
    if (payload.clearCredentials !== undefined) body.clear_credentials = payload.clearCredentials;
    if (payload.priority !== undefined) body.priority = payload.priority;
    if (payload.isEnabled !== undefined) body.is_enabled = payload.isEnabled;
    if (payload.isDefault !== undefined) body.is_default = payload.isDefault;

    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/admin/external-connections/telegram/proxies/${encodeURIComponent(proxyId)}/`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    return {
      proxy: normalizeTelegramProxyEndpoint((raw.proxy as Record<string, unknown>) ?? {}),
      overview: normalizeExternalConnectionsOverview(
        (raw.overview as Record<string, unknown>) ?? {}
      ),
    };
  },

  async deleteTelegramProxy(proxyId: string): Promise<ExternalConnectionsOverview> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/admin/external-connections/telegram/proxies/${encodeURIComponent(proxyId)}/`,
      {
        method: 'DELETE',
      }
    );
    return normalizeExternalConnectionsOverview(raw);
  },

  async testDraftTelegramProxy(payload: {
    proxyId?: string;
    protocol: TelegramProxyProtocol;
    host: string;
    port: number;
    username?: string;
    password?: string;
  }): Promise<TelegramProxyProbeResult> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/external-connections/telegram/proxies/test-draft/',
      {
        method: 'POST',
        body: JSON.stringify({
          proxy_id: payload.proxyId ?? undefined,
          protocol: payload.protocol,
          host: payload.host,
          port: payload.port,
          username: payload.username ?? '',
          password: payload.password ?? '',
        }),
      }
    );
    return normalizeTelegramProxyProbe(raw);
  },

  async testSavedTelegramProxy(proxyId: string): Promise<{
    testResult: TelegramProxyProbeResult;
    proxy: TelegramProxyEndpoint;
    overview: ExternalConnectionsOverview;
  }> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/admin/external-connections/telegram/proxies/${encodeURIComponent(proxyId)}/test/`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
    return {
      testResult: normalizeTelegramProxyProbe(
        (raw.test_result as Record<string, unknown>) ?? {}
      ),
      proxy: normalizeTelegramProxyEndpoint((raw.proxy as Record<string, unknown>) ?? {}),
      overview: normalizeExternalConnectionsOverview(
        (raw.overview as Record<string, unknown>) ?? {}
      ),
    };
  },

  async activateTelegramProxy(
    proxyId: string,
    enableProxyMode = true
  ): Promise<{
    testResult: TelegramProxyProbeResult;
    proxy: TelegramProxyEndpoint;
    overview: ExternalConnectionsOverview;
  }> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/admin/external-connections/telegram/proxies/${encodeURIComponent(proxyId)}/activate/`,
      {
        method: 'POST',
        body: JSON.stringify({ enable_proxy_mode: enableProxyMode }),
      }
    );
    return {
      testResult: normalizeTelegramProxyProbe(
        (raw.test_result as Record<string, unknown>) ?? {}
      ),
      proxy: normalizeTelegramProxyEndpoint((raw.proxy as Record<string, unknown>) ?? {}),
      overview: normalizeExternalConnectionsOverview(
        (raw.overview as Record<string, unknown>) ?? {}
      ),
    };
  },

  async runTelegramProxiesHealthCheck(): Promise<{
    summary: Record<string, unknown>;
    overview: ExternalConnectionsOverview;
  }> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/external-connections/telegram/health-check/',
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
    return {
      summary: (raw.summary as Record<string, unknown>) ?? {},
      overview: normalizeExternalConnectionsOverview(
        (raw.overview as Record<string, unknown>) ?? {}
      ),
    };
  },

  async listPublicationHistory(): Promise<PublicationHistoryItem[]> {
    if (isRemoteBackendConfigured()) {
      const rawList = await drfFetch<Array<Record<string, unknown>>>('/api/v1/admin/bots/jobs/');
      return rawList.map(normalizeRemotePublicationJob);
    }
    try {
      const rawList = await sameOriginFetch<Array<Record<string, unknown>>>('/api/v1/admin/bots/jobs/');
      return rawList.map(normalizeRemotePublicationJob);
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
        throw err;
      }
      return readStorage<PublicationHistoryItem[]>(
        STORAGE_KEYS.pubHistory,
        INITIAL_PUBLICATION_HISTORY
      );
    }
  },

  async retryPublicationJob(id: string): Promise<PublicationHistoryItem> {
    if (isRemoteBackendConfigured()) {
      const history = await this.listPublicationHistory();
      const target = history.find((item) => item.id === id);
      if (!target) {
        throw new ApiRequestError('رکورد انتشار یافت نشد.', 404);
      }
      const raw = await drfFetch<Record<string, unknown>>(
        `/api/v1/admin/bots/${target.platform}/publish/`,
        {
          method: 'POST',
          body: JSON.stringify({
            property_id: target.propertyId,
            destination: target.destination,
          }),
        }
      );
      return normalizeRemotePublicationJob(raw);
    }
    try {
      const history = await this.listPublicationHistory();
      const target = history.find((item) => item.id === id);
      if (target) {
        const raw = await sameOriginFetch<Record<string, unknown>>(
          `/api/v1/admin/bots/${target.platform}/publish/`,
          {
            method: 'POST',
            body: JSON.stringify({
              property_id: target.propertyId,
              destination: target.destination,
            }),
          }
        );
        return normalizeRemotePublicationJob(raw);
      }
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
        throw err;
      }
    }
    const list = readStorage<PublicationHistoryItem[]>(
      STORAGE_KEYS.pubHistory,
      INITIAL_PUBLICATION_HISTORY
    );
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) throw new ApiRequestError('رکورد انتشار یافت نشد.', 404);
    const current = list[idx];
    const nextStatus: PublishJobStatus =
      current.status === 'delete_failed' ? 'pending_delete' : 'queued';
    list[idx] = {
      ...current,
      status: nextStatus,
      message: 'درخواست تلاش مجدد دستی در صف ارسال قرار گرفت.',
      timestamp: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.pubHistory, list);
    appendLocalLog(
      'info',
      'communications',
      'مدیر سیستم',
      `تلاش مجدد ارسال ${current.propertyCode}`,
      current.destination
    );
    return list[idx];
  },

  // ---------------- SEO (13-POINT ENGINE), LOGS & SETTINGS ----------------
  async getSeoSettings(): Promise<SeoSettings> {
    if (isRemoteBackendConfigured()) {
      const [rawSeo, rawSitemap] = await Promise.all([
        drfFetch<Record<string, unknown>>('/api/v1/admin/settings/seo/'),
        drfFetch<Record<string, unknown>>('/api/v1/seo/sitemap.json').catch(() => ({ count: 0 })),
      ]);
      return normalizeRemoteSeoSettings(rawSeo, Number(rawSitemap.count ?? 0) || 0);
    }
    try {
      const [rawSeo, rawSitemap] = await Promise.all([
        sameOriginFetch<Record<string, unknown>>('/api/v1/admin/settings/seo/'),
        sameOriginFetch<Record<string, unknown>>('/api/v1/seo/sitemap.json').catch(() => ({ count: 0 })),
      ]);
      const normalized = normalizeRemoteSeoSettings(rawSeo, Number(rawSitemap.count ?? 0) || 0);
      writeStorage(STORAGE_KEYS.seo, normalized);
      return normalized;
    } catch {
      return readStorage<SeoSettings>(STORAGE_KEYS.seo, INITIAL_SEO);
    }
  },

  async updateSeoSettings(patch: Partial<SeoSettings>): Promise<SeoSettings> {
    const body: Record<string, unknown> = {};
    if (patch.siteTitleTemplate !== undefined) body.site_title_template = patch.siteTitleTemplate;
    if (patch.defaultTitle !== undefined) body.default_title = patch.defaultTitle;
    if (patch.defaultDescription !== undefined) body.default_description = patch.defaultDescription;
    if (patch.defaultKeywords !== undefined) body.default_keywords = patch.defaultKeywords;
    if (patch.ogSiteName !== undefined) body.og_site_name = patch.ogSiteName;
    if (patch.defaultOgTitle !== undefined) body.default_og_title = patch.defaultOgTitle;
    if (patch.defaultOgDescription !== undefined) body.default_og_description = patch.defaultOgDescription;
    if (patch.ogDefaultImage !== undefined) body.og_default_image = patch.ogDefaultImage;
    if (patch.propertyTitlePattern !== undefined) body.property_title_pattern = patch.propertyTitlePattern;
    if (patch.propertyDescriptionPattern !== undefined) {
      body.property_description_pattern = patch.propertyDescriptionPattern;
    }
    if (patch.defaultSchemaType !== undefined) body.default_schema_type = patch.defaultSchemaType;
    if (patch.enableSchemaMarkup !== undefined) body.enable_schema_markup = patch.enableSchemaMarkup;
    if (patch.enableCanonicalUrls !== undefined) body.enable_canonical_urls = patch.enableCanonicalUrls;
    if (patch.autoGenerateSitemap !== undefined) body.auto_generate_sitemap = patch.autoGenerateSitemap;
    if (patch.robotsTxt !== undefined) body.robots_txt = patch.robotsTxt;
    if (patch.lastSitemapGeneratedAt !== undefined) body.last_sitemap_generated_at = patch.lastSitemapGeneratedAt;

    if (isRemoteBackendConfigured()) {
      const rawSeo = await drfFetch<Record<string, unknown>>('/api/v1/admin/settings/seo/', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      return normalizeRemoteSeoSettings(rawSeo, patch.indexedUrlsCount ?? 0);
    }
    try {
      const rawSeo = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/settings/seo/', {
        method: 'PUT',
        body: JSON.stringify({ ...patch, ...body }),
      });
      const updated = normalizeRemoteSeoSettings(rawSeo, patch.indexedUrlsCount ?? 0);
      writeStorage(STORAGE_KEYS.seo, updated);
      return updated;
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 403) throw err;
      const current = readStorage<SeoSettings>(STORAGE_KEYS.seo, INITIAL_SEO);
      const updated = { ...current, ...patch };
      writeStorage(STORAGE_KEYS.seo, updated);
      return updated;
    }
  },

  async analyzeSeo(payload: {
    title: string;
    description: string;
    keywords?: string[];
    slug?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImageUrl?: string;
    schemaType?: string;
    schemaEnabled?: boolean;
    canonicalUrl?: string;
    images?: Array<{ url: string; alt?: string }>;
    propertyId?: string;
    propertyCode?: string;
    contentText?: string;
  }): Promise<SeoAnalysisResult> {
    const localProps = readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    const body = {
      ...payload,
      og_title: payload.ogTitle,
      og_description: payload.ogDescription,
      og_image_url: payload.ogImageUrl,
      schema_type: payload.schemaType,
      schema_enabled: payload.schemaEnabled,
      canonical_url: payload.canonicalUrl,
      property_id: payload.propertyId,
      content_text: payload.contentText,
      catalogRows: isRemoteBackendConfigured()
        ? undefined
        : localProps.map((p) => ({
            id: p.id,
            code: p.code,
            title: p.title,
            seoTitle: p.seoTitle || p.title,
            seoDescription: p.seoDescription || p.description,
            slug: p.slug,
          })),
    };
    const endpoint = '/api/v1/admin/seo/analyze/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
    return normalizeSeoAnalysis(raw);
  },

  async suggestPropertySeo(payload: {
    title?: string;
    category?: string;
    dealType?: string;
    city?: string;
    district?: string;
    area?: number;
    landArea?: number;
    price?: number;
    deposit?: number;
    monthlyRent?: number;
    code?: string;
  }): Promise<SeoSuggestionResult> {
    const body = {
      ...payload,
      deal_type: payload.dealType,
      land_area: payload.landArea,
      monthly_rent: payload.monthlyRent,
    };
    const endpoint = '/api/v1/admin/seo/suggest/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
    return {
      seoTitle: String(raw.seo_title ?? raw.seoTitle ?? ''),
      seoDescription: String(raw.seo_description ?? raw.seoDescription ?? ''),
      seoKeywords: Array.isArray(raw.seo_keywords ?? raw.seoKeywords)
        ? ((raw.seo_keywords ?? raw.seoKeywords) as unknown[]).map((k) => String(k))
        : [],
      slug: String(raw.slug ?? ''),
      ogTitle: String(raw.og_title ?? raw.ogTitle ?? ''),
      ogDescription: String(raw.og_description ?? raw.ogDescription ?? ''),
      schemaType: String(raw.schema_type ?? raw.schemaType ?? 'RealEstateListing'),
    };
  },

  async bulkUpdateMediaAlt(
    updates: Array<{ id: string; alt: string }>
  ): Promise<{ updatedCount: number }> {
    const endpoint = '/api/v1/admin/seo/bulk-alt/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ updates }),
        })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ updates }),
        });
    return { updatedCount: Number(raw.updatedCount ?? raw.updated_count ?? 0) };
  },

  async listLogs(): Promise<SystemLog[]> {
    if (isRemoteBackendConfigured()) {
      const rawList = await drfFetch<Array<Record<string, unknown>>>('/api/v1/admin/audit-logs/');
      return rawList.map((row, idx) => ({
        id: String(row.id ?? `log-${idx}`),
        timestamp: String(row.created_at ?? row.timestamp ?? new Date().toISOString()),
        level: (String(row.level ?? 'info') as SystemLog['level']),
        module: mapRemoteLogModule(String(row.module ?? 'settings')),
        actor: String(row.actor_label ?? row.actor ?? 'system'),
        action: String(row.action ?? ''),
        details: String(row.details ?? ''),
      }));
    }
    return readStorage<SystemLog[]>(STORAGE_KEYS.logs, INITIAL_LOGS);
  },

  async getSiteSettings(): Promise<SiteSettings> {
    if (isRemoteBackendConfigured()) {
      const [rawSite, rawCommission] = await Promise.all([
        drfFetch<Record<string, unknown>>('/api/v1/admin/settings/site/').catch(async () => {
          const about = await drfFetch<{ contact?: Record<string, unknown> }>(
            '/api/v1/cms/about-contact/'
          );
          return about.contact ?? {};
        }),
        drfFetch<Record<string, unknown>>('/api/v1/commission/config/').catch(() => ({})),
      ]);
      return normalizeRemoteSiteSettings(rawSite, rawCommission);
    }
    const local = readStorage<SiteSettings>(STORAGE_KEYS.settings, INITIAL_SITE_SETTINGS);
    try {
      const rawSite = await sameOriginFetch<Record<string, unknown>>('/api/v1/settings/public/site/');
      const merged = normalizeRemoteSiteSettings(rawSite, {});
      const synced: SiteSettings = {
        ...local,
        ...merged,
        commissionConfig: merged.commissionConfig || local.commissionConfig,
      };
      writeStorage(STORAGE_KEYS.settings, synced);
      return synced;
    } catch {
      try {
        const brand = await sameOriginFetch<{
          brandName?: string;
          tagline?: string;
          brandLogoUrl?: string;
        }>('/api/v1/settings/public/brand/');
        return {
          ...local,
          brandName: brand.brandName || local.brandName,
          tagline: brand.tagline || local.tagline,
          brandLogoUrl: brand.brandLogoUrl ?? local.brandLogoUrl ?? '',
        };
      } catch {
        return local;
      }
    }
  },

  async updateSiteSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
    if (isRemoteBackendConfigured()) {
      const siteBody: Record<string, unknown> = {};
      if (patch.brandName !== undefined) siteBody.brand_name = patch.brandName;
      if (patch.tagline !== undefined) siteBody.tagline = patch.tagline;
      if (patch.brandLogoUrl !== undefined) siteBody.brand_logo_url = patch.brandLogoUrl;
      if (patch.primaryColor !== undefined) siteBody.primary_color = patch.primaryColor;
      if (patch.secondaryColor !== undefined) siteBody.secondary_color = patch.secondaryColor;
      if (patch.mainPhone !== undefined) siteBody.main_phone = patch.mainPhone;
      if (patch.supportPhone !== undefined) siteBody.support_phone = patch.supportPhone;
      if (patch.officePhone !== undefined) siteBody.office_phone = patch.officePhone;
      if (patch.supportEmail !== undefined) siteBody.support_email = patch.supportEmail;
      if (patch.officeAddress !== undefined) siteBody.office_address = patch.officeAddress;
      if (patch.workingHours !== undefined) siteBody.working_hours = patch.workingHours;
      if (patch.whatsappUrl !== undefined) siteBody.whatsapp_url = patch.whatsappUrl;
      if (patch.telegramUrl !== undefined) siteBody.telegram_url = patch.telegramUrl;
      if (patch.rubikaUrl !== undefined) siteBody.rubika_url = patch.rubikaUrl;
      if (patch.instagramUrl !== undefined) siteBody.instagram_url = patch.instagramUrl;
      if (patch.officeMapConfigured !== undefined) {
        siteBody.office_map_configured = patch.officeMapConfigured;
      }
      if (patch.defaultMapCenter !== undefined) siteBody.default_map_center = patch.defaultMapCenter;
      if (patch.defaultMapZoom !== undefined) siteBody.default_map_zoom = patch.defaultMapZoom;
      if (patch.maxImagesPerProperty !== undefined) {
        siteBody.max_images_per_property = patch.maxImagesPerProperty;
      }
      if (patch.itemsPerPage !== undefined) siteBody.items_per_page = patch.itemsPerPage;
      if (patch.maintenanceMode !== undefined) siteBody.maintenance_mode = patch.maintenanceMode;

      const requests: Array<Promise<Record<string, unknown>>> = [
        drfFetch<Record<string, unknown>>('/api/v1/admin/settings/site/', {
          method: 'PUT',
          body: JSON.stringify(siteBody),
        }),
      ];
      if (patch.commissionConfig) {
        requests.push(
          drfFetch<Record<string, unknown>>('/api/v1/admin/commission/', {
            method: 'PUT',
            body: JSON.stringify({
              sale_percent_rate: patch.commissionConfig.salePercentRate,
              rent_month_factor: patch.commissionConfig.rentMonthFactor,
              tax_percent: patch.commissionConfig.taxPercent,
              configurable_note: patch.commissionConfig.configurableNote,
            }),
          })
        );
      }
      const [rawSite, rawCommission] = await Promise.all(requests);
      const updated = normalizeRemoteSiteSettings(
        rawSite,
        rawCommission ?? (await drfFetch<Record<string, unknown>>('/api/v1/commission/config/').catch(() => ({})))
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('kashaneh:site-settings-updated', { detail: updated }));
      }
      return updated;
    }

    const current = readStorage<SiteSettings>(STORAGE_KEYS.settings, INITIAL_SITE_SETTINGS);
    const mergedPayload = { ...current, ...patch };
    const rawSaved = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/settings/site/', {
      method: 'PUT',
      body: JSON.stringify(mergedPayload),
    });
    const updated = normalizeRemoteSiteSettings(rawSaved, {});
    writeStorage(STORAGE_KEYS.settings, updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:site-settings-updated', { detail: updated }));
      window.dispatchEvent(new CustomEvent('kashaneh:about-contact-updated'));
    }
    appendLocalLog('info', 'settings', 'مدیر سیستم', 'بروزرسانی تنظیمات کلیدی سامانه', updated.brandName);
    return updated;
  },

  // ---------------- ANDROID MOBILE APP DOWNLOAD ----------------
  async getAndroidAppConfig(): Promise<AndroidAppDownloadConfig> {
    if (isRemoteBackendConfigured()) {
      const raw = await drfFetch<Record<string, unknown>>('/api/v1/app/android/');
      return normalizeRemoteAndroidAppConfig(raw);
    }
    const stored = readStorage<AndroidAppDownloadConfig>(
      STORAGE_KEYS.androidApp,
      INITIAL_ANDROID_APP_CONFIG
    );
    return normalizeStoredAndroidAppConfig(stored);
  },

  async trackAndroidAppAction(
    action: AndroidAppTrackAction
  ): Promise<AndroidAppDownloadStats> {
    if (isRemoteBackendConfigured()) {
      const res = await drfFetch<{ stats?: Record<string, unknown> }>('/api/v1/app/android/track/', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      return normalizeAndroidStats(res.stats);
    }

    const current = normalizeStoredAndroidAppConfig(
      readStorage<AndroidAppDownloadConfig>(STORAGE_KEYS.androidApp, INITIAL_ANDROID_APP_CONFIG)
    );
    if (action === 'direct_download' && !current.direct.available) {
      throw new ApiRequestError('دانلود مستقیم نسخه Android در حال حاضر فعال یا تنظیم نشده است.', 400);
    }
    if (action === 'bazaar_redirect' && !current.bazaar.available) {
      throw new ApiRequestError('لینک کافه بازار در حال حاضر فعال یا تنظیم نشده است.', 400);
    }

    const nextStats: AndroidAppDownloadStats = {
      modalOpenCount:
        current.stats.modalOpenCount + (action === 'modal_open' ? 1 : 0),
      directDownloadClicks:
        current.stats.directDownloadClicks + (action === 'direct_download' ? 1 : 0),
      bazaarRedirectClicks:
        current.stats.bazaarRedirectClicks + (action === 'bazaar_redirect' ? 1 : 0),
    };
    const updated: AndroidAppDownloadConfig = {
      ...current,
      stats: nextStats,
      updatedAt: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.androidApp, updated);
    return nextStats;
  },

  async updateAndroidAppConfig(
    patch: AndroidAppUpdatePayload,
    actor = 'مدیر سیستم'
  ): Promise<AndroidAppDownloadConfig> {
    if (patch.apkDownloadUrl !== undefined) {
      validateApkDownloadUrlClient(patch.apkDownloadUrl);
    }
    if (patch.bazaarUrl !== undefined) {
      validateBazaarUrlClient(patch.bazaarUrl);
    }
    if (patch.sha256Checksum !== undefined) {
      validateSha256Client(patch.sha256Checksum);
    }

    if (isRemoteBackendConfigured()) {
      const body: Record<string, unknown> = {};
      if (patch.appTitle !== undefined) body.app_title = patch.appTitle;
      if (patch.versionName !== undefined) body.version_name = patch.versionName;
      if (patch.versionCode !== undefined) body.version_code = patch.versionCode;
      if (patch.releaseNotes !== undefined) body.release_notes = patch.releaseNotes;
      if (patch.fileSizeLabel !== undefined) body.file_size_label = patch.fileSizeLabel;
      if (patch.sha256Checksum !== undefined) body.sha256_checksum = patch.sha256Checksum;
      if (patch.directDownloadEnabled !== undefined) {
        body.direct_download_enabled = patch.directDownloadEnabled;
      }
      if (patch.apkDownloadUrl !== undefined) body.apk_download_url = patch.apkDownloadUrl;
      if (patch.bazaarDownloadEnabled !== undefined) {
        body.bazaar_download_enabled = patch.bazaarDownloadEnabled;
      }
      if (patch.bazaarUrl !== undefined) body.bazaar_url = patch.bazaarUrl;

      const raw = await drfFetch<Record<string, unknown>>('/api/v1/admin/app/android/', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      return normalizeRemoteAndroidAppConfig(raw);
    }

    const current = normalizeStoredAndroidAppConfig(
      readStorage<AndroidAppDownloadConfig>(STORAGE_KEYS.androidApp, INITIAL_ANDROID_APP_CONFIG)
    );
    const nextDirectUrl =
      patch.apkDownloadUrl !== undefined
        ? validateApkDownloadUrlClient(patch.apkDownloadUrl)
        : current.direct.url;
    const nextBazaarUrl =
      patch.bazaarUrl !== undefined
        ? validateBazaarUrlClient(patch.bazaarUrl)
        : current.bazaar.url;
    const nextDirectEnabled =
      patch.directDownloadEnabled !== undefined
        ? patch.directDownloadEnabled
        : current.direct.enabled;
    const nextBazaarEnabled =
      patch.bazaarDownloadEnabled !== undefined
        ? patch.bazaarDownloadEnabled
        : current.bazaar.enabled;

    const updated = normalizeStoredAndroidAppConfig({
      appTitle: patch.appTitle !== undefined ? patch.appTitle.trim() || 'اپلیکیشن املاک کاشانه' : current.appTitle,
      versionName: patch.versionName !== undefined ? patch.versionName.trim() : current.versionName,
      versionCode:
        patch.versionCode !== undefined ? Math.max(1, Math.floor(patch.versionCode)) : current.versionCode,
      releaseNotes: patch.releaseNotes !== undefined ? patch.releaseNotes.trim() : current.releaseNotes,
      fileSizeLabel: patch.fileSizeLabel !== undefined ? patch.fileSizeLabel.trim() : current.fileSizeLabel,
      sha256Checksum:
        patch.sha256Checksum !== undefined
          ? validateSha256Client(patch.sha256Checksum)
          : current.sha256Checksum,
      direct: {
        enabled: nextDirectEnabled,
        available: Boolean(nextDirectEnabled && nextDirectUrl),
        url: nextDirectUrl,
        redirectPath: nextDirectEnabled && nextDirectUrl ? '/api/v1/app/android/direct/' : '',
        statusLabel: nextDirectEnabled && nextDirectUrl ? 'آماده دانلود' : 'به زودی',
      },
      bazaar: {
        enabled: nextBazaarEnabled,
        available: Boolean(nextBazaarEnabled && nextBazaarUrl),
        url: nextBazaarUrl,
        redirectPath: nextBazaarEnabled && nextBazaarUrl ? '/api/v1/app/android/bazaar/' : '',
        statusLabel: nextBazaarEnabled && nextBazaarUrl ? 'دریافت از کافه بازار' : 'به زودی',
      },
      stats: current.stats,
      updatedAt: new Date().toISOString(),
    });

    writeStorage(STORAGE_KEYS.androidApp, updated);
    appendLocalLog(
      'info',
      'settings',
      actor,
      'بروزرسانی تنظیمات اپلیکیشن Android',
      `نسخه: ${updated.versionName || 'تعیین نشده'} | مستقیم: ${updated.direct.available ? 'فعال' : 'غیرفعال'} | بازار: ${updated.bazaar.available ? 'فعال' : 'غیرفعال'}`
    );
    return updated;
  },

  // ---------------- AI CHATBOT (REAL SERVER PROXY + SUGGESTED QUESTIONS CRUD) ----------------
  async getChatbotConfig(): Promise<ChatbotPublicConfig> {
    if (!isRemoteBackendConfigured()) {
      void syncCatalogSnapshot();
    }
    const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/chatbot/config/');
    return {
      enabled: Boolean(raw.enabled),
      isConfigured: Boolean(raw.is_configured ?? raw.isConfigured),
      available: Boolean(raw.available),
      provider: String(raw.provider ?? 'gemini'),
      modelName: String(raw.model_name ?? raw.modelName ?? 'gemini-3.5-flash-lite'),
      welcomeMessage: String(
        raw.welcome_message ??
          raw.welcomeMessage ??
          'سلام! من دستیار هوشمند املاک کاشانه هستم. سوال خود را درباره خرید، رهن یا اجاره بپرسید.'
      ),
      maxTokens: Number(raw.max_tokens ?? raw.maxTokens ?? 900) || 900,
      rateLimitPerMinute: Number(raw.rate_limit_per_minute ?? raw.rateLimitPerMinute ?? 12) || 12,
      rateLimitPerDay: Number(raw.rate_limit_per_day ?? raw.rateLimitPerDay ?? 100) || 100,
    };
  },

  async listSuggestedQuestions(): Promise<ChatbotSuggestedQuestion[]> {
    const raw = await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>(
      '/api/v1/chatbot/suggested-questions/'
    );
    return (raw.results ?? []).map(normalizeSuggestedQuestion);
  },

  async listAdminSuggestedQuestions(): Promise<ChatbotSuggestedQuestion[]> {
    const raw = await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>(
      '/api/v1/admin/chatbot/suggested-questions/'
    );
    return (raw.results ?? []).map(normalizeSuggestedQuestion);
  },

  async createSuggestedQuestion(
    questionText: string,
    isActive = true
  ): Promise<ChatbotSuggestedQuestion> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      '/api/v1/admin/chatbot/suggested-questions/',
      {
        method: 'POST',
        body: JSON.stringify(
          isRemoteBackendConfigured()
            ? { question_text: questionText, is_active: isActive }
            : { questionText, isActive }
        ),
      }
    );
    return normalizeSuggestedQuestion(raw);
  },

  async updateSuggestedQuestion(
    id: string,
    patch: { questionText?: string; isActive?: boolean; sortOrder?: number }
  ): Promise<ChatbotSuggestedQuestion> {
    const body: Record<string, unknown> = isRemoteBackendConfigured()
      ? {
          ...(patch.questionText !== undefined ? { question_text: patch.questionText } : {}),
          ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
          ...(patch.sortOrder !== undefined ? { sort_order: patch.sortOrder } : {}),
        }
      : {
          ...(patch.questionText !== undefined ? { questionText: patch.questionText } : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
          ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
        };
    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/admin/chatbot/suggested-questions/${encodeURIComponent(id)}/`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    return normalizeSuggestedQuestion(raw);
  },

  async deleteSuggestedQuestion(id: string): Promise<void> {
    await sameOriginFetch(`/api/v1/admin/chatbot/suggested-questions/${encodeURIComponent(id)}/`, {
      method: 'DELETE',
    });
  },

  async reorderSuggestedQuestions(orderedIds: string[]): Promise<ChatbotSuggestedQuestion[]> {
    const raw = await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>(
      '/api/v1/admin/chatbot/suggested-questions/reorder/',
      {
        method: 'POST',
        body: JSON.stringify(
          isRemoteBackendConfigured() ? { ordered_ids: orderedIds } : { orderedIds }
        ),
      }
    );
    return (raw.results ?? []).map(normalizeSuggestedQuestion);
  },

  async listChatbotConversations(): Promise<ChatbotConversationItem[]> {
    const raw = await sameOriginFetch<{ results?: Array<Record<string, unknown>> }>(
      '/api/v1/chatbot/conversations/'
    );
    return (raw.results ?? []).map(normalizeRemoteChatbotConversation);
  },

  async getChatbotConversation(conversationId: string): Promise<ChatbotConversationItem> {
    const raw = await sameOriginFetch<Record<string, unknown>>(
      `/api/v1/chatbot/conversations/${encodeURIComponent(conversationId)}/`
    );
    return normalizeRemoteChatbotConversation(raw);
  },

  async createChatbotConversation(title = 'گفتگوی جدید'): Promise<ChatbotConversationItem> {
    const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/chatbot/conversations/', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
    return normalizeRemoteChatbotConversation(raw);
  },

  async deleteChatbotConversation(conversationId: string): Promise<void> {
    await sameOriginFetch(`/api/v1/chatbot/conversations/${encodeURIComponent(conversationId)}/`, {
      method: 'DELETE',
    });
  },

  async sendChatbotMessage(payload: {
    conversationId?: string;
    message: string;
    userLabel?: string;
  }): Promise<{
    conversation: ChatbotConversationItem;
    userMessage: ChatbotMessageItem;
    assistantMessage: ChatbotMessageItem;
  }> {
    if (!isRemoteBackendConfigured()) {
      await syncCatalogSnapshot();
    }
    const body = isRemoteBackendConfigured()
      ? { conversation_id: payload.conversationId ?? null, message: payload.message }
      : {
          conversationId: payload.conversationId ?? undefined,
          message: payload.message,
          userLabel: payload.userLabel,
        };
    const raw = await sameOriginFetch<{
      conversation: Record<string, unknown>;
      user_message?: Record<string, unknown>;
      userMessage?: Record<string, unknown>;
      assistant_message?: Record<string, unknown>;
      assistantMessage?: Record<string, unknown>;
      ad_draft?: Record<string, unknown> | null;
      adDraft?: Record<string, unknown> | null;
    }>('/api/v1/chatbot/messages/', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const assistantMsg = normalizeRemoteChatbotMessage(
      raw.assistant_message ?? raw.assistantMessage ?? {}
    );
    const rootDraftRaw = raw.ad_draft ?? raw.adDraft;
    if (rootDraftRaw && !assistantMsg.adDraft) {
      assistantMsg.adDraft = normalizeChatbotAdDraft(rootDraftRaw);
    }
    return {
      conversation: normalizeRemoteChatbotConversation(raw.conversation),
      userMessage: normalizeRemoteChatbotMessage(raw.user_message ?? raw.userMessage ?? {}),
      assistantMessage: assistantMsg,
    };
  },

  async getAdminChatbotSettings(): Promise<ChatbotAdminSettings> {
    const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/chatbot/settings/');
    return normalizeRemoteChatbotAdminSettings(raw);
  },

  async updateAdminChatbotSettings(
    patch: ChatbotAdminUpdatePayload
  ): Promise<ChatbotAdminSettings> {
    const body: Record<string, unknown> = isRemoteBackendConfigured()
      ? {
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          ...(patch.provider !== undefined ? { provider: patch.provider } : {}),
          ...(patch.apiBaseUrl !== undefined ? { api_base_url: patch.apiBaseUrl } : {}),
          ...(patch.apiKey && patch.apiKey.trim() ? { api_key: patch.apiKey.trim() } : {}),
          ...(patch.clearApiKey ? { clear_api_key: true } : {}),
          ...(patch.modelName !== undefined ? { model_name: patch.modelName } : {}),
          ...(patch.maxTokens !== undefined ? { max_tokens: patch.maxTokens } : {}),
          ...(patch.rateLimitPerMinute !== undefined
            ? { rate_limit_per_minute: patch.rateLimitPerMinute }
            : {}),
          ...(patch.rateLimitPerDay !== undefined ? { rate_limit_per_day: patch.rateLimitPerDay } : {}),
          ...(patch.welcomeMessage !== undefined ? { welcome_message: patch.welcomeMessage } : {}),
          ...(patch.systemPrompt !== undefined ? { system_prompt: patch.systemPrompt } : {}),
        }
      : {
          ...patch,
        };

    const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/chatbot/settings/', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    return normalizeRemoteChatbotAdminSettings(raw);
  },

  async testAdminChatbotConnection(override?: {
    provider?: ChatbotProvider;
    apiBaseUrl?: string;
    apiKey?: string;
    modelName?: string;
  }): Promise<ChatbotTestResult> {
    const body: Record<string, unknown> = isRemoteBackendConfigured()
      ? {
          ...(override?.apiBaseUrl ? { api_base_url: override.apiBaseUrl } : {}),
          ...(override?.apiKey ? { api_key: override.apiKey } : {}),
          ...(override?.modelName ? { model_name: override.modelName } : {}),
        }
      : { ...override };

    const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/chatbot/test/', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return {
      ok: Boolean(raw.ok),
      status: (raw.status as ChatbotConnectionStatus) ?? (raw.ok ? 'connected' : 'error'),
      latencyMs:
        raw.latency_ms !== undefined
          ? Number(raw.latency_ms)
          : raw.latencyMs !== undefined
          ? Number(raw.latencyMs)
          : undefined,
      tokensUsed:
        raw.tokens_used !== undefined
          ? Number(raw.tokens_used)
          : raw.tokensUsed !== undefined
          ? Number(raw.tokensUsed)
          : undefined,
      sampleReply:
        raw.sample_reply !== undefined
          ? String(raw.sample_reply)
          : raw.sampleReply !== undefined
          ? String(raw.sampleReply)
          : undefined,
      error: raw.error ? String(raw.error) : undefined,
      testedAt:
        raw.tested_at !== undefined
          ? String(raw.tested_at)
          : raw.testedAt !== undefined
          ? String(raw.testedAt)
          : undefined,
    };
  },

  async listAdminChatbotLogs(): Promise<ChatbotLogsResponse> {
    const raw = await sameOriginFetch<{
      summary?: Record<string, unknown>;
      results?: Array<Record<string, unknown>>;
    }>('/api/v1/admin/chatbot/logs/');
    const sum = raw.summary ?? {};
    return {
      summary: {
        totalChatRequests: Number(sum.total_chat_requests ?? sum.totalChatRequests ?? 0) || 0,
        successfulChatRequests:
          Number(sum.successful_chat_requests ?? sum.successfulChatRequests ?? 0) || 0,
        failedEvents: Number(sum.failed_events ?? sum.failedEvents ?? 0) || 0,
      },
      results: (raw.results ?? []).map(normalizeRemoteChatbotLog),
    };
  },

  // ---------------- USER LOGIN AUDIT EVENTS ----------------
  async recordAuthEvent(payload: {
    userId?: string;
    userName: string;
    phone: string;
    role?: string;
    eventType: 'login' | 'register' | 'logout' | 'failed_login' | string;
    status: 'success' | 'failed' | string;
    methodLabel: string;
  }): Promise<void> {
    if (isRemoteBackendConfigured()) return;
    try {
      await sameOriginFetch('/api/v1/auth/login-event/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      // Non-blocking audit recording
    }
  },

  async listUserLoginEvents(filters?: {
    search?: string;
    date?: string;
    eventType?: string;
  }): Promise<{ summary: UserLoginEventSummary; results: UserLoginEvent[] }> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.date?.trim()) params.set('date', filters.date.trim());
    if (filters?.eventType && filters.eventType !== 'all') {
      params.set('event_type', filters.eventType);
    }
    const qs = params.toString();
    const endpoint = `/api/v1/admin/user-logins/${qs ? `?${qs}` : ''}`;

    try {
      const raw = isRemoteBackendConfigured()
        ? await drfFetch<Record<string, unknown>>(endpoint)
        : await sameOriginFetch<Record<string, unknown>>(endpoint);
      const rawSummary = (raw.summary as Record<string, unknown> | undefined) ?? {};
      const rawResults = Array.isArray(raw.results)
        ? (raw.results as Array<Record<string, unknown>>)
        : [];
      return {
        summary: {
          totalEvents: Number(rawSummary.totalEvents ?? rawSummary.total_events ?? rawResults.length) || 0,
          successfulLogins:
            Number(rawSummary.successfulLogins ?? rawSummary.successful_logins ?? 0) || 0,
          uniqueUsers: Number(rawSummary.uniqueUsers ?? rawSummary.unique_users ?? 0) || 0,
          todayEvents: Number(rawSummary.todayEvents ?? rawSummary.today_events ?? 0) || 0,
        },
        results: rawResults.map(normalizeUserLoginEvent),
      };
    } catch (err) {
      if (isRemoteBackendConfigured()) throw err;
      const list = INITIAL_USER_LOGIN_EVENTS;
      return {
        summary: {
          totalEvents: list.length,
          successfulLogins: list.filter((item) => item.eventType === 'login' && item.status === 'success').length,
          uniqueUsers: new Set(list.map((item) => item.phone)).size,
          todayEvents: 0,
        },
        results: list,
      };
    }
  },

  // ---------------- ABOUT US & CONTACT US CMS ----------------
  async getAboutContactConfig(): Promise<AboutContactConfig> {
    const endpoint = '/api/v1/cms/about-contact/';
    try {
      const raw = isRemoteBackendConfigured()
        ? await drfFetch<Record<string, unknown>>(endpoint)
        : await sameOriginFetch<Record<string, unknown>>(endpoint);
      return normalizeAboutContactConfig(raw);
    } catch {
      return INITIAL_ABOUT_CONTACT_CONFIG;
    }
  },

  async updateAboutContactConfig(
    patch: Partial<AboutContactConfig>,
    actor = 'مدیر سیستم'
  ): Promise<AboutContactConfig> {
    let saved: AboutContactConfig;
    if (isRemoteBackendConfigured()) {
      const body = toAboutContactSnakePayload(patch);
      const raw = await drfFetch<Record<string, unknown>>('/api/v1/admin/cms/about-contact/', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      saved = normalizeAboutContactConfig(raw);
    } else {
      const raw = await sameOriginFetch<Record<string, unknown>>('/api/v1/admin/cms/about-contact/', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      saved = normalizeAboutContactConfig(raw);
    }

    // Keep SiteSettings cache & Navbar/Footer listeners synchronized immediately
    const currentSettings = readStorage<SiteSettings>(STORAGE_KEYS.settings, INITIAL_SITE_SETTINGS);
    const syncedSettings: SiteSettings = {
      ...currentSettings,
      mainPhone: saved.mainPhone || currentSettings.mainPhone,
      officePhone: saved.officePhone || currentSettings.officePhone,
      supportPhone: saved.supportPhone || currentSettings.supportPhone,
      supportEmail: saved.supportEmail || currentSettings.supportEmail,
      officeAddress: saved.officeAddress || currentSettings.officeAddress,
      workingHours: saved.workingHours || currentSettings.workingHours,
      whatsappUrl: saved.whatsappUrl,
      telegramUrl: saved.telegramUrl,
      rubikaUrl: saved.rubikaUrl,
      instagramUrl: saved.instagramUrl,
      officeMapConfigured: saved.officeMapConfigured,
      defaultMapCenter:
        saved.officeLatitude !== null && saved.officeLongitude !== null
          ? `${saved.officeLatitude}, ${saved.officeLongitude}`
          : currentSettings.defaultMapCenter,
    };
    writeStorage(STORAGE_KEYS.settings, syncedSettings);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('kashaneh:site-settings-updated', { detail: syncedSettings })
      );
      window.dispatchEvent(
        new CustomEvent('kashaneh:about-contact-updated', { detail: saved })
      );
    }
    appendLocalLog('info', 'homepage', actor, 'بروزرسانی محتوای درباره ما و تماس با ما', 'تغییرات در سرور ذخیره شد.');
    return saved;
  },

  // ---------------- ANNOUNCEMENT MESSAGES & TUTORIALS ----------------
  async getActiveMessages(pageKey: string): Promise<{ results: AnnouncementMessage[]; page: string }> {
    const endpoint = `/api/v1/messages/active/?page=${encodeURIComponent(pageKey)}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const list = Array.isArray(raw.results)
      ? (raw.results as Array<Record<string, unknown>>).map(normalizeAnnouncementMessage)
      : [];
    return {
      results: list,
      page: String(raw.page ?? pageKey),
    };
  },

  async trackMessageView(messageId: string): Promise<{ ok: boolean; viewCount: number }> {
    const endpoint = `/api/v1/messages/${encodeURIComponent(messageId)}/view/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' });
    return {
      ok: Boolean(raw.ok),
      viewCount: Number(raw.view_count ?? 0) || 0,
    };
  },

  async dismissMessage(messageId: string): Promise<{ ok: boolean; dismissCount: number }> {
    const endpoint = `/api/v1/messages/${encodeURIComponent(messageId)}/dismiss/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' });
    return {
      ok: Boolean(raw.ok),
      dismissCount: Number(raw.dismiss_count ?? 0) || 0,
    };
  },

  async listAdminMessages(filters?: {
    search?: string;
    messageType?: string;
    displayMode?: string;
    publishStatus?: string;
  }): Promise<{ results: AnnouncementMessage[]; catalog: AnnouncementCatalog }> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.messageType?.trim()) params.set('message_type', filters.messageType.trim());
    if (filters?.displayMode?.trim()) params.set('display_mode', filters.displayMode.trim());
    if (filters?.publishStatus?.trim()) params.set('publish_status', filters.publishStatus.trim());
    const qs = params.toString();
    const endpoint = `/api/v1/admin/messages/${qs ? `?${qs}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    return {
      results: Array.isArray(raw.results)
        ? (raw.results as Array<Record<string, unknown>>).map(normalizeAnnouncementMessage)
        : [],
      catalog: normalizeAnnouncementCatalog((raw.catalog as Record<string, unknown>) || {}),
    };
  },

  async createAdminMessage(payload: AnnouncementWritePayload): Promise<AnnouncementMessage> {
    const body = toAnnouncementSnakePayload(payload);
    const endpoint = '/api/v1/admin/messages/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:messages-updated'));
    }
    return normalizeAnnouncementMessage(raw);
  },

  async updateAdminMessage(
    messageId: string,
    payload: Partial<AnnouncementWritePayload>
  ): Promise<AnnouncementMessage> {
    const body = toAnnouncementSnakePayload(payload);
    const endpoint = `/api/v1/admin/messages/${encodeURIComponent(messageId)}/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:messages-updated'));
    }
    return normalizeAnnouncementMessage(raw);
  },

  async deleteAdminMessage(messageId: string): Promise<void> {
    const endpoint = `/api/v1/admin/messages/${encodeURIComponent(messageId)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch(endpoint, { method: 'DELETE' });
    } else {
      await sameOriginFetch(endpoint, { method: 'DELETE' });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:messages-updated'));
    }
  },

  async republishAdminMessage(messageId: string): Promise<AnnouncementMessage> {
    const endpoint = `/api/v1/admin/messages/${encodeURIComponent(messageId)}/republish/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: '{}' });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:messages-updated'));
    }
    return normalizeAnnouncementMessage(raw);
  },

  // ---------------- UI SECTION VISIBILITY ----------------
  async getPublicVisibilityRules(): Promise<{
    rules: UiVisibilityRule[];
    byKey: Record<string, UiVisibilityRule>;
  }> {
    const endpoint = '/api/v1/visibility/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rules = Array.isArray(raw.rules)
      ? (raw.rules as Array<Record<string, unknown>>).map(normalizeUiVisibilityRule)
      : [];
    const byKey: Record<string, UiVisibilityRule> = {};
    for (const r of rules) {
      byKey[r.sectionKey] = r;
    }
    return { rules, byKey };
  },

  async listAdminVisibilityRules(filters?: {
    search?: string;
    category?: string;
    status?: string;
  }): Promise<{ results: UiVisibilityRule[]; categories: UiVisibilityCategoryOption[] }> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.category?.trim()) params.set('category', filters.category.trim());
    if (filters?.status?.trim()) params.set('status', filters.status.trim());
    const qs = params.toString();
    const endpoint = `/api/v1/admin/visibility/${qs ? `?${qs}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const results = Array.isArray(raw.results)
      ? (raw.results as Array<Record<string, unknown>>).map(normalizeUiVisibilityRule)
      : [];
    const categories = Array.isArray(raw.categories)
      ? (raw.categories as Array<Record<string, unknown>>).map((c) => ({
          key: String(c.key ?? '') as UiVisibilityCategory,
          label: String(c.label ?? ''),
        }))
      : [];
    return { results, categories };
  },

  async updateAdminVisibilityBatch(updates: UiVisibilityUpdateItem[]): Promise<UiVisibilityRule[]> {
    const body = {
      updates: updates.map((u) => ({
        section_key: u.sectionKey,
        ...(u.desktopVisible !== undefined ? { desktop_visible: u.desktopVisible } : {}),
        ...(u.mobileVisible !== undefined ? { mobile_visible: u.mobileVisible } : {}),
      })),
    };
    const endpoint = '/api/v1/admin/visibility/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:visibility-updated'));
    }
    return Array.isArray(raw.results)
      ? (raw.results as Array<Record<string, unknown>>).map(normalizeUiVisibilityRule)
      : [];
  },

  async updateAdminVisibilityRule(
    sectionKey: string,
    patch: { desktopVisible?: boolean; mobileVisible?: boolean }
  ): Promise<UiVisibilityRule> {
    const body: Record<string, unknown> = {};
    if (patch.desktopVisible !== undefined) body.desktop_visible = patch.desktopVisible;
    if (patch.mobileVisible !== undefined) body.mobile_visible = patch.mobileVisible;
    const endpoint = `/api/v1/admin/visibility/${encodeURIComponent(sectionKey)}/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:visibility-updated'));
    }
    return normalizeUiVisibilityRule(raw);
  },

  async resetAdminVisibility(sectionKey?: string): Promise<UiVisibilityRule[]> {
    const body = sectionKey ? { section_key: sectionKey } : {};
    const endpoint = '/api/v1/admin/visibility/reset/';
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kashaneh:visibility-updated'));
    }
    return Array.isArray(raw.results)
      ? (raw.results as Array<Record<string, unknown>>).map(normalizeUiVisibilityRule)
      : [];
  },

  async previewBotProperty(
    platform: BotPlatform,
    payload: { propertyId: string; templateId?: string; templateKey?: string }
  ): Promise<BotPreviewResult> {
    const endpoint = `/api/v1/admin/bots/${platform}/preview/`;
    const body = {
      property_id: payload.propertyId,
      ...(payload.templateId ? { template_id: payload.templateId } : {}),
      ...(payload.templateKey ? { template_key: payload.templateKey } : {}),
    };
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) });
    const rawPlat = String(raw.platform ?? platform);
    const normalizedPlat: BotPlatform =
      rawPlat === 'rubika'
        ? 'rubika'
        : rawPlat === 'telegram_supplemental'
          ? 'telegram_supplemental'
          : 'telegram';
    return {
      platform: normalizedPlat,
      destination: String(raw.destination ?? ''),
      caption: String(raw.caption ?? ''),
      templateId: String(raw.template_id ?? raw.templateId ?? ''),
      templateKey: String(raw.template_key ?? raw.templateKey ?? ''),
      templateName: String(raw.template_name ?? raw.templateName ?? ''),
      usedFields: Array.isArray(raw.used_fields ?? raw.usedFields)
        ? ((raw.used_fields ?? raw.usedFields) as unknown[]).map((x) => String(x))
        : [],
      skippedFields: Array.isArray(raw.skipped_fields ?? raw.skippedFields)
        ? ((raw.skipped_fields ?? raw.skippedFields) as unknown[]).map((x) => String(x))
        : [],
    };
  },

  async publishBotProperty(
    platform: BotPlatform,
    payload: {
      propertyId: string;
      templateId?: string;
      templateKey?: string;
      captionOverride?: string;
      destination?: string;
    }
  ): Promise<PublicationHistoryItem> {
    const endpoint = `/api/v1/admin/bots/${platform}/publish/`;
    const body = JSON.stringify({
      property_id: payload.propertyId,
      ...(payload.templateId ? { template_id: payload.templateId } : {}),
      ...(payload.templateKey ? { template_key: payload.templateKey } : {}),
      ...(payload.captionOverride ? { caption_override: payload.captionOverride } : {}),
      ...(payload.destination ? { destination: payload.destination } : {}),
    });
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body });
    return normalizeRemotePublicationJob(raw);
  },

  async listAdTemplates(filters?: {
    category?: string;
    dealType?: string;
    activeOnly?: boolean;
  }): Promise<{
    results: AdTemplate[];
    fieldCatalog: AdTemplateFieldCatalogItem[];
  }> {
    const params = new URLSearchParams();
    if (filters?.category) params.set('category', filters.category);
    if (filters?.dealType) params.set('deal_type', filters.dealType);
    if (filters?.activeOnly) params.set('active', 'true');
    const qs = params.toString();
    const endpoint = `/api/v1/admin/ad-templates/${qs ? `?${qs}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rawResultsSource = raw.results ?? raw.templates;
    const rawResults = Array.isArray(rawResultsSource) ? (rawResultsSource as Array<Record<string, unknown>>) : [];
    const rawCatalog = Array.isArray(raw.field_catalog ?? raw.fieldCatalog)
      ? ((raw.field_catalog ?? raw.fieldCatalog) as Array<Record<string, unknown>>)
      : [];
    return {
      results: rawResults.map(normalizeAdTemplate),
      fieldCatalog: rawCatalog.map((item) => ({
        fieldKey: String(item.field_key ?? item.fieldKey ?? ''),
        defaultLabel: String(item.default_label ?? item.defaultLabel ?? ''),
        kind: String(item.kind ?? 'core'),
        dealScope: item.deal_scope
          ? (String(item.deal_scope) as AdTemplateDealScope)
          : item.dealScope
          ? (String(item.dealScope) as AdTemplateDealScope)
          : undefined,
        defaultSuffix:
          item.default_suffix !== undefined
            ? String(item.default_suffix)
            : item.defaultSuffix !== undefined
            ? String(item.defaultSuffix)
            : undefined,
      })),
    };
  },

  async createAdTemplate(payload: AdTemplateWritePayload): Promise<AdTemplate> {
    const endpoint = '/api/v1/admin/ad-templates/';
    const body = toAdTemplateSnakePayload(payload);
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) });
    return normalizeAdTemplate(raw);
  },

  async updateAdTemplate(
    idOrKey: string,
    payload: Partial<AdTemplateWritePayload>
  ): Promise<AdTemplate> {
    const endpoint = `/api/v1/admin/ad-templates/${encodeURIComponent(idOrKey)}/`;
    const body = toAdTemplateSnakePayload(payload);
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
    return normalizeAdTemplate(raw);
  },

  async deleteAdTemplate(idOrKey: string): Promise<void> {
    const endpoint = `/api/v1/admin/ad-templates/${encodeURIComponent(idOrKey)}/`;
    if (isRemoteBackendConfigured()) {
      await drfFetch(endpoint, { method: 'DELETE' });
    } else {
      await sameOriginFetch(endpoint, { method: 'DELETE' });
    }
  },

  async setDefaultAdTemplate(idOrKey: string): Promise<AdTemplate> {
    const endpoint = `/api/v1/admin/ad-templates/${encodeURIComponent(idOrKey)}/set-default/`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify({}) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify({}) });
    return normalizeAdTemplate(raw);
  },

  async previewAdTemplate(payload: {
    propertyId?: string;
    templateId?: string;
    templateKey?: string;
    includePrice?: boolean;
    sampleDealType?: string;
    templateOverride?: Partial<AdTemplateWritePayload>;
    propertyData?: Record<string, unknown>;
  }): Promise<AdTemplatePreviewResult> {
    if (!isRemoteBackendConfigured()) {
      await syncCatalogSnapshot();
    }
    const endpoint = '/api/v1/admin/ad-templates/preview/';
    const body: Record<string, unknown> = {
      ...(payload.propertyId ? { property_id: payload.propertyId } : {}),
      ...(payload.templateId ? { template_id: payload.templateId } : {}),
      ...(payload.templateKey ? { template_key: payload.templateKey } : {}),
      ...(payload.includePrice !== undefined ? { include_price: payload.includePrice } : {}),
      ...(payload.sampleDealType ? { sample_deal_type: payload.sampleDealType } : {}),
      ...(payload.propertyData ? { property_data: payload.propertyData } : {}),
      ...(payload.templateOverride
        ? { template_override: toAdTemplateSnakePayload(payload.templateOverride) }
        : {}),
    };
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body: JSON.stringify(body) });
    return {
      renderedText: String(raw.rendered_text ?? raw.renderedText ?? ''),
      templateId: String(raw.template_id ?? raw.templateId ?? ''),
      templateKey: String(raw.template_key ?? raw.templateKey ?? ''),
      templateName: String(raw.template_name ?? raw.templateName ?? ''),
      dealMode: String(raw.deal_mode ?? raw.dealMode ?? 'sale'),
      usedFields: Array.isArray(raw.used_fields ?? raw.usedFields)
        ? ((raw.used_fields ?? raw.usedFields) as unknown[]).map((x) => String(x))
        : [],
      skippedFields: Array.isArray(raw.skipped_fields ?? raw.skippedFields)
        ? ((raw.skipped_fields ?? raw.skippedFields) as unknown[]).map((x) => String(x))
        : [],
      propertyCode: String(raw.property_code ?? raw.propertyCode ?? ''),
      propertyTitle: String(raw.property_title ?? raw.propertyTitle ?? ''),
    };
  },

  async listAdTemplateHistory(filters?: {
    templateId?: string;
    templateKey?: string;
  }): Promise<AdTemplateAuditLogItem[]> {
    const params = new URLSearchParams();
    if (filters?.templateId) params.set('template_id', filters.templateId);
    if (filters?.templateKey) params.set('template_key', filters.templateKey);
    const qs = params.toString();
    const endpoint = `/api/v1/admin/ad-templates/history/${qs ? `?${qs}` : ''}`;
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint)
      : await sameOriginFetch<Record<string, unknown>>(endpoint);
    const rows = Array.isArray(raw.results) ? (raw.results as Array<Record<string, unknown>>) : [];
    return rows.map((row) => ({
      id: String(row.id ?? ''),
      templateId: row.template_id ? String(row.template_id) : row.templateId ? String(row.templateId) : null,
      templateKey: String(row.template_key ?? row.templateKey ?? ''),
      templateName: String(row.template_name ?? row.templateName ?? ''),
      action: String(row.action ?? ''),
      source: String(row.source ?? ''),
      actorType: String(row.actor_type ?? row.actorType ?? ''),
      actorLabel: String(row.actor_label ?? row.actorLabel ?? ''),
      details: String(row.details ?? ''),
      createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
    }));
  },

  async updateChatbotAdDraft(draftId: string, editedText: string): Promise<ChatbotAdDraft> {
    const endpoint = `/api/v1/chatbot/ad-drafts/${encodeURIComponent(draftId)}/`;
    const body = JSON.stringify({ edited_text: editedText });
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'PATCH', body });
    return normalizeChatbotAdDraft(raw);
  },

  async publishChatbotAdDraft(
    draftId: string,
    payload: { platform: BotPlatform; confirm: boolean; editedText?: string; destination?: string }
  ): Promise<{
    ok: boolean;
    platform: string;
    destination: string;
    externalMessageId: string;
    draft: ChatbotAdDraft;
  }> {
    const endpoint = `/api/v1/chatbot/ad-drafts/${encodeURIComponent(draftId)}/publish/`;
    const body = JSON.stringify({
      platform: payload.platform,
      confirm: payload.confirm,
      ...(payload.editedText ? { edited_text: payload.editedText } : {}),
      ...(payload.destination ? { destination: payload.destination } : {}),
    });
    const raw = isRemoteBackendConfigured()
      ? await drfFetch<Record<string, unknown>>(endpoint, { method: 'POST', body })
      : await sameOriginFetch<Record<string, unknown>>(endpoint, { method: 'POST', body });
    return {
      ok: Boolean(raw.ok ?? true),
      platform: String(raw.platform ?? payload.platform),
      destination: String(raw.destination ?? ''),
      externalMessageId: String(raw.external_message_id ?? raw.externalMessageId ?? ''),
      draft: normalizeChatbotAdDraft((raw.draft as Record<string, unknown>) ?? {}),
    };
  },
};

const FORBIDDEN_PLACEHOLDER_HOSTS = ['change_me', 'example.com', 'example.invalid', 'localhost'];

function isSafeClientUrlChars(url: string): boolean {
  return !/[\s\x00-\x1f\x7f<>"'`]/.test(url);
}

function validateApkDownloadUrlClient(raw?: string): string {
  const url = (raw ?? '').trim();
  if (!url) return '';
  if (!isSafeClientUrlChars(url)) {
    throw new ApiRequestError('آدرس فایل APK نباید شامل فاصله یا کاراکترهای نامعتبر باشد.', 400);
  }
  const lower = url.toLowerCase();
  if (FORBIDDEN_PLACEHOLDER_HOSTS.some((token) => lower.includes(token))) {
    throw new ApiRequestError('استفاده از آدرس آزمایشی به عنوان لینک واقعی APK مجاز نیست.', 400);
  }
  if (url.startsWith('/')) {
    if (url.startsWith('//') || !url.split('?')[0].toLowerCase().endsWith('.apk')) {
      throw new ApiRequestError('مسیر فایل APK باید معتبر و با پسوند .apk باشد.', 400);
    }
    return url;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApiRequestError('ساختار آدرس فایل APK معتبر نیست.', 400);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
    throw new ApiRequestError('لینک دانلود مستقیم فایل APK باید با HTTPS معتبر باشد.', 400);
  }
  if (!parsed.pathname.toLowerCase().endsWith('.apk')) {
    throw new ApiRequestError('آدرس دانلود مستقیم باید به فایل با پسوند .apk منتهی شود.', 400);
  }
  return url;
}

function validateBazaarUrlClient(raw?: string): string {
  const url = (raw ?? '').trim();
  if (!url) return '';
  if (!isSafeClientUrlChars(url)) {
    throw new ApiRequestError('لینک کافه بازار نباید شامل فاصله یا کاراکترهای نامعتبر باشد.', 400);
  }
  const lower = url.toLowerCase();
  if (FORBIDDEN_PLACEHOLDER_HOSTS.some((token) => lower.includes(token))) {
    throw new ApiRequestError('استفاده از آدرس آزمایشی برای کافه بازار مجاز نیست.', 400);
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApiRequestError('ساختار لینک کافه بازار معتبر نیست.', 400);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== 'https:' ||
    (host !== 'cafebazaar.ir' && host !== 'www.cafebazaar.ir') ||
    !parsed.pathname ||
    parsed.pathname === '/'
  ) {
    throw new ApiRequestError('لینک کافه بازار باید از دامنه رسمی https://cafebazaar.ir باشد.', 400);
  }
  return url;
}

function validateSha256Client(raw?: string): string {
  const val = (raw ?? '').trim().toLowerCase();
  if (!val) return '';
  if (!/^[0-9a-f]{64}$/.test(val)) {
    throw new ApiRequestError('مقدار SHA-256 باید دقیقا ۶۴ کاراکتر هگزادسیمال باشد.', 400);
  }
  return val;
}

function isSafeApkUrlSilentClient(raw?: string): string {
  try {
    return validateApkDownloadUrlClient(raw);
  } catch {
    return '';
  }
}

function isSafeBazaarUrlSilentClient(raw?: string): string {
  try {
    return validateBazaarUrlClient(raw);
  } catch {
    return '';
  }
}

function normalizeAndroidStats(raw?: Record<string, unknown>): AndroidAppDownloadStats {
  return {
    modalOpenCount: Number(raw?.modal_open_count ?? raw?.modalOpenCount ?? 0) || 0,
    directDownloadClicks:
      Number(raw?.direct_download_clicks ?? raw?.directDownloadClicks ?? 0) || 0,
    bazaarRedirectClicks:
      Number(raw?.bazaar_redirect_clicks ?? raw?.bazaarRedirectClicks ?? 0) || 0,
  };
}

function normalizeRemoteAndroidAppConfig(raw: Record<string, unknown>): AndroidAppDownloadConfig {
  const directRaw = (raw.direct as Record<string, unknown> | undefined) ?? {};
  const bazaarRaw = (raw.bazaar as Record<string, unknown> | undefined) ?? {};
  const safeDirectUrl = isSafeApkUrlSilentClient(String(directRaw.url ?? ''));
  const safeBazaarUrl = isSafeBazaarUrlSilentClient(String(bazaarRaw.url ?? ''));
  const directEnabled = Boolean(directRaw.enabled);
  const bazaarEnabled = Boolean(bazaarRaw.enabled);
  const directAvailable = Boolean(directRaw.available && directEnabled && safeDirectUrl);
  const bazaarAvailable = Boolean(bazaarRaw.available && bazaarEnabled && safeBazaarUrl);

  return {
    appTitle: String(raw.app_title ?? raw.appTitle ?? 'اپلیکیشن املاک کاشانه'),
    versionName: String(raw.version_name ?? raw.versionName ?? ''),
    versionCode: Number(raw.version_code ?? raw.versionCode ?? 1) || 1,
    releaseNotes: String(raw.release_notes ?? raw.releaseNotes ?? ''),
    fileSizeLabel: String(raw.file_size_label ?? raw.fileSizeLabel ?? ''),
    sha256Checksum: String(raw.sha256_checksum ?? raw.sha256Checksum ?? ''),
    direct: {
      enabled: directEnabled,
      available: directAvailable,
      url: directAvailable ? safeDirectUrl : '',
      redirectPath: String(directRaw.redirect_path ?? directRaw.redirectPath ?? ''),
      statusLabel: String(directRaw.status_label ?? directRaw.statusLabel ?? (directAvailable ? 'آماده دانلود' : 'به زودی')),
    },
    bazaar: {
      enabled: bazaarEnabled,
      available: bazaarAvailable,
      url: bazaarAvailable ? safeBazaarUrl : '',
      redirectPath: String(bazaarRaw.redirect_path ?? bazaarRaw.redirectPath ?? ''),
      statusLabel: String(
        bazaarRaw.status_label ?? bazaarRaw.statusLabel ?? (bazaarAvailable ? 'دریافت از کافه بازار' : 'به زودی')
      ),
    },
    stats: normalizeAndroidStats(raw.stats as Record<string, unknown> | undefined),
    updatedAt: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeStoredAndroidAppConfig(raw: AndroidAppDownloadConfig): AndroidAppDownloadConfig {
  const safeDirectUrl = isSafeApkUrlSilentClient(raw.direct?.url);
  const safeBazaarUrl = isSafeBazaarUrlSilentClient(raw.bazaar?.url);
  const directEnabled = Boolean(raw.direct?.enabled);
  const bazaarEnabled = Boolean(raw.bazaar?.enabled);
  const directAvailable = Boolean(directEnabled && safeDirectUrl);
  const bazaarAvailable = Boolean(bazaarEnabled && safeBazaarUrl);

  return {
    appTitle: raw.appTitle || 'اپلیکیشن املاک کاشانه',
    versionName: raw.versionName || '',
    versionCode: Number(raw.versionCode) || 1,
    releaseNotes: raw.releaseNotes || '',
    fileSizeLabel: raw.fileSizeLabel || '',
    sha256Checksum: raw.sha256Checksum || '',
    direct: {
      enabled: directEnabled,
      available: directAvailable,
      url: safeDirectUrl,
      redirectPath: directAvailable ? '/api/v1/app/android/direct/' : '',
      statusLabel: directAvailable ? 'آماده دانلود' : 'به زودی',
    },
    bazaar: {
      enabled: bazaarEnabled,
      available: bazaarAvailable,
      url: safeBazaarUrl,
      redirectPath: bazaarAvailable ? '/api/v1/app/android/bazaar/' : '',
      statusLabel: bazaarAvailable ? 'دریافت از کافه بازار' : 'به زودی',
    },
    stats: normalizeAndroidStats(raw.stats as unknown as Record<string, unknown>),
    updatedAt: raw.updatedAt,
  };
}

function normalizeRemoteAdminOverview(raw: Record<string, unknown>): AdminOverviewStats {
  const totals = (raw.totals as Record<string, unknown> | undefined) ?? {};
  const dealRows = Array.isArray(raw.deal_breakdown)
    ? (raw.deal_breakdown as Array<Record<string, unknown>>)
    : [];
  const catRows = Array.isArray(raw.category_breakdown)
    ? (raw.category_breakdown as Array<Record<string, unknown>>)
    : [];
  const seriesRows = Array.isArray(raw.time_series)
    ? (raw.time_series as Array<Record<string, unknown>>)
    : [];
  const jalaliRange = (raw.jalali_range as Record<string, unknown> | undefined) ?? {};

  const totalProps = Number(totals.total_properties ?? 0) || 0;
  const activeProps = Number(totals.active_properties ?? 0) || 0;
  const inactiveProps =
    totals.inactive_properties !== undefined
      ? Number(totals.inactive_properties) || 0
      : Math.max(0, totalProps - activeProps);
  const saleCount = dealRows
    .filter((d) => ['sale', 'presale', 'partnership'].includes(String(d.deal_type ?? '')))
    .reduce((sum, d) => sum + (Number(d.count ?? 0) || 0), 0);
  const rentMortgageCount = dealRows
    .filter((d) => ['rent', 'mortgage'].includes(String(d.deal_type ?? '')))
    .reduce((sum, d) => sum + (Number(d.count ?? 0) || 0), 0);

  return {
    totalProperties: totalProps,
    activeProperties: activeProps,
    inactiveProperties: inactiveProps,
    registeredUsersCount: Number(totals.registered_users_count ?? 0) || 0,
    totalRequestsCount: Number(totals.total_requests_count ?? 0) || 0,
    saleCount,
    rentMortgageCount,
    featuredCount: Number(totals.featured_properties ?? 0) || 0,
    soldCount: Number(totals.sold_properties ?? 0) || 0,
    rentedCount: Number(totals.rented_properties ?? 0) || 0,
    pendingDeletionCount: Number(totals.pending_deletion_properties ?? 0) || 0,
    pendingRequestsCount: Number(totals.pending_requests_count ?? 0) || 0,
    totalViews: Number(totals.total_views ?? 0) || 0,
    isSampleData: false,
    startDate: jalaliRange.start ? String(jalaliRange.start) : undefined,
    endDate: jalaliRange.end ? String(jalaliRange.end) : undefined,
    monthlySeries: seriesRows.map((row) => ({
      month: String(row.jalali_label ?? row.month ?? row.day ?? ''),
      listings: Number(row.listings ?? row.count ?? 0) || 0,
      views: Number(row.views ?? row.count ?? 0) || 0,
    })),
    dealDistribution: dealRows.map((row) => {
      const dt = String(row.deal_type ?? 'sale') as DealType;
      const count = Number(row.count ?? 0) || 0;
      return {
        dealType: dt,
        label: dealTypeLabel(dt),
        count,
        percentage: totalProps > 0 ? Math.round((count / totalProps) * 100) : 0,
      };
    }),
    categoryDistribution: catRows.map((row) => {
      const count = Number(row.count ?? 0) || 0;
      return {
        label: String(row.category__title_fa ?? row.category__slug ?? ''),
        count,
        percentage: totalProps > 0 ? Math.round((count / totalProps) * 100) : 0,
      };
    }),
  };
}

function normalizeRemoteConfidential(raw: Record<string, unknown>): PropertyConfidentialInfo {
  const negotiations = Array.isArray(raw.negotiations)
    ? (raw.negotiations as Array<Record<string, unknown>>)
    : [];
  return {
    ownerName: String(raw.owner_name ?? raw.ownerName ?? ''),
    ownerPhone: String(raw.owner_phone ?? raw.ownerPhone ?? ''),
    exactAddress: String(raw.exact_address ?? raw.exactAddress ?? ''),
    internalNotes: String(raw.internal_notes ?? raw.internalNotes ?? ''),
    negotiationHistory: negotiations.map((item, idx) => ({
      id: String(item.id ?? `neg-${idx}`),
      date: String(item.created_at ?? item.date ?? '').slice(0, 10),
      summary: String(item.summary ?? ''),
      by: String(item.actor_username ?? item.by ?? 'admin'),
    })),
  };
}

function normalizeRemoteAdminUser(raw: Record<string, unknown>): UserAccount {
  const rawRole = String(raw.role ?? 'editor');
  const mappedRole: UserRole =
    rawRole === 'super_admin' || rawRole === 'admin'
      ? 'admin'
      : rawRole === 'advisor' || rawRole === 'operator'
      ? 'advisor'
      : rawRole === 'editor'
      ? 'editor'
      : 'user';
  const isPrimaryAdmin = Boolean(
    raw.is_primary_admin ?? raw.isPrimaryAdmin ?? rawRole === 'super_admin'
  );
  const validKeySet = new Set<string>(ADMIN_PERMISSION_KEYS);
  const rawPerms = Array.isArray(raw.permissions) ? raw.permissions : [];
  const normalizedPermissions: AdminPermissionKey[] = isPrimaryAdmin
    ? [...ADMIN_PERMISSION_KEYS]
    : Array.from(
        new Set(
          rawPerms
            .map((p) => String(p ?? '').trim())
            .filter((p): p is AdminPermissionKey => validKeySet.has(p))
        )
      );
  return {
    id: String(raw.id ?? ''),
    firstName: String(raw.first_name ?? raw.firstName ?? ''),
    lastName: String(raw.last_name ?? raw.lastName ?? ''),
    fullName: String(raw.full_name ?? raw.fullName ?? ''),
    username: raw.username ? String(raw.username) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    phone: String(raw.phone ?? ''),
    role: mappedRole,
    isPrimaryAdmin,
    customRoleId: raw.custom_role_id ? String(raw.custom_role_id) : raw.customRoleId ? String(raw.customRoleId) : null,
    customRoleName: raw.custom_role_name
      ? String(raw.custom_role_name)
      : raw.customRoleName
      ? String(raw.customRoleName)
      : null,
    permissions: normalizedPermissions,
    crudPermissions: (raw.crud_permissions ?? raw.crudPermissions) as Record<string, CrudGrantMap> | undefined,
    actionPermissions: (raw.action_permissions ?? raw.actionPermissions) as
      | Record<AdminStandaloneActionKey, boolean>
      | undefined,
    subsectionPermissions: (raw.subsection_permissions ?? raw.subsectionPermissions) as
      | Record<string, Record<string, boolean>>
      | undefined,
    granularPermissions: (raw.granular_permissions ?? raw.granularPermissions) as
      | GranularPermissionsPayload
      | undefined,
    isActive: Boolean(raw.is_active ?? raw.isActive ?? true),
    joinedAt: String(raw.created_at ?? raw.joinedAt ?? new Date().toISOString()),
    lastLoginAt: String(raw.last_login_at ?? raw.lastLoginAt ?? new Date().toISOString()),
  };
}

function normalizeTelethonChannelConfig(
  raw: Record<string, unknown> | null | undefined
): TelethonChannelConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const authMode = String(raw.auth_mode ?? raw.authMode ?? 'bot_token') === 'user_session'
    ? 'user_session'
    : 'bot_token';
  const proxyRaw = String(raw.proxy_mode ?? raw.proxyMode ?? 'central');
  const proxyMode =
    proxyRaw === 'mtproto_first' || proxyRaw === 'direct' ? proxyRaw : 'central';
  return {
    runtimeEngine: String(raw.runtime_engine ?? raw.runtimeEngine ?? 'telethon_mtproto'),
    authMode,
    proxyMode,
    credentialSource: String(raw.credential_source ?? raw.credentialSource ?? 'none'),
    credentialsReady: Boolean(raw.credentials_ready ?? raw.credentialsReady),
    hasApiId: Boolean(raw.has_api_id ?? raw.hasApiId),
    apiIdMasked: String(raw.api_id_masked ?? raw.apiIdMasked ?? ''),
    hasApiHash: Boolean(raw.has_api_hash ?? raw.hasApiHash),
    apiHashMasked: String(raw.api_hash_masked ?? raw.apiHashMasked ?? ''),
    hasBotToken: Boolean(raw.has_bot_token ?? raw.hasBotToken),
    botTokenMasked: String(raw.bot_token_masked ?? raw.botTokenMasked ?? ''),
    hasSessionString: Boolean(raw.has_session_string ?? raw.hasSessionString),
    sessionStringMasked: String(raw.session_string_masked ?? raw.sessionStringMasked ?? ''),
    hasPhoneNumber: Boolean(raw.has_phone_number ?? raw.hasPhoneNumber),
    phoneNumberMasked: String(raw.phone_number_masked ?? raw.phoneNumberMasked ?? ''),
    sessionName: String(raw.session_name ?? raw.sessionName ?? 'kashaneh_supplemental'),
    deviceModel: String(raw.device_model ?? raw.deviceModel ?? 'Kashaneh Server MTProto'),
    systemVersion: String(raw.system_version ?? raw.systemVersion ?? 'Linux'),
    appVersion: String(raw.app_version ?? raw.appVersion ?? '7.0'),
    useLargeMediaUpload: Boolean(raw.use_large_media_upload ?? raw.useLargeMediaUpload ?? true),
    autoReconnect: Boolean(raw.auto_reconnect ?? raw.autoReconnect ?? true),
    floodSleepThreshold: Number(raw.flood_sleep_threshold ?? raw.floodSleepThreshold ?? 60) || 60,
    lastDcId:
      raw.last_dc_id !== undefined && raw.last_dc_id !== null
        ? Number(raw.last_dc_id)
        : raw.lastDcId !== undefined && raw.lastDcId !== null
          ? Number(raw.lastDcId)
          : null,
  };
}

function normalizeRemoteBotChannel(raw: Record<string, unknown>): SocialChannelConfig {
  const platform = String(raw.platform ?? 'telegram') as SocialChannelConfig['platform'];
  const commandsRaw = Array.isArray(raw.commands_config)
    ? (raw.commands_config as Array<Record<string, unknown>>)
    : Array.isArray(raw.commands)
    ? (raw.commands as Array<Record<string, unknown>>)
    : [];
  const enabled = Boolean(raw.enabled);
  const conn = String(raw.connection_status ?? 'disconnected') as SocialChannelConfig['connectionStatus'];
  const status: SocialChannelConfig['status'] =
    conn === 'error' ? 'error' : enabled ? 'active' : 'paused';
  const capRaw =
    raw.capabilities && typeof raw.capabilities === 'object'
      ? (raw.capabilities as Record<string, unknown>)
      : null;
  const telethonRaw =
    raw.telethon && typeof raw.telethon === 'object'
      ? (raw.telethon as Record<string, unknown>)
      : null;
  return {
    id: String(raw.id ?? platform),
    platform,
    name: String(raw.name ?? platform),
    enabled,
    envEnabled: raw.env_enabled !== undefined ? Boolean(raw.env_enabled) : undefined,
    connectionStatus: conn,
    statusReason: raw.status_reason ? String(raw.status_reason) : undefined,
    tokenConfigured:
      raw.token_configured !== undefined ? Boolean(raw.token_configured) : undefined,
    pollingActive:
      raw.polling_active !== undefined ? Boolean(raw.polling_active) : undefined,
    botUsername: raw.bot_username ? String(raw.bot_username) : undefined,
    lastHeartbeatAt: raw.last_heartbeat_at ? String(raw.last_heartbeat_at) : null,
    lastSuccessfulApiAt: raw.last_successful_api_at ? String(raw.last_successful_api_at) : null,
    lastMessageReceivedAt: raw.last_message_received_at
      ? String(raw.last_message_received_at)
      : null,
    lastMessageRepliedAt: raw.last_message_replied_at ? String(raw.last_message_replied_at) : null,
    lastErrorAt: raw.last_error_at ? String(raw.last_error_at) : null,
    lastErrorMessage: raw.last_error_message ? String(raw.last_error_message) : '',
    destination: String(raw.destination ?? ''),
    secondaryDestination: raw.secondary_destination ? String(raw.secondary_destination) : '',
    autoShareFeatured: Boolean(raw.auto_share_featured ?? raw.autoShareFeatured),
    notifyOnPriceChange: Boolean(raw.notify_on_price_change ?? raw.notifyOnPriceChange),
    includePriceInCaption: Boolean(raw.include_price_in_caption ?? raw.includePriceInCaption ?? true),
    commands: commandsRaw.map((cmd, idx) => ({
      id: String(cmd.id ?? `cmd-${idx}`),
      command: String(cmd.command ?? ''),
      description: String(cmd.description ?? ''),
      enabled: Boolean(cmd.enabled ?? true),
    })),
    lastPublishedAt: String(raw.last_published_at ?? raw.updated_at ?? new Date().toISOString()),
    status,
    lastReport: String(raw.last_report ?? ''),
    capabilities: capRaw
      ? {
          platform,
          libraryName: String(capRaw.library_name ?? capRaw.libraryName ?? ''),
          supportsPublish: Boolean(capRaw.supports_publish ?? capRaw.supportsPublish ?? true),
          supportsEdit: Boolean(capRaw.supports_edit ?? capRaw.supportsEdit ?? false),
          supportsRemoteDelete: Boolean(capRaw.supports_remote_delete ?? capRaw.supportsRemoteDelete ?? false),
          supportsReadOnlyCommands: Boolean(capRaw.supports_read_only_commands ?? capRaw.supportsReadOnlyCommands ?? true),
        }
      : undefined,
    telethon:
      platform === 'telegram_supplemental'
        ? normalizeTelethonChannelConfig(telethonRaw)
        : null,
  };
}

function normalizeRemotePublicationJob(raw: Record<string, unknown>): PublicationHistoryItem {
  return {
    id: String(raw.id ?? ''),
    propertyId: String(raw.property_id ?? raw.propertyId ?? ''),
    platform: String(raw.platform ?? 'telegram') as PublicationHistoryItem['platform'],
    propertyCode: String(raw.property_code_snapshot ?? raw.propertyCode ?? ''),
    propertyTitle: String(raw.property_title_snapshot ?? raw.propertyTitle ?? ''),
    destination: String(raw.destination ?? ''),
    status: String(raw.status ?? 'queued') as PublishJobStatus,
    message: String(raw.last_error || raw.message || 'ثبت در صف انتشار'),
    timestamp: String(raw.updated_at ?? raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeRemoteSeoSettings(
  raw: Record<string, unknown>,
  indexedUrlsCount = 0
): SeoSettings {
  const kwsRaw = raw.default_keywords ?? raw.defaultKeywords;
  return {
    ...INITIAL_SEO,
    siteTitleTemplate: String(
      raw.site_title_template ?? raw.siteTitleTemplate ?? INITIAL_SEO.siteTitleTemplate
    ),
    defaultTitle: String(raw.default_title ?? raw.defaultTitle ?? INITIAL_SEO.defaultTitle),
    defaultDescription: String(
      raw.default_description ?? raw.defaultDescription ?? INITIAL_SEO.defaultDescription
    ),
    defaultKeywords: Array.isArray(kwsRaw) ? kwsRaw.map((k) => String(k)) : [],
    ogSiteName: String(raw.og_site_name ?? raw.ogSiteName ?? INITIAL_SEO.ogSiteName),
    defaultOgTitle: String(raw.default_og_title ?? raw.defaultOgTitle ?? ''),
    defaultOgDescription: String(raw.default_og_description ?? raw.defaultOgDescription ?? ''),
    ogDefaultImage: String(raw.og_default_image ?? raw.ogDefaultImage ?? INITIAL_SEO.ogDefaultImage),
    propertyTitlePattern: String(
      raw.property_title_pattern ??
        raw.propertyTitlePattern ??
        '{deal} {category} {area} {district} {city} | کاشانه'
    ),
    propertyDescriptionPattern: String(
      raw.property_description_pattern ?? raw.propertyDescriptionPattern ?? ''
    ),
    defaultSchemaType: String(
      raw.default_schema_type ?? raw.defaultSchemaType ?? 'RealEstateListing'
    ),
    enableSchemaMarkup: Boolean(raw.enable_schema_markup ?? raw.enableSchemaMarkup ?? true),
    enableCanonicalUrls: Boolean(raw.enable_canonical_urls ?? raw.enableCanonicalUrls ?? true),
    autoGenerateSitemap: Boolean(raw.auto_generate_sitemap ?? raw.autoGenerateSitemap ?? true),
    robotsTxt: String(raw.robots_txt ?? raw.robotsTxt ?? INITIAL_SEO.robotsTxt),
    lastSitemapGeneratedAt: String(
      raw.last_sitemap_generated_at ??
        raw.lastSitemapGeneratedAt ??
        raw.updated_at ??
        raw.updatedAt ??
        new Date().toISOString()
    ),
    indexedUrlsCount: Number(raw.indexedUrlsCount ?? indexedUrlsCount) || indexedUrlsCount,
  };
}

function normalizeRemoteSiteSettings(
  rawSite: Record<string, unknown>,
  rawCommission: Record<string, unknown>
): SiteSettings {
  const ccRaw =
    rawSite.commissionConfig && typeof rawSite.commissionConfig === 'object'
      ? (rawSite.commissionConfig as Record<string, unknown>)
      : rawCommission;
  return {
    ...INITIAL_SITE_SETTINGS,
    brandName: String(rawSite.brand_name ?? rawSite.brandName ?? INITIAL_SITE_SETTINGS.brandName),
    tagline: String(rawSite.tagline ?? INITIAL_SITE_SETTINGS.tagline),
    brandLogoUrl: String(rawSite.brand_logo_url ?? rawSite.brandLogoUrl ?? ''),
    primaryColor: String(
      rawSite.primary_color ?? rawSite.primaryColor ?? INITIAL_SITE_SETTINGS.primaryColor
    ),
    secondaryColor: String(
      rawSite.secondary_color ?? rawSite.secondaryColor ?? INITIAL_SITE_SETTINGS.secondaryColor
    ),
    mainPhone: String(rawSite.main_phone ?? rawSite.mainPhone ?? INITIAL_SITE_SETTINGS.mainPhone),
    supportPhone: String(
      rawSite.support_phone ?? rawSite.supportPhone ?? INITIAL_SITE_SETTINGS.supportPhone
    ),
    officePhone: String(
      rawSite.office_phone ?? rawSite.officePhone ?? INITIAL_SITE_SETTINGS.officePhone
    ),
    supportEmail: String(
      rawSite.support_email ?? rawSite.supportEmail ?? INITIAL_SITE_SETTINGS.supportEmail
    ),
    officeAddress: String(
      rawSite.office_address ?? rawSite.officeAddress ?? INITIAL_SITE_SETTINGS.officeAddress
    ),
    workingHours: String(
      rawSite.working_hours ?? rawSite.workingHours ?? INITIAL_SITE_SETTINGS.workingHours
    ),
    whatsappUrl: String(
      rawSite.whatsapp_url ?? rawSite.whatsappUrl ?? INITIAL_SITE_SETTINGS.whatsappUrl
    ),
    telegramUrl: String(
      rawSite.telegram_url ?? rawSite.telegramUrl ?? INITIAL_SITE_SETTINGS.telegramUrl
    ),
    rubikaUrl: String(rawSite.rubika_url ?? rawSite.rubikaUrl ?? INITIAL_SITE_SETTINGS.rubikaUrl),
    instagramUrl: String(
      rawSite.instagram_url ?? rawSite.instagramUrl ?? INITIAL_SITE_SETTINGS.instagramUrl
    ),
    officeMapConfigured: Boolean(
      rawSite.office_map_configured ??
        rawSite.officeMapConfigured ??
        INITIAL_SITE_SETTINGS.officeMapConfigured
    ),
    defaultMapCenter: String(
      rawSite.default_map_center ?? rawSite.defaultMapCenter ?? INITIAL_SITE_SETTINGS.defaultMapCenter
    ),
    defaultMapZoom:
      Number(
        rawSite.default_map_zoom ?? rawSite.defaultMapZoom ?? INITIAL_SITE_SETTINGS.defaultMapZoom
      ) || 12,
    autoBackupEnabled: Boolean(
      rawSite.autoBackupEnabled ?? INITIAL_SITE_SETTINGS.autoBackupEnabled
    ),
    backupFrequency:
      rawSite.backupFrequency === 'weekly' || rawSite.backupFrequency === 'daily'
        ? rawSite.backupFrequency
        : INITIAL_SITE_SETTINGS.backupFrequency,
    storageLimitMb:
      Number(rawSite.storageLimitMb ?? INITIAL_SITE_SETTINGS.storageLimitMb) || 5000,
    maxImagesPerProperty:
      Number(
        rawSite.max_images_per_property ??
          rawSite.maxImagesPerProperty ??
          INITIAL_SITE_SETTINGS.maxImagesPerProperty
      ) || 30,
    maxUserAdImages:
      Number(rawSite.maxUserAdImages ?? INITIAL_SITE_SETTINGS.maxUserAdImages) || 10,
    maxUserAdVideos:
      Number(rawSite.maxUserAdVideos ?? INITIAL_SITE_SETTINGS.maxUserAdVideos) || 1,
    maxMediaSizeLabel: String(
      rawSite.maxMediaSizeLabel ?? INITIAL_SITE_SETTINGS.maxMediaSizeLabel
    ),
    allowedMediaFormatsLabel: String(
      rawSite.allowedMediaFormatsLabel ?? INITIAL_SITE_SETTINGS.allowedMediaFormatsLabel
    ),
    itemsPerPage:
      Number(rawSite.items_per_page ?? rawSite.itemsPerPage ?? INITIAL_SITE_SETTINGS.itemsPerPage) ||
      9,
    maintenanceMode: Boolean(rawSite.maintenance_mode ?? rawSite.maintenanceMode ?? false),
    commissionConfig: {
      salePercentRate:
        Number(
          ccRaw.sale_percent_rate ??
            ccRaw.salePercentRate ??
            INITIAL_SITE_SETTINGS.commissionConfig.salePercentRate
        ) || 0.5,
      rentMonthFactor:
        Number(
          ccRaw.rent_month_factor ??
            ccRaw.rentMonthFactor ??
            INITIAL_SITE_SETTINGS.commissionConfig.rentMonthFactor
        ) || 0.25,
      taxPercent:
        Number(
          ccRaw.tax_percent ??
            ccRaw.taxPercent ??
            INITIAL_SITE_SETTINGS.commissionConfig.taxPercent
        ) || 10,
      configurableNote: String(
        ccRaw.configurable_note ??
          ccRaw.configurableNote ??
          INITIAL_SITE_SETTINGS.commissionConfig.configurableNote
      ),
    },
  };
}

function mapRemoteLogModule(mod: string): SystemLog['module'] {
  switch (mod) {
    case 'auth':
    case 'properties':
    case 'confidential':
    case 'coding':
    case 'homepage':
    case 'communications':
    case 'requests':
    case 'settings':
      return mod;
    case 'bots':
      return 'communications';
    case 'cms':
    case 'seo':
      return 'homepage';
    default:
      return 'settings';
  }
}

const DEFAULT_CHATBOT_ADMIN_SETTINGS: ChatbotAdminSettings = {
  enabled: false,
  provider: 'openai',
  apiBaseUrl: 'https://api.openai.com/v1',
  hasApiKey: false,
  apiKeyMasked: '',
  modelName: 'gpt-4o-mini',
  maxTokens: 700,
  rateLimitPerMinute: 10,
  rateLimitPerDay: 60,
  welcomeMessage:
    'سلام! من دستیار هوشمند املاک کاشانه هستم. درباره خرید، فروش، رهن، اجاره یا جست و جوی ملک در تبریز سوال خود را بپرسید.',
  systemPrompt:
    'شما دستیار هوشمند و مودب سامانه املاک کاشانه هستید و به زبان فارسی پاسخ های دقیق و کاربردی ارائه می دهید.',
  lastConnectionStatus: 'not_tested',
  lastTestedAt: null,
  lastErrorMessage: '',
};

function normalizeRemoteChatbotMessage(raw: Record<string, unknown>): ChatbotMessageItem {
  const rawDraft = raw.ad_draft ?? raw.adDraft;
  return {
    id: String(raw.id ?? ''),
    role: raw.role === 'user' ? 'user' : 'assistant',
    content: String(raw.content ?? ''),
    modelName:
      raw.model_name !== undefined
        ? String(raw.model_name)
        : raw.modelName !== undefined
        ? String(raw.modelName)
        : undefined,
    tokensUsed:
      raw.tokens_used !== undefined
        ? Number(raw.tokens_used)
        : raw.tokensUsed !== undefined
        ? Number(raw.tokensUsed)
        : undefined,
    adDraft: rawDraft && typeof rawDraft === 'object' ? normalizeChatbotAdDraft(rawDraft as Record<string, unknown>) : null,
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
  };
}

function normalizeRemoteChatbotConversation(raw: Record<string, unknown>): ChatbotConversationItem {
  const rawMsgs = Array.isArray(raw.messages) ? (raw.messages as Array<Record<string, unknown>>) : undefined;
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? 'گفتگوی جدید'),
    lastMessageAt: String(
      raw.last_message_at ?? raw.lastMessageAt ?? raw.created_at ?? raw.createdAt ?? new Date().toISOString()
    ),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    messages: rawMsgs ? rawMsgs.map(normalizeRemoteChatbotMessage) : undefined,
  };
}

function normalizeRemoteChatbotAdminSettings(raw: Record<string, unknown>): ChatbotAdminSettings {
  return {
    enabled: Boolean(raw.enabled),
    provider: (String(raw.provider ?? 'gemini') as ChatbotProvider),
    apiBaseUrl: String(
      raw.api_base_url ?? raw.apiBaseUrl ?? 'https://generativelanguage.googleapis.com/v1beta'
    ),
    hasApiKey: Boolean(raw.has_api_key ?? raw.hasApiKey),
    apiKeyMasked: String(raw.api_key_masked ?? raw.apiKeyMasked ?? ''),
    modelName: String(raw.model_name ?? raw.modelName ?? 'gemini-3.5-flash-lite'),
    maxTokens: Number(raw.max_tokens ?? raw.maxTokens ?? 900) || 900,
    rateLimitPerMinute: Number(raw.rate_limit_per_minute ?? raw.rateLimitPerMinute ?? 12) || 12,
    rateLimitPerDay: Number(raw.rate_limit_per_day ?? raw.rateLimitPerDay ?? 100) || 100,
    welcomeMessage: String(
      raw.welcome_message ??
        raw.welcomeMessage ??
        'سلام! من دستیار هوشمند املاک کاشانه هستم. سوال خود را درباره خرید، فروش، رهن یا اجاره بپرسید.'
    ),
    systemPrompt: String(raw.system_prompt ?? raw.systemPrompt ?? ''),
    lastConnectionStatus: (String(
      raw.last_connection_status ?? raw.lastConnectionStatus ?? 'not_tested'
    ) as ChatbotConnectionStatus),
    lastTestedAt: raw.last_tested_at
      ? String(raw.last_tested_at)
      : raw.lastTestedAt
      ? String(raw.lastTestedAt)
      : null,
    lastErrorMessage: String(raw.last_error_message ?? raw.lastErrorMessage ?? ''),
    updatedAt: raw.updated_at ? String(raw.updated_at) : raw.updatedAt ? String(raw.updatedAt) : null,
  };
}

function normalizeRemoteChatbotLog(raw: Record<string, unknown>): ChatbotUsageLogItem {
  return {
    id: String(raw.id ?? ''),
    userLabel: String(raw.user_label ?? raw.userLabel ?? ''),
    eventType: String(raw.event_type ?? raw.eventType ?? 'chat'),
    provider: String(raw.provider ?? 'gemini'),
    modelName: String(raw.model_name ?? raw.modelName ?? ''),
    status: raw.status === 'failed' ? 'failed' : 'success',
    latencyMs: Number(raw.latency_ms ?? raw.latencyMs ?? 0) || 0,
    tokensUsed: Number(raw.tokens_used ?? raw.tokensUsed ?? 0) || 0,
    errorDetail: String(raw.error_detail ?? raw.errorDetail ?? ''),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
  };
}

function normalizeSuggestedQuestion(raw: Record<string, unknown>): ChatbotSuggestedQuestion {
  return {
    id: String(raw.id ?? ''),
    questionText: String(raw.question_text ?? raw.questionText ?? ''),
    isActive: raw.is_active !== undefined ? Boolean(raw.is_active) : Boolean(raw.isActive ?? true),
    sortOrder: Number(raw.sort_order ?? raw.sortOrder ?? 1) || 1,
    createdAt: raw.created_at
      ? String(raw.created_at)
      : raw.createdAt
      ? String(raw.createdAt)
      : undefined,
    updatedAt: raw.updated_at
      ? String(raw.updated_at)
      : raw.updatedAt
      ? String(raw.updatedAt)
      : undefined,
  };
}

function normalizeMediaAsset(raw: Record<string, unknown>): MediaAsset {
  const mime = String(raw.file_type ?? raw.fileType ?? 'image/jpeg');
  const rawUrl = String(raw.url ?? raw.optimized_url ?? raw.file ?? '');
  const base = isRemoteBackendConfigured() ? getApiBaseUrl() : '';
  const resolvedUrl = rawUrl.startsWith('/api/') && base ? `${base}${rawUrl}` : rawUrl;
  const linkedRaw = Array.isArray(raw.linkedProperties ?? raw.linked_properties)
    ? ((raw.linkedProperties ?? raw.linked_properties) as Array<Record<string, unknown>>)
    : [];
  const linkedProperties: MediaLinkedProperty[] = linkedRaw.map((p) => ({
    id: String(p.id ?? ''),
    code: String(p.code ?? ''),
    title: String(p.title ?? ''),
    category: String(p.category ?? ''),
    dealType: String(p.dealType ?? p.deal_type ?? ''),
    status: String(p.status ?? 'active'),
  }));
  const cmsUsages = Array.isArray(raw.cmsUsages ?? raw.cms_usages)
    ? ((raw.cmsUsages ?? raw.cms_usages) as unknown[]).map((x) => String(x))
    : [];
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? raw.alt ?? raw.alt_text ?? 'فایل رسانه'),
    url: resolvedUrl,
    alt: String(raw.alt ?? raw.alt_text ?? raw.title ?? ''),
    propertyCode: raw.propertyCode
      ? String(raw.propertyCode)
      : raw.property_code
      ? String(raw.property_code)
      : undefined,
    mediaType:
      raw.mediaType === 'video' || raw.media_type === 'video' || mime.startsWith('video/')
        ? 'video'
        : 'image',
    fileType: mime,
    dimensions: String(raw.dimensions ?? (mime.startsWith('video/') ? 'ویدئو' : 'تصویر استاندارد')),
    sizeLabel: String(raw.sizeLabel ?? raw.size_label ?? ''),
    sizeBytes: Number(raw.sizeBytes ?? raw.size_bytes ?? 0) || undefined,
    scope: (raw.scope ? String(raw.scope) : 'library') as MediaAsset['scope'],
    linkedProperties,
    cmsUsages,
    usageCount: Number(raw.usageCount ?? raw.usage_count ?? linkedProperties.length + cmsUsages.length),
    uploadedAt: String(raw.uploadedAt ?? raw.uploaded_at ?? raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeCustomRole(raw: Record<string, unknown>): CustomAdminRole {
  const validKeys = new Set<string>(ADMIN_PERMISSION_KEYS);
  const perms = Array.isArray(raw.permissions)
    ? (raw.permissions as unknown[]).map((x) => String(x)).filter((k): k is AdminPermissionKey => validKeys.has(k))
    : [];
  const rawActions = (raw.actionPermissions ?? raw.action_permissions ?? {}) as Record<string, unknown>;
  const actionPermissions = Object.fromEntries(
    ADMIN_ACTION_KEYS.map((ak) => [ak, Boolean(rawActions[ak])])
  ) as Record<AdminStandaloneActionKey, boolean>;
  return {
    id: String(raw.id ?? ''),
    key: String(raw.key ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    permissions: perms,
    crudPermissions: (raw.crudPermissions ?? raw.crud_permissions ?? {}) as Record<string, CrudGrantMap>,
    actionPermissions,
    subsectionPermissions: (raw.subsectionPermissions ?? raw.subsection_permissions ?? {}) as Record<
      string,
      Record<string, boolean>
    >,
    isSystemDefault: Boolean(raw.isSystemDefault ?? raw.is_system_default),
    isActive: Boolean(raw.isActive ?? raw.is_active ?? true),
    createdAt: raw.createdAt ? String(raw.createdAt) : raw.created_at ? String(raw.created_at) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizePanelPreferences(raw: Record<string, unknown>): AdminPanelPreferences {
  const layoutRaw = (raw.layoutConfig ?? raw.layout_config ?? {}) as Record<string, unknown>;
  return {
    adminId: raw.adminId ? String(raw.adminId) : raw.admin_id ? String(raw.admin_id) : undefined,
    pinnedDrawers: Array.isArray(raw.pinnedDrawers ?? raw.pinned_drawers)
      ? ((raw.pinnedDrawers ?? raw.pinned_drawers) as unknown[]).map((x) => String(x))
      : [],
    layoutConfig: {
      order: Array.isArray(layoutRaw.order) ? layoutRaw.order.map((x) => String(x)) : [],
      hiddenSections: Array.isArray(layoutRaw.hiddenSections ?? layoutRaw.hidden_sections)
        ? ((layoutRaw.hiddenSections ?? layoutRaw.hidden_sections) as unknown[]).map((x) => String(x))
        : [],
      groups: Array.isArray(layoutRaw.groups)
        ? (layoutRaw.groups as Array<Record<string, unknown>>).map((g) => ({
            id: String(g.id ?? ''),
            title: String(g.title ?? ''),
            collapsed: Boolean(g.collapsed),
          }))
        : [],
      drawerGroups: ((layoutRaw.drawerGroups ?? layoutRaw.drawer_groups ?? {}) as Record<string, string>) || {},
    },
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeSeoAnalysis(raw: Record<string, unknown>): SeoAnalysisResult {
  return {
    score: Number(raw.score ?? 0),
    grade: String(raw.grade ?? 'needs_work'),
    titleLength: Number(raw.title_length ?? raw.titleLength ?? 0),
    descriptionLength: Number(raw.description_length ?? raw.descriptionLength ?? 0),
    wordCount: Number(raw.word_count ?? raw.wordCount ?? 0),
    keywordCount: Number(raw.keyword_count ?? raw.keywordCount ?? 0),
    primaryKeywordDensity: Number(raw.primary_keyword_density ?? raw.primaryKeywordDensity ?? 0),
    imagesTotal: Number(raw.images_total ?? raw.imagesTotal ?? 0),
    imagesWithAlt: Number(raw.images_with_alt ?? raw.imagesWithAlt ?? 0),
    duplicateIssues: Array.isArray(raw.duplicate_issues ?? raw.duplicateIssues)
      ? ((raw.duplicate_issues ?? raw.duplicateIssues) as Array<Record<string, unknown>>).map((d) => ({
          field: String(d.field ?? ''),
          code: String(d.code ?? ''),
          matchTitle: String(d.matchTitle ?? d.match_title ?? ''),
          message: String(d.message ?? ''),
        }))
      : [],
    checks: Array.isArray(raw.checks) ? (raw.checks as SeoAnalysisResult['checks']) : [],
    canonicalEffective: String(raw.canonical_effective ?? raw.canonicalEffective ?? ''),
  };
}

function normalizeSavedLocation(raw: Record<string, unknown>): SavedLocationItem {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    latitude: Number(raw.latitude ?? 0),
    longitude: Number(raw.longitude ?? 0),
    description: String(raw.description ?? ''),
    createdByUsername: String(raw.createdByUsername ?? raw.created_by_username ?? raw.createdBy ?? ''),
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? raw.updated_at ?? raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeUserLoginEvent(raw: Record<string, unknown>): UserLoginEvent {
  return {
    id: String(raw.id ?? ''),
    userId: raw.userId ? String(raw.userId) : raw.user_id ? String(raw.user_id) : undefined,
    userName: String(raw.userName ?? raw.user_name ?? 'کاربر'),
    phone: String(raw.phone ?? ''),
    role: String(raw.role ?? 'user'),
    eventType: String(raw.eventType ?? raw.event_type ?? 'login'),
    status: String(raw.status ?? 'success'),
    methodLabel: String(raw.methodLabel ?? raw.method_label ?? 'ورود کاربر'),
    ipMasked: String(raw.ipMasked ?? raw.ip_masked ?? '—'),
    deviceLabel: String(raw.deviceLabel ?? raw.device_label ?? 'مرورگر وب'),
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeAboutContactConfig(raw: Record<string, unknown>): AboutContactConfig {
  const aboutNested =
    raw.about && typeof raw.about === 'object' ? (raw.about as Record<string, unknown>) : {};
  const contactNested =
    raw.contact && typeof raw.contact === 'object' ? (raw.contact as Record<string, unknown>) : {};
  const src: Record<string, unknown> = { ...aboutNested, ...contactNested, ...raw };

  const rawParagraphs = src.aboutStoryParagraphs ?? src.about_story_paragraphs;
  const paragraphs = Array.isArray(rawParagraphs)
    ? rawParagraphs.map((item) => String(item ?? '').trim()).filter(Boolean)
    : INITIAL_ABOUT_CONTACT_CONFIG.aboutStoryParagraphs;

  const rawCards = src.aboutCards ?? src.about_cards;
  const cards: AboutServiceCard[] = Array.isArray(rawCards)
    ? rawCards
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((card, idx) => ({
          id: String(card.id ?? `card-${idx + 1}`),
          title: String(card.title ?? ''),
          description: String(card.description ?? ''),
          icon: String(card.icon ?? 'building'),
        }))
        .filter((card) => card.title.trim().length > 0)
    : INITIAL_ABOUT_CONTACT_CONFIG.aboutCards;

  const latVal = src.officeLatitude ?? src.office_latitude;
  const lngVal = src.officeLongitude ?? src.office_longitude;
  const parsedLat = typeof latVal === 'number' && Number.isFinite(latVal) ? latVal : latVal !== null && latVal !== undefined && String(latVal).trim() !== '' && Number.isFinite(Number(latVal)) ? Number(latVal) : null;
  const parsedLng = typeof lngVal === 'number' && Number.isFinite(lngVal) ? lngVal : lngVal !== null && lngVal !== undefined && String(lngVal).trim() !== '' && Number.isFinite(Number(lngVal)) ? Number(lngVal) : null;

  return {
    aboutHeroBadge: String(
      src.aboutHeroBadge ?? src.about_hero_badge ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutHeroBadge
    ),
    aboutHeroTitle: String(
      src.aboutHeroTitle ?? src.about_hero_title ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutHeroTitle
    ),
    aboutHeroSubtitle: String(
      src.aboutHeroSubtitle ?? src.about_hero_subtitle ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutHeroSubtitle
    ),
    aboutStoryTitle: String(
      src.aboutStoryTitle ?? src.about_story_title ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutStoryTitle
    ),
    aboutStoryParagraphs:
      paragraphs.length > 0 ? paragraphs : INITIAL_ABOUT_CONTACT_CONFIG.aboutStoryParagraphs,
    aboutOfficeImageUrl: String(src.aboutOfficeImageUrl ?? src.about_office_image_url ?? ''),
    aboutOfficeImageLabel: String(
      src.aboutOfficeImageLabel ?? src.about_office_image_label ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutOfficeImageLabel
    ),
    aboutManagementTitle: String(
      src.aboutManagementTitle ?? src.about_management_title ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutManagementTitle
    ),
    aboutOwnerRoleTitle: String(
      src.aboutOwnerRoleTitle ?? src.about_owner_role_title ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutOwnerRoleTitle
    ),
    aboutOwnerName: String(
      src.aboutOwnerName ?? src.about_owner_name ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutOwnerName
    ),
    aboutOwnerImageUrl: String(src.aboutOwnerImageUrl ?? src.about_owner_image_url ?? ''),
    aboutOwnerMessage: String(
      src.aboutOwnerMessage ?? src.about_owner_message ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutOwnerMessage
    ),
    aboutOwnerNote: String(
      src.aboutOwnerNote ?? src.about_owner_note ?? INITIAL_ABOUT_CONTACT_CONFIG.aboutOwnerNote
    ),
    aboutCards: cards.length > 0 ? cards : INITIAL_ABOUT_CONTACT_CONFIG.aboutCards,
    contactHeroBadge: String(
      src.contactHeroBadge ?? src.contact_hero_badge ?? INITIAL_ABOUT_CONTACT_CONFIG.contactHeroBadge
    ),
    contactHeroTitle: String(
      src.contactHeroTitle ?? src.contact_hero_title ?? INITIAL_ABOUT_CONTACT_CONFIG.contactHeroTitle
    ),
    contactHeroSubtitle: String(
      src.contactHeroSubtitle ?? src.contact_hero_subtitle ?? INITIAL_ABOUT_CONTACT_CONFIG.contactHeroSubtitle
    ),
    contactInfoTitle: String(
      src.contactInfoTitle ?? src.contact_info_title ?? INITIAL_ABOUT_CONTACT_CONFIG.contactInfoTitle
    ),
    contactFormTitle: String(
      src.contactFormTitle ?? src.contact_form_title ?? INITIAL_ABOUT_CONTACT_CONFIG.contactFormTitle
    ),
    contactFormSubtitle: String(
      src.contactFormSubtitle ?? src.contact_form_subtitle ?? INITIAL_ABOUT_CONTACT_CONFIG.contactFormSubtitle
    ),
    contactSocialTitle: String(
      src.contactSocialTitle ?? src.contact_social_title ?? INITIAL_ABOUT_CONTACT_CONFIG.contactSocialTitle
    ),
    contactSocialSubtitle: String(
      src.contactSocialSubtitle ?? src.contact_social_subtitle ?? INITIAL_ABOUT_CONTACT_CONFIG.contactSocialSubtitle
    ),
    contactMapTitle: String(
      src.contactMapTitle ?? src.contact_map_title ?? INITIAL_ABOUT_CONTACT_CONFIG.contactMapTitle
    ),
    contactMapSubtitle: String(
      src.contactMapSubtitle ?? src.contact_map_subtitle ?? INITIAL_ABOUT_CONTACT_CONFIG.contactMapSubtitle
    ),
    mainPhone: String(src.mainPhone ?? src.main_phone ?? ''),
    officePhone: String(src.officePhone ?? src.office_phone ?? ''),
    supportPhone: String(src.supportPhone ?? src.support_phone ?? ''),
    supportEmail: String(src.supportEmail ?? src.support_email ?? ''),
    officeAddress: String(
      src.officeAddress ?? src.office_address ?? INITIAL_ABOUT_CONTACT_CONFIG.officeAddress
    ),
    workingHours: String(
      src.workingHours ?? src.working_hours ?? INITIAL_ABOUT_CONTACT_CONFIG.workingHours
    ),
    whatsappUrl: String(src.whatsappUrl ?? src.whatsapp_url ?? ''),
    telegramUrl: String(src.telegramUrl ?? src.telegram_url ?? ''),
    rubikaUrl: String(src.rubikaUrl ?? src.rubika_url ?? ''),
    instagramUrl: String(src.instagramUrl ?? src.instagram_url ?? ''),
    officeMapConfigured: Boolean(src.officeMapConfigured ?? src.office_map_configured ?? false),
    officeLatitude: parsedLat ?? 38.0792,
    officeLongitude: parsedLng ?? 46.2887,
    updatedAt: src.updatedAt ? String(src.updatedAt) : src.updated_at ? String(src.updated_at) : undefined,
  };
}

function toAboutContactSnakePayload(patch: Partial<AboutContactConfig>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.aboutHeroBadge !== undefined) out.about_hero_badge = patch.aboutHeroBadge;
  if (patch.aboutHeroTitle !== undefined) out.about_hero_title = patch.aboutHeroTitle;
  if (patch.aboutHeroSubtitle !== undefined) out.about_hero_subtitle = patch.aboutHeroSubtitle;
  if (patch.aboutStoryTitle !== undefined) out.about_story_title = patch.aboutStoryTitle;
  if (patch.aboutStoryParagraphs !== undefined) out.about_story_paragraphs = patch.aboutStoryParagraphs;
  if (patch.aboutOfficeImageUrl !== undefined) out.about_office_image_url = patch.aboutOfficeImageUrl;
  if (patch.aboutOfficeImageLabel !== undefined) out.about_office_image_label = patch.aboutOfficeImageLabel;
  if (patch.aboutManagementTitle !== undefined) out.about_management_title = patch.aboutManagementTitle;
  if (patch.aboutOwnerRoleTitle !== undefined) out.about_owner_role_title = patch.aboutOwnerRoleTitle;
  if (patch.aboutOwnerName !== undefined) out.about_owner_name = patch.aboutOwnerName;
  if (patch.aboutOwnerImageUrl !== undefined) out.about_owner_image_url = patch.aboutOwnerImageUrl;
  if (patch.aboutOwnerMessage !== undefined) out.about_owner_message = patch.aboutOwnerMessage;
  if (patch.aboutOwnerNote !== undefined) out.about_owner_note = patch.aboutOwnerNote;
  if (patch.aboutCards !== undefined) out.about_cards = patch.aboutCards;
  if (patch.contactHeroBadge !== undefined) out.contact_hero_badge = patch.contactHeroBadge;
  if (patch.contactHeroTitle !== undefined) out.contact_hero_title = patch.contactHeroTitle;
  if (patch.contactHeroSubtitle !== undefined) out.contact_hero_subtitle = patch.contactHeroSubtitle;
  if (patch.contactInfoTitle !== undefined) out.contact_info_title = patch.contactInfoTitle;
  if (patch.contactFormTitle !== undefined) out.contact_form_title = patch.contactFormTitle;
  if (patch.contactFormSubtitle !== undefined) out.contact_form_subtitle = patch.contactFormSubtitle;
  if (patch.contactSocialTitle !== undefined) out.contact_social_title = patch.contactSocialTitle;
  if (patch.contactSocialSubtitle !== undefined) out.contact_social_subtitle = patch.contactSocialSubtitle;
  if (patch.contactMapTitle !== undefined) out.contact_map_title = patch.contactMapTitle;
  if (patch.contactMapSubtitle !== undefined) out.contact_map_subtitle = patch.contactMapSubtitle;
  if (patch.mainPhone !== undefined) out.main_phone = patch.mainPhone;
  if (patch.officePhone !== undefined) out.office_phone = patch.officePhone;
  if (patch.supportPhone !== undefined) out.support_phone = patch.supportPhone;
  if (patch.supportEmail !== undefined) out.support_email = patch.supportEmail;
  if (patch.officeAddress !== undefined) out.office_address = patch.officeAddress;
  if (patch.workingHours !== undefined) out.working_hours = patch.workingHours;
  if (patch.whatsappUrl !== undefined) out.whatsapp_url = patch.whatsappUrl;
  if (patch.telegramUrl !== undefined) out.telegram_url = patch.telegramUrl;
  if (patch.rubikaUrl !== undefined) out.rubika_url = patch.rubikaUrl;
  if (patch.instagramUrl !== undefined) out.instagram_url = patch.instagramUrl;
  if (patch.officeMapConfigured !== undefined) out.office_map_configured = patch.officeMapConfigured;
  if (patch.officeLatitude !== undefined) out.office_latitude = patch.officeLatitude;
  if (patch.officeLongitude !== undefined) out.office_longitude = patch.officeLongitude;
  return out;
}

async function syncCatalogSnapshot(overrideProps?: Property[]): Promise<void> {
  if (isRemoteBackendConfigured()) return;
  try {
    const props =
      overrideProps ?? readStorage<Property[]>(STORAGE_KEYS.properties, INITIAL_PROPERTIES);
    await sameOriginFetch('/api/v1/sync/catalog/', {
      method: 'POST',
      body: JSON.stringify({
        properties: props.map((p) => {
          const joinedFeatures = [...(p.features ?? []), ...(p.equipment ?? [])].join(' ');
          return {
            id: p.id,
            code: p.code,
            prefix: p.prefix,
            slug: p.slug || p.code,
            title: p.title,
            dealType: p.dealType,
            category: p.category,
            city: p.city,
            district: p.district,
            publicLocationLabel: p.publicLocationLabel,
            price: p.price,
            pricePerMeter: p.pricePerMeter,
            deposit: p.deposit,
            monthlyRent: p.monthlyRent,
            area: p.area ?? p.landArea,
            landArea: p.landArea,
            bedrooms: p.bedrooms,
            bathrooms: p.bathrooms,
            floor: p.floor,
            totalFloors: p.totalFloors,
            yearBuilt: p.yearBuilt,
            documentType: p.documentType,
            habitable: p.habitable,
            carAccessibleAlley: p.carAccessibleAlley,
            utilities: p.utilities,
            equipment: p.equipment,
            features: p.features,
            description: p.description,
            hasElevator: joinedFeatures.includes('آسانسور'),
            hasParking: joinedFeatures.includes('پارکینگ'),
            status: p.status,
            isFeatured: p.isFeatured,
            locationSelected: p.locationSelected !== false && Boolean(p.publicLatitude ?? p.coordinates),
            publicLatitude:
              typeof p.publicLatitude === 'number'
                ? coarsenPublicCoord(p.publicLatitude)
                : p.coordinates
                ? coarsenPublicCoord(p.coordinates.lat)
                : null,
            publicLongitude:
              typeof p.publicLongitude === 'number'
                ? coarsenPublicCoord(p.publicLongitude)
                : p.coordinates
                ? coarsenPublicCoord(p.coordinates.lng)
                : null,
            images: Array.isArray(p.images)
              ? p.images.map((img) => ({ id: img.id, url: img.url, alt: img.alt }))
              : [],
            videoUrl: p.videoUrl,
            seoTitle: p.seoTitle,
            seoDescription: p.seoDescription,
            seoKeywords: p.seoKeywords,
            ogTitle: p.ogTitle,
            ogDescription: p.ogDescription,
            ogImageUrl: p.ogImageUrl,
            canonicalUrl: p.canonicalUrl,
            schemaType: p.schemaType,
            noIndex: p.noIndex,
          };
        }),
      }),
    });
  } catch {
    // Non-blocking sync
  }
}

function normalizeExternalServiceProfile(raw: Record<string, unknown>): ExternalServiceProfile {
  return {
    id: String(raw.id ?? ''),
    serviceKey: String(raw.service_key ?? raw.serviceKey ?? ''),
    displayName: String(raw.display_name ?? raw.displayName ?? ''),
    category: String(raw.category ?? 'external_apis'),
    isManaged: Boolean(raw.is_managed ?? raw.isManaged),
    proxyEnabled: Boolean(raw.proxy_enabled ?? raw.proxyEnabled),
    autoFailoverEnabled: Boolean(raw.auto_failover_enabled ?? raw.autoFailoverEnabled ?? true),
    fallbackToDirect: Boolean(raw.fallback_to_direct ?? raw.fallbackToDirect),
    maxFailoverAttempts: Number(raw.max_failover_attempts ?? raw.maxFailoverAttempts ?? 2) || 2,
    cooldownSeconds: Number(raw.cooldown_seconds ?? raw.cooldownSeconds ?? 90) || 90,
    activeProxyId: raw.active_proxy_id
      ? String(raw.active_proxy_id)
      : raw.activeProxyId
      ? String(raw.activeProxyId)
      : null,
    activeProxyName: raw.active_proxy_name
      ? String(raw.active_proxy_name)
      : raw.activeProxyName
      ? String(raw.activeProxyName)
      : null,
    lastFailoverAt: raw.last_failover_at ? String(raw.last_failover_at) : null,
    lastHealthCheckAt: raw.last_health_check_at ? String(raw.last_health_check_at) : null,
    lastErrorMessage: String(raw.last_error_message ?? raw.lastErrorMessage ?? ''),
    extraConfig:
      raw.extra_config && typeof raw.extra_config === 'object'
        ? (raw.extra_config as Record<string, unknown>)
        : undefined,
    updatedAt: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeTelegramProxyEndpoint(raw: Record<string, unknown>): TelegramProxyEndpoint {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    protocol: String(raw.protocol ?? 'socks5h'),
    host: String(raw.host ?? ''),
    port: Number(raw.port ?? 1080) || 1080,
    usernameMasked: String(raw.username_masked ?? raw.usernameMasked ?? ''),
    hasCredentials: Boolean(raw.has_credentials ?? raw.hasCredentials),
    hasSecret: Boolean(raw.has_secret ?? raw.hasSecret),
    secretMasked: String(raw.secret_masked ?? raw.secretMasked ?? ''),
    botApiSupported:
      raw.bot_api_supported !== undefined
        ? Boolean(raw.bot_api_supported)
        : raw.botApiSupported !== undefined
        ? Boolean(raw.botApiSupported)
        : String(raw.protocol ?? 'socks5h') !== 'mtproto',
    priority: Number(raw.priority ?? 10) || 10,
    isEnabled: raw.is_enabled !== undefined ? Boolean(raw.is_enabled) : Boolean(raw.isEnabled ?? true),
    isDefault: Boolean(raw.is_default ?? raw.isDefault),
    isActive: Boolean(raw.is_active ?? raw.isActive),
    healthStatus: String(raw.health_status ?? raw.healthStatus ?? 'unknown'),
    lastLatencyMs:
      raw.last_latency_ms !== null && raw.last_latency_ms !== undefined
        ? Number(raw.last_latency_ms)
        : raw.lastLatencyMs !== null && raw.lastLatencyMs !== undefined
        ? Number(raw.lastLatencyMs)
        : null,
    lastCheckedAt: raw.last_checked_at
      ? String(raw.last_checked_at)
      : raw.lastCheckedAt
      ? String(raw.lastCheckedAt)
      : null,
    lastErrorMessage: String(raw.last_error_message ?? raw.lastErrorMessage ?? ''),
    consecutiveFailures: Number(raw.consecutive_failures ?? raw.consecutiveFailures ?? 0) || 0,
    cooldownUntil: raw.cooldown_until
      ? String(raw.cooldown_until)
      : raw.cooldownUntil
      ? String(raw.cooldownUntil)
      : null,
    inCooldown: Boolean(raw.in_cooldown ?? raw.inCooldown),
    createdAt: raw.created_at ? String(raw.created_at) : undefined,
    updatedAt: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeTelegramProxyProbe(raw: Record<string, unknown>): TelegramProxyProbeResult {
  return {
    ok: Boolean(raw.ok),
    latencyMs:
      raw.latency_ms !== null && raw.latency_ms !== undefined
        ? Number(raw.latency_ms)
        : raw.latencyMs !== null && raw.latencyMs !== undefined
        ? Number(raw.latencyMs)
        : null,
    checkedAt: String(raw.checked_at ?? raw.checkedAt ?? new Date().toISOString()),
    error: String(raw.error ?? ''),
    botUsername: raw.bot_username
      ? String(raw.bot_username)
      : raw.botUsername
      ? String(raw.botUsername)
      : undefined,
    transportMode: raw.transport_mode
      ? String(raw.transport_mode)
      : raw.transportMode
      ? String(raw.transportMode)
      : undefined,
  };
}

function normalizeExternalConnectionsOverview(
  raw: Record<string, unknown>
): ExternalConnectionsOverview {
  const tgRaw = (raw.telegram_config as Record<string, unknown> | undefined) ?? {};
  const mtRaw = (raw.mtproto_support as Record<string, unknown> | undefined) ?? {};
  const telegramConfig: TelegramProxyConfig = {
    serviceKey: String(tgRaw.service_key ?? 'telegram'),
    proxyEnabled: Boolean(tgRaw.proxy_enabled),
    autoFailoverEnabled: Boolean(tgRaw.auto_failover_enabled ?? true),
    fallbackToDirect: Boolean(tgRaw.fallback_to_direct),
    maxFailoverAttempts: Number(tgRaw.max_failover_attempts ?? 2) || 2,
    cooldownSeconds: Number(tgRaw.cooldown_seconds ?? 90) || 90,
    activeProxyId: tgRaw.active_proxy_id ? String(tgRaw.active_proxy_id) : null,
    activeProxyName: tgRaw.active_proxy_name ? String(tgRaw.active_proxy_name) : null,
    lastFailoverAt: tgRaw.last_failover_at ? String(tgRaw.last_failover_at) : null,
    lastHealthCheckAt: tgRaw.last_health_check_at ? String(tgRaw.last_health_check_at) : null,
    lastErrorMessage: String(tgRaw.last_error_message ?? ''),
    effectiveMode: String(tgRaw.effective_mode ?? 'direct'),
    allowLocalhostEnv: Boolean(tgRaw.allow_localhost_env),
    envProxyConfigured: Boolean(tgRaw.env_proxy_configured),
    standbyEligibleCount: Number(tgRaw.standby_eligible_count ?? 0) || 0,
  };

  const protocols: ProxyProtocolCapability[] = Array.isArray(raw.protocols)
    ? (raw.protocols as Array<Record<string, unknown>>).map((p) => ({
        id: String(p.id ?? ''),
        label: String(p.label ?? ''),
        supported: Boolean(p.supported),
        defaultPort: Number(p.default_port ?? p.defaultPort ?? 1080) || 1080,
        notes: String(p.notes ?? ''),
      }))
    : [];

  const mtprotoSupport: MtprotoSupportInfo = {
    supported: Boolean(mtRaw.supported),
    title: String(mtRaw.title ?? 'وضعیت پشتیبانی MTProto Proxy در Telegram Bot API'),
    explanation: String(
      mtRaw.explanation ??
        'ربات تلگرام از طریق Telegram Bot API روی HTTPS کار می کند و برای آن باید از SOCKS5h/SOCKS5 یا HTTP/HTTPS Proxy استفاده شود.'
    ),
    recommendedProtocols: Array.isArray(mtRaw.recommended_protocols)
      ? mtRaw.recommended_protocols.map((x) => String(x))
      : ['socks5h', 'socks5', 'https', 'http'],
  };

  const recentEvents: ExternalConnectionEvent[] = Array.isArray(raw.recent_events)
    ? (raw.recent_events as Array<Record<string, unknown>>).map((ev, idx) => ({
        id: String(ev.id ?? `ev-${idx}`),
        level: String(ev.level ?? 'info'),
        actorLabel: String(ev.actor_label ?? ev.actorLabel ?? 'system'),
        action: String(ev.action ?? ''),
        details: String(ev.details ?? ''),
        createdAt: String(ev.created_at ?? ev.createdAt ?? new Date().toISOString()),
      }))
    : [];

  return {
    services: Array.isArray(raw.services)
      ? (raw.services as Array<Record<string, unknown>>).map(normalizeExternalServiceProfile)
      : [],
    telegramConfig,
    telegramProxies: Array.isArray(raw.telegram_proxies)
      ? (raw.telegram_proxies as Array<Record<string, unknown>>).map(normalizeTelegramProxyEndpoint)
      : [],
    protocols,
    mtprotoSupport,
    recentEvents,
  };
}

function normalizeAnnouncementMessage(raw: Record<string, unknown>): AnnouncementMessage {
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    body: String(raw.body ?? ''),
    messageType: String(raw.message_type ?? raw.messageType ?? 'announcement') as AnnouncementType,
    displayMode: String(raw.display_mode ?? raw.displayMode ?? 'inline_card') as AnnouncementDisplayMode,
    appearanceTheme: String(
      raw.appearance_theme ?? raw.appearanceTheme ?? 'auto'
    ) as AnnouncementAppearanceTheme,
    ctaLabel: String(raw.cta_label ?? raw.ctaLabel ?? ''),
    ctaUrl: String(raw.cta_url ?? raw.ctaUrl ?? ''),
    isActive: Boolean(raw.is_active ?? raw.isActive ?? true),
    startsAt: raw.starts_at ? String(raw.starts_at) : raw.startsAt ? String(raw.startsAt) : null,
    endsAt: raw.ends_at ? String(raw.ends_at) : raw.endsAt ? String(raw.endsAt) : null,
    priority: Number(raw.priority ?? 10) || 10,
    targetPages: Array.isArray(raw.target_pages ?? raw.targetPages)
      ? ((raw.target_pages ?? raw.targetPages) as unknown[]).map((p) => String(p))
      : ['all_public'],
    audience: String(raw.audience ?? 'all') as AnnouncementAudience,
    behaviorMode: String(
      raw.behavior_mode ?? raw.behaviorMode ?? 'dismiss_forever'
    ) as AnnouncementBehaviorMode,
    dismissible: Boolean(raw.dismissible ?? true),
    version: Number(raw.version ?? 1) || 1,
    viewCount: Number(raw.view_count ?? raw.viewCount ?? 0) || 0,
    dismissCount: Number(raw.dismiss_count ?? raw.dismissCount ?? 0) || 0,
    publishStatus: String(
      raw.publish_status ?? raw.publishStatus ?? 'active'
    ) as AnnouncementPublishStatus,
    createdByLabel: String(raw.created_by_label ?? raw.createdByLabel ?? 'system'),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? new Date().toISOString()),
  };
}

function normalizeAnnouncementCatalog(raw: Record<string, unknown>): AnnouncementCatalog {
  const mapList = (v: unknown) =>
    Array.isArray(v)
      ? (v as Array<Record<string, unknown>>).map((i) => ({
          key: String(i.key ?? ''),
          label: String(i.label ?? ''),
        }))
      : [];
  const rawPages = raw.target_pages ?? raw.targetPages;
  const targetPages = Array.isArray(rawPages)
    ? (rawPages as Array<Record<string, unknown>>).map((p) => ({
        key: String(p.key ?? ''),
        label: String(p.label ?? ''),
        scope: (p.scope === 'admin' ? 'admin' : 'public') as 'public' | 'admin',
      }))
    : [];
  return {
    messageTypes: mapList(raw.message_types ?? raw.messageTypes),
    displayModes: mapList(raw.display_modes ?? raw.displayModes),
    appearanceThemes: mapList(raw.appearance_themes ?? raw.appearanceThemes),
    audiences: mapList(raw.audiences),
    behaviors: mapList(raw.behaviors),
    targetPages,
  };
}

function toAnnouncementSnakePayload(payload: Partial<AnnouncementWritePayload>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (payload.title !== undefined) out.title = payload.title;
  if (payload.body !== undefined) out.body = payload.body;
  if (payload.messageType !== undefined) out.message_type = payload.messageType;
  if (payload.displayMode !== undefined) out.display_mode = payload.displayMode;
  if (payload.appearanceTheme !== undefined) out.appearance_theme = payload.appearanceTheme;
  if (payload.ctaLabel !== undefined) out.cta_label = payload.ctaLabel;
  if (payload.ctaUrl !== undefined) out.cta_url = payload.ctaUrl;
  if (payload.isActive !== undefined) out.is_active = payload.isActive;
  if (payload.startsAt !== undefined) out.starts_at = payload.startsAt;
  if (payload.endsAt !== undefined) out.ends_at = payload.endsAt;
  if (payload.priority !== undefined) out.priority = payload.priority;
  if (payload.targetPages !== undefined) out.target_pages = payload.targetPages;
  if (payload.audience !== undefined) out.audience = payload.audience;
  if (payload.behaviorMode !== undefined) out.behavior_mode = payload.behaviorMode;
  if (payload.dismissible !== undefined) out.dismissible = payload.dismissible;
  return out;
}

function normalizeUiVisibilityRule(raw: Record<string, unknown>): UiVisibilityRule {
  const desktopVisible = Boolean(raw.desktop_visible ?? raw.desktopVisible ?? true);
  const mobileVisible = Boolean(raw.mobile_visible ?? raw.mobileVisible ?? true);
  return {
    id: String(raw.id ?? ''),
    sectionKey: String(raw.section_key ?? raw.sectionKey ?? ''),
    title: String(raw.title ?? ''),
    category: String(raw.category ?? 'nav_menu') as UiVisibilityCategory,
    locationLabel: String(raw.location_label ?? raw.locationLabel ?? ''),
    parentKey: String(raw.parent_key ?? raw.parentKey ?? ''),
    routePath: String(raw.route_path ?? raw.routePath ?? ''),
    description: String(raw.description ?? ''),
    desktopVisible,
    mobileVisible,
    defaultDesktopVisible: Boolean(raw.default_desktop_visible ?? raw.defaultDesktopVisible ?? true),
    defaultMobileVisible: Boolean(raw.default_mobile_visible ?? raw.defaultMobileVisible ?? true),
    effectiveDesktopVisible: Boolean(
      raw.effective_desktop_visible ?? raw.effectiveDesktopVisible ?? desktopVisible
    ),
    effectiveMobileVisible: Boolean(
      raw.effective_mobile_visible ?? raw.effectiveMobileVisible ?? mobileVisible
    ),
    isProtectedForPrimaryAdmin: Boolean(
      raw.is_protected_for_primary_admin ?? raw.isProtectedForPrimaryAdmin
    ),
    sortOrder: Number(raw.sort_order ?? raw.sortOrder ?? 100) || 100,
    updatedByLabel: String(raw.updated_by_label ?? raw.updatedByLabel ?? 'system'),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? new Date().toISOString()),
  };
}



