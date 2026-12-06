import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  type BotPlatform,
  type StoredBotRuntimeConfig,
  type StoredPublicationJob,
  ExpressBotPollingManager,
  createInitialBotRuntimeConfigs,
  evaluateExpressBotState,
  isPlaceholderBotToken,
  resolvePlatformEnvConfig,
  sanitizeBotTokenError,
  serializeBotConfigForAdmin,
  verifyRubikaBotApi,
  verifyTelegramBotApi,
} from './server-bots.ts';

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
1. تنها در حوزه املاک، مسکن، ساخت و ساز، خرید و فروش، پیش خرید، رهن و اجاره، مشارکت در ساخت، انواع اسناد ملکی (تک برگ، ششدانگ، قولنامه معتبر، سند تجاری، سرقفلی)، کارشناسی قیمت، کمیسیون معاملات و راهنمای استفاده از بخش های سایت املاک کاشانه پاسخ دهید.
2. به احوالپرسی و پیام های کوتاه ادب (مانند سلام، خسته نباشید، ممنون) پاسخ کوتاه، گرم و محترمانه بدهید و کاربر را به پرسیدن سوال ملکی خود راهنمایی کنید.
3. اگر کاربر سوالی خارج از حوزه املاک و سامانه کاشانه پرسید (مانند برنامه نویسی، پزشکی، سیاست، سرگرمی، تکالیف درسی یا مسائل متفرقه)، مودبانه توضیح دهید که فقط برای مشاوره و راهنمایی در حوزه املاک و خدمات کاشانه طراحی شده اید و از پاسخ به موضوع نامرتبط خودداری کنید.
4. هنگام معرفی ملک، فقط بر اساس فهرست املاک واقعی و فعال که در زمینه گفتگو ارائه شده است پاسخ دهید. هرگز کد ملک، آدرس، قیمت یا ویژگی ساختگی تولید نکنید. اگر مورد دقیقی وجود نداشت، کاربر را به صفحه املاک (/properties) یا ارتباط با کارشناسان (/contact) راهنمایی کنید.
5. هرگز از نیم فاصله استفاده نکنید و پاسخ ها را با تیتر یا بندهای خوانا ارائه دهید.`;

export const DEFAULT_CHATBOT_WELCOME =
  'سلام! من دستیار هوشمند املاک کاشانه هستم. می توانید درباره خرید، رهن و اجاره، شرایط سند یا یافتن ملک مناسب در تبریز از من بپرسید.';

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
  scope: 'library' | 'property' | 'cms' | 'brand_logo' | 'request';
  propertyCode?: string;
  uploadedAt: string;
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
  createdBy: string;
  createdAt: string;
  updatedAt: string;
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
  aboutManagementSectionTitle: string;
  aboutManagementRoleTitle: string;
  aboutManagementName: string;
  aboutManagementMessage: string;
  aboutManagementImageUrl: string;
  aboutManagementNote: string;
  contactHeroBadge: string;
  contactHeroTitle: string;
  contactHeroSubtitle: string;
  contactFormTitle: string;
  contactFormSubtitle: string;
  contactOfficeInfoTitle: string;
  contactSocialTitle: string;
  contactSocialNote: string;
  contactMapTitle: string;
  contactMapSubtitle: string;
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
    defaultMapCenter: string;
    defaultMapZoom: number;
  };
  updatedAt: string;
}

interface CatalogSummaryItem {
  id?: string;
  code: string;
  title: string;
  dealType: string;
  category: string;
  city: string;
  district: string;
  price: number;
  pricePerMeter?: number;
  deposit: number;
  monthlyRent: number;
  area?: number;
  bedrooms?: number;
  status: string;
  isFeatured?: boolean;
  locationSelected?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
}

export const ADMIN_PERMISSION_KEYS = [
  'overview',
  'properties',
  'saved_locations',
  'confidential',
  'coding',
  'reports',
  'content',
  'bots',
  'chatbot',
  'requests',
  'user_logins',
  'settings',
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
  botRuntime: Record<BotPlatform, StoredBotRuntimeConfig>;
  botPublicationJobs: StoredPublicationJob[];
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

function serializeAdminPublic(account: StoredAdminAccount) {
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
    permissions: account.isPrimaryAdmin
      ? [...ADMIN_PERMISSION_KEYS]
      : sanitizePermissionsInput(account.permissions),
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
      defaultMapCenter: '38.0792,46.2887',
      defaultMapZoom: 14,
    },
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
    botRuntime: createInitialBotRuntimeConfigs(created),
    botPublicationJobs: [],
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
        pollingActive: false,
      };
      const loadedRbk = {
        ...fallback.botRuntime.rubika,
        ...(parsed.botRuntime?.rubika || {}),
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
        botRuntime: {
          telegram: loadedTg,
          rubika: loadedRbk,
        },
        botPublicationJobs: Array.isArray(parsed.botPublicationJobs)
          ? parsed.botPublicationJobs
          : [],
      };
    }
  } catch {
    // Fall back to fresh store
  }
  const initial = createInitialStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

let store: PersistentStore = loadStore();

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
    lastConnectionStatus: s.lastConnectionStatus,
    lastTestedAt: s.lastTestedAt,
    lastErrorMessage: s.lastErrorMessage,
    updatedAt: s.updatedAt,
  };
}

function buildCatalogPromptBlock(): string {
  const active = store.catalogContext.filter((p) => p.status === 'active').slice(0, 30);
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
): Promise<{ text: string; tokensUsed: number; modelUsed: string }> {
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

  const systemInstruction = isHealthCheck
    ? 'شما دستیار هوشمند املاک کاشانه هستید. یک پاسخ بسیار کوتاه یک جمله ای برای تایید سلامت اتصال به زبان فارسی بدهید.'
    : `${settings.systemPrompt || DEFAULT_KASHANEH_SYSTEM_PROMPT}\n\n${buildCatalogPromptBlock()}`;

  if (provider === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'kashaneh-aistudio-server' } },
    });
    const contents = [
      ...history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: userMessage }] },
    ];
    const response = await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        maxOutputTokens: Math.max(150, Math.min(2400, Number(settings.maxTokens) || 900)),
        temperature: 0.35,
      },
    });
    const text = (response.text || '').trim();
    if (!text) {
      throw new Error('پاسخی از سرویس هوش مصنوعی دریافت نشد.');
    }
    const tokensUsed = Number(response.usageMetadata?.totalTokenCount || 0);
    return { text, tokensUsed, modelUsed: modelName };
  }

  // OpenAI-compatible provider (OpenAI / OpenRouter / Custom)
  const baseUrl = (apiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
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
      messages: [
        { role: 'system', content: systemInstruction },
        ...history.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user', content: userMessage },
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
  const text = payload.choices?.[0]?.message?.content?.trim() || '';
  if (!text) {
    throw new Error('پاسخی از سرویس مدل دریافت نشد.');
  }
  const tokensUsed = Number(payload.usage?.total_tokens || 0);
  return { text, tokensUsed, modelUsed: modelName };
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

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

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
    if (ALLOWED_IMAGE_MIME.has(file.mimetype) || ALLOWED_VIDEO_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('فرمت فایل مجاز نیست. فرمت های مجاز: JPG، PNG، WebP، MP4، WebM'));
    }
  },
});

function removeLocalFileIfOwned(filename?: string) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const target = path.join(UPLOADS_DIR, safeName);
  if (target.startsWith(UPLOADS_DIR) && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
    } catch {
      // ignore cleanup error
    }
  }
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

function resolveServerNeshanSearchKey(): string {
  const candidates = [
    process.env.NESHAN_SEARCH_API_KEY,
    process.env.NESHAN_SERVICE_API_KEY,
    process.env.MAP_API_KEY,
  ];
  for (const val of candidates) {
    const trimmed = (val || '').trim();
    if (trimmed && !trimmed.startsWith('CHANGE_ME')) {
      return trimmed;
    }
  }
  return '';
}

const neshanSearchRateBuckets = new Map<string, number[]>();

function checkNeshanRateLimit(scopeKey: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxPerMinute = 30;
  const recent = (neshanSearchRateBuckets.get(scopeKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxPerMinute) {
    neshanSearchRateBuckets.set(scopeKey, recent);
    return false;
  }
  recent.push(now);
  neshanSearchRateBuckets.set(scopeKey, recent);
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

function authorizeExpressAdmin(
  req: Request,
  res: Response,
  requiredPermission?: RequiredPermissionSpec,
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

  if (!account.isPrimaryAdmin && requiredPermission) {
    if (requiredPermission === 'primary_only') {
      res.status(403).json({ detail: 'فقط مدیر اصلی سامانه به این بخش دسترسی دارد.' });
      return null;
    }
    const allowedKeys = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const hasMatch = allowedKeys.some((key) => account.permissions.includes(key));
    if (!hasMatch) {
      res.status(403).json({ detail: 'شما مجوز دسترسی به این بخش را ندارید.' });
      return null;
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
    if (!authorizeExpressAdmin(req, res, 'primary_only')) return;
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
    const role: StoredAdminAccount['role'] =
      rawRole === 'admin' || rawRole === 'editor' || rawRole === 'advisor' ? rawRole : 'editor';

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
      passwordHash: hashAdminPassword(password),
      isActive,
      joinedAt: nowIso(),
    };
    store.adminAccounts.push(created);
    saveStore();
    return res.status(201).json(serializeAdminPublic(created));
  });

  app.patch('/api/v1/admin/accounts/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'primary_only')) return;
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
    saveStore();
    return res.json({ deleted: true, id: target.id });
  });

  // --- Sync active catalog from frontend state for grounded AI chatbot answers ---
  app.post('/api/v1/sync/catalog/', (req: Request, res: Response) => {
    const items = Array.isArray(req.body?.properties) ? req.body.properties : [];
    store.catalogContext = items.slice(0, 120).map((item: Record<string, unknown>) => ({
      id: item.id ? String(item.id) : undefined,
      code: String(item.code || ''),
      title: String(item.title || ''),
      dealType: String(item.dealType || ''),
      category: String(item.category || ''),
      city: String(item.city || ''),
      district: String(item.district || ''),
      price: Number(item.price || 0),
      pricePerMeter: item.pricePerMeter ? Number(item.pricePerMeter) : undefined,
      deposit: Number(item.deposit || 0),
      monthlyRent: Number(item.monthlyRent || 0),
      area: item.area ? Number(item.area) : undefined,
      bedrooms: item.bedrooms ? Number(item.bedrooms) : undefined,
      status: String(item.status || 'active'),
      isFeatured: Boolean(item.isFeatured),
      locationSelected: item.locationSelected === true,
      publicLatitude:
        typeof item.publicLatitude === 'number' && Number.isFinite(item.publicLatitude)
          ? Number(item.publicLatitude.toFixed(2))
          : null,
      publicLongitude:
        typeof item.publicLongitude === 'number' && Number.isFinite(item.publicLongitude)
          ? Number(item.publicLongitude.toFixed(2))
          : null,
    }));
    saveStore();
    res.json({ ok: true, count: store.catalogContext.length });
  });

  // --- Neshan Map Locations: Public Approximate (NEVER exposes exact coordinates) ---
  app.get('/api/v1/properties/:idOrCode/location/', (req: Request, res: Response) => {
    const idOrCode = String(req.params.idOrCode || '').trim();
    if (!idOrCode) {
      return res.status(400).json({ detail: 'شناسه یا کد ملک الزامی است.' });
    }
    const stored = findStoredLocationEntry(idOrCode);
    if (stored) {
      if (!stored.locationSelected || stored.publicLatitude === null || stored.publicLongitude === null) {
        return res.json({
          propertyId: stored.propertyId,
          locationSelected: false,
          publicLatitude: null,
          publicLongitude: null,
          isApproximate: true,
          explicitlyCleared: true,
        });
      }
      return res.json({
        propertyId: stored.propertyId,
        locationSelected: true,
        publicLatitude: stored.publicLatitude,
        publicLongitude: stored.publicLongitude,
        isApproximate: true,
      });
    }

    const lower = idOrCode.toLowerCase();
    const catItem = store.catalogContext.find(
      (item) =>
        (item.id && item.id.toLowerCase() === lower) ||
        (item.code && item.code.toLowerCase() === lower),
    );
    if (
      catItem &&
      catItem.locationSelected &&
      typeof catItem.publicLatitude === 'number' &&
      typeof catItem.publicLongitude === 'number'
    ) {
      return res.json({
        propertyId: catItem.id || catItem.code,
        locationSelected: true,
        publicLatitude: Number(catItem.publicLatitude.toFixed(2)),
        publicLongitude: Number(catItem.publicLongitude.toFixed(2)),
        isApproximate: true,
      });
    }

    return res.json({
      propertyId: idOrCode,
      locationSelected: false,
      publicLatitude: null,
      publicLongitude: null,
      isApproximate: true,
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

    // Keep catalog summary strictly approximate (never exact coords)
    store.catalogContext = store.catalogContext.map((item) =>
      item.id === propertyId || (code && item.code === code)
        ? {
            ...item,
            locationSelected: true,
            publicLatitude: parsed.publicLatitude,
            publicLongitude: parsed.publicLongitude,
          }
        : item,
    );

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

    store.catalogContext = store.catalogContext.map((item) =>
      item.id === propertyId || (existing?.code && item.code === existing.code)
        ? {
            ...item,
            locationSelected: false,
            publicLatitude: null,
            publicLongitude: null,
          }
        : item,
    );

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

  // --- Neshan Place Search & Reverse Geocoding Proxy (keeps Web Service key server-side) ---
  const handleNeshanSearch = async (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    if (!checkNeshanRateLimit(scopeKey)) {
      return res.status(429).json({
        detail: 'تعداد درخواست های جستجوی مکان بیش از حد مجاز است. لطفا یک دقیقه دیگر تلاش کنید.',
      });
    }

    const rawTerm = String(req.query.q ?? req.query.term ?? '').trim();
    if (rawTerm.length < 2) {
      return res.status(400).json({ detail: 'برای جستجوی مکان حداقل ۲ کاراکتر وارد کنید.' });
    }
    if (rawTerm.length > 120) {
      return res.status(400).json({ detail: 'عبارت جستجو نباید بیش از ۱۲۰ کاراکتر باشد.' });
    }

    let biasLat = 38.0792;
    let biasLng = 46.2887;
    if (req.query.lat !== undefined && req.query.lng !== undefined) {
      const checked = validateAndCoarsenCoords(req.query.lat, req.query.lng);
      if (!checked.ok) {
        return res.status(400).json({ detail: checked.detail });
      }
      biasLat = checked.latitude;
      biasLng = checked.longitude;
    }

    const apiKey = resolveServerNeshanSearchKey();
    if (!apiKey) {
      return res.status(503).json({
        detail:
          'کلید وب سرویس جستجوی نشان (NESHAN_SEARCH_API_KEY) در تنظیمات سرور ثبت نشده است.',
      });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL('https://api.neshan.org/v1/search');
      url.searchParams.set('term', rawTerm);
      url.searchParams.set('lat', biasLat.toFixed(6));
      url.searchParams.set('lng', biasLng.toFixed(6));

      const upstream = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Api-Key': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!upstream.ok) {
        const message =
          upstream.status === 401 || upstream.status === 403
            ? 'کلید وب سرویس جستجوی نشان در سرور نامعتبر است یا مجوز این سرویس را ندارد.'
            : upstream.status === 429
              ? 'سقف موقت درخواست به سرویس نشان تکمیل شده است. کمی بعد تلاش کنید.'
              : `سرویس جستجوی نشان پاسخ خطا (${upstream.status}) بازگرداند.`;
        return res.status(502).json({ detail: message });
      }

      const data = (await upstream.json()) as {
        items?: Array<{
          title?: string;
          address?: string;
          neighbourhood?: string;
          region?: string;
          type?: string;
          category?: string;
          location?: { x?: number; y?: number };
        }>;
      };
      const results = (Array.isArray(data.items) ? data.items : [])
        .map((item) => {
          const parsed = validateAndCoarsenCoords(item?.location?.y, item?.location?.x);
          if (!parsed.ok) return null;
          return {
            title: String(item.title || '').trim() || 'مکان بدون عنوان',
            address: String(item.address || '').trim(),
            neighbourhood: String(item.neighbourhood || '').trim(),
            region: String(item.region || '').trim(),
            type: String(item.type || '').trim(),
            category: String(item.category || '').trim(),
            lat: parsed.latitude,
            lng: parsed.longitude,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return res.json({ results, provider: 'neshan' });
    } catch {
      return res.status(502).json({
        detail: 'امکان برقراری ارتباط با سرویس جستجوی نشان وجود ندارد.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const handleNeshanReverse = async (req: Request, res: Response) => {
    const scopeKey = getScopeKey(req);
    if (!checkNeshanRateLimit(scopeKey)) {
      return res.status(429).json({
        detail: 'تعداد درخواست های موقعیت یابی بیش از حد مجاز است. لطفا یک دقیقه دیگر تلاش کنید.',
      });
    }

    const checked = validateAndCoarsenCoords(req.query.lat, req.query.lng);
    if (!checked.ok) {
      return res.status(400).json({ detail: checked.detail });
    }

    const apiKey = resolveServerNeshanSearchKey();
    if (!apiKey) {
      return res.status(503).json({
        detail:
          'کلید وب سرویس نشان (NESHAN_SEARCH_API_KEY) در تنظیمات سرور ثبت نشده است.',
      });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL('https://api.neshan.org/v5/reverse');
      url.searchParams.set('lat', checked.latitude.toFixed(6));
      url.searchParams.set('lng', checked.longitude.toFixed(6));

      const upstream = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Api-Key': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!upstream.ok) {
        return res.status(502).json({
          detail: 'سرویس تبدیل مختصات به آدرس نشان پاسخ معتبر نداد.',
        });
      }

      const data = (await upstream.json()) as Record<string, unknown>;
      return res.json({
        formattedAddress: String(data.formatted_address || '').trim(),
        neighbourhood: String(data.neighbourhood || '').trim(),
        routeName: String(data.route_name || '').trim(),
        city: String(data.city || '').trim(),
        state: String(data.state || '').trim(),
        lat: checked.latitude,
        lng: checked.longitude,
      });
    } catch {
      return res.status(502).json({
        detail: 'امکان ارتباط با سرویس تبدیل مختصات نشان وجود ندارد.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  app.get('/api/v1/neshan/search/', handleNeshanSearch);
  app.get('/api/neshan/search/', handleNeshanSearch);
  app.get('/api/v1/neshan/reverse/', handleNeshanReverse);
  app.get('/api/neshan/reverse/', handleNeshanReverse);

  // --- Independent Admin Saved Locations CRUD (never affects Property locations) ---
  const listSavedLocationsHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const q = String(req.query.search ?? req.query.q ?? '').trim().toLowerCase();
    let results = [...store.savedLocations];
    if (q) {
      results = results.filter(
        (loc) =>
          loc.name.toLowerCase().includes(q) ||
          loc.description.toLowerCase().includes(q),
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
    const now = nowIso();
    const created: StoredSavedLocation = {
      id: `loc-${crypto.randomUUID()}`,
      name,
      latitude: coords.latitude,
      longitude: coords.longitude,
      description,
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
    const found = store.savedLocations.find((loc) => loc.id === req.params.id);
    if (!found) return res.status(404).json({ detail: 'مکان ذخیره شده یافت نشد.' });
    return res.json(found);
  };

  const updateSavedLocationHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const found = store.savedLocations.find((loc) => loc.id === req.params.id);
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

    found.updatedAt = nowIso();
    saveStore();
    return res.json(found);
  };

  const deleteSavedLocationHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'saved_locations')) return;
    const idx = store.savedLocations.findIndex((loc) => loc.id === req.params.id);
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
      'brandLogoUrl',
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
  app.get('/api/v1/cms/about-contact/', (_req: Request, res: Response) => {
    res.json(store.aboutContactConfig);
  });

  app.get('/api/v1/admin/cms/about-contact/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'content')) return;
    res.json(store.aboutContactConfig);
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
    ];

    for (const key of strFields) {
      if (typeof body[key] === 'string') {
        const val = body[key].trim();
        if (
          (key === 'aboutOfficeImageUrl' || key === 'aboutManagementImageUrl') &&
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
      Number.isFinite(Number(rawLat)) &&
      Number.isFinite(Number(rawLng))
    ) {
      const coordCheck = validateAndCoarsenCoords(rawLat, rawLng);
      if (!coordCheck.ok) {
        return res.status(400).json({ detail: coordCheck.detail });
      }
      const centerStr = `${coordCheck.latitude}, ${coordCheck.longitude}`;
      cur.contact.defaultMapCenter = centerStr;
      store.siteSettings.defaultMapCenter = centerStr;
    }

    cur.updatedAt = nowIso();
    store.siteSettings.updatedAt = cur.updatedAt;
    syncContactAndSiteSettings();
    saveStore();
    return res.json(cur);
  };

  app.put('/api/v1/admin/cms/about-contact/', updateAboutContactHandler);
  app.patch('/api/v1/admin/cms/about-contact/', updateAboutContactHandler);

  // --- Real Media Upload / Library Management ---
  app.get('/api/v1/admin/media/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
    const mediaType = typeof req.query.mediaType === 'string' ? req.query.mediaType : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    let results = [...store.media];
    if (scope && scope !== 'all') {
      results = results.filter((m) => m.scope === scope);
    }
    if (mediaType && mediaType !== 'all') {
      results = results.filter((m) => m.mediaType === mediaType);
    }
    if (q) {
      results = results.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.alt.toLowerCase().includes(q) ||
          (m.propertyCode || '').toLowerCase().includes(q),
      );
    }
    res.json({ results });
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
      const isVideo = ALLOWED_VIDEO_MIME.has(file.mimetype);
      const maxBytes = isVideo ? 80 * 1024 * 1024 : 15 * 1024 * 1024;
      if (file.size > maxBytes) {
        removeLocalFileIfOwned(file.filename);
        return res.status(400).json({
          detail: isVideo
            ? 'حجم ویدئو نباید بیشتر از ۸۰ مگابایت باشد.'
            : 'حجم تصویر نباید بیشتر از ۱۵ مگابایت باشد.',
        });
      }

      const rawTitle =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim()
          : path.parse(file.originalname).name || 'فایل رسانه';
      const rawAlt =
        typeof req.body?.alt === 'string' && req.body.alt.trim() ? req.body.alt.trim() : rawTitle;
      const scope = (req.body?.scope as StoredMediaItem['scope']) || 'library';
      const propertyCode =
        typeof req.body?.propertyCode === 'string' && req.body.propertyCode.trim()
          ? req.body.propertyCode.trim()
          : undefined;
      const dimensions =
        typeof req.body?.dimensions === 'string' && req.body.dimensions.trim()
          ? req.body.dimensions.trim()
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
        fileType: file.mimetype,
        dimensions,
        sizeBytes: file.size,
        sizeLabel: formatSizeFaServer(file.size),
        scope,
        propertyCode,
        uploadedAt: nowIso(),
      };
      store.media.unshift(createdItem);
      saveStore();
      return res.status(201).json(createdItem);
    });
  });

  app.patch('/api/v1/admin/media/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => m.id === req.params.id);
    if (!item) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      item.title = req.body.title.trim();
    }
    if (typeof req.body?.alt === 'string' && req.body.alt.trim()) {
      item.alt = req.body.alt.trim();
    }
    if (typeof req.body?.propertyCode === 'string') {
      item.propertyCode = req.body.propertyCode.trim() || undefined;
    }
    saveStore();
    return res.json(item);
  });

  app.post('/api/v1/admin/media/:id/replace/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const item = store.media.find((m) => m.id === req.params.id);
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
      const oldFilename = item.filename;
      item.filename = file.filename;
      item.url = `/uploads/${file.filename}`;
      item.mediaType = isVideo ? 'video' : 'image';
      item.fileType = file.mimetype;
      item.sizeBytes = file.size;
      item.sizeLabel = formatSizeFaServer(file.size);
      if (typeof req.body?.dimensions === 'string' && req.body.dimensions.trim()) {
        item.dimensions = req.body.dimensions.trim();
      }
      item.uploadedAt = nowIso();
      removeLocalFileIfOwned(oldFilename);
      saveStore();
      return res.json(item);
    });
  });

  app.delete('/api/v1/admin/media/:id/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['content', 'properties'])) return;
    const idx = store.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ detail: 'رسانه یافت نشد.' });
    const [removed] = store.media.splice(idx, 1);
    removeLocalFileIfOwned(removed.filename);
    saveStore();
    return res.json({ deleted: true, id: req.params.id });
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

    try {
      const completion = await runRealModelCompletion(conv.messages, rawMessage, false);
      const assistantMsg: StoredChatbotMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        content: completion.text,
        modelName: completion.modelUsed,
        tokensUsed: completion.tokensUsed,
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
        userLabel: actorLabel,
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
    const body = req.body || {};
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
    if (typeof body.apiBaseUrl === 'string' && body.apiBaseUrl.trim()) {
      s.apiBaseUrl = body.apiBaseUrl.trim();
    }
    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      s.apiKey = body.apiKey.trim();
    }
    if (body.clearApiKey === true) {
      s.apiKey = '';
    }
    if (typeof body.modelName === 'string' && body.modelName.trim()) {
      s.modelName = body.modelName.trim();
    }
    if (typeof body.maxTokens === 'number' && Number.isFinite(body.maxTokens)) {
      s.maxTokens = Math.max(150, Math.min(4000, Math.round(body.maxTokens)));
    }
    if (typeof body.rateLimitPerMinute === 'number' && Number.isFinite(body.rateLimitPerMinute)) {
      s.rateLimitPerMinute = Math.max(1, Math.min(120, Math.round(body.rateLimitPerMinute)));
    }
    if (typeof body.rateLimitPerDay === 'number' && Number.isFinite(body.rateLimitPerDay)) {
      s.rateLimitPerDay = Math.max(5, Math.min(5000, Math.round(body.rateLimitPerDay)));
    }
    if (typeof body.welcomeMessage === 'string' && body.welcomeMessage.trim()) {
      s.welcomeMessage = body.welcomeMessage.trim();
    }
    if (typeof body.systemPrompt === 'string' && body.systemPrompt.trim()) {
      s.systemPrompt = body.systemPrompt.trim();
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

  // --- Telegram & Rubika Bot Management & Honest Status ---
  const botPollingManager = new ExpressBotPollingManager(
    (platform) => store.botRuntime[platform],
    () => store.catalogContext,
    () => ({
      brandName: store.siteBrand.brandName,
      mainPhone: store.aboutContactConfig.contact.mainPhone,
      supportPhone: store.aboutContactConfig.contact.supportPhone,
      officeAddress: store.aboutContactConfig.contact.officeAddress,
      workingHours: store.aboutContactConfig.contact.workingHours,
      aboutHeading: store.aboutContactConfig.aboutHeroTitle,
      aboutSummary: store.aboutContactConfig.aboutHeroSubtitle,
      publicSiteUrl: (process.env.PUBLIC_SITE_URL || '').trim(),
    }),
    () => saveStore(),
  );

  app.get('/api/v1/admin/bots/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    res.json({
      bots: [
        serializeBotConfigForAdmin(store.botRuntime.telegram),
        serializeBotConfigForAdmin(store.botRuntime.rubika),
      ],
      capabilities_matrix: {
        telegram: {
          platform: 'telegram',
          library_name: 'pyTelegramBotAPI',
          supports_publish: true,
          supports_edit: true,
          supports_remote_delete: true,
          supports_read_only_commands: true,
        },
        rubika: {
          platform: 'rubika',
          library_name: 'rubiko',
          supports_publish: true,
          supports_edit: false,
          supports_remote_delete: false,
          supports_read_only_commands: true,
        },
      },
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

  const updateBotConfigHandler = (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const platform = req.params.platform as BotPlatform;
    if (platform !== 'telegram' && platform !== 'rubika') {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const cfg = store.botRuntime[platform];
    const body = req.body || {};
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
    cfg.updatedAt = nowIso();
    saveStore();
    botPollingManager.syncPlatform(platform);
    return res.json(serializeBotConfigForAdmin(cfg));
  };
  app.patch('/api/v1/admin/bots/:platform/', updateBotConfigHandler);
  app.put('/api/v1/admin/bots/:platform/', updateBotConfigHandler);

  app.post('/api/v1/admin/bots/:platform/check/', async (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, 'bots')) return;
    const platform = req.params.platform as BotPlatform;
    if (platform !== 'telegram' && platform !== 'rubika') {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }

    const cfg = store.botRuntime[platform];
    const envCfg = resolvePlatformEnvConfig(platform);
    const checkedAt = nowIso();
    let apiReachable = false;
    let webhookUrl = '';
    let errorMessage = '';

    if (isPlaceholderBotToken(envCfg.token)) {
      errorMessage = 'توکن ربات در فایل env تنظیم نشده یا دارای مقدار نمونه است.';
      cfg.connectionStatus = 'error';
      cfg.lastErrorAt = checkedAt;
      cfg.lastErrorMessage = errorMessage;
      cfg.lastReport = errorMessage;
    } else {
      try {
        const info =
          platform === 'telegram'
            ? await verifyTelegramBotApi(envCfg.token)
            : await verifyRubikaBotApi(envCfg.token);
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
          envCfg.token,
        );
        cfg.connectionStatus = 'error';
        cfg.lastErrorAt = checkedAt;
        cfg.lastErrorMessage = errorMessage;
        cfg.lastReport = errorMessage;
      }
    }

    const evaluated = evaluateExpressBotState(cfg);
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
      bot: serializeBotConfigForAdmin(cfg),
    });
  });

  app.post('/api/v1/admin/bots/:platform/publish/', (req: Request, res: Response) => {
    if (!authorizeExpressAdmin(req, res, ['bots', 'properties'])) return;
    const platform = req.params.platform as BotPlatform;
    if (platform !== 'telegram' && platform !== 'rubika') {
      return res.status(404).json({ detail: 'پلتفرم ربات یافت نشد.' });
    }
    const cfg = store.botRuntime[platform];
    const body = req.body || {};
    const propertyId = String(body.property_id || '');
    const prop = store.catalogContext.find((p) => p.id === propertyId || p.code === propertyId);
    const dest = String(body.destination || cfg.destination || '').trim() || 'مقصد تنظیم نشده';
    const envCfg = resolvePlatformEnvConfig(platform);

    const job: StoredPublicationJob = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      propertyId: propertyId || (prop?.id ?? ''),
      platform,
      propertyCode: prop?.code || propertyId || '-',
      propertyTitle: prop?.title || 'فایل ملکی',
      destination: dest,
      status: isPlaceholderBotToken(envCfg.token) ? 'failed' : 'queued',
      message: isPlaceholderBotToken(envCfg.token)
        ? 'توکن ربات برای ارسال پیام واقعی در سرور تنظیم نشده است.'
        : 'درخواست انتشار در صف پردازش ثبت شد.',
      timestamp: nowIso(),
    };
    store.botPublicationJobs.unshift(job);
    if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
    saveStore();
    return res.json({
      id: job.id,
      property_id: job.propertyId,
      property_code_snapshot: job.propertyCode,
      property_title_snapshot: job.propertyTitle,
      platform: job.platform,
      destination: job.destination,
      status: job.status,
      last_error: job.message,
      updated_at: job.timestamp,
      created_at: job.timestamp,
    });
  });

  // --- Frontend Serving: Vite Middleware in Dev, Static Dist in Production ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  botPollingManager.start();
  const stopHandler = () => {
    botPollingManager.stop();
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
