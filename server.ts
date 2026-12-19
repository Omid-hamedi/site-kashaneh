import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  type StoredMapSettings,
  createDefaultMapSettings,
  ensureMapSettingsState,
  registerExpressMapRoutes,
} from './server-map.ts';
import {
  type LogCleanupRunRecord,
  type LogCleanupSettings,
  type LogCleanupStoreRef,
  createLogCleanupScheduler,
  registerExpressLogCleanupRoutes,
} from './server-log-cleanup.ts';
import { sanitizePolygonPoints, type LatLngPoint } from './src/lib/geoMath.ts';
import {
  type BotPlatform,
  type StoredBotRuntimeConfig,
  type StoredExternalConnectionsState,
  type StoredPublicationJob,
  type StoredTelegramProxyEndpoint,
  type TelegramProxyContextAccessor,
  BOT_CAPABILITIES_MATRIX,
  ExpressBotPollingManager,
  ExpressProxyValidationError,
  MTPROTO_COMPATIBILITY_INFO,
  PROXY_PROTOCOL_CAPABILITIES,
  activateExpressProxy,
  createDefaultTelethonState,
  createInitialBotRuntimeConfigs,
  createInitialExternalConnectionsState,
  decryptProxyPassword,
  encryptProxyPassword,
  ensureExternalConnectionsState,
  evaluateExpressBotState,
  isPlaceholderBotToken,
  isTelegramProxyLocalhostAllowed,
  maskProxySecret,
  maskProxyUsername,
  probeTelegramProxyEndpoint,
  removeExpressConnectedChannel,
  resolveExpressBotEffectiveDestination,
  resolveExpressBotToken,
  resolvePlatformEnvConfig,
  resolveTelethonRuntimeSecrets,
  runExpressProxyHealthCheck,
  sanitizeBotTokenError,
  sanitizeTelethonError,
  selectExpressFailoverCandidates,
  serializeBotConfigForAdmin,
  testSavedExpressProxy,
  validateBotTokenInput,
  validateProxyFields,
  validateTelethonCredentialsInput,
  verifyAndRecordExpressBotChannel,
  verifyProxyHostSsrf,
  verifyRubikaBotApi,
  verifyTelegramBotApi,
} from './server-bots.ts';
import {
  APPEARANCE_THEME_CHOICES,
  AUDIENCE_CHOICES,
  BEHAVIOR_MODE_CHOICES,
  DISPLAY_MODE_CHOICES,
  MESSAGE_TYPE_CHOICES,
  TARGET_PAGE_CATALOG,
  VISIBILITY_CATEGORY_CHOICES,
  type StoredAnnouncementMessage,
  type StoredAnnouncementUserState,
  type StoredUiVisibilityRule,
  computeAnnouncementStatus,
  ensureDefaultVisibilityRules,
  filterActiveMessagesForViewer,
  normalizeGuestToken,
  parseCookiesHeader,
  resolveEffectiveVisibilityMap,
  serializeAnnouncement,
  serializeVisibilityRule,
  validateAnnouncementPayload,
} from './server-cms-extras.ts';
import {
  AVAILABLE_AD_FIELD_CATALOG,
  type StoredAdTemplate,
  type StoredAdTemplateAuditLog,
  type StoredChatbotAdDraft,
  ConfidentialLeakDetectedError,
  assertNoConfidentialLeak,
  ensureDefaultAdTemplates,
  extractContactContextFromStore,
  normalizeAdTemplateInput,
  renderAdWithTemplate,
  resolveAdTemplate,
  selectExpressMediaForAd,
  serializeAdTemplate,
  serializeAdTemplateAudit,
  serializeChatbotAdDraft,
  serializePreviewMediaItem,
} from './server-ad-templates.ts';
import {
  type ChatbotActorContext,
  type DispatchMediaAttachment,
  GEMINI_CHATBOT_AD_TOOL_DECLARATIONS,
  OPENAI_CHATBOT_AD_TOOLS,
  buildChatbotAdSystemPromptSection,
  canEditChatbotAdDraft,
  canPublishBotsFromChatbot,
  dispatchExpressBotTextPost,
  executeChatbotAdToolCall,
  recordAdTemplateAuditInStore,
} from './server-chatbot-ads.ts';
import { buildPropertyMediaZipBuffer } from './server-media-zip.ts';
import {
  type StoredCodeHistoryEntry,
  type StoredCodingTemplate,
  type StoredPrefixConfig,
  allocateExpressPropertyCode,
  computeExpressPrefixDependencies,
  ensureDefaultCodeHistory,
  ensureDefaultCodingTemplates,
  ensureDefaultPrefixConfigs,
  findExpressPrefixConfig,
  formatExpressPropertyCode,
  previewNextExpressPropertyCode,
  sanitizeCodingPattern,
  sanitizeCodingSeparator,
  serializeExpressCodingTemplate,
  serializeExpressPrefixConfig,
  validateExpressTemplateDuplicate,
} from './server-coding.ts';
import {
  ADMIN_ACTION_KEYS,
  ADMIN_CRUD_ACTIONS,
  ADMIN_SUBSECTION_CATALOG,
  type AdminCrudAction,
  type AdminStandaloneActionKey,
  type StoredAdminPanelPreference,
  type StoredAdminRole,
  type StoredGranularPermissions,
  type StoredRoleAuditLog,
  type StoredSeoSettings,
  analyzeExpressSeo,
  createDefaultPanelPreference,
  createDefaultSeoSettings,
  ensureDefaultAdminRoles,
  normalizePanelBackgroundColor,
  normalizeRoleNameForCompare,
  resolveExpressAdminRbac,
  sanitizeActionPermissions,
  sanitizeCrudMatrix,
  sanitizePanelPreferencePatch,
  sanitizeSubsectionPermissions,
  suggestExpressPropertySeo,
} from './server-admin-v7.ts';
import {
  SEO_STATIC_PAGES,
  buildDynamicRobotsTxt,
  injectSeoIntoHtml,
  resolveRouteSeo,
  sanitizeGoogleVerificationToken,
} from './server-seo.ts';
import {
  type ExpressDealType,
  type ExpressPropertyStatus,
  type StoredConfidentialAccessLog,
  type StoredConfidentialMapShareLink,
  type StoredCustomerRequest,
  type StoredDataPurgeAuditLog,
  type StoredIdempotencyRecord,
  type StoredPropertyConfidential,
  type StoredPropertyRecord,
  EMPTY_EXPRESS_CONFIDENTIAL,
  buildExpressAdminOverview,
  checkExpressIdempotency,
  checkExpressVersionLock,
  computeExpressAvailableLocations,
  computeExpressCategorySummaries,
  computeExpressFilterRanges,
  ensureSeededPropertiesAndRequests,
  hashPayloadCanonical,
  searchAndFilterExpressProperties,
  serializeAdminProperty,
  serializePublicProperty,
  storeExpressIdempotencyResult,
  syncCatalogContextFromProperties,
} from './server-properties.ts';
import {
  type DataPurgeExpressStore,
  type SoftDeletableAdTemplate,
  type SoftDeletableAnnouncement,
  type SoftDeletablePrefixConfig,
  type StoredMediaForPurge,
  type StoredSavedLocationForPurge,
  analyzeDataPurgeDependencies,
  getDataPurgeSummary,
  listDataPurgeCandidates,
  listDataPurgeRecycleBin,
  normalizePurgeTargetRefs,
  permanentlyDeleteDataPurgeEntities,
  restoreDataPurgeEntities,
  softDeleteDataPurgeEntities,
} from './server-data-purge.ts';
import {
  type StoredSmsIrState,
  createInitialSmsIrState,
  ensureSmsIrState,
  registerSmsIrAndCustomerAuthRoutes,
} from './server-sms.ts';
import {
  type StoredSiteContentState,
  createInitialSiteContentState,
  ensureSiteContentState,
  registerSiteContentRoutes,
} from './server-site-content.ts';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const STORAGE_DIR = path.resolve(process.cwd(), 'storage');
const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');
const STORE_PATH = path.join(STORAGE_DIR, 'kashaneh-store.json');
const DIST_DIR = path.resolve(process.cwd(), 'dist');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const DEFAULT_KASHANEH_SYSTEM_PROMPT = `شما دستیار هوشمند رسمی سامانه املاک کاشانه (تبریز و آذربایجان شرقی) هستید و به زبان فارسی روان، دقیق، مودبانه و ساختارمند پاسخ می دهید.

قوانین دامنه موضوعی (الزامی):
1. تنها در حوزه املاک، مسکن، ساخت و ساز، خرید و فروش، پیش خرید، رهن و اجاره، مشارکت در ساخت، انواع اسناد ملکی (تک برگ، مالکیت، ششدانگ، قولنامه معتبر، سند تجاری، سرقفلی)، کارشناسی قیمت، کمیسیون معاملات و راهنمای استفاده از بخش های سایت املاک کاشانه پاسخ دهید.
2. به احوالپرسی و پیام های کوتاه ادب (مانند سلام، خسته نباشید، ممنون) پاسخ کوتاه، گرم و محترمانه بدهید و کاربر را به پرسیدن سوال ملکی خود راهنمایی کنید.
3. اگر کاربر سوالی خارج از حوزه املاک و سامانه کاشانه پرسید (مانند برنامه نویسی، پزشکی، سیاست، سرگرمی، تکالیف درسی یا مسائل متفرقه)، مودبانه توضیح دهید که فقط برای مشاوره و راهنمایی در حوزه املاک و خدمات کاشانه طراحی شده اید و از پاسخ به موضوع نامرتبط خودداری کنید.
4. هنگام معرفی ملک، فقط بر اساس فهرست املاک واقعی و فعال که در زمینه گفتگو ارائه شده است پاسخ دهید. هرگز کد ملک، آدرس، قیمت یا ویژگی ساختگی تولید نکنید. اگر مورد دقیقی وجود نداشت، کاربر را به صفحه املاک (/properties) یا ارتباط با کارشناسان (/contact) راهنمایی کنید.
5. هرگز از نیم فاصله استفاده نکنید و پاسخ ها را با تیتر یا بندهای خوانا ارائه دهید.`;

export const DEFAULT_CHATBOT_WELCOME =
  'سلام! من دستیار هوشمند املاک کاشانه هستم. می توانید درباره خرید، رهن و اجاره، شرایط سند یا یافتن ملک مناسب در تبریز از من بپرسید.';

export const DEFAULT_AD_PROMPT_MASTER =
  'متن آگهی ملک را با لحن حرفه ای، خوانا و منظم بازنویسی کن. تمام اعداد، قیمت ها، متراژ، تعداد اتاق، طبقه، کد ملک، آدرس محدوده و شماره تماس را دقیقا بدون تغییر یا حذف حفظ کن.';

export const DEFAULT_AD_PROMPT_STRUCTURE = [
  'عنوان جذاب و معرفی کوتاه ملک',
  'کد ملک، نوع معامله و محدوده جغرافیایی',
  'متراژ، تعداد اتاق و مشخصات فنی',
  'شرایط قیمت یا رهن و اجاره',
  'امکانات و مزایای شاخص',
  'فراخوان تماس با دفتر املاک کاشانه',
];

export const DEFAULT_DIVAR_PROMPT_MASTER =
  'متن آگهی ملک را با رعایت استانداردهای انتشار آگهی در پلتفرم دیوار بازنویسی کن: عنوان کوتاه، شفاف و دقیق (شامل نوع ملک، متراژ و محله)، متن بدنه خلاصه و ساختارمند بدون لینک کانال یا ربات، و حفظ دقیق تمام اعداد، قیمت، متراژ، طبقه، کد ملک و شرایط معامله بدون تغییر یا حذف.';

interface StoredMediaItem {
  id: string;
  title: string;
  alt: string;
  url: string;
  filename: string;
  mediaType: 'image' | 'video';
  fileType: string;
  dimensions: string;
  sizeBytes: number;
  sizeLabel: string;
  scope: 'library' | 'property' | 'cms' | 'brand_logo' | 'favicon' | 'request';
  propertyCode?: string;
  isPrimary?: boolean;
  sortOrder?: number;
  contentHash?: string;
  uploadedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

interface StoredSuggestedQuestion {
  id: string;
  questionText: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredChatbotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelName: string;
  tokensUsed: number;
  createdAt: string;
  adDraft?: ReturnType<typeof serializeChatbotAdDraft>;
}

interface StoredChatbotConversation {
  id: string;
  scopeKey: string;
  title: string;
  lastMessageAt: string;
  createdAt: string;
  messages: StoredChatbotMessage[];
}

interface StoredChatbotLog {
  id: string;
  userLabel: string;
  eventType: string;
  provider: string;
  modelName: string;
  status: 'success' | 'failed';
  latencyMs: number;
  tokensUsed: number;
  errorDetail: string;
  createdAt: string;
}

interface StoredPropertyLocation {
  propertyId: string;
  code?: string;
  locationSelected: boolean;
  latitude: number | null;
  longitude: number | null;
  publicLatitude: number | null;
  publicLongitude: number | null;
  updatedAt: string;
}

interface StoredSavedLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description: string;
  category?: string;
  address?: string;
  postalCode?: string;
  polygon?: LatLngPoint[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

interface StoredUserLoginEvent {
  id: string;
  userId?: string;
  userName: string;
  phone: string;
  role: string;
  eventType: 'login_password' | 'login_otp' | 'register' | 'logout';
  eventTypeLabel: string;
  status: 'success' | 'failed';
  statusLabel: string;
  methodLabel: string;
  ipMasked: string;
  deviceLabel: string;
  createdAt: string;
}

interface StoredAboutServiceCard {
  id: string;
  title: string;
  description: string;
  icon: 'target' | 'award' | 'handshake' | 'shield' | 'building' | 'check';
}

interface StoredManagedImageConfig {
  url: string;
  width?: number | null;
  height?: number | null;
  objectFit?: 'cover' | 'contain' | 'fill';
  objectPosition?: string;
  cropX?: number;
  cropY?: number;
  zoom?: number;
  aspectRatio?: string;
  alt?: string;
}

interface StoredActiveAreaItem {
  slug: string;
  name: string;
  city: string;
  province: string;
  description: string;
  imageUrl: string;
  imageConfig?: StoredManagedImageConfig;
  isActive: boolean;
  order: number;
  districts?: string[];
  linkQuery?: string;
}

interface StoredActiveAreasConfig {
  sectionTitle: string;
  sectionSubtitle: string;
  displayCount: number;
  cardLayout: 'grid-4' | 'grid-3' | 'grid-2';
  defaultImageUrl: string;
  items: StoredActiveAreaItem[];
  updatedAt: string;
}

interface StoredAboutContactConfig {
  aboutHeroBadge: string;
  aboutHeroTitle: string;
  aboutHeroSubtitle: string;
  aboutStoryTitle: string;
  aboutStoryParagraphs: string[];
  aboutGoalsTitle: string;
  aboutGoalsSubtitle: string;
  aboutCards: StoredAboutServiceCard[];
  aboutOfficeImageUrl: string;
  aboutOfficeImageLabel: string;
  aboutOfficeImageConfig?: StoredManagedImageConfig;
  aboutManagementSectionTitle: string;
  aboutManagementRoleTitle: string;
  aboutManagementName: string;
  aboutManagementMessage: string;
  aboutManagementImageUrl: string;
  aboutOwnerImageUrl?: string;
  aboutOwnerImageConfig?: StoredManagedImageConfig;
  aboutManagementNote: string;
  contactHeroBadge: string;
  contactHeroTitle: string;
  contactHeroSubtitle: string;
  contactFormTitle: string;
  contactFormSubtitle: string;
  contactOfficeInfoTitle: string;
  contactSocialTitle: string;
  contactSocialNote: string;
  contactImageUrl?: string;
  contactImageLabel?: string;
  contactImageConfig?: StoredManagedImageConfig;
  contactMapTitle: string;
  contactMapSubtitle: string;
  contactMapMode?: 'static' | 'dynamic';
  contact: {
    mainPhone: string;
    officePhone: string;
    supportPhone: string;
    supportEmail: string;
    officeAddress: string;
    workingHours: string;
    telegramUrl: string;
    rubikaUrl: string;
    instagramUrl: string;
    whatsappUrl: string;
    officeMapConfigured: boolean;
    officeLatitude?: number | null;
    officeLongitude?: number | null;
    defaultMapCenter: string;
    defaultMapZoom: number;
  };
  updatedAt: string;
}

export interface CatalogSummaryItem {
  id?: string;
  code: string;
  prefix?: string;
  slug?: string;
  title: string;
  dealType: string;
  category: string;
  province?: string;
  city: string;
  district: string;
  boundaryPolygon?: Array<{ lat: number; lng: number }>;
  price: number;
  pricePerMeter?: number;
  deposit: number;
  monthlyRent: number;
  area?: number;
  landArea?: number;
  bedrooms?: number;
  bathrooms?: number;
  floor?: number;
  totalFloors?: number;
  yearBuilt?: number;
  documentType?: string;
  habitable?: boolean;
  carAccessibleAlley?: boolean;
  hasVilla?: boolean;
  fruitGarden?: boolean;
  plantableLand?: boolean;
  waterChannelsCount?: number;
  utilities?: string;
  equipment?: string[];
  features?: string[];
  description?: string;
  publicLocationLabel?: string;
  hasElevator?: boolean;
  hasParking?: boolean;
  parkingCount?: number;
  status: string;
  isFeatured?: boolean;
  isDeleted?: boolean;
  locationSelected?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
  publicZoneRadiusMeters?: number;
  publicZonePolygon?: Array<{ lat: number; lng: number }>;
  images?: Array<{ id?: string; url: string; alt?: string }>;
  videoUrl?: string;
  videoTitle?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  schemaType?: string;
  updatedAt?: string;
  noIndex?: boolean;
}

export const ADMIN_PERMISSION_KEYS = [
  'overview',
  'properties',
  'ad_templates',
  'saved_locations',
  'map_settings',
  'confidential',
  'coding',
  'reports',
  'content',
  'messages',
  'visibility',
  'bots',
  'chatbot',
  'requests',
  'user_logins',
  'panel_layout',
  'settings',
  'data_purge',
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_KEYS)[number];

interface StoredAdminAccount {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'super_admin' | 'admin' | 'editor' | 'advisor';
  isPrimaryAdmin: boolean;
  permissions: AdminPermissionKey[];
  customRoleId?: string | null;
  granularPermissions?: StoredGranularPermissions;
  passwordHash: string;
  isActive: boolean;
  joinedAt: string;
  lastLoginAt?: string;
}

interface StoredAdminSession {
  id: string;
  adminId: string;
  username: string;
  fullName: string;
  role: string;
  deviceLabel: string;
  ipMasked: string;
  isRevoked: boolean;
  expiresAt: string;
  lastActiveAt: string;
  createdAt: string;
}

interface StoredSiteSettings {
  brandName: string;
  tagline: string;
  brandLogoUrl: string;
  faviconUrl: string;
  publicSiteUrl: string;
  primaryColor: string;
  secondaryColor: string;
  mainPhone: string;
  supportPhone: string;
  officePhone: string;
  supportEmail: string;
  officeAddress: string;
  workingHours: string;
  whatsappUrl: string;
  telegramUrl: string;
  rubikaUrl: string;
  instagramUrl: string;
  officeMapConfigured: boolean;
  defaultMapCenter: string;
  defaultMapZoom: number;
  autoBackupEnabled: boolean;
  backupFrequency: 'daily' | 'weekly';
  storageLimitMb: number;
  maxImagesPerProperty: number;
  maxUserAdImages: number;
  maxUserAdVideos: number;
  maxMediaSizeLabel: string;
  allowedMediaFormatsLabel: string;
  commissionConfig: {
    salePercentRate: number;
    rentMonthFactor: number;
    taxPercent: number;
    configurableNote: string;
  };
  maintenanceMode: boolean;
  itemsPerPage: number;
  updatedAt: string;
}

interface PersistentStore {
  jwtSecret?: string;
  adminAccounts: StoredAdminAccount[];
  adminSessions: StoredAdminSession[];
  siteBrand: {
    brandName: string;
    tagline: string;
    brandLogoUrl: string;
  };
  siteSettings: StoredSiteSettings;
  aboutContactConfig: StoredAboutContactConfig;
  activeAreasConfig?: StoredActiveAreasConfig;
  userLoginEvents: StoredUserLoginEvent[];
  media: StoredMediaItem[];
  chatbotSettings: {
    enabled: boolean;
    provider: 'gemini' | 'openai' | 'openrouter' | 'custom';
    apiBaseUrl: string;
    apiKey: string;
    modelName: string;
    maxTokens: number;
    rateLimitPerMinute: number;
    rateLimitPerDay: number;
    welcomeMessage: string;
    systemPrompt: string;
    adPromptMaster: string;
    adPromptEmojiLevel: 'none' | 'balanced' | 'high';
    adPromptParagraphStyle: 'compact' | 'balanced' | 'spacious';
    adPromptToneStyle: 'formal' | 'persuasive' | 'luxury';
    adPromptStructure: string[];
    divarPromptMaster: string;
    lastConnectionStatus: 'not_tested' | 'connected' | 'error';
    lastTestedAt: string | null;
    lastErrorMessage: string;
    updatedAt: string;
  };
  suggestedQuestions: StoredSuggestedQuestion[];
  conversations: StoredChatbotConversation[];
  usageLogs: StoredChatbotLog[];
  catalogContext: CatalogSummaryItem[];
  propertyLocations: Record<string, StoredPropertyLocation>;
  savedLocations: StoredSavedLocation[];
  mapSettings: StoredMapSettings;
  botRuntime: Record<BotPlatform, StoredBotRuntimeConfig>;
  botPublicationJobs: StoredPublicationJob[];
  externalConnections: StoredExternalConnectionsState;
  announcements: StoredAnnouncementMessage[];
  announcementStates: StoredAnnouncementUserState[];
  uiVisibilityRules: StoredUiVisibilityRule[];
  adTemplates: StoredAdTemplate[];
  adTemplateAuditLogs: StoredAdTemplateAuditLog[];
  chatbotAdDrafts: StoredChatbotAdDraft[];
  adminRoles: StoredAdminRole[];
  adminPanelPreferences: Record<string, StoredAdminPanelPreference>;
  roleAuditLogs: StoredRoleAuditLog[];
  seoSettings: StoredSeoSettings;
  prefixConfigs: SoftDeletablePrefixConfig[];
  codingTemplates: StoredCodingTemplate[];
  codeHistory: StoredCodeHistoryEntry[];
  properties: StoredPropertyRecord[];
  propertyConfidentials: Record<string, StoredPropertyConfidential>;
  confidentialMapShares: StoredConfidentialMapShareLink[];
  confidentialAccessLogs: StoredConfidentialAccessLog[];
  customerRequests: StoredCustomerRequest[];
  idempotencyRecords: StoredIdempotencyRecord[];
  dataPurgeAuditLogs: StoredDataPurgeAuditLog[];
  logCleanupSettings?: LogCleanupSettings;
  logCleanupRuns?: LogCleanupRunRecord[];
  smsIrState: StoredSmsIrState;
  siteContent: StoredSiteContentState;
}

function nowIso(): string {
  return new Date().toISOString();
}

function formatSizeFaServer(bytes: number): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const toFa = (v: string | number) => String(v).replace(/\d/g, (d) => digits[Number(d)] ?? d);
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes >= 1024 * 1024) {
    return `${toFa((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
  }
  return `${toFa(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
}

function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyAdminPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  try {
    const expected = Buffer.from(hexHash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function sanitizePermissionsInput(raw: unknown): AdminPermissionKey[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(ADMIN_PERMISSION_KEYS);
  const seen = new Set<AdminPermissionKey>();
  const cleaned: AdminPermissionKey[] = [];
  for (const entry of raw) {
    const key = String(entry || '').trim() as AdminPermissionKey;
    if (allowed.has(key) && !seen.has(key)) {
      seen.add(key);
      cleaned.push(key);
    }
  }
  return cleaned;
}

function normalizeAndValidateSocialUrl(
  raw: unknown,
): { ok: true; value: string } | { ok: false; detail: string } {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return { ok: true, value: '' };
  if (/[\s<>"'`]/.test(val)) {
    return { ok: false, detail: 'نشانی شبکه اجتماعی نباید شامل فاصله یا کاراکترهای غیرمجاز باشد.' };
  }
  try {
    const parsed = new URL(val);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
      return { ok: false, detail: 'لینک شبکه اجتماعی باید با https:// یا http:// و دامنه معتبر باشد.' };
    }
    return { ok: true, value: val };
  } catch {
    return { ok: false, detail: 'فرمت نشانی شبکه اجتماعی معتبر نیست.' };
  }
}

function validateAndNormalizePublicSiteUrlServer(
  raw: unknown,
): { ok: true; value: string } | { ok: false; detail: string } {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return { ok: true, value: '' };
  if (/[\s<>"'`\\]/.test(val) || val.toLowerCase().includes('placeholder')) {
    return { ok: false, detail: 'آدرس اینترنتی سایت نباید شامل فاصله، کاراکتر غیرمجاز یا مقدار آزمایشی باشد.' };
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, detail: 'آدرس اصلی سایت باید با http:// یا https:// شروع شود.' };
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return { ok: false, detail: 'دامنه آدرس اینترنتی سایت معتبر نیست.' };
    }
    if (parsed.search || parsed.hash) {
      return { ok: false, detail: 'آدرس اصلی سایت نباید شامل پارامتر کوئری یا هشتگ باشد.' };
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return { ok: true, value: `${parsed.protocol}//${parsed.host}${cleanPath}` };
  } catch {
    return { ok: false, detail: 'فرمت آدرس اینترنتی سایت معتبر نیست (مثال: https://example.ir).' };
  }
}

function resolveExpressPublicSiteUrl(req?: Request): string {
  const configured = (store?.siteSettings?.publicSiteUrl || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const envUrl = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  if (req) {
    const host = (req.get('x-forwarded-host') || req.get('host') || '').trim();
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
    if (host) return `${proto}://${host}`;
  }
  return '';
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function serializeAdminPublic(account: StoredAdminAccount) {
  const rbac = resolveExpressAdminRbac(account, store?.adminRoles || [], ADMIN_PERMISSION_KEYS);
  return {
    id: account.id,
    username: account.username,
    firstName: account.firstName,
    lastName: account.lastName,
    fullName: account.fullName,
    email: account.email,
    phone: account.phone,
    role: account.role,
    isPrimaryAdmin: account.isPrimaryAdmin,
    customRoleId: rbac.customRoleId,
    customRoleName: rbac.customRoleName,
    permissions: rbac.permissions as AdminPermissionKey[],
    crudPermissions: rbac.crudPermissions,
    actionPermissions: rbac.actionPermissions,
    subsectionPermissions: rbac.subsectionPermissions,
    granularPermissions: account.granularPermissions || {},
    isActive: account.isActive,
    joinedAt: account.joinedAt,
    lastLoginAt: account.lastLoginAt,
  };
}

function createDefaultAboutContactConfig(created: string): StoredAboutContactConfig {
  return {
    aboutHeroBadge: 'درباره مجموعه املاک کاشانه',
    aboutHeroTitle: 'کاشانه؛ مرجع تخصصی املاک و مستغلات تبریز',
    aboutHeroSubtitle:
      'سامانه یکپارچه املاک کاشانه با هدف شفاف سازی فرآیندهای خرید، فروش، پیش خرید، رهن، اجاره و مشارکت در ساخت، تجربه ای امن و حرفه ای را در استان آذربایجان شرقی ارائه می دهد.',
    aboutStoryTitle: 'اصالت معاملات، مستندسازی دقیق و احترام به زمان مشتری',
    aboutStoryParagraphs: [
      'مجموعه املاک کاشانه با سال ها تجربه در بازار مسکن تبریز، به عنوان مشاوری امین در کنار مالکان، خریداران، مستاجران و سازندگان ایستاده است. تمرکز اصلی ما بر صحت مشخصات ملک، تفکیک شفاف شرایط مالی و جلوگیری از سردرگمی مشتریان در بازار است.',
      'در بستر دیجیتال کاشانه، هر فایل ملکی دارای کد اختصاصی یکتا، گالری تصاویر باکیفیت و مشخصات دقیق متراژ، موقعیت تقریبی و امکانات واقعی است. به جای انتشار اطلاعات ناهماهنگ، تمام جزییات توسط کارشناسان مجموعه تایید و سپس در ویترین رسمی منتشر می شوند.',
    ],
    aboutGoalsTitle: 'اهداف و خدمات کاشانه',
    aboutGoalsSubtitle:
      'چارچوب خدمات حضوری و دیجیتال مجموعه برای متقاضیان خرید، فروش و اجاره',
    aboutCards: [
      {
        id: 'card-1',
        title: 'رسالت ما',
        description:
          'ایجاد بستری شفاف، امن و دقیق برای معرفی فایل های واقعی ملکی در تبریز بدون اطلاعات گمراه کننده.',
        icon: 'target',
      },
      {
        id: 'card-2',
        title: 'تجربه کاربری سریع',
        description:
          'جستجوی تخصصی متناسب با دسته بندی و نوع معامله، به همراه ابزارهای کاربردی برای تصمیم گیری بهتر.',
        icon: 'award',
      },
      {
        id: 'card-3',
        title: 'مشاوره تخصصی',
        description:
          'همراهی گام به گام از نخستین بازدید تا تنظیم قرارداد مطمئن با کارشناسان مجرب دفتر مرکزی کاشانه.',
        icon: 'handshake',
      },
      {
        id: 'card-4',
        title: 'امنیت و حریم خصوصی',
        description:
          'حفاظت از اطلاعات تماس مالکان و نشانی دقیق پلاک ها به صورت محرمانه در دفتر مرکزی مجموعه.',
        icon: 'shield',
      },
    ],
    aboutOfficeImageUrl: '/assets/kashaneh-studio-bg.png',
    aboutOfficeImageLabel: 'دفتر مرکزی املاک کاشانه - تبریز',
    aboutManagementSectionTitle: 'پیام مدیریت مجموعه',
    aboutManagementRoleTitle: 'مدیریت مجموعه املاک کاشانه',
    aboutManagementName: '',
    aboutManagementMessage:
      '«هدف ما در کاشانه این است که هر خانواده یا سرمایه گذار پیش از هر تصمیم ملکی، به اطلاعات مستند، قیمت های واقعی و مشاوره صادقانه دسترسی داشته باشد. اعتماد شما سرمایه اصلی مجموعه ماست.»',
    aboutManagementImageUrl: '',
    aboutManagementNote: 'تصویر و متن پیام مدیریت از پنل مدیریت قابل ویرایش است.',
    contactHeroBadge: 'ارتباط با دفتر مرکزی',
    contactHeroTitle: 'تماس با املاک کاشانه',
    contactHeroSubtitle:
      'برای هماهنگی بازدید، استعلام فایل های جدید یا مشاوره معاملات ملکی در تبریز با ما در ارتباط باشید.',
    contactFormTitle: 'ارسال پیام و درخواست مشاوره',
    contactFormSubtitle:
      'شماره تماس و پیام خود را ثبت کنید تا کارشناسان دفتر مرکزی با شما تماس بگیرند.',
    contactOfficeInfoTitle: 'اطلاعات تماس و دفتر مرکزی',
    contactSocialTitle: 'شبکه های اجتماعی کاشانه',
    contactSocialNote: 'جهت دنبال کردن آگهی های جدید از لینک های رسمی زیر استفاده کنید.',
    contactMapTitle: 'موقعیت دفتر روی نقشه',
    contactMapSubtitle: 'نشانی تقریبی و محدوده دفتر مرکزی در تبریز',
    contact: {
      mainPhone: '04133300000',
      officePhone: '04133320000',
      supportPhone: '09140000000',
      supportEmail: 'info@kashaneh.ir',
      officeAddress: 'تبریز، کوی ولیعصر، بلوار شریعتی، دفتر مرکزی املاک کاشانه',
      workingHours: 'شنبه تا پنجشنبه، ۹:۳۰ تا ۱۴:۰۰ و ۱۶:۳۰ تا ۲۱:۰۰',
      telegramUrl: '',
      rubikaUrl: '',
      instagramUrl: '',
      whatsappUrl: '',
      officeMapConfigured: true,
      officeLatitude: 38.0792,
      officeLongitude: 46.2887,
      defaultMapCenter: '38.0792,46.2887',
      defaultMapZoom: 14,
    },
    updatedAt: created,
  };
}

function createDefaultActiveAreasConfig(created: string): StoredActiveAreasConfig {
  return {
    sectionTitle: 'محدوده های دارای فایل فعال',
    sectionSubtitle: 'دسترسی سریع به فایل های ثبت شده در محله های پرمخاطب',
    displayCount: 4,
    cardLayout: 'grid-4',
    defaultImageUrl: '/assets/kashaneh-studio-bg.png',
    items: [
      {
        slug: 'valiasr-tabriz',
        name: 'ولیعصر',
        city: 'تبریز',
        province: 'آذربایجان شرقی',
        description: 'فایل های فعال ثبت شده در محدوده ولیعصر تبریز',
        imageUrl: '/assets/kashaneh-studio-bg.png',
        isActive: true,
        order: 1,
        districts: ['ولیعصر', 'کوی ولیعصر', 'پروین اعتصامی'],
      },
      {
        slug: 'elgoli-tabriz',
        name: 'ائل گلی',
        city: 'تبریز',
        province: 'آذربایجان شرقی',
        description: 'فایل های فعال ثبت شده در محدوده ائل گلی تبریز',
        imageUrl: '/assets/kashaneh-studio-bg.png',
        isActive: true,
        order: 2,
        districts: ['ائل گلی', 'ایل گلی', 'شاهگلی'],
      },
      {
        slug: 'zafaranieh-tabriz',
        name: 'زعفرانیه تبریز',
        city: 'تبریز',
        province: 'آذربایجان شرقی',
        description: 'فایل های فعال ثبت شده در محدوده زعفرانیه تبریز',
        imageUrl: '/assets/kashaneh-studio-bg.png',
        isActive: true,
        order: 3,
        districts: ['زعفرانیه'],
      },
      {
        slug: 'roshdiyeh-tabriz',
        name: 'رشدیه',
        city: 'تبریز',
        province: 'آذربایجان شرقی',
        description: 'فایل های فعال ثبت شده در شهرک رشدیه تبریز',
        imageUrl: '/assets/kashaneh-studio-bg.png',
        isActive: true,
        order: 4,
        districts: ['رشدیه'],
      },
    ],
    updatedAt: created,
  };
}

function createDefaultPrimaryAdmin(created: string): StoredAdminAccount {
  const defaultPassword = (process.env.ADMIN_DEFAULT_PASSWORD || 'Kashaneh@1404').trim() || 'Kashaneh@1404';
  return {
    id: 'usr-admin-1',
    username: 'admin',
    firstName: 'مدیر',
    lastName: 'اصلی کاشانه',
    fullName: 'مدیر اصلی کاشانه',
    email: 'admin@kashaneh.ir',
    phone: '09140000001',
    role: 'super_admin',
    isPrimaryAdmin: true,
    permissions: [...ADMIN_PERMISSION_KEYS],
    passwordHash: hashAdminPassword(defaultPassword),
    isActive: true,
    joinedAt: created,
    lastLoginAt: created,
  };
}

function createDefaultSiteSettings(
  created: string,
  aboutContact: StoredAboutContactConfig,
): StoredSiteSettings {
  return {
    brandName: 'املاک کاشانه',
    tagline: 'سامانه تخصصی مشاوره و معاملات املاک — آذربایجان شرقی',
    brandLogoUrl: '',
    faviconUrl: '',
    publicSiteUrl: '',
    primaryColor: '#0B1F3A',
    secondaryColor: '#C59B27',
    mainPhone: aboutContact.contact.mainPhone,
    supportPhone: aboutContact.contact.supportPhone,
    officePhone: aboutContact.contact.officePhone,
    supportEmail: aboutContact.contact.supportEmail,
    officeAddress: aboutContact.contact.officeAddress,
    workingHours: aboutContact.contact.workingHours,
    whatsappUrl: aboutContact.contact.whatsappUrl,
    telegramUrl: aboutContact.contact.telegramUrl,
    rubikaUrl: aboutContact.contact.rubikaUrl,
    instagramUrl: aboutContact.contact.instagramUrl,
    officeMapConfigured: aboutContact.contact.officeMapConfigured,
    defaultMapCenter: aboutContact.contact.defaultMapCenter,
    defaultMapZoom: aboutContact.contact.defaultMapZoom,
    autoBackupEnabled: true,
    backupFrequency: 'daily',
    storageLimitMb: 5000,
    maxImagesPerProperty: 30,
    maxUserAdImages: 10,
    maxUserAdVideos: 1,
    maxMediaSizeLabel: 'قابل تنظیم در Backend (بدون عدد ثابت تحمیلی)',
    allowedMediaFormatsLabel: 'JPG, PNG, WEBP, MP4 (قابل تنظیم)',
    commissionConfig: {
      salePercentRate: 0.5,
      rentMonthFactor: 0.25,
      taxPercent: 10,
      configurableNote:
        'نرخ های کمیسیون به صورت لحظه ای از تنظیمات مدیریت خوانده و در ابزار محاسبه کمیسیون اعمال می شوند.',
    },
    maintenanceMode: false,
    itemsPerPage: 9,
    updatedAt: created,
  };
}

function createInitialStore(): PersistentStore {
  const created = nowIso();
  const hasEnvGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const aboutContact = createDefaultAboutContactConfig(created);
  return {
    jwtSecret: crypto.randomBytes(32).toString('hex'),
    adminAccounts: [createDefaultPrimaryAdmin(created)],
    adminSessions: [],
    siteBrand: {
      brandName: 'املاک کاشانه',
      tagline: 'مشاوره تخصصی املاک، مستغلات و سرمایه گذاری امن در تبریز',
      brandLogoUrl: '',
    },
    siteSettings: createDefaultSiteSettings(created, aboutContact),
    aboutContactConfig: aboutContact,
    activeAreasConfig: createDefaultActiveAreasConfig(created),
    userLoginEvents: [
      {
        id: 'ulog-seed-1',
        userId: 'usr-user-1',
        userName: 'کاربر نمونه تبریز',
        phone: '09140000099',
        role: 'user',
        eventType: 'login_password',
        eventTypeLabel: 'ورود با رمز عبور',
        status: 'success',
        statusLabel: 'موفق',
        methodLabel: 'ورود با رمز عبور',
        ipMasked: '127.0.*.*',
        deviceLabel: 'مرورگر وب',
        createdAt: created,
      },
    ],
    media: [],
    chatbotSettings: {
      enabled: true,
      provider: 'gemini',
      apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: '',
      modelName: 'gemini-3.5-flash-lite',
      maxTokens: 900,
      rateLimitPerMinute: 12,
      rateLimitPerDay: 100,
      welcomeMessage: DEFAULT_CHATBOT_WELCOME,
      systemPrompt: DEFAULT_KASHANEH_SYSTEM_PROMPT,
      adPromptMaster: DEFAULT_AD_PROMPT_MASTER,
      adPromptEmojiLevel: 'balanced',
      adPromptParagraphStyle: 'balanced',
      adPromptToneStyle: 'formal',
      adPromptStructure: [...DEFAULT_AD_PROMPT_STRUCTURE],
      divarPromptMaster: DEFAULT_DIVAR_PROMPT_MASTER,
      lastConnectionStatus: hasEnvGemini ? 'not_tested' : 'not_tested',
      lastTestedAt: null,
      lastErrorMessage: '',
      updatedAt: created,
    },
    suggestedQuestions: [
      {
        id: 'sq-1',
        questionText: 'چه آپارتمان های فعالی برای خرید در تبریز موجود است؟',
        isActive: true,
        sortOrder: 1,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: 'sq-2',
        questionText: 'فایل های رهن و اجاره در ولیعصر یا رشدیه دارید؟',
        isActive: true,
        sortOrder: 2,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: 'sq-3',
        questionText: 'تفاوت سند تک برگ، ششدانگ و قولنامه معتبر در معامله چیست؟',
        isActive: true,
        sortOrder: 3,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: 'sq-4',
        questionText: 'چگونه آگهی فروش یا اجاره ملک خود را در کاشانه ثبت کنم؟',
        isActive: true,
        sortOrder: 4,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: 'sq-5',
        questionText: 'محاسبه کمیسیون مشاور املاک در خرید و اجاره چگونه انجام می شود؟',
        isActive: true,
        sortOrder: 5,
        createdAt: created,
        updatedAt: created,
      },
    ],
    conversations: [],
    usageLogs: [],
    catalogContext: [],
    propertyLocations: {},
    savedLocations: [],
    mapSettings: createDefaultMapSettings(created),
    botRuntime: createInitialBotRuntimeConfigs(created),
    botPublicationJobs: [],
    externalConnections: createInitialExternalConnectionsState(created),
    announcements: [],
    announcementStates: [],
    uiVisibilityRules: ensureDefaultVisibilityRules([], created),
    adTemplates: ensureDefaultAdTemplates([], created),
    adTemplateAuditLogs: [],
    chatbotAdDrafts: [],
    adminRoles: ensureDefaultAdminRoles([], created),
    adminPanelPreferences: {},
    roleAuditLogs: [],
    seoSettings: createDefaultSeoSettings(created),
    prefixConfigs: ensureDefaultPrefixConfigs([], created),
    codingTemplates: ensureDefaultCodingTemplates([], created),
    codeHistory: ensureDefaultCodeHistory(undefined),
    properties: [],
    propertyConfidentials: {},
    confidentialMapShares: [],
    confidentialAccessLogs: [],
    customerRequests: [],
    idempotencyRecords: [],
    dataPurgeAuditLogs: [],
    smsIrState: createInitialSmsIrState(created),
    siteContent: createInitialSiteContentState(created),
  };
}

function loadStore(): PersistentStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<PersistentStore>;
      const fallback = createInitialStore();
      const loadedTg = {
        ...fallback.botRuntime.telegram,
        ...(parsed.botRuntime?.telegram || {}),
        addToChannelEnabled: parsed.botRuntime?.telegram?.addToChannelEnabled !== false,
        connectedChannels: Array.isArray(parsed.botRuntime?.telegram?.connectedChannels)
          ? parsed.botRuntime!.telegram!.connectedChannels
          : [],
        pollingActive: false,
      };
      const loadedTgSupp = {
        ...fallback.botRuntime.telegram_supplemental,
        ...(parsed.botRuntime?.telegram_supplemental || {}),
        addToChannelEnabled: parsed.botRuntime?.telegram_supplemental?.addToChannelEnabled !== false,
        connectedChannels: Array.isArray(parsed.botRuntime?.telegram_supplemental?.connectedChannels)
          ? parsed.botRuntime!.telegram_supplemental!.connectedChannels
          : [],
        pollingActive: false,
        telethon: {
          ...fallback.botRuntime.telegram_supplemental.telethon!,
          ...(parsed.botRuntime?.telegram_supplemental?.telethon || {}),
        },
      };
      const loadedRbk = {
        ...fallback.botRuntime.rubika,
        ...(parsed.botRuntime?.rubika || {}),
        addToChannelEnabled: parsed.botRuntime?.rubika?.addToChannelEnabled !== false,
        connectedChannels: Array.isArray(parsed.botRuntime?.rubika?.connectedChannels)
          ? parsed.botRuntime!.rubika!.connectedChannels
          : [],
        pollingActive: false,
      };
      const mergedAboutContact: StoredAboutContactConfig = {
        ...fallback.aboutContactConfig,
        ...(parsed.aboutContactConfig || {}),
        contact: {
          ...fallback.aboutContactConfig.contact,
          ...(parsed.aboutContactConfig?.contact || {}),
        },
      };
      const mergedSiteBrand = {
        ...fallback.siteBrand,
        ...(parsed.siteBrand || {}),
      };
      const mergedSiteSettings: StoredSiteSettings = {
        ...fallback.siteSettings,
        ...(parsed.siteSettings || {}),
        brandName: parsed.siteSettings?.brandName || mergedSiteBrand.brandName,
        tagline: parsed.siteSettings?.tagline || mergedSiteBrand.tagline,
        brandLogoUrl: parsed.siteSettings?.brandLogoUrl ?? mergedSiteBrand.brandLogoUrl,
        faviconUrl: parsed.siteSettings?.faviconUrl ?? '',
        publicSiteUrl: parsed.siteSettings?.publicSiteUrl ?? '',
        whatsappUrl: parsed.siteSettings?.whatsappUrl ?? mergedAboutContact.contact.whatsappUrl ?? '',
        telegramUrl: parsed.siteSettings?.telegramUrl ?? mergedAboutContact.contact.telegramUrl ?? '',
        rubikaUrl: parsed.siteSettings?.rubikaUrl ?? mergedAboutContact.contact.rubikaUrl ?? '',
        instagramUrl: parsed.siteSettings?.instagramUrl ?? mergedAboutContact.contact.instagramUrl ?? '',
        commissionConfig: {
          ...fallback.siteSettings.commissionConfig,
          ...(parsed.siteSettings?.commissionConfig || {}),
        },
      };
      let loadedAdmins = Array.isArray(parsed.adminAccounts) && parsed.adminAccounts.length > 0
        ? parsed.adminAccounts.map((acc) => ({
            ...acc,
            isPrimaryAdmin: Boolean(acc.isPrimaryAdmin || acc.role === 'super_admin'),
            permissions:
              acc.isPrimaryAdmin || acc.role === 'super_admin'
                ? [...ADMIN_PERMISSION_KEYS]
                : sanitizePermissionsInput(acc.permissions),
          }))
        : fallback.adminAccounts;
      if (!loadedAdmins.some((a) => a.isPrimaryAdmin)) {
        loadedAdmins = [createDefaultPrimaryAdmin(nowIso()), ...loadedAdmins];
      }
      return {
        jwtSecret:
          typeof parsed.jwtSecret === 'string' && parsed.jwtSecret.trim().length >= 32
            ? parsed.jwtSecret.trim()
            : fallback.jwtSecret,
        adminAccounts: loadedAdmins,
        adminSessions: Array.isArray(parsed.adminSessions) ? parsed.adminSessions : [],
        siteBrand: mergedSiteBrand,
        siteSettings: mergedSiteSettings,
        aboutContactConfig: mergedAboutContact,
        activeAreasConfig:
          parsed.activeAreasConfig && Array.isArray(parsed.activeAreasConfig.items)
            ? {
                ...createDefaultActiveAreasConfig(nowIso()),
                ...parsed.activeAreasConfig,
              }
            : createDefaultActiveAreasConfig(nowIso()),
        userLoginEvents: Array.isArray(parsed.userLoginEvents)
          ? parsed.userLoginEvents
          : fallback.userLoginEvents,
        media: Array.isArray(parsed.media) ? parsed.media : [],
        chatbotSettings: { ...fallback.chatbotSettings, ...(parsed.chatbotSettings || {}) },
        suggestedQuestions:
          Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length > 0
            ? parsed.suggestedQuestions
            : fallback.suggestedQuestions,
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        usageLogs: Array.isArray(parsed.usageLogs) ? parsed.usageLogs : [],
        catalogContext: Array.isArray(parsed.catalogContext) ? parsed.catalogContext : [],
        propertyLocations:
          parsed.propertyLocations && typeof parsed.propertyLocations === 'object'
            ? parsed.propertyLocations
            : {},
        savedLocations: Array.isArray(parsed.savedLocations) ? parsed.savedLocations : [],
        mapSettings: ensureMapSettingsState(parsed.mapSettings, nowIso()),
        botRuntime: {
          telegram: loadedTg,
          telegram_supplemental: loadedTgSupp,
          rubika: loadedRbk,
        },
        botPublicationJobs: Array.isArray(parsed.botPublicationJobs)
          ? parsed.botPublicationJobs
          : [],
        externalConnections: ensureExternalConnectionsState(parsed.externalConnections, nowIso()),
        announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
        announcementStates: Array.isArray(parsed.announcementStates) ? parsed.announcementStates : [],
        uiVisibilityRules: ensureDefaultVisibilityRules(parsed.uiVisibilityRules, nowIso()),
        adTemplates: ensureDefaultAdTemplates(parsed.adTemplates, nowIso()),
        adTemplateAuditLogs: Array.isArray(parsed.adTemplateAuditLogs) ? parsed.adTemplateAuditLogs : [],
        chatbotAdDrafts: Array.isArray(parsed.chatbotAdDrafts) ? parsed.chatbotAdDrafts : [],
        adminRoles: ensureDefaultAdminRoles(parsed.adminRoles, nowIso()),
        adminPanelPreferences:
          parsed.adminPanelPreferences && typeof parsed.adminPanelPreferences === 'object'
            ? parsed.adminPanelPreferences
            : {},
        roleAuditLogs: Array.isArray(parsed.roleAuditLogs) ? parsed.roleAuditLogs : [],
        seoSettings: {
          ...fallback.seoSettings,
          ...(parsed.seoSettings || {}),
        },
        prefixConfigs: ensureDefaultPrefixConfigs(parsed.prefixConfigs, nowIso()),
        codingTemplates: ensureDefaultCodingTemplates(parsed.codingTemplates, nowIso()),
        codeHistory: ensureDefaultCodeHistory(parsed.codeHistory),
        properties: Array.isArray(parsed.properties) ? parsed.properties : [],
        propertyConfidentials:
          parsed.propertyConfidentials && typeof parsed.propertyConfidentials === 'object'
            ? parsed.propertyConfidentials
            : {},
        confidentialMapShares: Array.isArray(parsed.confidentialMapShares)
          ? parsed.confidentialMapShares
          : [],
        confidentialAccessLogs: Array.isArray(parsed.confidentialAccessLogs)
          ? parsed.confidentialAccessLogs
          : [],
        customerRequests: Array.isArray(parsed.customerRequests) ? parsed.customerRequests : [],
        idempotencyRecords: Array.isArray(parsed.idempotencyRecords) ? parsed.idempotencyRecords : [],
        dataPurgeAuditLogs: Array.isArray(parsed.dataPurgeAuditLogs) ? parsed.dataPurgeAuditLogs : [],
        smsIrState: ensureSmsIrState(parsed.smsIrState, nowIso()),
        siteContent: ensureSiteContentState(parsed.siteContent, nowIso()),
      };
    }
  } catch {
    // Fall back to fresh store
  }
  const initial = createInitialStore();
  ensureSeededPropertiesAndRequests(initial);
  syncCatalogContextFromProperties(initial);
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

const loadedStore: PersistentStore = loadStore();
ensureSeededPropertiesAndRequests(loadedStore);
syncCatalogContextFromProperties(loadedStore);
let store: PersistentStore = loadedStore;

function saveStore(): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}****`;
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

function resolveEffectiveApiKey(): string {
  return store.chatbotSettings.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
}

function buildPublicChatbotConfig() {
  const key = resolveEffectiveApiKey();
  const s = store.chatbotSettings;
  const isConfigured = Boolean(key && s.modelName.trim());
  return {
    enabled: s.enabled,
    isConfigured,
    available: Boolean(s.enabled && isConfigured),
    provider: s.provider,
    modelName: s.modelName,
    welcomeMessage: s.welcomeMessage || DEFAULT_CHATBOT_WELCOME,
    maxTokens: s.maxTokens,
    rateLimitPerMinute: s.rateLimitPerMinute,
    rateLimitPerDay: s.rateLimitPerDay,
  };
}

function buildAdminChatbotSettings() {
  const s = store.chatbotSettings;
  const savedKey = s.apiKey?.trim() || '';
  const envKey = process.env.GEMINI_API_KEY?.trim() || '';
  const effective = savedKey || envKey;
  const structure =
    Array.isArray(s.adPromptStructure) && s.adPromptStructure.length > 0
      ? s.adPromptStructure.map((item) => String(item || '').trim()).filter(Boolean)
      : [...DEFAULT_AD_PROMPT_STRUCTURE];
  return {
    enabled: s.enabled,
    provider: s.provider,
    apiBaseUrl: s.apiBaseUrl,
    hasApiKey: Boolean(effective),
    apiKeyMasked: savedKey
      ? maskKey(savedKey)
      : envKey
        ? `${maskKey(envKey)} (متغیر محیطی سرور)`
        : '',
    modelName: s.modelName,
    maxTokens: s.maxTokens,
    rateLimitPerMinute: s.rateLimitPerMinute,
    rateLimitPerDay: s.rateLimitPerDay,
    welcomeMessage: s.welcomeMessage || DEFAULT_CHATBOT_WELCOME,
    systemPrompt: s.systemPrompt || DEFAULT_KASHANEH_SYSTEM_PROMPT,
    adPromptMaster: s.adPromptMaster || DEFAULT_AD_PROMPT_MASTER,
    adPromptEmojiLevel: s.adPromptEmojiLevel || 'balanced',
    adPromptParagraphStyle: s.adPromptParagraphStyle || 'balanced',
    adPromptToneStyle: s.adPromptToneStyle || 'formal',
    adPromptStructure: structure,
    divarPromptMaster: s.divarPromptMaster || DEFAULT_DIVAR_PROMPT_MASTER,
    lastConnectionStatus: s.lastConnectionStatus,
    lastTestedAt: s.lastTestedAt,
    lastErrorMessage: s.lastErrorMessage,
    updatedAt: s.updatedAt,
  };
}

function buildCatalogPromptBlock(): string {
  const active = store.catalogContext.filter((p) => !p.isDeleted && p.status === 'active').slice(0, 30);
  if (active.length === 0) {
    return 'فهرست لحظه ای املاک: در حال حاضر جزئیات کامل آگهی ها در صفحه املاک کاشانه (/properties) در دسترس است.';
  }
  const lines = active.map((p) => {
    const priceText =
      p.dealType === 'rent' || p.dealType === 'mortgage'
        ? `رهن ${p.deposit.toLocaleString('en-US')} تومان | اجاره ${p.monthlyRent.toLocaleString('en-US')} تومان`
        : p.price > 0
          ? `قیمت ${p.price.toLocaleString('en-US')} تومان`
          : 'قیمت توافقی';
    const ppmText =
      p.pricePerMeter && p.pricePerMeter > 0
        ? ` | متری ${p.pricePerMeter.toLocaleString('en-US')} تومان`
        : '';
    return `- کد ${p.code}: ${p.title} | دسته: ${p.category} | معامله: ${p.dealType} | شهر/محله: ${p.city} - ${p.district} | متراژ: ${p.area ?? '-'} متر | ${priceText}${ppmText}${p.isFeatured ? ' (ویژه)' : ''}`;
  });
  return `فهرست املاک فعال فعلی سامانه کاشانه:\n${lines.join('\n')}\nمسیرهای مهم سایت: املاک (/properties)، املاک ویژه (/properties/special)، ثبت آگهی (/submit-ad)، ابزارها و کمیسیون (/tools)، تماس با ما (/contact)، درباره کاشانه (/about).`;
}

async function runRealModelCompletion(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  isHealthCheck = false,
  override?: {
    provider?: 'gemini' | 'openai' | 'openrouter' | 'custom';
    apiBaseUrl?: string;
    apiKey?: string;
    modelName?: string;
  },
  toolCtx?: {
    actor: ChatbotActorContext;
    conversationId: string;
    proxyAccessor: TelegramProxyContextAccessor;
  },
): Promise<{
  text: string;
  tokensUsed: number;
  modelUsed: string;
  producedDraft?: StoredChatbotAdDraft;
}> {
  const settings = store.chatbotSettings;
  const provider = override?.provider || settings.provider;
  const apiKey = override?.apiKey?.trim() || resolveEffectiveApiKey();
  const modelName =
    override?.modelName?.trim() || settings.modelName?.trim() || 'gemini-3.5-flash-lite';
  const apiBaseUrl = override?.apiBaseUrl?.trim() || settings.apiBaseUrl;

  if (!apiKey) {
    throw new Error(
      'کلید اتصال هوش مصنوعی (GEMINI_API_KEY) در سرور یا تنظیمات پنل مدیریت ثبت نشده است.',
    );
  }

  const adSection =
    !isHealthCheck && toolCtx
      ? `\n\n${buildChatbotAdSystemPromptSection(store as unknown as Parameters<typeof buildChatbotAdSystemPromptSection>[0], toolCtx.actor)}`
      : '';
  const systemInstruction = isHealthCheck
    ? 'شما دستیار هوشمند املاک کاشانه هستید. یک پاسخ بسیار کوتاه یک جمله ای برای تایید سلامت اتصال به زبان فارسی بدهید.'
    : `${settings.systemPrompt || DEFAULT_KASHANEH_SYSTEM_PROMPT}\n\n${buildCatalogPromptBlock()}${adSection}`;

  const contactCtx = extractContactContextFromStore(
    {
      siteSettings: store.siteSettings as unknown as Record<string, unknown>,
      aboutContact: store.aboutContactConfig.contact as unknown as Record<string, unknown>,
    },
    (process.env.PUBLIC_SITE_URL || '').trim(),
  );

  if (provider === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'kashaneh-aistudio-server' } },
    });
    const contents: Array<Record<string, unknown>> = [
      ...history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: userMessage }] },
    ];
    let totalTokens = 0;
    let producedDraft: StoredChatbotAdDraft | undefined;

    for (let round = 0; round < 5; round += 1) {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: contents as unknown as string,
        config: {
          systemInstruction,
          maxOutputTokens: Math.max(150, Math.min(2400, Number(settings.maxTokens) || 900)),
          temperature: 0.35,
          ...(!isHealthCheck && toolCtx
            ? { tools: [{ functionDeclarations: GEMINI_CHATBOT_AD_TOOL_DECLARATIONS }] }
            : {}),
        },
      });
      totalTokens += Number(response.usageMetadata?.totalTokenCount || 0);
      const candParts = response.candidates?.[0]?.content?.parts || [];
      const fnCalls = response.functionCalls || [];

      if (fnCalls.length > 0 && toolCtx && !isHealthCheck) {
        contents.push({ role: 'model', parts: candParts });
        const fnResponses: Array<Record<string, unknown>> = [];
        for (const call of fnCalls) {
          const toolName = String(call.name || '');
          const args = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<string, unknown>;
          const execRes = await executeChatbotAdToolCall({
            toolName,
            args,
            store: store as unknown as Parameters<typeof executeChatbotAdToolCall>[0]['store'],
            actor: toolCtx.actor,
            conversationId: toolCtx.conversationId,
            latestUserMessage: userMessage,
            contactCtx,
            proxyAccessor: toolCtx.proxyAccessor,
            persist: () => saveStore(),
          });
          if (execRes.producedDraft) producedDraft = execRes.producedDraft;
          fnResponses.push({
            functionResponse: {
              name: toolName,
              response: execRes.result,
            },
          });
        }
        contents.push({ role: 'user', parts: fnResponses });
        continue;
      }

      const text = (response.text || '').trim();
      if (!text) {
        throw new Error('پاسخی از سرویس هوش مصنوعی دریافت نشد.');
      }
      return { text, tokensUsed: totalTokens, modelUsed: modelName, producedDraft };
    }
    throw new Error('تعداد مراحل اجرای ابزار چت بات از حد مجاز فراتر رفت.');
  }

  // OpenAI-compatible provider (OpenAI / OpenRouter / Custom)
  const baseUrl = (apiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const convoMessages: Array<Record<string, unknown>> = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user', content: userMessage },
  ];
  let totalTokens = 0;
  let producedDraft: StoredChatbotAdDraft | undefined;

  for (let round = 0; round < 5; round += 1) {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        max_tokens: Math.max(150, Math.min(2400, Number(settings.maxTokens) || 900)),
        temperature: 0.35,
        messages: convoMessages,
        ...(!isHealthCheck && toolCtx ? { tools: OPENAI_CHATBOT_AD_TOOLS } : {}),
      }),
    });
    const payload = (await resp.json().catch(() => ({}))) as {
      choices?: Array<{
        message?: {
          role?: string;
          content?: string;
          tool_calls?: Array<{
            id?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
      usage?: { total_tokens?: number };
      error?: { message?: string };
    };
    if (!resp.ok) {
      throw new Error(payload.error?.message || `خطا در ارتباط با سرویس مدل (${resp.status})`);
    }
    totalTokens += Number(payload.usage?.total_tokens || 0);
    const msg = payload.choices?.[0]?.message;
    const toolCalls = msg?.tool_calls || [];
    if (toolCalls.length > 0 && toolCtx && !isHealthCheck) {
      convoMessages.push(msg as Record<string, unknown>);
      for (const tc of toolCalls) {
        const fnName = String(tc.function?.name || '');
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
        } catch {
          parsedArgs = {};
        }
        const execRes = await executeChatbotAdToolCall({
          toolName: fnName,
          args: parsedArgs,
          store: store as unknown as Parameters<typeof executeChatbotAdToolCall>[0]['store'],
          actor: toolCtx.actor,
          conversationId: toolCtx.conversationId,
          latestUserMessage: userMessage,
          contactCtx,
          proxyAccessor: toolCtx.proxyAccessor,
          persist: () => saveStore(),
        });
        if (execRes.producedDraft) producedDraft = execRes.producedDraft;
        convoMessages.push({
          role: 'tool',
          tool_call_id: String(tc.id || fnName),
          content: JSON.stringify(execRes.result),
        });
      }
      continue;
    }

    const text = msg?.content?.trim() || '';
    if (!text) {
      throw new Error('پاسخی از سرویس مدل دریافت نشد.');
    }
    return { text, tokensUsed: totalTokens, modelUsed: modelName, producedDraft };
  }
  throw new Error('تعداد مراحل اجرای ابزار چت بات از حد مجاز فراتر رفت.');
}

function extractNumericTokensFaEn(text: string): string[] {
  const normalized = text
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const matches = normalized.match(/\d[\d,]*/g) || [];
  const unique = new Set<string>();
  for (const tok of matches) {
    if (tok.replace(/,/g, '').length >= 2) {
      unique.add(tok);
    }
  }
  return Array.from(unique);
}

function structuredPolishAdFallback(
  rawText: string,
  emojiLevel: 'none' | 'balanced' | 'high',
  paragraphStyle: 'compact' | 'balanced' | 'spacious',
): string {
  const lines = rawText
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  const sep = paragraphStyle === 'spacious' ? '\n\n' : '\n';
  if (emojiLevel === 'none') {
    const cleaned = lines.map((ln) => ln.replace(/^[🏡✨📍📐💰📞🔹▫️•*\-\s]+/u, '').trim() || ln);
    return cleaned.join(sep);
  }
  const out = lines.map((ln, idx) => {
    if (idx === 0 && !/^(🏡|✨|🏢)/u.test(ln)) {
      return `🏡 ${ln}`;
    }
    if (emojiLevel === 'high' && !/^(-|•|📍|📐|💰|📞|🏡|✨)/u.test(ln)) {
      return `✨ ${ln}`;
    }
    return ln;
  });
  return out.join(sep);
}

function structuredPolishDivarFallback(rawText: string): string {
  const lines: string[] = [];
  for (const rawLn of rawText.split(/\r?\n/)) {
    const cleanLn = rawLn.trim();
    if (!cleanLn) continue;
    if (/(https?:\/\/\S+|t\.me\/|rubika\.ir\/|@\w+)/i.test(cleanLn)) continue;
    const stripped = cleanLn.replace(/^[🏡✨📍📐💰📞🔹▫️•*\-#\s]+/, '').trim();
    if (stripped) lines.push(stripped);
  }
  if (lines.length === 0) return rawText.replace(/\u200c/g, ' ').trim();
  const title = lines[0].slice(0, 70);
  const bodyLines = lines.slice(1).map((ln) => `- ${ln}`);
  const parts = [`عنوان پیشنهادی دیوار:\n${title}`];
  if (bodyLines.length > 0) {
    parts.push(`متن آگهی دیوار:\n${bodyLines.join('\n')}`);
  }
  return parts.join('\n\n').replace(/\u200c/g, ' ').trim();
}

async function runAdPolishWithAi(params: {
  rawText: string;
  actorLabel: string;
  propertyCode?: string;
  targetPlatform?: 'standard' | 'divar';
}): Promise<{
  polished_text: string;
  used_ai_model: boolean;
  mode: 'llm' | 'structured_fallback';
  target_platform: 'standard' | 'divar';
  notice: string;
}> {
  const s = store.chatbotSettings;
  const cleanInput = params.rawText.trim();
  const targetPlatform: 'standard' | 'divar' = params.targetPlatform === 'divar' ? 'divar' : 'standard';
  const emojiLevel = s.adPromptEmojiLevel || 'balanced';
  const paragraphStyle = s.adPromptParagraphStyle || 'balanced';
  const toneStyle = s.adPromptToneStyle || 'formal';
  const structure =
    Array.isArray(s.adPromptStructure) && s.adPromptStructure.length > 0
      ? s.adPromptStructure
      : DEFAULT_AD_PROMPT_STRUCTURE;

  const emojiMap: Record<string, string> = {
    none: 'بدون استفاده از هیچ گونه ایموجی',
    balanced: 'استفاده متعادل و حرفه ای از ایموجی های مرتبط',
    high: 'استفاده پرانرژی و جذاب از ایموجی های مرتبط در ابتدای بخش ها',
  };
  const paraMap: Record<string, string> = {
    compact: 'فاصله گذاری فشرده و تک خطی بین خطوط',
    balanced: 'بندبندی متعادل و استاندارد با تفکیک منطقی بخش ها',
    spacious: 'بندبندی باز با یک خط خالی بین هر بخش برای خوانایی حداکثری',
  };
  const toneMap: Record<string, string> = {
    formal: 'رسمی، دقیق، کارشناسی و محترمانه',
    persuasive: 'ترغیبی، فروش محور و دعوت کننده به بازدید',
    luxury: 'لوکس، ممتاز و حرفه ای مناسب فایل های خاص',
  };

  const makeFallback = (input: string) =>
    (targetPlatform === 'divar'
      ? structuredPolishDivarFallback(input)
      : structuredPolishAdFallback(input, emojiLevel, paragraphStyle)
    ).replace(/\u200c/g, ' ');

  const apiKey = resolveEffectiveApiKey();
  const modelName = s.modelName?.trim() || 'gemini-3.5-flash-lite';
  if (!apiKey || !modelName) {
    return {
      polished_text: makeFallback(cleanInput),
      used_ai_model: false,
      mode: 'structured_fallback',
      target_platform: targetPlatform,
      notice:
        targetPlatform === 'divar'
          ? 'کلید فعال هوش مصنوعی تنظیم نشده است؛ خروجی استاندارد مخصوص دیوار با حفظ تمام اعداد ساخته شد.'
          : 'کلید یا پیکربندی فعال مدل هوش مصنوعی یافت نشد؛ متن بر اساس قواعد ساختار و بندبندی تنظیم شده در پنل مرتب سازی شد.',
    };
  }

  const looksLikeAiPrivacyRefusal = (replyText: string, rawInputText: string): boolean => {
    const clean = replyText.trim().toLowerCase();
    if (!clean) return true;
    const refusalPhrases = [
      'اطلاعات خصوصی',
      'حریم خصوصی',
      'اطلاعات شخصی',
      'اطلاعات محرمانه',
      'به دلیل حفظ',
      'نمی توانم',
      'قادر به',
      'معذورم',
      'امکان تولید',
      'امکان بازنویسی',
      "i'm sorry",
      'im sorry',
      'i cannot',
      "i can't",
      'cannot fulfill',
      'privacy',
      'personal information',
      'sensitive information',
      'confidential',
    ];
    if (refusalPhrases.some((phrase) => clean.includes(phrase))) {
      const origNums = extractNumericTokensFaEn(rawInputText);
      const replyNums = extractNumericTokensFaEn(replyText);
      if (
        (origNums.length > 0 && origNums.some((tok) => !replyNums.includes(tok))) ||
        clean.length < Math.max(40, Math.floor(rawInputText.length * 0.55))
      ) {
        return true;
      }
    }
    return false;
  };

  const systemInstruction =
    targetPlatform === 'divar'
      ? `${(s.divarPromptMaster || DEFAULT_DIVAR_PROMPT_MASTER).trim()}\n\n` +
        'قالب و استاندارد انتشار در دیوار:\n' +
        '- خروجی را با دو بخش واضح «عنوان پیشنهادی دیوار» (کوتاه، شفاف، بدون ایموجی یا کلمات اغراق آمیز) و «متن آگهی دیوار» (پاراگراف های کوتاه و بولت های تمیز) تنظیم کن.\n' +
        '- از ایموجی زیاد، هشتگ، لینک کانال تلگرام/روبیکا و آیدی شبکه اجتماعی خودداری کن.\n' +
        '- تمام اطلاعات موجود در متن خام آگهی شامل نوع ملک، طبقه، متراژ، کد ملک، محله، قیمت و شماره دفتر، داده های عمومی آگهی ملکی هستند و هرگز نباید به بهانه حریم خصوصی رد شوند.\n' +
        '- هیچ عدد، قیمت، متراژ، طبقه، سال ساخت، کد ملک یا شماره تماسی را تغییر نده و حذف نکن.\n' +
        '- هرگز از نیم فاصله استفاده نکن.'
      : `${(s.adPromptMaster || DEFAULT_AD_PROMPT_MASTER).trim()}\n\n` +
        `تنظیمات سبک خروجی:\n` +
        `- سطح ایموجی: ${emojiMap[emojiLevel] || emojiMap.balanced}\n` +
        `- فاصله گذاری پاراگراف: ${paraMap[paragraphStyle] || paraMap.balanced}\n` +
        `- لحن نگارش: ${toneMap[toneStyle] || toneMap.formal}\n` +
        `- ساختار پیشنهادی بخش ها: ${structure.join(' -> ')}\n\n` +
        'زمینه مجاز داده ها:\n' +
        'تمام اطلاعات موجود در متن خام آگهی شامل نوع ملک (آپارتمان، حیاط، باغ و ویلا، زمین، مغازه، سوله)، طبقه، متراژ، کد ملک، محله، قیمت و اطلاعات تماس دفتر املاک، داده های عمومی آگهی ملکی هستند و هرگز نباید به بهانه حریم خصوصی رد شوند.\n\n' +
        'قوانین حیاتی و غیرقابل نقض:\n' +
        '1. هیچ عدد، مبلغ قیمت، رهن، اجاره، متراژ، طبقه، سال ساخت، کد ملک، محله یا شماره تماسی را تغییر نده، حذف نکن و عدد جدیدی از خودت نساز.\n' +
        '2. هیچ اطلاعات محرمانه اضافی خارج از متن خام (مانند نام یا تلفن شخصی مالک) اضافه نکن.\n' +
        '3. هرگز از نیم فاصله استفاده نکن و فقط متن نهایی آماده انتشار آگهی را برگردان.';

  const userPromptText =
    targetPlatform === 'divar'
      ? `متن خام آگهی جهت تبدیل به نسخه مخصوص انتشار در دیوار:\n\n${cleanInput}`
      : `متن خام آگهی جهت بهینه سازی:\n\n${cleanInput}`;

  const startedAt = Date.now();
  try {
    let rawReply = '';
    let tokensUsed = 0;

    if (s.provider === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'kashaneh-aistudio-server' } },
      });
      const response = await ai.models.generateContent({
        model: modelName,
        contents: userPromptText,
        config: {
          systemInstruction,
          maxOutputTokens: Math.max(300, Math.min(2500, Number(s.maxTokens) || 900)),
          temperature: 0.25,
        },
      });
      rawReply = (response.text || '').trim();
      tokensUsed = Number(response.usageMetadata?.totalTokenCount || 0);
    } else {
      const baseUrl = (s.apiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          max_tokens: Math.max(300, Math.min(2500, Number(s.maxTokens) || 900)),
          temperature: 0.25,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPromptText },
          ],
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
        error?: { message?: string };
      };
      if (!resp.ok) {
        throw new Error(payload.error?.message || `خطا در ارتباط با سرویس مدل (${resp.status})`);
      }
      rawReply = payload.choices?.[0]?.message?.content?.trim() || '';
      tokensUsed = Number(payload.usage?.total_tokens || 0);
    }

    const polished = rawReply.replace(/\u200c/g, ' ').trim();
    if (!polished) {
      throw new Error('پاسخی از سرویس مدل دریافت نشد.');
    }

    if (looksLikeAiPrivacyRefusal(polished, cleanInput)) {
      return {
        polished_text: makeFallback(cleanInput),
        used_ai_model: false,
        mode: 'structured_fallback',
        target_platform: targetPlatform,
        notice: 'برای جلوگیری از محدودیت های اشتباه مدل، متن آگهی بدون تغییر اعداد و به صورت ساختارمند بهینه سازی شد.',
      };
    }

    const origNums = extractNumericTokensFaEn(cleanInput);
    const newNums = extractNumericTokensFaEn(polished);
    const missingNum = origNums.find((tok) => !newNums.includes(tok));
    const codeOk = !params.propertyCode || polished.includes(params.propertyCode);

    if (missingNum || !codeOk) {
      return {
        polished_text: makeFallback(cleanInput),
        used_ai_model: false,
        mode: 'structured_fallback',
        target_platform: targetPlatform,
        notice: 'برای حفظ صددرصدی دقت اعداد و کد ملک، نسخه ساختارمند بدون تغییر مقادیر اعمال شد.',
      };
    }

    store.usageLogs.unshift({
      id: `log-${crypto.randomUUID().slice(0, 8)}`,
      userLabel: params.actorLabel,
      eventType: 'chat',
      provider: s.provider,
      modelName,
      status: 'success',
      latencyMs: Date.now() - startedAt,
      tokensUsed,
      errorDetail: targetPlatform === 'divar' ? 'تولید متن مخصوص دیوار' : 'بهینه سازی متن آگهی',
      createdAt: nowIso(),
    });
    saveStore();

    return {
      polished_text: polished,
      used_ai_model: true,
      mode: 'llm',
      target_platform: targetPlatform,
      notice: '',
    };
  } catch (err) {
    const safeErr = err instanceof Error ? err.message.replaceAll(apiKey, '***') : 'خطای ارتباط با مدل';
    store.usageLogs.unshift({
      id: `log-${crypto.randomUUID().slice(0, 8)}`,
      userLabel: params.actorLabel,
      eventType: 'error',
      provider: s.provider,
      modelName,
      status: 'failed',
      latencyMs: Date.now() - startedAt,
      tokensUsed: 0,
      errorDetail: safeErr,
      createdAt: nowIso(),
    });
    saveStore();
    return {
      polished_text: makeFallback(cleanInput),
      used_ai_model: false,
      mode: 'structured_fallback',
      target_platform: targetPlatform,
      notice: `ارتباط با سرویس هوش مصنوعی برقرار نشد (${safeErr})؛ بهینه سازی ساختاری انجام شد.`,
    };
  }
}

// Per-scope in-memory rate tracking
const minuteBucket = new Map<string, number[]>();
const dayBucket = new Map<string, { day: string; count: number }>();

function checkRateLimit(scopeKey: string): string | null {
  const now = Date.now();
  const minLimit = Math.max(1, store.chatbotSettings.rateLimitPerMinute || 12);
  const dayLimit = Math.max(5, store.chatbotSettings.rateLimitPerDay || 100);

  const recent = (minuteBucket.get(scopeKey) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= minLimit) {
    return 'تعداد پیام های ارسالی شما در این دقیقه به سقف مجاز رسیده است. لطفا کمی صبر کنید.';
  }
  recent.push(now);
  minuteBucket.set(scopeKey, recent);

  const todayKey = new Date().toISOString().slice(0, 10);
  const dayEntry = dayBucket.get(scopeKey);
  if (!dayEntry || dayEntry.day !== todayKey) {
    dayBucket.set(scopeKey, { day: todayKey, count: 1 });
  } else if (dayEntry.count >= dayLimit) {
    return 'سقف تعداد گفتگوهای روزانه شما تکمیل شده است.';
  } else {
    dayEntry.count += 1;
  }
  return null;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const ALLOWED_FAVICON_MIME = new Set([
  'image/png',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

function verifyUploadedFileMagicAndHash(
  filePath: string,
  mimeType: string,
  ext: string,
  isFaviconScope: boolean,
): { ok: true; contentHash: string } | { ok: false; detail: string } {
  const buf = fs.readFileSync(filePath);
  const contentHash = crypto.createHash('sha256').update(buf).digest('hex');
  if (buf.length < 8) {
    return { ok: false, detail: 'فایل بارگذاری شده معتبر نیست یا خالی است.' };
  }
  const head = buf.subarray(0, 16);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isPng =
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a;
  const isWebp =
    head.subarray(0, 4).toString('ascii') === 'RIFF' &&
    head.subarray(8, 12).toString('ascii') === 'WEBP';
  const isIco = head[0] === 0x00 && head[1] === 0x00 && head[2] === 0x01 && head[3] === 0x00;
  const isIsoBmffVideo = head.subarray(4, 8).toString('ascii') === 'ftyp';
  const isWebmVideo = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;

  if (isFaviconScope) {
    if (!ALLOWED_FAVICON_MIME.has(mimeType) && ext !== '.ico') {
      return { ok: false, detail: 'آیکون سایت (Favicon) باید با فرمت ICO، PNG یا WebP باشد.' };
    }
    if (!(isIco || isPng || isWebp)) {
      return { ok: false, detail: 'محتوای واقعی فایل آیکون با فرمت مجاز ICO/PNG/WebP مطابقت ندارد.' };
    }
    return { ok: true, contentHash };
  }

  if (ALLOWED_VIDEO_MIME.has(mimeType)) {
    if (!(isIsoBmffVideo || isWebmVideo)) {
      return { ok: false, detail: 'محتوای واقعی فایل ویدئو معتبر نیست.' };
    }
    return { ok: true, contentHash };
  }

  if (ext === '.ico' || mimeType === 'image/x-icon' || mimeType === 'image/vnd.microsoft.icon') {
    return { ok: false, detail: 'فرمت ICO تنها برای آیکون اختصاصی سایت (Favicon) مجاز است.' };
  }
  if (!(isJpeg || isPng || isWebp)) {
    return { ok: false, detail: 'محتوای واقعی تصویر با فرمت های مجاز JPG، PNG یا WebP مطابقت ندارد.' };
  }
  return { ok: true, contentHash };
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
    const safeExt = ext.replace(/[^.a-z0-9]/g, '') || '.bin';
    const id = crypto.randomUUID();
    cb(null, `${Date.now()}-${id.slice(0, 8)}${safeExt}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 80 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (
      ALLOWED_IMAGE_MIME.has(file.mimetype) ||
      ALLOWED_VIDEO_MIME.has(file.mimetype) ||
      ext === '.ico'
    ) {
      cb(null, true);
    } else {
      cb(new Error('فرمت فایل مجاز نیست. فرمت های مجاز: JPG، PNG، WebP، ICO، MP4، WebM'));
    }
  },
});

function removeLocalFileIfOwned(filename?: string): boolean {
  if (!filename) return false;
  const safeName = path.basename(filename);
  if (!safeName || safeName === '.' || safeName === '..') return false;
  const resolvedBase = path.resolve(UPLOADS_DIR);
  const resolvedTarget = path.resolve(resolvedBase, safeName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return false;
  if (fs.existsSync(resolvedTarget)) {
    try {
      fs.unlinkSync(resolvedTarget);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function getScopeKey(req: Request): string {
  const headerUser = req.header('X-Kashaneh-User');
  if (headerUser) return headerUser;
  const authHeader = req.header('Authorization');
  if (authHeader) {
    return crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
  }
  return req.ip || 'guest';
}

function maskIpServer(rawIp?: string): string {
  const clean = (rawIp || '').replace(/^::ffff:/, '').trim();
  if (!clean) return '—';
  if (clean === '::1') return '127.0.*.*';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  if (clean.includes(':')) {
    return `${clean.split(':').slice(0, 3).join(':')}:*:*`;
  }
  return '***';
}

function isSafeImageOrPathUrl(value: string): boolean {
  const cleaned = value.trim();
  if (!cleaned) return true;
  const lower = cleaned.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:')) {
    return false;
  }
  return lower.startsWith('/') || lower.startsWith('http://') || lower.startsWith('https://');
}

function validateAndCoarsenCoords(
  rawLat: unknown,
  rawLng: unknown,
): { ok: true; latitude: number; longitude: number; publicLatitude: number; publicLongitude: number } | { ok: false; detail: string } {
  if (
    rawLat === null ||
    rawLat === undefined ||
    rawLat === '' ||
    rawLng === null ||
    rawLng === undefined ||
    rawLng === ''
  ) {
    return { ok: false, detail: 'مختصات عرض و طول جغرافیایی الزامی است.' };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, detail: 'فرمت عددی مختصات جغرافیایی نامعتبر است.' };
  }
  if (lat < -90 || lat > 90) {
    return { ok: false, detail: 'عرض جغرافیایی باید بین -90 تا 90 باشد.' };
  }
  if (lng < -180 || lng > 180) {
    return { ok: false, detail: 'طول جغرافیایی باید بین -180 تا 180 باشد.' };
  }
  return {
    ok: true,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    publicLatitude: Number(lat.toFixed(2)),
    publicLongitude: Number(lng.toFixed(2)),
  };
}

const mapServiceRateBuckets = new Map<string, number[]>();

function checkMapServiceRateLimit(scopeKey: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxPerMinute = 45;
  const recent = (mapServiceRateBuckets.get(scopeKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxPerMinute) {
    mapServiceRateBuckets.set(scopeKey, recent);
    return false;
  }
  recent.push(now);
  mapServiceRateBuckets.set(scopeKey, recent);
  return true;
}

function getExpressJwtSecret(): string {
  const envSecret = (process.env.ADMIN_JWT_SECRET || process.env.DJANGO_SECRET_KEY || '').trim();
  if (envSecret && !envSecret.startsWith('CHANGE_ME')) {
    return envSecret;
  }
  if (!store.jwtSecret) {
    store.jwtSecret = crypto.randomBytes(32).toString('hex');
    saveStore();
  }
  return store.jwtSecret;
}

interface AdminJwtPayload {
  sub: string;
  sid: string;
  scope: 'admin';
  role: string;
  iat: number;
  exp: number;
}

function signAdminJwt(payload: { sub: string; sid: string; role: string }, ttlSeconds = 86400 * 7): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: AdminJwtPayload = {
    sub: payload.sub,
    sid: payload.sid,
    scope: 'admin',
    role: payload.role,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', getExpressJwtSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyAdminJwt(token: string): AdminJwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', getExpressJwtSecret())
    .update(data)
    .digest('base64url');
  try {
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as AdminJwtPayload;
    if (
      payload.scope !== 'admin' ||
      !payload.sub ||
      !payload.sid ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 <= Date.now()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

type RequiredPermissionSpec = AdminPermissionKey | AdminPermissionKey[] | 'primary_only';

function recordExpressRoleAudit(actor: string, action: string, target: string, details: string): void {
  store.roleAuditLogs.unshift({
    id: `rlog-${crypto.randomUUID().slice(0, 10)}`,
    timestamp: nowIso(),
    actor,
    action,
    target,
    details,
  });
  if (store.roleAuditLogs.length > 300) store.roleAuditLogs.length = 300;
}

function resolveHttpCrudVerb(method: string): AdminCrudAction {
  const m = method.toUpperCase();
  if (m === 'POST') return 'create';
  if (m === 'PUT' || m === 'PATCH') return 'edit';
  if (m === 'DELETE') return 'delete';
  return 'view';
}

function authorizeExpressAdmin(
  req: Request,
  res: Response,
  requiredPermission?: RequiredPermissionSpec,
  options?: {
    crudAction?: AdminCrudAction | false;
    adminAction?: AdminStandaloneActionKey;
  },
): { account: StoredAdminAccount; session: StoredAdminSession } | null {
  const authHeader = (req.header('Authorization') || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({ detail: 'احراز هویت مدیریتی برای دسترسی به این بخش الزامی است.' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ detail: 'توکن احراز هویت معتبر نیست.' });
    return null;
  }

  if (token.startsWith('kashaneh_jwt_') || token.startsWith('kashaneh_otp_jwt_')) {
    res.status(403).json({ detail: 'فقط مدیران مجاز به دسترسی به این بخش هستند.' });
    return null;
  }

  const payload = verifyAdminJwt(token);
  if (!payload) {
    res.status(401).json({ detail: 'نشست مدیریتی نامعتبر یا منقضی شده است.' });
    return null;
  }

  const session = store.adminSessions.find((s) => s.id === payload.sid && s.adminId === payload.sub);
  if (!session || session.isRevoked || new Date(session.expiresAt).getTime() <= Date.now()) {
    res.status(401).json({ detail: 'نشست مدیریتی لغو یا منقضی شده است.' });
    return null;
  }

  const account = store.adminAccounts.find((a) => a.id === payload.sub);
  if (!account || !account.isActive) {
    res.status(403).json({ detail: 'حساب مدیریتی غیرفعال یا یافت نشد.' });
    return null;
  }

  const rbac = resolveExpressAdminRbac(account, store.adminRoles, ADMIN_PERMISSION_KEYS);

  if (!account.isPrimaryAdmin && options?.adminAction) {
    if (!rbac.actionPermissions[options.adminAction]) {
      res.status(403).json({ detail: 'شما مجوز اجرای این عملیات ویژه را ندارید.' });
      return null;
    }
  }

  if (!account.isPrimaryAdmin && requiredPermission) {
    if (requiredPermission === 'primary_only') {
      res.status(403).json({ detail: 'فقط مدیر اصلی سامانه به این بخش دسترسی دارد.' });
      return null;
    }
    const allowedKeys = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const matchingKeys = allowedKeys.filter((key) => rbac.permissions.includes(key));
    if (matchingKeys.length === 0) {
      res.status(403).json({ detail: 'شما مجوز دسترسی به این بخش را ندارید.' });
      return null;
    }
    const verb = options?.crudAction === false ? null : options?.crudAction || resolveHttpCrudVerb(req.method);
    if (verb) {
      const hasCrudGrant = matchingKeys.some((key) => rbac.crudPermissions[key]?.[verb] !== false);
      if (!hasCrudGrant) {
        res.status(403).json({ detail: 'سطح دسترسی عملیات در این بخش برای حساب شما مجاز نیست.' });
        return null;
      }
    }
  }

  session.lastActiveAt = nowIso();
  return { account, session };
}

function syncContactAndSiteSettings(): void {
  const s = store.siteSettings;
  const c = store.aboutContactConfig.contact;
  store.siteBrand.brandName = s.brandName;
  store.siteBrand.tagline = s.tagline;
  store.siteBrand.brandLogoUrl = s.brandLogoUrl;
  c.mainPhone = s.mainPhone;
  c.supportPhone = s.supportPhone;
  c.officePhone = s.officePhone;
  c.supportEmail = s.supportEmail;
  c.officeAddress = s.officeAddress;
  c.workingHours = s.workingHours;
  c.whatsappUrl = s.whatsappUrl;
  c.telegramUrl = s.telegramUrl;
  c.rubikaUrl = s.rubikaUrl;
  c.instagramUrl = s.instagramUrl;
  c.officeMapConfigured = s.officeMapConfigured;
  c.defaultMapCenter = s.defaultMapCenter;
  c.defaultMapZoom = s.defaultMapZoom;
}

function findStoredLocationEntry(idOrCode: string): StoredPropertyLocation | undefined {
  const clean = idOrCode.trim();
  if (!clean) return undefined;
  if (store.propertyLocations[clean]) {
    return store.propertyLocations[clean];
  }
  const lower = clean.toLowerCase();
  return Object.values(store.propertyLocations).find(
    (entry) =>
      entry.propertyId.toLowerCase() === lower ||
      (entry.code ? entry.code.toLowerCase() === lower : false),
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Serve real uploaded files cleanly (and never fall through to SPA HTML on missing files)
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));
  app.use('/uploads', (_req: Request, res: Response) => {
    res.status(404).json({ detail: 'فایل یافت نشد.' });
  });

  // --- Health ---
  app.get('/api/v1/health/', (_req, res) => {
    res.json({ ok: true, service: 'kashaneh-express', timestamp: nowIso() });
  });

  // --- Admin Auth, Sessions & RBAC Accounts ---
  app.post('/api/v1/admin/auth/login/', (req: Request, res: Response) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      return res.status(400).json({ detail: 'نام کاربری و رمز عبور مدیریت الزامی است.' });
    }
    const account = store.adminAccounts.find((a) => a.username === username);
    if (!account || !verifyAdminPassword(password, account.passwordHash)) {
      return res.status(401).json({ detail: 'نام کاربری یا رمز عبور مدیریت نادرست است.' });
    }
    if (!account.isActive) {
      return res.status(403).json({ detail: 'این حساب مدیریتی غیرفعال شده است.' });
    }

    const now = nowIso();
    const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
    const forwarded = req.header('x-forwarded-for');
    const rawIp = forwarded ? forwarded.split(',')[0].trim() : req.ip;
    const session: StoredAdminSession = {
      id: `sess-${crypto.randomUUID().slice(0, 12)}`,
      adminId: account.id,
      username: account.username,
      fullName: account.fullName,
      role: account.role,
      deviceLabel: String(req.header('user-agent') || 'مرورگر وب').slice(0, 140),
      ipMasked: maskIpServer(rawIp),
      isRevoked: false,
      expiresAt,
      lastActiveAt: now,
      createdAt: now,
    };
    account.lastLoginAt = now;
    store.adminSessions.unshift(session);
    if (store.adminSessions.length > 200) store.adminSessions.length = 200;
    saveStore();

    const access = signAdminJwt({ sub: account.id, sid: session.id, role: account.role });
    return res.json({
      access,
      refresh: access,
      sessionId: session.id,
      user: serializeAdminPublic(account),
    });
  });

  app.get('/api/v1/admin/auth/session-check/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    return res.json({
      authenticated: true,
      can_access_admin: true,
      session_id: auth.session.id,
      user: serializeAdminPublic(auth.account),
    });
  });

  app.post('/api/v1/admin/auth/logout/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    auth.session.isRevoked = true;
    saveStore();
    return res.json({ message: 'خروج از نشست مدیریت انجام شد.' });
  });

  app.get('/api/v1/admin/auth/sessions/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'primary_only')) return;
    return res.json(store.adminSessions.slice(0, 80));
  });

  app.post('/api/v1/admin/auth/sessions/:id/revoke/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'primary_only')) return;
    const session = store.adminSessions.find((s) => s.id === req.params.id && !s.isRevoked);
    if (!session) {
      return res.status(404).json({ detail: 'نشست فعال مورد نظر یافت نشد.' });
    }
    session.isRevoked = true;
    saveStore();
    return res.json({ message: 'نشست مدیریت مورد نظر لغو شد.', id: session.id });
  });

  app.get('/api/v1/admin/accounts/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'primary_only')) return;
    return res.json(store.adminAccounts.map(serializeAdminPublic));
  });

  app.post('/api/v1/admin/accounts/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const body = req.body || {};
    const username = String(body.username || '').trim().toLowerCase();
    const firstName = String(body.firstName ?? body.first_name ?? '').trim();
    const lastName = String(body.lastName ?? body.last_name ?? '').trim();
    const fullName =
      String(body.fullName || '').trim() || `${firstName} ${lastName}`.trim() || username;
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const rawRole = String(body.role || 'editor').trim();
    const isActive = body.isActive !== false && body.is_active !== false;
    const rawCustomRoleId = body.customRoleId ?? body.custom_role_id;
    const customRoleId =
      typeof rawCustomRoleId === 'string' && rawCustomRoleId.trim() ? rawCustomRoleId.trim() : null;

    if (!username || username.length < 3) {
      return res.status(400).json({ detail: 'نام کاربری معتبر با حداقل ۳ کاراکتر الزامی است.' });
    }
    if (store.adminAccounts.some((a) => a.username === username)) {
      return res.status(400).json({ detail: 'این نام کاربری قبلا ثبت شده است.' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ detail: 'رمز عبور مدیر فرعی باید حداقل ۸ کاراکتر باشد.' });
    }
    if (rawRole === 'super_admin') {
      return res.status(400).json({ detail: 'امکان ایجاد مدیر اصلی دوم وجود ندارد.' });
    }
    if (customRoleId && !store.adminRoles.some((r) => r.id === customRoleId || r.key === customRoleId)) {
      return res.status(400).json({ detail: 'نقش سفارشی انتخاب شده یافت نشد.' });
    }
    const role: StoredAdminAccount['role'] =
      rawRole === 'admin' || rawRole === 'editor' || rawRole === 'advisor' ? rawRole : 'editor';

    const rawGranular = body.granularPermissions ?? body.granular_permissions;
    const granularPermissions: StoredGranularPermissions | undefined =
      rawGranular && typeof rawGranular === 'object'
        ? {
            crud: sanitizeCrudMatrix((rawGranular as Record<string, unknown>).crud, ADMIN_PERMISSION_KEYS),
            actions: sanitizeActionPermissions((rawGranular as Record<string, unknown>).actions),
            subsections: sanitizeSubsectionPermissions((rawGranular as Record<string, unknown>).subsections),
          }
        : undefined;

    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const created: StoredAdminAccount = {
      id: `usr-admin-${crypto.randomUUID().slice(0, 8)}`,
      username,
      firstName: firstName || nameParts[0] || username,
      lastName: lastName || nameParts.slice(1).join(' ') || 'همکار',
      fullName,
      email,
      phone,
      role,
      isPrimaryAdmin: false,
      permissions: sanitizePermissionsInput(body.permissions),
      customRoleId,
      granularPermissions,
      passwordHash: hashAdminPassword(password),
      isActive,
      joinedAt: nowIso(),
    };
    store.adminAccounts.push(created);
    recordExpressRoleAudit(
      auth.account.username,
      'ایجاد حساب مدیر',
      created.username,
      `ایجاد حساب با نقش ${created.customRoleId || created.role}`,
    );
    saveStore();
    return res.status(201).json(serializeAdminPublic(created));
  });

  app.patch('/api/v1/admin/accounts/:id/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const target = store.adminAccounts.find((a) => a.id === req.params.id);
    if (!target) {
      return res.status(404).json({ detail: 'حساب مدیر یافت نشد.' });
    }
    const body = req.body || {};
    const nextUsername =
      typeof body.username === 'string' && body.username.trim()
        ? body.username.trim().toLowerCase()
        : target.username;
    if (
      nextUsername !== target.username &&
      store.adminAccounts.some((a) => a.id !== target.id && a.username === nextUsername)
    ) {
      return res.status(400).json({ detail: 'این نام کاربری قبلا ثبت شده است.' });
    }

    if (target.isPrimaryAdmin) {
      if (body.isActive === false || body.is_active === false) {
        return res.status(403).json({ detail: 'حساب مدیر اصلی سامانه قابل غیرفعال سازی نیست.' });
      }
      if (typeof body.role === 'string' && body.role !== 'super_admin') {
        return res.status(403).json({ detail: 'نقش مدیر اصلی سامانه قابل کاهش نیست.' });
      }
      target.permissions = [...ADMIN_PERMISSION_KEYS];
    } else {
      if (typeof body.role === 'string') {
        if (body.role === 'super_admin') {
          return res.status(400).json({ detail: 'امکان ارتقا به مدیر اصلی دوم وجود ندارد.' });
        }
        if (body.role === 'admin' || body.role === 'editor' || body.role === 'advisor') {
          target.role = body.role;
        }
      }
      if (body.permissions !== undefined) {
        target.permissions = sanitizePermissionsInput(body.permissions);
      }
      if ('customRoleId' in body || 'custom_role_id' in body) {
        const rawCid = body.customRoleId ?? body.custom_role_id;
        if (!rawCid) {
          target.customRoleId = null;
        } else {
          const cid = String(rawCid).trim();
          const matchedRole = store.adminRoles.find((r) => r.id === cid || r.key === cid);
          if (!matchedRole) {
            return res.status(400).json({ detail: 'نقش سفارشی انتخاب شده یافت نشد.' });
          }
          target.customRoleId = matchedRole.id;
          if (body.permissions === undefined) {
            target.permissions = sanitizePermissionsInput(matchedRole.permissions);
          }
        }
      }
      if ('granularPermissions' in body || 'granular_permissions' in body) {
        const rawGran = (body.granularPermissions ?? body.granular_permissions) as Record<string, unknown> | undefined;
        if (rawGran && typeof rawGran === 'object') {
          target.granularPermissions = {
            crud: sanitizeCrudMatrix(rawGran.crud, ADMIN_PERMISSION_KEYS),
            actions: sanitizeActionPermissions(rawGran.actions),
            subsections: sanitizeSubsectionPermissions(rawGran.subsections),
          };
        } else {
          target.granularPermissions = undefined;
        }
      }
      if (typeof body.isActive === 'boolean') {
        target.isActive = body.isActive;
      } else if (typeof body.is_active === 'boolean') {
        target.isActive = body.is_active;
      }
    }

    target.username = nextUsername;
    if (typeof body.firstName === 'string') target.firstName = body.firstName.trim();
    if (typeof body.first_name === 'string') target.firstName = body.first_name.trim();
    if (typeof body.lastName === 'string') target.lastName = body.lastName.trim();
    if (typeof body.last_name === 'string') target.lastName = body.last_name.trim();
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      target.fullName = body.fullName.trim();
    } else {
      target.fullName = `${target.firstName} ${target.lastName}`.trim() || target.username;
    }
    if (typeof body.phone === 'string') target.phone = body.phone.trim();
    if (typeof body.email === 'string') target.email = body.email.trim();
    if (typeof body.password === 'string' && body.password.trim()) {
      if (body.password.trim().length < 8) {
        return res.status(400).json({ detail: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' });
      }
      target.passwordHash = hashAdminPassword(body.password.trim());
    }

    if (!target.isActive) {
      store.adminSessions.forEach((s) => {
        if (s.adminId === target.id) s.isRevoked = true;
      });
    }
    recordExpressRoleAudit(
      auth.account.username,
      'بروزرسانی دسترسی مدیر',
      target.username,
      `بروزرسانی نقش و دسترسی های حساب ${target.username}`,
    );
    saveStore();
    return res.json(serializeAdminPublic(target));
  });

  app.delete('/api/v1/admin/accounts/:id/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const idx = store.adminAccounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ detail: 'حساب مدیر یافت نشد.' });
    }
    const target = store.adminAccounts[idx];
    if (target.isPrimaryAdmin || target.id === auth.account.id) {
      return res.status(403).json({ detail: 'حساب مدیر اصلی سامانه قابل حذف نیست.' });
    }
    store.adminAccounts.splice(idx, 1);
    store.adminSessions.forEach((s) => {
      if (s.adminId === target.id) s.isRevoked = true;
    });
    recordExpressRoleAudit(
      auth.account.username,
      'حذف حساب مدیر',
      target.username,
      `حساب مدیر ${target.username} حذف شد`,
    );
    saveStore();
    return res.json({ deleted: true, id: target.id });
  });

  // --- Custom RBAC Roles & Audit Logs ---
  const serializeExpressRole = (role: StoredAdminRole) => ({
    ...role,
    membersCount: store.adminAccounts.filter((a) => a.customRoleId === role.id).length,
  });

  app.get('/api/v1/admin/roles/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    const rbac = resolveExpressAdminRbac(auth.account, store.adminRoles, ADMIN_PERMISSION_KEYS);
    if (!auth.account.isPrimaryAdmin && !rbac.actionPermissions.assign_roles) {
      return res.status(403).json({ detail: 'فقط مدیر اصلی یا دارنده مجوز مدیریت نقش ها دسترسی دارد.' });
    }
    const sorted = [...store.adminRoles]
      .sort((a, b) => Number(b.isSystemDefault) - Number(a.isSystemDefault) || a.name.localeCompare(b.name, 'fa'))
      .map(serializeExpressRole);
    return res.json({
      results: sorted,
      permissionCatalog: ADMIN_PERMISSION_KEYS,
      crudActions: ADMIN_CRUD_ACTIONS,
      actionKeys: ADMIN_ACTION_KEYS,
      subsectionCatalog: ADMIN_SUBSECTION_CATALOG,
    });
  });

  app.post('/api/v1/admin/roles/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const name = String(body.name || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!name || name.length < 2) {
      return res.status(400).json({
        detail: 'نام نقش با حداقل ۲ کاراکتر الزامی است.',
        fieldErrors: { name: 'نام نقش الزامی است.' },
      });
    }
    const normName = normalizeRoleNameForCompare(name);
    if (store.adminRoles.some((r) => normalizeRoleNameForCompare(r.name) === normName)) {
      return res.status(400).json({ detail: 'نقشی با این عنوان قبلا ثبت شده است.' });
    }
    const suppliedKey = String(body.key ?? body.slug ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    let candidateKey = suppliedKey || `custom_${crypto.randomUUID().slice(0, 6)}`;
    while (store.adminRoles.some((r) => r.key === candidateKey)) {
      candidateKey = `custom_${crypto.randomUUID().slice(0, 6)}`;
    }
    const now = nowIso();
    const rawPerms = body.permissions ?? body.drawer_permissions;
    const created: StoredAdminRole = {
      id: `role-${crypto.randomUUID().slice(0, 8)}`,
      key: candidateKey,
      name,
      description: String(body.description || '').trim(),
      permissions: sanitizePermissionsInput(rawPerms),
      crudPermissions: sanitizeCrudMatrix(body.crudPermissions ?? body.crud_permissions, ADMIN_PERMISSION_KEYS),
      actionPermissions: sanitizeActionPermissions(body.actionPermissions ?? body.action_permissions),
      subsectionPermissions: sanitizeSubsectionPermissions(body.subsectionPermissions ?? body.subsection_permissions),
      isSystemDefault: false,
      isActive: body.isActive !== false && body.is_active !== false,
      createdAt: now,
      updatedAt: now,
    };
    store.adminRoles.push(created);
    recordExpressRoleAudit(auth.account.username, 'ایجاد نقش سفارشی', created.name, `نقش ${created.name} ایجاد شد.`);
    saveStore();
    return res.status(201).json(serializeExpressRole(created));
  });

  const updateAdminRoleHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const role = store.adminRoles.find((r) => r.id === req.params.id);
    if (!role) {
      return res.status(404).json({ detail: 'نقش مورد نظر یافت نشد.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.name === 'string') {
      const nextName = body.name.trim().replace(/\s+/g, ' ');
      if (nextName.length < 2) {
        return res.status(400).json({ detail: 'نام نقش با حداقل ۲ کاراکتر الزامی است.' });
      }
      const nextNorm = normalizeRoleNameForCompare(nextName);
      if (role.isSystemDefault && nextNorm !== normalizeRoleNameForCompare(role.name)) {
        return res.status(400).json({ detail: 'نام نقش پایه سامانه قابل تغییر نیست و فقط مجوزهای آن قابل ویرایش است.' });
      }
      if (store.adminRoles.some((r) => r.id !== role.id && normalizeRoleNameForCompare(r.name) === nextNorm)) {
        return res.status(400).json({ detail: 'نقشی با این عنوان قبلا ثبت شده است.' });
      }
      if (!role.isSystemDefault) {
        role.name = nextName;
      }
    }
    if (typeof body.description === 'string') {
      role.description = body.description.trim();
    }
    if (body.permissions !== undefined || body.drawer_permissions !== undefined) {
      role.permissions = sanitizePermissionsInput(body.permissions ?? body.drawer_permissions);
    }
    if (body.crudPermissions !== undefined || body.crud_permissions !== undefined) {
      role.crudPermissions = sanitizeCrudMatrix(body.crudPermissions ?? body.crud_permissions, ADMIN_PERMISSION_KEYS);
    }
    if (body.actionPermissions !== undefined || body.action_permissions !== undefined) {
      role.actionPermissions = sanitizeActionPermissions(body.actionPermissions ?? body.action_permissions);
    }
    if (body.subsectionPermissions !== undefined || body.subsection_permissions !== undefined) {
      role.subsectionPermissions = sanitizeSubsectionPermissions(
        body.subsectionPermissions ?? body.subsection_permissions,
      );
    }
    if (typeof body.isActive === 'boolean') role.isActive = body.isActive;
    else if (typeof body.is_active === 'boolean') role.isActive = body.is_active;
    role.updatedAt = nowIso();
    recordExpressRoleAudit(
      auth.account.username,
      role.isSystemDefault ? 'ویرایش نقش پایه سامانه' : 'ویرایش نقش سفارشی',
      role.name,
      `ماتریس دسترسی نقش ${role.name} بروزرسانی شد.`,
    );
    saveStore();
    return res.json(serializeExpressRole(role));
  };
  app.patch('/api/v1/admin/roles/:id/', updateAdminRoleHandler);
  app.put('/api/v1/admin/roles/:id/', updateAdminRoleHandler);

  app.delete('/api/v1/admin/roles/:id/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'primary_only');
    if (!auth) return;
    const idx = store.adminRoles.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ detail: 'نقش یافت نشد.' });
    const role = store.adminRoles[idx];
    if (role.isSystemDefault) {
      return res.status(403).json({ detail: 'نقش های پایه سامانه قابل حذف نیستند (فقط قابل ویرایش اند).' });
    }
    const membersCount = store.adminAccounts.filter((a) => a.customRoleId === role.id).length;
    const body = (req.body || {}) as Record<string, unknown>;
    const unassignUsers =
      String(req.query.unassign_users || '').toLowerCase() === 'true' ||
      body.unassignUsers === true ||
      body.unassign_users === true;
    const reassignRoleIdRaw =
      (typeof req.query.reassign_role_id === 'string' && req.query.reassign_role_id) ||
      body.reassignRoleId ||
      body.reassign_role_id ||
      '';
    const reassignRoleId = String(reassignRoleIdRaw || '').trim();

    let reassignedTo: StoredAdminRole | undefined;
    if (membersCount > 0) {
      if (reassignRoleId) {
        if (reassignRoleId === role.id) {
          return res.status(400).json({ detail: 'نقش مقصد نمی تواند خود نقش در حال حذف باشد.' });
        }
        reassignedTo = store.adminRoles.find((r) => r.id === reassignRoleId);
        if (!reassignedTo) {
          return res.status(400).json({ detail: 'نقش جایگزین انتخاب شده یافت نشد.' });
        }
      } else if (!unassignUsers) {
        return res.status(400).json({
          detail: `این نقش به ${membersCount} حساب مدیر اختصاص یافته است. برای حذف ایمن، آزادسازی کاربران یا انتقال به نقش دیگر را انتخاب کنید.`,
          membersCount,
        });
      }
    }

    store.adminRoles.splice(idx, 1);
    for (const acc of store.adminAccounts) {
      if (acc.customRoleId === role.id) {
        if (reassignedTo) {
          acc.customRoleId = reassignedTo.id;
          acc.permissions = sanitizePermissionsInput(reassignedTo.permissions);
        } else {
          acc.customRoleId = null;
        }
      }
    }
    recordExpressRoleAudit(
      auth.account.username,
      'حذف نقش سفارشی',
      role.name,
      `نقش ${role.name} حذف شد (کاربران متاثر: ${membersCount}).`,
    );
    saveStore();
    return res.json({ deleted: true, id: role.id, affectedUsers: membersCount });
  });

  app.get('/api/v1/admin/roles/audit/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    const rbac = resolveExpressAdminRbac(auth.account, store.adminRoles, ADMIN_PERMISSION_KEYS);
    if (!auth.account.isPrimaryAdmin && !rbac.actionPermissions.view_audit_logs) {
      return res.status(403).json({ detail: 'دسترسی به گزارش ممیزی نقش ها محدود است.' });
    }
    return res.json({ results: store.roleAuditLogs.slice(0, 120) });
  });

  // --- Per-Admin Sidebar Personalization & Panel Layout (NEVER affects RBAC) ---
  app.get('/api/v1/admin/panel-preferences/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    const pref =
      store.adminPanelPreferences[auth.account.id] ||
      createDefaultPanelPreference(auth.account.id, nowIso());
    return res.json(pref);
  });

  const updatePanelPreferencesHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const rawLayout = (body.layoutConfig ?? body.layout_config) as Record<string, unknown> | undefined;
    if (rawLayout && typeof rawLayout === 'object') {
      if ('panelBackgroundColor' in rawLayout || 'panel_background_color' in rawLayout) {
        const rawColor =
          'panelBackgroundColor' in rawLayout
            ? rawLayout.panelBackgroundColor
            : rawLayout.panel_background_color;
        const checked = normalizePanelBackgroundColor(rawColor);
        if (!checked.ok) {
          return res.status(400).json({ detail: checked.error });
        }
      }
    }
    const current =
      store.adminPanelPreferences[auth.account.id] ||
      createDefaultPanelPreference(auth.account.id, nowIso());
    const updated = sanitizePanelPreferencePatch(current, body, nowIso());
    store.adminPanelPreferences[auth.account.id] = updated;
    saveStore();
    return res.json(updated);
  };
  app.put('/api/v1/admin/panel-preferences/', updatePanelPreferencesHandler);
  app.patch('/api/v1/admin/panel-preferences/', updatePanelPreferencesHandler);

  app.post('/api/v1/admin/panel-preferences/reset/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res);
    if (!auth) return;
    const reset = createDefaultPanelPreference(auth.account.id, nowIso());
    store.adminPanelPreferences[auth.account.id] = reset;
    saveStore();
    return res.json(reset);
  });

  // --- Sync active catalog from central authoritative store ---
  app.post('/api/v1/sync/catalog/', (_req: Request, res: Response) => {
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json({
      ok: true,
      count: store.catalogContext.length,
      source: 'central_store',
    });
  });

  function resolveCallerHasConfidentialPerm(req: Request): boolean {
    const authHeader = (req.header('Authorization') || '').trim();
    if (!authHeader.toLowerCase().startsWith('bearer ')) return false;
    const payload = verifyAdminJwt(authHeader.slice(7).trim());
    if (!payload) return false;
    const acc = store.adminAccounts.find((a) => a.id === payload.sub && a.isActive);
    if (!acc) return false;
    if (acc.isPrimaryAdmin) return true;
    const rbac = resolveExpressAdminRbac(acc, store.adminRoles, ADMIN_PERMISSION_KEYS);
    return rbac.permissions.includes('confidential');
  }

  function findExpressPropertyByRef(ref: string): StoredPropertyRecord | undefined {
    const clean = ref.trim();
    const lower = clean.toLowerCase();
    return store.properties.find(
      (p) =>
        p.id === clean ||
        p.code.toLowerCase() === lower ||
        p.slug.toLowerCase() === lower,
    );
  }

  function parseNumericOpt(val: unknown): number | undefined {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Number(val);
    return Number.isFinite(n) ? n : undefined;
  }

  function buildSlugFromTitleAndCode(title: string, code: string): string {
    const safeTitle = title
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]+/gu, '')
      .replace(/\s+/g, '-')
      .slice(0, 60);
    const safeCode = code.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    return `${safeCode}${safeTitle ? `-${safeTitle}` : ''}`.replace(/-+/g, '-');
  }

  function sanitizePropertyImagesInput(raw: unknown): StoredPropertyRecord['images'] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((img) => img && typeof (img as Record<string, unknown>).url === 'string')
      .map((img, idx) => {
        const rec = img as Record<string, unknown>;
        return {
          id: rec.id ? String(rec.id) : `img-${crypto.randomUUID().slice(0, 8)}`,
          url: String(rec.url || '').trim(),
          alt: String(rec.alt || '').trim(),
          isPrimary: rec.isPrimary !== undefined ? Boolean(rec.isPrimary) : idx === 0,
          order: typeof rec.order === 'number' ? rec.order : idx + 1,
        };
      });
  }

  // --- Public Authoritative Catalog, Categories, Locations, Filter Ranges & Detail ---
  app.get('/api/v1/categories/', (_req: Request, res: Response) => {
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    return res.json(computeExpressCategorySummaries(store.properties, store.prefixConfigs));
  });

  app.get('/api/v1/locations/available/', (_req: Request, res: Response) => {
    return res.json(computeExpressAvailableLocations(store.properties));
  });

  app.get('/api/v1/properties/featured/', (req: Request, res: Response) => {
    const resPage = searchAndFilterExpressProperties(
      store.properties,
      req.query as Record<string, unknown>,
      { forceActiveOnly: true, onlySpecialDefault: true },
    );
    return res.json({
      count: resPage.count,
      page: resPage.page,
      pageSize: resPage.pageSize,
      totalPages: resPage.totalPages,
      results: resPage.items.map(serializePublicProperty),
    });
  });

  app.get('/api/v1/properties/filter-ranges/', (req: Request, res: Response) => {
    const dealType = typeof req.query.deal_type === 'string' ? req.query.deal_type : typeof req.query.dealType === 'string' ? req.query.dealType : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    return res.json(computeExpressFilterRanges(store.properties, dealType, category));
  });

  app.get('/api/v1/properties/', (req: Request, res: Response) => {
    const resPage = searchAndFilterExpressProperties(
      store.properties,
      req.query as Record<string, unknown>,
      { forceActiveOnly: true },
    );
    return res.json({
      count: resPage.count,
      page: resPage.page,
      pageSize: resPage.pageSize,
      totalPages: resPage.totalPages,
      results: resPage.items.map(serializePublicProperty),
    });
  });

  // --- Neshan Map Locations: Public Approximate (NEVER exposes exact coordinates) ---
  app.get('/api/v1/properties/:idOrCode/location/', (req: Request, res: Response) => {
    const idOrCode = String(req.params.idOrCode || '').trim();
    if (!idOrCode) {
      return res.status(400).json({ detail: 'شناسه یا کد ملک الزامی است.' });
    }
    const prop = findExpressPropertyByRef(idOrCode);
    if (prop && (prop.isDeleted || prop.status !== 'active')) {
      return res.status(404).json({ detail: 'ملک فعال مورد نظر یافت نشد.' });
    }
    const pubZoneRadius =
      typeof prop?.publicZoneRadiusMeters === 'number' && Number.isFinite(prop.publicZoneRadiusMeters)
        ? Math.max(150, Math.min(5000, Math.round(prop.publicZoneRadiusMeters)))
        : 600;
    const pubZonePoly = Array.isArray(prop?.publicZonePolygon) ? prop.publicZonePolygon : [];
    const stored = findStoredLocationEntry(prop?.id || idOrCode);
    if (stored) {
      if (
        !stored.locationSelected ||
        (stored.publicLatitude === null && (prop?.publicLatitude ?? null) === null) ||
        (stored.publicLongitude === null && (prop?.publicLongitude ?? null) === null)
      ) {
        return res.json({
          propertyId: stored.propertyId,
          locationSelected: false,
          publicLatitude: null,
          publicLongitude: null,
          publicZoneRadiusMeters: pubZoneRadius,
          publicZonePolygon: [],
          isApproximate: true,
          explicitlyCleared: true,
        });
      }
      const effPubLat =
        typeof prop?.publicLatitude === 'number'
          ? Number(prop.publicLatitude.toFixed(2))
          : stored.publicLatitude;
      const effPubLng =
        typeof prop?.publicLongitude === 'number'
          ? Number(prop.publicLongitude.toFixed(2))
          : stored.publicLongitude;
      return res.json({
        propertyId: stored.propertyId,
        locationSelected: true,
        publicLatitude: effPubLat,
        publicLongitude: effPubLng,
        publicZoneRadiusMeters: pubZoneRadius,
        publicZonePolygon: pubZonePoly,
        isApproximate: true,
      });
    }

    if (
      prop &&
      prop.locationSelected &&
      typeof prop.publicLatitude === 'number' &&
      typeof prop.publicLongitude === 'number'
    ) {
      return res.json({
        propertyId: prop.id,
        locationSelected: true,
        publicLatitude: Number(prop.publicLatitude.toFixed(2)),
        publicLongitude: Number(prop.publicLongitude.toFixed(2)),
        publicZoneRadiusMeters: pubZoneRadius,
        publicZonePolygon: pubZonePoly,
        isApproximate: true,
      });
    }

    return res.json({
      propertyId: prop?.id || idOrCode,
      locationSelected: false,
      publicLatitude: null,
      publicLongitude: null,
      publicZoneRadiusMeters: pubZoneRadius,
      publicZonePolygon: [],
      isApproximate: true,
    });
  });

  app.get('/api/v1/properties/:idOrSlug/', (req: Request, res: Response) => {
    const ref = String(req.params.idOrSlug || '').trim();
    const prop = findExpressPropertyByRef(ref);
    if (!prop || prop.isDeleted || prop.status !== 'active') {
      return res.status(404).json({ detail: 'ملک فعال مورد نظر یافت نشد.' });
    }
    prop.viewsCount = (prop.viewsCount || 0) + 1;
    saveStore();
    return res.json(serializePublicProperty(prop));
  });

  // --- Admin Analytics Overview & Unified Properties CRUD ---
  app.get('/api/v1/admin/analytics/overview/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['overview', 'reports'], { crudAction: 'view' })) return;
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : typeof req.query.start_date === 'string' ? req.query.start_date : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : typeof req.query.end_date === 'string' ? req.query.end_date : undefined;
    return res.json(
      buildExpressAdminOverview({
        properties: store.properties,
        requests: store.customerRequests,
        usersCount: store.adminAccounts.length + store.userLoginEvents.length,
        startDate,
        endDate,
      }),
    );
  });

  app.get('/api/v1/admin/properties/pending-deletion/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'properties', { crudAction: 'view' })) return;
    const includeConf = resolveCallerHasConfidentialPerm(req);
    const items = store.properties
      .filter((p) => !p.isDeleted && p.status === 'pending_deletion')
      .map((p) => serializeAdminProperty(p, store.propertyConfidentials, includeConf));
    return res.json({ count: items.length, results: items });
  });

  app.post('/api/v1/admin/properties/bulk-status/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'edit' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const rawIds = body.propertyIds ?? body.property_ids;
    const nextStatus = String(body.status || '').trim() as ExpressPropertyStatus;
    const validStatuses = new Set(['active', 'inactive', 'sold', 'rented', 'pending_deletion', 'archived']);
    if (!Array.isArray(rawIds) || rawIds.length === 0 || !validStatuses.has(nextStatus)) {
      return res.status(400).json({ detail: 'فهرست املاک و وضعیت جدید معتبر الزامی است.' });
    }
    const idSet = new Set(rawIds.map((x) => String(x || '').trim()));
    const ts = nowIso();
    let updatedCount = 0;
    for (const p of store.properties) {
      if (!p.isDeleted && idSet.has(p.id)) {
        p.status = nextStatus;
        p.updatedAt = ts;
        p.version = (p.version || 1) + 1;
        if (nextStatus === 'pending_deletion') {
          p.deletionCountdownDays = 1;
          p.deletionDeadlineAt = new Date(Date.now() + 86_400_000).toISOString();
        } else {
          p.deletionCountdownDays = undefined;
          p.deletionDeadlineAt = undefined;
        }
        updatedCount += 1;
      }
    }
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json({ updated_count: updatedCount, updatedCount, status: nextStatus });
  });

  app.get('/api/v1/admin/properties/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['properties', 'ad_templates', 'bots'], { crudAction: 'view' })) return;
    const includeConf = resolveCallerHasConfidentialPerm(req);
    const includeDeleted = ['1', 'true', 'yes'].includes(
      String(req.query.include_deleted ?? req.query.includeDeleted ?? '').trim().toLowerCase(),
    );
    const statusFilter = String(req.query.status || '').trim();
    const catFilter = String(req.query.category || '').trim();
    const q = String(req.query.search ?? req.query.q ?? '').trim().toLowerCase();

    let list = includeDeleted ? [...store.properties] : store.properties.filter((p) => !p.isDeleted);
    if (statusFilter && statusFilter !== 'all') {
      list = list.filter((p) => p.status === statusFilter);
    }
    if (catFilter && catFilter !== 'all') {
      list = list.filter((p) => p.category === catFilter);
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q),
      );
    }
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const results = list.map((p) => serializeAdminProperty(p, store.propertyConfidentials, includeConf));
    return res.json({ count: results.length, results });
  });

  app.post('/api/v1/admin/properties/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'create' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const idemKey = String(req.header('Idempotency-Key') ?? body.idempotency_key ?? '').trim();
    const payloadHash = hashPayloadCanonical(body);
    if (idemKey) {
      const idem = checkExpressIdempotency(
        store.idempotencyRecords,
        `property_create:${auth.account.id}`,
        idemKey,
        payloadHash,
      );
      if (idem.action === 'conflict') {
        return res.status(409).json({
          detail: 'این کلید Idempotency قبلا با اطلاعات متفاوت ارسال شده است.',
          code: 'idempotency_conflict',
        });
      }
      if (idem.action === 'replay') {
        return res.status(idem.statusCode).json(idem.responseBody);
      }
    }

    const title = String(body.title || '').trim();
    if (!title) {
      return res.status(400).json({ detail: 'عنوان ملک الزامی است.' });
    }
    const category = String(body.category || 'apartment').trim() || 'apartment';
    const dealType = (String(body.dealType ?? body.deal_type ?? 'sale').trim() || 'sale') as ExpressDealType;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const matchedCfg = store.prefixConfigs.find((c) => !c.isDeleted && c.category === category);
    const requestedPrefix = String(body.prefix || matchedCfg?.prefix || 'PRO').trim().toUpperCase();
    const requestedCode = String(body.code || '').trim().toUpperCase();
    const propId = String(body.id || '').trim() || `prop-${crypto.randomUUID().slice(0, 8)}`;

    if (
      requestedCode &&
      store.properties.some((p) => !p.isDeleted && p.code.toLowerCase() === requestedCode.toLowerCase())
    ) {
      return res.status(409).json({ detail: `کد ملک ${requestedCode} قبلا ثبت شده است.` });
    }

    const allocated = allocateExpressPropertyCode(
      store.prefixConfigs,
      store.codeHistory,
      {
        category,
        prefix: requestedPrefix,
        code: requestedCode,
        propertyId: propId,
        propertyTitle: title,
        actor: auth.account.fullName || auth.account.username,
      },
      nowIso(),
    );
    const finalCode = requestedCode || allocated.entry.code;
    const rawSlug = String(body.slug || '').trim();
    let finalSlug = rawSlug || buildSlugFromTitleAndCode(title, finalCode);
    if (store.properties.some((p) => !p.isDeleted && p.slug.toLowerCase() === finalSlug.toLowerCase())) {
      finalSlug = `${finalSlug}-${crypto.randomUUID().slice(0, 4)}`;
    }

    const ts = nowIso();
    const area = parseNumericOpt(body.area);
    const landArea = parseNumericOpt(body.landArea ?? body.land_area);
    const price = Number(body.price || 0) || 0;
    const deposit = Number(body.deposit || 0) || 0;
    const monthlyRent = Number(body.monthlyRent ?? body.monthly_rent ?? 0) || 0;
    const effectiveArea = area ?? landArea ?? 0;
    const pricePerMeter =
      parseNumericOpt(body.pricePerMeter ?? body.price_per_meter) ??
      (price > 0 && effectiveArea > 0 ? Math.round(price / effectiveArea) : 0);

    let locSelected = Boolean(body.locationSelected ?? body.location_selected);
    let pubLat: number | null = null;
    let pubLng: number | null = null;
    const coordsObj = (body.coordinates && typeof body.coordinates === 'object' ? body.coordinates : {}) as Record<string, unknown>;
    const rawLat = body.latitude ?? body.lat ?? coordsObj.lat;
    const rawLng = body.longitude ?? body.lng ?? coordsObj.lng;
    const explicitPubLat = body.publicLatitude ?? body.public_latitude;
    const explicitPubLng = body.publicLongitude ?? body.public_longitude;
    const hasExplicitPubCoords =
      explicitPubLat !== undefined &&
      explicitPubLng !== undefined &&
      explicitPubLat !== null &&
      explicitPubLng !== null &&
      String(explicitPubLat).trim() !== '' &&
      String(explicitPubLng).trim() !== '';
    if (hasExplicitPubCoords) {
      const pubChecked = validateAndCoarsenCoords(explicitPubLat, explicitPubLng);
      if (pubChecked.ok) {
        pubLat = pubChecked.publicLatitude;
        pubLng = pubChecked.publicLongitude;
      }
    }
    if (rawLat !== undefined && rawLng !== undefined && rawLat !== null && rawLng !== null && rawLat !== '' && rawLng !== '') {
      const checked = validateAndCoarsenCoords(rawLat, rawLng);
      if (checked.ok) {
        locSelected = true;
        if (pubLat === null || pubLng === null) {
          pubLat = checked.publicLatitude;
          pubLng = checked.publicLongitude;
        }
        store.propertyLocations[propId] = {
          propertyId: propId,
          code: finalCode,
          locationSelected: true,
          latitude: checked.latitude,
          longitude: checked.longitude,
          publicLatitude: pubLat,
          publicLongitude: pubLng,
          updatedAt: ts,
        };
      }
    }
    const rawZoneRadius = Number(body.publicZoneRadiusMeters ?? body.public_zone_radius_meters);
    const publicZoneRadiusMeters =
      Number.isFinite(rawZoneRadius) && rawZoneRadius >= 150
        ? Math.min(5000, Math.round(rawZoneRadius))
        : 600;
    const publicZonePolygon = sanitizePolygonPoints(body.publicZonePolygon ?? body.public_zone_polygon);

    const created: StoredPropertyRecord = {
      id: propId,
      code: finalCode,
      prefix: matchedCfg?.prefix || requestedPrefix,
      slug: finalSlug,
      title,
      dealType,
      category,
      status: ((String(body.status || 'active').trim() || 'active') as ExpressPropertyStatus),
      version: 1,
      price,
      deposit,
      monthlyRent,
      pricePerMeter,
      area,
      landArea,
      bedrooms: parseNumericOpt(body.bedrooms),
      bathrooms: parseNumericOpt(body.bathrooms),
      floor: parseNumericOpt(body.floor),
      totalFloors: parseNumericOpt(body.totalFloors ?? body.total_floors),
      yearBuilt: parseNumericOpt(body.yearBuilt ?? body.year_built),
      direction: typeof body.direction === 'string' ? body.direction : undefined,
      documentType: typeof body.documentType === 'string' ? body.documentType : typeof body.document_type === 'string' ? body.document_type : undefined,
      habitable: typeof body.habitable === 'boolean' ? body.habitable : undefined,
      carAccessibleAlley: typeof body.carAccessibleAlley === 'boolean' ? body.carAccessibleAlley : undefined,
      hasVilla: typeof body.hasVilla === 'boolean' ? body.hasVilla : undefined,
      fruitGarden: typeof body.fruitGarden === 'boolean' ? body.fruitGarden : undefined,
      plantableLand: typeof body.plantableLand === 'boolean' ? body.plantableLand : undefined,
      waterChannelsCount: parseNumericOpt(body.waterChannelsCount ?? body.water_channels_count),
      utilities: Array.isArray(body.utilities) ? body.utilities.map((x) => String(x)) : undefined,
      equipment: Array.isArray(body.equipment) ? body.equipment.map((x) => String(x)) : undefined,
      city: String(body.city || 'تبریز').trim() || 'تبریز',
      province: String(body.province || 'آذربایجان شرقی').trim() || 'آذربایجان شرقی',
      district: String(body.district || '').trim(),
      publicLocationLabel: String(body.publicLocationLabel ?? body.public_location_label ?? '').trim(),
      locationSelected: locSelected,
      publicLatitude: pubLat,
      publicLongitude: pubLng,
      publicZoneRadiusMeters,
      publicZonePolygon,
      boundaryPolygon: sanitizePolygonPoints(body.boundaryPolygon ?? body.boundary_polygon),
      description: String(body.description || '').trim(),
      features: Array.isArray(body.features) ? body.features.map((x) => String(x)) : [],
      images: sanitizePropertyImagesInput(body.images),
      videoUrl: typeof body.videoUrl === 'string' ? body.videoUrl.trim() : typeof body.video_url === 'string' ? body.video_url.trim() : undefined,
      videoTitle: typeof body.videoTitle === 'string' ? body.videoTitle.trim() : typeof body.video_title === 'string' ? body.video_title.trim() : undefined,
      advisor: {
        id: auth.account.id,
        name: auth.account.fullName || 'دفتر مرکزی املاک کاشانه',
        title: 'کارشناس رسمی املاک کاشانه',
        phone: store.siteSettings.mainPhone || '',
        email: store.siteSettings.supportEmail || '',
      },
      assigneeName: typeof body.assigneeName === 'string' ? body.assigneeName : auth.account.fullName,
      isFeatured: Boolean(body.isFeatured ?? body.is_featured),
      viewsCount: 0,
      registrationDate:
        typeof (body.registrationDate ?? body.registration_date ?? body.expiresAt ?? body.expires_at) === 'string' &&
        String(body.registrationDate ?? body.registration_date ?? body.expiresAt ?? body.expires_at).trim()
          ? String(body.registrationDate ?? body.registration_date ?? body.expiresAt ?? body.expires_at).trim()
          : ts.slice(0, 10),
      expiresAt:
        typeof (body.expiresAt ?? body.expires_at ?? body.registrationDate ?? body.registration_date) === 'string' &&
        String(body.expiresAt ?? body.expires_at ?? body.registrationDate ?? body.registration_date).trim()
          ? String(body.expiresAt ?? body.expires_at ?? body.registrationDate ?? body.registration_date).trim()
          : ts.slice(0, 10),
      seoTitle: typeof body.seoTitle === 'string' ? body.seoTitle : undefined,
      seoDescription: typeof body.seoDescription === 'string' ? body.seoDescription : undefined,
      seoKeywords: Array.isArray(body.seoKeywords) ? body.seoKeywords.map((x) => String(x)) : undefined,
      ogTitle: typeof body.ogTitle === 'string' ? body.ogTitle : undefined,
      ogDescription: typeof body.ogDescription === 'string' ? body.ogDescription : undefined,
      ogImageUrl: typeof body.ogImageUrl === 'string' ? body.ogImageUrl : undefined,
      canonicalUrl: typeof body.canonicalUrl === 'string' ? body.canonicalUrl : undefined,
      schemaType: typeof body.schemaType === 'string' ? body.schemaType : undefined,
      noIndex: typeof body.noIndex === 'boolean' ? body.noIndex : undefined,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: ts,
      updatedAt: ts,
    };

    const rawConf = (body.confidential && typeof body.confidential === 'object' ? body.confidential : {}) as Record<string, unknown>;
    const confMeta = rawConf.geoMetadata ?? rawConf.geo_metadata;
    store.propertyConfidentials[propId] = {
      ownerName: String(rawConf.ownerName ?? '').trim(),
      ownerPhone: String(rawConf.ownerPhone ?? '').trim(),
      exactAddress: String(rawConf.exactAddress ?? '').trim(),
      geoMetadata:
        confMeta && typeof confMeta === 'object'
          ? (confMeta as Record<string, unknown>)
          : undefined,
      parcelPolygon: sanitizePolygonPoints(rawConf.parcelPolygon ?? rawConf.parcel_polygon),
      internalNotes: String(rawConf.internalNotes ?? '').trim(),
      negotiationHistory: Array.isArray(rawConf.negotiationHistory)
        ? (rawConf.negotiationHistory as StoredPropertyConfidential['negotiationHistory'])
        : [],
    };

    store.properties.unshift(created);
    syncCatalogContextFromProperties(store);
    const includeConf = auth.account.isPrimaryAdmin || resolveExpressAdminRbac(auth.account, store.adminRoles, ADMIN_PERMISSION_KEYS).permissions.includes('confidential');
    const serialized = serializeAdminProperty(created, store.propertyConfidentials, includeConf);
    if (idemKey) {
      storeExpressIdempotencyResult(store.idempotencyRecords, {
        scopeKey: `property_create:${auth.account.id}`,
        idempotencyKey: idemKey,
        requestHash: payloadHash,
        statusCode: 201,
        responseBody: serialized,
        createdAt: ts,
      });
    }
    saveStore();
    return res.status(201).json(serialized);
  });

  app.get('/api/v1/admin/properties/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['properties', 'confidential'], { crudAction: 'view' })) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    const includeConf = resolveCallerHasConfidentialPerm(req);
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, includeConf));
  });

  const updateExpressPropertyHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const vCheck = checkExpressVersionLock(
      prop.version || 1,
      body.expectedVersion ?? body.expected_version ?? body.version,
    );
    if (!vCheck.ok) {
      return res.status(409).json({
        detail: 'این ملک همزمان توسط کاربر دیگری ویرایش شده است. لطفا صفحه را بروزرسانی کنید.',
        code: 'version_conflict',
        current_version: vCheck.currentVersion,
        expected_version: vCheck.expectedVersion,
      });
    }

    if (typeof body.title === 'string' && body.title.trim()) prop.title = body.title.trim();
    if (typeof body.dealType === 'string' && body.dealType.trim()) prop.dealType = body.dealType.trim() as ExpressDealType;
    if (typeof body.deal_type === 'string' && body.deal_type.trim()) prop.dealType = body.deal_type.trim() as ExpressDealType;
    if (typeof body.category === 'string' && body.category.trim()) prop.category = body.category.trim();
    if (typeof body.status === 'string' && body.status.trim()) prop.status = body.status.trim() as ExpressPropertyStatus;
    if (body.price !== undefined) prop.price = Number(body.price || 0) || 0;
    if (body.deposit !== undefined) prop.deposit = Number(body.deposit || 0) || 0;
    if (body.monthlyRent !== undefined || body.monthly_rent !== undefined) {
      prop.monthlyRent = Number(body.monthlyRent ?? body.monthly_rent ?? 0) || 0;
    }
    if ('area' in body) prop.area = parseNumericOpt(body.area);
    if ('landArea' in body || 'land_area' in body) prop.landArea = parseNumericOpt(body.landArea ?? body.land_area);
    const effectiveArea = prop.area ?? prop.landArea ?? 0;
    if (body.pricePerMeter !== undefined || body.price_per_meter !== undefined) {
      prop.pricePerMeter = Number(body.pricePerMeter ?? body.price_per_meter ?? 0) || 0;
    } else if (prop.price > 0 && effectiveArea > 0) {
      prop.pricePerMeter = Math.round(prop.price / effectiveArea);
    }
    if ('bedrooms' in body) prop.bedrooms = parseNumericOpt(body.bedrooms);
    if ('bathrooms' in body) prop.bathrooms = parseNumericOpt(body.bathrooms);
    if ('floor' in body) prop.floor = parseNumericOpt(body.floor);
    if ('totalFloors' in body || 'total_floors' in body) prop.totalFloors = parseNumericOpt(body.totalFloors ?? body.total_floors);
    if ('yearBuilt' in body || 'year_built' in body) prop.yearBuilt = parseNumericOpt(body.yearBuilt ?? body.year_built);
    if ('direction' in body) prop.direction = typeof body.direction === 'string' ? body.direction : undefined;
    if ('documentType' in body || 'document_type' in body) {
      const dt = body.documentType ?? body.document_type;
      prop.documentType = typeof dt === 'string' ? dt : undefined;
    }
    if ('habitable' in body) prop.habitable = typeof body.habitable === 'boolean' ? body.habitable : undefined;
    if ('carAccessibleAlley' in body) prop.carAccessibleAlley = typeof body.carAccessibleAlley === 'boolean' ? body.carAccessibleAlley : undefined;
    if ('hasVilla' in body) prop.hasVilla = typeof body.hasVilla === 'boolean' ? body.hasVilla : undefined;
    if ('fruitGarden' in body) prop.fruitGarden = typeof body.fruitGarden === 'boolean' ? body.fruitGarden : undefined;
    if ('plantableLand' in body) prop.plantableLand = typeof body.plantableLand === 'boolean' ? body.plantableLand : undefined;
    if ('waterChannelsCount' in body || 'water_channels_count' in body) {
      prop.waterChannelsCount = parseNumericOpt(body.waterChannelsCount ?? body.water_channels_count);
    }
    if (Array.isArray(body.utilities)) prop.utilities = body.utilities.map((x) => String(x));
    if (Array.isArray(body.equipment)) prop.equipment = body.equipment.map((x) => String(x));
    if (typeof body.city === 'string' && body.city.trim()) prop.city = body.city.trim();
    if (typeof body.province === 'string' && body.province.trim()) prop.province = body.province.trim();
    if (typeof body.district === 'string') prop.district = body.district.trim();
    if (typeof body.publicLocationLabel === 'string' || typeof body.public_location_label === 'string') {
      prop.publicLocationLabel = String(body.publicLocationLabel ?? body.public_location_label ?? '').trim();
    }
    if (typeof body.description === 'string') prop.description = body.description.trim();
    if (Array.isArray(body.features)) prop.features = body.features.map((x) => String(x));
    if (Array.isArray(body.images)) prop.images = sanitizePropertyImagesInput(body.images);
    if ('videoUrl' in body || 'video_url' in body) {
      const vu = body.videoUrl ?? body.video_url;
      prop.videoUrl = typeof vu === 'string' && vu.trim() ? vu.trim() : undefined;
    }
    if ('videoTitle' in body || 'video_title' in body) {
      const vt = body.videoTitle ?? body.video_title;
      prop.videoTitle = typeof vt === 'string' && vt.trim() ? vt.trim() : undefined;
    }
    if (typeof body.assigneeName === 'string') prop.assigneeName = body.assigneeName.trim();
    if (typeof body.isFeatured === 'boolean' || typeof body.is_featured === 'boolean') {
      prop.isFeatured = Boolean(body.isFeatured ?? body.is_featured);
    }
    if ('registrationDate' in body || 'registration_date' in body) {
      const rd = body.registrationDate ?? body.registration_date;
      if (typeof rd === 'string' && rd.trim()) {
        prop.registrationDate = rd.trim();
        if (!('expiresAt' in body) && !('expires_at' in body)) {
          prop.expiresAt = rd.trim();
        }
      }
    }
    if ('expiresAt' in body || 'expires_at' in body) {
      const ea = body.expiresAt ?? body.expires_at;
      if (typeof ea === 'string' && ea.trim()) {
        prop.expiresAt = ea.trim();
        if (!('registrationDate' in body) && !('registration_date' in body)) {
          prop.registrationDate = ea.trim();
        }
      }
    }
    if ('seoTitle' in body) prop.seoTitle = typeof body.seoTitle === 'string' ? body.seoTitle : undefined;
    if ('seoDescription' in body) prop.seoDescription = typeof body.seoDescription === 'string' ? body.seoDescription : undefined;
    if (Array.isArray(body.seoKeywords)) prop.seoKeywords = body.seoKeywords.map((x) => String(x));
    if ('ogTitle' in body) prop.ogTitle = typeof body.ogTitle === 'string' ? body.ogTitle : undefined;
    if ('ogDescription' in body) prop.ogDescription = typeof body.ogDescription === 'string' ? body.ogDescription : undefined;
    if ('ogImageUrl' in body) prop.ogImageUrl = typeof body.ogImageUrl === 'string' ? body.ogImageUrl : undefined;
    if ('canonicalUrl' in body) prop.canonicalUrl = typeof body.canonicalUrl === 'string' ? body.canonicalUrl : undefined;
    if ('schemaType' in body) prop.schemaType = typeof body.schemaType === 'string' ? body.schemaType : undefined;
    if (typeof body.noIndex === 'boolean') prop.noIndex = body.noIndex;

    const coordsObj = (body.coordinates && typeof body.coordinates === 'object' ? body.coordinates : {}) as Record<string, unknown>;
    const rawLat = body.latitude ?? body.lat ?? coordsObj.lat;
    const rawLng = body.longitude ?? body.lng ?? coordsObj.lng;
    const ts = nowIso();
    const explicitPubLat = body.publicLatitude ?? body.public_latitude;
    const explicitPubLng = body.publicLongitude ?? body.public_longitude;
    let updatedExplicitPub = false;
    if (
      explicitPubLat !== undefined &&
      explicitPubLng !== undefined &&
      explicitPubLat !== null &&
      explicitPubLng !== null &&
      String(explicitPubLat).trim() !== '' &&
      String(explicitPubLng).trim() !== ''
    ) {
      const pubChecked = validateAndCoarsenCoords(explicitPubLat, explicitPubLng);
      if (pubChecked.ok) {
        prop.publicLatitude = pubChecked.publicLatitude;
        prop.publicLongitude = pubChecked.publicLongitude;
        updatedExplicitPub = true;
      }
    }
    if (rawLat !== undefined && rawLng !== undefined && rawLat !== null && rawLng !== null && rawLat !== '' && rawLng !== '') {
      const checked = validateAndCoarsenCoords(rawLat, rawLng);
      if (checked.ok) {
        prop.locationSelected = true;
        // Preserve explicitly customized public coordinates; only auto-fill if unset
        if (!updatedExplicitPub && (prop.publicLatitude === null || prop.publicLongitude === null)) {
          prop.publicLatitude = checked.publicLatitude;
          prop.publicLongitude = checked.publicLongitude;
        }
        store.propertyLocations[prop.id] = {
          propertyId: prop.id,
          code: prop.code,
          locationSelected: true,
          latitude: checked.latitude,
          longitude: checked.longitude,
          publicLatitude: prop.publicLatitude ?? checked.publicLatitude,
          publicLongitude: prop.publicLongitude ?? checked.publicLongitude,
          updatedAt: ts,
        };
      }
    } else if (updatedExplicitPub && store.propertyLocations[prop.id]) {
      // Editing public approximate zone must NEVER alter confidential exact coords
      store.propertyLocations[prop.id] = {
        ...store.propertyLocations[prop.id],
        publicLatitude: prop.publicLatitude,
        publicLongitude: prop.publicLongitude,
        updatedAt: ts,
      };
    }

    if ('publicZoneRadiusMeters' in body || 'public_zone_radius_meters' in body) {
      const rz = Number(body.publicZoneRadiusMeters ?? body.public_zone_radius_meters);
      if (Number.isFinite(rz) && rz >= 150) {
        prop.publicZoneRadiusMeters = Math.min(5000, Math.round(rz));
      }
    }
    if ('publicZonePolygon' in body || 'public_zone_polygon' in body) {
      prop.publicZonePolygon = sanitizePolygonPoints(body.publicZonePolygon ?? body.public_zone_polygon);
    }

    if ('boundaryPolygon' in body || 'boundary_polygon' in body) {
      prop.boundaryPolygon = sanitizePolygonPoints(body.boundaryPolygon ?? body.boundary_polygon);
    }

    const canEditConf =
      auth.account.isPrimaryAdmin ||
      resolveExpressAdminRbac(auth.account, store.adminRoles, ADMIN_PERMISSION_KEYS).permissions.includes('confidential');
    if (canEditConf && body.confidential && typeof body.confidential === 'object') {
      const confIn = body.confidential as Record<string, unknown>;
      const existingConf = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
      const confMeta = confIn.geoMetadata ?? confIn.geo_metadata;
      store.propertyConfidentials[prop.id] = {
        ...existingConf,
        ownerName: typeof confIn.ownerName === 'string' ? confIn.ownerName.trim() : existingConf.ownerName,
        ownerPhone: typeof confIn.ownerPhone === 'string' ? confIn.ownerPhone.trim() : existingConf.ownerPhone,
        exactAddress: typeof confIn.exactAddress === 'string' ? confIn.exactAddress.trim() : existingConf.exactAddress,
        geoMetadata:
          confMeta && typeof confMeta === 'object'
            ? (confMeta as Record<string, unknown>)
            : existingConf.geoMetadata,
        parcelPolygon:
          'parcelPolygon' in confIn || 'parcel_polygon' in confIn
            ? sanitizePolygonPoints(confIn.parcelPolygon ?? confIn.parcel_polygon)
            : existingConf.parcelPolygon,
        internalNotes: typeof confIn.internalNotes === 'string' ? confIn.internalNotes.trim() : existingConf.internalNotes,
        negotiationHistory: Array.isArray(confIn.negotiationHistory)
          ? (confIn.negotiationHistory as StoredPropertyConfidential['negotiationHistory'])
          : existingConf.negotiationHistory,
      };
    }

    prop.updatedAt = ts;
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, canEditConf));
  };
  app.put('/api/v1/admin/properties/:id/', updateExpressPropertyHandler);
  app.patch('/api/v1/admin/properties/:id/', updateExpressPropertyHandler);

  app.delete('/api/v1/admin/properties/:id/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'delete' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    prop.status = 'pending_deletion';
    prop.deletionCountdownDays = 1;
    prop.deletionDeadlineAt = new Date(Date.now() + 86_400_000).toISOString();
    prop.updatedAt = nowIso();
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)));
  });

  app.post('/api/v1/admin/properties/:id/duplicate/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'create' });
    if (!auth) return;
    const source = findExpressPropertyByRef(String(req.params.id || ''));
    if (!source || source.isDeleted) return res.status(404).json({ detail: 'ملک مبدا یافت نشد.' });

    const idemKey = String(req.header('Idempotency-Key') ?? req.body?.idempotency_key ?? '').trim();
    const payloadHash = hashPayloadCanonical({ propertyId: source.id });
    if (idemKey) {
      const idem = checkExpressIdempotency(
        store.idempotencyRecords,
        `property_duplicate:${auth.account.id}:${source.id}`,
        idemKey,
        payloadHash,
      );
      if (idem.action === 'conflict') {
        return res.status(409).json({ detail: 'تضاد در کلید Idempotency.', code: 'idempotency_conflict' });
      }
      if (idem.action === 'replay') {
        return res.status(idem.statusCode).json(idem.responseBody);
      }
    }

    const newId = `prop-${crypto.randomUUID().slice(0, 8)}`;
    const newTitle = `${source.title} (کپی)`;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const allocated = allocateExpressPropertyCode(
      store.prefixConfigs,
      store.codeHistory,
      {
        category: source.category,
        prefix: source.prefix,
        propertyId: newId,
        propertyTitle: newTitle,
        actor: auth.account.fullName || auth.account.username,
      },
      nowIso(),
    );
    const ts = nowIso();
    const copyProp: StoredPropertyRecord = {
      ...source,
      id: newId,
      code: allocated.entry.code,
      slug: buildSlugFromTitleAndCode(newTitle, allocated.entry.code),
      title: newTitle,
      status: 'inactive',
      version: 1,
      isFeatured: false,
      viewsCount: 0,
      deletionCountdownDays: undefined,
      deletionDeadlineAt: undefined,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: ts,
      updatedAt: ts,
    };
    const srcConf = store.propertyConfidentials[source.id];
    if (srcConf) {
      store.propertyConfidentials[newId] = { ...srcConf, negotiationHistory: [...srcConf.negotiationHistory] };
    }
    const srcLoc = store.propertyLocations[source.id];
    if (srcLoc) {
      store.propertyLocations[newId] = { ...srcLoc, propertyId: newId, code: copyProp.code, updatedAt: ts };
    }
    store.properties.unshift(copyProp);
    syncCatalogContextFromProperties(store);
    const serialized = serializeAdminProperty(copyProp, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req));
    if (idemKey) {
      storeExpressIdempotencyResult(store.idempotencyRecords, {
        scopeKey: `property_duplicate:${auth.account.id}:${source.id}`,
        idempotencyKey: idemKey,
        requestHash: payloadHash,
        statusCode: 201,
        responseBody: serialized,
        createdAt: ts,
      });
    }
    saveStore();
    return res.status(201).json(serialized);
  });

  app.post('/api/v1/admin/properties/:id/status/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    const vCheck = checkExpressVersionLock(
      prop.version || 1,
      body.expectedVersion ?? body.expected_version ?? body.version,
    );
    if (!vCheck.ok) {
      return res.status(409).json({
        detail: 'این ملک همزمان تغییر یافته است. لطفا بروزرسانی کنید.',
        code: 'version_conflict',
        current_version: vCheck.currentVersion,
      });
    }
    const nextStatus = String(body.status || '').trim() as ExpressPropertyStatus;
    const validStatuses = new Set(['active', 'inactive', 'sold', 'rented', 'pending_deletion', 'archived']);
    if (!validStatuses.has(nextStatus)) {
      return res.status(400).json({ detail: 'وضعیت انتخابی معتبر نیست.' });
    }
    prop.status = nextStatus;
    if (nextStatus === 'pending_deletion') {
      prop.deletionCountdownDays = 1;
      prop.deletionDeadlineAt = new Date(Date.now() + 86_400_000).toISOString();
    } else {
      prop.deletionCountdownDays = undefined;
      prop.deletionDeadlineAt = undefined;
    }
    prop.updatedAt = nowIso();
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)));
  });

  app.patch('/api/v1/admin/properties/:id/price/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    const vCheck = checkExpressVersionLock(
      prop.version || 1,
      body.expectedVersion ?? body.expected_version ?? body.version,
    );
    if (!vCheck.ok) {
      return res.status(409).json({
        detail: 'قیمت ملک همزمان توسط کاربر دیگری تغییر یافته است. لطفا اطلاعات جدید را دریافت کنید.',
        code: 'version_conflict',
        current_version: vCheck.currentVersion,
      });
    }
    if (body.price !== undefined) prop.price = Number(body.price || 0) || 0;
    if (body.deposit !== undefined) prop.deposit = Number(body.deposit || 0) || 0;
    if (body.monthlyRent !== undefined || body.monthly_rent !== undefined) {
      prop.monthlyRent = Number(body.monthlyRent ?? body.monthly_rent ?? 0) || 0;
    }
    const effectiveArea = prop.area ?? prop.landArea ?? 0;
    if (body.pricePerMeter !== undefined || body.price_per_meter !== undefined) {
      prop.pricePerMeter = Number(body.pricePerMeter ?? body.price_per_meter ?? 0) || 0;
    } else if (prop.price > 0 && effectiveArea > 0) {
      prop.pricePerMeter = Math.round(prop.price / effectiveArea);
    }
    prop.updatedAt = nowIso();
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)));
  });

  app.post('/api/v1/admin/properties/:id/cancel-deletion/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    prop.status = 'inactive';
    prop.deletionCountdownDays = undefined;
    prop.deletionDeadlineAt = undefined;
    prop.updatedAt = nowIso();
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json(serializeAdminProperty(prop, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)));
  });

  app.post('/api/v1/admin/properties/:id/purge-now/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'properties', { crudAction: 'delete' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    if (prop.status !== 'pending_deletion' && !prop.isDeleted) {
      return res.status(400).json({ detail: 'حذف دائمی فقط برای املاک در انتظار حذف یا سطل بازیافت مجاز است.' });
    }
    if (!prop.isDeleted) {
      prop.isDeleted = true;
      prop.deletedAt = nowIso();
      prop.deletedBy = auth.account.username;
    }
    const result = permanentlyDeleteDataPurgeEntities(
      store as unknown as DataPurgeExpressStore,
      { id: auth.account.id, username: auth.account.username, fullName: auth.account.fullName },
      [{ entityType: 'property', entityId: prop.id }],
      {
        secondaryConfirmed: true,
        confirmationPhrase: 'CONFIRM_PERMANENT_DELETE',
        reason: 'تکمیل حذف ۲۴ ساعته از مدیریت املاک',
        deletePhysicalFile: removeLocalFileIfOwned,
      },
    );
    if (!result.ok) {
      saveStore();
      return res.status(result.statusCode).json({ detail: result.detail, blocked: result.blocked });
    }
    saveStore();
    return res.json({
      outcome: result.deleted[0],
      message: 'آگهی و تمامی فایل های رسانه اختصاصی مرتبط به صورت دائمی حذف شدند.',
    });
  });

  app.get('/api/v1/admin/properties/:id/confidential/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'view' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    const conf = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso(),
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop.code,
      action: 'مشاهده اطلاعات محرمانه مالک',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.json(conf);
  });

  const updateConfidentialHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'ملک مورد نظر یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    const cur = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
    const updated: StoredPropertyConfidential = {
      ...cur,
      ownerName: typeof body.ownerName === 'string' ? body.ownerName.trim() : cur.ownerName,
      ownerPhone: typeof body.ownerPhone === 'string' ? body.ownerPhone.trim() : cur.ownerPhone,
      exactAddress: typeof body.exactAddress === 'string' ? body.exactAddress.trim() : cur.exactAddress,
      internalNotes: typeof body.internalNotes === 'string' ? body.internalNotes.trim() : cur.internalNotes,
      negotiationHistory: Array.isArray(body.negotiationHistory)
        ? (body.negotiationHistory as StoredPropertyConfidential['negotiationHistory'])
        : cur.negotiationHistory,
    };
    store.propertyConfidentials[prop.id] = updated;
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso(),
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop.code,
      action: 'بروزرسانی اطلاعات محرمانه و مذاکرات',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.json(updated);
  };
  app.put('/api/v1/admin/properties/:id/confidential/', updateConfidentialHandler);
  app.patch('/api/v1/admin/properties/:id/confidential/', updateConfidentialHandler);

  app.get('/api/v1/admin/confidential-logs/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'view' })) return;
    return res.json(store.confidentialAccessLogs);
  });

  // --- Confidential Per-Dossier Map, Registration Data & Secure Share Links ---
  const sharePasscodeAttempts = new Map<string, { count: number; windowStart: number; lockedUntil: number }>();

  const serializeAdminConfidentialShare = (share: StoredConfidentialMapShareLink) => {
    const rawToken = decryptProxyPassword(share.tokenEncrypted, getExpressJwtSecret());
    const expiresMs = share.expiresAt ? new Date(share.expiresAt).getTime() : null;
    const isExpired = Boolean(expiresMs !== null && Number.isFinite(expiresMs) && expiresMs <= Date.now());
    return {
      id: share.id,
      propertyId: share.propertyId,
      accessMode: share.accessMode,
      label: share.label,
      isActive: share.isActive,
      isExpired,
      expiresAt: share.expiresAt,
      viewCount: share.viewCount,
      lastAccessedAt: share.lastAccessedAt,
      revokedAt: share.revokedAt,
      createdByName: share.createdByName,
      createdAt: share.createdAt,
      updatedAt: share.updatedAt,
      sharePath: rawToken ? `/shared/confidential-map/${rawToken}` : '',
    };
  };

  const buildAdminConfidentialMapPayload = (prop: StoredPropertyRecord) => {
    const conf = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
    const storedLoc = findStoredLocationEntry(prop.id) || findStoredLocationEntry(prop.code);
    const exactLat =
      typeof conf.latitude === 'number' && Number.isFinite(conf.latitude)
        ? conf.latitude
        : storedLoc?.locationSelected && typeof storedLoc.latitude === 'number'
          ? storedLoc.latitude
          : null;
    const exactLng =
      typeof conf.longitude === 'number' && Number.isFinite(conf.longitude)
        ? conf.longitude
        : storedLoc?.locationSelected && typeof storedLoc.longitude === 'number'
          ? storedLoc.longitude
          : null;
    const hasCoords = exactLat !== null && exactLng !== null;
    const shares = (store.confidentialMapShares || [])
      .filter((s) => s.propertyId === prop.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map(serializeAdminConfidentialShare);

    return {
      propertyId: prop.id,
      propertyCode: prop.code,
      propertyTitle: prop.title,
      province: prop.province || 'آذربایجان شرقی',
      city: prop.city || 'تبریز',
      district: prop.district || '',
      locationSelected: hasCoords,
      latitude: hasCoords ? exactLat : null,
      longitude: hasCoords ? exactLng : null,
      plaqueNumber: conf.plaqueNumber || '',
      registrySection: conf.registrySection || '',
      postalCode: conf.postalCode || '',
      mapAddress: conf.mapAddress || '',
      mapNotes: conf.mapNotes || '',
      parcelPolygon: Array.isArray(conf.parcelPolygon) ? conf.parcelPolygon : [],
      secondaryMarkers: Array.isArray(conf.secondaryMarkers) ? conf.secondaryMarkers : [],
      geoMetadata: conf.geoMetadata && typeof conf.geoMetadata === 'object' ? conf.geoMetadata : {},
      mapUpdatedAt: conf.mapUpdatedAt || storedLoc?.updatedAt || null,
      shareLinks: shares,
    };
  };

  app.get('/api/v1/admin/properties/:id/confidential-map/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'view' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'پرونده ملک مورد نظر یافت نشد.' });
    return res.json(buildAdminConfidentialMapPayload(prop));
  });

  const updateConfidentialMapHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'پرونده ملک مورد نظر یافت نشد.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const cur = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
    const ts = nowIso();

    let nextLat = cur.latitude ?? null;
    let nextLng = cur.longitude ?? null;
    const shouldClear = body.clearLocation === true || (body.latitude === null && body.longitude === null);
    const hasLatInput = body.latitude !== undefined && body.latitude !== null && body.latitude !== '';
    const hasLngInput = body.longitude !== undefined && body.longitude !== null && body.longitude !== '';

    if (shouldClear) {
      nextLat = null;
      nextLng = null;
      prop.locationSelected = false;
      prop.publicLatitude = null;
      prop.publicLongitude = null;
      store.propertyLocations[prop.id] = {
        propertyId: prop.id,
        code: prop.code,
        locationSelected: false,
        latitude: null,
        longitude: null,
        publicLatitude: null,
        publicLongitude: null,
        updatedAt: ts,
      };
    } else if (hasLatInput || hasLngInput) {
      const checked = validateAndCoarsenCoords(body.latitude, body.longitude);
      if (!checked.ok) {
        return res.status(400).json({ detail: checked.detail });
      }
      nextLat = checked.latitude;
      nextLng = checked.longitude;
      prop.locationSelected = true;
      prop.publicLatitude = checked.publicLatitude;
      prop.publicLongitude = checked.publicLongitude;
      store.propertyLocations[prop.id] = {
        propertyId: prop.id,
        code: prop.code,
        locationSelected: true,
        latitude: checked.latitude,
        longitude: checked.longitude,
        publicLatitude: checked.publicLatitude,
        publicLongitude: checked.publicLongitude,
        updatedAt: ts,
      };
    }

    const plaqueRaw = body.plaqueNumber ?? body.plaque_number;
    const registryRaw = body.registrySection ?? body.registry_section;
    const postalRaw = body.postalCode ?? body.postal_code;
    const mapAddressRaw = body.mapAddress ?? body.map_address;
    const mapNotesRaw = body.mapNotes ?? body.map_notes;
    const metaRaw = body.geoMetadata ?? body.geo_metadata;
    const parcelRaw = body.parcelPolygon ?? body.parcel_polygon;
    const secMarkersRaw = body.secondaryMarkers ?? body.secondary_markers;
    const nextSecondaryMarkers = Array.isArray(secMarkersRaw)
      ? secMarkersRaw
          .map((m) => {
            if (!m || typeof m !== 'object') return null;
            const rec = m as Record<string, unknown>;
            const lat = Number(rec.lat ?? rec.latitude);
            const lng = Number(rec.lng ?? rec.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
              return null;
            }
            const titleText =
              typeof rec.title === 'string' && rec.title.trim()
                ? rec.title.trim().slice(0, 80)
                : typeof rec.label === 'string' && rec.label.trim()
                ? rec.label.trim().slice(0, 80)
                : 'نقطه تکمیلی';
            return {
              id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `mk-${crypto.randomUUID().slice(0, 6)}`,
              label: titleText,
              title: titleText,
              kind: (['entrance', 'parking', 'meter', 'warehouse', 'custom'].includes(String(rec.kind || ''))
                ? String(rec.kind)
                : 'custom') as 'entrance' | 'parking' | 'meter' | 'warehouse' | 'custom',
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
              note: typeof rec.note === 'string' ? rec.note.trim().slice(0, 200) : '',
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
      : cur.secondaryMarkers || [];

    store.propertyConfidentials[prop.id] = {
      ...cur,
      latitude: nextLat,
      longitude: nextLng,
      plaqueNumber: typeof plaqueRaw === 'string' ? plaqueRaw.trim().slice(0, 160) : (cur.plaqueNumber || ''),
      registrySection: typeof registryRaw === 'string' ? registryRaw.trim().slice(0, 160) : (cur.registrySection || ''),
      postalCode: typeof postalRaw === 'string' ? postalRaw.trim().slice(0, 32) : (cur.postalCode || ''),
      mapAddress: typeof mapAddressRaw === 'string' ? mapAddressRaw.trim().slice(0, 500) : (cur.mapAddress || ''),
      mapNotes: typeof mapNotesRaw === 'string' ? mapNotesRaw.trim().slice(0, 1000) : (cur.mapNotes || ''),
      parcelPolygon:
        parcelRaw !== undefined
          ? sanitizePolygonPoints(parcelRaw)
          : cur.parcelPolygon || [],
      secondaryMarkers: nextSecondaryMarkers,
      geoMetadata:
        metaRaw && typeof metaRaw === 'object' && !Array.isArray(metaRaw)
          ? (metaRaw as Record<string, unknown>)
          : cur.geoMetadata,
      mapUpdatedAt: ts,
    };
    prop.updatedAt = ts;
    prop.version = (prop.version || 1) + 1;
    syncCatalogContextFromProperties(store);

    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: ts,
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop.code,
      action: shouldClear
        ? 'پاکسازی موقعیت نقشه محرمانه پرونده'
        : 'بروزرسانی و قفل موقعیت نقشه و اطلاعات ثبتی محرمانه',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.json(buildAdminConfidentialMapPayload(prop));
  };

  app.put('/api/v1/admin/properties/:id/confidential-map/', updateConfidentialMapHandler);
  app.patch('/api/v1/admin/properties/:id/confidential-map/', updateConfidentialMapHandler);

  app.post('/api/v1/admin/properties/:id/confidential-map/shares/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'edit' });
    if (!auth) return;
    const prop = findExpressPropertyByRef(String(req.params.id || ''));
    if (!prop || prop.isDeleted) return res.status(404).json({ detail: 'پرونده ملک مورد نظر یافت نشد.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const rawMode = String(body.accessMode ?? body.access_mode ?? 'authorized_admin').trim();
    if (rawMode !== 'authorized_admin' && rawMode !== 'passcode_protected') {
      return res.status(400).json({ detail: 'نوع کنترل دسترسی لینک اشتراک معتبر نیست.' });
    }

    let passcodeHash = '';
    if (rawMode === 'passcode_protected') {
      const passcode = String(body.passcode ?? '').trim();
      if (passcode.length < 4 || passcode.length > 64) {
        return res.status(400).json({ detail: 'کد دسترسی برای لینک رمزدار باید حداقل ۴ و حداکثر ۶۴ کاراکتر باشد.' });
      }
      passcodeHash = hashAdminPassword(passcode);
    }

    let expiresAt: string | null = null;
    const expiresDaysRaw = body.expiresInDays ?? body.expires_in_days;
    const expiresAtRaw = body.expiresAt ?? body.expires_at;
    if (expiresDaysRaw !== undefined && expiresDaysRaw !== null && expiresDaysRaw !== '') {
      const days = Number(expiresDaysRaw);
      if (!Number.isFinite(days) || days <= 0 || days > 365) {
        return res.status(400).json({ detail: 'مدت اعتبار لینک باید بین ۱ تا ۳۶۵ روز باشد.' });
      }
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    } else if (typeof expiresAtRaw === 'string' && expiresAtRaw.trim()) {
      const parsedDate = new Date(expiresAtRaw.trim());
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
        return res.status(400).json({ detail: 'تاریخ انقضای لینک باید در آینده باشد.' });
      }
      expiresAt = parsedDate.toISOString();
    }

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenEncrypted = encryptProxyPassword(rawToken, getExpressJwtSecret());
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 140) : '';
    const ts = nowIso();

    const share: StoredConfidentialMapShareLink = {
      id: `cmshare-${crypto.randomUUID().slice(0, 10)}`,
      propertyId: prop.id,
      tokenHash,
      tokenEncrypted,
      accessMode: rawMode,
      passcodeHash,
      label,
      isActive: true,
      expiresAt,
      viewCount: 0,
      lastAccessedAt: null,
      revokedAt: null,
      createdById: auth.account.id,
      createdByName: auth.account.fullName || auth.account.username,
      createdAt: ts,
      updatedAt: ts,
    };
    if (!Array.isArray(store.confidentialMapShares)) store.confidentialMapShares = [];
    store.confidentialMapShares.unshift(share);

    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: ts,
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop.code,
      action:
        rawMode === 'passcode_protected'
          ? 'ایجاد لینک اشتراک گذاری رمزدار نقشه محرمانه'
          : 'ایجاد لینک اشتراک گذاری ویژه مدیران نقشه محرمانه',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.status(201).json(serializeAdminConfidentialShare(share));
  });

  app.patch('/api/v1/admin/confidential-map-shares/:shareId/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'edit' });
    if (!auth) return;
    const shareId = String(req.params.shareId || '').trim();
    const share = (store.confidentialMapShares || []).find((s) => s.id === shareId);
    if (!share) return res.status(404).json({ detail: 'لینک اشتراک مورد نظر یافت نشد.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const ts = nowIso();
    if (typeof body.isActive === 'boolean' || typeof body.is_active === 'boolean') {
      const nextActive = Boolean(body.isActive ?? body.is_active);
      share.isActive = nextActive;
      share.revokedAt = nextActive ? null : ts;
    }
    if (typeof body.label === 'string') {
      share.label = body.label.trim().slice(0, 140);
    }
    share.updatedAt = ts;

    const prop = store.properties.find((p) => p.id === share.propertyId);
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: ts,
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop?.code || share.propertyId,
      action: share.isActive
        ? 'فعال سازی مجدد لینک اشتراک نقشه محرمانه'
        : 'لغو دسترسی لینک اشتراک نقشه محرمانه',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.json(serializeAdminConfidentialShare(share));
  });

  app.delete('/api/v1/admin/confidential-map-shares/:shareId/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'confidential', { crudAction: 'edit' });
    if (!auth) return;
    const shareId = String(req.params.shareId || '').trim();
    const list = store.confidentialMapShares || [];
    const idx = list.findIndex((s) => s.id === shareId);
    if (idx === -1) return res.status(404).json({ detail: 'لینک اشتراک مورد نظر یافت نشد.' });
    const [removed] = list.splice(idx, 1);
    const prop = store.properties.find((p) => p.id === removed.propertyId);
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso(),
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop?.code || removed.propertyId,
      action: 'حذف دائمی لینک اشتراک نقشه محرمانه',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();
    return res.json({ deleted: true, id: shareId });
  });

  const findActiveShareByToken = (
    rawToken: string,
  ):
    | { ok: true; share: StoredConfidentialMapShareLink; prop: StoredPropertyRecord }
    | { ok: false; statusCode: number; detail: string } => {
    const clean = rawToken.trim();
    if (!clean || clean.length < 16 || clean.length > 160) {
      return { ok: false, statusCode: 404, detail: 'لینک اشتراک گذاری نامعتبر است یا وجود ندارد.' };
    }
    const targetHash = crypto.createHash('sha256').update(clean).digest('hex');
    const targetBuf = Buffer.from(targetHash, 'utf8');
    let found: StoredConfidentialMapShareLink | undefined;
    for (const candidate of store.confidentialMapShares || []) {
      const candBuf = Buffer.from(candidate.tokenHash || '', 'utf8');
      if (candBuf.length === targetBuf.length && crypto.timingSafeEqual(candBuf, targetBuf)) {
        found = candidate;
        break;
      }
    }
    if (!found) {
      return { ok: false, statusCode: 404, detail: 'لینک اشتراک گذاری نامعتبر است یا حذف شده است.' };
    }
    if (!found.isActive || found.revokedAt) {
      return { ok: false, statusCode: 410, detail: 'این لینک اشتراک گذاری توسط مدیر غیرفعال یا لغو شده است.' };
    }
    if (found.expiresAt) {
      const expMs = new Date(found.expiresAt).getTime();
      if (Number.isFinite(expMs) && expMs <= Date.now()) {
        return { ok: false, statusCode: 410, detail: 'اعتبار زمانی این لینک اشتراک گذاری به پایان رسیده است.' };
      }
    }
    const prop = store.properties.find((p) => p.id === found.propertyId && !p.isDeleted);
    if (!prop) {
      return { ok: false, statusCode: 404, detail: 'پرونده ملک مرتبط با این لینک یافت نشد.' };
    }
    return { ok: true, share: found, prop };
  };

  const buildScopedSharedMapPayload = (
    share: StoredConfidentialMapShareLink,
    prop: StoredPropertyRecord,
  ) => {
    const conf = store.propertyConfidentials[prop.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL };
    const storedLoc = findStoredLocationEntry(prop.id) || findStoredLocationEntry(prop.code);
    const exactLat =
      typeof conf.latitude === 'number' && Number.isFinite(conf.latitude)
        ? conf.latitude
        : storedLoc?.locationSelected && typeof storedLoc.latitude === 'number'
          ? storedLoc.latitude
          : null;
    const exactLng =
      typeof conf.longitude === 'number' && Number.isFinite(conf.longitude)
        ? conf.longitude
        : storedLoc?.locationSelected && typeof storedLoc.longitude === 'number'
          ? storedLoc.longitude
          : null;
    const hasCoords = exactLat !== null && exactLng !== null;

    // Strictly scoped payload: ONLY coordinates, map address & registration metadata.
    // NEVER exposes ownerName, ownerPhone, exactAddress, internalNotes, or negotiationHistory.
    return {
      shareId: share.id,
      accessMode: share.accessMode,
      label: share.label,
      expiresAt: share.expiresAt,
      property: {
        id: prop.id,
        code: prop.code,
        title: prop.title,
        province: prop.province || 'آذربایجان شرقی',
        city: prop.city || 'تبریز',
        district: prop.district || '',
      },
      map: {
        locationSelected: hasCoords,
        latitude: hasCoords ? exactLat : null,
        longitude: hasCoords ? exactLng : null,
        plaqueNumber: conf.plaqueNumber || '',
        registrySection: conf.registrySection || '',
        postalCode: conf.postalCode || '',
        mapAddress: conf.mapAddress || '',
        mapNotes: conf.mapNotes || '',
        parcelPolygon: Array.isArray(conf.parcelPolygon) ? conf.parcelPolygon : [],
        secondaryMarkers: Array.isArray(conf.secondaryMarkers) ? conf.secondaryMarkers : [],
        geoMetadata: conf.geoMetadata && typeof conf.geoMetadata === 'object' ? conf.geoMetadata : {},
        mapUpdatedAt: conf.mapUpdatedAt || storedLoc?.updatedAt || null,
      },
    };
  };

  app.get('/api/v1/shared-confidential-map/:token/', (req: Request, res: Response) => {
    const lookup = findActiveShareByToken(String(req.params.token || ''));
    if (!lookup.ok) {
      return res.status(lookup.statusCode).json({ detail: lookup.detail });
    }
    const { share, prop } = lookup;

    if (share.accessMode === 'passcode_protected') {
      return res.status(401).json({
        detail: 'برای مشاهده این نقشه محرمانه، وارد کردن کد دسترسی الزامی است.',
        accessMode: 'passcode_protected',
        requiresPasscode: true,
        expiresAt: share.expiresAt,
      });
    }

    // authorized_admin mode requires valid Admin JWT + confidential or properties permission
    const auth = authorizeExpressAdmin(req, res, ['confidential', 'properties'], { crudAction: 'view' });
    if (!auth) return;

    const ts = nowIso();
    share.viewCount += 1;
    share.lastAccessedAt = ts;
    share.updatedAt = ts;
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: ts,
      actor: auth.account.fullName || auth.account.username,
      propertyCode: prop.code,
      action: 'مشاهده نقشه محرمانه از طریق لینک اشتراک مدیریتی',
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();

    return res.json(buildScopedSharedMapPayload(share, prop));
  });

  app.post('/api/v1/shared-confidential-map/:token/verify/', (req: Request, res: Response) => {
    const lookup = findActiveShareByToken(String(req.params.token || ''));
    if (!lookup.ok) {
      return res.status(lookup.statusCode).json({ detail: lookup.detail });
    }
    const { share, prop } = lookup;

    if (share.accessMode === 'authorized_admin') {
      const auth = authorizeExpressAdmin(req, res, ['confidential', 'properties'], { crudAction: 'view' });
      if (!auth) return;
      const ts = nowIso();
      share.viewCount += 1;
      share.lastAccessedAt = ts;
      share.updatedAt = ts;
      saveStore();
      return res.json(buildScopedSharedMapPayload(share, prop));
    }

    const rateKey = `${getScopeKey(req)}:${share.id}`;
    const nowMs = Date.now();
    const curAttempt = sharePasscodeAttempts.get(rateKey);
    if (curAttempt && curAttempt.lockedUntil > nowMs) {
      return res.status(429).json({
        detail: 'تعداد تلاش های ناموفق بیش از حد مجاز بوده است. لطفا دقایقی دیگر دوباره تلاش کنید.',
      });
    }

    const passcode = String((req.body as Record<string, unknown> | undefined)?.passcode ?? '').trim();
    if (!passcode) {
      return res.status(400).json({ detail: 'وارد کردن کد دسترسی الزامی است.' });
    }

    if (!verifyAdminPassword(passcode, share.passcodeHash)) {
      const windowExpired = !curAttempt || nowMs - curAttempt.windowStart > 10 * 60 * 1000;
      const nextCount = windowExpired ? 1 : curAttempt.count + 1;
      const lockedUntil = nextCount >= 5 ? nowMs + 10 * 60 * 1000 : 0;
      sharePasscodeAttempts.set(rateKey, {
        count: nextCount,
        windowStart: windowExpired ? nowMs : curAttempt.windowStart,
        lockedUntil,
      });
      return res.status(lockedUntil ? 429 : 403).json({
        detail: lockedUntil
          ? 'تعداد تلاش های ناموفق بیش از حد مجاز بوده است. لطفا دقایقی دیگر دوباره تلاش کنید.'
          : 'کد دسترسی وارد شده صحیح نیست.',
      });
    }

    sharePasscodeAttempts.delete(rateKey);
    const ts = nowIso();
    share.viewCount += 1;
    share.lastAccessedAt = ts;
    share.updatedAt = ts;
    store.confidentialAccessLogs.unshift({
      id: `clog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: ts,
      actor: 'دریافت کننده لینک رمزدار',
      propertyCode: prop.code,
      action: `مشاهده نقشه محرمانه با کد دسترسی (${share.label || share.id})`,
    });
    if (store.confidentialAccessLogs.length > 300) store.confidentialAccessLogs.length = 300;
    saveStore();

    return res.json(buildScopedSharedMapPayload(share, prop));
  });

  // --- Customer Requests Centralized Flow ---
  app.post('/api/v1/customer-requests/', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const scopeKey = getScopeKey(req);
    const idemKey = String(req.header('Idempotency-Key') ?? body.idempotency_key ?? '').trim();
    const payloadHash = hashPayloadCanonical(body);
    if (idemKey) {
      const idem = checkExpressIdempotency(
        store.idempotencyRecords,
        `customer_req:${scopeKey}`,
        idemKey,
        payloadHash,
      );
      if (idem.action === 'conflict') {
        return res.status(409).json({ detail: 'تضاد در کلید Idempotency.', code: 'idempotency_conflict' });
      }
      if (idem.action === 'replay') {
        return res.status(idem.statusCode).json(idem.responseBody);
      }
    }

    const requesterName = String(body.requesterName ?? body.requester_name ?? '').trim();
    const requesterPhone = String(body.requesterPhone ?? body.requester_phone ?? '').trim();
    if (!requesterName || !requesterPhone) {
      return res.status(400).json({ detail: 'نام و شماره تماس متقاضی الزامی است.' });
    }
    const ts = nowIso();
    const seqNum = 1000 + store.customerRequests.length + 1;
    const trackingCode = `REQ-${seqNum}`;
    const coordsIn = (body.coordinates && typeof body.coordinates === 'object' ? body.coordinates : null) as Record<string, unknown> | null;
    const coords =
      coordsIn && Number.isFinite(Number(coordsIn.lat)) && Number.isFinite(Number(coordsIn.lng))
        ? { lat: Number(coordsIn.lat), lng: Number(coordsIn.lng) }
        : undefined;

    const created: StoredCustomerRequest = {
      id: `req-${crypto.randomUUID().slice(0, 8)}`,
      trackingCode,
      isSampleTracking: false,
      userId: typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : scopeKey,
      requesterName,
      requesterPhone,
      category: String(body.category || 'apartment').trim(),
      dealType: (String(body.dealType ?? body.deal_type ?? 'sale').trim() || 'sale') as ExpressDealType,
      province: String(body.province || 'آذربایجان شرقی').trim(),
      city: String(body.city || 'تبریز').trim(),
      district: String(body.district || '').trim(),
      area: parseNumericOpt(body.area),
      landArea: parseNumericOpt(body.landArea),
      proposedPrice: parseNumericOpt(body.proposedPrice),
      proposedPricePerMeter: parseNumericOpt(body.proposedPricePerMeter),
      deposit: parseNumericOpt(body.deposit),
      monthlyRent: parseNumericOpt(body.monthlyRent),
      yearBuilt: parseNumericOpt(body.yearBuilt),
      documentType: typeof body.documentType === 'string' ? body.documentType : undefined,
      features: Array.isArray(body.features) ? body.features.map((x) => String(x)) : [],
      additionalDescription: String(body.additionalDescription ?? '').trim(),
      exactAddress: String(body.exactAddress ?? '').trim(),
      coordinates: coords,
      images: Array.isArray(body.images)
        ? (body.images as Array<Record<string, unknown>>).map((img) => ({
            id: String(img.id || crypto.randomUUID().slice(0, 6)),
            name: String(img.name || 'image'),
            previewUrl: String(img.previewUrl || img.url || ''),
          }))
        : [],
      videoName:
        typeof body.videoName === 'string'
          ? body.videoName
          : body.video && typeof body.video === 'object' && typeof (body.video as Record<string, unknown>).name === 'string'
            ? String((body.video as Record<string, unknown>).name)
            : undefined,
      status: 'pending_review',
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: ts,
      updatedAt: ts,
    };

    store.customerRequests.unshift(created);
    if (idemKey) {
      storeExpressIdempotencyResult(store.idempotencyRecords, {
        scopeKey: `customer_req:${scopeKey}`,
        idempotencyKey: idemKey,
        requestHash: payloadHash,
        statusCode: 201,
        responseBody: created,
        createdAt: ts,
      });
    }
    saveStore();
    return res.status(201).json(created);
  });

  app.get('/api/v1/customer-requests/mine/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const userIdParam = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const phoneParam = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
    const list = store.customerRequests.filter((r) => {
      if (r.isDeleted) return false;
      if (userIdParam && r.userId === userIdParam) return true;
      if (phoneParam && r.requesterPhone === phoneParam) return true;
      if (!userIdParam && !phoneParam) {
        return r.userId === scopeKey || r.isSampleTracking;
      }
      return false;
    });
    return res.json(list);
  });

  app.get('/api/v1/admin/customer-requests/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'requests', { crudAction: 'view' })) return;
    const statusFilter = String(req.query.status || '').trim();
    let list = store.customerRequests.filter((r) => !r.isDeleted);
    if (statusFilter && statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    return res.json(list);
  });

  app.get('/api/v1/admin/customer-requests/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'requests', { crudAction: 'view' })) return;
    const found = store.customerRequests.find((r) => !r.isDeleted && r.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'درخواست مشتری یافت نشد.' });
    return res.json(found);
  });

  const updateAdminCustomerRequestHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'requests', { crudAction: 'edit' })) return;
    const found = store.customerRequests.find((r) => !r.isDeleted && r.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'درخواست مشتری یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.status === 'string' && body.status.trim()) {
      found.status = body.status.trim() as StoredCustomerRequest['status'];
    }
    if (typeof body.statusReasonOrNote === 'string') {
      found.statusReasonOrNote = body.statusReasonOrNote.trim();
    } else if (typeof body.status_reason_or_note === 'string') {
      found.statusReasonOrNote = body.status_reason_or_note.trim();
    }
    if (typeof body.internalNotes === 'string') {
      found.internalNotes = body.internalNotes.trim();
    } else if (typeof body.internal_notes === 'string') {
      found.internalNotes = body.internal_notes.trim();
    }
    if (typeof body.convertedPropertyId === 'string') {
      found.convertedPropertyId = body.convertedPropertyId.trim();
    } else if (typeof body.converted_property_id === 'string') {
      found.convertedPropertyId = body.converted_property_id.trim();
    }
    found.updatedAt = nowIso();
    saveStore();
    return res.json(found);
  };
  app.patch('/api/v1/admin/customer-requests/:id/', updateAdminCustomerRequestHandler);
  app.put('/api/v1/admin/customer-requests/:id/', updateAdminCustomerRequestHandler);

  app.post('/api/v1/admin/customer-requests/:id/convert/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['requests', 'properties'], { crudAction: 'create' });
    if (!auth) return;
    const found = store.customerRequests.find((r) => !r.isDeleted && r.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'درخواست مشتری یافت نشد.' });

    if (found.convertedPropertyId) {
      const existing = store.properties.find((p) => !p.isDeleted && p.id === found.convertedPropertyId);
      if (existing) {
        return res.json({
          request: found,
          property: serializeAdminProperty(existing, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)),
        });
      }
    }

    const newId = `prop-${crypto.randomUUID().slice(0, 8)}`;
    const title = `${found.category} در ${found.district || found.city} (${found.area || found.landArea || 'متراژ مشخص'})`;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const allocated = allocateExpressPropertyCode(
      store.prefixConfigs,
      store.codeHistory,
      {
        category: found.category,
        propertyId: newId,
        propertyTitle: title,
        actor: auth.account.fullName || auth.account.username,
      },
      nowIso(),
    );
    const ts = nowIso();
    const effectiveArea = found.area ?? found.landArea ?? 0;
    const price = found.proposedPrice || 0;
    const pricePerMeter =
      found.proposedPricePerMeter || (price > 0 && effectiveArea > 0 ? Math.round(price / effectiveArea) : 0);

    const newProp: StoredPropertyRecord = {
      id: newId,
      code: allocated.entry.code,
      prefix: allocated.entry.prefix,
      slug: buildSlugFromTitleAndCode(title, allocated.entry.code),
      title,
      dealType: found.dealType,
      category: found.category,
      status: 'inactive',
      version: 1,
      price,
      deposit: found.deposit || 0,
      monthlyRent: found.monthlyRent || 0,
      pricePerMeter,
      area: found.area,
      landArea: found.landArea,
      yearBuilt: found.yearBuilt,
      documentType: found.documentType,
      city: found.city,
      province: found.province,
      district: found.district,
      publicLocationLabel: `${found.city}، محدوده ${found.district}`,
      locationSelected: Boolean(found.coordinates),
      publicLatitude: found.coordinates ? Number(found.coordinates.lat.toFixed(2)) : null,
      publicLongitude: found.coordinates ? Number(found.coordinates.lng.toFixed(2)) : null,
      description: found.additionalDescription || 'تبدیل شده از درخواست ثبت آگهی مشتری',
      features: found.features || [],
      images: found.images.map((img, i) => ({
        id: img.id,
        url: img.previewUrl,
        alt: title,
        isPrimary: i === 0,
        order: i + 1,
      })),
      advisor: {
        id: auth.account.id,
        name: auth.account.fullName || 'دفتر مرکزی املاک کاشانه',
        title: 'کارشناس رسمی املاک کاشانه',
        phone: store.siteSettings.mainPhone || '',
        email: store.siteSettings.supportEmail || '',
      },
      assigneeName: auth.account.fullName,
      isFeatured: false,
      viewsCount: 0,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: ts,
      updatedAt: ts,
    };

    store.propertyConfidentials[newId] = {
      ownerName: found.requesterName,
      ownerPhone: found.requesterPhone,
      exactAddress: found.exactAddress,
      internalNotes: found.internalNotes || `تبدیل شده از کد رهگیری ${found.trackingCode}`,
      negotiationHistory: [],
    };
    if (found.coordinates) {
      store.propertyLocations[newId] = {
        propertyId: newId,
        code: newProp.code,
        locationSelected: true,
        latitude: Number(found.coordinates.lat.toFixed(6)),
        longitude: Number(found.coordinates.lng.toFixed(6)),
        publicLatitude: Number(found.coordinates.lat.toFixed(2)),
        publicLongitude: Number(found.coordinates.lng.toFixed(2)),
        updatedAt: ts,
      };
    }

    store.properties.unshift(newProp);
    found.status = 'converted';
    found.convertedPropertyId = newId;
    found.updatedAt = ts;
    syncCatalogContextFromProperties(store);
    saveStore();

    return res.status(201).json({
      request: found,
      property: serializeAdminProperty(newProp, store.propertyConfidentials, resolveCallerHasConfidentialPerm(req)),
    });
  });

  // --- Neshan Map Locations: Admin Exact CRUD (Requires Admin Auth + properties/confidential perm) ---
  app.get('/api/v1/admin/properties/:id/location/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['properties', 'confidential'])) return;
    const propertyId = String(req.params.id || '').trim();
    const stored = findStoredLocationEntry(propertyId);
    if (!stored) {
      return res.json({
        propertyId,
        locationSelected: false,
        latitude: null,
        longitude: null,
        publicLatitude: null,
        publicLongitude: null,
        updatedAt: null,
      });
    }
    return res.json({
      propertyId: stored.propertyId,
      locationSelected: stored.locationSelected,
      latitude: stored.latitude,
      longitude: stored.longitude,
      publicLatitude: stored.publicLatitude,
      publicLongitude: stored.publicLongitude,
      updatedAt: stored.updatedAt,
    });
  });

  const upsertAdminPropertyLocationHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'properties')) return;
    const propertyId = String(req.params.id || '').trim();
    if (!propertyId) {
      return res.status(400).json({ detail: 'شناسه ملک الزامی است.' });
    }
    const bodyPropertyId = req.body?.property_id ?? req.body?.propertyId;
    if (bodyPropertyId !== undefined && bodyPropertyId !== null && String(bodyPropertyId).trim() !== '' && String(bodyPropertyId).trim() !== propertyId) {
      return res.status(400).json({ detail: 'شناسه ملک با مسیر درخواست مطابقت ندارد.' });
    }
    const rawLat = req.body?.latitude ?? req.body?.lat;
    const rawLng = req.body?.longitude ?? req.body?.lng;
    const parsed = validateAndCoarsenCoords(rawLat, rawLng);
    if (!parsed.ok) {
      return res.status(400).json({ detail: parsed.detail });
    }

    const existing = findStoredLocationEntry(propertyId);
    const code =
      typeof req.body?.code === 'string' && req.body.code.trim()
        ? req.body.code.trim()
        : existing?.code;
    const updatedAt = nowIso();
    const record: StoredPropertyLocation = {
      propertyId,
      code,
      locationSelected: true,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      publicLatitude: parsed.publicLatitude,
      publicLongitude: parsed.publicLongitude,
      updatedAt,
    };
    store.propertyLocations[propertyId] = record;

    // Sync authoritative Property record and approximate catalog summary
    const targetProp = store.properties.find(
      (p) => p.id === propertyId || (code && p.code === code),
    );
    if (targetProp) {
      targetProp.locationSelected = true;
      targetProp.publicLatitude = parsed.publicLatitude;
      targetProp.publicLongitude = parsed.publicLongitude;
      targetProp.updatedAt = updatedAt;
      targetProp.version = (targetProp.version || 1) + 1;
    }
    syncCatalogContextFromProperties(store);

    saveStore();
    return res.json({
      propertyId: record.propertyId,
      locationSelected: true,
      latitude: record.latitude,
      longitude: record.longitude,
      publicLatitude: record.publicLatitude,
      publicLongitude: record.publicLongitude,
      updatedAt: record.updatedAt,
    });
  };

  app.post('/api/v1/admin/properties/:id/location/', upsertAdminPropertyLocationHandler);
  app.put('/api/v1/admin/properties/:id/location/', upsertAdminPropertyLocationHandler);
  app.patch('/api/v1/admin/properties/:id/location/', upsertAdminPropertyLocationHandler);

  app.delete('/api/v1/admin/properties/:id/location/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'properties')) return;
    const propertyId = String(req.params.id || '').trim();
    if (!propertyId) {
      return res.status(400).json({ detail: 'شناسه ملک الزامی است.' });
    }
    const existing = findStoredLocationEntry(propertyId);
    const updatedAt = nowIso();
    store.propertyLocations[propertyId] = {
      propertyId,
      code: existing?.code,
      locationSelected: false,
      latitude: null,
      longitude: null,
      publicLatitude: null,
      publicLongitude: null,
      updatedAt,
    };

    const targetProp = store.properties.find(
      (p) => p.id === propertyId || (existing?.code && p.code === existing.code),
    );
    if (targetProp) {
      targetProp.locationSelected = false;
      targetProp.publicLatitude = null;
      targetProp.publicLongitude = null;
      targetProp.updatedAt = updatedAt;
      targetProp.version = (targetProp.version || 1) + 1;
    }
    syncCatalogContextFromProperties(store);

    saveStore();
    return res.json({
      propertyId,
      locationSelected: false,
      latitude: null,
      longitude: null,
      publicLatitude: null,
      publicLongitude: null,
      updatedAt,
    });
  });

  // --- OpenFreeMap & MapLibre Geo Services (Search, Reverse, Geocode, Route, Measure, Divisions, Settings) ---
  registerExpressMapRoutes(app, {
    getMapSettings: () => store.mapSettings,
    setMapSettings: (next) => {
      store.mapSettings = next;
    },
    saveStore,
    getScopeKey,
    checkRateLimit: checkMapServiceRateLimit,
    authorizeAdmin: (req, res, requiredPermissions, options) =>
      authorizeExpressAdmin(req, res, requiredPermissions as RequiredPermissionSpec, options),
  });

  // --- Independent Admin Saved Locations CRUD (never affects Property locations) ---
  const listSavedLocationsHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const q = String(req.query.search ?? req.query.q ?? '').trim().toLowerCase();
    const cat = String(req.query.category ?? '').trim().toLowerCase();
    let results = store.savedLocations.filter((loc) => !loc.isDeleted);
    if (cat && cat !== 'all') {
      results = results.filter((loc) => (loc.category || '').toLowerCase() === cat);
    }
    if (q) {
      results = results.filter(
        (loc) =>
          loc.name.toLowerCase().includes(q) ||
          loc.description.toLowerCase().includes(q) ||
          (loc.address || '').toLowerCase().includes(q),
      );
    }
    results.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return res.json({ results });
  };

  const createSavedLocationHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'saved_locations');
    if (!auth) return;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ detail: 'نام مکان الزامی است.' });
    }
    if (name.length > 160) {
      return res.status(400).json({ detail: 'نام مکان نباید بیش از ۱۶۰ کاراکتر باشد.' });
    }
    const rawLat = req.body?.latitude ?? req.body?.lat;
    const rawLng = req.body?.longitude ?? req.body?.lng;
    const coords = validateAndCoarsenCoords(rawLat, rawLng);
    if (!coords.ok) {
      return res.status(400).json({ detail: coords.detail });
    }
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 80) : '';
    const address =
      typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 300) : '';
    const postalCodeRaw = req.body?.postalCode ?? req.body?.postal_code;
    const postalCode =
      typeof postalCodeRaw === 'string' ? postalCodeRaw.trim().slice(0, 32) : '';
    const polygon = sanitizePolygonPoints(req.body?.polygon);
    const now = nowIso();
    const created: StoredSavedLocation = {
      id: `loc-${crypto.randomUUID()}`,
      name,
      latitude: coords.latitude,
      longitude: coords.longitude,
      description,
      ...(category ? { category } : {}),
      ...(address ? { address } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(polygon.length >= 3 ? { polygon } : {}),
      createdBy: auth.account.username,
      createdAt: now,
      updatedAt: now,
    };
    store.savedLocations.unshift(created);
    saveStore();
    return res.status(201).json(created);
  };

  const getSavedLocationDetailHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const found = store.savedLocations.find((loc) => !loc.isDeleted && loc.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'مکان ذخیره شده یافت نشد.' });
    return res.json(found);
  };

  const updateSavedLocationHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const found = store.savedLocations.find((loc) => !loc.isDeleted && loc.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'مکان ذخیره شده یافت نشد.' });

    const isPatch = req.method === 'PATCH';
    if (!isPatch || req.body?.name !== undefined) {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (!name) {
        return res.status(400).json({ detail: 'نام مکان الزامی است.' });
      }
      if (name.length > 160) {
        return res.status(400).json({ detail: 'نام مکان نباید بیش از ۱۶۰ کاراکتر باشد.' });
      }
      found.name = name;
    }

    const hasLat = req.body?.latitude !== undefined || req.body?.lat !== undefined;
    const hasLng = req.body?.longitude !== undefined || req.body?.lng !== undefined;
    if (!isPatch || hasLat || hasLng) {
      const nextLat = req.body?.latitude ?? req.body?.lat ?? found.latitude;
      const nextLng = req.body?.longitude ?? req.body?.lng ?? found.longitude;
      const coords = validateAndCoarsenCoords(nextLat, nextLng);
      if (!coords.ok) {
        return res.status(400).json({ detail: coords.detail });
      }
      found.latitude = coords.latitude;
      found.longitude = coords.longitude;
    }

    if (req.body?.description !== undefined) {
      found.description =
        typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
    } else if (!isPatch) {
      found.description = '';
    }
    if (req.body?.category !== undefined) {
      found.category = typeof req.body.category === 'string' ? req.body.category.trim().slice(0, 80) : '';
    }
    if (req.body?.address !== undefined) {
      found.address = typeof req.body.address === 'string' ? req.body.address.trim().slice(0, 300) : '';
    }
    if (req.body?.postalCode !== undefined || req.body?.postal_code !== undefined) {
      const postalRaw = req.body.postalCode ?? req.body.postal_code;
      found.postalCode = typeof postalRaw === 'string' ? postalRaw.trim().slice(0, 32) : '';
    }
    if (req.body?.polygon !== undefined) {
      found.polygon = sanitizePolygonPoints(req.body.polygon);
    }

    found.updatedAt = nowIso();
    saveStore();
    return res.json(found);
  };

  const deleteSavedLocationHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const idx = store.savedLocations.findIndex((loc) => !loc.isDeleted && loc.id === req.params.id);
    if (idx === -1) return res.status(404).json({ detail: 'مکان ذخیره شده یافت نشد.' });
    const [removed] = store.savedLocations.splice(idx, 1);
    saveStore();
    return res.json({ deleted: true, id: removed.id });
  };

  app.get('/api/v1/admin/saved-locations/', listSavedLocationsHandler);
  app.get('/api/admin/saved-locations/', listSavedLocationsHandler);
  app.post('/api/v1/admin/saved-locations/', createSavedLocationHandler);
  app.post('/api/admin/saved-locations/', createSavedLocationHandler);
  app.get('/api/v1/admin/saved-locations/:id/', getSavedLocationDetailHandler);
  app.get('/api/admin/saved-locations/:id/', getSavedLocationDetailHandler);
  app.put('/api/v1/admin/saved-locations/:id/', updateSavedLocationHandler);
  app.put('/api/admin/saved-locations/:id/', updateSavedLocationHandler);
  app.patch('/api/v1/admin/saved-locations/:id/', updateSavedLocationHandler);
  app.patch('/api/admin/saved-locations/:id/', updateSavedLocationHandler);
  app.delete('/api/v1/admin/saved-locations/:id/', deleteSavedLocationHandler);
  app.delete('/api/admin/saved-locations/:id/', deleteSavedLocationHandler);

  // --- Site brand / logo & general site settings + social links ---
  app.get('/api/v1/settings/public/brand/', (_req: Request, res: Response) => {
    res.json(store.siteBrand);
  });

  app.get('/api/v1/settings/public/site/', (_req: Request, res: Response) => {
    res.json(store.siteSettings);
  });

  app.get('/api/v1/admin/settings/site/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'settings')) return;
    return res.json(store.siteSettings);
  });

  const updateSiteSettingsHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'settings')) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const s = store.siteSettings;

    const siteUrlRaw = body.publicSiteUrl ?? body.public_site_url;
    if (siteUrlRaw !== undefined) {
      const checkedSite = validateAndNormalizePublicSiteUrlServer(siteUrlRaw);
      if (!checkedSite.ok) {
        return res.status(400).json({ detail: checkedSite.detail });
      }
      s.publicSiteUrl = checkedSite.value;
    }

    const faviconRaw = body.faviconUrl ?? body.favicon_url;
    if (typeof faviconRaw === 'string') {
      const cleanedFav = faviconRaw.trim();
      if (!isSafeImageOrPathUrl(cleanedFav) || cleanedFav.length > 500) {
        return res.status(400).json({ detail: 'نشانی آیکون سایت نامعتبر است.' });
      }
      s.faviconUrl = cleanedFav;
    }

    const logoRaw = body.brandLogoUrl ?? body.brand_logo_url;
    if (typeof logoRaw === 'string') {
      const cleanedLogo = logoRaw.trim();
      if (!isSafeImageOrPathUrl(cleanedLogo) || cleanedLogo.length > 500) {
        return res.status(400).json({ detail: 'نشانی لوگوی سایت نامعتبر است.' });
      }
      s.brandLogoUrl = cleanedLogo;
    }

    const socialKeys = ['whatsappUrl', 'telegramUrl', 'rubikaUrl', 'instagramUrl'] as const;
    for (const sk of socialKeys) {
      if (body[sk] !== undefined) {
        const checked = normalizeAndValidateSocialUrl(body[sk]);
        if (!checked.ok) {
          return res.status(400).json({ detail: checked.detail });
        }
        s[sk] = checked.value;
      }
    }

    const strKeys = [
      'brandName',
      'tagline',
      'primaryColor',
      'secondaryColor',
      'mainPhone',
      'supportPhone',
      'officePhone',
      'supportEmail',
      'officeAddress',
      'workingHours',
      'defaultMapCenter',
      'maxMediaSizeLabel',
      'allowedMediaFormatsLabel',
    ] as const;
    for (const k of strKeys) {
      if (typeof body[k] === 'string') {
        s[k] = body[k].trim();
      }
    }
    if (typeof body.officeMapConfigured === 'boolean') {
      s.officeMapConfigured = body.officeMapConfigured;
    }
    if (typeof body.autoBackupEnabled === 'boolean') {
      s.autoBackupEnabled = body.autoBackupEnabled;
    }
    if (body.backupFrequency === 'daily' || body.backupFrequency === 'weekly') {
      s.backupFrequency = body.backupFrequency;
    }
    if (typeof body.maintenanceMode === 'boolean') {
      s.maintenanceMode = body.maintenanceMode;
    }
    if (typeof body.defaultMapZoom === 'number' && Number.isFinite(body.defaultMapZoom)) {
      s.defaultMapZoom = Math.max(5, Math.min(19, Math.round(body.defaultMapZoom)));
    }
    if (typeof body.storageLimitMb === 'number' && Number.isFinite(body.storageLimitMb)) {
      s.storageLimitMb = Math.max(100, Math.round(body.storageLimitMb));
    }
    if (typeof body.maxImagesPerProperty === 'number' && Number.isFinite(body.maxImagesPerProperty)) {
      s.maxImagesPerProperty = Math.max(1, Math.min(30, Math.round(body.maxImagesPerProperty)));
    }
    if (typeof body.maxUserAdImages === 'number' && Number.isFinite(body.maxUserAdImages)) {
      s.maxUserAdImages = Math.max(1, Math.min(20, Math.round(body.maxUserAdImages)));
    }
    if (typeof body.maxUserAdVideos === 'number' && Number.isFinite(body.maxUserAdVideos)) {
      s.maxUserAdVideos = Math.max(0, Math.min(5, Math.round(body.maxUserAdVideos)));
    }
    if (typeof body.itemsPerPage === 'number' && Number.isFinite(body.itemsPerPage)) {
      s.itemsPerPage = Math.max(3, Math.min(60, Math.round(body.itemsPerPage)));
    }
    if (body.commissionConfig && typeof body.commissionConfig === 'object') {
      const cc = body.commissionConfig as Record<string, unknown>;
      if (typeof cc.salePercentRate === 'number' && Number.isFinite(cc.salePercentRate) && cc.salePercentRate >= 0) {
        s.commissionConfig.salePercentRate = cc.salePercentRate;
      }
      if (typeof cc.rentMonthFactor === 'number' && Number.isFinite(cc.rentMonthFactor) && cc.rentMonthFactor >= 0) {
        s.commissionConfig.rentMonthFactor = cc.rentMonthFactor;
      }
      if (typeof cc.taxPercent === 'number' && Number.isFinite(cc.taxPercent) && cc.taxPercent >= 0) {
        s.commissionConfig.taxPercent = cc.taxPercent;
      }
      if (typeof cc.configurableNote === 'string') {
        s.commissionConfig.configurableNote = cc.configurableNote.trim();
      }
    }

    s.updatedAt = nowIso();
    syncContactAndSiteSettings();
    store.aboutContactConfig.updatedAt = s.updatedAt;
    saveStore();
    return res.json(store.siteSettings);
  };

  app.put('/api/v1/admin/settings/site/', updateSiteSettingsHandler);
  app.patch('/api/v1/admin/settings/site/', updateSiteSettingsHandler);

  app.put('/api/v1/admin/settings/brand/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'settings')) return;
    const { brandName, tagline, brandLogoUrl } = req.body || {};
    if (typeof brandName === 'string' && brandName.trim()) {
      store.siteBrand.brandName = brandName.trim();
      store.siteSettings.brandName = brandName.trim();
    }
    if (typeof tagline === 'string') {
      store.siteBrand.tagline = tagline.trim();
      store.siteSettings.tagline = tagline.trim();
    }
    if (typeof brandLogoUrl === 'string') {
      store.siteBrand.brandLogoUrl = brandLogoUrl.trim();
      store.siteSettings.brandLogoUrl = brandLogoUrl.trim();
    }
    store.siteSettings.updatedAt = nowIso();
    saveStore();
    res.json(store.siteBrand);
  });

  // --- User Login Audit Events (Persistent, Safe Metadata Only) ---
  app.post('/api/v1/auth/login-event/', (req: Request, res: Response) => {
    const body = req.body || {};
    const rawPhone = String(body.phone || '').replace(/[۰-۹٠-٩]/g, (ch) => {
      const idx = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(ch);
      return idx >= 0 ? String(idx % 10) : ch;
    }).replace(/\D/g, '').slice(0, 13);
    if (!rawPhone) {
      return res.status(400).json({ detail: 'شماره تماس کاربر الزامی است.' });
    }

    const allowedEvents = new Set(['login_password', 'login_otp', 'register', 'logout']);
    const eventType = allowedEvents.has(String(body.eventType))
      ? (String(body.eventType) as StoredUserLoginEvent['eventType'])
      : 'login_password';
    const eventTypeLabels: Record<StoredUserLoginEvent['eventType'], string> = {
      login_password: 'ورود با رمز عبور',
      login_otp: 'ورود با کد یکبار مصرف',
      register: 'ثبت نام و ورود',
      logout: 'خروج از حساب',
    };
    const statusVal: 'success' | 'failed' = body.status === 'failed' ? 'failed' : 'success';
    const forwarded = req.header('x-forwarded-for');
    const rawIp = forwarded ? forwarded.split(',')[0].trim() : req.ip;
    const ua = String(req.header('user-agent') || 'مرورگر وب').slice(0, 140);
    const created: StoredUserLoginEvent = {
      id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
      userId: typeof body.userId === 'string' ? body.userId.slice(0, 80) : undefined,
      userName:
        typeof body.fullName === 'string' && body.fullName.trim()
          ? body.fullName.trim().slice(0, 120)
          : 'کاربر سایت',
      phone: rawPhone,
      role: typeof body.role === 'string' ? body.role.slice(0, 20) : 'user',
      eventType,
      eventTypeLabel: eventTypeLabels[eventType],
      status: statusVal,
      statusLabel: statusVal === 'success' ? 'موفق' : 'ناموفق',
      methodLabel:
        typeof body.methodLabel === 'string' && body.methodLabel.trim()
          ? body.methodLabel.trim().slice(0, 80)
          : eventTypeLabels[eventType],
      ipMasked: maskIpServer(rawIp),
      deviceLabel: ua,
      createdAt: nowIso(),
    };
    store.userLoginEvents.unshift(created);
    if (store.userLoginEvents.length > 500) {
      store.userLoginEvents.length = 500;
    }
    saveStore();
    return res.status(201).json(created);
  });

  app.get('/api/v1/admin/user-logins/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'user_logins')) return;
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const dateFilter = String(req.query.date ?? '').trim().slice(0, 10);
    const eventType = String(req.query.eventType ?? req.query.event_type ?? '').trim();

    let results = [...store.userLoginEvents];
    if (search) {
      results = results.filter(
        (ev) =>
          ev.userName.toLowerCase().includes(search) ||
          ev.phone.toLowerCase().includes(search),
      );
    }
    if (dateFilter) {
      results = results.filter((ev) => ev.createdAt.slice(0, 10) === dateFilter);
    }
    if (eventType && eventType !== 'all') {
      results = results.filter((ev) => ev.eventType === eventType);
    }

    const todayIso = nowIso().slice(0, 10);
    const uniquePhones = new Set(store.userLoginEvents.map((ev) => ev.phone));
    return res.json({
      summary: {
        totalEvents: store.userLoginEvents.length,
        totalLogins: store.userLoginEvents.filter(
          (ev) =>
            (ev.eventType === 'login_password' || ev.eventType === 'login_otp') &&
            ev.status === 'success',
        ).length,
        uniqueUsersCount: uniquePhones.size,
        todayCount: store.userLoginEvents.filter((ev) => ev.createdAt.slice(0, 10) === todayIso).length,
        registerCount: store.userLoginEvents.filter((ev) => ev.eventType === 'register').length,
      },
      results,
    });
  });

  // --- About Us & Contact Us CMS Settings (Public GET + Admin PUT/PATCH) ---
  const sanitizeManagedImageCfg = (raw: unknown): StoredManagedImageConfig | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const obj = raw as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (url && !isSafeImageOrPathUrl(url)) return undefined;
    const numInRange = (v: unknown, min: number, max: number): number | null => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n)) return null;
      return Math.max(min, Math.min(max, n));
    };
    const fitRaw = String(obj.objectFit || 'cover');
    const objectFit: 'cover' | 'contain' | 'fill' =
      fitRaw === 'contain' || fitRaw === 'fill' ? fitRaw : 'cover';
    return {
      url,
      width: numInRange(obj.width, 40, 2400),
      height: numInRange(obj.height, 40, 2400),
      objectFit,
      objectPosition:
        typeof obj.objectPosition === 'string' ? obj.objectPosition.slice(0, 40) : '50% 50%',
      cropX: numInRange(obj.cropX, 0, 100) ?? 50,
      cropY: numInRange(obj.cropY, 0, 100) ?? 50,
      zoom: numInRange(obj.zoom, 1, 3) ?? 1,
      aspectRatio:
        typeof obj.aspectRatio === 'string' ? obj.aspectRatio.slice(0, 16) : 'auto',
      alt: typeof obj.alt === 'string' ? obj.alt.slice(0, 180) : '',
    };
  };

  const buildAboutContactResponse = () => {
    const cur = store.aboutContactConfig;
    let lat =
      typeof cur.contact.officeLatitude === 'number' && Number.isFinite(cur.contact.officeLatitude)
        ? cur.contact.officeLatitude
        : null;
    let lng =
      typeof cur.contact.officeLongitude === 'number' && Number.isFinite(cur.contact.officeLongitude)
        ? cur.contact.officeLongitude
        : null;
    if ((lat === null || lng === null) && cur.contact.defaultMapCenter) {
      const parts = cur.contact.defaultMapCenter.split(',').map((s) => Number(s.trim()));
      if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        lat = parts[0];
        lng = parts[1];
      }
    }
    return {
      ...cur,
      aboutOwnerImageUrl: cur.aboutOwnerImageUrl ?? cur.aboutManagementImageUrl ?? '',
      aboutManagementImageUrl: cur.aboutManagementImageUrl ?? cur.aboutOwnerImageUrl ?? '',
      contact: {
        ...cur.contact,
        officeLatitude: lat,
        officeLongitude: lng,
      },
      officeLatitude: lat,
      officeLongitude: lng,
    };
  };

  app.get('/api/v1/cms/about-contact/', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildAboutContactResponse());
  });

  app.get('/api/v1/admin/cms/about-contact/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'content')) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildAboutContactResponse());
  });

  const updateAboutContactHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'content')) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const cur = store.aboutContactConfig;

    const strFields: Array<keyof StoredAboutContactConfig> = [
      'aboutHeroBadge',
      'aboutHeroTitle',
      'aboutHeroSubtitle',
      'aboutStoryTitle',
      'aboutGoalsTitle',
      'aboutGoalsSubtitle',
      'aboutOfficeImageUrl',
      'aboutOfficeImageLabel',
      'aboutManagementSectionTitle',
      'aboutManagementRoleTitle',
      'aboutManagementName',
      'aboutManagementMessage',
      'aboutManagementImageUrl',
      'aboutManagementNote',
      'contactHeroBadge',
      'contactHeroTitle',
      'contactHeroSubtitle',
      'contactFormTitle',
      'contactFormSubtitle',
      'contactOfficeInfoTitle',
      'contactSocialTitle',
      'contactSocialNote',
      'contactMapTitle',
      'contactMapSubtitle',
      'contactImageUrl',
      'contactImageLabel',
    ];

    const rawContactMapMode = body.contactMapMode ?? body.contact_map_mode;
    if (typeof rawContactMapMode === 'string') {
      const modeVal = rawContactMapMode.trim().toLowerCase();
      cur.contactMapMode = modeVal === 'static' ? 'static' : 'dynamic';
    }

    for (const key of strFields) {
      if (typeof body[key] === 'string') {
        const val = body[key].trim();
        if (
          (key === 'aboutOfficeImageUrl' ||
            key === 'aboutManagementImageUrl' ||
            key === 'contactImageUrl') &&
          !isSafeImageOrPathUrl(val)
        ) {
          return res.status(400).json({ detail: 'نشانی تصویر معتبر نیست.' });
        }
        (cur as unknown as Record<string, unknown>)[key] = val;
      }
    }

    if (Array.isArray(body.aboutStoryParagraphs)) {
      cur.aboutStoryParagraphs = body.aboutStoryParagraphs
        .map((p) => String(p).trim())
        .filter(Boolean)
        .slice(0, 12);
    }

    if (Array.isArray(body.aboutCards)) {
      const allowedIcons = new Set(['target', 'award', 'handshake', 'shield', 'building', 'check']);
      cur.aboutCards = body.aboutCards
        .map((item, idx): StoredAboutServiceCard | null => {
          if (!item || typeof item !== 'object') return null;
          const obj = item as Record<string, unknown>;
          const title = String(obj.title || '').trim();
          const description = String(obj.description || '').trim();
          if (!title && !description) return null;
          const iconRaw = String(obj.icon || 'target');
          return {
            id: String(obj.id || `card-${idx + 1}`).slice(0, 40),
            title: title.slice(0, 140),
            description: description.slice(0, 500),
            icon: (allowedIcons.has(iconRaw) ? iconRaw : 'target') as StoredAboutServiceCard['icon'],
          };
        })
        .filter((x): x is StoredAboutServiceCard => x !== null)
        .slice(0, 12);
    }

    // Accept both nested body.contact and flat body contact/social/management fields
    const nestedContact =
      body.contact && typeof body.contact === 'object'
        ? (body.contact as Record<string, unknown>)
        : {};
    const contactInput: Record<string, unknown> = { ...body, ...nestedContact };

    // Map frontend flat management/contact aliases if present
    if (typeof body.aboutManagementTitle === 'string') {
      cur.aboutManagementSectionTitle = body.aboutManagementTitle.trim();
    }
    if (typeof body.aboutOwnerRoleTitle === 'string') {
      cur.aboutManagementRoleTitle = body.aboutOwnerRoleTitle.trim();
    }
    if (typeof body.aboutOwnerName === 'string') {
      cur.aboutManagementName = body.aboutOwnerName.trim();
    }
    if (typeof body.aboutOwnerMessage === 'string') {
      cur.aboutManagementMessage = body.aboutOwnerMessage.trim();
    }
    if (typeof body.aboutOwnerImageUrl === 'string') {
      const val = body.aboutOwnerImageUrl.trim();
      if (!isSafeImageOrPathUrl(val)) {
        return res.status(400).json({ detail: 'نشانی تصویر مدیریت معتبر نیست.' });
      }
      cur.aboutManagementImageUrl = val;
      cur.aboutOwnerImageUrl = val;
    }
    const officeCfg = sanitizeManagedImageCfg(body.aboutOfficeImageConfig);
    if (officeCfg) {
      cur.aboutOfficeImageConfig = officeCfg;
      if (typeof officeCfg.url === 'string') {
        cur.aboutOfficeImageUrl = officeCfg.url;
      }
    }
    const ownerCfg = sanitizeManagedImageCfg(body.aboutOwnerImageConfig);
    if (ownerCfg) {
      cur.aboutOwnerImageConfig = ownerCfg;
      if (typeof ownerCfg.url === 'string') {
        cur.aboutManagementImageUrl = ownerCfg.url;
        cur.aboutOwnerImageUrl = ownerCfg.url;
      }
    }
    const contactCfg = sanitizeManagedImageCfg(body.contactImageConfig);
    if (contactCfg) {
      cur.contactImageConfig = contactCfg;
      if (typeof contactCfg.url === 'string') {
        cur.contactImageUrl = contactCfg.url;
      }
    }
    if (typeof body.aboutOwnerNote === 'string') {
      cur.aboutManagementNote = body.aboutOwnerNote.trim();
    }
    if (typeof body.contactInfoTitle === 'string') {
      cur.contactOfficeInfoTitle = body.contactInfoTitle.trim();
    }
    if (typeof body.contactSocialSubtitle === 'string') {
      cur.contactSocialNote = body.contactSocialSubtitle.trim();
    }

    const socialFieldPairs: Array<
      readonly ['whatsappUrl' | 'telegramUrl' | 'rubikaUrl' | 'instagramUrl', string]
    > = [
      ['whatsappUrl', 'whatsapp_url'],
      ['telegramUrl', 'telegram_url'],
      ['rubikaUrl', 'rubika_url'],
      ['instagramUrl', 'instagram_url'],
    ];
    for (const [camelKey, snakeKey] of socialFieldPairs) {
      const rawVal =
        contactInput[camelKey] !== undefined ? contactInput[camelKey] : contactInput[snakeKey];
      if (rawVal !== undefined) {
        const checked = normalizeAndValidateSocialUrl(rawVal);
        if (!checked.ok) {
          return res.status(400).json({ detail: checked.detail });
        }
        cur.contact[camelKey] = checked.value;
        store.siteSettings[camelKey] = checked.value;
      }
    }

    const contactStrPairs: Array<
      readonly [
        'mainPhone' | 'officePhone' | 'supportPhone' | 'supportEmail' | 'officeAddress' | 'workingHours' | 'defaultMapCenter',
        string,
      ]
    > = [
      ['mainPhone', 'main_phone'],
      ['officePhone', 'office_phone'],
      ['supportPhone', 'support_phone'],
      ['supportEmail', 'support_email'],
      ['officeAddress', 'office_address'],
      ['workingHours', 'working_hours'],
      ['defaultMapCenter', 'default_map_center'],
    ];
    for (const [camelKey, snakeKey] of contactStrPairs) {
      const rawVal =
        contactInput[camelKey] !== undefined ? contactInput[camelKey] : contactInput[snakeKey];
      if (typeof rawVal === 'string') {
        const val = rawVal.trim();
        cur.contact[camelKey] = val;
        store.siteSettings[camelKey] = val;
      }
    }

    const rawMapConfigured =
      contactInput.officeMapConfigured !== undefined
        ? contactInput.officeMapConfigured
        : contactInput.office_map_configured;
    if (typeof rawMapConfigured === 'boolean') {
      cur.contact.officeMapConfigured = rawMapConfigured;
      store.siteSettings.officeMapConfigured = rawMapConfigured;
    }

    const rawZoom =
      contactInput.defaultMapZoom !== undefined
        ? contactInput.defaultMapZoom
        : contactInput.default_map_zoom;
    if (typeof rawZoom === 'number' && Number.isFinite(rawZoom)) {
      const clampedZoom = Math.max(5, Math.min(19, Math.round(rawZoom)));
      cur.contact.defaultMapZoom = clampedZoom;
      store.siteSettings.defaultMapZoom = clampedZoom;
    }

    const rawLat = contactInput.officeLatitude ?? contactInput.office_latitude;
    const rawLng = contactInput.officeLongitude ?? contactInput.office_longitude;
    if (
      rawLat !== undefined &&
      rawLng !== undefined &&
      rawLat !== null &&
      rawLng !== null &&
      String(rawLat).trim() !== '' &&
      String(rawLng).trim() !== '' &&
      Number.isFinite(Number(rawLat)) &&
      Number.isFinite(Number(rawLng))
    ) {
      const coordCheck = validateAndCoarsenCoords(rawLat, rawLng);
      if (!coordCheck.ok) {
        return res.status(400).json({ detail: coordCheck.detail });
      }
      const centerStr = `${coordCheck.latitude}, ${coordCheck.longitude}`;
      cur.contact.officeLatitude = coordCheck.latitude;
      cur.contact.officeLongitude = coordCheck.longitude;
      cur.contact.defaultMapCenter = centerStr;
      cur.contact.officeMapConfigured = true;
      store.siteSettings.defaultMapCenter = centerStr;
      store.siteSettings.officeMapConfigured = true;
    }

    cur.updatedAt = nowIso();
    store.siteSettings.updatedAt = cur.updatedAt;
    syncContactAndSiteSettings();
    saveStore();
    res.setHeader('Cache-Control', 'no-store');
    return res.json(buildAboutContactResponse());
  };

  app.put('/api/v1/admin/cms/about-contact/', updateAboutContactHandler);
  app.patch('/api/v1/admin/cms/about-contact/', updateAboutContactHandler);

  // --- Active Areas («محدوده های دارای فایل فعال») CMS + Public Locations API ---
  const ensureActiveAreas = (): StoredActiveAreasConfig => {
    if (!store.activeAreasConfig || !Array.isArray(store.activeAreasConfig.items)) {
      store.activeAreasConfig = createDefaultActiveAreasConfig(nowIso());
    }
    return store.activeAreasConfig;
  };

  const computeAreaLivePropertyCount = (area: StoredActiveAreaItem): number => {
    const activeListings = store.properties.filter((p) => !p.isDeleted && p.status === 'active');
    const tokens = new Set<string>(
      [area.name, ...(Array.isArray(area.districts) ? area.districts : [])]
        .map((s) => String(s || '').trim().toLowerCase())
        .filter(Boolean),
    );
    const areaCity = String(area.city || '').trim().toLowerCase();
    return activeListings.filter((p) => {
      const pCity = String(p.city || '').trim().toLowerCase();
      const pDistrict = String(p.district || '').trim().toLowerCase();
      if (areaCity && pCity && pCity !== areaCity) return false;
      if (tokens.size === 0) return Boolean(areaCity && pCity === areaCity);
      for (const tok of tokens) {
        if (pDistrict.includes(tok) || tok.includes(pDistrict)) {
          if (pDistrict) return true;
        }
      }
      return false;
    }).length;
  };

  const buildPublicActiveAreas = () => {
    const cfg = ensureActiveAreas();
    const sorted = [...cfg.items]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((item) => ({
        ...item,
        imageUrl: item.imageUrl || cfg.defaultImageUrl || '/assets/kashaneh-studio-bg.png',
        propertyCount: computeAreaLivePropertyCount(item),
      }));
    return {
      ...cfg,
      items: sorted,
    };
  };

  app.get('/api/v1/locations/', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const data = buildPublicActiveAreas();
    const activeItems = data.items
      .filter((item) => item.isActive !== false)
      .slice(0, Math.max(1, Math.min(24, data.displayCount || 8)));
    res.json({
      results: activeItems,
      meta: {
        sectionTitle: data.sectionTitle,
        sectionSubtitle: data.sectionSubtitle,
        displayCount: data.displayCount,
        cardLayout: data.cardLayout,
        defaultImageUrl: data.defaultImageUrl,
      },
    });
  });

  app.get('/api/v1/cms/active-areas/', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const data = buildPublicActiveAreas();
    res.json({
      ...data,
      items: data.items.filter((item) => item.isActive !== false),
    });
  });

  app.get('/api/v1/admin/cms/active-areas/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'content')) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildPublicActiveAreas());
  });

  const updateActiveAreasHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'content')) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const cfg = ensureActiveAreas();

    if (typeof body.sectionTitle === 'string') {
      cfg.sectionTitle = body.sectionTitle.trim().slice(0, 140) || cfg.sectionTitle;
    }
    if (typeof body.sectionSubtitle === 'string') {
      cfg.sectionSubtitle = body.sectionSubtitle.trim().slice(0, 260);
    }
    if (typeof body.displayCount === 'number' && Number.isFinite(body.displayCount)) {
      cfg.displayCount = Math.max(1, Math.min(24, Math.round(body.displayCount)));
    }
    if (
      body.cardLayout === 'grid-2' ||
      body.cardLayout === 'grid-3' ||
      body.cardLayout === 'grid-4'
    ) {
      cfg.cardLayout = body.cardLayout;
    }
    if (typeof body.defaultImageUrl === 'string') {
      const defUrl = body.defaultImageUrl.trim();
      if (defUrl && !isSafeImageOrPathUrl(defUrl)) {
        return res.status(400).json({ detail: 'نشانی تصویر پیش فرض معتبر نیست.' });
      }
      cfg.defaultImageUrl = defUrl;
    }
    if (Array.isArray(body.items)) {
      const nextItems: StoredActiveAreaItem[] = [];
      for (let i = 0; i < body.items.length && i < 40; i += 1) {
        const raw = body.items[i] as Record<string, unknown>;
        if (!raw || typeof raw !== 'object') continue;
        const name = String(raw.name || '').trim().slice(0, 100);
        if (!name) continue;
        const slugBase = String(raw.slug || name)
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^a-z0-9\u0600-\u06ff-]/g, '');
        const imgUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
        if (imgUrl && !isSafeImageOrPathUrl(imgUrl)) {
          return res.status(400).json({ detail: `نشانی تصویر برای محدوده ${name} معتبر نیست.` });
        }
        const imgCfg = sanitizeManagedImageCfg(raw.imageConfig);
        const districts = Array.isArray(raw.districts)
          ? raw.districts.map((d) => String(d || '').trim()).filter(Boolean).slice(0, 30)
          : [];
        nextItems.push({
          slug: slugBase || `area-${i + 1}`,
          name,
          city: String(raw.city || 'تبریز').trim().slice(0, 80),
          province: String(raw.province || 'آذربایجان شرقی').trim().slice(0, 80),
          description: String(raw.description || '').trim().slice(0, 260),
          imageUrl: imgCfg?.url ?? imgUrl,
          imageConfig: imgCfg,
          isActive: raw.isActive !== false,
          order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? Math.round(raw.order) : i + 1,
          districts,
          linkQuery: typeof raw.linkQuery === 'string' ? raw.linkQuery.trim().slice(0, 180) : '',
        });
      }
      cfg.items = nextItems;
    }

    cfg.updatedAt = nowIso();
    store.activeAreasConfig = cfg;
    saveStore();
    res.setHeader('Cache-Control', 'no-store');
    return res.json(buildPublicActiveAreas());
  };

  app.put('/api/v1/admin/cms/active-areas/', updateActiveAreasHandler);
  app.patch('/api/v1/admin/cms/active-areas/', updateActiveAreasHandler);

  // --- Real Media Upload / Library Management (Enriched Filters, Dependencies, Download, Batch) ---
  function computeMediaDependencies(item: StoredMediaItem) {
    const codeNorm = (item.propertyCode || '').trim().toLowerCase();
    const linkedProperties: Array<{
      id: string;
      code: string;
      title: string;
      category: string;
      dealType: string;
      status: string;
    }> = [];
    const seenCodes = new Set<string>();
    for (const p of store.catalogContext) {
      const pCode = (p.code || '').trim();
      const matchesCode = Boolean(codeNorm && pCode.toLowerCase() === codeNorm);
      const matchesUrl =
        Boolean(item.url) &&
        ((Array.isArray(p.images) && p.images.some((img) => img.url === item.url)) ||
          p.videoUrl === item.url);
      if (matchesCode || matchesUrl) {
        if (!seenCodes.has(pCode || p.id || p.title)) {
          seenCodes.add(pCode || p.id || p.title);
          linkedProperties.push({
            id: p.id || pCode,
            code: pCode,
            title: p.title,
            category: p.category,
            dealType: p.dealType,
            status: p.status,
          });
        }
      }
    }
    const cmsUsages: string[] = [];
    if (store.siteSettings.brandLogoUrl === item.url) cmsUsages.push('لوگوی برند سایت');
    if (store.siteSettings.faviconUrl === item.url) cmsUsages.push('آیکون سایت (Favicon)');
    if (store.aboutContactConfig.aboutOfficeImageUrl === item.url) cmsUsages.push('تصویر دفتر در درباره ما');
    if (store.aboutContactConfig.aboutManagementImageUrl === item.url) cmsUsages.push('تصویر مدیریت در درباره ما');
    if (store.seoSettings.ogDefaultImage === item.url) cmsUsages.push('تصویر پیش فرض Open Graph سئو');

    const activeCount = linkedProperties.filter((p) => p.status === 'active').length;
    return {
      linkedProperties,
      cmsUsages,
      usageCount: linkedProperties.length + cmsUsages.length,
      activeCount,
      hasBlockingDependencies: activeCount > 0 || cmsUsages.length > 0,
    };
  }

  function enrichMediaItem(item: StoredMediaItem) {
    const deps = computeMediaDependencies(item);
    return {
      ...item,
      isPrimary: Boolean(item.isPrimary),
      sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
      linkedProperties: deps.linkedProperties,
      cmsUsages: deps.cmsUsages,
      usageCount: deps.usageCount,
    };
  }

  app.get('/api/v1/admin/media/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
    const mediaType = typeof req.query.mediaType === 'string' ? req.query.mediaType : '';
    const propertyCodeFilter = typeof req.query.propertyCode === 'string' ? req.query.propertyCode.trim().toLowerCase() : '';
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const dealTypeFilter = typeof req.query.dealType === 'string' ? req.query.dealType.trim() : '';
    const propertyStatusFilter = typeof req.query.propertyStatus === 'string' ? req.query.propertyStatus.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let results = store.media.filter((m) => !m.isDeleted).map(enrichMediaItem);
    if (scope && scope !== 'all') {
      results = results.filter((m) => m.scope === scope);
    }
    if (mediaType && mediaType !== 'all') {
      results = results.filter((m) => m.mediaType === mediaType);
    }
    if (propertyCodeFilter) {
      results = results.filter(
        (m) =>
          (m.propertyCode || '').toLowerCase().includes(propertyCodeFilter) ||
          m.linkedProperties.some((p) => p.code.toLowerCase().includes(propertyCodeFilter)),
      );
    }
    if (categoryFilter && categoryFilter !== 'all') {
      results = results.filter((m) => m.linkedProperties.some((p) => p.category === categoryFilter));
    }
    if (dealTypeFilter && dealTypeFilter !== 'all') {
      results = results.filter((m) => m.linkedProperties.some((p) => p.dealType === dealTypeFilter));
    }
    if (propertyStatusFilter && propertyStatusFilter !== 'all') {
      results = results.filter((m) => m.linkedProperties.some((p) => p.status === propertyStatusFilter));
    }
    if (q) {
      results = results.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.alt.toLowerCase().includes(q) ||
          (m.propertyCode || '').toLowerCase().includes(q) ||
          m.linkedProperties.some(
            (p) => p.code.toLowerCase().includes(q) || p.title.toLowerCase().includes(q),
          ),
      );
    }
    res.json({ results });
  });

  app.get('/api/v1/admin/media/:id/dependencies/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => !m.isDeleted && m.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    const deps = computeMediaDependencies(item);
    return res.json({
      id: item.id,
      title: item.title,
      url: item.url,
      ...deps,
    });
  });

  app.get('/api/v1/admin/media/:id/download/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => !m.isDeleted && m.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    const safeName = path.basename(item.filename || '');
    if (!safeName) return res.status(404).json({ detail: 'فایل اصلی روی سرور موجود نیست.' });
    const fullPath = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ detail: 'فایل روی سرور یافت نشد.' });
    }
    return res.download(fullPath, safeName);
  });

  app.get('/api/v1/admin/properties/:propertyId/media-zip/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['ad_templates', 'properties', 'bots'])) return;
    const rawId = String(req.params.propertyId || '').trim();
    const prop = store.catalogContext.find(
      (p) => !p.isDeleted && (p.id === rawId || p.code === rawId),
    );
    if (!prop) {
      return res.status(404).json({ detail: 'ملک مورد نظر در آرشیو سامانه یافت نشد.' });
    }
    const rawMediaParam = req.query.media_ids ?? req.query.mediaIds;
    const selectedMediaIds: string[] = [];
    const paramList = Array.isArray(rawMediaParam) ? rawMediaParam : rawMediaParam !== undefined ? [rawMediaParam] : [];
    for (const entry of paramList) {
      for (const part of String(entry || '').split(',')) {
        const cleaned = part.trim();
        if (cleaned && !selectedMediaIds.includes(cleaned)) selectedMediaIds.push(cleaned);
      }
    }

    const zipResult = buildPropertyMediaZipBuffer({
      propertyEntry: prop,
      archiveMedia: store.media,
      uploadsDir: UPLOADS_DIR,
      publicDir: path.resolve(process.cwd(), 'public'),
      projectRoot: process.cwd(),
      selectedMediaIds: selectedMediaIds.length > 0 ? selectedMediaIds : undefined,
    });
    if (!zipResult.ok) {
      return res.status(zipResult.status).json({
        detail: zipResult.detail,
        missing_files: zipResult.missingFiles,
      });
    }
    const safeCode =
      String(prop.code || prop.id || 'property')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'property';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="property-${safeCode}-media.zip"`);
    res.setHeader('Content-Length', String(zipResult.zipBuffer.length));
    res.setHeader('X-Media-Count', String(zipResult.fileCount));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(zipResult.zipBuffer);
  });

  app.post('/api/v1/admin/media/batch/', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '').trim();
    const auth = authorizeExpressAdmin(req, res, ['content', 'properties'], {
      crudAction: action === 'delete' ? 'delete' : 'edit',
      adminAction: action === 'delete' ? 'batch_media_delete' : undefined,
    });
    if (!auth) return;

    const mediaIds = Array.isArray(body.mediaIds ?? body.media_ids)
      ? ((body.mediaIds ?? body.media_ids) as unknown[]).map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    if (mediaIds.length === 0) {
      return res.status(400).json({ detail: 'هیچ فایلی انتخاب نشده است.' });
    }

    if (action === 'update_alt') {
      const alt = String(body.alt ?? body.alt_text ?? '').trim();
      if (!alt) return res.status(400).json({ detail: 'متن جایگزین (Alt) الزامی است.' });
      let updatedCount = 0;
      for (const m of store.media) {
        if (!m.isDeleted && mediaIds.includes(m.id)) {
          m.alt = alt;
          updatedCount += 1;
        }
      }
      saveStore();
      return res.json({ action, updatedCount });
    }

    if (action === 'link_property') {
      const propCode = String(body.propertyCode ?? body.property_code ?? '').trim();
      let updatedCount = 0;
      for (const m of store.media) {
        if (!m.isDeleted && mediaIds.includes(m.id)) {
          m.propertyCode = propCode || undefined;
          if (propCode) m.scope = 'property';
          updatedCount += 1;
        }
      }
      saveStore();
      return res.json({ action, updatedCount, propertyCode: propCode });
    }

    if (action === 'delete') {
      const forceUnlink = Boolean(body.forceUnlink ?? body.force_unlink);
      const blocking: Array<{ id: string; title: string; activeCount: number; cmsUsages: string[] }> = [];
      for (const id of mediaIds) {
        const item = store.media.find((m) => !m.isDeleted && m.id === id);
        if (!item) continue;
        const deps = computeMediaDependencies(item);
        if (deps.hasBlockingDependencies && !forceUnlink) {
          blocking.push({
            id: item.id,
            title: item.title,
            activeCount: deps.activeCount,
            cmsUsages: deps.cmsUsages,
          });
        }
      }
      if (blocking.length > 0) {
        return res.status(409).json({
          code: 'MEDIA_IN_USE',
          detail: 'برخی فایل های انتخابی در آگهی های فعال یا بخش های سایت استفاده می شوند. برای حذف، گزینه لغو اتصال و حذف اجباری را تایید کنید.',
          blocking,
        });
      }

      const deletedUrls: string[] = [];
      const remaining: StoredMediaItem[] = [];
      let deletedCount = 0;
      for (const item of store.media) {
        if (mediaIds.includes(item.id)) {
          deletedUrls.push(item.url);
          removeLocalFileIfOwned(item.filename);
          deletedCount += 1;
        } else {
          remaining.push(item);
        }
      }
      store.media = remaining;
      for (const p of store.catalogContext) {
        if (Array.isArray(p.images)) {
          p.images = p.images.filter((img) => !deletedUrls.includes(img.url));
        }
        if (p.videoUrl && deletedUrls.includes(p.videoUrl)) {
          p.videoUrl = undefined;
        }
      }
      saveStore();
      return res.json({ action, deletedCount, deletedIds: mediaIds, unlinkedUrls: deletedUrls });
    }

    return res.status(400).json({ detail: 'عملیات گروهی معتبر نیست.' });
  });

  app.post('/api/v1/media/upload/', (req: Request, res: Response) => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ detail: err.message || 'خطا در آپلود فایل.' });
      }
      const file = req.file;
      if (!file) {
        return res.status(400).json({ detail: 'فایلی انتخاب نشده است.' });
      }
      const scope = ((req.body?.scope as string) || 'library').trim() as StoredMediaItem['scope'];
      const isFaviconScope = scope === 'favicon';
      const isVideo = ALLOWED_VIDEO_MIME.has(file.mimetype);
      const maxBytes = isFaviconScope
        ? 2 * 1024 * 1024
        : isVideo
          ? 80 * 1024 * 1024
          : 15 * 1024 * 1024;
      if (file.size > maxBytes) {
        removeLocalFileIfOwned(file.filename);
        return res.status(400).json({
          detail: isFaviconScope
            ? 'حجم آیکون سایت (Favicon) نباید بیشتر از ۲ مگابایت باشد.'
            : isVideo
              ? 'حجم ویدئو نباید بیشتر از ۸۰ مگابایت باشد.'
              : 'حجم تصویر نباید بیشتر از ۱۵ مگابایت باشد.',
        });
      }

      const fullPath = path.join(UPLOADS_DIR, path.basename(file.filename));
      const ext = path.extname(file.originalname || '').toLowerCase();
      const magicRes = verifyUploadedFileMagicAndHash(fullPath, file.mimetype, ext, isFaviconScope);
      if (!magicRes.ok) {
        removeLocalFileIfOwned(file.filename);
        return res.status(400).json({ detail: magicRes.detail });
      }

      const propertyCode =
        typeof req.body?.propertyCode === 'string' && req.body.propertyCode.trim()
          ? req.body.propertyCode.trim()
          : undefined;

      if (propertyCode) {
        const dup = store.media.find(
          (m) =>
            m.contentHash === magicRes.contentHash &&
            (m.propertyCode || '').toLowerCase() === propertyCode.toLowerCase(),
        );
        if (dup) {
          removeLocalFileIfOwned(file.filename);
          return res.status(409).json({
            code: 'DUPLICATE_MEDIA_FILE',
            detail: `فایل تکراری است و قبلا با نام «${dup.title}» برای ملک ${propertyCode} ثبت شده است.`,
          });
        }
      }

      const rawTitle =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim()
          : path.parse(file.originalname).name || 'فایل رسانه';
      const rawAlt =
        typeof req.body?.alt === 'string' && req.body.alt.trim() ? req.body.alt.trim() : rawTitle;
      const dimensions =
        typeof req.body?.dimensions === 'string' && req.body.dimensions.trim()
          ? req.body.dimensions.trim()
          : isFaviconScope
            ? 'آیکون سایت'
            : isVideo
              ? 'ویدئو'
              : 'تصویر استاندارد';

      const createdItem: StoredMediaItem = {
        id: `media-${crypto.randomUUID().slice(0, 10)}`,
        title: rawTitle,
        alt: rawAlt,
        url: `/uploads/${file.filename}`,
        filename: file.filename,
        mediaType: isVideo ? 'video' : 'image',
        fileType: ext === '.ico' ? 'image/x-icon' : file.mimetype,
        dimensions,
        sizeBytes: file.size,
        sizeLabel: formatSizeFaServer(file.size),
        scope,
        propertyCode,
        contentHash: magicRes.contentHash,
        uploadedAt: nowIso(),
      };
      store.media.unshift(createdItem);
      saveStore();
      return res.status(201).json(enrichMediaItem(createdItem));
    });
  });

  app.patch('/api/v1/admin/media/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => !m.isDeleted && m.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      item.title = req.body.title.trim();
    }
    if (typeof req.body?.alt === 'string' && req.body.alt.trim()) {
      item.alt = req.body.alt.trim();
    }
    if (typeof req.body?.propertyCode === 'string') {
      item.propertyCode = req.body.propertyCode.trim() || undefined;
    } else if (typeof req.body?.property_code === 'string') {
      item.propertyCode = req.body.property_code.trim() || undefined;
    }
    saveStore();
    return res.json(enrichMediaItem(item));
  });

  app.post('/api/v1/admin/media/:id/set-primary/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'], { crudAction: 'edit' })) return;
    const target = store.media.find((m) => !m.isDeleted && m.id === req.params.id);
    if (!target) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    if (target.mediaType === 'video') {
      return res.status(400).json({ detail: 'ویدئو نمی تواند به عنوان تصویر اصلی انتخاب شود.' });
    }
    const propCodeNorm = (target.propertyCode || '').trim().toLowerCase();
    for (const m of store.media) {
      if (m.id === target.id) {
        m.isPrimary = true;
      } else if (propCodeNorm && (m.propertyCode || '').trim().toLowerCase() === propCodeNorm) {
        m.isPrimary = false;
      }
    }
    if (propCodeNorm) {
      for (const p of store.properties) {
        const matchesProp =
          (p.code || '').trim().toLowerCase() === propCodeNorm ||
          p.images.some((img) => img.url === target.url);
        if (!matchesProp) continue;
        const idx = p.images.findIndex((img) => img.url === target.url);
        if (idx >= 0) {
          const [picked] = p.images.splice(idx, 1);
          p.images.unshift(picked);
          p.images.forEach((img, i) => {
            img.isPrimary = i === 0;
            img.order = i + 1;
          });
          p.updatedAt = nowIso();
          p.version = (p.version || 1) + 1;
        }
      }
      syncCatalogContextFromProperties(store);
    }
    saveStore();
    return res.json(enrichMediaItem(target));
  });

  app.post('/api/v1/admin/properties/:propertyId/media/reorder/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'], { crudAction: 'edit' })) return;
    const rawPropId = String(req.params.propertyId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const rawIds = body.media_ids ?? body.mediaIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ detail: 'لیست شناسه رسانه ها برای مرتب سازی الزامی است.' });
    }
    const orderedIds = rawIds.map((x) => String(x || '').trim()).filter(Boolean);
    const prop = store.properties.find(
      (p) => !p.isDeleted && (p.id === rawPropId || (p.code || '').toLowerCase() === rawPropId.toLowerCase()),
    );
    const propCodeNorm = (prop?.code || rawPropId).trim().toLowerCase();

    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => {
      if (!orderMap.has(id)) orderMap.set(id, idx);
    });

    const matchedUrlsInOrder: string[] = [];
    for (const id of orderedIds) {
      const m = store.media.find((item) => !item.isDeleted && item.id === id);
      if (m && (m.propertyCode || '').trim().toLowerCase() === propCodeNorm) {
        const orderIdx = orderMap.get(id)!;
        m.sortOrder = orderIdx;
        if (m.mediaType !== 'video') {
          m.isPrimary = matchedUrlsInOrder.length === 0;
        }
        matchedUrlsInOrder.push(m.url);
      }
    }

    if (prop && Array.isArray(prop.images)) {
      const urlRank = new Map<string, number>();
      matchedUrlsInOrder.forEach((url, idx) => urlRank.set(url, idx));
      prop.images.sort((a, b) => {
        const ra = urlRank.has(a.url) ? urlRank.get(a.url)! : 9999;
        const rb = urlRank.has(b.url) ? urlRank.get(b.url)! : 9999;
        return ra - rb;
      });
      prop.images.forEach((img, idx) => {
        img.isPrimary = idx === 0;
        img.order = idx + 1;
      });
      prop.updatedAt = nowIso();
      prop.version = (prop.version || 1) + 1;
    }
    syncCatalogContextFromProperties(store);

    saveStore();
    return res.json({
      property_id: prop?.id || rawPropId,
      property_code: prop?.code || rawPropId,
      ordered_ids: orderedIds,
    });
  });

  app.post('/api/v1/admin/media/:id/replace/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => !m.isDeleted && m.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'رسانه یافت نشد.' });

    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ detail: err.message || 'خطا در جایگزینی فایل.' });
      }
      const file = req.file;
      if (!file) {
        return res.status(400).json({ detail: 'فایل جایگزین انتخاب نشده است.' });
      }
      const isVideo = ALLOWED_VIDEO_MIME.has(file.mimetype);
      const fullPath = path.join(UPLOADS_DIR, path.basename(file.filename));
      const ext = path.extname(file.originalname || '').toLowerCase();
      const magicRes = verifyUploadedFileMagicAndHash(fullPath, file.mimetype, ext, item.scope === 'favicon');
      if (!magicRes.ok) {
        removeLocalFileIfOwned(file.filename);
        return res.status(400).json({ detail: magicRes.detail });
      }
      const oldFilename = item.filename;
      item.filename = file.filename;
      item.url = `/uploads/${file.filename}`;
      item.mediaType = isVideo ? 'video' : 'image';
      item.fileType = ext === '.ico' ? 'image/x-icon' : file.mimetype;
      item.sizeBytes = file.size;
      item.sizeLabel = formatSizeFaServer(file.size);
      item.contentHash = magicRes.contentHash;
      if (typeof req.body?.dimensions === 'string' && req.body.dimensions.trim()) {
        item.dimensions = req.body.dimensions.trim();
      }
      item.uploadedAt = nowIso();
      removeLocalFileIfOwned(oldFilename);
      saveStore();
      return res.json(enrichMediaItem(item));
    });
  });

  app.delete('/api/v1/admin/media/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const idx = store.media.findIndex((m) => !m.isDeleted && m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    const item = store.media[idx];
    const forceUnlink =
      req.query.force_unlink === 'true' ||
      req.query.forceUnlink === 'true' ||
      req.body?.force_unlink === true ||
      req.body?.forceUnlink === true;

    const deps = computeMediaDependencies(item);
    if (deps.hasBlockingDependencies && !forceUnlink) {
      return res.status(409).json({
        code: 'MEDIA_IN_USE',
        detail: 'این فایل در آگهی فعال یا بخش های سایت استفاده می شود. برای حذف ابتدا اتصال ها را لغو یا گزینه حذف اجباری را تایید کنید.',
        dependencies: deps,
      });
    }

    const [removed] = store.media.splice(idx, 1);
    removeLocalFileIfOwned(removed.filename);
    for (const p of store.properties) {
      let changed = false;
      const nextImages = p.images.filter((img) => img.url !== removed.url);
      if (nextImages.length !== p.images.length) {
        p.images = nextImages;
        changed = true;
      }
      if (p.videoUrl === removed.url) {
        p.videoUrl = undefined;
        changed = true;
      }
      if (changed) {
        p.updatedAt = nowIso();
        p.version = (p.version || 1) + 1;
      }
    }
    syncCatalogContextFromProperties(store);
    saveStore();
    return res.json({ deleted: true, id: req.params.id, unlinkedUrl: removed.url });
  });

  // --- 13-Point SEO Settings, Analysis, Auto-Suggest, Bulk Alt & Sitemap/Robots ---
  const serveRobotsTxt = (req: Request, res: Response) => {
    const baseUrl = resolveExpressPublicSiteUrl(req);
    res
      .type('text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send(
        buildDynamicRobotsTxt(
          store.seoSettings.robotsTxt,
          baseUrl,
          store.seoSettings.autoGenerateSitemap,
        ),
      );
  };
  app.get('/api/v1/seo/robots.txt', serveRobotsTxt);
  app.get('/robots.txt', serveRobotsTxt);

  const buildSitemapEntries = (req: Request) => {
    const baseUrl = resolveExpressPublicSiteUrl(req);
    const activeUrls = store.catalogContext
      .filter((p) => !p.isDeleted && p.status === 'active' && !p.noIndex)
      .map((p) => {
        const rel = `/properties/${encodeURIComponent(p.slug || p.code)}`;
        return {
          url: rel,
          fullUrl: baseUrl ? `${baseUrl}${rel}` : rel,
          code: p.code,
          title: p.seoTitle || p.title,
          lastmod: (p.updatedAt || '').slice(0, 10) || undefined,
          changefreq: 'daily' as const,
          priority: '0.8',
        };
      });
    const basePages = SEO_STATIC_PAGES.map((page) => ({
      url: page.url,
      title: page.url === '/' ? store.seoSettings.defaultTitle : page.title,
      fullUrl: baseUrl ? `${baseUrl}${page.url}` : page.url,
      lastmod: undefined as string | undefined,
      changefreq: page.changefreq,
      priority: page.priority,
    }));
    return { baseUrl, urls: [...basePages, ...activeUrls] };
  };

  app.get('/api/v1/seo/sitemap.json', (req: Request, res: Response) => {
    const { baseUrl, urls } = buildSitemapEntries(req);
    res.json({
      count: urls.length,
      baseUrl,
      autoGenerateSitemap: store.seoSettings.autoGenerateSitemap,
      urls,
    });
  });

  const serveSitemapXml = (req: Request, res: Response) => {
    if (!store.seoSettings.autoGenerateSitemap) {
      return res
        .type('application/xml; charset=utf-8')
        .send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
    }
    const { baseUrl, urls } = buildSitemapEntries(req);
    const xmlRows = urls
      .map((item) => {
        const loc = item.fullUrl || (baseUrl ? `${baseUrl}${item.url}` : item.url);
        const lastmod = item.lastmod ? `\n    <lastmod>${escapeXml(item.lastmod)}</lastmod>` : '';
        const freq = item.changefreq ? `\n    <changefreq>${escapeXml(item.changefreq)}</changefreq>` : '';
        const prio = item.priority ? `\n    <priority>${escapeXml(item.priority)}</priority>` : '';
        return `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmod}${freq}${prio}\n  </url>`;
      })
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlRows}\n</urlset>`;
    return res
      .type('application/xml; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=1800')
      .send(xml);
  };
  app.get('/api/v1/seo/sitemap.xml', serveSitemapXml);
  app.get('/sitemap.xml', serveSitemapXml);

  app.get('/api/v1/seo/public/', (_req: Request, res: Response) => {
    const check = sanitizeGoogleVerificationToken(store.seoSettings.googleSiteVerification || '');
    return res.json({
      googleSiteVerification: check.ok ? check.value : '',
      defaultTitle: store.seoSettings.defaultTitle,
      defaultDescription: store.seoSettings.defaultDescription,
      ogSiteName: store.seoSettings.ogSiteName,
      enableSchemaMarkup: store.seoSettings.enableSchemaMarkup,
      enableCanonicalUrls: store.seoSettings.enableCanonicalUrls,
    });
  });

  app.get('/api/v1/admin/settings/seo/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['settings', 'content'])) return;
    const activeCount = store.catalogContext.filter((p) => !p.isDeleted && p.status === 'active' && !p.noIndex).length;
    const effectiveBase = resolveExpressPublicSiteUrl(req);
    return res.json({
      ...store.seoSettings,
      effectivePublicSiteUrl: effectiveBase,
      robotsTxt: buildDynamicRobotsTxt(
        store.seoSettings.robotsTxt,
        effectiveBase,
        store.seoSettings.autoGenerateSitemap,
      ),
      indexedUrlsCount: Math.max(activeCount + SEO_STATIC_PAGES.length, store.seoSettings.indexedUrlsCount),
    });
  });

  const updateSeoSettingsHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['settings', 'content'], { adminAction: 'manage_seo' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const s = store.seoSettings;
    const strFields: Array<
      [
        keyof Pick<
          StoredSeoSettings,
          | 'siteTitleTemplate'
          | 'defaultTitle'
          | 'defaultDescription'
          | 'ogSiteName'
          | 'defaultOgTitle'
          | 'defaultOgDescription'
          | 'ogDefaultImage'
          | 'propertyTitlePattern'
          | 'propertyDescriptionPattern'
          | 'defaultSchemaType'
          | 'robotsTxt'
        >,
        string,
      ]
    > = [
      ['siteTitleTemplate', 'site_title_template'],
      ['defaultTitle', 'default_title'],
      ['defaultDescription', 'default_description'],
      ['ogSiteName', 'og_site_name'],
      ['defaultOgTitle', 'default_og_title'],
      ['defaultOgDescription', 'default_og_description'],
      ['ogDefaultImage', 'og_default_image'],
      ['propertyTitlePattern', 'property_title_pattern'],
      ['propertyDescriptionPattern', 'property_description_pattern'],
      ['defaultSchemaType', 'default_schema_type'],
      ['robotsTxt', 'robots_txt'],
    ];
    for (const [camel, snake] of strFields) {
      const val = body[camel] ?? body[snake];
      if (typeof val === 'string') {
        s[camel] = val.trim();
      }
    }
    const gscRaw = body.googleSiteVerification ?? body.google_site_verification;
    if (gscRaw !== undefined) {
      const check = sanitizeGoogleVerificationToken(gscRaw);
      if (!check.ok) {
        return res.status(400).json({ detail: check.detail });
      }
      s.googleSiteVerification = check.value;
    }
    const rawKws = body.defaultKeywords ?? body.default_keywords;
    if (Array.isArray(rawKws)) {
      s.defaultKeywords = rawKws.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 20);
    }
    const boolPairs: Array<[keyof Pick<StoredSeoSettings, 'enableSchemaMarkup' | 'enableCanonicalUrls' | 'autoGenerateSitemap'>, string]> = [
      ['enableSchemaMarkup', 'enable_schema_markup'],
      ['enableCanonicalUrls', 'enable_canonical_urls'],
      ['autoGenerateSitemap', 'auto_generate_sitemap'],
    ];
    for (const [camel, snake] of boolPairs) {
      const val = body[camel] ?? body[snake];
      if (typeof val === 'boolean') s[camel] = val;
    }
    if (body.regenerateSitemap || body.lastSitemapGeneratedAt || body.last_sitemap_generated_at) {
      s.lastSitemapGeneratedAt = nowIso();
    }
    s.updatedAt = nowIso();
    saveStore();
    return res.json(s);
  };
  app.put('/api/v1/admin/settings/seo/', updateSeoSettingsHandler);
  app.patch('/api/v1/admin/settings/seo/', updateSeoSettingsHandler);

  app.post('/api/v1/admin/seo/analyze/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['settings', 'content', 'properties'], { crudAction: 'view' })) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const clientCatalog = Array.isArray(body.catalogRows) ? (body.catalogRows as typeof store.catalogContext) : [];
    const catalog = clientCatalog.length > 0 ? clientCatalog : store.catalogContext;
    return res.json(analyzeExpressSeo(body, catalog));
  });

  app.post('/api/v1/admin/seo/suggest/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['settings', 'content', 'properties'], { crudAction: 'view' })) return;
    return res.json(suggestExpressPropertySeo((req.body || {}) as Record<string, unknown>));
  });

  app.post('/api/v1/admin/seo/bulk-alt/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['settings', 'content', 'properties'], { crudAction: 'edit' })) return;
    const updates = Array.isArray(req.body?.updates) ? (req.body.updates as Array<Record<string, unknown>>) : [];
    let updatedCount = 0;
    for (const item of updates.slice(0, 200)) {
      const id = String(item.id ?? item.media_id ?? '').trim();
      const alt = String(item.alt ?? item.alt_text ?? '').trim().slice(0, 220);
      if (!id) continue;
      const mediaItem = store.media.find((m) => m.id === id);
      if (mediaItem) {
        mediaItem.alt = alt;
        updatedCount += 1;
      }
    }
    saveStore();
    return res.json({ updated_count: updatedCount, updatedCount });
  });

  // --- Chatbot Public Config & Suggested Questions ---
  app.get('/api/v1/chatbot/config/', (_req: Request, res: Response) => {
    res.json(buildPublicChatbotConfig());
  });

  app.get('/api/v1/chatbot/suggested-questions/', (_req: Request, res: Response) => {
    const results = store.suggestedQuestions
      .filter((q) => q.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    res.json({ results });
  });

  app.get('/api/v1/chatbot/conversations/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const list = store.conversations
      .filter((c) => c.scopeKey === scopeKey)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
      .map((c) => ({
        id: c.id,
        title: c.title,
        lastMessageAt: c.lastMessageAt,
        createdAt: c.createdAt,
      }));
    res.json({ results: list });
  });

  app.post('/api/v1/chatbot/conversations/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 64)
        : 'گفتگوی جدید';
    const now = nowIso();
    const conv: StoredChatbotConversation = {
      id: `conv-${crypto.randomUUID().slice(0, 10)}`,
      scopeKey,
      title,
      lastMessageAt: now,
      createdAt: now,
      messages: [],
    };
    store.conversations.unshift(conv);
    saveStore();
    return res.status(201).json({
      id: conv.id,
      title: conv.title,
      lastMessageAt: conv.lastMessageAt,
      createdAt: conv.createdAt,
      messages: [],
    });
  });

  app.get('/api/v1/chatbot/conversations/:id/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const conv = store.conversations.find((c) => c.id === req.params.id && c.scopeKey === scopeKey);
    if (!conv) return res.status(404).json({ detail: 'گفتگو یافت نشد.' });
    return res.json({
      id: conv.id,
      title: conv.title,
      lastMessageAt: conv.lastMessageAt,
      createdAt: conv.createdAt,
      messages: conv.messages,
    });
  });

  app.delete('/api/v1/chatbot/conversations/:id/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const idx = store.conversations.findIndex((c) => c.id === req.params.id && c.scopeKey === scopeKey);
    if (idx === -1) return res.status(404).json({ detail: 'گفتگو یافت نشد.' });
    store.conversations.splice(idx, 1);
    saveStore();
    return res.json({ deleted: true, id: req.params.id });
  });

  const telegramProxyAccessor: TelegramProxyContextAccessor = {
    getState: () => store.externalConnections,
    getEncryptionSecret: () => getExpressJwtSecret(),
    persist: () => saveStore(),
  };

  function resolveExpressChatbotActor(
    req: Request,
    scopeKey: string,
    fallbackLabel: string,
  ): ChatbotActorContext {
    const authHeader = (req.header('Authorization') || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const adminPayload = verifyAdminJwt(token);
        if (adminPayload) {
          const session = store.adminSessions.find(
            (s) => s.id === adminPayload.sid && s.adminId === adminPayload.sub,
          );
          const account = store.adminAccounts.find((a) => a.id === adminPayload.sub);
          if (
            session &&
            !session.isRevoked &&
            new Date(session.expiresAt).getTime() > Date.now() &&
            account &&
            account.isActive
          ) {
            return {
              scopeKey,
              actorScope: 'admin',
              actorLabel: account.fullName || account.username || fallbackLabel,
              isAuthenticatedAdmin: true,
              isPrimaryAdmin: Boolean(account.isPrimaryAdmin),
              permissions: account.isPrimaryAdmin
                ? [...ADMIN_PERMISSION_KEYS]
                : [...account.permissions],
            };
          }
        }
        return {
          scopeKey,
          actorScope: 'customer',
          actorLabel: fallbackLabel,
          isAuthenticatedAdmin: false,
          isPrimaryAdmin: false,
          permissions: [],
        };
      }
    }
    return {
      scopeKey,
      actorScope: 'guest',
      actorLabel: fallbackLabel,
      isAuthenticatedAdmin: false,
      isPrimaryAdmin: false,
      permissions: [],
    };
  }

  app.post('/api/v1/chatbot/messages/', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    const scopeKey = getScopeKey(req);
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const conversationId =
      typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';
    const actorLabel =
      typeof req.body?.userLabel === 'string' && req.body.userLabel.trim()
        ? req.body.userLabel.trim()
        : 'کاربر سایت';

    if (!rawMessage) {
      return res.status(400).json({ detail: 'متن پیام نمی تواند خالی باشد.' });
    }
    if (!store.chatbotSettings.enabled) {
      return res.status(503).json({ detail: 'دستیار هوشمند در حال حاضر توسط مدیریت غیرفعال شده است.' });
    }
    const rateErr = checkRateLimit(scopeKey);
    if (rateErr) {
      store.usageLogs.unshift({
        id: `log-${crypto.randomUUID().slice(0, 8)}`,
        userLabel: actorLabel,
        eventType: 'rate_limited',
        provider: store.chatbotSettings.provider,
        modelName: store.chatbotSettings.modelName,
        status: 'failed',
        latencyMs: Date.now() - startedAt,
        tokensUsed: 0,
        errorDetail: rateErr,
        createdAt: nowIso(),
      });
      saveStore();
      return res.status(429).json({ detail: rateErr });
    }

    let conv = conversationId
      ? store.conversations.find((c) => c.id === conversationId && c.scopeKey === scopeKey)
      : undefined;

    if (!conv) {
      const now = nowIso();
      conv = {
        id: `conv-${crypto.randomUUID().slice(0, 10)}`,
        scopeKey,
        title: rawMessage.slice(0, 56),
        createdAt: now,
        lastMessageAt: now,
        messages: [],
      };
      store.conversations.unshift(conv);
    }

    const userMsg: StoredChatbotMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      role: 'user',
      content: rawMessage,
      modelName: '',
      tokensUsed: 0,
      createdAt: nowIso(),
    };

    const chatbotActor = resolveExpressChatbotActor(req, scopeKey, actorLabel);

    try {
      const completion = await runRealModelCompletion(
        conv.messages,
        rawMessage,
        false,
        undefined,
        {
          actor: chatbotActor,
          conversationId: conv.id,
          proxyAccessor: telegramProxyAccessor,
        },
      );
      const serializedDraft = completion.producedDraft
        ? serializeChatbotAdDraft(completion.producedDraft)
        : undefined;
      const assistantMsg: StoredChatbotMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        content: completion.text,
        modelName: completion.modelUsed,
        tokensUsed: completion.tokensUsed,
        adDraft: serializedDraft,
        createdAt: nowIso(),
      };
      conv.messages.push(userMsg, assistantMsg);
      conv.lastMessageAt = assistantMsg.createdAt;
      if (conv.messages.length === 2) {
        conv.title = rawMessage.slice(0, 56);
      }

      store.chatbotSettings.lastConnectionStatus = 'connected';
      store.chatbotSettings.lastErrorMessage = '';
      store.usageLogs.unshift({
        id: `log-${crypto.randomUUID().slice(0, 8)}`,
        userLabel: chatbotActor.actorLabel,
        eventType: 'chat',
        provider: store.chatbotSettings.provider,
        modelName: completion.modelUsed,
        status: 'success',
        latencyMs: Date.now() - startedAt,
        tokensUsed: completion.tokensUsed,
        errorDetail: '',
        createdAt: nowIso(),
      });
      if (store.usageLogs.length > 200) store.usageLogs.length = 200;
      saveStore();

      return res.json({
        conversation: {
          id: conv.id,
          title: conv.title,
          lastMessageAt: conv.lastMessageAt,
          createdAt: conv.createdAt,
        },
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        ad_draft: serializedDraft ?? null,
      });
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'خطا در دریافت پاسخ از سرویس هوش مصنوعی.';
      store.chatbotSettings.lastConnectionStatus = 'error';
      store.chatbotSettings.lastErrorMessage = detail;
      store.usageLogs.unshift({
        id: `log-${crypto.randomUUID().slice(0, 8)}`,
        userLabel: actorLabel,
        eventType: 'chat',
        provider: store.chatbotSettings.provider,
        modelName: store.chatbotSettings.modelName,
        status: 'failed',
        latencyMs: Date.now() - startedAt,
        tokensUsed: 0,
        errorDetail: detail,
        createdAt: nowIso(),
      });
      saveStore();
      return res.status(502).json({ detail });
    }
  });

  // --- Chatbot Admin Settings, Test, Logs & Suggested Questions CRUD ---
  app.get('/api/v1/admin/chatbot/settings/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    res.json(buildAdminChatbotSettings());
  });

  const updateAdminChatbotHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const s = store.chatbotSettings;
    if (typeof body.enabled === 'boolean') s.enabled = body.enabled;
    if (
      body.provider === 'gemini' ||
      body.provider === 'openai' ||
      body.provider === 'openrouter' ||
      body.provider === 'custom'
    ) {
      s.provider = body.provider;
    }
    const rawBaseUrl = body.apiBaseUrl ?? body.api_base_url;
    if (typeof rawBaseUrl === 'string' && rawBaseUrl.trim()) {
      s.apiBaseUrl = rawBaseUrl.trim();
    }
    const rawApiKey = body.apiKey ?? body.api_key;
    if (typeof rawApiKey === 'string' && rawApiKey.trim()) {
      s.apiKey = rawApiKey.trim();
    }
    if (body.clearApiKey === true || body.clear_api_key === true) {
      s.apiKey = '';
    }
    const rawModelName = body.modelName ?? body.model_name;
    if (typeof rawModelName === 'string' && rawModelName.trim()) {
      s.modelName = rawModelName.trim();
    }
    const rawMaxTokens = body.maxTokens ?? body.max_tokens;
    if (typeof rawMaxTokens === 'number' && Number.isFinite(rawMaxTokens)) {
      s.maxTokens = Math.max(150, Math.min(4000, Math.round(rawMaxTokens)));
    }
    const rawRpm = body.rateLimitPerMinute ?? body.rate_limit_per_minute;
    if (typeof rawRpm === 'number' && Number.isFinite(rawRpm)) {
      s.rateLimitPerMinute = Math.max(1, Math.min(120, Math.round(rawRpm)));
    }
    const rawRpd = body.rateLimitPerDay ?? body.rate_limit_per_day;
    if (typeof rawRpd === 'number' && Number.isFinite(rawRpd)) {
      s.rateLimitPerDay = Math.max(5, Math.min(5000, Math.round(rawRpd)));
    }
    const rawWelcome = body.welcomeMessage ?? body.welcome_message;
    if (typeof rawWelcome === 'string' && rawWelcome.trim()) {
      s.welcomeMessage = rawWelcome.trim();
    }
    const rawSysPrompt = body.systemPrompt ?? body.system_prompt;
    if (typeof rawSysPrompt === 'string' && rawSysPrompt.trim()) {
      s.systemPrompt = rawSysPrompt.trim();
    }
    const rawAdMaster = body.adPromptMaster ?? body.ad_prompt_master;
    if (typeof rawAdMaster === 'string' && rawAdMaster.trim()) {
      s.adPromptMaster = rawAdMaster.trim().replace(/\u200c/g, ' ');
    }
    const rawEmojiLevel = body.adPromptEmojiLevel ?? body.ad_prompt_emoji_level;
    if (rawEmojiLevel === 'none' || rawEmojiLevel === 'balanced' || rawEmojiLevel === 'high') {
      s.adPromptEmojiLevel = rawEmojiLevel;
    }
    const rawParaStyle = body.adPromptParagraphStyle ?? body.ad_prompt_paragraph_style;
    if (rawParaStyle === 'compact' || rawParaStyle === 'balanced' || rawParaStyle === 'spacious') {
      s.adPromptParagraphStyle = rawParaStyle;
    }
    const rawToneStyle = body.adPromptToneStyle ?? body.ad_prompt_tone_style;
    if (rawToneStyle === 'formal' || rawToneStyle === 'persuasive' || rawToneStyle === 'luxury') {
      s.adPromptToneStyle = rawToneStyle;
    }
    const rawAdStructure = body.adPromptStructure ?? body.ad_prompt_structure;
    if (Array.isArray(rawAdStructure)) {
      const cleaned = rawAdStructure
        .map((x) => String(x || '').replace(/\u200c/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 12);
      if (cleaned.length > 0) {
        s.adPromptStructure = cleaned;
      }
    }
    const rawDivarPrompt = body.divarPromptMaster ?? body.divar_prompt_master;
    if (typeof rawDivarPrompt === 'string') {
      s.divarPromptMaster = rawDivarPrompt.trim().replace(/\u200c/g, ' ') || DEFAULT_DIVAR_PROMPT_MASTER;
    }
    s.updatedAt = nowIso();
    saveStore();
    res.json(buildAdminChatbotSettings());
  };

  app.put('/api/v1/admin/chatbot/settings/', updateAdminChatbotHandler);
  app.patch('/api/v1/admin/chatbot/settings/', updateAdminChatbotHandler);

  app.post('/api/v1/admin/chatbot/test/', async (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const startedAt = Date.now();
    const body = req.body || {};
    const override = {
      provider:
        body.provider === 'gemini' ||
        body.provider === 'openai' ||
        body.provider === 'openrouter' ||
        body.provider === 'custom'
          ? (body.provider as 'gemini' | 'openai' | 'openrouter' | 'custom')
          : undefined,
      apiBaseUrl: typeof body.apiBaseUrl === 'string' ? body.apiBaseUrl : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      modelName: typeof body.modelName === 'string' ? body.modelName : undefined,
    };
    try {
      const completion = await runRealModelCompletion(
        [],
        'یک پیام کوتاه فارسی برای تایید اتصال چت بات کاشانه بنویس.',
        true,
        override,
      );
      const testedAt = nowIso();
      const latencyMs = Date.now() - startedAt;
      store.chatbotSettings.lastConnectionStatus = 'connected';
      store.chatbotSettings.lastTestedAt = testedAt;
      store.chatbotSettings.lastErrorMessage = '';
      store.usageLogs.unshift({
        id: `log-${crypto.randomUUID().slice(0, 8)}`,
        userLabel: 'تست پنل مدیریت',
        eventType: 'test_connection',
        provider: store.chatbotSettings.provider,
        modelName: completion.modelUsed,
        status: 'success',
        latencyMs,
        tokensUsed: completion.tokensUsed,
        errorDetail: '',
        createdAt: testedAt,
      });
      saveStore();
      res.json({
        ok: true,
        status: 'connected',
        latencyMs,
        tokensUsed: completion.tokensUsed,
        sampleReply: completion.text,
        testedAt,
      });
    } catch (error) {
      const testedAt = nowIso();
      const latencyMs = Date.now() - startedAt;
      const message = error instanceof Error ? error.message : 'خطا در اتصال به مدل هوش مصنوعی.';
      store.chatbotSettings.lastConnectionStatus = 'error';
      store.chatbotSettings.lastTestedAt = testedAt;
      store.chatbotSettings.lastErrorMessage = message;
      store.usageLogs.unshift({
        id: `log-${crypto.randomUUID().slice(0, 8)}`,
        userLabel: 'تست پنل مدیریت',
        eventType: 'test_connection',
        provider: store.chatbotSettings.provider,
        modelName: store.chatbotSettings.modelName,
        status: 'failed',
        latencyMs,
        tokensUsed: 0,
        errorDetail: message,
        createdAt: testedAt,
      });
      saveStore();
      res.json({
        ok: false,
        status: 'error',
        latencyMs,
        error: message,
        testedAt,
      });
    }
  });

  app.get('/api/v1/admin/chatbot/logs/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const logs = store.usageLogs;
    res.json({
      summary: {
        totalChatRequests: logs.filter((l) => l.eventType === 'chat').length,
        successfulChatRequests: logs.filter((l) => l.eventType === 'chat' && l.status === 'success')
          .length,
        failedEvents: logs.filter((l) => l.status === 'failed').length,
      },
      results: logs,
    });
  });

  app.get('/api/v1/admin/chatbot/suggested-questions/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const results = [...store.suggestedQuestions].sort((a, b) => a.sortOrder - b.sortOrder);
    res.json({ results });
  });

  app.post('/api/v1/admin/chatbot/suggested-questions/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const rawText = req.body?.questionText ?? req.body?.question_text;
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) return res.status(400).json({ detail: 'متن سوال پیشنهادی الزامی است.' });
    const now = nowIso();
    const maxOrder = store.suggestedQuestions.reduce((acc, q) => Math.max(acc, q.sortOrder), 0);
    const activeRaw = req.body?.isActive ?? req.body?.is_active;
    const sortRaw = req.body?.sortOrder ?? req.body?.sort_order;
    const created: StoredSuggestedQuestion = {
      id: `sq-${crypto.randomUUID().slice(0, 8)}`,
      questionText: text,
      isActive: activeRaw !== false,
      sortOrder: typeof sortRaw === 'number' ? Math.max(1, sortRaw) : maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    store.suggestedQuestions.push(created);
    saveStore();
    return res.status(201).json(created);
  });

  app.patch('/api/v1/admin/chatbot/suggested-questions/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const item = store.suggestedQuestions.find((q) => q.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'سوال یافت نشد.' });
    const rawText = req.body?.questionText ?? req.body?.question_text;
    if (typeof rawText === 'string' && rawText.trim()) {
      item.questionText = rawText.trim();
    }
    const activeRaw = req.body?.isActive ?? req.body?.is_active;
    if (typeof activeRaw === 'boolean') {
      item.isActive = activeRaw;
    }
    const sortRaw = req.body?.sortOrder ?? req.body?.sort_order;
    if (typeof sortRaw === 'number') {
      item.sortOrder = Math.max(1, sortRaw);
    }
    item.updatedAt = nowIso();
    saveStore();
    return res.json(item);
  });

  app.delete('/api/v1/admin/chatbot/suggested-questions/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const idx = store.suggestedQuestions.findIndex((q) => q.id === req.params.id);
    if (idx === -1) return res.status(404).json({ detail: 'سوال یافت نشد.' });
    store.suggestedQuestions.splice(idx, 1);
    store.suggestedQuestions
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((q, i) => {
        q.sortOrder = i + 1;
      });
    saveStore();
    return res.json({ deleted: true, id: req.params.id });
  });

  app.post('/api/v1/admin/chatbot/suggested-questions/reorder/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'chatbot')) return;
    const rawIds = req.body?.orderedIds ?? req.body?.ordered_ids;
    const orderedIds = Array.isArray(rawIds) ? rawIds.map((x: unknown) => String(x)) : [];
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id: string, idx: number) => orderMap.set(id, idx + 1));
    store.suggestedQuestions.forEach((q) => {
      const nextOrder = orderMap.get(q.id);
      if (nextOrder) q.sortOrder = nextOrder;
      q.updatedAt = nowIso();
    });
    store.suggestedQuestions.sort((a, b) => a.sortOrder - b.sortOrder);
    saveStore();
    res.json({ results: store.suggestedQuestions });
  });

  // --- Telegram & Rubika Bot Management, Proxy Manager & Honest Status ---

  function serializeTelegramProxyForAdmin(p: StoredTelegramProxyEndpoint) {
    const inCooldown = Boolean(p.cooldownUntil && Date.parse(p.cooldownUntil) > Date.now());
    const isMtproto = p.protocol === 'mtproto';
    const rawSecret = isMtproto && p.passwordEncrypted
      ? decryptProxyPassword(p.passwordEncrypted, getExpressJwtSecret())
      : '';
    return {
      id: p.id,
      name: p.name,
      protocol: p.protocol,
      host: p.host,
      port: p.port,
      username_masked: isMtproto ? '' : maskProxyUsername(p.username),
      has_credentials: !isMtproto && Boolean(p.username || p.passwordEncrypted),
      has_secret: isMtproto && Boolean(p.passwordEncrypted),
      secret_masked: isMtproto && rawSecret ? maskProxySecret(rawSecret) : '',
      bot_api_supported: !isMtproto,
      priority: p.priority,
      is_enabled: isMtproto ? false : p.isEnabled,
      is_default: isMtproto ? false : p.isDefault,
      is_active: isMtproto ? false : p.isActive,
      health_status: isMtproto ? 'disabled' : p.healthStatus,
      last_latency_ms: p.lastLatencyMs,
      last_checked_at: p.lastCheckedAt,
      last_error_message: p.lastErrorMessage,
      consecutive_failures: p.consecutiveFailures,
      cooldown_until: p.cooldownUntil,
      in_cooldown: inCooldown,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    };
  }

  function buildExternalConnectionsOverviewPayload() {
    const ext = ensureExternalConnectionsState(store.externalConnections, nowIso());
    store.externalConnections = ext;
    const tgProfile = ext.services.find((s) => s.serviceKey === 'telegram')!;
    const activeProxy = tgProfile.activeProxyId
      ? ext.telegramProxies.find((p) => p.id === tgProfile.activeProxyId)
      : undefined;
    const envProxyUrl = (process.env.TELEGRAM_PROXY_URL || '').trim();
    const sortedProxies = [...ext.telegramProxies].sort((a, b) => a.priority - b.priority);

    let effectiveMode = 'direct';
    if (tgProfile.proxyEnabled) {
      if (activeProxy && activeProxy.isEnabled) {
        effectiveMode = 'proxy';
      } else if (envProxyUrl) {
        effectiveMode = 'env_proxy';
      } else {
        effectiveMode = 'proxy_unassigned';
      }
    }

    const standbyEligibleCount = selectExpressFailoverCandidates(
      sortedProxies,
      activeProxy ? new Set([activeProxy.id]) : new Set(),
    ).length;

    return {
      services: ext.services.map((s) => {
        const sActive = s.activeProxyId
          ? ext.telegramProxies.find((p) => p.id === s.activeProxyId)
          : undefined;
        return {
          id: s.id,
          service_key: s.serviceKey,
          display_name: s.displayName,
          category: s.category,
          is_managed: s.isManaged,
          proxy_enabled: s.proxyEnabled,
          auto_failover_enabled: s.autoFailoverEnabled,
          fallback_to_direct: s.fallbackToDirect,
          max_failover_attempts: s.maxFailoverAttempts,
          cooldown_seconds: s.cooldownSeconds,
          active_proxy_id: s.activeProxyId,
          active_proxy_name: sActive?.name || null,
          last_failover_at: s.lastFailoverAt,
          last_health_check_at: s.lastHealthCheckAt,
          last_error_message: s.lastErrorMessage,
          extra_config: s.extraConfig,
          updated_at: s.updatedAt,
        };
      }),
      telegram_config: {
        service_key: tgProfile.serviceKey,
        proxy_enabled: tgProfile.proxyEnabled,
        auto_failover_enabled: tgProfile.autoFailoverEnabled,
        fallback_to_direct: tgProfile.fallbackToDirect,
        max_failover_attempts: tgProfile.maxFailoverAttempts,
        cooldown_seconds: tgProfile.cooldownSeconds,
        active_proxy_id: tgProfile.activeProxyId,
        active_proxy_name: activeProxy?.name || null,
        last_failover_at: tgProfile.lastFailoverAt,
        last_health_check_at: tgProfile.lastHealthCheckAt,
        last_error_message: tgProfile.lastErrorMessage,
        effective_mode: effectiveMode,
        allow_localhost_env: isTelegramProxyLocalhostAllowed(),
        env_proxy_configured: Boolean(envProxyUrl),
        standby_eligible_count: standbyEligibleCount,
      },
      telegram_proxies: sortedProxies.map(serializeTelegramProxyForAdmin),
      protocols: PROXY_PROTOCOL_CAPABILITIES,
      mtproto_support: MTPROTO_COMPATIBILITY_INFO,
      recent_events: ext.events.slice(0, 20).map((ev) => ({
        id: ev.id,
        level: ev.level,
        actor_label: ev.actorLabel,
        action: ev.action,
        details: ev.details,
        created_at: ev.createdAt,
      })),
    };
  }

  function recordProxyEvent(
    level: 'info' | 'warning' | 'error',
    actorLabel: string,
    action: string,
    details: string,
  ) {
    store.externalConnections.events.unshift({
      id: `pxev-${crypto.randomUUID().slice(0, 8)}`,
      level,
      actorLabel,
      action,
      details,
      createdAt: nowIso(),
    });
    if (store.externalConnections.events.length > 60) {
      store.externalConnections.events.length = 60;
    }
  }

  app.get('/api/v1/admin/external-connections/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'settings'])) return;
    return res.json(buildExternalConnectionsOverviewPayload());
  });

  const updateTelegramProxyConfigHandler = async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const ext = ensureExternalConnectionsState(store.externalConnections, nowIso());
    store.externalConnections = ext;
    const tgSvc = ext.services.find((s) => s.serviceKey === 'telegram')!;
    const actor = auth.account.username;

    if (typeof body.auto_failover_enabled === 'boolean') {
      tgSvc.autoFailoverEnabled = body.auto_failover_enabled;
    }
    if (typeof body.fallback_to_direct === 'boolean') {
      tgSvc.fallbackToDirect = body.fallback_to_direct;
    }
    if (typeof body.max_failover_attempts === 'number' && Number.isFinite(body.max_failover_attempts)) {
      tgSvc.maxFailoverAttempts = Math.max(1, Math.min(5, Math.round(body.max_failover_attempts)));
    }
    if (typeof body.cooldown_seconds === 'number' && Number.isFinite(body.cooldown_seconds)) {
      tgSvc.cooldownSeconds = Math.max(15, Math.min(300, Math.round(body.cooldown_seconds)));
    }

    if (body.active_proxy_id !== undefined) {
      if (body.active_proxy_id === null || body.active_proxy_id === '') {
        tgSvc.activeProxyId = null;
        for (const p of ext.telegramProxies) p.isActive = false;
      } else {
        const target = ext.telegramProxies.find((p) => p.id === String(body.active_proxy_id));
        if (!target) {
          return res.status(404).json({ detail: 'پروکسی انتخاب شده یافت نشد.' });
        }
        try {
          await activateExpressProxy(target, telegramProxyAccessor, actor);
        } catch (err) {
          const msg = err instanceof ExpressProxyValidationError ? err.message : 'تست اتصال پروکسی ناموفق بود.';
          return res.status(400).json({ detail: msg, field: 'active_proxy_id' });
        }
      }
    }

    if (typeof body.proxy_enabled === 'boolean') {
      const wantEnable = body.proxy_enabled;
      if (wantEnable) {
        const hasEnvProxy = Boolean((process.env.TELEGRAM_PROXY_URL || '').trim());
        const currentActive = tgSvc.activeProxyId
          ? ext.telegramProxies.find((p) => p.id === tgSvc.activeProxyId && p.isEnabled)
          : undefined;
        let activated = false;
        let lastErr =
          'پیش از فعال سازی حالت پروکسی، حداقل یک پروکسی سالم باید ثبت و تست اتصال آن موفق باشد.';
        if (currentActive) {
          try {
            await activateExpressProxy(currentActive, telegramProxyAccessor, actor);
            activated = true;
          } catch (err) {
            lastErr = err instanceof ExpressProxyValidationError ? err.message : lastErr;
          }
        }
        if (!activated) {
          const candidates = selectExpressFailoverCandidates(
            ext.telegramProxies,
            currentActive ? new Set([currentActive.id]) : new Set(),
          );
          for (const cand of candidates) {
            try {
              await activateExpressProxy(cand, telegramProxyAccessor, actor);
              activated = true;
              break;
            } catch (err) {
              lastErr = err instanceof ExpressProxyValidationError ? err.message : lastErr;
            }
          }
        }
        if (!activated && !hasEnvProxy) {
          return res.status(400).json({ detail: lastErr, field: 'proxy_enabled' });
        }
      }
      tgSvc.proxyEnabled = wantEnable;
    }

    tgSvc.updatedAt = nowIso();
    recordProxyEvent(
      'info',
      actor,
      'بروزرسانی تنظیمات مسیریابی پروکسی تلگرام',
      `proxy_enabled=${tgSvc.proxyEnabled}; auto_failover=${tgSvc.autoFailoverEnabled}; fallback_to_direct=${tgSvc.fallbackToDirect}`,
    );
    saveStore();
    return res.json(buildExternalConnectionsOverviewPayload());
  };

  app.patch('/api/v1/admin/external-connections/telegram/config/', updateTelegramProxyConfigHandler);
  app.put('/api/v1/admin/external-connections/telegram/config/', updateTelegramProxyConfigHandler);

  app.get('/api/v1/admin/external-connections/telegram/proxies/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'settings'])) return;
    const ext = ensureExternalConnectionsState(store.externalConnections, nowIso());
    return res.json([...ext.telegramProxies].sort((a, b) => a.priority - b.priority).map(serializeTelegramProxyForAdmin));
  });

  app.post('/api/v1/admin/external-connections/telegram/proxies/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const ext = ensureExternalConnectionsState(store.externalConnections, nowIso());
    store.externalConnections = ext;

    let validated;
    const rawProto = String(body.protocol || '').trim().toLowerCase();
    try {
      validated = validateProxyFields({
        name: String(body.name || ''),
        protocol: rawProto,
        host: String(body.host || ''),
        port: body.port,
        username: rawProto === 'mtproto' ? '' : String(body.username || ''),
        allowMtproto: true,
      });
      await verifyProxyHostSsrf(validated.host);
    } catch (err) {
      const e = err as ExpressProxyValidationError;
      return res.status(400).json({ detail: e.message, field: e.field || 'host' });
    }

    const isMtproto = validated.protocol === 'mtproto';
    const rawSecret = isMtproto && typeof body.secret === 'string' ? body.secret.trim() : '';
    const rawPassword = isMtproto
      ? rawSecret
      : typeof body.password === 'string'
        ? body.password
        : '';
    const activateAfterTest = Boolean(body.activate_after_test);
    if (isMtproto) {
      if (!rawSecret) {
        return res.status(400).json({
          detail: 'برای ثبت پروکسی MTProto وارد کردن کلید Secret الزامی است.',
          field: 'secret',
        });
      }
      if (activateAfterTest) {
        return res.status(400).json({ detail: MTPROTO_COMPATIBILITY_INFO.reason, field: 'protocol' });
      }
    }

    const isEnabled = isMtproto ? false : body.is_enabled !== false;
    const isDefault = isMtproto ? false : Boolean(body.is_default);
    const priority =
      typeof body.priority === 'number' && Number.isFinite(body.priority)
        ? Math.max(1, Math.min(999, Math.round(body.priority)))
        : 10;

    if (activateAfterTest && !isEnabled) {
      return res.status(400).json({
        detail: 'پروکسی غیرفعال قابل انتخاب به عنوان پروکسی فعال نیست.',
        field: 'is_enabled',
      });
    }

    if (activateAfterTest) {
      const probe = await probeTelegramProxyEndpoint({
        protocol: validated.protocol,
        host: validated.host,
        port: validated.port,
        username: validated.username,
        password: rawPassword,
      });
      if (!probe.ok) {
        return res.status(400).json({
          detail: `تست اتصال پیش از فعال سازی ناموفق بود: ${probe.error}`,
          test_result: probe,
        });
      }
    }

    if (isDefault) {
      for (const p of ext.telegramProxies) p.isDefault = false;
    }

    const now = nowIso();
    const created: StoredTelegramProxyEndpoint = {
      id: `px-${crypto.randomUUID().slice(0, 10)}`,
      name: validated.name,
      protocol: validated.protocol,
      host: validated.host,
      port: validated.port,
      username: validated.username,
      passwordEncrypted: encryptProxyPassword(rawPassword, getExpressJwtSecret()),
      priority,
      isEnabled,
      isDefault,
      isActive: false,
      healthStatus: isEnabled ? 'unknown' : 'disabled',
      lastLatencyMs: null,
      lastCheckedAt: null,
      lastErrorMessage: '',
      consecutiveFailures: 0,
      cooldownUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    ext.telegramProxies.push(created);

    let testResult = null;
    if (activateAfterTest) {
      testResult = await activateExpressProxy(created, telegramProxyAccessor, auth.account.username);
    }

    recordProxyEvent(
      'info',
      auth.account.username,
      `افزودن پروکسی تلگرام (${created.name})`,
      `protocol=${created.protocol}; endpoint=${created.host}:${created.port}; bot_api_supported=${!isMtproto}`,
    );
    saveStore();
    return res.status(201).json({
      proxy: serializeTelegramProxyForAdmin(created),
      test_result: testResult,
      overview: buildExternalConnectionsOverviewPayload(),
    });
  });

  app.post('/api/v1/admin/external-connections/telegram/proxies/test-draft/', async (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'settings'])) return;
    const body = (req.body || {}) as Record<string, unknown>;
    let username = typeof body.username === 'string' ? body.username : '';
    let password = typeof body.password === 'string' ? body.password : '';
    const proxyId = typeof body.proxy_id === 'string' ? body.proxy_id.trim() : '';

    if (proxyId) {
      const existing = store.externalConnections.telegramProxies.find((p) => p.id === proxyId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'پروکسی مورد نظر یافت نشد.' });
      }
      if (!username) username = existing.username;
      if (!password) {
        password = decryptProxyPassword(existing.passwordEncrypted, getExpressJwtSecret());
      }
    }

    try {
      const result = await probeTelegramProxyEndpoint({
        protocol: String(body.protocol || '') as StoredTelegramProxyEndpoint['protocol'],
        host: String(body.host || ''),
        port: Number(body.port || 0),
        username,
        password,
      });
      return res.json(result);
    } catch (err) {
      const e = err as ExpressProxyValidationError;
      return res.status(400).json({ ok: false, error: e.message, field: e.field || 'host' });
    }
  });

  app.get('/api/v1/admin/external-connections/telegram/proxies/:proxyId/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'settings'])) return;
    const found = store.externalConnections.telegramProxies.find((p) => p.id === req.params.proxyId);
    if (!found) return res.status(404).json({ detail: 'پروکسی یافت نشد.' });
    return res.json(serializeTelegramProxyForAdmin(found));
  });

  const updateTelegramProxyHandler = async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const ext = store.externalConnections;
    const proxyObj = ext.telegramProxies.find((p) => p.id === req.params.proxyId);
    if (!proxyObj) return res.status(404).json({ detail: 'پروکسی یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    const clearCreds = Boolean(body.clear_credentials);

    let validated;
    const nextProtoRaw = typeof body.protocol === 'string' ? body.protocol.trim().toLowerCase() : proxyObj.protocol;
    try {
      validated = validateProxyFields({
        name: typeof body.name === 'string' ? body.name : proxyObj.name,
        protocol: nextProtoRaw,
        host: typeof body.host === 'string' ? body.host : proxyObj.host,
        port: body.port !== undefined ? body.port : proxyObj.port,
        username:
          nextProtoRaw === 'mtproto' || clearCreds
            ? ''
            : typeof body.username === 'string'
              ? body.username
              : proxyObj.username,
        allowMtproto: true,
      });
      await verifyProxyHostSsrf(validated.host);
    } catch (err) {
      const e = err as ExpressProxyValidationError;
      return res.status(400).json({ detail: e.message, field: e.field || 'host' });
    }

    const isMtproto = validated.protocol === 'mtproto';
    if (isMtproto && body.is_enabled === true) {
      return res.status(400).json({ detail: MTPROTO_COMPATIBILITY_INFO.reason, field: 'is_enabled' });
    }

    const newPwd = isMtproto
      ? typeof body.secret === 'string'
        ? body.secret.trim()
        : ''
      : typeof body.password === 'string'
        ? body.password
        : '';
    if (isMtproto && !newPwd && !proxyObj.passwordEncrypted) {
      return res.status(400).json({
        detail: 'برای نگهداری پروکسی MTProto وارد کردن کلید Secret الزامی است.',
        field: 'secret',
      });
    }

    const nextEnabled = isMtproto ? false : typeof body.is_enabled === 'boolean' ? body.is_enabled : proxyObj.isEnabled;
    const nextDefault = isMtproto ? false : typeof body.is_default === 'boolean' ? body.is_default : proxyObj.isDefault;
    const nextPriority =
      typeof body.priority === 'number' && Number.isFinite(body.priority)
        ? Math.max(1, Math.min(999, Math.round(body.priority)))
        : proxyObj.priority;

    const endpointChanged =
      validated.protocol !== proxyObj.protocol ||
      validated.host !== proxyObj.host ||
      validated.port !== proxyObj.port ||
      validated.username !== proxyObj.username ||
      Boolean(newPwd) ||
      clearCreds;

    if (nextDefault) {
      for (const p of ext.telegramProxies) {
        if (p.id !== proxyObj.id) p.isDefault = false;
      }
    }

    proxyObj.name = validated.name;
    proxyObj.protocol = validated.protocol;
    proxyObj.host = validated.host;
    proxyObj.port = validated.port;
    proxyObj.username = validated.username;
    if (clearCreds && !isMtproto) {
      proxyObj.passwordEncrypted = '';
    } else if (newPwd) {
      proxyObj.passwordEncrypted = encryptProxyPassword(newPwd, getExpressJwtSecret());
    }
    proxyObj.priority = nextPriority;
    proxyObj.isEnabled = nextEnabled;
    proxyObj.isDefault = nextDefault;

    const tgSvc = ext.services.find((s) => s.serviceKey === 'telegram')!;
    if (!proxyObj.isEnabled) {
      proxyObj.isActive = false;
      proxyObj.healthStatus = 'disabled';
      if (tgSvc.activeProxyId === proxyObj.id) tgSvc.activeProxyId = null;
    } else if (endpointChanged) {
      proxyObj.healthStatus = 'unknown';
      proxyObj.consecutiveFailures = 0;
      proxyObj.cooldownUntil = null;
      proxyObj.lastErrorMessage = '';
      if (proxyObj.isActive) {
        proxyObj.isActive = false;
        if (tgSvc.activeProxyId === proxyObj.id) tgSvc.activeProxyId = null;
      }
    }
    proxyObj.updatedAt = nowIso();
    recordProxyEvent(
      'info',
      auth.account.username,
      `ویرایش پروکسی تلگرام (${proxyObj.name})`,
      `protocol=${proxyObj.protocol}; endpoint=${proxyObj.host}:${proxyObj.port}; enabled=${proxyObj.isEnabled}`,
    );
    saveStore();
    return res.json({
      proxy: serializeTelegramProxyForAdmin(proxyObj),
      overview: buildExternalConnectionsOverviewPayload(),
    });
  };
  app.patch('/api/v1/admin/external-connections/telegram/proxies/:proxyId/', updateTelegramProxyHandler);
  app.put('/api/v1/admin/external-connections/telegram/proxies/:proxyId/', updateTelegramProxyHandler);

  app.delete('/api/v1/admin/external-connections/telegram/proxies/:proxyId/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const ext = store.externalConnections;
    const idx = ext.telegramProxies.findIndex((p) => p.id === req.params.proxyId);
    if (idx === -1) return res.status(404).json({ detail: 'پروکسی یافت نشد.' });
    const [removed] = ext.telegramProxies.splice(idx, 1);
    const tgSvc = ext.services.find((s) => s.serviceKey === 'telegram')!;
    if (tgSvc.activeProxyId === removed.id) {
      tgSvc.activeProxyId = null;
      if (!tgSvc.fallbackToDirect) tgSvc.proxyEnabled = false;
    }
    recordProxyEvent(
      'warning',
      auth.account.username,
      `حذف پروکسی تلگرام (${removed.name})`,
      `endpoint=${removed.host}:${removed.port}`,
    );
    saveStore();
    return res.json(buildExternalConnectionsOverviewPayload());
  });

  app.post('/api/v1/admin/external-connections/telegram/proxies/:proxyId/test/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const proxyObj = store.externalConnections.telegramProxies.find((p) => p.id === req.params.proxyId);
    if (!proxyObj) return res.status(404).json({ detail: 'پروکسی یافت نشد.' });
    try {
      const testResult = await testSavedExpressProxy(proxyObj, telegramProxyAccessor, auth.account.username);
      return res.json({
        test_result: testResult,
        proxy: serializeTelegramProxyForAdmin(proxyObj),
        overview: buildExternalConnectionsOverviewPayload(),
      });
    } catch (err) {
      const e = err as ExpressProxyValidationError;
      return res.status(400).json({ detail: e.message, field: e.field || 'host' });
    }
  });

  app.post('/api/v1/admin/external-connections/telegram/proxies/:proxyId/activate/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const proxyObj = store.externalConnections.telegramProxies.find((p) => p.id === req.params.proxyId);
    if (!proxyObj) return res.status(404).json({ detail: 'پروکسی یافت نشد.' });
    try {
      const testResult = await activateExpressProxy(proxyObj, telegramProxyAccessor, auth.account.username);
      const enableProxyMode = req.body?.enable_proxy_mode !== false;
      if (enableProxyMode) {
        const tgSvc = store.externalConnections.services.find((s) => s.serviceKey === 'telegram')!;
        tgSvc.proxyEnabled = true;
        tgSvc.updatedAt = nowIso();
        saveStore();
      }
      return res.json({
        test_result: testResult,
        proxy: serializeTelegramProxyForAdmin(proxyObj),
        overview: buildExternalConnectionsOverviewPayload(),
      });
    } catch (err) {
      const e = err as ExpressProxyValidationError;
      return res.status(400).json({
        detail: e.message,
        field: e.field || 'active_proxy',
        proxy: serializeTelegramProxyForAdmin(proxyObj),
      });
    }
  });

  app.post('/api/v1/admin/external-connections/telegram/health-check/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'settings']);
    if (!auth) return;
    const summary = await runExpressProxyHealthCheck(telegramProxyAccessor, auth.account.username);
    return res.json({
      summary,
      overview: buildExternalConnectionsOverviewPayload(),
    });
  });

  const botPollingManager = new ExpressBotPollingManager(
    (platform) => store.botRuntime[platform],
    () => store.catalogContext.filter((p) => !p.isDeleted),
    () => ({
      brandName: store.siteBrand.brandName,
      mainPhone: store.aboutContactConfig.contact.mainPhone,
      supportPhone: store.aboutContactConfig.contact.supportPhone,
      officeAddress: store.aboutContactConfig.contact.officeAddress,
      workingHours: store.aboutContactConfig.contact.workingHours,
      aboutHeading: store.aboutContactConfig.aboutHeroTitle,
      aboutSummary: store.aboutContactConfig.aboutHeroSubtitle,
      publicSiteUrl: resolveExpressPublicSiteUrl(),
    }),
    () => saveStore(),
    telegramProxyAccessor,
    () => {
      store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
      return store.adTemplates;
    },
    () =>
      extractContactContextFromStore(
        {
          siteSettings: store.siteSettings as unknown as Record<string, unknown>,
          aboutContact: store.aboutContactConfig.contact as unknown as Record<string, unknown>,
        },
        resolveExpressPublicSiteUrl(),
      ),
  );

  app.get('/api/v1/admin/bots/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
    res.json({
      bots: [
        serializeBotConfigForAdmin(store.botRuntime.telegram, encryptionSecret),
        serializeBotConfigForAdmin(store.botRuntime.telegram_supplemental, encryptionSecret),
        serializeBotConfigForAdmin(store.botRuntime.rubika, encryptionSecret),
      ],
      capabilities_matrix: BOT_CAPABILITIES_MATRIX,
    });
  });

  const listBotJobsHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const platform = typeof req.query.platform === 'string' ? req.query.platform.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const filtered = store.botPublicationJobs.filter((j) => {
      if (platform && j.platform !== platform) return false;
      if (status && j.status !== status) return false;
      return true;
    });
    res.json(
      filtered.slice(0, 150).map((j) => ({
        id: j.id,
        property_id: j.propertyId,
        property_code_snapshot: j.propertyCode,
        property_title_snapshot: j.propertyTitle,
        platform: j.platform,
        destination: j.destination,
        external_message_id: j.externalMessageId || '',
        status: j.status,
        last_error: j.message,
        updated_at: j.timestamp,
        created_at: j.timestamp,
      })),
    );
  };
  app.get('/api/v1/admin/bots/jobs/', listBotJobsHandler);
  app.get('/api/v1/admin/bots/publications/', listBotJobsHandler);

  const isSupportedBotPlatform = (val: string): val is BotPlatform =>
    val === 'telegram' || val === 'telegram_supplemental' || val === 'rubika';

  const updateBotConfigHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const rawPlatform = String(req.params.platform || '').trim();
    if (!isSupportedBotPlatform(rawPlatform)) {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const platform: BotPlatform = rawPlatform;
    const cfg = store.botRuntime[platform];
    const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
    const body = (req.body || {}) as Record<string, unknown>;

    if (typeof body.name === 'string' && body.name.trim()) cfg.name = body.name.trim();
    if (typeof body.enabled === 'boolean') cfg.enabled = body.enabled;
    if (typeof body.destination === 'string') cfg.destination = body.destination.trim();
    if (typeof body.secondary_destination === 'string') {
      cfg.secondaryDestination = body.secondary_destination.trim();
    } else if (typeof body.secondaryDestination === 'string') {
      cfg.secondaryDestination = body.secondaryDestination.trim();
    }
    if (typeof body.auto_share_featured === 'boolean') {
      cfg.autoShareFeatured = body.auto_share_featured;
    } else if (typeof body.autoShareFeatured === 'boolean') {
      cfg.autoShareFeatured = body.autoShareFeatured;
    }
    if (typeof body.notify_on_price_change === 'boolean') {
      cfg.notifyOnPriceChange = body.notify_on_price_change;
    } else if (typeof body.notifyOnPriceChange === 'boolean') {
      cfg.notifyOnPriceChange = body.notifyOnPriceChange;
    }
    if (typeof body.include_price_in_caption === 'boolean') {
      cfg.includePriceInCaption = body.include_price_in_caption;
    } else if (typeof body.includePriceInCaption === 'boolean') {
      cfg.includePriceInCaption = body.includePriceInCaption;
    }
    if (typeof body.add_to_channel_enabled === 'boolean') {
      cfg.addToChannelEnabled = body.add_to_channel_enabled;
    } else if (typeof body.addToChannelEnabled === 'boolean') {
      cfg.addToChannelEnabled = body.addToChannelEnabled;
    }

    const rawAdmins = body.allowed_admin_ids ?? body.allowedAdminIds;
    if (Array.isArray(rawAdmins)) {
      cfg.allowedAdminIds = Array.from(
        new Set(rawAdmins.map((item) => String(item || '').trim().slice(0, 64)).filter(Boolean)),
      );
    } else if (typeof rawAdmins === 'string') {
      cfg.allowedAdminIds = Array.from(
        new Set(
          rawAdmins
            .split(/[\n,]+/)
            .map((item) => item.trim().slice(0, 64))
            .filter(Boolean),
        ),
      );
    }

    if (Array.isArray(body.commands_config)) {
      cfg.commands = body.commands_config.map((c: Record<string, unknown>, idx: number) => ({
        id: String(c.id || `cmd-${idx}`),
        command: String(c.command || ''),
        description: String(c.description || ''),
        enabled: Boolean(c.enabled ?? true),
      }));
    } else if (Array.isArray(body.commands)) {
      cfg.commands = body.commands.map((c: Record<string, unknown>, idx: number) => ({
        id: String(c.id || `cmd-${idx}`),
        command: String(c.command || ''),
        description: String(c.description || ''),
        enabled: Boolean(c.enabled ?? true),
      }));
    }

    if (platform === 'telegram' || platform === 'rubika') {
      const clearBotToken = body.clear_bot_token === true || body.clearBotToken === true;
      const incomingTokenRaw = body.bot_token ?? body.botToken;
      if (clearBotToken) {
        if (cfg.botTokenEncrypted) {
          cfg.updateOffset = '';
          cfg.lastErrorMessage = '';
          cfg.botUsername = '';
          cfg.lastSuccessfulApiAt = null;
          cfg.pollingActive = false;
          cfg.connectionStatus = 'disconnected';
        }
        cfg.botTokenEncrypted = '';
      } else if (incomingTokenRaw !== undefined && String(incomingTokenRaw).trim()) {
        try {
          const cleanToken = validateBotTokenInput(platform, incomingTokenRaw);
          if (cleanToken) {
            const encrypted = encryptProxyPassword(cleanToken, encryptionSecret);
            if (encrypted !== cfg.botTokenEncrypted) {
              cfg.updateOffset = '';
              cfg.lastErrorMessage = '';
              cfg.botUsername = '';
              cfg.lastSuccessfulApiAt = null;
              cfg.pollingActive = false;
              cfg.connectionStatus = 'disconnected';
            }
            cfg.botTokenEncrypted = encrypted;
          }
        } catch (err) {
          if (err instanceof ExpressProxyValidationError) {
            return res.status(400).json({ detail: err.message, field: err.field });
          }
          return res.status(400).json({
            detail: err instanceof Error ? err.message : 'فرمت توکن ربات نامعتبر است.',
            field: 'bot_token',
          });
        }
      }
    }

    if (platform === 'telegram_supplemental' && body.telethon && typeof body.telethon === 'object') {
      const tp = body.telethon as Record<string, unknown>;
      const tState = cfg.telethon || createDefaultTelethonState(nowIso());
      cfg.telethon = tState;

      try {
        const validated = validateTelethonCredentialsInput({
          authMode: tp.auth_mode ?? tp.authMode ?? tState.authMode,
          proxyMode: tp.proxy_mode ?? tp.proxyMode ?? tState.proxyMode,
          apiId: tp.api_id ?? tp.apiId,
          apiHash: tp.api_hash ?? tp.apiHash,
          botToken: tp.bot_token ?? tp.botToken,
          sessionString: tp.session_string ?? tp.sessionString,
          phoneNumber: tp.phone_number ?? tp.phoneNumber,
          floodSleepThreshold:
            tp.flood_sleep_threshold ?? tp.floodSleepThreshold ?? tState.floodSleepThreshold,
        });

        if (tp.auth_mode !== undefined || tp.authMode !== undefined) {
          tState.authMode = validated.authMode;
        }
        if (tp.proxy_mode !== undefined || tp.proxyMode !== undefined) {
          tState.proxyMode = validated.proxyMode;
        }
        if (tp.flood_sleep_threshold !== undefined || tp.floodSleepThreshold !== undefined) {
          tState.floodSleepThreshold = validated.floodSleepThreshold;
        }

        if (tp.clear_all_credentials === true || tp.clearAllCredentials === true) {
          tState.apiIdEncrypted = '';
          tState.apiHashEncrypted = '';
          tState.botTokenEncrypted = '';
          tState.sessionStringEncrypted = '';
          tState.phoneNumberEncrypted = '';
        } else {
          if (tp.clear_bot_token === true || tp.clearBotToken === true) {
            tState.botTokenEncrypted = '';
          }
          if (tp.clear_session_string === true || tp.clearSessionString === true) {
            tState.sessionStringEncrypted = '';
          }
          if (tp.clear_phone_number === true || tp.clearPhoneNumber === true) {
            tState.phoneNumberEncrypted = '';
          }
        }

        if (validated.apiId) {
          tState.apiIdEncrypted = encryptProxyPassword(validated.apiId, encryptionSecret);
        }
        if (validated.apiHash) {
          tState.apiHashEncrypted = encryptProxyPassword(validated.apiHash, encryptionSecret);
        }
        if (validated.botToken) {
          tState.botTokenEncrypted = encryptProxyPassword(validated.botToken, encryptionSecret);
        }
        if (validated.sessionString) {
          tState.sessionStringEncrypted = encryptProxyPassword(
            validated.sessionString,
            encryptionSecret,
          );
        }
        if (validated.phoneNumber) {
          tState.phoneNumberEncrypted = encryptProxyPassword(
            validated.phoneNumber,
            encryptionSecret,
          );
        }

        if (typeof (tp.session_name ?? tp.sessionName) === 'string' && String(tp.session_name ?? tp.sessionName).trim()) {
          tState.sessionName = String(tp.session_name ?? tp.sessionName).trim().slice(0, 80);
        }
        if (typeof (tp.device_model ?? tp.deviceModel) === 'string' && String(tp.device_model ?? tp.deviceModel).trim()) {
          tState.deviceModel = String(tp.device_model ?? tp.deviceModel).trim().slice(0, 80);
        }
        if (typeof (tp.system_version ?? tp.systemVersion) === 'string' && String(tp.system_version ?? tp.systemVersion).trim()) {
          tState.systemVersion = String(tp.system_version ?? tp.systemVersion).trim().slice(0, 60);
        }
        if (typeof (tp.app_version ?? tp.appVersion) === 'string' && String(tp.app_version ?? tp.appVersion).trim()) {
          tState.appVersion = String(tp.app_version ?? tp.appVersion).trim().slice(0, 40);
        }
        if (typeof (tp.use_large_media_upload ?? tp.useLargeMediaUpload) === 'boolean') {
          tState.useLargeMediaUpload = Boolean(tp.use_large_media_upload ?? tp.useLargeMediaUpload);
        }
        if (typeof (tp.auto_reconnect ?? tp.autoReconnect) === 'boolean') {
          tState.autoReconnect = Boolean(tp.auto_reconnect ?? tp.autoReconnect);
        }
        tState.updatedAt = nowIso();
      } catch (err) {
        if (err instanceof ExpressProxyValidationError) {
          return res.status(400).json({ detail: err.message, field: err.field });
        }
        return res.status(400).json({
          detail: err instanceof Error ? err.message : 'خطا در اعتبارسنجی تنظیمات Telethon.',
        });
      }
    }

    cfg.updatedAt = nowIso();
    saveStore();
    botPollingManager.syncPlatform(platform);
    return res.json(serializeBotConfigForAdmin(cfg, encryptionSecret));
  };
  app.patch('/api/v1/admin/bots/:platform/', updateBotConfigHandler);
  app.put('/api/v1/admin/bots/:platform/', updateBotConfigHandler);

  app.post('/api/v1/admin/bots/:platform/check/', async (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const rawPlatform = String(req.params.platform || '').trim();
    if (!isSupportedBotPlatform(rawPlatform)) {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const platform: BotPlatform = rawPlatform;

    const cfg = store.botRuntime[platform];
    const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
    const envCfg = resolvePlatformEnvConfig(platform);
    const checkedAt = nowIso();
    let apiReachable = false;
    let webhookUrl = '';
    let errorMessage = '';

    if (platform === 'telegram_supplemental') {
      const secrets = resolveTelethonRuntimeSecrets(cfg, encryptionSecret);
      if (!secrets.credentialsReady) {
        errorMessage =
          'اطلاعات احراز هویت Telethon (API ID / API Hash و توکن ربات یا StringSession) تکمیل نشده است.';
        cfg.connectionStatus = 'error';
        cfg.lastErrorAt = checkedAt;
        cfg.lastErrorMessage = errorMessage;
        cfg.lastReport = errorMessage;
      } else if (secrets.authMode === 'bot_token' && secrets.botToken) {
        try {
          const info = await verifyTelegramBotApi(secrets.botToken, telegramProxyAccessor);
          apiReachable = true;
          webhookUrl = info.webhookUrl;
          cfg.lastSuccessfulApiAt = checkedAt;
          cfg.lastErrorMessage = '';
          if (info.username) cfg.botUsername = info.username;
          cfg.lastReport = `اعتبارسنجی کلیدهای Telethon موفق بود (${cfg.botUsername || 'telegram_supplemental'}).`;
        } catch (err) {
          errorMessage = sanitizeTelethonError(
            err instanceof Error ? err.message : String(err),
            {
              apiId: secrets.apiId,
              apiHash: secrets.apiHash,
              botToken: secrets.botToken,
              sessionString: secrets.sessionString,
              phoneNumber: secrets.phoneNumber,
            },
          );
          cfg.connectionStatus = 'error';
          cfg.lastErrorAt = checkedAt;
          cfg.lastErrorMessage = errorMessage;
          cfg.lastReport = errorMessage;
        }
      } else {
        apiReachable = true;
        cfg.lastSuccessfulApiAt = checkedAt;
        cfg.lastErrorMessage = '';
        cfg.lastReport =
          'ساختار کلیدها و StringSession در حالت کاربری Telethon معتبر است؛ اجرای نشست زنده توسط سرویس Python انجام می شود.';
      }
    } else {
      const tokenInfo = resolveExpressBotToken(cfg, encryptionSecret);
      const effectiveToken = tokenInfo.token;
      if (!effectiveToken || isPlaceholderBotToken(effectiveToken)) {
        errorMessage = 'توکن ربات در پنل مدیریت یا فایل env تنظیم نشده است.';
        cfg.connectionStatus = 'error';
        cfg.lastErrorAt = checkedAt;
        cfg.lastErrorMessage = errorMessage;
        cfg.lastReport = errorMessage;
      } else {
        try {
          const info =
            platform === 'telegram'
              ? await verifyTelegramBotApi(effectiveToken, telegramProxyAccessor)
              : await verifyRubikaBotApi(effectiveToken);
          apiReachable = true;
          webhookUrl = info.webhookUrl;
          cfg.lastSuccessfulApiAt = checkedAt;
          cfg.lastErrorMessage = '';
          if (info.username) cfg.botUsername = info.username;
          cfg.lastReport = `بررسی مستقیم API موفق بود (${cfg.botUsername || platform}).`;
          if (cfg.enabled || envCfg.envEnabled) {
            botPollingManager.syncPlatform(platform);
          }
        } catch (err) {
          errorMessage = sanitizeBotTokenError(
            err instanceof Error ? err.message : String(err),
            effectiveToken,
          );
          cfg.connectionStatus = 'error';
          cfg.lastErrorAt = checkedAt;
          cfg.lastErrorMessage = errorMessage;
          cfg.lastReport = errorMessage;
        }
      }
    }

    const evaluated = evaluateExpressBotState(cfg, Date.now(), encryptionSecret);
    cfg.connectionStatus = evaluated.connectionStatus;
    cfg.updatedAt = checkedAt;
    saveStore();

    return res.json({
      platform,
      api_reachable: apiReachable,
      listener_active: evaluated.pollingActive,
      connection_status: evaluated.connectionStatus,
      status_reason: evaluated.statusReason,
      bot_username: cfg.botUsername,
      webhook_url: webhookUrl,
      error: errorMessage,
      checked_at: checkedAt,
      bot: serializeBotConfigForAdmin(cfg, encryptionSecret),
    });
  });

  app.post('/api/v1/admin/bots/:platform/channels/verify/', async (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const rawPlatform = String(req.params.platform || '').trim();
    if (!isSupportedBotPlatform(rawPlatform)) {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const platform: BotPlatform = rawPlatform;
    const cfg = store.botRuntime[platform];
    const body = (req.body || {}) as Record<string, unknown>;
    const channelRef = String(body.channel_ref ?? body.channelRef ?? '').trim();
    if (!channelRef) {
      return res.status(400).json({
        detail: 'شناسه یا نام کاربری کانال را وارد کنید.',
        field: 'channel_ref',
      });
    }
    const setAsDest = Boolean(body.set_as_destination ?? body.setAsDestination);
    const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
    try {
      const result = await verifyAndRecordExpressBotChannel({
        cfg,
        channelRef,
        setAsDestination: setAsDest,
        addedVia: 'manual',
        encryptionSecret,
        proxyAccessor: telegramProxyAccessor,
      });
      saveStore();
      return res.json({
        ok: result.ok,
        channel: result.channel,
        error: result.error,
        bot: serializeBotConfigForAdmin(cfg, encryptionSecret),
      });
    } catch (err) {
      return res.status(400).json({
        detail: err instanceof Error ? err.message : 'خطا در بررسی کانال.',
      });
    }
  });

  app.post(
    '/api/v1/admin/bots/:platform/channels/select-destination/',
    (req: Request, res: Response) => {
      if (!authorizeExpressAdmin(req, res, 'bots')) return;
      const rawPlatform = String(req.params.platform || '').trim();
      if (!isSupportedBotPlatform(rawPlatform)) {
        return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
      }
      const platform: BotPlatform = rawPlatform;
      const cfg = store.botRuntime[platform];
      const body = (req.body || {}) as Record<string, unknown>;
      const chatId = String(body.chat_id ?? body.chatId ?? '').trim();
      if (!chatId) {
        return res.status(400).json({ detail: 'شناسه کانال الزامی است.', field: 'chat_id' });
      }
      const matched = (cfg.connectedChannels || []).find(
        (c) =>
          c.chat_id.toLowerCase() === chatId.toLowerCase() ||
          c.username.toLowerCase() === chatId.toLowerCase(),
      );
      if (matched && matched.status !== 'connected') {
        return res.status(400).json({
          detail: 'این کانال هنوز وضعیت متصل و آماده انتشار ندارد.',
          field: 'chat_id',
        });
      }
      cfg.destination = matched ? matched.username || matched.chat_id : chatId;
      cfg.updatedAt = nowIso();
      saveStore();
      const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
      return res.json({
        bot: serializeBotConfigForAdmin(cfg, encryptionSecret),
      });
    },
  );

  app.delete(
    '/api/v1/admin/bots/:platform/channels/:channelId/',
    (req: Request, res: Response) => {
      if (!authorizeExpressAdmin(req, res, 'bots')) return;
      const rawPlatform = String(req.params.platform || '').trim();
      if (!isSupportedBotPlatform(rawPlatform)) {
        return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
      }
      const platform: BotPlatform = rawPlatform;
      const cfg = store.botRuntime[platform];
      const channelId = decodeURIComponent(String(req.params.channelId || '').trim());
      if (!removeExpressConnectedChannel(cfg, channelId)) {
        return res.status(404).json({ detail: 'کانال مورد نظر در فهرست متصل این ربات یافت نشد.' });
      }
      saveStore();
      const encryptionSecret = telegramProxyAccessor.getEncryptionSecret();
      return res.json({
        bot: serializeBotConfigForAdmin(cfg, encryptionSecret),
      });
    },
  );

  function getExpressAdContactContext() {
    return extractContactContextFromStore(
      {
        siteSettings: store.siteSettings as unknown as Record<string, unknown>,
        aboutContact: store.aboutContactConfig.contact as unknown as Record<string, unknown>,
      },
      (process.env.PUBLIC_SITE_URL || '').trim(),
    );
  }

  function catalogEntryToAdPayload(prop: typeof store.catalogContext[number] | undefined): Record<string, unknown> {
    if (!prop) {
      return {
        code: 'APT-001',
        slug: 'apt-001',
        title: 'آپارتمان نمونه در ولیعصر تبریز',
        category_slug: 'apartment',
        deal_type: 'sale',
        city: 'تبریز',
        district: 'ولیعصر',
        area: 135,
        bedrooms: 3,
        year_built: 1402,
        has_elevator: true,
        has_parking: true,
        document_type: 'سند ششدانگ',
        description: 'واحد نورگیر با نقشه مهندسی و دسترسی عالی به مراکز خدماتی.',
        features: ['آسانسور', 'پارکینگ اختصاصی', 'انباری'],
        pricing: { price: 8900000000, price_per_meter: 65900000 },
      };
    }
    return {
      id: prop.id,
      code: prop.code,
      slug: prop.slug || prop.code,
      title: prop.title,
      category_slug: prop.category,
      deal_type: prop.dealType,
      province: prop.province || 'آذربایجان شرقی',
      city: prop.city,
      district: prop.district,
      public_location_label: prop.publicLocationLabel || '',
      location_selected: Boolean(prop.locationSelected),
      public_latitude: prop.publicLatitude ?? null,
      public_longitude: prop.publicLongitude ?? null,
      boundary_polygon: Array.isArray(prop.boundaryPolygon) ? prop.boundaryPolygon : [],
      area: prop.area,
      land_area: prop.landArea,
      bedrooms: prop.bedrooms,
      bathrooms: prop.bathrooms,
      floor: prop.floor,
      total_floors: prop.totalFloors,
      year_built: prop.yearBuilt,
      document_type: prop.documentType,
      habitable: prop.habitable,
      car_accessible_alley: prop.carAccessibleAlley,
      has_villa: prop.hasVilla,
      fruit_garden: prop.fruitGarden,
      plantable_land: prop.plantableLand,
      water_channels_count: prop.waterChannelsCount,
      utilities: prop.utilities,
      equipment: prop.equipment,
      features: prop.features ?? prop.equipment ?? [],
      description: prop.description || '',
      has_elevator: prop.hasElevator,
      has_parking: prop.hasParking,
      video_url: prop.videoUrl || '',
      video_title: prop.videoTitle || '',
      pricing: {
        price: prop.price,
        price_per_meter: prop.pricePerMeter,
        deposit: prop.deposit,
        monthly_rent: prop.monthlyRent,
        full_mortgage: prop.dealType === 'mortgage' ? prop.deposit : undefined,
      },
    };
  }

  app.post('/api/v1/admin/bots/:platform/preview/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'properties'])) return;
    const rawPlatform = String(req.params.platform || '').trim();
    if (!isSupportedBotPlatform(rawPlatform)) {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const platform: BotPlatform = rawPlatform;
    const cfg = store.botRuntime[platform];
    const body = (req.body || {}) as Record<string, unknown>;
    const propertyId = String(body.property_id ?? body.propertyId ?? '').trim();
    const prop = store.catalogContext.find((p) => p.id === propertyId || p.code === propertyId);
    if (!prop) {
      return res.status(404).json({ detail: 'ملک مورد نظر در فهرست همگام سازی شده یافت نشد.' });
    }
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const payload = catalogEntryToAdPayload(prop);
    const tmpl = resolveAdTemplate(store.adTemplates, {
      categorySlug: String(prop.category || 'apartment'),
      dealType: String(prop.dealType || 'sale'),
      propertyData: payload,
      templateId: body.template_id ? String(body.template_id) : undefined,
      templateKey: body.template_key ? String(body.template_key) : undefined,
    });
    const rawMediaIds = body.media_ids ?? body.mediaIds;
    const explicitMediaIds = Array.isArray(rawMediaIds)
      ? rawMediaIds.map((x) => String(x || '').trim()).filter(Boolean)
      : undefined;
    try {
      const rendered = renderAdWithTemplate({
        template: tmpl,
        propertyData: payload,
        contactCtx: getExpressAdContactContext(),
        includePrice: cfg.includePriceInCaption,
      });
      const mediaSel = selectExpressMediaForAd({
        propertyEntry: prop,
        archiveMedia: store.media,
        template: tmpl,
        explicitMediaIds,
      });
      return res.json({
        platform,
        destination: resolveExpressBotEffectiveDestination(cfg),
        caption: rendered.renderedText,
        template_id: rendered.templateId,
        template_key: rendered.templateKey,
        template_name: rendered.templateName,
        location_display_mode: rendered.locationDisplayMode,
        location_included: rendered.locationDisplayMode !== 'none',
        location_selected: Boolean(prop.locationSelected),
        used_fields: rendered.usedFields,
        skipped_fields: rendered.skippedFields,
        media_items: mediaSel.mediaItems.map(serializePreviewMediaItem),
        available_media: mediaSel.availableMedia.map(serializePreviewMediaItem),
        media_policy: {
          include_media: mediaSel.mediaPolicy.includeMedia,
          max_images: mediaSel.mediaPolicy.maxImages,
          include_video: mediaSel.mediaPolicy.includeVideo,
          media_order: mediaSel.mediaPolicy.mediaOrder,
        },
        media_count: mediaSel.mediaItems.length,
      });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/v1/admin/bots/:platform/publish/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['bots', 'properties'], {
      adminAction: 'publish_bot',
    });
    if (!auth) return;
    const rawPlatform = String(req.params.platform || '').trim();
    if (!isSupportedBotPlatform(rawPlatform)) {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const platform: BotPlatform = rawPlatform;
    const cfg = store.botRuntime[platform];
    const body = (req.body || {}) as Record<string, unknown>;
    const propertyId = String(body.property_id ?? body.propertyId ?? '').trim();
    const prop = store.catalogContext.find((p) => p.id === propertyId || p.code === propertyId);
    const destOverride = typeof body.destination === 'string' ? body.destination.trim() : '';
    const captionOverride =
      typeof body.caption_override === 'string'
        ? body.caption_override.trim()
        : typeof body.captionOverride === 'string'
        ? body.captionOverride.trim()
        : '';

    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const propPayload = catalogEntryToAdPayload(prop);
    const tmpl = resolveAdTemplate(store.adTemplates, {
      categorySlug: String(prop?.category || 'apartment'),
      dealType: String(prop?.dealType || 'sale'),
      propertyData: propPayload,
      templateId: body.template_id ? String(body.template_id) : undefined,
      templateKey: body.template_key ? String(body.template_key) : undefined,
    });

    let finalCaption = captionOverride;
    if (!finalCaption) {
      const rendered = renderAdWithTemplate({
        template: tmpl,
        propertyData: propPayload,
        contactCtx: getExpressAdContactContext(),
        includePrice: cfg.includePriceInCaption,
      });
      finalCaption = rendered.renderedText;
    }

    const rawMediaIds = body.media_ids ?? body.mediaIds;
    const explicitMediaIds = Array.isArray(rawMediaIds)
      ? rawMediaIds.map((x) => String(x || '').trim()).filter(Boolean)
      : undefined;

    let mediaFiles: DispatchMediaAttachment[] = [];
    if (prop) {
      try {
        const mediaSel = selectExpressMediaForAd({
          propertyEntry: prop,
          archiveMedia: store.media,
          template: tmpl,
          explicitMediaIds,
        });
        for (const item of mediaSel.mediaItems) {
          if (item.url.startsWith('/uploads/')) {
            const diskPath = path.join(UPLOADS_DIR, path.basename(item.url));
            if (fs.existsSync(diskPath)) {
              mediaFiles.push({
                filePath: diskPath,
                mediaType: item.mediaType,
              });
            }
          }
        }
      } catch (err) {
        return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
      }
    }

    // Strictly opt-in: location pin is NEVER sent unless explicitly checked by user
    const sendTelegramLocationPin =
      body.send_location === true || body.sendLocation === true;
    const safeApproxPubLat =
      typeof prop?.publicLatitude === 'number' && Number.isFinite(prop.publicLatitude)
        ? Number(prop.publicLatitude.toFixed(2))
        : null;
    const safeApproxPubLng =
      typeof prop?.publicLongitude === 'number' && Number.isFinite(prop.publicLongitude)
        ? Number(prop.publicLongitude.toFixed(2))
        : null;

    try {
      const dispatched = await dispatchExpressBotTextPost({
        store: store as unknown as Parameters<typeof dispatchExpressBotTextPost>[0]['store'],
        platform,
        caption: finalCaption,
        destinationOverride: destOverride || undefined,
        propertyId: prop?.id || propertyId,
        propertyCode: prop?.code || propertyId || '-',
        propertyTitle: prop?.title || 'فایل ملکی',
        actorLabel: auth.account.fullName || auth.account.username,
        proxyAccessor: telegramProxyAccessor,
        mediaFiles,
        locationDisplayMode: sendTelegramLocationPin
          ? tmpl.locationDisplayMode === 'link_only'
            ? 'link_only'
            : 'approximate'
          : 'city_neighbourhood',
        sendTelegramLocationPin,
        publicLatitude: sendTelegramLocationPin ? safeApproxPubLat : null,
        publicLongitude: sendTelegramLocationPin ? safeApproxPubLng : null,
      });
      saveStore();
      const job = dispatched.job;
      if (!job) {
        return res.status(dispatched.ok ? 200 : dispatched.status).json({
          detail: dispatched.ok ? 'ارسال انجام شد.' : dispatched.detail,
        });
      }
      return res.status(200).json({
        id: job.id,
        property_id: job.propertyId,
        property_code_snapshot: job.propertyCode,
        property_title_snapshot: job.propertyTitle,
        platform: job.platform,
        destination: job.destination,
        external_message_id: job.externalMessageId || '',
        status: job.status,
        location_sent: dispatched.ok ? Boolean(dispatched.locationSent) : false,
        location_warning: dispatched.ok ? dispatched.locationWarning || '' : '',
        last_error: job.message,
        updated_at: job.timestamp,
        created_at: job.timestamp,
      });
    } catch (err) {
      if (err instanceof ConfidentialLeakDetectedError) {
        return res.status(400).json({ detail: err.message });
      }
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  });

  // --- Centralized Property Ad Templates & Chatbot Drafts ---
  app.get('/api/v1/admin/ad-templates/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['ad_templates', 'bots'])) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const cat = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const deal = typeof req.query.deal_type === 'string' ? req.query.deal_type.trim().toLowerCase() : '';
    const activeOnly = req.query.active === 'true';

    const filtered = store.adTemplates
      .filter((t) => {
        if (t.isDeleted) return false;
        if (cat && t.categorySlug.toLowerCase() !== cat) return false;
        if (deal && t.dealType.toLowerCase() !== deal) return false;
        if (activeOnly && !t.isActive) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'fa'));

    return res.json({
      results: filtered.map(serializeAdTemplate),
      field_catalog: AVAILABLE_AD_FIELD_CATALOG,
    });
  });

  app.post('/api/v1/admin/ad-templates/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'ad_templates');
    if (!auth) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const actorLabel = auth.account.fullName || auth.account.username;
    try {
      const normalized = normalizeAdTemplateInput((req.body || {}) as Record<string, unknown>, false);
      let uniqueKey = normalized.key || `custom_${crypto.randomUUID().slice(0, 6)}`;
      let suffix = 2;
      while (store.adTemplates.some((t) => t.key === uniqueKey)) {
        uniqueKey = `${normalized.key}_${suffix}`;
        suffix += 1;
      }
      if (normalized.isDefault && normalized.categorySlug) {
        for (const t of store.adTemplates) {
          if (t.categorySlug === normalized.categorySlug && t.dealType === normalized.dealType) {
            t.isDefault = false;
          }
        }
      }
      const now = nowIso();
      const created: StoredAdTemplate = {
        id: `adtmpl-${crypto.randomUUID().slice(0, 10)}`,
        key: uniqueKey,
        name: normalized.name!,
        description: normalized.description ?? '',
        categorySlug: normalized.categorySlug ?? '',
        dealType: normalized.dealType ?? 'sale_presale',
        isActive: normalized.isActive ?? true,
        isDefault: Boolean(normalized.isDefault),
        isSystemCore: false,
        headerText: normalized.headerText ?? '',
        footerText: normalized.footerText ?? '',
        dividerText: normalized.dividerText ?? '------------------------',
        includeContactInfo: normalized.includeContactInfo ?? true,
        includeSocialLinks: normalized.includeSocialLinks ?? true,
        includeSiteUrl: normalized.includeSiteUrl ?? true,
        includeMedia: normalized.includeMedia ?? true,
        maxImages: normalized.maxImages ?? 5,
        includeVideo: normalized.includeVideo ?? false,
        mediaOrder: normalized.mediaOrder ?? 'primary_first',
        fieldsConfig: normalized.fieldsConfig ?? [],
        sortOrder: normalized.sortOrder ?? 150,
        createdByLabel: actorLabel,
        updatedByLabel: actorLabel,
        createdAt: now,
        updatedAt: now,
      };
      store.adTemplates.push(created);
      const serialized = serializeAdTemplate(created);
      recordAdTemplateAuditInStore(
        store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
        {
          templateId: created.id,
          templateKey: created.key,
          templateName: created.name,
          action: 'create',
          source: 'admin_ui',
          actorType: 'admin',
          actorLabel,
          details: `ایجاد قالب آگهی جدید: ${created.name}`,
          afterSnapshot: serialized,
        },
      );
      saveStore();
      return res.status(201).json(serialized);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/v1/admin/ad-templates/history/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'ad_templates')) return;
    const templateId = typeof req.query.template_id === 'string' ? req.query.template_id.trim() : '';
    const templateKey = typeof req.query.template_key === 'string' ? req.query.template_key.trim() : '';
    const logs = store.adTemplateAuditLogs
      .filter((l) => {
        if (templateId && l.templateId !== templateId) return false;
        if (templateKey && l.templateKey !== templateKey) return false;
        return true;
      })
      .slice(0, 100);
    return res.json({ results: logs.map(serializeAdTemplateAudit) });
  });

  app.post('/api/v1/admin/ad-templates/preview/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['ad_templates', 'bots', 'properties'])) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const body = (req.body || {}) as Record<string, unknown>;
    const propertyId = String(body.property_id ?? body.propertyId ?? '').trim();
    const matchedProp = propertyId
      ? store.catalogContext.find((p) => p.id === propertyId || p.code === propertyId)
      : store.catalogContext.find((p) => p.status === 'active') ?? store.catalogContext[0];

    let propPayload =
      body.property_data && typeof body.property_data === 'object'
        ? { ...(body.property_data as Record<string, unknown>) }
        : catalogEntryToAdPayload(matchedProp);

    if (body.sample_deal_type && typeof body.sample_deal_type === 'string') {
      propPayload = {
        ...propPayload,
        deal_type: body.sample_deal_type,
      };
    }

    const baseTemplate = resolveAdTemplate(store.adTemplates, {
      categorySlug: String(propPayload.category_slug ?? propPayload.category ?? 'apartment'),
      dealType: String(propPayload.deal_type ?? propPayload.dealType ?? 'sale'),
      propertyData: propPayload,
      templateId: body.template_id ? String(body.template_id) : undefined,
      templateKey: body.template_key ? String(body.template_key) : undefined,
    });

    let effectiveTemplate: StoredAdTemplate = {
      ...baseTemplate,
      fieldsConfig: baseTemplate.fieldsConfig.map((f) => ({ ...f })),
    };

    const rawOverride = body.template_override ?? body.templateOverride;
    if (rawOverride && typeof rawOverride === 'object') {
      try {
        const patch = normalizeAdTemplateInput(rawOverride as Record<string, unknown>, true);
        effectiveTemplate = {
          ...effectiveTemplate,
          ...patch,
          key: effectiveTemplate.key,
          id: effectiveTemplate.id,
          fieldsConfig: patch.fieldsConfig ?? effectiveTemplate.fieldsConfig,
        };
      } catch (err) {
        return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
      }
    }

    const rawMediaIds = body.media_ids ?? body.mediaIds;
    const explicitMediaIds = Array.isArray(rawMediaIds)
      ? rawMediaIds.map((x) => String(x || '').trim()).filter(Boolean)
      : undefined;

    try {
      const rendered = renderAdWithTemplate({
        template: effectiveTemplate,
        propertyData: propPayload,
        contactCtx: getExpressAdContactContext(),
        includePrice: body.include_price !== false && body.includePrice !== false,
      });
      const mediaSel = selectExpressMediaForAd({
        propertyEntry: matchedProp ?? null,
        archiveMedia: store.media,
        template: effectiveTemplate,
        explicitMediaIds,
      });
      return res.json({
        rendered_text: rendered.renderedText,
        template_id: rendered.templateId,
        template_key: rendered.templateKey,
        template_name: rendered.templateName,
        deal_mode: rendered.dealMode,
        used_fields: rendered.usedFields,
        skipped_fields: rendered.skippedFields,
        property_code: String(propPayload.code ?? ''),
        property_title: String(propPayload.title ?? ''),
        media_items: mediaSel.mediaItems.map(serializePreviewMediaItem),
        available_media: mediaSel.availableMedia.map(serializePreviewMediaItem),
        media_policy: {
          include_media: mediaSel.mediaPolicy.includeMedia,
          max_images: mediaSel.mediaPolicy.maxImages,
          include_video: mediaSel.mediaPolicy.includeVideo,
          media_order: mediaSel.mediaPolicy.mediaOrder,
        },
        media_count: mediaSel.mediaItems.length,
      });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/v1/admin/ad-templates/polish-with-ai/', async (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['ad_templates', 'bots', 'properties']);
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const rawText = String(body.rendered_text ?? body.renderedText ?? '').trim();
    const propertyId = String(body.property_id ?? body.propertyId ?? '').trim();
    const propertyCode = String(body.property_code ?? body.propertyCode ?? '').trim();
    const targetPlatform =
      String(body.target_platform ?? body.targetPlatform ?? 'standard').trim().toLowerCase() === 'divar'
        ? 'divar'
        : 'standard';

    if (!rawText) {
      return res.status(400).json({ detail: 'متن آگهی برای بهینه سازی الزامی است.' });
    }

    const matchedProp = propertyId
      ? store.catalogContext.find((p) => p.id === propertyId || p.code === propertyId)
      : propertyCode
        ? store.catalogContext.find((p) => p.code === propertyCode)
        : undefined;
    const matchedConf = matchedProp?.id ? store.propertyConfidentials[matchedProp.id] : undefined;
    const confidentialValues = matchedConf
      ? {
          owner_name: matchedConf.ownerName,
          owner_phone: matchedConf.ownerPhone,
          exact_address: matchedConf.exactAddress,
        }
      : null;

    const contactCtx = getExpressAdContactContext();
    const publicValues = [
      matchedProp?.city ?? '',
      matchedProp?.district ?? '',
      matchedProp?.publicLocationLabel ?? '',
      matchedProp?.title ?? '',
      contactCtx.officeAddress,
      contactCtx.mainPhone,
      contactCtx.supportPhone,
    ].filter(Boolean);

    try {
      assertNoConfidentialLeak(rawText, confidentialValues, publicValues);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }

    const actorLabel = auth.account.fullName || auth.account.username;
    const result = await runAdPolishWithAi({
      rawText,
      actorLabel,
      propertyCode: matchedProp?.code || propertyCode,
      targetPlatform,
    });

    try {
      assertNoConfidentialLeak(result.polished_text, confidentialValues, publicValues);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }

    return res.json(result);
  });

  app.get('/api/v1/admin/ad-templates/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'ad_templates')) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const tmpl = store.adTemplates.find((t) => !t.isDeleted && (t.id === req.params.id || t.key === req.params.id));
    if (!tmpl) return res.status(404).json({ detail: 'قالب آگهی یافت نشد.' });
    return res.json(serializeAdTemplate(tmpl));
  });

  const updateAdTemplateHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'ad_templates');
    if (!auth) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const tmpl = store.adTemplates.find((t) => !t.isDeleted && (t.id === req.params.id || t.key === req.params.id));
    if (!tmpl) return res.status(404).json({ detail: 'قالب آگهی یافت نشد.' });
    const actorLabel = auth.account.fullName || auth.account.username;
    const before = serializeAdTemplate(tmpl);
    try {
      const patch = normalizeAdTemplateInput((req.body || {}) as Record<string, unknown>, true);
      if (tmpl.isSystemCore && patch.key && patch.key !== tmpl.key) {
        return res.status(400).json({ detail: 'شناسه کلیدی قالب های پایه سیستم قابل تغییر نیست.' });
      }
      if (patch.key && patch.key !== tmpl.key) {
        if (store.adTemplates.some((other) => other.id !== tmpl.id && other.key === patch.key)) {
          return res.status(400).json({ detail: 'شناسه کلیدی وارد شده تکراری است.' });
        }
        tmpl.key = patch.key;
      }
      if (patch.name !== undefined) tmpl.name = patch.name;
      if (patch.description !== undefined) tmpl.description = patch.description;
      if (patch.categorySlug !== undefined) tmpl.categorySlug = patch.categorySlug;
      if (patch.dealType !== undefined) tmpl.dealType = patch.dealType;
      if (patch.isActive !== undefined) tmpl.isActive = patch.isActive;
      if (patch.isDefault !== undefined) {
        if (patch.isDefault && tmpl.categorySlug) {
          for (const other of store.adTemplates) {
            if (other.id !== tmpl.id && other.categorySlug === tmpl.categorySlug && other.dealType === tmpl.dealType) {
              other.isDefault = false;
            }
          }
        }
        tmpl.isDefault = patch.isDefault;
      }
      if (patch.headerText !== undefined) tmpl.headerText = patch.headerText;
      if (patch.footerText !== undefined) tmpl.footerText = patch.footerText;
      if (patch.dividerText !== undefined) tmpl.dividerText = patch.dividerText;
      if (patch.includeContactInfo !== undefined) tmpl.includeContactInfo = patch.includeContactInfo;
      if (patch.includeSocialLinks !== undefined) tmpl.includeSocialLinks = patch.includeSocialLinks;
      if (patch.includeSiteUrl !== undefined) tmpl.includeSiteUrl = patch.includeSiteUrl;
      if (patch.includeMedia !== undefined) tmpl.includeMedia = patch.includeMedia;
      if (patch.maxImages !== undefined) tmpl.maxImages = patch.maxImages;
      if (patch.includeVideo !== undefined) tmpl.includeVideo = patch.includeVideo;
      if (patch.mediaOrder !== undefined) tmpl.mediaOrder = patch.mediaOrder;
      if (patch.sortOrder !== undefined) tmpl.sortOrder = patch.sortOrder;
      if (patch.fieldsConfig !== undefined) tmpl.fieldsConfig = patch.fieldsConfig;

      tmpl.updatedByLabel = actorLabel;
      tmpl.updatedAt = nowIso();
      const after = serializeAdTemplate(tmpl);
      recordAdTemplateAuditInStore(
        store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
        {
          templateId: tmpl.id,
          templateKey: tmpl.key,
          templateName: tmpl.name,
          action: 'update',
          source: 'admin_ui',
          actorType: 'admin',
          actorLabel,
          details: `ویرایش قالب آگهی: ${tmpl.name}`,
          beforeSnapshot: before,
          afterSnapshot: after,
        },
      );
      saveStore();
      return res.json(after);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  };
  app.patch('/api/v1/admin/ad-templates/:id/', updateAdTemplateHandler);
  app.put('/api/v1/admin/ad-templates/:id/', updateAdTemplateHandler);

  app.delete('/api/v1/admin/ad-templates/:id/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'ad_templates');
    if (!auth) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const idx = store.adTemplates.findIndex((t) => !t.isDeleted && (t.id === req.params.id || t.key === req.params.id));
    if (idx === -1) return res.status(404).json({ detail: 'قالب آگهی یافت نشد.' });
    const tmpl = store.adTemplates[idx];
    if (tmpl.isSystemCore) {
      return res.status(400).json({
        detail: 'قالب های پایه سیستم قابل حذف نیستند؛ می توانید آن ها را ویرایش یا غیرفعال کنید.',
      });
    }
    const actorLabel = auth.account.fullName || auth.account.username;
    const before = serializeAdTemplate(tmpl);
    store.adTemplates.splice(idx, 1);
    recordAdTemplateAuditInStore(
      store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
      {
        templateId: null,
        templateKey: tmpl.key,
        templateName: tmpl.name,
        action: 'delete',
        source: 'admin_ui',
        actorType: 'admin',
        actorLabel,
        details: `حذف قالب آگهی: ${tmpl.name}`,
        beforeSnapshot: before,
      },
    );
    saveStore();
    return res.json({ deleted: true, key: tmpl.key });
  });

  app.post('/api/v1/admin/ad-templates/:id/set-default/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'ad_templates');
    if (!auth) return;
    store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, nowIso());
    const tmpl = store.adTemplates.find((t) => !t.isDeleted && (t.id === req.params.id || t.key === req.params.id));
    if (!tmpl) return res.status(404).json({ detail: 'قالب آگهی یافت نشد.' });
    const actorLabel = auth.account.fullName || auth.account.username;
    for (const other of store.adTemplates) {
      if (other.id !== tmpl.id && other.categorySlug === tmpl.categorySlug && other.dealType === tmpl.dealType) {
        other.isDefault = false;
      }
    }
    tmpl.isDefault = true;
    tmpl.isActive = true;
    tmpl.updatedByLabel = actorLabel;
    tmpl.updatedAt = nowIso();
    const after = serializeAdTemplate(tmpl);
    recordAdTemplateAuditInStore(
      store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
      {
        templateId: tmpl.id,
        templateKey: tmpl.key,
        templateName: tmpl.name,
        action: 'set_default',
        source: 'admin_ui',
        actorType: 'admin',
        actorLabel,
        details: `تنظیم قالب پیش فرض برای دسته ${tmpl.categorySlug || 'همه'}`,
        afterSnapshot: after,
      },
    );
    saveStore();
    return res.json(after);
  });

  app.patch('/api/v1/chatbot/ad-drafts/:id/', (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const actor = resolveExpressChatbotActor(req, scopeKey, 'کاربر');
    const draft = store.chatbotAdDrafts.find((d) => d.id === req.params.id);
    if (!draft) return res.status(404).json({ detail: 'پیش نویس آگهی یافت نشد.' });
    if (!canEditChatbotAdDraft(actor, draft)) {
      return res.status(403).json({ detail: 'شما مجوز ویرایش این پیش نویس را ندارید.' });
    }
    const edited = String(req.body?.edited_text ?? req.body?.editedText ?? '').trim();
    if (!edited) {
      return res.status(400).json({ detail: 'متن ویرایش شده نمی تواند خالی باشد.' });
    }
    try {
      assertNoConfidentialLeak(edited);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    }
    draft.editedText = edited;
    draft.updatedAt = nowIso();
    recordAdTemplateAuditInStore(
      store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
      {
        templateId: draft.templateId,
        templateKey: draft.templateKey,
        templateName: draft.templateName,
        action: 'chatbot_draft_edit',
        source: 'chatbot',
        actorType: actor.actorScope,
        actorLabel: actor.actorLabel,
        details: `ویرایش مستقیم پیش نویس آگهی ${draft.propertyCode}`,
      },
    );
    saveStore();
    return res.json(serializeChatbotAdDraft(draft));
  });

  app.post('/api/v1/chatbot/ad-drafts/:id/publish/', async (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    const actor = resolveExpressChatbotActor(req, scopeKey, 'کاربر');
    if (!canPublishBotsFromChatbot(actor)) {
      recordAdTemplateAuditInStore(
        store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
        {
          templateId: null,
          templateKey: '',
          templateName: '',
          action: 'permission_denied',
          source: 'chatbot',
          actorType: actor.actorScope,
          actorLabel: actor.actorLabel,
          details: 'تلاش غیرمجاز برای انتشار پیش نویس آگهی در ربات',
        },
      );
      saveStore();
      return res.status(403).json({
        detail: 'انتشار آگهی در تلگرام یا روبیکا فقط برای مدیران دارای مجوز ربات و املاک مجاز است.',
      });
    }
    const draft = store.chatbotAdDrafts.find((d) => d.id === req.params.id);
    if (!draft) return res.status(404).json({ detail: 'پیش نویس آگهی یافت نشد.' });
    if (req.body?.confirm !== true) {
      return res.status(400).json({ detail: 'تایید صریح انتشار (confirm=true) الزامی است.' });
    }
    const platform = String(req.body?.platform ?? '').trim().toLowerCase();
    if (platform !== 'telegram' && platform !== 'telegram_supplemental' && platform !== 'rubika') {
      return res.status(400).json({ detail: 'پلتفرم باید telegram، telegram_supplemental یا rubika باشد.' });
    }

    const captionOverride = String(req.body?.edited_text ?? req.body?.editedText ?? '').trim();
    const caption = (captionOverride || draft.editedText || draft.renderedText).trim();
    if (captionOverride) {
      try {
        assertNoConfidentialLeak(captionOverride);
        draft.editedText = captionOverride;
      } catch (err) {
        return res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
      }
    }

    const draftSendLocation =
      req.body?.send_location === true || req.body?.sendLocation === true;
    const draftProp = draft.propertyId ? findExpressPropertyByRef(draft.propertyId) : undefined;
    const draftPubLat =
      draftSendLocation && typeof draftProp?.publicLatitude === 'number'
        ? Number(draftProp.publicLatitude.toFixed(2))
        : null;
    const draftPubLng =
      draftSendLocation && typeof draftProp?.publicLongitude === 'number'
        ? Number(draftProp.publicLongitude.toFixed(2))
        : null;
    const dispatched = await dispatchExpressBotTextPost({
      store: store as unknown as Parameters<typeof dispatchExpressBotTextPost>[0]['store'],
      platform: platform as BotPlatform,
      caption,
      destinationOverride: req.body?.destination ? String(req.body.destination).trim() : undefined,
      propertyId: draft.propertyId ?? undefined,
      propertyCode: draft.propertyCode,
      propertyTitle: draft.templateName,
      actorLabel: actor.actorLabel,
      proxyAccessor: telegramProxyAccessor,
      locationDisplayMode: draftSendLocation ? 'approximate' : 'city_neighbourhood',
      sendTelegramLocationPin: draftSendLocation,
      publicLatitude: draftPubLat,
      publicLongitude: draftPubLng,
    });
    if (!dispatched.ok) {
      saveStore();
      return res.status(dispatched.status).json({ detail: dispatched.detail });
    }
    if (!draft.publishedPlatforms.includes(platform)) {
      draft.publishedPlatforms.push(platform);
    }
    draft.status = 'published';
    draft.updatedAt = nowIso();
    recordAdTemplateAuditInStore(
      store as unknown as Parameters<typeof recordAdTemplateAuditInStore>[0],
      {
        templateId: draft.templateId,
        templateKey: draft.templateKey,
        templateName: draft.templateName,
        action: 'chatbot_publish',
        source: 'chatbot',
        actorType: 'admin',
        actorLabel: actor.actorLabel,
        details: `انتشار تاییدشده پیش نویس آگهی در ${platform} (${dispatched.destination})`,
      },
    );
    saveStore();
    return res.json({
      ok: true,
      platform,
      destination: dispatched.destination,
      external_message_id: dispatched.externalMessageId,
      draft: serializeChatbotAdDraft(draft),
    });
  });

  // --- Announcement Messages & UI Visibility Management ---
  function resolveExpressViewerIdentity(req: Request): {
    actorKey: string;
    isCustomer: boolean;
    isAdmin: boolean;
    isPrimaryAdmin: boolean;
    generatedGuestToken: string | null;
  } {
    const authHeader = (req.header('Authorization') || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const adminPayload = verifyAdminJwt(token);
        if (adminPayload) {
          const session = store.adminSessions.find(
            (s) => s.id === adminPayload.sid && s.adminId === adminPayload.sub,
          );
          const account = store.adminAccounts.find((a) => a.id === adminPayload.sub);
          if (
            session &&
            !session.isRevoked &&
            new Date(session.expiresAt).getTime() > Date.now() &&
            account &&
            account.isActive
          ) {
            return {
              actorKey: `admin:${account.id}`,
              isCustomer: false,
              isAdmin: true,
              isPrimaryAdmin: Boolean(account.isPrimaryAdmin),
              generatedGuestToken: null,
            };
          }
        }

        // Verified non-admin customer token (local mock JWT or DRF customer JWT)
        const rawCustomerScope = (req.header('X-Kashaneh-User') || '').trim();
        const safeScope =
          /^[a-zA-Z0-9_-]{2,64}$/.test(rawCustomerScope) &&
          !rawCustomerScope.startsWith('admin:')
            ? rawCustomerScope
            : crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
        return {
          actorKey: `customer:${safeScope}`,
          isCustomer: true,
          isAdmin: false,
          isPrimaryAdmin: false,
          generatedGuestToken: null,
        };
      }
    }

    const cookies = parseCookiesHeader(req.header('Cookie'));
    const cookieVid = normalizeGuestToken(cookies.kashaneh_guest_vid);
    const headerVid = normalizeGuestToken(req.header('X-Kashaneh-Viewer-Id'));
    let guestVid = cookieVid || headerVid;
    let generatedGuestToken: string | null = null;
    if (!guestVid) {
      guestVid = crypto.randomUUID().replace(/-/g, '');
      generatedGuestToken = guestVid;
    }
    return {
      actorKey: `guest:${guestVid}`,
      isCustomer: false,
      isAdmin: false,
      isPrimaryAdmin: false,
      generatedGuestToken,
    };
  }

  function applyGuestCookieIfGenerated(res: Response, generatedToken: string | null): void {
    if (!generatedToken) return;
    res.cookie('kashaneh_guest_vid', generatedToken, {
      maxAge: 365 * 86400 * 1000,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
  }

  app.get('/api/v1/messages/active/', (req: Request, res: Response) => {
    const pageKey = String(req.query.page || 'home').trim() || 'home';
    const viewer = resolveExpressViewerIdentity(req);
    const results = filterActiveMessagesForViewer(store.announcements, store.announcementStates, {
      actorKey: viewer.actorKey,
      pageKey,
      isCustomer: viewer.isCustomer,
      isAdmin: viewer.isAdmin,
    });
    applyGuestCookieIfGenerated(res, viewer.generatedGuestToken);
    return res.json({
      results,
      page: pageKey,
      viewer_scope: viewer.actorKey.split(':')[0],
    });
  });

  app.post('/api/v1/messages/:messageId/view/', (req: Request, res: Response) => {
    const msg = store.announcements.find((m) => !m.isDeleted && m.id === req.params.messageId);
    if (!msg) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }
    const viewer = resolveExpressViewerIdentity(req);
    const ts = nowIso();
    let state = store.announcementStates.find(
      (s) => s.messageId === msg.id && s.actorKey === viewer.actorKey,
    );
    if (!state) {
      state = {
        id: `mstate-${crypto.randomUUID().slice(0, 12)}`,
        messageId: msg.id,
        actorKey: viewer.actorKey,
        dismissedVersion: 0,
        lastViewedVersion: 0,
        dismissedAt: null,
        lastViewedAt: null,
        updatedAt: ts,
      };
      store.announcementStates.push(state);
    }
    if (state.lastViewedVersion < msg.version) {
      state.lastViewedVersion = msg.version;
      state.lastViewedAt = ts;
      state.updatedAt = ts;
      msg.viewCount += 1;
      saveStore();
    }
    applyGuestCookieIfGenerated(res, viewer.generatedGuestToken);
    return res.json({ ok: true, view_count: msg.viewCount });
  });

  app.post('/api/v1/messages/:messageId/dismiss/', (req: Request, res: Response) => {
    const msg = store.announcements.find((m) => !m.isDeleted && m.id === req.params.messageId);
    if (!msg) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }
    const viewer = resolveExpressViewerIdentity(req);
    const ts = nowIso();
    let state = store.announcementStates.find(
      (s) => s.messageId === msg.id && s.actorKey === viewer.actorKey,
    );
    if (!state) {
      state = {
        id: `mstate-${crypto.randomUUID().slice(0, 12)}`,
        messageId: msg.id,
        actorKey: viewer.actorKey,
        dismissedVersion: 0,
        lastViewedVersion: 0,
        dismissedAt: null,
        lastViewedAt: null,
        updatedAt: ts,
      };
      store.announcementStates.push(state);
    }

    let shouldIncrement = false;
    if (msg.behaviorMode === 'dismiss_forever') {
      if (state.dismissedVersion < msg.version) {
        state.dismissedVersion = msg.version;
        state.dismissedAt = ts;
        state.updatedAt = ts;
        shouldIncrement = true;
      }
    } else {
      state.dismissedAt = ts;
      state.updatedAt = ts;
      shouldIncrement = true;
    }

    if (shouldIncrement) {
      msg.dismissCount += 1;
      saveStore();
    }

    applyGuestCookieIfGenerated(res, viewer.generatedGuestToken);
    return res.json({
      ok: true,
      message_id: msg.id,
      dismissed_version: state.dismissedVersion,
      behavior_mode: msg.behaviorMode,
      dismiss_count: msg.dismissCount,
    });
  });

  app.get('/api/v1/admin/messages/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'messages')) return;
    const search = String(req.query.search || '').trim().toLowerCase();
    const mtype = String(req.query.message_type || '').trim();
    const dmode = String(req.query.display_mode || '').trim();
    const statusFilter = String(req.query.publish_status || '').trim();

    const nowMs = Date.now();
    let rows = store.announcements
      .filter((m) => !m.isDeleted)
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((m) => serializeAnnouncement(m, nowMs));

    if (search) {
      rows = rows.filter(
        (r) => r.title.toLowerCase().includes(search) || r.body.toLowerCase().includes(search),
      );
    }
    if (mtype) {
      rows = rows.filter((r) => r.message_type === mtype);
    }
    if (dmode) {
      rows = rows.filter((r) => r.display_mode === dmode);
    }
    if (statusFilter) {
      rows = rows.filter((r) => r.publish_status === statusFilter);
    }

    return res.json({
      results: rows,
      catalog: {
        message_types: MESSAGE_TYPE_CHOICES,
        display_modes: DISPLAY_MODE_CHOICES,
        appearance_themes: APPEARANCE_THEME_CHOICES,
        audiences: AUDIENCE_CHOICES,
        behaviors: BEHAVIOR_MODE_CHOICES,
        target_pages: TARGET_PAGE_CATALOG,
      },
    });
  });

  app.post('/api/v1/admin/messages/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'messages');
    if (!auth) return;

    const validated = validateAnnouncementPayload((req.body || {}) as Record<string, unknown>, false);
    if (!validated.ok) {
      return res.status(400).json({ detail: validated.detail });
    }

    const ts = nowIso();
    const created: StoredAnnouncementMessage = {
      id: crypto.randomUUID(),
      title: validated.data.title!,
      body: validated.data.body!,
      messageType: validated.data.messageType!,
      displayMode: validated.data.displayMode!,
      appearanceTheme: validated.data.appearanceTheme!,
      ctaLabel: validated.data.ctaLabel ?? '',
      ctaUrl: validated.data.ctaUrl ?? '',
      isActive: validated.data.isActive ?? true,
      startsAt: validated.data.startsAt ?? null,
      endsAt: validated.data.endsAt ?? null,
      priority: validated.data.priority ?? 10,
      targetPages: validated.data.targetPages ?? ['all_public'],
      audience: validated.data.audience ?? 'all',
      behaviorMode: validated.data.behaviorMode ?? 'dismiss_forever',
      dismissible: validated.data.dismissible ?? true,
      version: 1,
      viewCount: 0,
      dismissCount: 0,
      createdById: auth.account.id,
      createdByLabel: auth.account.username,
      createdAt: ts,
      updatedAt: ts,
    };

    store.announcements.unshift(created);
    saveStore();
    return res.status(201).json(serializeAnnouncement(created));
  });

  app.get('/api/v1/admin/messages/:messageId/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'messages')) return;
    const msg = store.announcements.find((m) => !m.isDeleted && m.id === req.params.messageId);
    if (!msg) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }
    return res.json(serializeAnnouncement(msg));
  });

  const updateAdminMessageHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'messages')) return;
    const msg = store.announcements.find((m) => !m.isDeleted && m.id === req.params.messageId);
    if (!msg) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }

    const validated = validateAnnouncementPayload((req.body || {}) as Record<string, unknown>, true);
    if (!validated.ok) {
      return res.status(400).json({ detail: validated.detail });
    }

    const nextStarts = 'startsAt' in validated.data ? validated.data.startsAt : msg.startsAt;
    const nextEnds = 'endsAt' in validated.data ? validated.data.endsAt : msg.endsAt;
    if (nextStarts && nextEnds && Date.parse(nextEnds) <= Date.parse(nextStarts)) {
      return res.status(400).json({ detail: 'تاریخ پایان انتشار باید بعد از تاریخ شروع انتشار باشد.' });
    }

    Object.assign(msg, validated.data);
    msg.updatedAt = nowIso();
    saveStore();
    return res.json(serializeAnnouncement(msg));
  };
  app.patch('/api/v1/admin/messages/:messageId/', updateAdminMessageHandler);
  app.put('/api/v1/admin/messages/:messageId/', updateAdminMessageHandler);

  app.delete('/api/v1/admin/messages/:messageId/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'messages')) return;
    const idx = store.announcements.findIndex((m) => !m.isDeleted && m.id === req.params.messageId);
    if (idx === -1) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }
    const removed = store.announcements[idx];
    store.announcements.splice(idx, 1);
    store.announcementStates = store.announcementStates.filter((s) => s.messageId !== removed.id);
    saveStore();
    return res.json({ deleted: true, id: removed.id });
  });

  app.post('/api/v1/admin/messages/:messageId/republish/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'messages')) return;
    const msg = store.announcements.find((m) => !m.isDeleted && m.id === req.params.messageId);
    if (!msg) {
      return res.status(404).json({ detail: 'پیام مورد نظر یافت نشد.' });
    }
    msg.version += 1;
    msg.isActive = true;
    if (msg.endsAt && Date.parse(msg.endsAt) <= Date.now()) {
      msg.endsAt = null;
    }
    msg.updatedAt = nowIso();
    saveStore();
    return res.json(serializeAnnouncement(msg));
  });

  app.get('/api/v1/visibility/', (req: Request, res: Response) => {
    store.uiVisibilityRules = ensureDefaultVisibilityRules(store.uiVisibilityRules, nowIso());
    const viewer = resolveExpressViewerIdentity(req);
    const byKey = resolveEffectiveVisibilityMap(store.uiVisibilityRules, viewer.isPrimaryAdmin);
    return res.json({
      rules: Object.values(byKey),
      by_key: byKey,
    });
  });

  app.get('/api/v1/admin/visibility/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'visibility')) return;
    store.uiVisibilityRules = ensureDefaultVisibilityRules(store.uiVisibilityRules, nowIso());
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const statusFilter = String(req.query.status || '').trim();

    let rows = store.uiVisibilityRules.map((r) => serializeVisibilityRule(r));
    if (search) {
      rows = rows.filter(
        (r) =>
          r.title.toLowerCase().includes(search) ||
          r.location_label.toLowerCase().includes(search) ||
          r.section_key.toLowerCase().includes(search),
      );
    }
    if (category) {
      rows = rows.filter((r) => r.category === category);
    }
    if (statusFilter === 'hidden') {
      rows = rows.filter((r) => !r.desktop_visible || !r.mobile_visible);
    } else if (statusFilter === 'visible') {
      rows = rows.filter((r) => r.desktop_visible && r.mobile_visible);
    }

    return res.json({
      results: rows,
      categories: VISIBILITY_CATEGORY_CHOICES,
    });
  });

  app.patch('/api/v1/admin/visibility/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'visibility');
    if (!auth) return;
    store.uiVisibilityRules = ensureDefaultVisibilityRules(store.uiVisibilityRules, nowIso());

    const updates = (req.body as { updates?: unknown })?.updates;
    if (!Array.isArray(updates)) {
      return res.status(400).json({ detail: 'فیلد updates باید فهرستی از تغییرات بخش ها باشد.' });
    }

    const ts = nowIso();
    for (const item of updates) {
      if (!item || typeof item !== 'object') continue;
      const key = String((item as Record<string, unknown>).section_key ?? (item as Record<string, unknown>).sectionKey ?? '').trim();
      if (!key) continue;
      const rule = store.uiVisibilityRules.find((r) => r.sectionKey === key);
      if (!rule || rule.isProtectedForPrimaryAdmin) continue;
      const rec = item as Record<string, unknown>;
      if ('desktop_visible' in rec || 'desktopVisible' in rec) {
        rule.desktopVisible = Boolean(rec.desktop_visible ?? rec.desktopVisible);
      }
      if ('mobile_visible' in rec || 'mobileVisible' in rec) {
        rule.mobileVisible = Boolean(rec.mobile_visible ?? rec.mobileVisible);
      }
      rule.updatedByLabel = auth.account.username;
      rule.updatedAt = ts;
    }

    saveStore();
    return res.json({
      results: store.uiVisibilityRules.map((r) => serializeVisibilityRule(r)),
    });
  });

  // IMPORTANT: /reset/ MUST stay registered before /:sectionKey/!
  app.post('/api/v1/admin/visibility/reset/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'visibility');
    if (!auth) return;
    store.uiVisibilityRules = ensureDefaultVisibilityRules(store.uiVisibilityRules, nowIso());

    const body = (req.body || {}) as Record<string, unknown>;
    const targetKey = String(body.section_key ?? body.sectionKey ?? '').trim();
    const ts = nowIso();

    if (targetKey) {
      const rule = store.uiVisibilityRules.find((r) => r.sectionKey === targetKey);
      if (!rule) {
        return res.status(404).json({ detail: 'بخش مورد نظر یافت نشد.' });
      }
      rule.desktopVisible = rule.defaultDesktopVisible;
      rule.mobileVisible = rule.defaultMobileVisible;
      rule.updatedByLabel = auth.account.username;
      rule.updatedAt = ts;
    } else {
      for (const rule of store.uiVisibilityRules) {
        rule.desktopVisible = rule.defaultDesktopVisible;
        rule.mobileVisible = rule.defaultMobileVisible;
        rule.updatedByLabel = auth.account.username;
        rule.updatedAt = ts;
      }
    }

    saveStore();
    return res.json({
      results: store.uiVisibilityRules.map((r) => serializeVisibilityRule(r)),
    });
  });

  const updateVisibilityRuleHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'visibility');
    if (!auth) return;
    store.uiVisibilityRules = ensureDefaultVisibilityRules(store.uiVisibilityRules, nowIso());

    const rule = store.uiVisibilityRules.find((r) => r.sectionKey === req.params.sectionKey);
    if (!rule) {
      return res.status(404).json({ detail: 'بخش مورد نظر یافت نشد.' });
    }
    if (rule.isProtectedForPrimaryAdmin) {
      return res.status(400).json({
        detail: 'این بخش برای جلوگیری از قفل شدن دسترسی مدیر اصلی همیشه فعال می ماند.',
      });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if ('desktop_visible' in body || 'desktopVisible' in body) {
      rule.desktopVisible = Boolean(body.desktop_visible ?? body.desktopVisible);
    }
    if ('mobile_visible' in body || 'mobileVisible' in body) {
      rule.mobileVisible = Boolean(body.mobile_visible ?? body.mobileVisible);
    }
    rule.updatedByLabel = auth.account.username;
    rule.updatedAt = nowIso();
    saveStore();
    return res.json(serializeVisibilityRule(rule));
  };
  app.patch('/api/v1/admin/visibility/:sectionKey/', updateVisibilityRuleHandler);
  app.put('/api/v1/admin/visibility/:sectionKey/', updateVisibilityRuleHandler);

  // --- Property Coding Rules, Templates & Dependency Guards ---
  app.get('/api/v1/admin/coding/prefixes/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['coding', 'properties'], { crudAction: 'view' })) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    return res.json(
      store.prefixConfigs
        .filter((cfg) => !cfg.isDeleted)
        .map((cfg) => serializeExpressPrefixConfig(cfg, store.catalogContext, store.codeHistory)),
    );
  });

  app.post('/api/v1/admin/coding/prefixes/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'create' });
    if (!auth) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const body = (req.body || {}) as Record<string, unknown>;
    const cleanPrefix = String(body.prefix ?? '').trim().toUpperCase();
    const rawSlug = String(body.category_slug ?? body.category ?? cleanPrefix)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const cleanSlug = rawSlug || cleanPrefix.toLowerCase();
    const title = String(body.title_fa ?? body.title ?? '').trim();
    const digitsCount = Number(body.digits_count ?? body.digitsCount ?? 4);
    const nextSequence = Number(body.next_sequence ?? body.nextSequence ?? 1001);
    const separator = sanitizeCodingSeparator(String(body.separator ?? '-'));
    const includeYear = Boolean(body.include_year ?? body.includeYear ?? false);
    const suffix = String(body.suffix ?? '').trim().toUpperCase().slice(0, 16);
    const pattern = sanitizeCodingPattern(String(body.pattern ?? ''), { includeYear, suffix });
    const description = String(body.description ?? '').trim();
    const templateId =
      body.template_id ?? body.templateId ? String(body.template_id ?? body.templateId) : null;
    const isActive = body.is_active !== undefined ? Boolean(body.is_active) : body.isActive !== false;

    if (!/^[A-Z0-9]{2,12}$/.test(cleanPrefix)) {
      return res.status(400).json({ detail: 'پیشوند باید بین ۲ تا ۱۲ کاراکتر انگلیسی یا عدد باشد.' });
    }
    if (!title) {
      return res.status(400).json({ detail: 'عنوان نوع ملک الزامی است.' });
    }
    if (!Number.isFinite(digitsCount) || digitsCount < 3 || digitsCount > 8) {
      return res.status(400).json({ detail: 'تعداد ارقام کد باید بین ۳ تا ۸ باشد.' });
    }
    if (!Number.isFinite(nextSequence) || nextSequence < 1) {
      return res.status(400).json({ detail: 'شماره شروع باید حداقل ۱ باشد.' });
    }
    if (store.prefixConfigs.some((c) => !c.isDeleted && c.prefix.toUpperCase() === cleanPrefix)) {
      return res.status(400).json({ detail: 'این پیشوند قبلا ثبت شده است.' });
    }
    if (store.prefixConfigs.some((c) => !c.isDeleted && c.category.toLowerCase() === cleanSlug)) {
      return res.status(400).json({ detail: 'برای این شناسه دسته قبلا کدگذاری ثبت شده است.' });
    }

    const ts = nowIso();
    const created: StoredPrefixConfig = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      prefix: cleanPrefix,
      category: cleanSlug,
      title,
      digitsCount: Math.floor(digitsCount),
      nextSequence: Math.floor(nextSequence),
      separator,
      pattern,
      suffix,
      includeYear,
      description,
      templateId,
      isActive,
      createdAt: ts,
      updatedAt: ts,
    };
    store.prefixConfigs.push(created);
    recordExpressRoleAudit(
      auth.account.username,
      `افزودن کدگذاری ${created.prefix}`,
      created.title,
      `pattern=${created.pattern}, digits=${created.digitsCount}`,
    );
    saveStore();
    return res
      .status(201)
      .json(serializeExpressPrefixConfig(created, store.catalogContext, store.codeHistory));
  });

  app.get('/api/v1/admin/coding/prefixes/:idOrPrefix/dependencies/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'coding', { crudAction: 'view' })) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const cfg = findExpressPrefixConfig(store.prefixConfigs, req.params.idOrPrefix);
    if (!cfg) {
      return res.status(404).json({ detail: 'کدگذاری مورد نظر یافت نشد.' });
    }
    return res.json(computeExpressPrefixDependencies(cfg, store.catalogContext, store.codeHistory));
  });

  const updateCodingPrefixHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'edit' });
    if (!auth) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const cfg = findExpressPrefixConfig(store.prefixConfigs, req.params.idOrPrefix);
    if (!cfg) {
      return res.status(404).json({ detail: 'کدگذاری مورد نظر یافت نشد.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const oldPrefix = cfg.prefix;

    if (body.prefix !== undefined) {
      const nextPrefix = String(body.prefix || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{2,12}$/.test(nextPrefix)) {
        return res.status(400).json({ detail: 'پیشوند باید بین ۲ تا ۱۲ کاراکتر انگلیسی یا عدد باشد.' });
      }
      if (
        nextPrefix !== cfg.prefix &&
        store.prefixConfigs.some((c) => c.id !== cfg.id && c.prefix.toUpperCase() === nextPrefix)
      ) {
        return res.status(400).json({ detail: 'این پیشوند قبلا ثبت شده است.' });
      }
      cfg.prefix = nextPrefix;
    }

    if (body.category_slug !== undefined || body.category !== undefined) {
      const nextSlug = String(body.category_slug ?? body.category ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '');
      if (!nextSlug) {
        return res.status(400).json({ detail: 'شناسه دسته معتبر نیست.' });
      }
      if (
        nextSlug !== cfg.category &&
        store.prefixConfigs.some((c) => c.id !== cfg.id && c.category.toLowerCase() === nextSlug)
      ) {
        return res.status(400).json({ detail: 'برای این شناسه دسته قبلا کدگذاری ثبت شده است.' });
      }
      cfg.category = nextSlug;
    }

    if (body.title_fa !== undefined || body.title !== undefined) {
      const nextTitle = String(body.title_fa ?? body.title ?? '').trim();
      if (!nextTitle) {
        return res.status(400).json({ detail: 'عنوان نوع ملک الزامی است.' });
      }
      cfg.title = nextTitle;
    }

    if (body.digits_count !== undefined || body.digitsCount !== undefined) {
      const digits = Number(body.digits_count ?? body.digitsCount);
      if (!Number.isFinite(digits) || digits < 3 || digits > 8) {
        return res.status(400).json({ detail: 'تعداد ارقام کد باید بین ۳ تا ۸ باشد.' });
      }
      cfg.digitsCount = Math.floor(digits);
    }

    if (body.next_sequence !== undefined || body.nextSequence !== undefined) {
      const nextSeq = Number(body.next_sequence ?? body.nextSequence);
      if (!Number.isFinite(nextSeq) || nextSeq < 1) {
        return res.status(400).json({ detail: 'شماره شروع باید حداقل ۱ باشد.' });
      }
      cfg.nextSequence = Math.floor(nextSeq);
    }

    if (body.separator !== undefined) {
      cfg.separator = sanitizeCodingSeparator(String(body.separator));
    }
    if (body.include_year !== undefined || body.includeYear !== undefined) {
      cfg.includeYear = Boolean(body.include_year ?? body.includeYear);
    }
    if (body.suffix !== undefined) {
      cfg.suffix = String(body.suffix || '').trim().toUpperCase().slice(0, 16);
    }
    if (body.pattern !== undefined) {
      cfg.pattern = sanitizeCodingPattern(String(body.pattern), {
        includeYear: cfg.includeYear,
        suffix: cfg.suffix,
      });
    }
    if (body.description !== undefined) {
      cfg.description = String(body.description || '').trim();
    }
    if (body.template_id !== undefined || body.templateId !== undefined) {
      const tid = body.template_id ?? body.templateId;
      cfg.templateId = tid ? String(tid) : null;
    }
    if (body.is_active !== undefined || body.isActive !== undefined) {
      cfg.isActive = Boolean(body.is_active ?? body.isActive);
    }

    cfg.updatedAt = nowIso();
    recordExpressRoleAudit(
      auth.account.username,
      `ویرایش کدگذاری ${oldPrefix} -> ${cfg.prefix}`,
      cfg.title,
      `pattern=${cfg.pattern}, sep=${cfg.separator}, digits=${cfg.digitsCount}`,
    );
    saveStore();
    return res.json(serializeExpressPrefixConfig(cfg, store.catalogContext, store.codeHistory));
  };
  app.patch('/api/v1/admin/coding/prefixes/:idOrPrefix/', updateCodingPrefixHandler);
  app.put('/api/v1/admin/coding/prefixes/:idOrPrefix/', updateCodingPrefixHandler);

  app.delete('/api/v1/admin/coding/prefixes/:idOrPrefix/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'delete' });
    if (!auth) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const cfg = findExpressPrefixConfig(store.prefixConfigs, req.params.idOrPrefix);
    if (!cfg) {
      return res.status(404).json({ detail: 'کدگذاری مورد نظر یافت نشد.' });
    }
    const deps = computeExpressPrefixDependencies(cfg, store.catalogContext, store.codeHistory);
    const safeDetach = ['1', 'true', 'yes'].includes(
      String(req.query.safe_detach || '').trim().toLowerCase(),
    );

    if (deps.totalPropertiesCount > 0 && !safeDetach) {
      return res.status(409).json({
        detail: `این کدگذاری در ${deps.totalPropertiesCount} آگهی ثبت شده استفاده شده است. برای جلوگیری از حذف ناخواسته، ابتدا تایید حذف ایمن با حفظ کد آگهی ها را انتخاب کنید یا کدگذاری را غیرفعال نمایید.`,
        code: 'CODING_IN_USE',
        dependencies: deps,
      });
    }

    store.prefixConfigs = store.prefixConfigs.filter((item) => item.id !== cfg.id);
    recordExpressRoleAudit(
      auth.account.username,
      `حذف کدگذاری ${cfg.prefix}`,
      cfg.title,
      `آگهی های حفظ شده: ${deps.totalPropertiesCount}`,
    );
    saveStore();
    return res.json({
      deleted: true,
      id: cfg.id,
      prefix: cfg.prefix,
      preservedPropertiesCount: deps.totalPropertiesCount,
    });
  });

  app.get('/api/v1/admin/coding/templates/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'coding', { crudAction: 'view' })) return;
    store.codingTemplates = ensureDefaultCodingTemplates(store.codingTemplates, nowIso());
    return res.json(store.codingTemplates.map(serializeExpressCodingTemplate));
  });

  app.post('/api/v1/admin/coding/templates/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'create' });
    if (!auth) return;
    store.codingTemplates = ensureDefaultCodingTemplates(store.codingTemplates, nowIso());
    const body = (req.body || {}) as Record<string, unknown>;
    const name = String(body.name ?? '').trim();
    const description = String(body.description ?? '').trim();
    const prefixSuggestion = String(body.prefix_suggestion ?? body.prefixSuggestion ?? 'OFC')
      .trim()
      .toUpperCase()
      .slice(0, 12);
    const categorySlug = String(body.category_slug ?? body.categorySlug ?? prefixSuggestion)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const titleSuggestion = String(body.title_suggestion ?? body.titleSuggestion ?? '').trim();
    const separator = sanitizeCodingSeparator(String(body.separator ?? '-'));
    const includeYear = Boolean(body.include_year ?? body.includeYear ?? false);
    const suffix = String(body.suffix ?? '').trim().toUpperCase().slice(0, 16);
    const pattern = sanitizeCodingPattern(String(body.pattern ?? ''), { includeYear, suffix });
    const digitsCount = Number(body.digits_count ?? body.digitsCount ?? 4);
    const startSequence = Number(body.start_sequence ?? body.startSequence ?? 1001);
    const isActive = body.is_active !== undefined ? Boolean(body.is_active) : body.isActive !== false;

    if (!Number.isFinite(digitsCount) || digitsCount < 3 || digitsCount > 8) {
      return res.status(400).json({ detail: 'تعداد ارقام قالب باید بین ۳ تا ۸ باشد.' });
    }
    if (!Number.isFinite(startSequence) || startSequence < 1) {
      return res.status(400).json({ detail: 'شماره شروع قالب باید حداقل ۱ باشد.' });
    }

    const dupError = validateExpressTemplateDuplicate(store.codingTemplates, {
      name,
      prefixSuggestion,
      titleSuggestion,
      pattern,
      separator,
      digitsCount: Math.floor(digitsCount),
      includeYear,
      suffix,
    });
    if (dupError) {
      return res.status(400).json({ detail: dupError });
    }

    const ts = nowIso();
    const created: StoredCodingTemplate = {
      id: `tmpl-${crypto.randomUUID().slice(0, 8)}`,
      key: `tmpl_${crypto.randomUUID().slice(0, 8)}`,
      name,
      description,
      prefixSuggestion,
      categorySlug,
      titleSuggestion,
      separator,
      pattern,
      digitsCount: Math.floor(digitsCount),
      startSequence: Math.floor(startSequence),
      suffix,
      includeYear,
      isSystemDefault: false,
      isActive,
      createdAt: ts,
      updatedAt: ts,
    };
    store.codingTemplates.push(created);
    recordExpressRoleAudit(
      auth.account.username,
      `ایجاد قالب کدگذاری ${created.name}`,
      created.prefixSuggestion,
      `pattern=${created.pattern}`,
    );
    saveStore();
    return res.status(201).json(serializeExpressCodingTemplate(created));
  });

  const updateCodingTemplateHandler = (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'edit' });
    if (!auth) return;
    store.codingTemplates = ensureDefaultCodingTemplates(store.codingTemplates, nowIso());
    const tmpl = store.codingTemplates.find(
      (t) => t.id === req.params.templateId || t.key === req.params.templateId,
    );
    if (!tmpl) {
      return res.status(404).json({ detail: 'قالب کدگذاری مورد نظر یافت نشد.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const nextName = body.name !== undefined ? String(body.name).trim() : tmpl.name;
    const nextPrefix =
      body.prefix_suggestion !== undefined || body.prefixSuggestion !== undefined
        ? String(body.prefix_suggestion ?? body.prefixSuggestion ?? '').trim().toUpperCase().slice(0, 12)
        : tmpl.prefixSuggestion;
    const nextTitle =
      body.title_suggestion !== undefined || body.titleSuggestion !== undefined
        ? String(body.title_suggestion ?? body.titleSuggestion ?? '').trim()
        : tmpl.titleSuggestion;
    const nextSep =
      body.separator !== undefined ? sanitizeCodingSeparator(String(body.separator)) : tmpl.separator;
    const nextIncludeYear =
      body.include_year !== undefined || body.includeYear !== undefined
        ? Boolean(body.include_year ?? body.includeYear)
        : tmpl.includeYear;
    const nextSuffix =
      body.suffix !== undefined ? String(body.suffix || '').trim().toUpperCase().slice(0, 16) : tmpl.suffix;
    const nextPattern = sanitizeCodingPattern(
      body.pattern !== undefined ? String(body.pattern) : tmpl.pattern,
      { includeYear: nextIncludeYear, suffix: nextSuffix },
    );
    const nextDigits =
      body.digits_count !== undefined || body.digitsCount !== undefined
        ? Number(body.digits_count ?? body.digitsCount)
        : tmpl.digitsCount;
    const nextStart =
      body.start_sequence !== undefined || body.startSequence !== undefined
        ? Number(body.start_sequence ?? body.startSequence)
        : tmpl.startSequence;

    if (!Number.isFinite(nextDigits) || nextDigits < 3 || nextDigits > 8) {
      return res.status(400).json({ detail: 'تعداد ارقام قالب باید بین ۳ تا ۸ باشد.' });
    }
    if (!Number.isFinite(nextStart) || nextStart < 1) {
      return res.status(400).json({ detail: 'شماره شروع قالب باید حداقل ۱ باشد.' });
    }

    const dupError = validateExpressTemplateDuplicate(
      store.codingTemplates,
      {
        name: nextName,
        prefixSuggestion: nextPrefix,
        titleSuggestion: nextTitle,
        pattern: nextPattern,
        separator: nextSep,
        digitsCount: Math.floor(nextDigits),
        includeYear: nextIncludeYear,
        suffix: nextSuffix,
      },
      tmpl.id,
    );
    if (dupError) {
      return res.status(400).json({ detail: dupError });
    }

    tmpl.name = nextName;
    if (body.description !== undefined) tmpl.description = String(body.description || '').trim();
    tmpl.prefixSuggestion = nextPrefix;
    if (body.category_slug !== undefined || body.categorySlug !== undefined) {
      tmpl.categorySlug = String(body.category_slug ?? body.categorySlug ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '');
    }
    tmpl.titleSuggestion = nextTitle;
    tmpl.separator = nextSep;
    tmpl.pattern = nextPattern;
    tmpl.digitsCount = Math.floor(nextDigits);
    tmpl.startSequence = Math.floor(nextStart);
    tmpl.suffix = nextSuffix;
    tmpl.includeYear = nextIncludeYear;
    if (body.is_active !== undefined || body.isActive !== undefined) {
      tmpl.isActive = Boolean(body.is_active ?? body.isActive);
    }
    tmpl.updatedAt = nowIso();
    recordExpressRoleAudit(
      auth.account.username,
      `ویرایش قالب کدگذاری ${tmpl.name}`,
      tmpl.prefixSuggestion,
      `pattern=${tmpl.pattern}`,
    );
    saveStore();
    return res.json(serializeExpressCodingTemplate(tmpl));
  };
  app.patch('/api/v1/admin/coding/templates/:templateId/', updateCodingTemplateHandler);
  app.put('/api/v1/admin/coding/templates/:templateId/', updateCodingTemplateHandler);

  app.delete('/api/v1/admin/coding/templates/:templateId/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'coding', { crudAction: 'delete' });
    if (!auth) return;
    store.codingTemplates = ensureDefaultCodingTemplates(store.codingTemplates, nowIso());
    const tmpl = store.codingTemplates.find(
      (t) => t.id === req.params.templateId || t.key === req.params.templateId,
    );
    if (!tmpl) {
      return res.status(404).json({ detail: 'قالب کدگذاری مورد نظر یافت نشد.' });
    }
    store.codingTemplates = store.codingTemplates.filter((t) => t.id !== tmpl.id);
    recordExpressRoleAudit(
      auth.account.username,
      `حذف قالب کدگذاری ${tmpl.name}`,
      tmpl.id,
      'حذف قالب توسط مدیر',
    );
    saveStore();
    return res.json({ deleted: true, id: tmpl.id, name: tmpl.name });
  });

  app.post('/api/v1/admin/coding/preview/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['coding', 'properties'], { crudAction: 'view' })) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const code = formatExpressPropertyCode({
      prefix: String(body.prefix || 'OFC'),
      sequenceNumber: Number(body.next_sequence ?? body.nextSequence ?? 1001),
      digitsCount: Number(body.digits_count ?? body.digitsCount ?? 4),
      separator: String(body.separator ?? '-'),
      pattern: String(body.pattern ?? '{PREFIX}{SEP}{SEQ}'),
      suffix: String(body.suffix ?? ''),
      includeYear: Boolean(body.include_year ?? body.includeYear ?? false),
      categorySlug: String(body.category_slug ?? body.category ?? ''),
    });
    return res.json({ code });
  });

  app.get('/api/v1/admin/coding/next-code/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['coding', 'properties'], { crudAction: 'view' })) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    return res.json(
      previewNextExpressPropertyCode(store.prefixConfigs, store.codeHistory, {
        category: String(req.query.category || ''),
        prefix: String(req.query.prefix || ''),
      }),
    );
  });

  app.post('/api/v1/admin/coding/allocate/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, ['coding', 'properties'], { crudAction: 'create' });
    if (!auth) return;
    store.prefixConfigs = ensureDefaultPrefixConfigs(store.prefixConfigs, nowIso());
    const body = (req.body || {}) as Record<string, unknown>;
    const result = allocateExpressPropertyCode(
      store.prefixConfigs,
      store.codeHistory,
      {
        category: String(body.category || ''),
        prefix: String(body.prefix || ''),
        code: String(body.code || ''),
        propertyId: body.propertyId ? String(body.propertyId) : undefined,
        propertyTitle: String(body.propertyTitle || 'ملک جدید'),
        actor: String(body.actor || auth.account.fullName || auth.account.username),
      },
      nowIso(),
    );
    saveStore();
    return res.status(201).json(result.entry);
  });

  app.get('/api/v1/admin/coding/history/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'coding', { crudAction: 'view' })) return;
    const search = String(req.query.search || '').trim().toLowerCase();
    let list = [...store.codeHistory];
    if (search) {
      list = list.filter(
        (h) =>
          h.code.toLowerCase().includes(search) ||
          h.prefix.toLowerCase().includes(search) ||
          h.propertyTitle.toLowerCase().includes(search),
      );
    }
    return res.json(list.slice(0, 200));
  });

  // --- Data Purge & Recycle Bin Management (Dedicated RBAC + Audit Log) ---
  app.get('/api/v1/admin/data-purge/summary/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'view' })) return;
    return res.json(getDataPurgeSummary(store as unknown as DataPurgeExpressStore));
  });

  app.get('/api/v1/admin/data-purge/candidates/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'view' })) return;
    const entityType = typeof req.query.entity_type === 'string' ? req.query.entity_type : typeof req.query.entityType === 'string' ? req.query.entityType : '';
    const search = typeof req.query.search === 'string' ? req.query.search : typeof req.query.q === 'string' ? req.query.q : '';
    const results = listDataPurgeCandidates(store as unknown as DataPurgeExpressStore, { entityType, search });
    return res.json({ count: results.length, results });
  });

  app.get('/api/v1/admin/data-purge/recycle-bin/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'view' })) return;
    const entityType = typeof req.query.entity_type === 'string' ? req.query.entity_type : typeof req.query.entityType === 'string' ? req.query.entityType : '';
    const search = typeof req.query.search === 'string' ? req.query.search : typeof req.query.q === 'string' ? req.query.q : '';
    const deletedBy = typeof req.query.deleted_by === 'string' ? req.query.deleted_by : typeof req.query.deletedBy === 'string' ? req.query.deletedBy : '';
    const results = listDataPurgeRecycleBin(store as unknown as DataPurgeExpressStore, {
      entityType,
      search,
      deletedBy,
    });
    return res.json({ count: results.length, results });
  });

  app.post('/api/v1/admin/data-purge/soft-delete/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'delete' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const targets = normalizePurgeTargetRefs(body.items ?? body.targets);
    if (targets.length === 0) {
      return res.status(400).json({ detail: 'حداقل یک مورد معتبر برای انتقال به سطل بازیافت انتخاب کنید.' });
    }
    const reason = String(body.reason ?? '').trim();
    const out = softDeleteDataPurgeEntities(
      store as unknown as DataPurgeExpressStore,
      { id: auth.account.id, username: auth.account.username, fullName: auth.account.fullName },
      targets,
      reason,
    );
    saveStore();
    return res.json(out);
  });

  app.post('/api/v1/admin/data-purge/restore/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'edit' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const targets = normalizePurgeTargetRefs(body.items ?? body.targets);
    if (targets.length === 0) {
      return res.status(400).json({ detail: 'حداقل یک مورد معتبر برای بازگرداندن انتخاب کنید.' });
    }
    const out = restoreDataPurgeEntities(
      store as unknown as DataPurgeExpressStore,
      { id: auth.account.id, username: auth.account.username, fullName: auth.account.fullName },
      targets,
    );
    saveStore();
    if (out.restored.length === 0 && out.errors.length > 0) {
      const hasConflict = out.errors.some((e) => e.code === 'UNIQUE_CONFLICT');
      return res.status(hasConflict ? 409 : 400).json({
        detail: out.errors[0].detail,
        ...out,
      });
    }
    return res.json(out);
  });

  app.post('/api/v1/admin/data-purge/dependencies/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'view' })) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const targets = normalizePurgeTargetRefs(
      body.items ?? body.targets ?? (body.entityType || body.entity_type ? [body] : []),
    );
    if (targets.length === 0) {
      return res.status(400).json({ detail: 'شناسه و نوع رکورد برای تحلیل وابستگی الزامی است.' });
    }
    const results = targets
      .map((t) =>
        analyzeDataPurgeDependencies(
          store as unknown as DataPurgeExpressStore,
          t.entityType,
          t.entityId,
        ),
      )
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return res.json({ results });
  });

  app.post('/api/v1/admin/data-purge/permanent-delete/', (req: Request, res: Response) => {
    const auth = authorizeExpressAdmin(req, res, 'data_purge', {
      crudAction: 'delete',
      adminAction: 'permanent_purge_data',
    });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const targets = normalizePurgeTargetRefs(body.items ?? body.targets);
    if (targets.length === 0) {
      return res.status(400).json({ detail: 'حداقل یک مورد معتبر برای حذف دائمی انتخاب کنید.' });
    }
    const out = permanentlyDeleteDataPurgeEntities(
      store as unknown as DataPurgeExpressStore,
      { id: auth.account.id, username: auth.account.username, fullName: auth.account.fullName },
      targets,
      {
        secondaryConfirmed: Boolean(body.secondaryConfirmed ?? body.secondary_confirmed),
        confirmationPhrase: String(body.confirmationPhrase ?? body.confirmation_phrase ?? ''),
        reason: String(body.reason ?? ''),
        deletePhysicalFile: removeLocalFileIfOwned,
      },
    );
    saveStore();
    return res.status(out.statusCode).json(out);
  });

  app.get('/api/v1/admin/data-purge/audit-logs/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'data_purge', { crudAction: 'view' })) return;
    const entityType = String(req.query.entity_type ?? req.query.entityType ?? '').trim();
    const actionType = String(req.query.action_type ?? req.query.actionType ?? '').trim();
    const actor = String(req.query.actor ?? '').trim().toLowerCase();
    let logs = [...store.dataPurgeAuditLogs];
    if (entityType && entityType !== 'all') {
      logs = logs.filter((l) => l.entityType === entityType);
    }
    if (actionType && actionType !== 'all') {
      logs = logs.filter((l) => l.actionType === actionType);
    }
    if (actor) {
      logs = logs.filter(
        (l) =>
          l.actorUsername.toLowerCase().includes(actor) ||
          l.actorLabel.toLowerCase().includes(actor),
      );
    }
    return res.json({ count: logs.length, results: logs.slice(0, 200) });
  });

  registerSmsIrAndCustomerAuthRoutes({
    app,
    getState: () => store.smsIrState,
    getJwtSecret: getExpressJwtSecret,
    saveStore,
    authorizeAdmin: (req, res, requiredPermission) => authorizeExpressAdmin(req, res, requiredPermission),
    pushLoginEvent: (entry) => {
      store.userLoginEvents.unshift(entry);
      if (store.userLoginEvents.length > 500) store.userLoginEvents.length = 500;
    },
    maskIp: maskIpServer,
  });

  registerSiteContentRoutes({
    app,
    getState: () => store.siteContent,
    saveStore,
    authorizeAdmin: (req, res, requiredPermission) => authorizeExpressAdmin(req, res, requiredPermission),
  });

  const logCleanupCtx = {
    getStore: () => store as unknown as LogCleanupStoreRef,
    saveStore,
    authorizeAdmin: (
      req: Request,
      res: Response,
      requiredPermissions: string | string[],
      options?: { crudAction?: 'view' | 'create' | 'edit' | 'delete' | false },
    ) => authorizeExpressAdmin(req, res, requiredPermissions as AdminPermissionKey | AdminPermissionKey[], options),
  };
  registerExpressLogCleanupRoutes(app, logCleanupCtx);
  const logCleanupScheduler = createLogCleanupScheduler(logCleanupCtx);

  // --- SEO 301 Redirects for Duplicate/Alias URLs (active in both dev & prod) ---
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/assets/') || req.path.includes('.')) {
      return next();
    }
    const resolved = resolveRouteSeo(
      req.path,
      store.catalogContext,
      store.seoSettings,
      store.siteSettings,
      resolveExpressPublicSiteUrl(req),
    );
    if (resolved.redirectTo) {
      return res.redirect(301, resolved.redirectTo);
    }
    return next();
  });

  // --- Frontend Serving: Vite Middleware in Dev, Static Dist + SSR SEO Injection in Production ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const indexHtmlPath = path.join(DIST_DIR, 'index.html');
    const baseIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';
    app.use(express.static(DIST_DIR, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ detail: 'مسیر API یافت نشد.' });
      }
      const baseUrl = resolveExpressPublicSiteUrl(req);
      const resolution = resolveRouteSeo(
        req.path,
        store.catalogContext,
        store.seoSettings,
        store.siteSettings,
        baseUrl,
      );
      if (resolution.redirectTo) {
        return res.redirect(301, resolution.redirectTo);
      }
      if (!baseIndexHtml) {
        return res.status(resolution.statusCode).sendFile(indexHtmlPath);
      }
      const rendered = injectSeoIntoHtml(baseIndexHtml, resolution, store.seoSettings, baseUrl);
      return res
        .status(resolution.statusCode)
        .type('text/html; charset=utf-8')
        .send(rendered);
    });
  }

  botPollingManager.start();
  logCleanupScheduler.start();
  const stopHandler = () => {
    botPollingManager.stop();
    logCleanupScheduler.stop();
    process.exit(0);
  };
  process.once('SIGINT', stopHandler);
  process.once('SIGTERM', stopHandler);

  app.listen(PORT, HOST, () => {
    console.log(`Kashaneh server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Kashaneh server:', err);
  process.exit(1);
});
