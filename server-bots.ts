export type BotPlatform = 'telegram' | 'rubika';
export type BotConnectionStatus = 'connected' | 'connecting' | 'disconnected' | 'error' | 'pending_config';

export interface StoredBotCommand {
  id: string;
  command: string;
  description: string;
  enabled: boolean;
}

export interface StoredBotRuntimeConfig {
  id: string;
  platform: BotPlatform;
  name: string;
  enabled: boolean;
  connectionStatus: BotConnectionStatus;
  destination: string;
  secondaryDestination: string;
  autoShareFeatured: boolean;
  notifyOnPriceChange: boolean;
  includePriceInCaption: boolean;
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
  status: string;
  isFeatured?: boolean;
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
  pollingActive: boolean;
}

const DEFAULT_BOT_COMMANDS: StoredBotCommand[] = [
  { id: 'cmd-search', command: '/search', description: 'جستجوی ملک بر اساس محله یا کد فایل', enabled: true },
  { id: 'cmd-latest', command: '/latest', description: 'جدیدترین املاک ثبت شده', enabled: true },
  { id: 'cmd-sale', command: '/sale', description: 'املاک خرید و فروش و پیش خرید', enabled: true },
  { id: 'cmd-rent', command: '/rent', description: 'املاک رهن و اجاره', enabled: true },
  { id: 'cmd-contact', command: '/contact', description: 'اطلاعات تماس و نشانی دفتر مرکزی', enabled: true },
  { id: 'cmd-about', command: '/about', description: 'معرفی املاک کاشانه', enabled: true },
];

export const BOT_INLINE_MENU_BUTTONS: Array<Array<{ text: string; callback_data: string }>> = [
  [
    { text: 'جدیدترین املاک', callback_data: 'menu:/latest' },
    { text: 'جستجوی ملک', callback_data: 'menu:/search' },
  ],
  [
    { text: 'خرید و فروش', callback_data: 'menu:/sale' },
    { text: 'رهن و اجاره', callback_data: 'menu:/rent' },
  ],
  [
    { text: 'تماس با دفتر', callback_data: 'menu:/contact' },
    { text: 'درباره کاشانه', callback_data: 'menu:/about' },
  ],
];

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
  return out.slice(0, 500);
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
      : (process.env.RUBIKA_BOT_TOKEN || '').trim();
  const envEnabled =
    platform === 'telegram'
      ? (process.env.TELEGRAM_BOT_ENABLED || '').trim().toLowerCase() === 'true'
      : (process.env.RUBIKA_BOT_ENABLED || '').trim().toLowerCase() === 'true';
  const defaultDestination =
    platform === 'telegram'
      ? (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim()
      : (process.env.RUBIKA_DEFAULT_TARGET_ID || '').trim();
  const rawAdmins =
    platform === 'telegram'
      ? process.env.TELEGRAM_ADMIN_IDS || ''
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

export function evaluateExpressBotState(
  cfg: StoredBotRuntimeConfig,
  nowMs: number = Date.now(),
): BotEvaluationResult {
  const envCfg = resolvePlatformEnvConfig(cfg.platform);
  const tokenConfigured = !isPlaceholderBotToken(envCfg.token);
  const effectiveEnabled = Boolean(cfg.enabled || envCfg.envEnabled);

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
      pollingActive: false,
    };
  }

  if (!tokenConfigured) {
    return {
      connectionStatus: 'error',
      statusReason: 'توکن ربات در فایل env تنظیم نشده یا دارای مقدار نمونه است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: false,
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
      pollingActive: false,
    };
  }

  if (cfg.connectionStatus === 'connecting' && heartbeatFresh) {
    return {
      connectionStatus: 'connecting',
      statusReason: 'سرویس دریافت پیام در حال برقراری اتصال اولیه با سرور پیام رسان است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      pollingActive: false,
    };
  }

  if (cfg.pollingActive && heartbeatFresh && Boolean(cfg.lastSuccessfulApiAt)) {
    return {
      connectionStatus: 'connected',
      statusReason: 'سرویس دریافت پیام (Long Polling) فعال و پاسخگویی برقرار است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      pollingActive: true,
    };
  }

  if (cfg.lastSuccessfulApiAt) {
    return {
      connectionStatus: 'disconnected',
      statusReason:
        'اتصال API تایید شده است، اما سرویس دریافت پیام (Listener) فعال نیست یا Heartbeat منقضی شده است.',
      envEnabled: envCfg.envEnabled,
      tokenConfigured: true,
      pollingActive: false,
    };
  }

  return {
    connectionStatus: 'disconnected',
    statusReason: 'توکن ثبت شده است، اما سرویس دریافت پیام هنوز راه اندازی نشده است.',
    envEnabled: envCfg.envEnabled,
    tokenConfigured: true,
    pollingActive: false,
  };
}

