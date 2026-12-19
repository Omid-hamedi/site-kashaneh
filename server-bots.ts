import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import {
  type AdContactContext,
  type StoredAdTemplate,
  ensureDefaultAdTemplates,
  renderAdWithTemplate,
  resolveAdTemplate,
} from './server-ad-templates';

export type BotPlatform = 'telegram' | 'rubika' | 'telegram_supplemental';
export type TelethonAuthMode = 'bot_token' | 'user_session';
export type TelethonProxyMode = 'central' | 'mtproto_first' | 'direct';
export type BotConnectionStatus = 'connected' | 'connecting' | 'disconnected' | 'error' | 'pending_config';
export type TelegramProxyProtocol = 'socks5' | 'socks5h' | 'http' | 'https' | 'mtproto';
export type ProxyHealthStatus = 'unknown' | 'healthy' | 'unhealthy' | 'disabled';

export interface StoredTelethonAccountState {
  authMode: TelethonAuthMode;
  proxyMode: TelethonProxyMode;
  apiIdEncrypted: string;
  apiHashEncrypted: string;
  botTokenEncrypted: string;
  sessionStringEncrypted: string;
  phoneNumberEncrypted: string;
  sessionName: string;
  deviceModel: string;
  systemVersion: string;
  appVersion: string;
  useLargeMediaUpload: boolean;
  autoReconnect: boolean;
  floodSleepThreshold: number;
  lastDcId: number | null;
  updatedAt?: string;
}

export interface StoredBotCommand {
  id: string;
  command: string;
  description: string;
  enabled: boolean;
}

export interface StoredBotConnectedChannel {
  chat_id: string;
  title: string;
  username: string;
  status: 'connected' | 'missing_permissions' | 'removed' | 'error';
  permissions: {
    canPostMessages?: boolean;
    canEditMessages?: boolean;
    canDeleteMessages?: boolean;
    canManageChat?: boolean;
  };
  last_verified_at: string;
  added_via: 'bot_invite' | 'bot_command' | 'manual';
  error?: string;
}

export interface BotAddToChannelGuide {
  enabled: boolean;
  supports_direct_deep_link: boolean;
  deep_link_url: string;
  bot_username: string;
  required_permissions: string[];
  instructions: string[];
}

export interface StoredBotRuntimeConfig {
  id: string;
  platform: BotPlatform;
  name: string;
  enabled: boolean;
  connectionStatus: BotConnectionStatus;
  botTokenEncrypted?: string;
  destination: string;
  secondaryDestination: string;
  autoShareFeatured: boolean;
  notifyOnPriceChange: boolean;
  includePriceInCaption: boolean;
  addToChannelEnabled?: boolean;
  connectedChannels?: StoredBotConnectedChannel[];
  allowedAdminIds: string[];
  commands: StoredBotCommand[];
  lastPublishedAt: string;
  lastReport: string;
  pollingActive: boolean;
  botUsername: string;
  lastHeartbeatAt: string | null;
  lastSuccessfulApiAt: string | null;
  lastMessageReceivedAt: string | null;
  lastMessageRepliedAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string;
  updateOffset: string;
  updatedAt: string;
  telethon?: StoredTelethonAccountState;
}

export interface StoredPublicationJob {
  id: string;
  propertyId: string;
  platform: BotPlatform;
  propertyCode: string;
  propertyTitle: string;
  destination: string;
  status: 'queued' | 'sending' | 'success' | 'failed' | 'pending_delete' | 'deleted' | 'delete_failed';
  message: string;
  externalMessageId?: string;
  timestamp: string;
}

export interface BotCatalogEntry {
  id?: string;
  code: string;
  slug?: string;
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
  province?: string;
  locationSelected?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
  boundaryPolygon?: Array<{ lat: number; lng: number }>;
  hasElevator?: boolean;
  hasParking?: boolean;
  parkingCount?: number;
  status: string;
  isFeatured?: boolean;
  videoUrl?: string;
  videoTitle?: string;
  isDeleted?: boolean;
}

export interface BotContactContext {
  brandName: string;
  mainPhone: string;
  supportPhone: string;
  officeAddress: string;
  workingHours: string;
  aboutHeading: string;
  aboutSummary: string;
  publicSiteUrl: string;
}

export interface BotEvaluationResult {
  connectionStatus: BotConnectionStatus;
  statusReason: string;
  envEnabled: boolean;
  tokenConfigured: boolean;
  hasToken: boolean;
  tokenMasked: string;
  credentialSource: 'panel' | 'env' | 'none';
  envTokenConfigured: boolean;
  pollingActive: boolean;
}

export interface StoredExternalServiceProfile {
  id: string;
  serviceKey: 'telegram' | 'ai_providers' | 'maps' | 'other_messengers' | 'external_apis';
  displayName: string;
  category: string;
  isManaged: boolean;
  proxyEnabled: boolean;
  autoFailoverEnabled: boolean;
  fallbackToDirect: boolean;
  maxFailoverAttempts: number;
  cooldownSeconds: number;
  activeProxyId: string | null;
  lastFailoverAt: string | null;
  lastHealthCheckAt: string | null;
  lastErrorMessage: string;
  extraConfig: Record<string, string>;
  updatedAt: string;
}

export interface StoredTelegramProxyEndpoint {
  id: string;
  name: string;
  protocol: TelegramProxyProtocol;
  host: string;
  port: number;
  username: string;
  passwordEncrypted: string;
  priority: number;
  isEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
  healthStatus: ProxyHealthStatus;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  lastErrorMessage: string;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredProxyAuditEvent {
  id: string;
  level: 'info' | 'warning' | 'error';
  actorLabel: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface StoredExternalConnectionsState {
  services: StoredExternalServiceProfile[];
  telegramProxies: StoredTelegramProxyEndpoint[];
  events: StoredProxyAuditEvent[];
}

export interface TelegramProxyContextAccessor {
  getState: () => StoredExternalConnectionsState;
  getEncryptionSecret: () => string;
  persist: () => void;
}

const DEFAULT_BOT_COMMANDS: StoredBotCommand[] = [
  { id: 'cmd-search', command: '/search', description: 'جستجوی ملک بر اساس محله یا کد فایل', enabled: true },
  { id: 'cmd-latest', command: '/latest', description: 'جدیدترین املاک ثبت شده', enabled: true },
  { id: 'cmd-sale', command: '/sale', description: 'املاک خرید و فروش و پیش خرید', enabled: true },
  { id: 'cmd-rent', command: '/rent', description: 'املاک رهن و اجاره', enabled: true },
  { id: 'cmd-contact', command: '/contact', description: 'اطلاعات تماس و نشانی دفتر مرکزی', enabled: true },
  { id: 'cmd-about', command: '/about', description: 'معرفی املاک کاشانه', enabled: true },
];

export type BotInlineButton = { text: string; callback_data?: string; url?: string; id?: string };
export type BotMenuButtonRow = Array<BotInlineButton>;

export const BOT_INLINE_MENU_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'جدیدترین املاک', callback_data: 'menu:/latest' },
    { text: 'جستجوی ملک', callback_data: 'menu:/search' },
  ],
  [
    { text: 'فروش و خرید', callback_data: 'menu:/sale_menu' },
    { text: 'رهن و اجاره', callback_data: 'menu:/rent_menu' },
  ],
  [
    { text: 'دسته بندی املاک', callback_data: 'menu:/categories' },
    { text: 'راهنما', callback_data: 'menu:/help' },
  ],
  [
    { text: 'تماس با دفتر', callback_data: 'menu:/contact' },
    { text: 'درباره کاشانه', callback_data: 'menu:/about' },
  ],
];

export const BOT_ADD_CHANNEL_ROW: Array<{ text: string; callback_data: string }> = [
  { text: 'افزودن به کانال', callback_data: 'menu:/add_channel' },
];

export const BOT_ADMIN_ROW_BUTTONS: Array<{ text: string; callback_data: string }> = [
  { text: 'وضعیت ربات (مدیریت)', callback_data: 'menu:/admin_status' },
  { text: 'در انتظار حذف', callback_data: 'menu:/admin_pending' },
];

export const BOT_SALE_SUBMENU_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'همه فایل های فروش', callback_data: 'cmd:sale:all' },
    { text: 'فروش آپارتمان', callback_data: 'cmd:sale:apartment' },
  ],
  [
    { text: 'فروش خانه و ویلایی', callback_data: 'cmd:sale:villa' },
    { text: 'زمین و کلنگی', callback_data: 'cmd:sale:land' },
  ],
  [
    { text: 'فایل های پیش فروش', callback_data: 'cmd:sale:presale' },
    { text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' },
  ],
];

export const BOT_RENT_SUBMENU_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'همه فایل های رهن و اجاره', callback_data: 'cmd:rent:all' },
    { text: 'اجاره آپارتمان', callback_data: 'cmd:rent:apartment' },
  ],
  [
    { text: 'مغازه و تجاری', callback_data: 'cmd:rent:commercial' },
    { text: 'رهن کامل', callback_data: 'cmd:rent:mortgage' },
  ],
  [
    { text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' },
  ],
];

export const BOT_CATEGORIES_SUBMENU_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'آپارتمان', callback_data: 'cmd:cat:apartment' },
    { text: 'خانه و ویلایی', callback_data: 'cmd:cat:villa' },
  ],
  [
    { text: 'زمین و کلنگی', callback_data: 'cmd:cat:land' },
    { text: 'تجاری و اداری', callback_data: 'cmd:cat:commercial' },
  ],
  [
    { text: 'باغ و ویلا', callback_data: 'cmd:cat:garden' },
    { text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' },
  ],
];

export const BOT_SEARCH_PROMPT_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'جستجو در ولیعصر', callback_data: 'cmd:search_q:ولیعصر' },
    { text: 'جستجو در زعفرانیه', callback_data: 'cmd:search_q:زعفرانیه' },
  ],
  [
    { text: 'جستجو در ائل گلی', callback_data: 'cmd:search_q:ائل گلی' },
    { text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' },
  ],
];

export const BOT_RESULT_ACTION_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'جستجوی جدید', callback_data: 'menu:/search' },
    { text: 'جدیدترین املاک', callback_data: 'menu:/latest' },
  ],
  [
    { text: 'فروش و خرید', callback_data: 'menu:/sale_menu' },
    { text: 'رهن و اجاره', callback_data: 'menu:/rent_menu' },
  ],
  [
    { text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' },
  ],
];

export function getBotMenuButtons(
  menuKey: 'main' | 'sale_menu' | 'rent_menu' | 'categories' | 'search_prompt' | 'results' = 'main',
  isAdmin = false,
  addToChannelEnabled = true,
): Array<Array<BotInlineButton>> {
  if (menuKey === 'sale_menu') return BOT_SALE_SUBMENU_BUTTONS.map((r) => [...r]);
  if (menuKey === 'rent_menu') return BOT_RENT_SUBMENU_BUTTONS.map((r) => [...r]);
  if (menuKey === 'categories') return BOT_CATEGORIES_SUBMENU_BUTTONS.map((r) => [...r]);
  if (menuKey === 'search_prompt') return BOT_SEARCH_PROMPT_BUTTONS.map((r) => [...r]);
  if (menuKey === 'results') return BOT_RESULT_ACTION_BUTTONS.map((r) => [...r]);
  const rows: Array<Array<BotInlineButton>> = BOT_INLINE_MENU_BUTTONS.map((r) => [...r]);
  if (addToChannelEnabled) rows.push([...BOT_ADD_CHANNEL_ROW]);
  if (isAdmin) rows.push([...BOT_ADMIN_ROW_BUTTONS]);
  return rows;
}

export const BOT_CAPABILITIES_MATRIX: Record<
  BotPlatform,
  {
    platform: BotPlatform;
    library_name: string;
    supports_publish: boolean;
    supports_edit: boolean;
    supports_remote_delete: boolean;
    supports_read_only_commands: boolean;
  }
> = {
  telegram: {
    platform: 'telegram',
    library_name: 'pyTelegramBotAPI',
    supports_publish: true,
    supports_edit: true,
    supports_remote_delete: true,
    supports_read_only_commands: true,
  },
  telegram_supplemental: {
    platform: 'telegram_supplemental',
    library_name: 'Telethon',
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
};

export function createDefaultTelethonState(created: string): StoredTelethonAccountState {
  return {
    authMode: 'bot_token',
    proxyMode: 'central',
    apiIdEncrypted: '',
    apiHashEncrypted: '',
    botTokenEncrypted: '',
    sessionStringEncrypted: '',
    phoneNumberEncrypted: '',
    sessionName: 'kashaneh_supplemental',
    deviceModel: 'Kashaneh Server MTProto',
    systemVersion: 'Linux',
    appVersion: '7.0',
    useLargeMediaUpload: true,
    autoReconnect: true,
    floodSleepThreshold: 60,
    lastDcId: null,
    updatedAt: created,
  };
}

export function createInitialBotRuntimeConfigs(created: string): Record<BotPlatform, StoredBotRuntimeConfig> {
  return {
    telegram: {
      id: 'bot-telegram',
      platform: 'telegram',
      name: 'ربات تلگرام کاشانه',
      enabled: false,
      connectionStatus: 'disconnected',
      destination: '',
      secondaryDestination: '',
      autoShareFeatured: false,
      notifyOnPriceChange: false,
      includePriceInCaption: true,
      addToChannelEnabled: true,
      connectedChannels: [],
      allowedAdminIds: [],
      commands: DEFAULT_BOT_COMMANDS.map((c) => ({ ...c, id: `tg-${c.id}` })),
      lastPublishedAt: created,
      lastReport: 'در انتظار تنظیم توکن و فعال سازی سرویس دریافت پیام (Long Polling).',
      pollingActive: false,
      botUsername: '',
      lastHeartbeatAt: null,
      lastSuccessfulApiAt: null,
      lastMessageReceivedAt: null,
      lastMessageRepliedAt: null,
      lastErrorAt: null,
      lastErrorMessage: '',
      updateOffset: '',
      updatedAt: created,
    },
    telegram_supplemental: {
      id: 'bot-telegram-supplemental',
      platform: 'telegram_supplemental',
      name: 'تلگرام مکمل (Telethon MTProto)',
      enabled: false,
      connectionStatus: 'disconnected',
      destination: '',
      secondaryDestination: '',
      autoShareFeatured: false,
      notifyOnPriceChange: false,
      includePriceInCaption: true,
      addToChannelEnabled: true,
      connectedChannels: [],
      allowedAdminIds: [],
      commands: DEFAULT_BOT_COMMANDS.map((c) => ({ ...c, id: `tgs-${c.id}` })),
      lastPublishedAt: created,
      lastReport: 'در انتظار تکمیل اطلاعات احراز هویت Telethon (API ID / API Hash و توکن یا Session) و اجرای سرویس مستقل.',
      pollingActive: false,
      botUsername: '',
      lastHeartbeatAt: null,
      lastSuccessfulApiAt: null,
      lastMessageReceivedAt: null,
      lastMessageRepliedAt: null,
      lastErrorAt: null,
      lastErrorMessage: '',
      updateOffset: '',
      updatedAt: created,
      telethon: createDefaultTelethonState(created),
    },
    rubika: {
      id: 'bot-rubika',
      platform: 'rubika',
      name: 'ربات روبیکا کاشانه',
      enabled: false,
      connectionStatus: 'disconnected',
      destination: '',
      secondaryDestination: '',
      autoShareFeatured: false,
      notifyOnPriceChange: false,
      includePriceInCaption: true,
      addToChannelEnabled: true,
      connectedChannels: [],
      allowedAdminIds: [],
      commands: DEFAULT_BOT_COMMANDS.map((c) => ({ ...c, id: `rbk-${c.id}` })),
      lastPublishedAt: created,
      lastReport: 'در انتظار تنظیم توکن روبیکا و فعال سازی سرویس دریافت پیام.',
      pollingActive: false,
      botUsername: '',
      lastHeartbeatAt: null,
      lastSuccessfulApiAt: null,
      lastMessageReceivedAt: null,
      lastMessageRepliedAt: null,
      lastErrorAt: null,
      lastErrorMessage: '',
      updateOffset: '',
      updatedAt: created,
    },
  };
}

export function isPlaceholderBotToken(value?: string): boolean {
  const clean = (value || '').trim();
  if (!clean) return true;
  const upper = clean.toUpperCase();
  return (
    upper.startsWith('CHANGE_ME') ||
    upper.includes('PLACEHOLDER') ||
    upper === 'YOUR_TOKEN_HERE' ||
    clean === '***'
  );
}

export function sanitizeBotTokenError(message: string, token?: string): string {
  let out = String(message || '').trim() || 'خطای نامشخص در ارتباط با سرور پیام رسان.';
  if (token && token.trim()) {
    out = out.split(token.trim()).join('***BOT_TOKEN***');
  }
  out = out.replace(/(https?|socks5h?|socks4a?):\/\/[^:@/\s]+:[^@/\s]+@/gi, '$1://***:***@');
  return out.slice(0, 500);
}

export const MTPROTO_COMPATIBILITY_INFO = {
  protocol: 'mtproto',
  supported: false,
  label: 'MTProto',
  reason:
    'سرویس ربات اصلی تلگرام از ارتباط HTTPS به Bot API (api.telegram.org) و کتابخانه pyTelegramBotAPI استفاده می کند. ' +
    'پروکسی MTProto تنها با پروتکل باینری کلاینت MTProto سازگار است و از ترافیک HTTP/HTTPS Bot API پشتیبانی نمی کند؛ ' +
    'برای ارتباط Bot API پروتکل های SOCKS5 و HTTP/HTTPS فعال اند و ربات «تلگرام مکمل» (Telethon MTProto) از MTProto نیز پشتیبانی می کند.',
};

export const PROXY_PROTOCOL_CAPABILITIES = {
  socks5: {
    protocol: 'socks5',
    label: 'SOCKS5',
    supported: true,
    supports_auth: true,
    note: 'پشتیبانی کامل با PySocks / socks-proxy-agent و حل DNS سمت پروکسی (socks5h).',
  },
  socks5h: {
    protocol: 'socks5h',
    label: 'SOCKS5 (DNS سمت پروکسی)',
    supported: true,
    supports_auth: true,
    note: 'بهترین گزینه برای VPS ایران؛ درخواست DNS نیز از تونل پروکسی عبور می کند.',
  },
  http: {
    protocol: 'http',
    label: 'HTTP Proxy',
    supported: true,
    supports_auth: true,
    note: 'پشتیبانی کامل تونل HTTPS CONNECT از طریق پروکسی واسط.',
  },
  https: {
    protocol: 'https',
    label: 'HTTPS Proxy',
    supported: true,
    supports_auth: true,
    note: 'اتصال امن TLS به سرور پروکسی واسط با پشتیبانی کامل احراز هویت.',
  },
  mtproto: MTPROTO_COMPATIBILITY_INFO,
};

export function createInitialExternalConnectionsState(created: string): StoredExternalConnectionsState {
  const envEnabled = (process.env.TELEGRAM_PROXY_ENABLED || '').trim().toLowerCase() === 'true';
  const envAutoFailover = (process.env.TELEGRAM_PROXY_AUTO_FAILOVER || 'true').trim().toLowerCase() !== 'false';
  const envFallbackDirect = (process.env.TELEGRAM_PROXY_FALLBACK_DIRECT || 'false').trim().toLowerCase() === 'true';

  return {
    services: [
      {
        id: 'svc-telegram',
        serviceKey: 'telegram',
        displayName: 'ربات تلگرام (Bot API)',
        category: 'messenger',
        isManaged: true,
        proxyEnabled: envEnabled,
        autoFailoverEnabled: envAutoFailover,
        fallbackToDirect: envFallbackDirect,
        maxFailoverAttempts: 3,
        cooldownSeconds: 90,
        activeProxyId: null,
        lastFailoverAt: null,
        lastHealthCheckAt: null,
        lastErrorMessage: '',
        extraConfig: {},
        updatedAt: created,
      },
      {
        id: 'svc-ai',
        serviceKey: 'ai_providers',
        displayName: 'APIهای هوش مصنوعی (Gemini / OpenAI / OpenRouter)',
        category: 'ai',
        isManaged: false,
        proxyEnabled: false,
        autoFailoverEnabled: false,
        fallbackToDirect: true,
        maxFailoverAttempts: 3,
        cooldownSeconds: 90,
        activeProxyId: null,
        lastFailoverAt: null,
        lastHealthCheckAt: null,
        lastErrorMessage: '',
        extraConfig: {
          status_note: 'در این مرحله بدون تغییر از مسیر فعلی سرور استفاده می کند و آماده اتصال به مدیریت پروکسی در فاز بعد است.',
        },
        updatedAt: created,
      },
      {
        id: 'svc-maps',
        serviceKey: 'maps',
        displayName: 'سرویس نقشه OpenFreeMap و ابزارهای مکانی',
        category: 'maps',
        isManaged: false,
        proxyEnabled: false,
        autoFailoverEnabled: false,
        fallbackToDirect: true,
        maxFailoverAttempts: 3,
        cooldownSeconds: 90,
        activeProxyId: null,
        lastFailoverAt: null,
        lastHealthCheckAt: null,
        lastErrorMessage: '',
        extraConfig: {
          engine: 'openfreemap-maplibre',
          status_note: 'موتور نقشه با OpenFreeMap و MapLibre GL JS بدون وابستگی به کلید اختصاصی فعال است.',
        },
        updatedAt: created,
      },
      {
        id: 'svc-other-messengers',
        serviceKey: 'other_messengers',
        displayName: 'سایر پیام رسان ها (روبیکا و خدمات مشابه)',
        category: 'messenger',
        isManaged: false,
        proxyEnabled: false,
        autoFailoverEnabled: false,
        fallbackToDirect: true,
        maxFailoverAttempts: 3,
        cooldownSeconds: 90,
        activeProxyId: null,
        lastFailoverAt: null,
        lastHealthCheckAt: null,
        lastErrorMessage: '',
        extraConfig: {
          status_note: 'مسیر مستقل و مستقیم روبیکا بدون هیچ گونه تغییر حفظ شده است.',
        },
        updatedAt: created,
      },
      {
        id: 'svc-external-apis',
        serviceKey: 'external_apis',
        displayName: 'سایر APIهای خارجی (پیامک و وب سرویس ها)',
        category: 'external_api',
        isManaged: false,
        proxyEnabled: false,
        autoFailoverEnabled: false,
        fallbackToDirect: true,
        maxFailoverAttempts: 3,
        cooldownSeconds: 90,
        activeProxyId: null,
        lastFailoverAt: null,
        lastHealthCheckAt: null,
        lastErrorMessage: '',
        extraConfig: {
          status_note: 'آماده ثبت ارائه دهندگان و مسیرهای خارجی جدید در ساختار مرکزی بدون بازنویسی هسته.',
        },
        updatedAt: created,
      },
    ],
    telegramProxies: [],
    events: [],
  };
}

export function ensureExternalConnectionsState(
  raw: Partial<StoredExternalConnectionsState> | undefined,
  created: string,
): StoredExternalConnectionsState {
  const defaults = createInitialExternalConnectionsState(created);
  if (!raw || typeof raw !== 'object') return defaults;
  const existingByKey = new Map<string, StoredExternalServiceProfile>();
  if (Array.isArray(raw.services)) {
    for (const s of raw.services) {
      if (!s) continue;
      const rawKey = String((s as { serviceKey?: unknown }).serviceKey || '').trim();
      const rawId = String((s as { id?: unknown }).id || '').trim();
      if (rawKey === 'neshan' || rawId === 'svc-neshan') {
        existingByKey.set('maps', {
          ...s,
          id: 'svc-maps',
          serviceKey: 'maps',
          displayName: 'سرویس نقشه OpenFreeMap و ابزارهای مکانی',
          extraConfig: {
            ...(s.extraConfig && typeof s.extraConfig === 'object' ? s.extraConfig : {}),
            engine: 'openfreemap-maplibre',
            status_note: 'موتور نقشه با OpenFreeMap و MapLibre GL JS منتقل و فعال شده است.',
          },
        });
      } else if (rawKey) {
        existingByKey.set(rawKey, s);
      }
    }
  }
  const services = defaults.services.map((defSvc) => {
    const found = existingByKey.get(defSvc.serviceKey);
    return found ? { ...defSvc, ...found } : defSvc;
  });
  return {
    services,
    telegramProxies: Array.isArray(raw.telegramProxies) ? raw.telegramProxies : [],
    events: Array.isArray(raw.events) ? raw.events.slice(0, 60) : [],
  };
}

export function isTelegramProxyLocalhostAllowed(): boolean {
  return (process.env.TELEGRAM_PROXY_ALLOW_LOCALHOST || '').trim().toLowerCase() === 'true';
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret || 'kashaneh-proxy-default-key').digest();
}