export function serializeBotConfigForAdmin(cfg: StoredBotRuntimeConfig) {
  const evaluated = evaluateExpressBotState(cfg);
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
    allowed_admin_ids: cfg.allowedAdminIds,
    commands_config: cfg.commands,
    last_published_at: cfg.lastPublishedAt,
    last_report: cfg.lastReport,
    token_configured: evaluated.tokenConfigured,
    polling_active: evaluated.pollingActive,
    bot_username: cfg.botUsername,
    last_heartbeat_at: cfg.lastHeartbeatAt,
    last_successful_api_at: cfg.lastSuccessfulApiAt,
    last_message_received_at: cfg.lastMessageReceivedAt,
    last_message_replied_at: cfg.lastMessageRepliedAt,
    last_error_at: cfg.lastErrorAt,
    last_error_message: cfg.lastErrorMessage,
    updated_at: cfg.updatedAt,
  };
}

export async function verifyTelegramBotApi(token: string): Promise<{
  username: string;
  firstName: string;
  webhookUrl: string;
}> {
  const meResp = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
    method: 'GET',
    signal: AbortSignal.timeout(10000),
  });
  const meJson = (await meResp.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
    result?: { username?: string; first_name?: string };
  };
  if (!meResp.ok || !meJson.ok || !meJson.result) {
    throw new Error(sanitizeBotTokenError(meJson.description || `Telegram HTTP ${meResp.status}`, token));
  }

  let webhookUrl = '';
  try {
    const whResp = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    const whJson = (await whResp.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: { url?: string };
    };
    if (whResp.ok && whJson.ok && whJson.result?.url) {
      webhookUrl = String(whJson.result.url);
    }
  } catch {
    // Non-fatal
  }

  return {
    username: String(meJson.result.username || ''),
    firstName: String(meJson.result.first_name || ''),
    webhookUrl,
  };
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
    username: String(data.username || ''),
    firstName: String(data.bot_title || ''),
    webhookUrl: '',
  };
}

export function parseIncomingBotText(rawText: string): { command: string; queryText: string } {
  const text = (rawText || '').trim();
  if (!text) return { command: '/start', queryText: '' };

  if (text.startsWith('menu:')) {
    const cmd = text.slice(5).trim().split(/\s+/)[0].toLowerCase();
    return { command: cmd || '/start', queryText: '' };
  }

  if (text.startsWith('/')) {
    const parts = text.split(/\s+/);
    let cmd = (parts[0] || '/start').toLowerCase();
    if (cmd.includes('@')) cmd = cmd.split('@')[0];
    const queryText = parts.slice(1).join(' ').trim();
    return { command: cmd, queryText };
  }

  const normalized = text.replace(/\s+/g, ' ').trim();
  const aliasMap: Record<string, string> = {
    'شروع': '/start',
    'منو': '/start',
    'منوی اصلی': '/start',
    'راهنما': '/help',
    'جدیدترین': '/latest',
    'جدیدترین املاک': '/latest',
    'خرید و فروش': '/sale',
    'فروش و خرید': '/sale',
    'رهن و اجاره': '/rent',
    'تماس با ما': '/contact',
    'تماس با دفتر': '/contact',
    'درباره ما': '/about',
    'درباره کاشانه': '/about',
    'جستجو': '/search',
    'جستجوی ملک': '/search',
  };
  if (aliasMap[normalized]) {
    return { command: aliasMap[normalized], queryText: '' };
  }

  return { command: '/search', queryText: normalized };
}

function formatCatalogItemCaption(item: BotCatalogEntry, includePrice: boolean, publicSiteUrl: string): string {
  const priceText = !includePrice
    ? 'برای استعلام قیمت با دفتر تماس بگیرید'
    : item.dealType === 'rent' || item.dealType === 'mortgage'
      ? `رهن: ${item.deposit.toLocaleString('fa-IR')} تومان | اجاره: ${item.monthlyRent.toLocaleString('fa-IR')} تومان`
      : item.price > 0
        ? `قیمت: ${item.price.toLocaleString('fa-IR')} تومان`
        : 'قیمت توافقی';

  const lines = [
    `کد فایل: ${item.code}`,
    `${item.title}`,
    `موقعیت عمومی: ${item.city}${item.district ? `، ${item.district}` : ''}`,
    item.area ? `متراژ: ${item.area.toLocaleString('fa-IR')} متر` : '',
    priceText,
    publicSiteUrl ? `مشاهده در سایت: ${publicSiteUrl.replace(/\/+$/, '')}/properties/${item.code}` : '',
  ].filter(Boolean);

  return lines.join('\n');
}

export function buildBotReplyPayload(params: {
  platform: BotPlatform;
  cfg: StoredBotRuntimeConfig;
  senderId: string;
  rawText: string;
  catalog: BotCatalogEntry[];
  contact: BotContactContext;
}): string {
  const { platform, cfg, senderId, rawText, catalog, contact } = params;
  const { command, queryText } = parseIncomingBotText(rawText);
  const envCfg = resolvePlatformEnvConfig(platform);
  const allowedAdmins = new Set<string>([
    ...cfg.allowedAdminIds.map((x) => x.trim()),
    ...envCfg.adminIds.map((x) => x.trim()),
  ]);
  const isAdmin = allowedAdmins.has(senderId.trim());

  if (command.startsWith('/admin')) {
    if (!isAdmin) {
      return 'شناسه شما مجوز دسترسی به منوی مدیریت ربات را ندارد.';
    }
    const activeCount = catalog.filter((p) => p.status === 'active').length;
    const evalState = evaluateExpressBotState(cfg);
    return [
      `وضعیت سرویس ربات: ${evalState.connectionStatus}`,
      `تعداد املاک فعال: ${activeCount}`,
      `تنظیم توکن: ${evalState.tokenConfigured ? 'بله' : 'خیر'}`,
    ].join('\n');
  }

  const cmdRule = cfg.commands.find((c) => c.command.toLowerCase() === command);
  if (cmdRule && !cmdRule.enabled && !['/start', '/help', '/menu'].includes(command)) {
    return 'این دستور در تنظیمات پنل مدیریت ربات به صورت موقت غیرفعال شده است.';
  }

  if (command === '/start' || command === '/help' || command === '/menu') {
    const lines = [
      `سلام! به ربات رسمی ${contact.brandName || 'املاک کاشانه'} خوش آمدید.`,
      '',
      'از طریق این ربات می توانید جدیدترین فایل های ملکی تبریز و آذربایجان شرقی را مشاهده یا جستجو کنید:',
      '/latest - جدیدترین املاک ثبت شده',
      '/sale - فایل های خرید و فروش و پیش خرید',
      '/rent - فایل های رهن و اجاره',
      '/search <نام محله یا کد فایل> - جستجوی سریع ملک',
      '/contact - اطلاعات تماس و نشانی دفتر مرکزی',
      '/about - معرفی مجموعه املاک کاشانه',
      '',
      contact.publicSiteUrl ? `وب سایت رسمی: ${contact.publicSiteUrl}` : '',
      isAdmin ? 'دستورهای مدیریتی برای حساب شما فعال است: /admin_status' : '',
    ].filter(Boolean);
    return lines.join('\n');
  }

  if (command === '/contact') {
    return [
      `اطلاعات تماس ${contact.brandName || 'املاک کاشانه'}`,
      `تلفن ثابت: ${contact.mainPhone || '-'}`,
      `پشتیبانی: ${contact.supportPhone || '-'}`,
      `نشانی دفتر: ${contact.officeAddress || '-'}`,
      `ساعات کاری: ${contact.workingHours || '-'}`,
    ].join('\n');
  }

  if (command === '/about') {
    return [contact.aboutHeading || 'درباره املاک کاشانه', contact.aboutSummary || ''].filter(Boolean).join('\n\n');
  }

  if (command === '/search' && !queryText) {
    return [
      'برای جستجوی ملک، دستور /search را همراه با نام محله، نوع ملک یا کد فایل ارسال کنید.',
      'مثال:',
      '/search ولیعصر',
      '/search APT-1042',
      '',
      'یا می توانید مستقیما نام محله مورد نظر را بنویسید.',
    ].join('\n');
  }

  let items = catalog.filter((p) => p.status === 'active');
  if (command === '/sale') {
    items = items.filter((p) => p.dealType === 'sale' || p.dealType === 'presale');
  } else if (command === '/rent') {
    items = items.filter((p) => p.dealType === 'rent' || p.dealType === 'mortgage');
  } else if (command === '/search' && queryText) {
    const q = queryText.toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }

  const topItems = items.slice(0, 5);
  if (topItems.length === 0) {
    return [
      'در حال حاضر مورد مطابقی در فهرست فعال یافت نشد.',
      'می توانید عبارت جستجو را تغییر دهید یا از دکمه جدیدترین املاک استفاده کنید.',
    ].join('\n');
  }

  return topItems
    .map((item) => formatCatalogItemCaption(item, cfg.includePriceInCaption, contact.publicSiteUrl))
    .join('\n\n----------------\n\n');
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

export function buildRubikaInlineKeypad(): {
  rows: Array<{ buttons: Array<{ id: string; type: 'Simple'; button_text: string }> }>;
} {
  return {
    rows: BOT_INLINE_MENU_BUTTONS.map((row) => ({
      buttons: row.map((btn) => ({
        id: btn.callback_data,
        type: 'Simple' as const,
        button_text: btn.text,
      })),
    })),
  };
}

export function buildRubikaChatKeypad(): {
  rows: Array<{ buttons: Array<{ id: string; type: 'Simple'; button_text: string }> }>;
  resize_keyboard: boolean;
  on_time_keyboard: boolean;
} {
  return {
    ...buildRubikaInlineKeypad(),
    resize_keyboard: true,
    on_time_keyboard: false,
  };
}

export function parseRubikaIncomingUpdate(upd: Record<string, unknown>): {
  chatId: string;
  senderId: string;
  rawText: string;
  isCallback: boolean;
} {
  const updType = String(upd.type || '');
  const rootAux = (upd.aux_data && typeof upd.aux_data === 'object'
    ? upd.aux_data
    : {}) as Record<string, unknown>;

  if (updType === 'StartedBot') {
    const startedMsg = (upd.new_message || upd.message || {}) as Record<string, unknown>;
    const chatId = String(upd.chat_id || startedMsg.chat_id || '');
    const senderId = String(upd.sender_id || startedMsg.sender_id || chatId);
    return { chatId, senderId, rawText: '/start', isCallback: false };
  }

  if (updType === 'ReceiveQuery') {
    const inlineMsg = (upd.inline_message && typeof upd.inline_message === 'object'
      ? upd.inline_message
      : {}) as Record<string, unknown>;
    const inlineAux = (inlineMsg.aux_data && typeof inlineMsg.aux_data === 'object'
      ? inlineMsg.aux_data
      : {}) as Record<string, unknown>;
    const btnId = String(inlineAux.button_id || rootAux.button_id || '').trim();
    const text = String(inlineMsg.text || upd.text || '').trim();
    const chatId = String(inlineMsg.chat_id || upd.chat_id || '');
    const senderId = String(inlineMsg.sender_id || upd.sender_id || chatId);
    return {
      chatId,
      senderId,
      rawText: btnId || text,
      isCallback: Boolean(btnId || updType === 'ReceiveQuery'),
    };
  }

  const msgObj = (upd.new_message ||
    upd.updated_message ||
    upd.message ||
    {}) as Record<string, unknown>;
  const msgAux = (msgObj.aux_data && typeof msgObj.aux_data === 'object'
    ? msgObj.aux_data
    : {}) as Record<string, unknown>;
  const btnId = String(msgAux.button_id || rootAux.button_id || '').trim();
  const chatId = String(upd.chat_id || msgObj.chat_id || '');
  const senderId = String(msgObj.sender_id || upd.sender_id || chatId);
  const rawText = btnId || String(msgObj.text || upd.text || '').trim();
  return {
    chatId,
    senderId,
    rawText,
    isCallback: Boolean(btnId),
  };
}

async function sendRubikaReplyWithButtons(
  token: string,
  chatId: string,
  text: string,
  signal: AbortSignal,
): Promise<void> {
  const sendAttempt = async (payload: Record<string, unknown>): Promise<{ ok: boolean; errMsg?: string; isAuth?: boolean }> => {
    const resp = await fetch(`https://botapi.rubika.ir/v3/${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const body = (await resp.json().catch(() => ({}))) as { status?: string; status_det?: string; message?: string };
    const statusUpper = String(body.status || '').toUpperCase();
    if (!resp.ok || (statusUpper && statusUpper !== 'OK')) {
      const detail = String(body.status_det || body.message || `Rubika HTTP ${resp.status}`);
      return {
        ok: false,
        errMsg: detail,
        isAuth: resp.status === 401 || resp.status === 403 || isPermanentBotAuthError(detail),
      };
    }
    return { ok: true };
  };

  // 1) Preferred Rubika Bot API v3 inline keypad
  const inlineRes = await sendAttempt({
    chat_id: chatId,
    text,
    disable_notification: false,
    inline_keypad: buildRubikaInlineKeypad(),
  });
  if (inlineRes.ok || inlineRes.isAuth) {
    if (!inlineRes.ok) throw new Error(inlineRes.errMsg);
    return;
  }

  // 2) Fallback to persistent chat keypad if client rejects inline_keypad schema
  const chatKeypadRes = await sendAttempt({
    chat_id: chatId,
    text,
    disable_notification: false,
    chat_keypad_type: 'New',
    chat_keypad: buildRubikaChatKeypad(),
  });
  if (chatKeypadRes.ok || chatKeypadRes.isAuth) {
    if (!chatKeypadRes.ok) throw new Error(chatKeypadRes.errMsg);
    return;
  }

  // 3) Final plain-text fallback so user still receives an answer
  const plainRes = await sendAttempt({
    chat_id: chatId,
    text,
    disable_notification: false,
  });
  if (!plainRes.ok) {
    throw new Error(plainRes.errMsg || inlineRes.errMsg || 'Rubika sendMessage failed');
  }
}

export class ExpressBotPollingManager {
  private controllers = new Map<BotPlatform, AbortController>();
  private stopped = false;

  constructor(
    private readonly getConfig: (p: BotPlatform) => StoredBotRuntimeConfig,
    private readonly getCatalog: () => BotCatalogEntry[],
    private readonly getContact: () => BotContactContext,
    private readonly persist: () => void,
  ) {}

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
      this.controllers.delete(platform);
    }
    this.persist();
  }

  syncPlatform(platform: BotPlatform): void {
    if (this.stopped) return;
    const cfg = this.getConfig(platform);
    const envCfg = resolvePlatformEnvConfig(platform);
    const shouldRun = Boolean((cfg.enabled || envCfg.envEnabled) && !isPlaceholderBotToken(envCfg.token));
    const existing = this.controllers.get(platform);

    if (!shouldRun) {
      if (existing) {
        existing.abort();
        this.controllers.delete(platform);
      }
      if (cfg.pollingActive || cfg.connectionStatus === 'connected' || cfg.connectionStatus === 'connecting') {
        cfg.pollingActive = false;
        cfg.connectionStatus = !isPlaceholderBotToken(envCfg.token) ? 'disconnected' : cfg.enabled || envCfg.envEnabled ? 'error' : 'disconnected';
        this.persist();
      }
      return;
    }

    if (existing) {
      return;
    }

    const ctrl = new AbortController();
    this.controllers.set(platform, ctrl);
    if (platform === 'telegram') {
      void this.runTelegramLoop(ctrl.signal);
    } else {
      void this.runRubikaLoop(ctrl.signal);
    }
  }

  private async runTelegramLoop(signal: AbortSignal): Promise<void> {
    const cfg = this.getConfig('telegram');
    let envCfg = resolvePlatformEnvConfig('telegram');
    const token = envCfg.token;
    let handshaked = false;
    let backoffMs = 3000;

    const heartbeatTimer = setInterval(() => {
      if (signal.aborted || this.stopped) return;
      if (cfg.pollingActive || cfg.connectionStatus === 'connecting') {
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();
      }
    }, 15_000);

    try {
      while (!signal.aborted && !this.stopped && !handshaked) {
        cfg.connectionStatus = 'connecting';
        cfg.pollingActive = false;
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();

        try {
          await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ drop_pending_updates: false }),
            signal,
          });
          const me = await verifyTelegramBotApi(token);
          cfg.botUsername = me.username;
          cfg.lastSuccessfulApiAt = new Date().toISOString();
          cfg.lastErrorMessage = '';
          await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              commands: [
                { command: 'start', description: 'شروع و منوی اصلی کاشانه' },
                { command: 'latest', description: 'جدیدترین املاک ثبت شده' },
                { command: 'sale', description: 'املاک خرید و فروش و پیش خرید' },
                { command: 'rent', description: 'املاک رهن و اجاره' },
                { command: 'search', description: 'جستجوی ملک بر اساس محله یا کد' },
                { command: 'contact', description: 'اطلاعات تماس و دفتر مرکزی' },
                { command: 'about', description: 'درباره املاک کاشانه' },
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

      let offset = Number(cfg.updateOffset || 0) || 0;
      cfg.connectionStatus = 'connected';
      cfg.pollingActive = true;
      cfg.lastHeartbeatAt = new Date().toISOString();
      cfg.lastReport = `سرویس Long Polling تلگرام فعال است (${cfg.botUsername || 'telegram'}).`;
      this.persist();

      while (!signal.aborted && !this.stopped) {
        envCfg = resolvePlatformEnvConfig('telegram');
        try {
          const resp = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              offset: offset > 0 ? offset : undefined,
              timeout: envCfg.longPollTimeoutSeconds,
              limit: 50,
              allowed_updates: ['message', 'callback_query'],
            }),
            signal,
          });
          const payload = (await resp.json().catch(() => ({}))) as {
            ok?: boolean;
            description?: string;
            result?: Array<Record<string, unknown>>;
          };
          if (!resp.ok || !payload.ok) {
            throw new Error(payload.description || `Telegram HTTP ${resp.status}`);
          }

          const now = new Date().toISOString();
          cfg.connectionStatus = 'connected';
          cfg.pollingActive = true;
          cfg.lastHeartbeatAt = now;
          cfg.lastSuccessfulApiAt = now;
          cfg.lastErrorMessage = '';
          backoffMs = 3000;

          const updates = Array.isArray(payload.result) ? payload.result : [];
          for (const upd of updates) {
            const updateId = Number(upd.update_id || 0);
            if (updateId >= offset) {
              offset = updateId + 1;
              cfg.updateOffset = String(offset);
            }

            let chatId = '';
            let senderId = '';
            let rawText = '';

            const cb = upd.callback_query as Record<string, unknown> | undefined;
            const msg = (upd.message || cb?.message) as Record<string, unknown> | undefined;
            const chat = msg?.chat as Record<string, unknown> | undefined;
            const from = (cb?.from || msg?.from) as Record<string, unknown> | undefined;

            if (chat?.id !== undefined) chatId = String(chat.id);
            if (from?.id !== undefined) senderId = String(from.id);
            if (cb?.data) {
              rawText = String(cb.data);
              if (cb.id) {
                void fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ callback_query_id: String(cb.id) }),
                  signal,
                }).catch(() => undefined);
              }
            } else if (msg?.text) {
              rawText = String(msg.text);
            }

            if (chatId && rawText) {
              cfg.lastMessageReceivedAt = new Date().toISOString();
              const replyText = buildBotReplyPayload({
                platform: 'telegram',
                cfg,
                senderId: senderId || chatId,
                rawText,
                catalog: this.getCatalog(),
                contact: this.getContact(),
              });
              const sendResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chat_id: chatId,
                  text: replyText,
                  disable_web_page_preview: true,
                  reply_markup: { inline_keyboard: BOT_INLINE_MENU_BUTTONS },
                }),
                signal,
              });
              if (sendResp.ok) {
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
      if (this.controllers.get('telegram')?.signal === signal) {
        this.controllers.delete('telegram');
      }
      this.persist();
    }
  }

  private async runRubikaLoop(signal: AbortSignal): Promise<void> {
    const cfg = this.getConfig('rubika');
    let envCfg = resolvePlatformEnvConfig('rubika');
    const token = envCfg.token;
    let handshaked = false;
    let backoffMs = 3000;

    const heartbeatTimer = setInterval(() => {
      if (signal.aborted || this.stopped) return;
      if (cfg.pollingActive || cfg.connectionStatus === 'connecting') {
        cfg.lastHeartbeatAt = new Date().toISOString();
        this.persist();
      }
    }, 15_000);

    try {
      while (!signal.aborted && !this.stopped && !handshaked) {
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
            message?: string;
            data?: { updates?: Array<Record<string, unknown>>; next_offset_id?: string };
          };
          if (!resp.ok || (payload.status && payload.status.toUpperCase() !== 'OK')) {
            throw new Error(payload.message || `Rubika HTTP ${resp.status}`);
          }

          const now = new Date().toISOString();
          cfg.connectionStatus = 'connected';
          cfg.pollingActive = true;
          cfg.lastHeartbeatAt = now;
          cfg.lastSuccessfulApiAt = now;
          cfg.lastErrorMessage = '';

          const data = payload.data || {};
          if (data.next_offset_id) {
            cfg.updateOffset = String(data.next_offset_id);
          }
          const updates = Array.isArray(data.updates) ? data.updates : [];
          for (const upd of updates) {
            if (!upd || typeof upd !== 'object') continue;
            const parsed = parseRubikaIncomingUpdate(upd);
            if (parsed.chatId && parsed.rawText) {
              cfg.lastMessageReceivedAt = new Date().toISOString();
              const replyText = buildBotReplyPayload({
                platform: 'rubika',
                cfg,
                senderId: parsed.senderId || parsed.chatId,
                rawText: parsed.rawText,
                catalog: this.getCatalog(),
                contact: this.getContact(),
              });
              await sendRubikaReplyWithButtons(token, parsed.chatId, replyText, signal);
              cfg.lastMessageRepliedAt = new Date().toISOString();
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
        }
        await new Promise((resolve) => setTimeout(resolve, envCfg.pollingIntervalMs));
      }
    } finally {
      clearInterval(heartbeatTimer);
      cfg.pollingActive = false;
      if (this.controllers.get('rubika')?.signal === signal) {
        this.controllers.delete('rubika');
      }
      this.persist();
    }
  }
}