export function encryptProxyPassword(rawPassword: string, secret: string): string {
  const clean = (rawPassword || '').trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptProxyPassword(encrypted: string, secret: string): string {
  if (!encrypted) return '';
  try {
    const parts = encrypted.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') return '';
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const data = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveAesKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskProxyUsername(username: string): string {
  const clean = (username || '').trim();
  if (!clean) return '';
  if (clean.length <= 3) return '*'.repeat(clean.length);
  return `${clean.slice(0, 2)}***${clean.slice(-1)}`;
}

export function maskProxySecret(secret: string): string {
  const clean = (secret || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '*'.repeat(clean.length);
  return `${clean.slice(0, 4)}***${clean.slice(-4)}`;
}

export function sanitizeProxyError(
  rawMessage: unknown,
  secrets?: { password?: string; username?: string; botToken?: string },
): string {
  let msg = String(rawMessage || '').trim() || 'خطا در برقراری ارتباط با پروکسی تلگرام.';
  if (secrets?.botToken?.trim()) {
    msg = msg.split(secrets.botToken.trim()).join('***BOT_TOKEN***');
  }
  if (secrets?.password?.trim()) {
    const pwd = secrets.password.trim();
    msg = msg.split(pwd).join('***');
    msg = msg.split(encodeURIComponent(pwd)).join('***');
  }
  if (secrets?.username?.trim()) {
    msg = msg.split(secrets.username.trim()).join('***');
  }
  msg = msg.replace(/(https?|socks5h?|socks4a?):\/\/[^:@/\s]+:[^@/\s]+@/gi, '$1://***:***@');
  return msg.slice(0, 400);
}

const FORBIDDEN_HOSTNAMES = new Set([
  'db',
  'postgres',
  'postgresql',
  'redis',
  'web',
  'nginx',
  'frontend',
  'celery',
  'celery_worker',
  'celery_beat',
  'telegram_bot',
  'telegram_supplemental_bot',
  'rubika_bot',
  'metadata',
  'metadata.google.internal',
  '169.254.169.254',
]);

const FORBIDDEN_HOST_SUFFIXES = ['.internal', '.local', '.localhost', '.localdomain', '.invalid', '.arpa'];

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, octet) => ((acc << 8) + Number(octet)) >>> 0, 0);
}

function isForbiddenIp(ipRaw: string, allowLoopback: boolean): boolean {
  const ip = ipRaw.replace(/^::ffff:/i, '').trim().toLowerCase();
  const ver = net.isIP(ip);
  if (ver === 4) {
    const val = ipv4ToInt(ip);
    const inRange = (cidrBase: string, maskBits: number) => {
      const base = ipv4ToInt(cidrBase);
      const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
      return (val & mask) === (base & mask);
    };
    if (inRange('127.0.0.0', 8)) return !allowLoopback;
    if (
      inRange('0.0.0.0', 8) ||
      inRange('10.0.0.0', 8) ||
      inRange('100.64.0.0', 10) ||
      inRange('169.254.0.0', 16) ||
      inRange('172.16.0.0', 12) ||
      inRange('192.168.0.0', 16) ||
      inRange('224.0.0.0', 4) ||
      inRange('240.0.0.0', 4)
    ) {
      return true;
    }
    return false;
  }
  if (ver === 6) {
    if (ip === '::1') return !allowLoopback;
    if (ip === '::' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('ff')) {
      return true;
    }
    return false;
  }
  return false;
}

export class ExpressProxyValidationError extends Error {
  constructor(
    public readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export function validateProxyFields(input: {
  name: string;
  protocol: string;
  host: string;
  port: unknown;
  username?: string;
  allowLocalhost?: boolean;
  allowMtproto?: boolean;
}): { name: string; protocol: TelegramProxyProtocol; host: string; port: number; username: string } {
  const name = String(input.name || '').trim();
  if (!name) throw new ExpressProxyValidationError('name', 'نام پروکسی الزامی است.');
  if (name.length > 120) {
    throw new ExpressProxyValidationError('name', 'نام پروکسی نباید بیش از ۱۲۰ کاراکتر باشد.');
  }

  const proto = String(input.protocol || '').trim().toLowerCase();
  if (proto === 'mtproto') {
    if (!input.allowMtproto) {
      throw new ExpressProxyValidationError('protocol', MTPROTO_COMPATIBILITY_INFO.reason);
    }
  } else if (!['socks5', 'socks5h', 'http', 'https'].includes(proto)) {
    throw new ExpressProxyValidationError(
      'protocol',
      'پروتکل پروکسی باید یکی از گزینه های SOCKS5، SOCKS5h، HTTP یا HTTPS باشد.',
    );
  }

  const host = String(input.host || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host.includes('://') || host.includes('/') || host.includes('@')) {
    throw new ExpressProxyValidationError(
      'host',
      'نشانی میزبان پروکسی نامعتبر است (فقط نام دامنه یا IP را وارد کنید).',
    );
  }
  if (!/^[a-z0-9._:-]+$/i.test(host) || host.length > 253) {
    throw new ExpressProxyValidationError('host', 'فرمت میزبان پروکسی معتبر نیست.');
  }

  const allowLocal = input.allowLocalhost ?? isTelegramProxyLocalhostAllowed();
  if (FORBIDDEN_HOSTNAMES.has(host) || FORBIDDEN_HOST_SUFFIXES.some((sfx) => host.endsWith(sfx))) {
    throw new ExpressProxyValidationError(
      'host',
      'استفاده از نام سرویس های داخلی Docker یا دامنه های محلی مجاز نیست.',
    );
  }
  if ((host === 'localhost' || host === 'host.docker.internal') && !allowLocal) {
    throw new ExpressProxyValidationError(
      'host',
      'استفاده از localhost بدون فعال سازی TELEGRAM_PROXY_ALLOW_LOCALHOST در محیط سرور مجاز نیست.',
    );
  }

  if (net.isIP(host)) {
    if (isForbiddenIp(host, allowLocal)) {
      throw new ExpressProxyValidationError(
        'host',
        'استفاده از آدرس IP داخلی شبکه، متادیتای ابری یا حلقه محلی مسدود شده است.',
      );
    }
  } else if (!host.includes('.') && host !== 'localhost') {
    throw new ExpressProxyValidationError('host', 'نام دامنه میزبان پروکسی معتبر نیست.');
  }

  const portNum = Number(input.port);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    throw new ExpressProxyValidationError('port', 'شماره پورت پروکسی باید عدد صحیح بین ۱ تا ۶۵۵۳۵ باشد.');
  }

  const username = String(input.username || '').trim();
  if (username.length > 120) {
    throw new ExpressProxyValidationError('username', 'نام کاربری پروکسی بسیار طولانی است.');
  }

  return {
    name,
    protocol: proto as TelegramProxyProtocol,
    host,
    port: portNum,
    username,
  };
}

export async function verifyProxyHostSsrf(
  host: string,
  allowLocalhost: boolean = isTelegramProxyLocalhostAllowed(),
): Promise<void> {
  const cleanHost = (host || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleanHost) throw new ExpressProxyValidationError('host', 'میزبان پروکسی خالی است.');
  if (FORBIDDEN_HOSTNAMES.has(cleanHost) || FORBIDDEN_HOST_SUFFIXES.some((s) => cleanHost.endsWith(s))) {
    throw new ExpressProxyValidationError('host', 'اتصال به سرویس های داخلی شبکه مسدود شد.');
  }
  if (net.isIP(cleanHost)) {
    if (isForbiddenIp(cleanHost, allowLocalhost)) {
      throw new ExpressProxyValidationError('host', 'اتصال به آدرس IP خصوصی یا غیرمجاز مسدود شد.');
    }
    return;
  }
  if (cleanHost === 'localhost') {
    if (!allowLocalhost) {
      throw new ExpressProxyValidationError('host', 'اتصال به localhost مجاز نیست.');
    }
    return;
  }
  try {
    const records = await dns.lookup(cleanHost, { all: true });
    for (const rec of records) {
      if (isForbiddenIp(rec.address, allowLocalhost)) {
        throw new ExpressProxyValidationError(
          'host',
          'دامنه انتخاب شده به آدرس شبکه داخلی یا خصوصی اشاره دارد و مسدود شد.',
        );
      }
    }
  } catch (err) {
    if (err instanceof ExpressProxyValidationError) throw err;
    // Ignore transient DNS failure here so connection probe reports latency/network error cleanly
  }
}

export function buildExpressProxyUrl(params: {
  protocol: TelegramProxyProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
}): string {
  const scheme = params.protocol === 'socks5' ? 'socks5h' : params.protocol;
  const host = params.host.includes(':') && !params.host.startsWith('[') ? `[${params.host}]` : params.host;
  const user = (params.username || '').trim();
  const pwd = (params.password || '').trim();
  const auth = user || pwd ? `${encodeURIComponent(user)}:${encodeURIComponent(pwd)}@` : '';
  return `${scheme}://${auth}${host}:${params.port}`;
}

export function createProxyAgentForUrl(proxyUrl: string | null | undefined) {
  if (!proxyUrl) return undefined;
  const lower = proxyUrl.toLowerCase();
  if (lower.startsWith('socks5h://') || lower.startsWith('socks5://')) {
    return new SocksProxyAgent(proxyUrl);
  }
  return new HttpsProxyAgent(proxyUrl);
}

export function resolveTelegramApiBaseUrl(): string {
  const custom = (process.env.TELEGRAM_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return custom || 'https://api.telegram.org';
}

export async function telegramHttpJsonRequest<T = Record<string, unknown>>(params: {
  path: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  proxyUrl?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{ status: number; data: T }> {
  const baseUrl = resolveTelegramApiBaseUrl();
  const fullUrl = new URL(`${baseUrl}${params.path.startsWith('/') ? '' : '/'}${params.path}`);
  const isHttps = fullUrl.protocol === 'https:';
  const reqLib = isHttps ? https : http;
  const agent = createProxyAgentForUrl(params.proxyUrl);
  const timeoutMs = Math.max(2000, params.timeoutMs || 15000);
  const payloadStr = params.body !== undefined ? JSON.stringify(params.body) : undefined;

  return new Promise((resolve, reject) => {
    let settled = false;
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (payloadStr !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(payloadStr));
    }

    const req = reqLib.request(
      fullUrl,
      {
        method: params.method || 'GET',
        agent,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          if (settled) return;
          settled = true;
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed: T = {} as T;
          try {
            parsed = (raw ? JSON.parse(raw) : {}) as T;
          } catch {
            parsed = {} as T;
          }
          resolve({ status: res.statusCode || 0, data: parsed });
        });
      },
    );

    const cleanupAbort = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    const failWith = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      reject(err);
    };

    const onAbort = () => {
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      req.destroy(abortErr);
      failWith(abortErr);
    };

    if (params.signal) {
      if (params.signal.aborted) {
        onAbort();
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    req.on('timeout', () => {
      const timeoutErr = new Error('Telegram proxy request timed out');
      timeoutErr.name = 'ReadTimeoutError';
      req.destroy(timeoutErr);
      failWith(timeoutErr);
    });

    req.on('error', (err) => {
      cleanupAbort();
      failWith(err instanceof Error ? err : new Error(String(err)));
    });

    req.on('close', cleanupAbort);

    if (payloadStr !== undefined) {
      req.write(payloadStr);
    }
    req.end();
  });
}

export async function telegramHttpMultipartRequest<T = Record<string, unknown>>(params: {
  path: string;
  formData: FormData;
  proxyUrl?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{ status: number; data: T }> {
  const baseUrl = resolveTelegramApiBaseUrl();
  const fullUrl = new URL(`${baseUrl}${params.path.startsWith('/') ? '' : '/'}${params.path}`);
  const isHttps = fullUrl.protocol === 'https:';
  const reqLib = isHttps ? https : http;
  const agent = createProxyAgentForUrl(params.proxyUrl);
  const timeoutMs = Math.max(5000, params.timeoutMs || 25000);

  const formResp = new Response(params.formData);
  const contentType = formResp.headers.get('content-type') || 'multipart/form-data';
  const bodyBuf = Buffer.from(await formResp.arrayBuffer());

  return new Promise((resolve, reject) => {
    let settled = false;
    const req = reqLib.request(
      fullUrl,
      {
        method: 'POST',
        agent,
        headers: {
          Accept: 'application/json',
          'Content-Type': contentType,
          'Content-Length': String(bodyBuf.byteLength),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          if (settled) return;
          settled = true;
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed: T = {} as T;
          try {
            parsed = (raw ? JSON.parse(raw) : {}) as T;
          } catch {
            parsed = {} as T;
          }
          resolve({ status: res.statusCode || 0, data: parsed });
        });
      },
    );

    const cleanupAbort = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    const failWith = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      reject(err);
    };

    const onAbort = () => {
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      req.destroy(abortErr);
      failWith(abortErr);
    };

    if (params.signal) {
      if (params.signal.aborted) {
        onAbort();
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    req.on('timeout', () => {
      const err = new Error('Telegram API request timed out');
      req.destroy(err);
      failWith(err);
    });
    req.on('error', (err) => failWith(err));
    req.on('close', cleanupAbort);
    req.write(bodyBuf);
    req.end();
  });
}

export function classifyExpressTelegramFailure(err: unknown): {
  failoverEligible: boolean;
  safeToRetrySend: boolean;
} {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  const code = String((err as { code?: string })?.code || '').toUpperCase();
  const name = String(err instanceof Error ? err.name : '').toLowerCase();

  if (name === 'aborterror' || msg.includes('operation was aborted')) {
    return { failoverEligible: false, safeToRetrySend: false };
  }
  if (
    name.includes('timeout') ||
    code === 'ETIMEDOUT' ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  ) {
    return { failoverEligible: true, safeToRetrySend: false };
  }
  if (
    msg.includes('407') ||
    msg.includes('proxy authentication') ||
    msg.includes('proxy connection ended') ||
    msg.includes('unable to connect to proxy') ||
    msg.includes('proxy handshake') ||
    msg.includes('socks')
  ) {
    return { failoverEligible: true, safeToRetrySend: true };
  }
  if (
    msg.includes('telegram http 400') ||
    msg.includes('telegram http 401') ||
    msg.includes('telegram http 403') ||
    msg.includes('telegram http 404') ||
    msg.includes('telegram http 409') ||
    msg.includes('unauthorized') ||
    msg.includes('bad request') ||
    msg.includes('conflict')
  ) {
    return { failoverEligible: false, safeToRetrySend: false };
  }
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === 'ECONNRESET'
  ) {
    return { failoverEligible: true, safeToRetrySend: code !== 'ECONNRESET' };
  }
  return { failoverEligible: false, safeToRetrySend: false };
}

export function selectExpressFailoverCandidates(
  proxies: StoredTelegramProxyEndpoint[],
  excludeIds: Set<string> = new Set(),
  nowMs: number = Date.now(),
): StoredTelegramProxyEndpoint[] {
  return proxies
    .filter((p) => {
      if (p.protocol === 'mtproto') return false;
      if (!p.isEnabled) return false;
      if (excludeIds.has(p.id)) return false;
      if (p.cooldownUntil && Date.parse(p.cooldownUntil) > nowMs) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.id.localeCompare(b.id);
    });
}

function appendProxyAuditEvent(
  state: StoredExternalConnectionsState,
  event: Omit<StoredProxyAuditEvent, 'id' | 'createdAt'>,
): void {
  state.events.unshift({
    id: `pxev-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    ...event,
  });
  if (state.events.length > 60) state.events.length = 60;
}

export async function probeTelegramProxyEndpoint(params: {
  protocol: TelegramProxyProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  latency_ms: number;
  telegram_reachable: boolean;
  bot_verified: boolean;
  bot_username: string;
  error: string;
}> {
  const allowLocal = isTelegramProxyLocalhostAllowed();
  const validated = validateProxyFields({
    name: 'probe',
    protocol: params.protocol,
    host: params.host,
    port: params.port,
    username: params.username || '',
    allowLocalhost: allowLocal,
  });
  await verifyProxyHostSsrf(validated.host, allowLocal);

  const proxyUrl = buildExpressProxyUrl({
    protocol: validated.protocol,
    host: validated.host,
    port: validated.port,
    username: validated.username,
    password: params.password || '',
  });

  const envCfg = resolvePlatformEnvConfig('telegram');
  const hasRealToken = !isPlaceholderBotToken(envCfg.token);
  const apiPath = hasRealToken
    ? `/bot${envCfg.token}/getMe`
    : '/bot0:kashaneh_probe/getMe';

  const started = Date.now();
  try {
    const resp = await telegramHttpJsonRequest<{
      ok?: boolean;
      description?: string;
      result?: { username?: string };
    }>({
      path: apiPath,
      method: 'GET',
      proxyUrl,
      timeoutMs: params.timeoutMs || Math.max(4000, (Number(process.env.TELEGRAM_PROXY_TIMEOUT_SECONDS || 15) || 15) * 1000),
    });
    const latencyMs = Math.max(1, Date.now() - started);
    if (hasRealToken) {
      if (resp.status === 200 && resp.data?.ok) {
        const u = String(resp.data.result?.username || '').trim();
        return {
          ok: true,
          latency_ms: latencyMs,
          telegram_reachable: true,
          bot_verified: true,
          bot_username: u ? `@${u}` : '',
          error: '',
        };
      }
      const detail = sanitizeProxyError(
        resp.data?.description || `Telegram HTTP ${resp.status}`,
        { password: params.password, username: params.username, botToken: envCfg.token },
      );
      if (resp.status === 401 || resp.status === 404) {
        return {
          ok: true,
          latency_ms: latencyMs,
          telegram_reachable: true,
          bot_verified: false,
          bot_username: '',
          error: detail,
        };
      }
      return {
        ok: false,
        latency_ms: latencyMs,
        telegram_reachable: false,
        bot_verified: false,
        bot_username: '',
        error: detail,
      };
    }

    if (resp.data && typeof resp.data.ok === 'boolean') {
      return {
        ok: true,
        latency_ms: latencyMs,
        telegram_reachable: true,
        bot_verified: false,
        bot_username: '',
        error: '',
      };
    }
    return {
      ok: false,
      latency_ms: latencyMs,
      telegram_reachable: false,
      bot_verified: false,
      bot_username: '',
      error: `پاسخ نامعتبر از مسیر پروکسی (HTTP ${resp.status}).`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    return {
      ok: false,
      latency_ms: latencyMs,
      telegram_reachable: false,
      bot_verified: false,
      bot_username: '',
      error: sanitizeProxyError(err instanceof Error ? err.message : String(err), {
        password: params.password,
        username: params.username,
        botToken: hasRealToken ? envCfg.token : '',
      }),
    };
  }
}

export async function testSavedExpressProxy(
  proxy: StoredTelegramProxyEndpoint,
  accessor: TelegramProxyContextAccessor,
  actorLabel: string = 'admin',
) {
  if (proxy.protocol === 'mtproto') {
    throw new ExpressProxyValidationError('protocol', MTPROTO_COMPATIBILITY_INFO.reason);
  }
  const pwd = decryptProxyPassword(proxy.passwordEncrypted, accessor.getEncryptionSecret());
  const res = await probeTelegramProxyEndpoint({
    protocol: proxy.protocol,
    host: proxy.host,
    port: proxy.port,
    username: proxy.username,
    password: pwd,
  });
  const now = new Date().toISOString();
  proxy.lastCheckedAt = now;
  proxy.lastLatencyMs = res.latency_ms;
  proxy.updatedAt = now;
  if (res.ok) {
    proxy.healthStatus = proxy.isEnabled ? 'healthy' : 'disabled';
    proxy.lastErrorMessage = '';
    proxy.consecutiveFailures = 0;
    proxy.cooldownUntil = null;
  } else {
    proxy.healthStatus = 'unhealthy';
    proxy.lastErrorMessage = res.error;
    proxy.consecutiveFailures = Math.min(20, (proxy.consecutiveFailures || 0) + 1);
  }
  const state = accessor.getState();
  appendProxyAuditEvent(state, {
    level: res.ok ? 'info' : 'warning',
    actorLabel,
    action: `تست اتصال پروکسی تلگرام (${proxy.name})`,
    details: `host=${proxy.host}:${proxy.port}; ok=${res.ok}; latency_ms=${res.latency_ms}`,
  });
  accessor.persist();
  return { ...res, checked_at: now, proxy_id: proxy.id };
}

export async function activateExpressProxy(
  proxy: StoredTelegramProxyEndpoint,
  accessor: TelegramProxyContextAccessor,
  actorLabel: string = 'admin',
) {
  if (proxy.protocol === 'mtproto') {
    throw new ExpressProxyValidationError('protocol', MTPROTO_COMPATIBILITY_INFO.reason);
  }
  if (!proxy.isEnabled) {
    throw new ExpressProxyValidationError('is_enabled', 'پروکسی غیرفعال قابل انتخاب به عنوان پروکسی فعال نیست.');
  }
  const probe = await testSavedExpressProxy(proxy, accessor, actorLabel);
  if (!probe.ok) {
    throw new ExpressProxyValidationError(
      'active_proxy',
      `تست اتصال پروکسی پیش از فعال سازی ناموفق بود: ${probe.error}`,
    );
  }
  const state = accessor.getState();
  const tgSvc = state.services.find((s) => s.serviceKey === 'telegram')!;
  for (const item of state.telegramProxies) {
    item.isActive = item.id === proxy.id;
  }
  tgSvc.activeProxyId = proxy.id;
  tgSvc.lastErrorMessage = '';
  tgSvc.updatedAt = new Date().toISOString();
  appendProxyAuditEvent(state, {
    level: 'info',
    actorLabel,
    action: `فعال سازی پروکسی تلگرام (${proxy.name})`,
    details: `protocol=${proxy.protocol}; endpoint=${proxy.host}:${proxy.port}; latency_ms=${probe.latency_ms}`,
  });
  accessor.persist();
  return probe;
}

export async function attemptExpressAutoFailover(params: {
  accessor: TelegramProxyContextAccessor;
  failedProxy: StoredTelegramProxyEndpoint | null;
  reason: string;
  actorLabel?: string;
}): Promise<StoredTelegramProxyEndpoint | null> {
  const { accessor, failedProxy, reason, actorLabel = 'system' } = params;
  const state = accessor.getState();
  const tgSvc = state.services.find((s) => s.serviceKey === 'telegram')!;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const cooldownBase = Math.max(15, tgSvc.cooldownSeconds || 90);
  const excludeIds = new Set<string>();

  if (failedProxy) {
    excludeIds.add(failedProxy.id);
    const failures = Math.min(10, (failedProxy.consecutiveFailures || 0) + 1);
    const backoffSec = Math.min(300, cooldownBase * Math.pow(2, failures - 1));
    failedProxy.consecutiveFailures = failures;
    failedProxy.healthStatus = 'unhealthy';
    failedProxy.lastCheckedAt = now;
    failedProxy.lastErrorMessage = sanitizeProxyError(reason);
    failedProxy.cooldownUntil = new Date(nowMs + backoffSec * 1000).toISOString();
    failedProxy.isActive = false;
    failedProxy.updatedAt = now;
  }

  if (!tgSvc.autoFailoverEnabled) {
    accessor.persist();
    return null;
  }

  const candidates = selectExpressFailoverCandidates(state.telegramProxies, excludeIds, nowMs);
  const maxAttempts = Math.max(1, Math.min(5, tgSvc.maxFailoverAttempts || 3));

  for (const cand of candidates.slice(0, maxAttempts)) {
    const pwd = decryptProxyPassword(cand.passwordEncrypted, accessor.getEncryptionSecret());
    const res = await probeTelegramProxyEndpoint({
      protocol: cand.protocol,
      host: cand.host,
      port: cand.port,
      username: cand.username,
      password: pwd,
    });
    const checkIso = new Date().toISOString();
    cand.lastCheckedAt = checkIso;
    cand.lastLatencyMs = res.latency_ms;
    cand.updatedAt = checkIso;
    if (res.ok) {
      cand.healthStatus = 'healthy';
      cand.lastErrorMessage = '';
      cand.consecutiveFailures = 0;
      cand.cooldownUntil = null;
      for (const p of state.telegramProxies) {
        p.isActive = p.id === cand.id;
      }
      tgSvc.activeProxyId = cand.id;
      tgSvc.lastFailoverAt = checkIso;
      tgSvc.lastErrorMessage = '';
      tgSvc.updatedAt = checkIso;
      appendProxyAuditEvent(state, {
        level: 'warning',
        actorLabel,
        action: 'جایگزینی خودکار پروکسی تلگرام',
        details: `from=${failedProxy?.name || 'none'} -> to=${cand.name} (${cand.host}:${cand.port}); latency_ms=${res.latency_ms}`,
      });
      accessor.persist();
      return cand;
    }

    const candFail = Math.min(10, (cand.consecutiveFailures || 0) + 1);
    cand.consecutiveFailures = candFail;
    cand.healthStatus = 'unhealthy';
    cand.lastErrorMessage = res.error;
    cand.cooldownUntil = new Date(
      Date.now() + Math.min(300, cooldownBase * Math.pow(2, candFail - 1)) * 1000,
    ).toISOString();
  }

  tgSvc.activeProxyId = null;
  tgSvc.lastErrorMessage = sanitizeProxyError(reason);
  tgSvc.updatedAt = new Date().toISOString();
  appendProxyAuditEvent(state, {
    level: 'error',
    actorLabel,
    action: 'شکست جایگزینی خودکار پروکسی تلگرام',
    details: sanitizeProxyError(reason),
  });
  accessor.persist();
  return null;
}

export async function runExpressProxyHealthCheck(
  accessor: TelegramProxyContextAccessor,
  actorLabel: string = 'admin',
) {
  const state = accessor.getState();
  const tgSvc = state.services.find((s) => s.serviceKey === 'telegram')!;
  const enabledProxies = state.telegramProxies.filter((p) => p.isEnabled);
  const results = [];
  let activeFailed = false;

  for (const proxy of enabledProxies) {
    const r = await testSavedExpressProxy(proxy, accessor, actorLabel);
    results.push(r);
    if (tgSvc.activeProxyId === proxy.id && !r.ok) {
      activeFailed = true;
    }
  }

  let failoverTo: string | null = null;
  if (tgSvc.proxyEnabled && activeFailed && tgSvc.autoFailoverEnabled) {
    const activeObj = state.telegramProxies.find((p) => p.id === tgSvc.activeProxyId) || null;
    const switched = await attemptExpressAutoFailover({
      accessor,
      failedProxy: activeObj,
      reason: 'بررسی دوره ای سلامت پروکسی فعال ناموفق بود.',
      actorLabel,
    });
    if (switched) failoverTo = switched.id;
  }

  tgSvc.lastHealthCheckAt = new Date().toISOString();
  tgSvc.updatedAt = tgSvc.lastHealthCheckAt;
  accessor.persist();

  return {
    checked_count: results.length,
    results,
    failover_to: failoverTo,
    checked_at: tgSvc.lastHealthCheckAt,
  };
}

export async function resolveEffectiveExpressTelegramProxy(
  accessor?: TelegramProxyContextAccessor,
): Promise<{ proxyUrl: string | null; proxyRow: StoredTelegramProxyEndpoint | null }> {
  const envProxyUrl = (process.env.TELEGRAM_PROXY_URL || '').trim();
  const envProxyEnabled = (process.env.TELEGRAM_PROXY_ENABLED || '').trim().toLowerCase() === 'true';

  if (!accessor) {
    return { proxyUrl: envProxyEnabled && envProxyUrl ? envProxyUrl : null, proxyRow: null };
  }

  const state = accessor.getState();
  const tgSvc = state.services.find((s) => s.serviceKey === 'telegram');
  if (!tgSvc || !tgSvc.proxyEnabled) {
    return { proxyUrl: null, proxyRow: null };
  }

  const active = tgSvc.activeProxyId
    ? state.telegramProxies.find((p) => p.id === tgSvc.activeProxyId && p.isEnabled)
    : undefined;
  if (active) {
    const pwd = decryptProxyPassword(active.passwordEncrypted, accessor.getEncryptionSecret());
    await verifyProxyHostSsrf(active.host);
    return {
      proxyUrl: buildExpressProxyUrl({
        protocol: active.protocol,
        host: active.host,
        port: active.port,
        username: active.username,
        password: pwd,
      }),
      proxyRow: active,
    };
  }

  const candidates = selectExpressFailoverCandidates(state.telegramProxies);
  if (candidates.length > 0) {
    const chosen = candidates[0];
    for (const p of state.telegramProxies) p.isActive = p.id === chosen.id;
    tgSvc.activeProxyId = chosen.id;
    accessor.persist();
    const pwd = decryptProxyPassword(chosen.passwordEncrypted, accessor.getEncryptionSecret());
    await verifyProxyHostSsrf(chosen.host);
    return {
      proxyUrl: buildExpressProxyUrl({
        protocol: chosen.protocol,
        host: chosen.host,
        port: chosen.port,
        username: chosen.username,
        password: pwd,
      }),
      proxyRow: chosen,
    };
  }

  if (envProxyUrl) {
    return { proxyUrl: envProxyUrl, proxyRow: null };
  }
  if (tgSvc.fallbackToDirect) {
    return { proxyUrl: null, proxyRow: null };
  }
  throw new Error('حالت پروکسی تلگرام فعال است اما هیچ پروکسی سالم و فعالی در دسترس نیست.');
}

export async function executeExpressTelegramCall<T>(params: {
  operationName: string;
  idempotent: boolean;
  accessor?: TelegramProxyContextAccessor;
  fn: (proxyUrl: string | null) => Promise<T>;
}): Promise<T> {
  const { operationName, idempotent, accessor, fn } = params;
  const { proxyUrl, proxyRow } = await resolveEffectiveExpressTelegramProxy(accessor);

  try {
    return await fn(proxyUrl);
  } catch (err) {
    if (!accessor) throw err;
    const state = accessor.getState();
    const tgSvc = state.services.find((s) => s.serviceKey === 'telegram');
    if (!tgSvc || !tgSvc.proxyEnabled) throw err;

    const classification = classifyExpressTelegramFailure(err);
    if (!classification.failoverEligible) throw err;

    const switched = await attemptExpressAutoFailover({
      accessor,
      failedProxy: proxyRow,
      reason: `${operationName}: ${err instanceof Error ? err.message : String(err)}`,
      actorLabel: 'system',
    });

    if (!idempotent && !classification.safeToRetrySend) {
      throw err;
    }

    if (switched) {
      const nextUrl = buildExpressProxyUrl({
        protocol: switched.protocol,
        host: switched.host,
        port: switched.port,
        username: switched.username,
        password: decryptProxyPassword(switched.passwordEncrypted, accessor.getEncryptionSecret()),
      });
      return await fn(nextUrl);
    }

    if (tgSvc.fallbackToDirect && proxyRow) {
      appendProxyAuditEvent(state, {
        level: 'warning',
        actorLabel: 'system',
        action: 'بازگشت موقت تلگرام به مسیر مستقیم',
        details: `operation=${operationName}`,
      });
      accessor.persist();
      return await fn(null);
    }

    throw err;
  }
}

export function normalizeTelethonAuthMode(value: unknown): TelethonAuthMode {
  const clean = String(value || '').trim().toLowerCase();
  return clean === 'user_session' ? 'user_session' : 'bot_token';
}

export function normalizeTelethonProxyMode(value: unknown): TelethonProxyMode {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'mtproto_first' || clean === 'direct') return clean;
  return 'central';
}

export function maskTelethonApiId(apiId?: string | number | null): string {
  const clean = String(apiId || '').trim();
  if (!clean || isPlaceholderBotToken(clean)) return '';
  if (clean.length <= 3) return '*'.repeat(clean.length);
  return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
}

export function sanitizeTelethonError(
  rawMessage: unknown,
  secrets?: {
    apiId?: string;
    apiHash?: string;
    botToken?: string;
    sessionString?: string;
    phoneNumber?: string;
    proxyPassword?: string;
    proxyUsername?: string;
  },
): string {
  let out = sanitizeProxyError(
    String(rawMessage || '').trim() || 'خطا در ارتباط با سرور تلگرام (Telethon MTProto).',
    {
      password: secrets?.proxyPassword,
      username: secrets?.proxyUsername,
      botToken: secrets?.botToken,
    },
  );
  const masks: Array<[string, string | undefined]> = [
    ['***API_HASH***', secrets?.apiHash],
    ['***SESSION***', secrets?.sessionString],
    ['***PHONE***', secrets?.phoneNumber],
  ];
  for (const [label, secret] of masks) {
    const clean = String(secret || '').trim();
    if (clean && clean.length >= 4) {
      out = out.split(clean).join(label);
    }
  }
  const cleanId = String(secrets?.apiId || '').trim();
  if (cleanId && cleanId.length >= 5) {
    out = out.split(cleanId).join('***API_ID***');
  }
  return out.slice(0, 450);
}

export function validateTelethonCredentialsInput(input: {
  authMode?: unknown;
  proxyMode?: unknown;
  apiId?: unknown;
  apiHash?: unknown;
  botToken?: unknown;
  sessionString?: unknown;
  phoneNumber?: unknown;
  floodSleepThreshold?: unknown;
}): {
  authMode: TelethonAuthMode;
  proxyMode: TelethonProxyMode;
  apiId: string;
  apiHash: string;
  botToken: string;
  sessionString: string;
  phoneNumber: string;
  floodSleepThreshold: number;
} {
  const authMode = normalizeTelethonAuthMode(input.authMode);
  const proxyMode = normalizeTelethonProxyMode(input.proxyMode);

  const rawApiId = String(input.apiId || '').trim();
  const cleanApiId = isPlaceholderBotToken(rawApiId) ? '' : rawApiId;
  if (cleanApiId && (!/^\d+$/.test(cleanApiId) || Number(cleanApiId) <= 0)) {
    throw new ExpressProxyValidationError(
      'api_id',
      'شناسه API ID تلگرام باید یک عدد صحیح مثبت باشد.',
    );
  }

  const rawApiHash = String(input.apiHash || '').trim();
  const cleanApiHash = isPlaceholderBotToken(rawApiHash) ? '' : rawApiHash;
  if (cleanApiHash && !/^[0-9a-fA-F]{32}$/.test(cleanApiHash)) {
    throw new ExpressProxyValidationError(
      'api_hash',
      'مقدار API Hash تلگرام باید یک رشته هگز ۳۲ کاراکتری معتبر باشد.',
    );
  }

  const rawBotToken = String(input.botToken || '').trim();
  const cleanBotToken = isPlaceholderBotToken(rawBotToken) ? '' : rawBotToken;
  if (cleanBotToken && (!cleanBotToken.includes(':') || cleanBotToken.length < 16 || /\s/.test(cleanBotToken))) {
    throw new ExpressProxyValidationError('bot_token', 'فرمت Bot Token تلگرام نامعتبر است.');
  }

  const rawSession = String(input.sessionString || '').trim();
  const cleanSession = isPlaceholderBotToken(rawSession) ? '' : rawSession;
  if (cleanSession && (cleanSession.length < 20 || /\s/.test(cleanSession))) {
    throw new ExpressProxyValidationError('session_string', 'فرمت StringSession نامعتبر است.');
  }

  const rawPhone = String(input.phoneNumber || '').trim().replace(/[\s-]/g, '');
  const cleanPhone = isPlaceholderBotToken(rawPhone) ? '' : rawPhone;
  if (cleanPhone && !/^\+?[0-9]{7,18}$/.test(cleanPhone)) {
    throw new ExpressProxyValidationError(
      'phone_number',
      'شماره تلفن حساب Telethon نامعتبر است (مثال: +989140000000).',
    );
  }

  let floodSleepThreshold = 60;
  if (input.floodSleepThreshold !== undefined && input.floodSleepThreshold !== null && input.floodSleepThreshold !== '') {
    const parsed = Number(input.floodSleepThreshold);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 300) {
      throw new ExpressProxyValidationError(
        'flood_sleep_threshold',
        'آستانه توقف FloodWait باید بین ۰ تا ۳۰۰ ثانیه باشد.',
      );
    }
    floodSleepThreshold = parsed;
  }

  return {
    authMode,
    proxyMode,
    apiId: cleanApiId,
    apiHash: cleanApiHash,
    botToken: cleanBotToken,
    sessionString: cleanSession,
    phoneNumber: cleanPhone,
    floodSleepThreshold,
  };
}

export function resolveTelethonRuntimeSecrets(
  cfg?: StoredBotRuntimeConfig,
  encryptionSecret = '',
) {
  const t = cfg?.telethon;
  const dbApiId = encryptionSecret && t?.apiIdEncrypted
    ? decryptProxyPassword(t.apiIdEncrypted, encryptionSecret)
    : '';
  const dbApiHash = encryptionSecret && t?.apiHashEncrypted
    ? decryptProxyPassword(t.apiHashEncrypted, encryptionSecret)
    : '';
  const dbBotToken = encryptionSecret && t?.botTokenEncrypted
    ? decryptProxyPassword(t.botTokenEncrypted, encryptionSecret)
    : '';
  const dbSessionString = encryptionSecret && t?.sessionStringEncrypted
    ? decryptProxyPassword(t.sessionStringEncrypted, encryptionSecret)
    : '';
  const dbPhoneNumber = encryptionSecret && t?.phoneNumberEncrypted
    ? decryptProxyPassword(t.phoneNumberEncrypted, encryptionSecret)
    : '';

  const hasDbAny = Boolean(dbApiId || dbApiHash || dbBotToken || dbSessionString || dbPhoneNumber);

  const envApiId = isPlaceholderBotToken(process.env.TELEGRAM_SUPPLEMENTAL_API_ID)
    ? ''
    : (process.env.TELEGRAM_SUPPLEMENTAL_API_ID || '').trim();
  const envApiHash = isPlaceholderBotToken(process.env.TELEGRAM_SUPPLEMENTAL_API_HASH)
    ? ''
    : (process.env.TELEGRAM_SUPPLEMENTAL_API_HASH || '').trim();
  const envBotToken = isPlaceholderBotToken(process.env.TELEGRAM_SUPPLEMENTAL_BOT_TOKEN)
    ? ''
    : (process.env.TELEGRAM_SUPPLEMENTAL_BOT_TOKEN || '').trim();
  const envSessionString = isPlaceholderBotToken(process.env.TELEGRAM_SUPPLEMENTAL_SESSION_STRING)
    ? ''
    : (process.env.TELEGRAM_SUPPLEMENTAL_SESSION_STRING || '').trim();
  const envPhone = isPlaceholderBotToken(process.env.TELEGRAM_SUPPLEMENTAL_PHONE_NUMBER)
    ? ''
    : (process.env.TELEGRAM_SUPPLEMENTAL_PHONE_NUMBER || '').trim();
  const hasEnvAny = Boolean(envApiId || envApiHash || envBotToken || envSessionString || envPhone);

  const apiId = dbApiId || envApiId;
  const apiHash = dbApiHash || envApiHash;
  const botToken = dbBotToken || envBotToken;
  const sessionString = dbSessionString || envSessionString;
  const phoneNumber = dbPhoneNumber || envPhone;

  const authMode = normalizeTelethonAuthMode(
    t?.authMode || process.env.TELEGRAM_SUPPLEMENTAL_AUTH_MODE || 'bot_token',
  );
  const proxyMode = normalizeTelethonProxyMode(
    t?.proxyMode || process.env.TELEGRAM_SUPPLEMENTAL_PROXY_MODE || 'central',
  );
  const sessionName = (t?.sessionName || 'kashaneh_supplemental').trim() || 'kashaneh_supplemental';
  const sessionDir = (process.env.TELEGRAM_SUPPLEMENTAL_SESSION_DIR || '').trim();
  let sessionFileExists = false;
  if (sessionDir) {
    try {
      sessionFileExists = fs.existsSync(path.join(sessionDir, `${sessionName}.session`));
    } catch {
      sessionFileExists = false;
    }
  }

  const activeSecret = authMode === 'bot_token' ? botToken : sessionString;
  const hasActiveAuth = Boolean(activeSecret) || (authMode === 'user_session' && sessionFileExists);
  const credentialsReady = Boolean(apiId && /^\d+$/.test(apiId) && apiHash && hasActiveAuth);
  const credentialSource: 'panel' | 'env' | 'none' = hasDbAny ? 'panel' : hasEnvAny ? 'env' : 'none';

  return {
    authMode,
    proxyMode,
    apiId,
    apiHash,
    botToken,
    sessionString,
    phoneNumber,
    activeSecret,
    sessionName,
    sessionDir,
    sessionFileExists,
    deviceModel: (t?.deviceModel || 'Kashaneh Server MTProto').trim(),
    systemVersion: (t?.systemVersion || 'Linux').trim(),
    appVersion: (t?.appVersion || '7.0').trim(),
    useLargeMediaUpload: t?.useLargeMediaUpload ?? true,
    autoReconnect: t?.autoReconnect ?? true,
    floodSleepThreshold: Number.isFinite(t?.floodSleepThreshold) ? Number(t?.floodSleepThreshold) : 60,
    lastDcId: t?.lastDcId ?? null,
    credentialSource,
    credentialsReady,
  };
}

export function maskTelethonConfigForAdmin(
  cfg?: StoredBotRuntimeConfig,
  encryptionSecret = '',
) {
  const resolved = resolveTelethonRuntimeSecrets(cfg, encryptionSecret);
  return {
    runtime_engine: 'telethon_mtproto' as const,
    auth_mode: resolved.authMode,
    proxy_mode: resolved.proxyMode,
    credential_source: resolved.credentialSource,
    credentials_ready: resolved.credentialsReady,
    has_api_id: Boolean(resolved.apiId),
    api_id_masked: maskTelethonApiId(resolved.apiId),
    has_api_hash: Boolean(resolved.apiHash),
    api_hash_masked: maskProxySecret(resolved.apiHash),
    has_bot_token: Boolean(resolved.botToken),
    bot_token_masked: maskProxySecret(resolved.botToken),
    has_session_string: Boolean(resolved.sessionString) || resolved.sessionFileExists,
    session_string_masked: maskProxySecret(resolved.sessionString),
    has_phone_number: Boolean(resolved.phoneNumber),
    phone_number_masked: maskProxySecret(resolved.phoneNumber),
    session_name: resolved.sessionName,
    device_model: resolved.deviceModel,
    system_version: resolved.systemVersion,
    app_version: resolved.appVersion,
    use_large_media_upload: resolved.useLargeMediaUpload,
    auto_reconnect: resolved.autoReconnect,
    flood_sleep_threshold: resolved.floodSleepThreshold,
    last_dc_id: resolved.lastDcId,
  };
}

export function resolvePlatformEnvConfig(platform: BotPlatform): {
  token: string;
  envEnabled: boolean;
  defaultDestination: string;
  adminIds: string[];
  heartbeatTtlSeconds: number;
  pollingIntervalMs: number;
  longPollTimeoutSeconds: number;
} {
  const token =
    platform === 'telegram'
      ? (process.env.TELEGRAM_BOT_TOKEN || '').trim()
      : platform === 'telegram_supplemental'
        ? (process.env.TELEGRAM_SUPPLEMENTAL_BOT_TOKEN || '').trim()
        : (process.env.RUBIKA_BOT_TOKEN || '').trim();
  const envEnabled =
    platform === 'telegram'
      ? (process.env.TELEGRAM_BOT_ENABLED || '').trim().toLowerCase() === 'true'
      : platform === 'telegram_supplemental'
        ? (process.env.TELEGRAM_SUPPLEMENTAL_ENABLED || '').trim().toLowerCase() === 'true'
        : (process.env.RUBIKA_BOT_ENABLED || '').trim().toLowerCase() === 'true';
  const defaultDestination =
    platform === 'telegram'
      ? (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim()
      : platform === 'telegram_supplemental'
        ? (
            process.env.TELEGRAM_SUPPLEMENTAL_DEFAULT_CHAT_ID ||
            process.env.TELEGRAM_DEFAULT_CHAT_ID ||
            ''
          ).trim()
        : (process.env.RUBIKA_DEFAULT_TARGET_ID || '').trim();
  const rawAdmins =
    platform === 'telegram'
      ? process.env.TELEGRAM_ADMIN_IDS || ''
      : platform === 'telegram_supplemental'
        ? process.env.TELEGRAM_SUPPLEMENTAL_ADMIN_IDS || process.env.TELEGRAM_ADMIN_IDS || ''
        : process.env.RUBIKA_ADMIN_IDS || '';
  const adminIds = rawAdmins
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

  const rawHeartbeatTtl = Math.max(
    15,
    Number(process.env.BOT_HEARTBEAT_TTL_SECONDS || 60) || 60,
  );
  const pollingIntervalMs = Math.max(
    1000,
    (Number(process.env.BOT_POLLING_INTERVAL_SECONDS || 2) || 2) * 1000,
  );
  const longPollTimeoutSeconds = Math.max(
    5,
    Math.min(50, Number(process.env.BOT_LONG_POLL_TIMEOUT_SECONDS || 25) || 25),
  );
  const heartbeatTtlSeconds = Math.max(rawHeartbeatTtl, longPollTimeoutSeconds * 2 + 15);

  return {
    token,
    envEnabled,
    defaultDestination,
    adminIds,
    heartbeatTtlSeconds,
    pollingIntervalMs,
    longPollTimeoutSeconds,
  };
}

export function validateBotTokenInput(platform: BotPlatform, rawToken: unknown): string {
  const clean = String(rawToken || '').trim();
  if (!clean) {
    return '';
  }
  if (isPlaceholderBotToken(clean)) {
    throw new ExpressProxyValidationError(
      'bot_token',
      'توکن نمونه قابل ثبت نیست؛ لطفا توکن واقعی ربات را وارد کنید.',
    );
  }
  if (/\s/.test(clean) || clean.length < 12) {
    throw new ExpressProxyValidationError(
      'bot_token',
      'فرمت توکن ربات معتبر نیست (حداقل ۱۲ کاراکتر بدون فاصله).',
    );
  }
  if (platform === 'telegram' && !clean.includes(':')) {
    throw new ExpressProxyValidationError(
      'bot_token',
      'فرمت توکن ربات تلگرام نامعتبر است (باید شامل کاراکتر «:» باشد).',
    );
  }
  return clean;
}

export function resolveExpressBotToken(
  cfg: StoredBotRuntimeConfig,
  encryptionSecret = '',
): {
  token: string;
  dbToken: string;
  envToken: string;
  hasToken: boolean;
  tokenMasked: string;
  credentialSource: 'panel' | 'env' | 'none';
  envTokenConfigured: boolean;
} {
  const envCfg = resolvePlatformEnvConfig(cfg.platform);
  if (cfg.platform === 'telegram_supplemental') {
    const resolved = resolveTelethonRuntimeSecrets(cfg, encryptionSecret);
    const rawEnvToken = isPlaceholderBotToken(envCfg.token) ? '' : envCfg.token.trim();
    const effToken = resolved.botToken || '';
    return {
      token: effToken,
      dbToken: resolved.credentialSource === 'panel' ? effToken : '',
      envToken: rawEnvToken,
      hasToken: Boolean(resolved.credentialsReady),
      tokenMasked: effToken ? maskProxySecret(effToken) : '',
      credentialSource: resolved.credentialSource,
      envTokenConfigured: Boolean(rawEnvToken),
    };
  }

  let dbToken = '';
  if (cfg.botTokenEncrypted && encryptionSecret) {
    const dec = decryptProxyPassword(cfg.botTokenEncrypted, encryptionSecret).trim();
    if (!isPlaceholderBotToken(dec)) {
      dbToken = dec;
    }
  }
  const envToken = isPlaceholderBotToken(envCfg.token) ? '' : envCfg.token.trim();
  const effectiveToken = dbToken || envToken;
  const credentialSource: 'panel' | 'env' | 'none' = dbToken ? 'panel' : envToken ? 'env' : 'none';
  return {
    token: effectiveToken,
    dbToken,
    envToken,
    hasToken: Boolean(effectiveToken),
    tokenMasked: effectiveToken ? maskProxySecret(effectiveToken) : '',
    credentialSource,
    envTokenConfigured: Boolean(envToken),
  };
}

export function evaluateExpressBotState(
  cfg: StoredBotRuntimeConfig,
  nowMs: number = Date.now(),
  encryptionSecret = '',
): BotEvaluationResult {
  const envCfg = resolvePlatformEnvConfig(cfg.platform);
  const isTelethon = cfg.platform === 'telegram_supplemental';
  const telethonSecrets = isTelethon
    ? resolveTelethonRuntimeSecrets(cfg, encryptionSecret)
    : null;
  const tokenInfo = resolveExpressBotToken(cfg, encryptionSecret);
  const tokenConfigured = isTelethon
    ? Boolean(telethonSecrets?.credentialsReady)
    : tokenInfo.hasToken;
  const effectiveEnabled = Boolean(cfg.enabled || envCfg.envEnabled);

  const metaFields = {
    hasToken: tokenConfigured,
    tokenMasked: tokenInfo.tokenMasked,
    credentialSource: tokenInfo.credentialSource,
    envTokenConfigured: tokenInfo.envTokenConfigured,
  };

  const heartbeatMs = cfg.lastHeartbeatAt ? Date.parse(cfg.lastHeartbeatAt) : NaN;
  const heartbeatFresh =
    Number.isFinite(heartbeatMs) &&
    Math.max(0, nowMs - heartbeatMs) <= envCfg.heartbeatTtlSeconds * 1000;

  if (!effectiveEnabled) {
    return {
      connectionStatus: 'disconnected',
      statusReason: 'ربات در تنظیمات پنل مدیریت یا متغیر محیطی غیرفعال است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured,
      ...metaFields,
      pollingActive: false,
    };
  }

  if (!tokenConfigured) {
    return {
      connectionStatus: 'error',
      statusReason: isTelethon
        ? 'اطلاعات احراز هویت Telethon (API ID / API Hash و توکن یا Session) هنوز تکمیل نشده است.'
        : 'توکن ربات در پنل مدیریت یا فایل env تنظیم نشده است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: false,
      ...metaFields,
      hasToken: false,
      pollingActive: false,
    };
  }

  const errMs = cfg.lastErrorAt ? Date.parse(cfg.lastErrorAt) : NaN;
  const hasRecentError =
    Boolean(cfg.lastErrorMessage.trim()) &&
    Number.isFinite(errMs) &&
    (!Number.isFinite(heartbeatMs) || errMs >= heartbeatMs);

  if (cfg.connectionStatus === 'error' && hasRecentError) {
    return {
      connectionStatus: 'error',
      statusReason: cfg.lastErrorMessage.trim(),
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      ...metaFields,
      pollingActive: false,
    };
  }

  if (cfg.connectionStatus === 'connecting' && heartbeatFresh) {
    return {
      connectionStatus: 'connecting',
      statusReason: isTelethon
        ? 'سرویس Telethon MTProto در حال برقراری اتصال اولیه به سرورهای تلگرام است.'
        : 'سرویس دریافت پیام در حال برقراری اتصال اولیه با سرور پیام رسان است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      ...metaFields,
      pollingActive: false,
    };
  }

  if (cfg.pollingActive && heartbeatFresh && Boolean(cfg.lastSuccessfulApiAt)) {
    return {
      connectionStatus: 'connected',
      statusReason: isTelethon
        ? 'سرویس رویدادمحور Telethon (MTProto) فعال و پاسخگویی برقرار است.'
        : 'سرویس دریافت پیام (Long Polling) فعال و پاسخگویی برقرار است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      ...metaFields,
      pollingActive: true,
    };
  }

  if (cfg.lastSuccessfulApiAt) {
    return {
      connectionStatus: 'disconnected',
      statusReason: isTelethon
        ? 'اطلاعات Telethon تایید شده است، اما کانتینر سرویس تلگرام مکمل (telegram_supplemental_bot) فعال نیست یا Heartbeat منقضی شده است.'
        : 'اتصال API تایید شده است، اما سرویس دریافت پیام (Listener) فعال نیست یا Heartbeat منقضی شده است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      ...metaFields,
      pollingActive: false,
    };
  }

  return {
    connectionStatus: 'disconnected',
    statusReason: isTelethon
      ? 'اطلاعات Telethon ثبت شده است، اما سرویس تلگرام مکمل هنوز راه اندازی نشده است.'
      : 'توکن ثبت شده است، اما سرویس دریافت پیام هنوز راه اندازی نشده است.',
    envEnabled: envCfg.envEnabled,
    tokenConfigured: true,
    ...metaFields,
    pollingActive: false,
  };
}

export function buildExpressAddToChannelGuide(
  cfg: StoredBotRuntimeConfig,
): BotAddToChannelGuide {
  const cleanUsername = String(cfg.botUsername || '').trim().replace(/^@+/, '');
  const enabled = cfg.addToChannelEnabled !== false;
  const isUserSession =
    cfg.platform === 'telegram_supplemental' &&
    normalizeTelethonAuthMode(cfg.telethon?.authMode || process.env.TELEGRAM_SUPPLEMENTAL_AUTH_MODE) ===
      'user_session';

  if (cfg.platform === 'rubika') {
    return {
      enabled,
      supports_direct_deep_link: false,
      deep_link_url: '',
      bot_username: cleanUsername ? `@${cleanUsername}` : '',
      required_permissions: [
        'ارسال پیام در کانال (Send Message)',
        'دسترسی مدیریت پست ها در کانال روبیکا',
      ],
      instructions: [
        'در کانال روبیکا وارد تنظیمات کانال > مدیران (Admins) شوید.',
        'ربات را با شناسه کاربری بالا به عنوان مدیر کانال اضافه و دسترسی ارسال پیام را فعال کنید.',
        'سپس شناسه کانال یا آدرس @username را در ربات (/add_channel) یا فرم زیر تایید کنید.',
      ],
    };
  }

  const supportsDirectDeepLink = Boolean(!isUserSession && cleanUsername);
  const adminRights = 'post_messages+edit_messages+delete_messages';
  const deepLinkUrl = supportsDirectDeepLink
    ? `https://t.me/${cleanUsername}?startchannel=true&admin=${adminRights}`
    : '';
  const instructions = isUserSession
    ? [
        'حساب تلگرام مکمل (حالت نشست کاربری) را در کانال هدف عضو و به عنوان مدیر با دسترسی ارسال پیام تنظیم کنید.',
        'شناسه کانال (مثل @mychannel یا -100...) را در بخش بررسی و اتصال کانال ثبت نمایید.',
      ]
    : [
        'روی دکمه «افزودن ربات به کانال تلگرام» کلیک کنید یا در تنظیمات کانال ربات را به عنوان Admin اضافه نمایید.',
        'دسترسی های ارسال پیام (Post)، ویرایش (Edit) و حذف (Delete) را برای ربات فعال کنید.',
        'پس از تایید تلگرام، کانال به صورت خودکار در فهرست کانال های متصل ثبت می شود (یا از طریق شناسه @username بررسی کنید).',
      ];
  return {
    enabled,
    supports_direct_deep_link: supportsDirectDeepLink,
    deep_link_url: deepLinkUrl,
    bot_username: cleanUsername ? `@${cleanUsername}` : '',
    required_permissions: [
      'ارسال پیام در کانال (Post Messages)',
      'ویرایش پیام ها (Edit Messages)',
      'حذف پیام ها (Delete Messages)',
    ],
    instructions,
  };
}

export function upsertExpressConnectedChannel(
  cfg: StoredBotRuntimeConfig,
  record: Partial<StoredBotConnectedChannel> & { chat_id: string },
): StoredBotConnectedChannel {
  const rawUname = String(record.username || '').trim();
  const normalizedUsername = rawUname ? `@${rawUname.replace(/^@+/, '')}` : '';
  const normalized: StoredBotConnectedChannel = {
    chat_id: String(record.chat_id || normalizedUsername).trim(),
    title: String(record.title || record.chat_id || normalizedUsername || 'کانال متصل').trim().slice(0, 160),
    username: normalizedUsername.slice(0, 120),
    status: record.status || 'connected',
    permissions: { ...(record.permissions || {}) },
    last_verified_at: record.last_verified_at || new Date().toISOString(),
    added_via: record.added_via || 'manual',
    error: String(record.error || '').slice(0, 300),
  };
  const existing = Array.isArray(cfg.connectedChannels) ? cfg.connectedChannels : [];
  const key = normalized.chat_id.toLowerCase();
  const unameKey = normalized.username.toLowerCase();
  const filtered = existing.filter((item) => {
    if (!item) return false;
    const idMatch = String(item.chat_id || '').trim().toLowerCase() === key;
    const uMatch = unameKey && String(item.username || '').trim().toLowerCase() === unameKey;
    return !idMatch && !uMatch;
  });
  cfg.connectedChannels = [normalized, ...filtered].slice(0, 50);
  cfg.updatedAt = new Date().toISOString();
  return normalized;
}

export function removeExpressConnectedChannel(cfg: StoredBotRuntimeConfig, channelId: string): boolean {
  const target = String(channelId || '').trim().toLowerCase();
  if (!target || !Array.isArray(cfg.connectedChannels)) return false;
  const kept = cfg.connectedChannels.filter(
    (item) =>
      String(item.chat_id || '').trim().toLowerCase() !== target &&
      String(item.username || '').trim().toLowerCase() !== target,
  );
  if (kept.length === cfg.connectedChannels.length) return false;
  cfg.connectedChannels = kept;
  if (cfg.destination) {
    const destLower = cfg.destination.trim().toLowerCase();
    if (destLower === target) {
      const fallback = kept.find((c) => c.status === 'connected');
      cfg.destination = fallback ? (fallback.username || fallback.chat_id).trim() : '';
    }
  }
  cfg.updatedAt = new Date().toISOString();
  return true;
}

export function resolveExpressBotEffectiveDestination(
  cfg: StoredBotRuntimeConfig | undefined,
  envDefaultDestination = '',
  destinationOverride = '',
): string {
  const override = String(destinationOverride || '').trim();
  if (override) return override;
  const saved = String(cfg?.destination || '').trim();
  if (saved) return saved;
  const connected = Array.isArray(cfg?.connectedChannels) ? cfg!.connectedChannels : [];
  const primary = connected.find((c) => c && c.status === 'connected' && (c.username || c.chat_id));
  if (primary) {
    return String(primary.username || primary.chat_id).trim();
  }
  return String(envDefaultDestination || '').trim();
}

export function serializeBotConfigForAdmin(
  cfg: StoredBotRuntimeConfig,
  encryptionSecret = '',
) {
  const evaluated = evaluateExpressBotState(cfg, Date.now(), encryptionSecret);
  return {
    id: cfg.id,
    platform: cfg.platform,
    name: cfg.name,
    enabled: cfg.enabled,
    env_enabled: evaluated.envEnabled,
    connection_status: evaluated.connectionStatus,
    status_reason: evaluated.statusReason,
    destination: cfg.destination,
    secondary_destination: cfg.secondaryDestination,
    auto_share_featured: cfg.autoShareFeatured,
    notify_on_price_change: cfg.notifyOnPriceChange,
    include_price_in_caption: cfg.includePriceInCaption,
    add_to_channel_enabled: cfg.addToChannelEnabled !== false,
    connected_channels: Array.isArray(cfg.connectedChannels) ? cfg.connectedChannels : [],
    add_to_channel_guide: buildExpressAddToChannelGuide(cfg),
    allowed_admin_ids: cfg.allowedAdminIds,
    commands_config: cfg.commands,
    last_published_at: cfg.lastPublishedAt,
    last_report: cfg.lastReport,
    token_configured: evaluated.tokenConfigured,
    has_token: evaluated.hasToken,
    token_masked: evaluated.tokenMasked,
    credential_source: evaluated.credentialSource,
    env_token_configured: evaluated.envTokenConfigured,
    polling_active: evaluated.pollingActive,
    bot_username: cfg.botUsername,
    last_heartbeat_at: cfg.lastHeartbeatAt,
    last_successful_api_at: cfg.lastSuccessfulApiAt,
    last_message_received_at: cfg.lastMessageReceivedAt,
    last_message_replied_at: cfg.lastMessageRepliedAt,
    last_error_at: cfg.lastErrorAt,
    last_error_message: cfg.lastErrorMessage,
    capabilities: BOT_CAPABILITIES_MATRIX[cfg.platform],
    telethon:
      cfg.platform === 'telegram_supplemental'
        ? maskTelethonConfigForAdmin(cfg, encryptionSecret)
        : null,
    updated_at: cfg.updatedAt,
  };
}

export async function verifyTelegramBotApi(
  token: string,
  accessor?: TelegramProxyContextAccessor,
): Promise<{
  username: string;
  firstName: string;
  webhookUrl: string;
}> {
  return executeExpressTelegramCall({
    operationName: 'check_connection',
    idempotent: true,
    accessor,
    fn: async (proxyUrl) => {
      const meResp = await telegramHttpJsonRequest<{
        ok?: boolean;
        description?: string;
        result?: { username?: string; first_name?: string };
      }>({
        path: `/bot${token}/getMe`,
        method: 'GET',
        proxyUrl,
        timeoutMs: 10000,
      });
      const meJson = meResp.data || {};
      if (meResp.status < 200 || meResp.status >= 300 || !meJson.ok || !meJson.result) {
        throw new Error(sanitizeBotTokenError(meJson.description || `Telegram HTTP ${meResp.status}`, token));
      }

      let webhookUrl = '';
      try {
        const whResp = await telegramHttpJsonRequest<{
          ok?: boolean;
          result?: { url?: string };
        }>({
          path: `/bot${token}/getWebhookInfo`,
          method: 'GET',
          proxyUrl,
          timeoutMs: 8000,
        });
        if (whResp.status >= 200 && whResp.status < 300 && whResp.data?.ok && whResp.data.result?.url) {
          webhookUrl = String(whResp.data.result.url);
        }
      } catch {
        // Non-fatal
      }

      return {
        username: String(meJson.result.username || ''),
        firstName: String(meJson.result.first_name || ''),
        webhookUrl,
      };
    },
  });
}

export async function verifyRubikaBotApi(token: string): Promise<{
  username: string;
  firstName: string;
  webhookUrl: string;
}> {
  const resp = await fetch(`https://botapi.rubika.ir/v3/${token}/getMe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(10000),
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { bot?: { username?: string; bot_title?: string }; username?: string; bot_title?: string };
  };
  const data = payload.data?.bot || payload.data || {};
  if (!resp.ok || (payload.status && payload.status.toUpperCase() !== 'OK')) {
    throw new Error(sanitizeBotTokenError(payload.message || `Rubika HTTP ${resp.status}`, token));
  }
  return {
    username:
      data.username && !/\s/.test(String(data.username).trim())
        ? String(data.username).trim().replace(/^@+/, '')
        : '',
    firstName: String(data.bot_title || ''),
    webhookUrl: '',
  };
}

export async function verifyExpressTelegramChannel(
  token: string,
  channelRef: string,
  accessor?: TelegramProxyContextAccessor,
): Promise<Omit<StoredBotConnectedChannel, 'last_verified_at' | 'added_via'>> {
  let clean = String(channelRef || '').trim();
  if (/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)/i.test(clean)) {
    throw new Error(
      'لینک دعوت خصوصی تلگرام مستقیما توسط Bot API پشتیبانی نمی شود. لطفا ابتدا ربات را به عنوان مدیر (Admin) به کانال اضافه کنید تا اتصال خودکار ثبت شود، یا شناسه عددی کانال (مثال: -1001234567890) را وارد نمایید.',
    );
  }
  if (/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\//i.test(clean)) {
    const slug = clean.split(/(?:t\.me|telegram\.me)\//i, 2)[1].replace(/^\/+/, '').split(/[/?#]/)[0];
    if (slug && !slug.startsWith('+') && slug.toLowerCase() !== 'joinchat') {
      clean = `@${slug.replace(/^@+/, '')}`;
    } else if (slug && (slug.startsWith('+') || slug.toLowerCase() === 'joinchat')) {
      throw new Error(
        'لینک دعوت خصوصی تلگرام مستقیما توسط Bot API پشتیبانی نمی شود. لطفا ربات را به عنوان مدیر به کانال اضافه کنید یا شناسه عددی کانال (-100...) را وارد نمایید.',
      );
    }
  }
  if (!clean) {
    throw new Error('شناسه عددی، نام کاربری (@username) یا لینک عمومی کانال تلگرام را وارد کنید.');
  }

  return executeExpressTelegramCall({
    operationName: 'verify_channel_access',
    idempotent: true,
    accessor,
    fn: async (proxyUrl) => {
      const meResp = await telegramHttpJsonRequest<{
        ok?: boolean;
        description?: string;
        result?: { id?: number | string };
      }>({
        path: `/bot${token}/getMe`,
        method: 'GET',
        proxyUrl,
        timeoutMs: 10000,
      });
      if (meResp.status < 200 || meResp.status >= 300 || !meResp.data?.ok || !meResp.data.result?.id) {
        throw new Error(sanitizeBotTokenError(meResp.data?.description || `Telegram HTTP ${meResp.status}`, token));
      }

      const chatResp = await telegramHttpJsonRequest<{
        ok?: boolean;
        description?: string;
        result?: { id?: number | string; title?: string; username?: string; type?: string };
      }>({
        path: `/bot${token}/getChat`,
        method: 'POST',
        body: { chat_id: clean },
        proxyUrl,
        timeoutMs: 10000,
      });
      if (chatResp.status < 200 || chatResp.status >= 300 || !chatResp.data?.ok || !chatResp.data.result) {
        throw new Error(sanitizeBotTokenError(chatResp.data?.description || `Telegram HTTP ${chatResp.status}`, token));
      }
      const chat = chatResp.data.result;
      const chatId = String(chat.id ?? clean);
      const title = String(chat.title || clean);
      const uname = String(chat.username || '').trim();
      const username = uname ? `@${uname.replace(/^@+/, '')}` : '';
      const chatType = String(chat.type || '').toLowerCase();
      if (chatType && !['channel', 'supergroup', 'group'].includes(chatType)) {
        return {
          chat_id: chatId,
          title,
          username,
          status: 'error',
          permissions: {},
          error: 'شناسه وارد شده متعلق به کانال یا گروه تلگرامی نیست.',
        };
      }

      const memberResp = await telegramHttpJsonRequest<{
        ok?: boolean;
        description?: string;
        result?: {
          status?: string;
          can_post_messages?: boolean;
          can_edit_messages?: boolean;
          can_delete_messages?: boolean;
          can_manage_chat?: boolean;
        };
      }>({
        path: `/bot${token}/getChatMember`,
        method: 'POST',
        body: { chat_id: chatId, user_id: meResp.data.result.id },
        proxyUrl,
        timeoutMs: 10000,
      });
      if (memberResp.status < 200 || memberResp.status >= 300 || !memberResp.data?.ok || !memberResp.data.result) {
        return {
          chat_id: chatId,
          title,
          username,
          status: 'missing_permissions',
          permissions: {},
          error: sanitizeBotTokenError(memberResp.data?.description || 'ربات هنوز عضو یا مدیر این کانال نیست.', token),
        };
      }

      const m = memberResp.data.result;
      const mStatus = String(m.status || '').toLowerCase();
      const isAdmin = mStatus === 'administrator' || mStatus === 'creator';
      const canPost = mStatus === 'creator' || (isAdmin && m.can_post_messages !== false);
      const permissions = {
        canPostMessages: canPost,
        canEditMessages: Boolean(mStatus === 'creator' || m.can_edit_messages),
        canDeleteMessages: Boolean(mStatus === 'creator' || m.can_delete_messages),
        canManageChat: Boolean(mStatus === 'creator' || m.can_manage_chat),
      };
      if (!isAdmin) {
        return {
          chat_id: chatId,
          title,
          username,
          status: 'missing_permissions',
          permissions,
          error: 'ربات هنوز به عنوان مدیر (Admin) به این کانال اضافه نشده است.',
        };
      }
      if (chatType === 'channel' && !canPost) {
        return {
          chat_id: chatId,
          title,
          username,
          status: 'missing_permissions',
          permissions,
          error: 'ربات مدیر کانال است اما دسترسی ارسال پیام (Post Messages) برای آن فعال نیست.',
        };
      }
      return {
        chat_id: chatId,
        title,
        username,
        status: 'connected',
        permissions,
        error: '',
      };
    },
  });
}

export async function verifyExpressRubikaChannel(
  token: string,
  channelRef: string,
): Promise<Omit<StoredBotConnectedChannel, 'last_verified_at' | 'added_via'>> {
  let clean = String(channelRef || '').trim();
  if (/^(?:https?:\/\/)?(?:www\.)?rubika\.ir\/joinc\//i.test(clean)) {
    throw new Error(
      'لینک دعوت خصوصی روبیکا مستقیما قابل استعلام از API ربات نیست. لطفا ربات را به عنوان مدیر در کانال قرار دهید و نام کاربری (@channel) یا شناسه چت کانال را وارد کنید.',
    );
  }
  if (clean.includes('rubika.ir/')) {
    const slug = clean.split('rubika.ir/', 2)[1].replace(/^\/+/, '').split(/[/?#]/)[0].replace(/^@+/, '');
    if (slug) {
      clean = `@${slug}`;
    }
  }
  if (!clean) {
    throw new Error('شناسه، نام کاربری (@username) یا لینک عمومی کانال روبیکا را وارد کنید.');
  }
  const resp = await fetch(`https://botapi.rubika.ir/v3/${token}/getChat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: clean }),
    signal: AbortSignal.timeout(10000),
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    status?: string;
    status_det?: string;
    message?: string;
    data?: Record<string, unknown>;
  };
  const statusUpper = String(payload.status || '').toUpperCase();
  if (!resp.ok || (statusUpper && statusUpper !== 'OK')) {
    throw new Error(
      sanitizeBotTokenError(String(payload.status_det || payload.message || `Rubika HTTP ${resp.status}`), token),
    );
  }
  const rawData = payload.data || {};
  const chat = (rawData.chat && typeof rawData.chat === 'object'
    ? rawData.chat
    : rawData) as Record<string, unknown>;
  const chatId = String(chat.chat_id || chat.object_guid || clean).trim();
  const title = String(chat.title || chat.chat_title || chat.name || clean).trim();
  const uname = String(chat.username || chat.chat_username || '').trim();
  return {
    chat_id: chatId,
    title,
    username: uname ? `@${uname.replace(/^@+/, '')}` : '',
    status: 'connected',
    permissions: {
      canPostMessages: true,
      canEditMessages: false,
      canDeleteMessages: false,
      canManageChat: false,
    },
    error: '',
  };
}

export async function verifyAndRecordExpressBotChannel(params: {
  cfg: StoredBotRuntimeConfig;
  channelRef: string;
  setAsDestination?: boolean;
  addedVia?: 'bot_invite' | 'bot_command' | 'manual';
  encryptionSecret: string;
  proxyAccessor?: TelegramProxyContextAccessor;
}): Promise<{ ok: boolean; channel: StoredBotConnectedChannel; error: string }> {
  const { cfg, channelRef, setAsDestination = false, addedVia = 'manual', encryptionSecret, proxyAccessor } =
    params;
  const cleanRef = String(channelRef || '').trim();
  if (!cleanRef) {
    throw new Error('شناسه یا نام کاربری کانال را وارد کنید.');
  }

  let effectiveToken = '';
  if (cfg.platform === 'telegram_supplemental') {
    const secrets = resolveTelethonRuntimeSecrets(cfg, encryptionSecret);
    if (!secrets.credentialsReady) {
      const err = 'اطلاعات احراز هویت Telethon هنوز تکمیل نشده است.';
      const rec = upsertExpressConnectedChannel(cfg, {
        chat_id: cleanRef,
        title: cleanRef,
        username: cleanRef.startsWith('@') ? cleanRef : '',
        status: 'error',
        permissions: {},
        added_via: addedVia,
        error: err,
      });
      return { ok: false, channel: rec, error: err };
    }
    if (secrets.authMode !== 'bot_token' || !secrets.botToken) {
      const err =
        'بررسی زنده کانال در حالت نشست کاربری Telethon تنها از طریق سرویس فعال پایتون (Telethon Worker) انجام می شود.';
      const rec = upsertExpressConnectedChannel(cfg, {
        chat_id: cleanRef,
        title: cleanRef,
        username: cleanRef.startsWith('@') ? cleanRef : '',
        status: 'missing_permissions',
        permissions: {},
        added_via: addedVia,
        error: err,
      });
      return { ok: false, channel: rec, error: err };
    }
    effectiveToken = secrets.botToken;
  } else {
    effectiveToken = resolveExpressBotToken(cfg, encryptionSecret).token;
  }

  if (!effectiveToken || isPlaceholderBotToken(effectiveToken)) {
    const err = 'توکن ربات تنظیم نشده است.';
    const rec = upsertExpressConnectedChannel(cfg, {
      chat_id: cleanRef,
      title: cleanRef,
      username: cleanRef.startsWith('@') ? cleanRef : '',
      status: 'error',
      permissions: {},
      added_via: addedVia,
      error: err,
    });
    return { ok: false, channel: rec, error: err };
  }

  try {
    const verified =
      cfg.platform === 'rubika'
        ? await verifyExpressRubikaChannel(effectiveToken, cleanRef)
        : await verifyExpressTelegramChannel(effectiveToken, cleanRef, proxyAccessor);
    const rec = upsertExpressConnectedChannel(cfg, {
      ...verified,
      added_via: addedVia,
    });
    const ok = rec.status === 'connected';
    if (ok && (setAsDestination || !String(cfg.destination || '').trim())) {
      cfg.destination = rec.username || rec.chat_id;
    }
    return { ok, channel: rec, error: rec.error || '' };
  } catch (err) {
    const cleanErr = sanitizeBotTokenError(
      err instanceof Error ? err.message : String(err),
      effectiveToken,
    );
    const rec = upsertExpressConnectedChannel(cfg, {
      chat_id: cleanRef,
      title: cleanRef,
      username: cleanRef.startsWith('@') ? cleanRef : '',
      status: 'error',
      permissions: {},
      added_via: addedVia,
      error: cleanErr,
    });
    return { ok: false, channel: rec, error: cleanErr };
  }
}

export function handleExpressTelegramMyChatMember(
  cfg: StoredBotRuntimeConfig,
  mcm: Record<string, unknown>,
): {
  handled: boolean;
  notifyChatId: string;
  message: string;
  channel?: StoredBotConnectedChannel;
} {
  const chat = (mcm.chat && typeof mcm.chat === 'object' ? mcm.chat : {}) as Record<string, unknown>;
  const from = (mcm.from && typeof mcm.from === 'object' ? mcm.from : {}) as Record<string, unknown>;
  const newMember = (mcm.new_chat_member && typeof mcm.new_chat_member === 'object'
    ? mcm.new_chat_member
    : {}) as Record<string, unknown>;

  const chatId = String(chat.id ?? '').trim();
  const senderId = String(from.id ?? '').trim();
  if (!chatId) {
    return { handled: false, notifyChatId: '', message: '' };
  }
  const title = String(chat.title || chatId || 'کانال تلگرام').trim();
  const uname = String(chat.username || '').trim();
  const username = uname ? `@${uname.replace(/^@+/, '')}` : '';
  const newStatus = String(newMember.status || '').trim().toLowerCase();

  const isAdmin = newStatus === 'administrator' || newStatus === 'creator';
  const isRemoved = newStatus === 'left' || newStatus === 'kicked' || newStatus === 'restricted';
  const canPost = newStatus === 'creator' || (isAdmin && newMember.can_post_messages !== false);
  const permissions = {
    canPostMessages: canPost,
    canEditMessages: Boolean(newStatus === 'creator' || newMember.can_edit_messages),
    canDeleteMessages: Boolean(newStatus === 'creator' || newMember.can_delete_messages),
    canManageChat: Boolean(newStatus === 'creator' || newMember.can_manage_chat),
  };

  let status: StoredBotConnectedChannel['status'] = 'connected';
  let error = '';
  if (isRemoved) {
    status = 'removed';
    error = 'ربات از این کانال حذف شده یا دسترسی مدیریتی آن برداشته شد.';
  } else if (!isAdmin) {
    status = 'missing_permissions';
    error = 'ربات عضو کانال است اما هنوز به عنوان مدیر (Admin) تنظیم نشده است.';
  } else if (!canPost) {
    status = 'missing_permissions';
    error = 'دسترسی ارسال پیام (Post Messages) در کانال برای ربات فعال نیست.';
  }

  const record = upsertExpressConnectedChannel(cfg, {
    chat_id: chatId,
    title,
    username,
    status,
    permissions,
    added_via: 'bot_invite',
    error,
  });

  if (status === 'connected' && !String(cfg.destination || '').trim()) {
    cfg.destination = record.username || record.chat_id;
  }

  const message =
    status === 'connected'
      ? `کانال «${record.title}» (${record.username || record.chat_id}) با موفقیت به ربات متصل شد.\nبرای تنظیم یا تغییر کانال اصلی انتشار، از پنل مدیریت املاک کاشانه بخش ارتباطات اقدام کنید.`
      : status === 'missing_permissions'
        ? `ربات به «${record.title}» اضافه شد، اما دسترسی مدیر/ارسال پیام (Post Messages) کامل نیست.\nجزئیات: ${error}`
        : `عضویت ربات در کانال «${record.title}» لغو یا محدود شد.`;

  const notifyChatId = senderId && !senderId.startsWith('-') ? senderId : '';
  return { handled: true, notifyChatId, message, channel: record };
}

const CALLBACK_ACTION_MAP: Record<string, { command: string; queryText: string }> = {
  'nav:main': { command: '/start', queryText: '' },
  'menu:/start': { command: '/start', queryText: '' },
  'menu:/menu': { command: '/start', queryText: '' },
  'menu:/help': { command: '/help', queryText: '' },
  'menu:/latest': { command: '/latest', queryText: '' },
  'menu:/sale': { command: '/sale', queryText: '' },
  'menu:/sale_menu': { command: '/sale_menu', queryText: '' },
  'menu:/rent': { command: '/rent', queryText: '' },
  'menu:/rent_menu': { command: '/rent_menu', queryText: '' },
  'menu:/categories': { command: '/categories', queryText: '' },
  'menu:/search': { command: '/search', queryText: '' },
  'menu:/contact': { command: '/contact', queryText: '' },
  'menu:/about': { command: '/about', queryText: '' },
  'menu:/add_channel': { command: '/add_channel', queryText: '' },
  'cmd:add_channel_manual': { command: '/add_channel_manual', queryText: '' },
  'menu:/admin_status': { command: '/admin_status', queryText: '' },
  'menu:/admin_pending': { command: '/admin_pending', queryText: '' },
  'cmd:sale:all': { command: '/sale', queryText: '' },
  'cmd:sale:apartment': { command: '/sale', queryText: 'آپارتمان' },
  'cmd:sale:villa': { command: '/sale', queryText: 'ویلا' },
  'cmd:sale:land': { command: '/sale', queryText: 'زمین' },
  'cmd:sale:presale': { command: '/sale', queryText: 'پیش فروش' },
  'cmd:rent:all': { command: '/rent', queryText: '' },
  'cmd:rent:apartment': { command: '/rent', queryText: 'آپارتمان' },
  'cmd:rent:commercial': { command: '/rent', queryText: 'تجاری' },
  'cmd:rent:mortgage': { command: '/rent', queryText: 'رهن' },
  'cmd:cat:apartment': { command: '/search', queryText: 'آپارتمان' },
  'cmd:cat:villa': { command: '/search', queryText: 'ویلا' },
  'cmd:cat:land': { command: '/search', queryText: 'زمین' },
  'cmd:cat:commercial': { command: '/search', queryText: 'تجاری' },
  'cmd:cat:garden': { command: '/search', queryText: 'باغ' },
};

const botConversationStates = new Map<string, { mode: string; expiresAt: number }>();
const BOT_CHAT_STATE_TTL_MS = 300_000;
const BOT_CHAT_STATE_MAX = 2000;

function getExpressBotConversationState(platform: BotPlatform, chatId: string, senderId: string): string {
  const key = `${platform}:${chatId}:${senderId || chatId}`;
  const entry = botConversationStates.get(key);
  if (!entry) return '';
  if (entry.expiresAt <= Date.now()) {
    botConversationStates.delete(key);
    return '';
  }
  return entry.mode;
}

function setExpressBotConversationState(
  platform: BotPlatform,
  chatId: string,
  senderId: string,
  mode: string,
): void {
  const key = `${platform}:${chatId}:${senderId || chatId}`;
  if (!mode) {
    botConversationStates.delete(key);
    return;
  }
  const now = Date.now();
  if (botConversationStates.size >= BOT_CHAT_STATE_MAX) {
    for (const [k, v] of botConversationStates.entries()) {
      if (v.expiresAt <= now) botConversationStates.delete(k);
    }
    while (botConversationStates.size >= BOT_CHAT_STATE_MAX) {
      const oldestKey = botConversationStates.keys().next().value;
      if (!oldestKey) break;
      botConversationStates.delete(oldestKey);
    }
  }
  botConversationStates.set(key, { mode, expiresAt: now + BOT_CHAT_STATE_TTL_MS });
}

export function clearAllExpressBotConversationStatesForTest(): void {
  botConversationStates.clear();
}

export function normalizeExpressPersianText(rawText: string): string {
  const digitMap: Record<string, string> = {
    '٠': '0',
    '١': '1',
    '٢': '2',
    '٣': '3',
    '٤': '4',
    '٥': '5',
    '٦': '6',
    '٧': '7',
    '٨': '8',
    '٩': '9',
    '۰': '0',
    '۱': '1',
    '۲': '2',
    '۳': '3',
    '۴': '4',
    '۵': '5',
    '۶': '6',
    '۷': '7',
    '۸': '8',
    '۹': '9',
    'ي': 'ی',
    'ى': 'ی',
    'ك': 'ک',
    'ة': 'ه',
    'ؤ': 'و',
    'أ': 'ا',
    'إ': 'ا',
    '\u200c': ' ',
    '\u200b': '',
    '\ufeff': '',
  };
  return String(rawText || '')
    .replace(/[٠-٩۰-۹يىكةؤأإ\u200c\u200b\ufeff]/g, (ch) => digitMap[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIncomingBotText(
  rawText: string,
  opts?: { isCallback?: boolean; sessionState?: string },
): { command: string; queryText: string } {
  const cleaned = normalizeExpressPersianText(rawText);
  const isCallback = Boolean(opts?.isCallback);
  const sessionState = opts?.sessionState || '';

  if (!cleaned) {
    return isCallback
      ? { command: '/invalid_callback', queryText: '' }
      : { command: '/start', queryText: '' };
  }
  if (cleaned === '__invalid_callback__') {
    return { command: '/invalid_callback', queryText: '' };
  }

  const lowered = cleaned.toLowerCase();
  if (CALLBACK_ACTION_MAP[lowered]) {
    return { ...CALLBACK_ACTION_MAP[lowered] };
  }

  if (lowered.startsWith('cmd:search_q:')) {
    const term = cleaned.slice('cmd:search_q:'.length).trim();
    return { command: '/search', queryText: term };
  }

  if (lowered.startsWith('cmd:detail:')) {
    const ref = cleaned.slice('cmd:detail:'.length).trim();
    return { command: '/detail', queryText: ref };
  }

  if (lowered.startsWith('menu:')) {
    const sub = cleaned.slice(5).trim();
    if (sub.startsWith('/')) {
      return parseIncomingBotText(sub, { isCallback: false, sessionState: '' });
    }
    console.warn(`[Bot] Unknown menu callback payload=${JSON.stringify(cleaned)}`);
    return { command: '/invalid_callback', queryText: cleaned };
  }

  if (lowered.startsWith('cmd:') || lowered.startsWith('nav:')) {
    console.warn(`[Bot] Unknown callback button_id=${JSON.stringify(cleaned)}`);
    return { command: '/invalid_callback', queryText: cleaned };
  }

  if (cleaned.startsWith('/')) {
    const parts = cleaned.split(/\s+/);
    let cmd = (parts[0] || '/start').toLowerCase();
    if (cmd.includes('@')) cmd = cmd.split('@')[0];
    const queryText = parts.slice(1).join(' ').trim();
    return { command: cmd, queryText };
  }

  const aliasMap: Record<string, string> = {
    'شروع': '/start',
    'سلام': '/start',
    'درود': '/start',
    'منو': '/start',
    'منوی اصلی': '/start',
    'بازگشت': '/start',
    'بازگشت به منو': '/start',
    'بازگشت به منوی اصلی': '/start',
    'راهنما': '/help',
    'جدیدترین': '/latest',
    'جدیدترین املاک': '/latest',
    'خرید و فروش': '/sale_menu',
    'فروش و خرید': '/sale_menu',
    'همه فایل های فروش': '/sale',
    'خرید': '/sale',
    'فروش': '/sale',
    'رهن و اجاره': '/rent_menu',
    'همه فایل های رهن و اجاره': '/rent',
    'اجاره': '/rent',
    'رهن': '/rent',
    'دسته بندی املاک': '/categories',
    'دسته بندی ملک ها': '/categories',
    'دسته بندی': '/categories',
    'جستجو': '/search',
    'جستجوی جدید': '/search',
    'جستجوی ملک': '/search',
    'تماس با ما': '/contact',
    'تماس با دفتر': '/contact',
    'تماس': '/contact',
    'درباره ما': '/about',
    'درباره کاشانه': '/about',
    'درباره': '/about',
    'افزودن به کانال': '/add_channel',
    'اتصال کانال': '/add_channel',
    'افزودن ربات به کانال': '/add_channel',
  };
  if (aliasMap[lowered]) {
    return { command: aliasMap[lowered], queryText: '' };
  }

  if (sessionState === 'awaiting_channel_connect') {
    return { command: '/connect_channel', queryText: cleaned };
  }

  if (sessionState === 'awaiting_search') {
    return { command: '/search', queryText: cleaned };
  }

  if (isCallback) {
    console.warn(`[Bot] Unrecognized callback payload=${JSON.stringify(cleaned)}`);
    return { command: '/invalid_callback', queryText: cleaned };
  }

  if (lowered.startsWith('جستجو ')) {
    return { command: '/search', queryText: cleaned.slice('جستجو '.length).trim() };
  }

  return { command: '/search', queryText: cleaned };
}

export function renderBotCatalogCaption(
  item: BotCatalogEntry,
  includePrice: boolean,
  contact: BotContactContext,
  adTemplates?: StoredAdTemplate[],
  adContactCtx?: AdContactContext,
): string {
  const templates =
    Array.isArray(adTemplates) && adTemplates.length > 0
      ? adTemplates
      : ensureDefaultAdTemplates([], new Date().toISOString());
  const propertyPayload: Record<string, unknown> = {
    code: item.code,
    slug: item.slug || item.code,
    title: item.title,
    deal_type: item.dealType,
    category_slug: item.category,
    province: item.province || '',
    city: item.city,
    district: item.district,
    public_location_label: item.publicLocationLabel || '',
    location_selected: Boolean(item.locationSelected),
    public_latitude: item.publicLatitude ?? null,
    public_longitude: item.publicLongitude ?? null,
    boundary_polygon: Array.isArray(item.boundaryPolygon) ? item.boundaryPolygon : [],
    area: item.area,
    land_area: item.landArea,
    bedrooms: item.bedrooms,
    bathrooms: item.bathrooms,
    floor: item.floor,
    total_floors: item.totalFloors,
    year_built: item.yearBuilt,
    document_type: item.documentType,
    habitable: item.habitable,
    car_accessible_alley: item.carAccessibleAlley,
    has_villa: item.hasVilla,
    fruit_garden: item.fruitGarden,
    plantable_land: item.plantableLand,
    water_channels_count: item.waterChannelsCount,
    utilities: item.utilities,
    features: item.features ?? item.equipment ?? [],
    description: item.description || '',
    has_elevator: item.hasElevator,
    has_parking: item.hasParking,
    parking_count: item.parkingCount,
    pricing: {
      price: item.price || undefined,
      price_per_meter: item.pricePerMeter || undefined,
      deposit: item.deposit || undefined,
      monthly_rent: item.monthlyRent || undefined,
      full_mortgage: item.dealType === 'mortgage' ? item.deposit || undefined : undefined,
    },
  };
  const resolved = resolveAdTemplate(templates, {
    categorySlug: item.category,
    dealType: item.dealType,
    propertyData: propertyPayload,
  });
  const ctx: AdContactContext = adContactCtx ?? {
    brandName: contact.brandName,
    officeAddress: contact.officeAddress,
    mainPhone: contact.mainPhone,
    supportPhone: contact.supportPhone,
    workingHours: contact.workingHours,
    telegramUrl: '',
    instagramUrl: '',
    rubikaUrl: '',
    whatsappUrl: '',
    publicSiteUrl: contact.publicSiteUrl,
  };
  return renderAdWithTemplate({
    template: resolved,
    propertyData: propertyPayload,
    contactCtx: ctx,
    includePrice,
  }).renderedText;
}

function filterItemsBySubQuery(items: BotCatalogEntry[], queryText: string): BotCatalogEntry[] {
  const q = normalizeExpressPersianText(queryText).toLowerCase();
  if (!q) return items;
  return items.filter(
    (p) =>
      normalizeExpressPersianText(p.title).toLowerCase().includes(q) ||
      normalizeExpressPersianText(p.code).toLowerCase().includes(q) ||
      normalizeExpressPersianText(p.district).toLowerCase().includes(q) ||
      normalizeExpressPersianText(p.city).toLowerCase().includes(q) ||
      normalizeExpressPersianText(p.category).toLowerCase().includes(q),
  );
}

export function buildBotReplyWithButtons(params: {
  platform: BotPlatform;
  cfg: StoredBotRuntimeConfig;
  senderId: string;
  chatId?: string;
  rawText: string;
  isCallback?: boolean;
  malformedCallback?: boolean;
  catalog: BotCatalogEntry[];
  contact: BotContactContext;
  adTemplates?: StoredAdTemplate[];
  adContactCtx?: AdContactContext;
}): {
  text: string;
  buttons: Array<Array<BotInlineButton>> | null;
  command: string;
  queryText: string;
  pendingChannelVerifyRef?: string;
} {
  const {
    platform,
    cfg,
    senderId,
    chatId = senderId,
    rawText,
    isCallback = false,
    malformedCallback = false,
    catalog,
    contact,
    adTemplates,
    adContactCtx,
  } = params;

  const currentState = isCallback ? '' : getExpressBotConversationState(platform, chatId, senderId);
  const { command, queryText } = malformedCallback
    ? { command: '/invalid_callback', queryText: rawText }
    : parseIncomingBotText(rawText, { isCallback, sessionState: currentState });

  const addToChannelEnabled = cfg.addToChannelEnabled !== false;

  const envCfg = resolvePlatformEnvConfig(platform);
  const allowedAdmins = new Set<string>([
    ...cfg.allowedAdminIds.map((x) => x.trim()),
    ...envCfg.adminIds.map((x) => x.trim()),
  ].filter(Boolean));
  const isAdmin = allowedAdmins.has(senderId.trim());

  if (command === '/search' && !queryText.trim()) {
    setExpressBotConversationState(platform, chatId, senderId, 'awaiting_search');
  } else if (
    addToChannelEnabled &&
    (command === '/add_channel_manual' ||
      (command === '/add_channel' && !buildExpressAddToChannelGuide(cfg).supports_direct_deep_link))
  ) {
    setExpressBotConversationState(platform, chatId, senderId, 'awaiting_channel_connect');
  } else {
    setExpressBotConversationState(platform, chatId, senderId, '');
  }

  if (command.startsWith('/admin')) {
    if (!isAdmin) {
      return {
        command,
        queryText,
        text: 'شناسه شما مجوز دسترسی به منوی مدیریت ربات را ندارد.',
        buttons: null,
      };
    }
    const activeCount = catalog.filter((p) => !p.isDeleted && p.status === 'active').length;
    const evalState = evaluateExpressBotState(cfg);
    return {
      command,
      queryText,
      text: [
        `وضعیت سرویس ربات: ${evalState.connectionStatus}`,
        `تعداد املاک فعال: ${activeCount}`,
        `تنظیم توکن: ${evalState.tokenConfigured ? 'بله' : 'خیر'}`,
      ].join('\n'),
      buttons: getBotMenuButtons('main', true, addToChannelEnabled),
    };
  }

  if (command === '/invalid_callback') {
    return {
      command,
      queryText,
      text: 'دکمه انتخاب شده نامعتبر یا منقضی شده است.\nلطفا یکی از گزینه های منوی اصلی زیر را انتخاب کنید.',
      buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
    };
  }

  if (
    (command === '/add_channel' || command === '/add_channel_manual' || command === '/connect_channel') &&
    !addToChannelEnabled
  ) {
    setExpressBotConversationState(platform, chatId, senderId, '');
    return {
      command,
      queryText,
      text: 'قابلیت «افزودن به کانال» در تنظیمات پنل مدیریت برای این ربات غیرفعال است.',
      buttons: getBotMenuButtons('main', isAdmin, false),
    };
  }

  if (command === '/add_channel' || command === '/add_channel_manual' || command === '/connect_channel') {
    const guide = buildExpressAddToChannelGuide(cfg);
    if (command === '/connect_channel' && queryText.trim()) {
      if (allowedAdmins.size > 0 && !isAdmin) {
        return {
          command,
          queryText,
          text: 'فقط مدیران مجاز ربات می توانند کانال جدید را به صورت دستی ثبت کنند.',
          buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
        };
      }
      return {
        command,
        queryText,
        text: 'در حال بررسی و اعتبارسنجی کانال...',
        buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
        pendingChannelVerifyRef: queryText.trim(),
      };
    }

    const permsLines = guide.required_permissions.map((p) => `- ${p}`).join('\n');
    const stepsLines = guide.instructions.map((s, idx) => `${idx + 1}. ${s}`).join('\n');

    if (command === '/add_channel_manual' || !guide.supports_direct_deep_link) {
      return {
        command,
        queryText,
        text: [
          'راهنمای اتصال کانال به ربات:',
          '',
          'دسترسی های لازم برای ربات:',
          permsLines,
          '',
          'مراحل اتصال:',
          stepsLines,
          '',
          'اکنون نام کاربری یا شناسه کانال (مثال: @mychannel یا -1001234567890) را ارسال کنید تا بررسی و ثبت شود:',
        ].join('\n'),
        buttons: [[{ text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' }]],
      };
    }

    return {
      command,
      queryText,
      text: [
        'افزودن ربات به کانال:',
        '',
        'دسترسی های مورد نیاز:',
        permsLines,
        '',
        'مراحل:',
        stepsLines,
        '',
        'از دکمه زیر برای افزودن مستقیم در تلگرام استفاده کنید یا شناسه کانال را به صورت دستی وارد نمایید:',
      ].join('\n'),
      buttons: [
        [{ text: 'افزودن ربات به کانال تلگرام', url: guide.deep_link_url }],
        [{ text: 'ثبت دستی شناسه کانال', callback_data: 'cmd:add_channel_manual' }],
        [{ text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' }],
      ],
    };
  }

  const effectiveRuleCmd =
    command === '/sale_menu'
      ? '/sale'
      : command === '/rent_menu'
        ? '/rent'
        : command === '/categories'
          ? '/search'
          : command;
  const cmdRule = cfg.commands.find((c) => c.command.toLowerCase() === effectiveRuleCmd);
  if (cmdRule && !cmdRule.enabled && !['/start', '/help', '/menu'].includes(command)) {
    return {
      command,
      queryText,
      text: 'این دستور در تنظیمات پنل مدیریت ربات به صورت موقت غیرفعال شده است.',
      buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/start' || command === '/help' || command === '/menu') {
    const lines = [
      `سلام! به ربات رسمی ${contact.brandName || 'املاک کاشانه'} خوش آمدید.`,
      '',
      'از طریق دکمه های زیر می توانید جدیدترین فایل های ملکی تبریز و آذربایجان شرقی را مشاهده یا جستجو کنید:',
      '/latest - جدیدترین املاک ثبت شده',
      '/sale - فایل های خرید و فروش و پیش فروش',
      '/rent - فایل های رهن و اجاره',
      '/search <نام محله یا کد فایل> - جستجوی سریع ملک',
      '/contact - اطلاعات تماس و نشانی دفتر مرکزی',
      '/about - معرفی مجموعه املاک کاشانه',
      '',
      contact.publicSiteUrl ? `وب سایت رسمی: ${contact.publicSiteUrl}` : '',
      isAdmin ? 'دستورهای مدیریتی برای حساب شما فعال است: /admin_status' : '',
    ].filter(Boolean);
    return {
      command,
      queryText,
      text: lines.join('\n'),
      buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/sale_menu') {
    return {
      command,
      queryText,
      text: 'بخش فایل های فروش و خرید:\nلطفا نوع ملک یا فیلتر مورد نظر خود را از دکمه های زیر انتخاب کنید:',
      buttons: getBotMenuButtons('sale_menu', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/rent_menu') {
    return {
      command,
      queryText,
      text: 'بخش فایل های رهن و اجاره:\nلطفا گزینه مورد نظر خود را از دکمه های زیر انتخاب کنید:',
      buttons: getBotMenuButtons('rent_menu', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/categories') {
    return {
      command,
      queryText,
      text: 'دسته بندی املاک فعال:\nبرای مشاهده فایل های هر نوع ملک روی دکمه مربوطه کلیک کنید:',
      buttons: getBotMenuButtons('categories', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/contact') {
    return {
      command,
      queryText,
      text: [
        `اطلاعات تماس ${contact.brandName || 'املاک کاشانه'}`,
        `تلفن ثابت: ${contact.mainPhone || '-'}`,
        `پشتیبانی: ${contact.supportPhone || '-'}`,
        `نشانی دفتر: ${contact.officeAddress || '-'}`,
        `ساعات کاری: ${contact.workingHours || '-'}`,
      ].join('\n'),
      buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/about') {
    return {
      command,
      queryText,
      text: [contact.aboutHeading || 'درباره املاک کاشانه', contact.aboutSummary || ''].filter(Boolean).join('\n\n'),
      buttons: getBotMenuButtons('main', isAdmin, addToChannelEnabled),
    };
  }

  if (command === '/search' && !queryText) {
    return {
      command,
      queryText,
      text: [
        'حالت جستجوی ملک فعال شد.',
        'اکنون نام محله، نوع ملک یا کد فایل (مثلا: ولیعصر یا APT-1042) را ارسال کنید، یا از دکمه های سریع زیر استفاده کنید:',
      ].join('\n'),
      buttons: getBotMenuButtons('search_prompt', isAdmin, addToChannelEnabled),
    };
  }

  let items = catalog.filter((p) => !p.isDeleted && p.status === 'active');
  if (command === '/detail') {
    const ref = queryText.trim().toLowerCase();
    const matched = ref
      ? items.find(
          (p) =>
            p.code.toLowerCase() === ref ||
            (p.slug || '').toLowerCase() === ref ||
            (p.id || '').toLowerCase() === ref,
        )
      : undefined;
    if (!matched) {
      return {
        command,
        queryText,
        text: 'ملک مورد نظر با این کد یا شناسه در فهرست فعال یافت نشد.',
        buttons: getBotMenuButtons('results', isAdmin),
      };
    }
    const caption = renderBotCatalogCaption(matched, cfg.includePriceInCaption, contact, adTemplates, adContactCtx);
    const videoLine = matched.videoUrl ? `\nویدئوی معرفی ملک: ${matched.videoTitle || 'موجود در سایت'}` : '';
    return {
      command,
      queryText,
      text: `${caption}${videoLine}`,
      buttons: getBotMenuButtons('results', isAdmin),
    };
  }

  if (command === '/sale') {
    items =
      queryText === 'پیش فروش'
        ? items.filter((p) => p.dealType === 'presale')
        : filterItemsBySubQuery(
            items.filter((p) => p.dealType === 'sale' || p.dealType === 'presale'),
            queryText,
          );
  } else if (command === '/rent') {
    items =
      queryText === 'رهن'
        ? items.filter((p) => p.dealType === 'mortgage')
        : filterItemsBySubQuery(
            items.filter((p) => p.dealType === 'rent' || p.dealType === 'mortgage'),
            queryText,
          );
  } else if (command === '/search' && queryText) {
    items = filterItemsBySubQuery(items, queryText);
  }

  const topItems = items.slice(0, 5);
  if (topItems.length === 0) {
    return {
      command,
      queryText,
      text: [
        'در حال حاضر مورد مطابقی در فهرست فعال یافت نشد.',
        'می توانید عبارت جستجو را تغییر دهید یا از دکمه های زیر استفاده کنید.',
      ].join('\n'),
      buttons: getBotMenuButtons('results', isAdmin),
    };
  }

  return {
    command,
    queryText,
    text: topItems
      .map((item) =>
        renderBotCatalogCaption(item, cfg.includePriceInCaption, contact, adTemplates, adContactCtx),
      )
      .join('\n\n----------------\n\n'),
    buttons: getBotMenuButtons('results', isAdmin),
  };
}

export function buildBotReplyPayload(params: {
  platform: BotPlatform;
  cfg: StoredBotRuntimeConfig;
  senderId: string;
  chatId?: string;
  rawText: string;
  isCallback?: boolean;
  malformedCallback?: boolean;
  catalog: BotCatalogEntry[];
  contact: BotContactContext;
  adTemplates?: StoredAdTemplate[];
  adContactCtx?: AdContactContext;
}): string {
  return buildBotReplyWithButtons(params).text;
}

function isPermanentBotAuthError(message: string): boolean {
  const lowered = message.toLowerCase();
  return (
    lowered.includes('401') ||
    lowered.includes('403') ||
    lowered.includes('unauthorized') ||
    lowered.includes('invalid token') ||
    lowered.includes('not found')
  );
}

export class RubikaRequestError extends Error {
  constructor(
    message: string,
    public readonly errorKind: 'network' | 'timeout' | 'api' | 'auth' | 'rate_limit',
    public readonly statusCode?: number,
    public readonly apiStatus?: string,
    public readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = 'RubikaRequestError';
  }
}

type RubikaKeypadButton =
  | { id: string; type: 'Simple'; button_text: string }
  | { id: string; type: 'Link'; button_text: string; url: string };

export function buildRubikaInlineKeypad(
  customButtons?: Array<Array<BotInlineButton>> | null,
): {
  rows: Array<{ buttons: Array<RubikaKeypadButton> }>;
} {
  const source = customButtons && customButtons.length > 0 ? customButtons : BOT_INLINE_MENU_BUTTONS;
  const seenIds = new Set<string>();
  let linkCounter = 0;
  const rows: Array<{ buttons: Array<RubikaKeypadButton> }> = [];

  for (const row of source) {
    if (!Array.isArray(row)) continue;
    const btns: Array<RubikaKeypadButton> = [];
    for (const btn of row) {
      if (!btn || typeof btn !== 'object') continue;
      const rec = btn as BotInlineButton;
      const btnText = String(rec.text || '').trim();
      const btnUrl = String(rec.url || '').trim();
      const btnId = String(rec.id || rec.callback_data || '').trim();
      if (!btnText) continue;
      if (btnUrl) {
        if (!/^https?:\/\//i.test(btnUrl)) continue;
        let finalId = btnId;
        if (!finalId) {
          linkCounter += 1;
          finalId = `link_${linkCounter}`;
          while (seenIds.has(finalId)) {
            linkCounter += 1;
            finalId = `link_${linkCounter}`;
          }
        }
        if (seenIds.has(finalId)) {
          throw new RubikaRequestError(
            `شناسه دکمه تکراری در ساخت منوی روبیکا یافت شد: ${finalId}`,
            'api',
          );
        }
        seenIds.add(finalId);
        btns.push({
          id: finalId,
          type: 'Link',
          button_text: btnText,
          url: btnUrl,
        });
        continue;
      }
      if (!btnId) continue;
      if (seenIds.has(btnId)) {
        throw new RubikaRequestError(
          `شناسه دکمه تکراری در ساخت منوی روبیکا یافت شد: ${btnId}`,
          'api',
        );
      }
      seenIds.add(btnId);
      btns.push({
        id: btnId,
        type: 'Simple',
        button_text: btnText,
      });
    }
    if (btns.length > 0) {
      rows.push({ buttons: btns });
    }
  }
  return { rows };
}

export function buildRubikaChatKeypad(
  customButtons?: Array<Array<{ text: string; callback_data?: string; id?: string }>> | null,
): {
  rows: Array<{ buttons: Array<RubikaKeypadButton> }>;
  resize_keyboard: boolean;
  on_time_keyboard: boolean;
} {
  return {
    ...buildRubikaInlineKeypad(customButtons),
    resize_keyboard: true,
    on_time_keyboard: false,
  };
}

function extractButtonIdFromObj(container: unknown): string {
  if (!container || typeof container !== 'object') return '';
  const rec = container as Record<string, unknown>;
  if (rec.aux_data && typeof rec.aux_data === 'object') {
    const aux = rec.aux_data as Record<string, unknown>;
    for (const key of ['button_id', 'buttonId', 'callback_data', 'callbackData']) {
      const val = aux[key];
      if (val !== undefined && val !== null && String(val).trim()) {
        return String(val).trim();
      }
    }
  }
  for (const key of ['button_id', 'buttonId', 'callback_data', 'callbackData']) {
    const val = rec[key];
    if (val !== undefined && val !== null && String(val).trim()) {
      return String(val).trim();
    }
  }
  return '';
}

function isDirectBotCommandText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  return (
    clean.startsWith('/') ||
    lower.startsWith('menu:') ||
    lower.startsWith('cmd:') ||
    lower.startsWith('nav:')
  );
}

export function parseRubikaIncomingUpdate(
  rawUpd: Record<string, unknown>,
  idx = 0,
): {
  updateId: string;
  messageId: string;
  chatId: string;
  senderId: string;
  rawText: string;
  buttonId: string;
  eventTime: string;
  isCallback: boolean;
  malformedCallback: boolean;
  ignore: boolean;
} {
  const upd =
    rawUpd.update && typeof rawUpd.update === 'object'
      ? (rawUpd.update as Record<string, unknown>)
      : rawUpd;

  const updType = String(upd.type || '').trim();
  const updTypeLower = updType.toLowerCase();
  const rootChatId = String(upd.chat_id || '').trim();
  const rawUid = String(upd.update_id || '').trim();

  if (updTypeLower === 'stoppedbot') {
    return {
      updateId: rawUid || `stop:${idx}`,
      messageId: '',
      chatId: rootChatId,
      senderId: rootChatId,
      rawText: '',
      buttonId: '',
      eventTime: String(upd.time || ''),
      isCallback: false,
      malformedCallback: false,
      ignore: true,
    };
  }

  if (updType === 'StartedBot' || updTypeLower === 'startedbot') {
    const startedMsg = ((upd.new_message && typeof upd.new_message === 'object'
      ? upd.new_message
      : upd.message && typeof upd.message === 'object'
        ? upd.message
        : {}) as Record<string, unknown>);
    const chatId = String(rootChatId || startedMsg.chat_id || '').trim();
    const senderId = String(upd.sender_id || startedMsg.sender_id || chatId).trim();
    const messageId = String(startedMsg.message_id || '').trim();
    return {
      updateId: rawUid || messageId || `start:${chatId}:${idx}`,
      messageId,
      chatId,
      senderId,
      rawText: '/start',
      buttonId: '',
      eventTime: String(startedMsg.time || upd.time || ''),
      isCallback: false,
      malformedCallback: false,
      ignore: false,
    };
  }

  const isReceiveQuery =
    updTypeLower === 'receivequery' ||
    updTypeLower === 'callbackquery' ||
    updTypeLower === 'callback_query' ||
    (Boolean(upd.inline_message && typeof upd.inline_message === 'object') && !upd.new_message);

  if (isReceiveQuery) {
    const inlineMsg = (upd.inline_message && typeof upd.inline_message === 'object'
      ? upd.inline_message
      : {}) as Record<string, unknown>;
    const queryObj = (upd.query && typeof upd.query === 'object'
      ? upd.query
      : {}) as Record<string, unknown>;
    const dataObj = (upd.data && typeof upd.data === 'object'
      ? upd.data
      : {}) as Record<string, unknown>;
    const newMsg = (upd.new_message && typeof upd.new_message === 'object'
      ? upd.new_message
      : {}) as Record<string, unknown>;

    const btnId =
      extractButtonIdFromObj(inlineMsg) ||
      extractButtonIdFromObj(queryObj) ||
      extractButtonIdFromObj(dataObj) ||
      extractButtonIdFromObj(newMsg) ||
      extractButtonIdFromObj(upd);

    const messageId = String(inlineMsg.message_id || queryObj.message_id || upd.message_id || '').trim();
    const chatId = String(inlineMsg.chat_id || queryObj.chat_id || newMsg.chat_id || rootChatId).trim();
    const senderId = String(
      inlineMsg.sender_id || queryObj.sender_id || upd.sender_id || newMsg.sender_id || chatId,
    ).trim();
    const eventTime = String(inlineMsg.time || queryObj.time || upd.time || upd.timestamp || '').trim();
    const inlineText = String(inlineMsg.text || queryObj.text || upd.text || '').trim();

    let rawText = btnId;
    let malformedCallback = false;
    if (!rawText) {
      if (isDirectBotCommandText(inlineText)) {
        rawText = inlineText;
      } else {
        malformedCallback = true;
        rawText = '__invalid_callback__';
        console.warn(
          `[Rubika] ReceiveQuery callback missing aux_data.button_id (chat=${chatId || '-'}, msg=${messageId || '-'}, keys=${Object.keys(upd).sort().join(',')})`,
        );
      }
    }

    const cbUid = rawUid
      ? `rbk_cb:${rawUid}:${messageId}:${senderId}:${rawText}`
      : eventTime
        ? `rbk_cb:${messageId}:${senderId}:${rawText}:${eventTime}`
        : `rbk_cb:${messageId}:${senderId}:${rawText}:${idx}`;

    return {
      updateId: cbUid,
      messageId,
      chatId,
      senderId,
      rawText,
      buttonId: btnId,
      eventTime,
      isCallback: true,
      malformedCallback,
      ignore: false,
    };
  }

  const msgObj = (upd.new_message ||
    upd.updated_message ||
    upd.message ||
    {}) as Record<string, unknown>;
  const btnId = extractButtonIdFromObj(msgObj) || extractButtonIdFromObj(upd);
  const messageId = String(msgObj.message_id || upd.message_id || '').trim();
  const chatId = String(rootChatId || msgObj.chat_id || '').trim();
  const senderId = String(msgObj.sender_id || upd.sender_id || chatId).trim();
  const eventTime = String(msgObj.time || upd.time || '').trim();
  const text = String(msgObj.text || upd.text || '').trim();
  const rawText = btnId || text;
  const baseUid = rawUid || messageId || `msg:${chatId}:${eventTime}:${idx}`;

  return {
    updateId: btnId
      ? rawUid || messageId
        ? `rbk_cb:${baseUid}:${btnId}`
        : `rbk_cb:${baseUid}:${btnId}:${idx}`
      : baseUid,
    messageId,
    chatId,
    senderId,
    rawText,
    buttonId: btnId,
    eventTime,
    isCallback: Boolean(btnId),
    malformedCallback: false,
    ignore: false,
  };
}

export async function sendRubikaReplyWithButtons(
  token: string,
  chatId: string,
  text: string,
  signal: AbortSignal,
  buttons?: Array<Array<BotInlineButton>> | null,
  opts?: { allowDegradedFallback?: boolean; fetchImpl?: typeof fetch },
): Promise<{ messageId: string; keypadMode: 'inline_keypad' | 'chat_keypad' | 'plain' }> {
  const fetchFn = opts?.fetchImpl || fetch;
  const allowDegradedFallback = Boolean(opts?.allowDegradedFallback);

  const sendAttempt = async (payload: Record<string, unknown>): Promise<string> => {
    let resp: Response;
    try {
      resp = await fetchFn(`https://botapi.rubika.ir/v3/${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      const msg = sanitizeBotTokenError(err instanceof Error ? err.message : String(err), token);
      const isTimeout =
        (err instanceof Error && err.name === 'AbortError') || msg.toLowerCase().includes('timeout');
      throw new RubikaRequestError(
        `خطای ${isTimeout ? 'Timeout' : 'شبکه'} در ارسال پیام روبیکا: ${msg}`,
        isTimeout ? 'timeout' : 'network',
      );
    }

    const body = (await resp.json().catch(() => ({}))) as {
      status?: string;
      status_det?: string;
      message?: string;
      data?: { message_id?: string };
      message_id?: string;
    };
    const statusUpper = String(body.status || '').toUpperCase();
    if (!resp.ok || (statusUpper && statusUpper !== 'OK')) {
      const detail = sanitizeBotTokenError(
        String(body.status_det || body.message || `Rubika HTTP ${resp.status}`),
        token,
      );
      if (resp.status === 429 || statusUpper.includes('TOO_REQUEST')) {
        const retryHeader = Number.parseInt(String(resp.headers.get('retry-after') || ''), 10);
        const retrySec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 5;
        throw new RubikaRequestError(
          `محدودیت نرخ درخواست روبیکا (${statusUpper || resp.status}): ${detail}`,
          'rate_limit',
          resp.status,
          statusUpper,
          Math.min(120, retrySec),
        );
      }
      if (
        resp.status === 401 ||
        resp.status === 403 ||
        statusUpper === 'INVALID_AUTH' ||
        statusUpper === 'INVALID_ACCESS' ||
        isPermanentBotAuthError(detail)
      ) {
        throw new RubikaRequestError(detail, 'auth', resp.status, statusUpper);
      }
      throw new RubikaRequestError(
        `خطای API روبیکا (${statusUpper || resp.status}): ${detail}`,
        'api',
        resp.status,
        statusUpper,
      );
    }
    return String(body.data?.message_id || body.message_id || '');
  };

  if (!buttons || buttons.length === 0) {
    const msgId = await sendAttempt({
      chat_id: chatId,
      text: text.slice(0, 4096),
      disable_notification: false,
    });
    return { messageId: msgId, keypadMode: 'plain' };
  }

  const inlineKeypad = buildRubikaInlineKeypad(buttons);
  try {
    const msgId = await sendAttempt({
      chat_id: chatId,
      text: text.slice(0, 4096),
      disable_notification: false,
      inline_keypad: inlineKeypad,
    });
    return { messageId: msgId, keypadMode: 'inline_keypad' };
  } catch (err) {
    const reqErr =
      err instanceof RubikaRequestError
        ? err
        : new RubikaRequestError(
            sanitizeBotTokenError(err instanceof Error ? err.message : String(err), token),
            'network',
          );
    console.error(
      `[Rubika][inline_keypad_error] chat=${chatId} kind=${reqErr.errorKind} detail=${reqErr.message}`,
    );
    if (!allowDegradedFallback || reqErr.errorKind !== 'api') {
      throw reqErr;
    }
    console.warn(
      `[Rubika] Explicit degraded chat_keypad fallback activated after logged inline_keypad API rejection: ${reqErr.message}`,
    );
    const msgId = await sendAttempt({
      chat_id: chatId,
      text: text.slice(0, 4096),
      disable_notification: false,
      chat_keypad_type: 'New',
      chat_keypad: buildRubikaChatKeypad(buttons),
    });
    return { messageId: msgId, keypadMode: 'chat_keypad' };
  }
}

export function resolveBotPollerOwnerMode(): 'auto' | 'django' | 'express' | 'disabled' {
  const disableFlag = (process.env.DISABLE_EXPRESS_BOT_POLLING || '').trim().toLowerCase();
  if (disableFlag === 'true' || disableFlag === '1') return 'django';
  const raw = (process.env.BOT_POLLER_OWNER || 'auto').trim().toLowerCase();
  if (raw === 'django' || raw === 'express' || raw === 'disabled' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

function getPollerLeaseFilePath(platform: BotPlatform, token: string): string {
  const digest = crypto.createHash('sha256').update(token.trim()).digest('hex').slice(0, 16);
  return path.join(os.tmpdir(), `kashaneh_bot_owner_${platform}_${digest}.json`);
}

interface PollerLeasePayload {
  owner: 'django' | 'express';
  platform: BotPlatform;
  instanceId: string;
  pid: number;
  updatedAtMs: number;
  ttlMs: number;
}

export function checkOrClaimExpressPollerOwnership(
  platform: BotPlatform,
  token: string,
  instanceId: string,
  ttlMs = 90_000,
): { allowed: boolean; reason: string } {
  const ownerMode = resolveBotPollerOwnerMode();
  if (ownerMode === 'disabled') {
    return { allowed: false, reason: 'BOT_POLLER_OWNER=disabled' };
  }
  if (ownerMode === 'django') {
    return { allowed: false, reason: 'مدیریت Polling ربات بر عهده سرویس Django است (BOT_POLLER_OWNER=django).' };
  }
  if (isPlaceholderBotToken(token)) {
    return { allowed: false, reason: 'missing_token' };
  }

  const leasePath = getPollerLeaseFilePath(platform, token);
  if (ownerMode === 'auto') {
    try {
      if (fs.existsSync(leasePath)) {
        const parsed = JSON.parse(fs.readFileSync(leasePath, 'utf-8')) as Partial<PollerLeasePayload>;
        const updatedAtMs = Number(parsed.updatedAtMs || 0);
        const existingTtl = Number(parsed.ttlMs || ttlMs);
        const isActive = updatedAtMs > 0 && Date.now() - updatedAtMs < existingTtl;
        if (isActive && parsed.instanceId && parsed.instanceId !== instanceId) {
          return {
            allowed: false,
            reason: `یک سرویس Polling فعال دیگر (${parsed.owner || 'external'}) در حال استفاده از این توکن است.`,
          };
        }
      }
    } catch {
      // Ignore corrupt lease file and re-claim below
    }
  }

  try {
    const payload: PollerLeasePayload = {
      owner: 'express',
      platform,
      instanceId,
      pid: process.pid,
      updatedAtMs: Date.now(),
      ttlMs,
    };
    const tmp = `${leasePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf-8');
    fs.renameSync(tmp, leasePath);
  } catch {
    // Non-fatal on restricted fs
  }
  return { allowed: true, reason: '' };
}

export function releaseExpressPollerOwnership(
  platform: BotPlatform,
  token: string,
  instanceId: string,
): void {
  if (isPlaceholderBotToken(token)) return;
  const leasePath = getPollerLeaseFilePath(platform, token);
  try {
    if (!fs.existsSync(leasePath)) return;
    const parsed = JSON.parse(fs.readFileSync(leasePath, 'utf-8')) as Partial<PollerLeasePayload>;
    if (parsed.instanceId === instanceId) {
      fs.unlinkSync(leasePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export class ExpressBotPollingManager {
  private controllers = new Map<BotPlatform, AbortController>();
  private activeTokenHashes = new Map<BotPlatform, string>();
  private activeTokens = new Map<BotPlatform, string>();
  private stopped = false;
  private readonly instanceId = `express:${process.pid}:${crypto.randomUUID().slice(0, 8)}`;
  private readonly seenRubikaEvents = new Map<string, number>();

  constructor(
    private readonly getConfig: (p: BotPlatform) => StoredBotRuntimeConfig,
    private readonly getCatalog: () => BotCatalogEntry[],
    private readonly getContact: () => BotContactContext,
    private readonly persist: () => void,
    private readonly proxyAccessor?: TelegramProxyContextAccessor,
    private readonly getAdTemplates?: () => StoredAdTemplate[],
    private readonly getAdContact?: () => AdContactContext,
  ) {}

  private isDuplicateRubikaEvent(eventKey: string, ttlMs: number): boolean {
    if (!eventKey) return false;
    const now = Date.now();
    for (const [k, exp] of this.seenRubikaEvents.entries()) {
      if (exp <= now) this.seenRubikaEvents.delete(k);
    }
    if (this.seenRubikaEvents.size >= 2000) {
      const oldest = this.seenRubikaEvents.keys().next().value;
      if (oldest) this.seenRubikaEvents.delete(oldest);
    }
    const existingExp = this.seenRubikaEvents.get(eventKey);
    if (existingExp && existingExp > now) {
      return true;
    }
    this.seenRubikaEvents.set(eventKey, now + ttlMs);
    return false;
  }

  start(): void {
    this.stopped = false;
    this.syncPlatform('telegram');
    this.syncPlatform('rubika');
  }

  stop(): void {
    this.stopped = true;
    for (const [platform, ctrl] of this.controllers.entries()) {
      ctrl.abort();
      const cfg = this.getConfig(platform);
      cfg.pollingActive = false;
      const oldToken = this.activeTokens.get(platform) || resolvePlatformEnvConfig(platform).token;
      releaseExpressPollerOwnership(platform, oldToken, this.instanceId);
      this.controllers.delete(platform);
      this.activeTokenHashes.delete(platform);
      this.activeTokens.delete(platform);
    }
    this.persist();
  }

  syncPlatform(platform: BotPlatform): void {
    if (this.stopped) return;
    if (platform === 'telegram_supplemental') {
      // Telethon MTProto runs inside the isolated Python worker (telegram_supplemental_bot).
      return;
    }
    const cfg = this.getConfig(platform);
    const envCfg = resolvePlatformEnvConfig(platform);
    const encryptionSecret = this.proxyAccessor?.getEncryptionSecret() || '';
    const tokenInfo = resolveExpressBotToken(cfg, encryptionSecret);
    const effectiveToken = tokenInfo.token;
    const tokenHash = effectiveToken
      ? crypto.createHash('sha256').update(effectiveToken).digest('hex')
      : '';
    const shouldRun = Boolean((cfg.enabled || envCfg.envEnabled) && tokenInfo.hasToken);
    const existing = this.controllers.get(platform);

    if (!shouldRun) {
      if (existing) {
        existing.abort();
        this.controllers.delete(platform);
        const oldToken = this.activeTokens.get(platform) || effectiveToken;
        releaseExpressPollerOwnership(platform, oldToken, this.instanceId);
        this.activeTokenHashes.delete(platform);
        this.activeTokens.delete(platform);
      }
      if (cfg.pollingActive || cfg.connectionStatus === 'connected' || cfg.connectionStatus === 'connecting') {
        cfg.pollingActive = false;
        cfg.connectionStatus = tokenInfo.hasToken
          ? 'disconnected'
          : cfg.enabled || envCfg.envEnabled
            ? 'error'
            : 'disconnected';
        this.persist();
      }
      return;
    }

    // Isolated hot-reload if token changed for this specific platform only
    if (existing && this.activeTokenHashes.get(platform) !== tokenHash) {
      existing.abort();
      this.controllers.delete(platform);
      const oldToken = this.activeTokens.get(platform) || '';
      if (oldToken) {
        releaseExpressPollerOwnership(platform, oldToken, this.instanceId);
      }
      this.activeTokenHashes.delete(platform);
      this.activeTokens.delete(platform);
    }

    const currentController = this.controllers.get(platform);
    const ownerCheck = checkOrClaimExpressPollerOwnership(
      platform,
      effectiveToken,
      this.instanceId,
      Math.max(90_000, envCfg.heartbeatTtlSeconds * 1000),
    );
    if (!ownerCheck.allowed) {
      if (currentController) {
        currentController.abort();
        this.controllers.delete(platform);
        this.activeTokenHashes.delete(platform);
        this.activeTokens.delete(platform);
      }
      console.info(`[Bots] Express skipped polling ${platform}: ${ownerCheck.reason}`);
      cfg.pollingActive = false;
      cfg.lastReport = ownerCheck.reason;
      this.persist();
      return;
    }

    if (currentController) {
      return;
    }

    const ctrl = new AbortController();
    this.controllers.set(platform, ctrl);
    this.activeTokenHashes.set(platform, tokenHash);
    this.activeTokens.set(platform, effectiveToken);
    if (platform === 'telegram') {
      void this.runTelegramLoop(ctrl.signal, effectiveToken);
    } else {
      void this.runRubikaLoop(ctrl.signal, effectiveToken);
    }
  }

  private async runTelegramLoop(signal: AbortSignal, token: string): Promise<void> {
    const cfg = this.getConfig('telegram');
    let envCfg = resolvePlatformEnvConfig('telegram');
    let handshaked = false;
    let backoffMs = 3000;

    const heartbeatTimer = setInterval(() => {
      if (signal.aborted || this.stopped) return;
      checkOrClaimExpressPollerOwnership('telegram', token, this.instanceId);
      if (cfg.pollingActive || cfg.connectionStatus === 'connecting') {
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();
      }
    }, 15_000);

    try {
      while (!signal.aborted && !this.stopped && !handshaked) {
        const ownership = checkOrClaimExpressPollerOwnership('telegram', token, this.instanceId);
        if (!ownership.allowed) {
          cfg.pollingActive = false;
          cfg.lastReport = ownership.reason;
          this.persist();
          return;
        }
        cfg.connectionStatus = 'connecting';
        cfg.pollingActive = false;
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();

        try {
          await executeExpressTelegramCall({
            operationName: 'clear_webhook',
            idempotent: true,
            accessor: this.proxyAccessor,
            fn: (proxyUrl) =>
              telegramHttpJsonRequest({
                path: `/bot${token}/deleteWebhook`,
                method: 'POST',
                body: { drop_pending_updates: false },
                proxyUrl,
                signal,
              }),
          });
          const me = await verifyTelegramBotApi(token, this.proxyAccessor);
          cfg.botUsername = me.username;
          cfg.lastSuccessfulApiAt = new Date().toISOString();
          cfg.lastErrorMessage = '';
          await executeExpressTelegramCall({
            operationName: 'set_commands',
            idempotent: true,
            accessor: this.proxyAccessor,
            fn: (proxyUrl) =>
              telegramHttpJsonRequest({
                path: `/bot${token}/setMyCommands`,
                method: 'POST',
                body: {
                  commands: [
                    { command: 'start', description: 'شروع و منوی اصلی کاشانه' },
                    { command: 'latest', description: 'جدیدترین املاک ثبت شده' },
                    { command: 'sale', description: 'املاک خرید و فروش و پیش خرید' },
                    { command: 'rent', description: 'املاک رهن و اجاره' },
                    { command: 'search', description: 'جستجوی ملک بر اساس محله یا کد' },
                    { command: 'contact', description: 'اطلاعات تماس و دفتر مرکزی' },
                    { command: 'about', description: 'درباره املاک کاشانه' },
                    ...(cfg.addToChannelEnabled !== false
                      ? [{ command: 'add_channel', description: 'افزودن ربات به کانال' }]
                      : []),
                  ],
                },
                proxyUrl,
                signal,
              }),
          }).catch(() => undefined);
          handshaked = true;
        } catch (err) {
          if (signal.aborted || this.stopped) return;
          const now = new Date().toISOString();
          const msg = sanitizeBotTokenError(err instanceof Error ? err.message : String(err), token);
          cfg.connectionStatus = 'error';
          cfg.pollingActive = false;
          cfg.lastErrorAt = now;
          cfg.lastErrorMessage = msg;
          cfg.lastReport = msg;
          this.persist();
          if (isPermanentBotAuthError(msg)) {
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          backoffMs = Math.min(45_000, backoffMs * 2);
        }
      }

      if (signal.aborted || this.stopped) return;

      let offset = Number(cfg.updateOffset || 0) || 0;
      cfg.connectionStatus = 'connected';
      cfg.pollingActive = true;
      cfg.lastHeartbeatAt = new Date().toISOString();
      cfg.lastReport = `سرویس Long Polling تلگرام فعال است (${cfg.botUsername || 'telegram'}).`;
      this.persist();

      while (!signal.aborted && !this.stopped) {
        envCfg = resolvePlatformEnvConfig('telegram');
        const ownership = checkOrClaimExpressPollerOwnership('telegram', token, this.instanceId);
        if (!ownership.allowed) {
          console.warn(`[Bots] Telegram polling relinquished in Express: ${ownership.reason}`);
          cfg.pollingActive = false;
          cfg.lastReport = ownership.reason;
          this.persist();
          break;
        }
        try {
          const pollResp = await executeExpressTelegramCall({
            operationName: 'get_updates',
            idempotent: true,
            accessor: this.proxyAccessor,
            fn: async (proxyUrl) => {
              const r = await telegramHttpJsonRequest<{
                ok?: boolean;
                description?: string;
                result?: Array<Record<string, unknown>>;
              }>({
                path: `/bot${token}/getUpdates`,
                method: 'POST',
                body: {
                  offset: offset > 0 ? offset : undefined,
                  timeout: envCfg.longPollTimeoutSeconds,
                  limit: 50,
                  allowed_updates: ['message', 'callback_query', 'my_chat_member'],
                },
                proxyUrl,
                timeoutMs: (envCfg.longPollTimeoutSeconds + 10) * 1000,
                signal,
              });
              if (r.status < 200 || r.status >= 300 || !r.data?.ok) {
                throw new Error(r.data?.description || `Telegram HTTP ${r.status}`);
              }
              return r.data;
            },
          });

          const now = new Date().toISOString();
          cfg.connectionStatus = 'connected';
          cfg.pollingActive = true;
          cfg.lastHeartbeatAt = now;
          cfg.lastSuccessfulApiAt = now;
          cfg.lastErrorMessage = '';
          backoffMs = 3000;

          const updates = Array.isArray(pollResp.result) ? pollResp.result : [];
          for (const upd of updates) {
            const updateId = Number(upd.update_id || 0);
            if (updateId >= offset) {
              offset = updateId + 1;
              cfg.updateOffset = String(offset);
            }

            if (upd.my_chat_member && typeof upd.my_chat_member === 'object') {
              const mcmRes = handleExpressTelegramMyChatMember(
                cfg,
                upd.my_chat_member as Record<string, unknown>,
              );
              if (mcmRes.handled && mcmRes.notifyChatId && mcmRes.message) {
                await executeExpressTelegramCall({
                  operationName: 'send_reply',
                  idempotent: false,
                  accessor: this.proxyAccessor,
                  fn: (proxyUrl) =>
                    telegramHttpJsonRequest({
                      path: `/bot${token}/sendMessage`,
                      method: 'POST',
                      body: {
                        chat_id: mcmRes.notifyChatId,
                        text: mcmRes.message,
                        disable_web_page_preview: true,
                      },
                      proxyUrl,
                      signal,
                    }),
                }).catch(() => undefined);
              }
              continue;
            }

            let chatId = '';
            let senderId = '';
            let rawText = '';
            let isCallback = false;

            const cb = upd.callback_query as Record<string, unknown> | undefined;
            const msg = (upd.message || cb?.message) as Record<string, unknown> | undefined;
            const chat = msg?.chat as Record<string, unknown> | undefined;
            const from = (cb?.from || msg?.from) as Record<string, unknown> | undefined;

            if (chat?.id !== undefined) chatId = String(chat.id);
            if (from?.id !== undefined) senderId = String(from.id);
            if (cb?.data) {
              rawText = String(cb.data);
              isCallback = true;
              if (cb.id) {
                void executeExpressTelegramCall({
                  operationName: 'answer_callback_query',
                  idempotent: true,
                  accessor: this.proxyAccessor,
                  fn: (proxyUrl) =>
                    telegramHttpJsonRequest({
                      path: `/bot${token}/answerCallbackQuery`,
                      method: 'POST',
                      body: { callback_query_id: String(cb.id) },
                      proxyUrl,
                      signal,
                    }),
                }).catch(() => undefined);
              }
            } else if (msg?.text) {
              rawText = String(msg.text);
            }

            if (chatId && rawText) {
              cfg.lastMessageReceivedAt = new Date().toISOString();
              const reply = buildBotReplyWithButtons({
                platform: 'telegram',
                cfg,
                senderId: senderId || chatId,
                chatId,
                rawText,
                isCallback,
                catalog: this.getCatalog(),
                contact: this.getContact(),
                adTemplates: this.getAdTemplates?.(),
                adContactCtx: this.getAdContact?.(),
              });
              if (reply.pendingChannelVerifyRef) {
                const encryptionSecret = this.proxyAccessor?.getEncryptionSecret() || '';
                const vRes = await verifyAndRecordExpressBotChannel({
                  cfg,
                  channelRef: reply.pendingChannelVerifyRef,
                  setAsDestination: false,
                  addedVia: 'bot_command',
                  encryptionSecret,
                  proxyAccessor: this.proxyAccessor,
                });
                reply.text = vRes.ok
                  ? `کانال «${vRes.channel.title}» (${vRes.channel.username || vRes.channel.chat_id}) با موفقیت بررسی و متصل شد.\nمی توانید از پنل مدیریت املاک کاشانه این کانال را به عنوان مقصد اصلی انتخاب کنید.`
                  : `عدم تایید کامل کانال «${vRes.channel.title}»:\n${vRes.error}\n\nلطفا ربات را با دسترسی ارسال پیام به عنوان مدیر کانال تنظیم کرده و دوباره امتحان کنید.`;
                reply.buttons = vRes.ok
                  ? getBotMenuButtons('main', cfg.allowedAdminIds.includes((senderId || chatId).trim()), cfg.addToChannelEnabled !== false)
                  : [
                      [{ text: 'تلاش مجدد ثبت کانال', callback_data: 'cmd:add_channel_manual' }],
                      [{ text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' }],
                    ];
              }
              const sendResp = await executeExpressTelegramCall({
                operationName: 'send_reply',
                idempotent: false,
                accessor: this.proxyAccessor,
                fn: (proxyUrl) =>
                  telegramHttpJsonRequest({
                    path: `/bot${token}/sendMessage`,
                    method: 'POST',
                    body: {
                      chat_id: chatId,
                      text: reply.text,
                      disable_web_page_preview: true,
                      ...(reply.buttons
                        ? { reply_markup: { inline_keyboard: reply.buttons } }
                        : {}),
                    },
                    proxyUrl,
                    signal,
                  }),
              });
              if (sendResp.status >= 200 && sendResp.status < 300) {
                cfg.lastMessageRepliedAt = new Date().toISOString();
              }
            }
          }
          this.persist();
        } catch (err) {
          if (signal.aborted || this.stopped) break;
          const now = new Date().toISOString();
          const errText = sanitizeBotTokenError(
            err instanceof Error ? err.message : String(err),
            token,
          );
          cfg.connectionStatus = 'error';
          cfg.pollingActive = false;
          cfg.lastErrorAt = now;
          cfg.lastErrorMessage = errText;
          cfg.lastReport = errText;
          this.persist();
          if (isPermanentBotAuthError(errText)) break;
          await new Promise((resolve) => setTimeout(resolve, envCfg.pollingIntervalMs));
        }
      }
    } finally {
      clearInterval(heartbeatTimer);
      cfg.pollingActive = false;
      releaseExpressPollerOwnership('telegram', token, this.instanceId);
      if (this.controllers.get('telegram')?.signal === signal) {
        this.controllers.delete('telegram');
      }
      this.persist();
    }
  }

  private async runRubikaLoop(signal: AbortSignal, token: string): Promise<void> {
    const cfg = this.getConfig('rubika');
    let envCfg = resolvePlatformEnvConfig('rubika');
    let handshaked = false;
    let backoffMs = 3000;

    const heartbeatTimer = setInterval(() => {
      if (signal.aborted || this.stopped) return;
      checkOrClaimExpressPollerOwnership('rubika', token, this.instanceId);
      if (cfg.pollingActive || cfg.connectionStatus === 'connecting') {
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();
      }
    }, 15_000);

    try {
      while (!signal.aborted && !this.stopped && !handshaked) {
        const ownership = checkOrClaimExpressPollerOwnership('rubika', token, this.instanceId);
        if (!ownership.allowed) {
          cfg.pollingActive = false;
          cfg.lastReport = ownership.reason;
          this.persist();
          return;
        }
        cfg.connectionStatus = 'connecting';
        cfg.pollingActive = false;
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();

        try {
          const me = await verifyRubikaBotApi(token);
          cfg.botUsername = me.username;
          cfg.lastSuccessfulApiAt = new Date().toISOString();
          cfg.lastErrorMessage = '';
          await fetch(`https://botapi.rubika.ir/v3/${token}/setCommands`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bot_commands: [
                { command: 'start', description: 'شروع و منوی اصلی کاشانه' },
                { command: 'latest', description: 'جدیدترین املاک ثبت شده' },
                { command: 'sale', description: 'املاک خرید و فروش و پیش خرید' },
                { command: 'rent', description: 'املاک رهن و اجاره' },
                { command: 'search', description: 'جستجوی ملک بر اساس محله یا کد' },
                { command: 'contact', description: 'اطلاعات تماس و دفتر مرکزی' },
                { command: 'about', description: 'درباره املاک کاشانه' },
                ...(cfg.addToChannelEnabled !== false
                  ? [{ command: 'add_channel', description: 'افزودن ربات به کانال' }]
                  : []),
              ],
            }),
            signal,
          }).catch(() => undefined);
          handshaked = true;
        } catch (err) {
          if (signal.aborted || this.stopped) return;
          const now = new Date().toISOString();
          const msg = sanitizeBotTokenError(err instanceof Error ? err.message : String(err), token);
          cfg.connectionStatus = 'error';
          cfg.pollingActive = false;
          cfg.lastErrorAt = now;
          cfg.lastErrorMessage = msg;
          cfg.lastReport = msg;
          this.persist();
          if (isPermanentBotAuthError(msg)) {
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          backoffMs = Math.min(45_000, backoffMs * 2);
        }
      }

      if (signal.aborted || this.stopped) return;

      cfg.connectionStatus = 'connected';
      cfg.pollingActive = true;
      cfg.lastHeartbeatAt = new Date().toISOString();
      cfg.lastReport = `سرویس دریافت پیام روبیکا فعال است (${cfg.botUsername || 'rubika'}).`;
      this.persist();

      while (!signal.aborted && !this.stopped) {
        envCfg = resolvePlatformEnvConfig('rubika');
        const ownership = checkOrClaimExpressPollerOwnership('rubika', token, this.instanceId);
        if (!ownership.allowed) {
          console.warn(`[Bots] Rubika polling relinquished in Express: ${ownership.reason}`);
          cfg.pollingActive = false;
          cfg.lastReport = ownership.reason;
          this.persist();
          break;
        }
        try {
          const body: Record<string, unknown> = { limit: 50 };
          if (cfg.updateOffset) body.offset_id = cfg.updateOffset;
          const resp = await fetch(`https://botapi.rubika.ir/v3/${token}/getUpdates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal,
          });
          const payload = (await resp.json().catch(() => ({}))) as {
            status?: string;
            status_det?: string;
            message?: string;
            data?: { updates?: Array<Record<string, unknown>>; next_offset_id?: string };
          };
          const statusUpper = String(payload.status || '').toUpperCase();
          if (!resp.ok || (statusUpper && statusUpper !== 'OK')) {
            const detail = sanitizeBotTokenError(
              String(payload.status_det || payload.message || `Rubika HTTP ${resp.status}`),
              token,
            );
            if (resp.status === 429 || statusUpper.includes('TOO_REQUEST')) {
              const retryHeader = Number.parseInt(String(resp.headers.get('retry-after') || ''), 10);
              const retrySec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 5;
              throw new RubikaRequestError(detail, 'rate_limit', resp.status, statusUpper, Math.min(120, retrySec));
            }
            throw new RubikaRequestError(
              detail,
              resp.status === 401 ||
                resp.status === 403 ||
                statusUpper === 'INVALID_AUTH' ||
                statusUpper === 'INVALID_ACCESS' ||
                isPermanentBotAuthError(detail)
                ? 'auth'
                : 'api',
              resp.status,
              statusUpper,
            );
          }

          const now = new Date().toISOString();
          cfg.connectionStatus = 'connected';
          cfg.pollingActive = true;
          cfg.lastHeartbeatAt = now;
          cfg.lastSuccessfulApiAt = now;
          cfg.lastErrorMessage = '';
          backoffMs = 3000;

          const data = payload.data || {};
          const updates = Array.isArray(data.updates) ? data.updates : [];
          let handledAny = false;
          let lastReplyError = '';

          for (let idx = 0; idx < updates.length; idx += 1) {
            const upd = updates[idx];
            if (!upd || typeof upd !== 'object') continue;
            const parsed = parseRubikaIncomingUpdate(upd, idx);
            if (parsed.ignore || !parsed.chatId || (!parsed.rawText && !parsed.malformedCallback)) {
              continue;
            }
            const dedupKey = parsed.isCallback
              ? `${parsed.updateId}:${parsed.rawText}`
              : parsed.updateId;
            const dedupTtlMs = parsed.isCallback ? 30_000 : 300_000;
            if (this.isDuplicateRubikaEvent(dedupKey, dedupTtlMs)) {
              continue;
            }

            cfg.lastMessageReceivedAt = new Date().toISOString();
            const reply = buildBotReplyWithButtons({
              platform: 'rubika',
              cfg,
              senderId: parsed.senderId || parsed.chatId,
              chatId: parsed.chatId,
              rawText: parsed.rawText,
              isCallback: parsed.isCallback,
              malformedCallback: parsed.malformedCallback,
              catalog: this.getCatalog(),
              contact: this.getContact(),
              adTemplates: this.getAdTemplates?.(),
              adContactCtx: this.getAdContact?.(),
            });
            if (reply.pendingChannelVerifyRef) {
              const encryptionSecret = this.proxyAccessor?.getEncryptionSecret() || '';
              const vRes = await verifyAndRecordExpressBotChannel({
                cfg,
                channelRef: reply.pendingChannelVerifyRef,
                setAsDestination: false,
                addedVia: 'bot_command',
                encryptionSecret,
                proxyAccessor: this.proxyAccessor,
              });
              reply.text = vRes.ok
                ? `کانال «${vRes.channel.title}» (${vRes.channel.username || vRes.channel.chat_id}) با موفقیت بررسی و متصل شد.\nمی توانید از پنل مدیریت املاک کاشانه این کانال را به عنوان مقصد اصلی انتخاب کنید.`
                : `عدم تایید کامل کانال «${vRes.channel.title}»:\n${vRes.error}\n\nلطفا ربات را با دسترسی ارسال پیام به عنوان مدیر کانال تنظیم کرده و دوباره امتحان کنید.`;
              reply.buttons = vRes.ok
                ? getBotMenuButtons('main', cfg.allowedAdminIds.includes((parsed.senderId || parsed.chatId).trim()), cfg.addToChannelEnabled !== false)
                : [
                    [{ text: 'تلاش مجدد ثبت کانال', callback_data: 'cmd:add_channel_manual' }],
                    [{ text: 'بازگشت به منوی اصلی', callback_data: 'nav:main' }],
                  ];
            }
            try {
              await sendRubikaReplyWithButtons(token, parsed.chatId, reply.text, signal, reply.buttons);
              cfg.lastMessageRepliedAt = new Date().toISOString();
              handledAny = true;
            } catch (replyErr) {
              const rErr =
                replyErr instanceof RubikaRequestError
                  ? replyErr
                  : new RubikaRequestError(
                      sanitizeBotTokenError(
                        replyErr instanceof Error ? replyErr.message : String(replyErr),
                        token,
                      ),
                      'network',
                    );
              if (
                rErr.errorKind === 'auth' ||
                rErr.errorKind === 'network' ||
                rErr.errorKind === 'timeout' ||
                rErr.errorKind === 'rate_limit'
              ) {
                throw rErr;
              }
              lastReplyError = rErr.message;
              console.error(
                `[Rubika] Per-update API reply failure chat=${parsed.chatId} cmd=${reply.command}: ${rErr.message}`,
              );
            }
          }

          if (data.next_offset_id && String(data.next_offset_id).trim()) {
            cfg.updateOffset = String(data.next_offset_id).trim();
          }
          if (lastReplyError) {
            cfg.lastErrorAt = new Date().toISOString();
            cfg.lastErrorMessage = lastReplyError;
            cfg.lastReport = `خطا در ارسال پاسخ یا دکمه های روبیکا: ${lastReplyError}`;
          } else if (handledAny) {
            cfg.lastReport = `آخرین پیام یا کلیک روبیکا پاسخ داده شد (${cfg.botUsername || 'rubika'}).`;
          }
          this.persist();
        } catch (err) {
          if (signal.aborted || this.stopped) break;
          const now = new Date().toISOString();
          const errText = sanitizeBotTokenError(
            err instanceof Error ? err.message : String(err),
            token,
          );
          const rateWaitMs =
            err instanceof RubikaRequestError && err.errorKind === 'rate_limit' && err.retryAfterSec
              ? err.retryAfterSec * 1000
              : 0;
          cfg.connectionStatus = 'error';
          cfg.pollingActive = false;
          cfg.lastErrorAt = now;
          cfg.lastErrorMessage = errText;
          cfg.lastReport = errText;
          this.persist();
          if (isPermanentBotAuthError(errText)) break;
          await new Promise((resolve) => setTimeout(resolve, Math.max(backoffMs, rateWaitMs)));
          backoffMs = Math.min(45_000, backoffMs * 2);
          continue;
        }
        await new Promise((resolve) => setTimeout(resolve, envCfg.pollingIntervalMs));
      }
    } finally {
      clearInterval(heartbeatTimer);
      cfg.pollingActive = false;
      releaseExpressPollerOwnership('rubika', token, this.instanceId);
      if (this.controllers.get('rubika')?.signal === signal) {
        this.controllers.delete('rubika');
      }
      this.persist();
    }
  }
}
