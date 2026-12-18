import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

export type SmsIrEnvironment = 'sandbox' | 'production';
export type OtpPurpose = 'register_verify' | 'login_otp' | 'password_reset';

export interface StoredCustomerUser {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  passwordHash: string;
  isPhoneVerified: boolean;
  isActive: boolean;
  joinedAt: string;
  lastLoginAt?: string;
}

export interface StoredCustomerSession {
  id: string;
  customerId: string;
  expiresAt: string;
  isRevoked: boolean;
  createdAt: string;
}

export interface StoredOtpChallenge {
  id: string;
  phone: string;
  purpose: OtpPurpose;
  salt: string;
  codeHash: string;
  attemptsUsed: number;
  maxAttempts: number;
  isUsed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface StoredSmsIrSandboxTemplate {
  templateId: number;
  name: string;
  content: string;
  parameterName: string;
  templateType: number;
  status: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSmsIrMessageLog {
  id: string;
  messageId: string;
  phoneMasked: string;
  purpose: string;
  environment: SmsIrEnvironment;
  templateId: number | null;
  templateNameSnapshot: string;
  lineNumber: string;
  sendStatus: 'sent' | 'failed' | 'sandbox_simulated';
  gatewayStatusCode: number | null;
  deliveryState: number | null;
  deliveryLabel: string;
  errorMessage: string;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface StoredSmsIrConfig {
  enabled: boolean;
  environment: SmsIrEnvironment;
  sandboxApiKeyEncrypted: string;
  productionApiKeyEncrypted: string;
  sandboxTemplateId: number;
  productionTemplateId: number | null;
  parameterName: string;
  selectedLineNumber: string;
  otpLength: number;
  otpExpirySeconds: number;
  otpResendCooldownSeconds: number;
  otpMaxAttempts: number;
  otpMaxResendsPerWindow: number;
  lastTestedAt: string | null;
  lastTestStatus: string;
  lastErrorMessage: string;
  updatedAt: string;
}

export interface StoredPendingRegistration {
  phone: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  expiresAt: string;
  createdAt: string;
}

export interface StoredSmsIrState {
  config: StoredSmsIrConfig;
  sandboxTemplates: StoredSmsIrSandboxTemplate[];
  logs: StoredSmsIrMessageLog[];
  otpChallenges: StoredOtpChallenge[];
  customers: StoredCustomerUser[];
  customerSessions: StoredCustomerSession[];
  pendingRegistrations?: StoredPendingRegistration[];
}

export interface SmsIrUserLoginAuditEntry {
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

export const SMSIR_ERROR_MAP: Record<number, string> = {
  0: 'خطای نامشخص در درگاه SMS.ir رخ داده است.',
  1: 'عملیات با موفقیت انجام شد.',
  10: 'کلید وب سرویس (X-API-KEY) درگاه پیامک نامعتبر است.',
  11: 'کلید وب سرویس درگاه پیامک غیرفعال شده است.',
  12: 'کلید وب سرویس فقط از IP های مجاز در پنل SMS.ir قابل استفاده است.',
  13: 'حساب کاربری SMS.ir مسدود یا غیرفعال است.',
  14: 'اعتبار پیامکی حساب کافی نیست. لطفا اعتبار حساب را شارژ کنید.',
  15: 'سرویس پیامک در حال بروزرسانی است؛ لطفا کمی بعد تلاش کنید.',
  16: 'درخواست نامعتبر است یا دسترسی به این متد وجود ندارد.',
  20: 'تعداد درخواست های ارسالی بیش از سقف مجاز درگاه SMS.ir است.',
  101: 'شماره خط ارسال کننده نامعتبر است.',
  102: 'شماره خط با حساب کاربری مطابقت ندارد.',
  103: 'متن پیامک یا قالب خالی است.',
  104: 'متن پیامک بیش از حد مجاز طولانی است.',
  105: 'تعداد گیرندگان بیش از سقف مجاز است.',
  106: 'آرایه گیرندگان خالی است.',
  107: 'فهرست گیرندگان معتبر نیست.',
  108: 'قالب انتخاب شده یافت نشد یا شماره موبایل گیرنده نامعتبر است.',
  109: 'فرمت زمان ارسال زمان بندی شده معتبر نیست.',
  110: 'شناسه قالب (Template ID) نامعتبر است یا تعداد پارامترها مطابقت ندارد.',
  111: 'خطای احراز هویت در ارسال با الگو رخ داد.',
  112: 'قالب انتخابی برای این حساب تایید نشده یا فعال نیست.',
  113: 'قالب انتخابی از نوع اعتبارسنجی (Verify) نیست یا پارامتر آن نادرست است.',
  114: 'مقدار پارامتر پیامک بیش از حد مجاز یا نامعتبر است.',
  115: 'شماره موبایل در لیست سیاه مخابرات یا نامعتبر است.',
  116: 'نام پارامتر ارسالی با نام تعریف شده در قالب مطابقت ندارد.',
  117: 'محتوای پیامک توسط فیلتر درگاه تایید نشد.',
  118: 'تعداد پیامک های ارسالی بیش از سقف مجاز است.',
  119: 'دسترسی استفاده از این قالب غیرفعال است.',
  120: 'مقدار پارامتر ارسال پیامک خالی است.',
  121: 'فرمت شماره موبایل گیرنده صحیح نیست.',
  122: 'حساب کاربری در حالت سندباکس محدود شده است.',
  123: 'خط اختصاصی انتخاب شده غیرفعال است.',
  124: 'کد تایید بیش از سقف مجاز برای این شماره ارسال شده است.',
  125: 'حساب کاربری نیاز به احراز هویت یا تکمیل مدارک در پنل SMS.ir دارد.',
};

export const SMSIR_DELIVERY_STATE_MAP: Record<string, string> = {
  null: 'نامشخص / در صف بررسی',
  '1': 'رسیده به گوشی',
  '2': 'نرسیده به گوشی',
  '3': 'پردازش در مخابرات',
  '4': 'نرسیده به مخابرات',
  '5': 'رسیده به اپراتور',
  '6': 'ناموفق',
  '7': 'لیست سیاه مخابرات',
  '8': 'نامشخص / منقضی',
};

const SMSIR_TEMPLATE_STATUS_LABELS: Record<number, string> = {
  1: 'تایید شده (در انتظار / غیرقابل ویرایش)',
  2: 'تایید شده و آماده ارسال OTP',
  3: 'رد شده',
};

const SMSIR_BASE_URL = (process.env.SMSIR_API_BASE_URL || 'https://api.sms.ir/v1').trim().replace(/\/+$/, '');
const otpIpWindowBuckets = new Map<string, number[]>();

function nowIso(): string {
  return new Date().toISOString();
}

function isPlaceholderSecret(val: string): boolean {
  const clean = val.trim();
  if (!clean) return true;
  const upper = clean.toUpperCase();
  return upper.startsWith('CHANGE_ME') || upper.includes('YOUR_API_KEY') || upper === 'NONE';
}

function hashCustomerPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyCustomerPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  try {
    const expected = Buffer.from(parts[1], 'hex');
    const actual = crypto.scryptSync(password, parts[0], expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function normalizeIranPhone(raw: unknown): string | null {
  const digits = String(raw || '')
    .replace(/[۰-۹٠-٩]/g, (ch) => {
      const idx = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(ch);
      return idx >= 0 ? String(idx % 10) : ch;
    })
    .replace(/\D/g, '');
  let normalized = digits;
  if (normalized.startsWith('0098')) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith('98') && normalized.length === 12) {
    normalized = `0${normalized.slice(2)}`;
  } else if (normalized.length === 10 && normalized.startsWith('9')) {
    normalized = `0${normalized}`;
  }
  if (!/^09\d{9}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function maskIranPhone(phone: string): string {
  const clean = (phone || '').trim();
  if (clean.length < 7) return '***';
  return `${clean.slice(0, 4)}***${clean.slice(-4)}`;
}

export function maskSmsIrKey(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean || isPlaceholderSecret(clean)) return '';
  if (clean.length <= 8) return '*'.repeat(clean.length);
  return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}

function deriveEncryptionKey(secretSeed: string): Buffer {
  const envSeed = (process.env.SMSIR_ENCRYPTION_KEY || process.env.TOTP_ENCRYPTION_KEY || secretSeed).trim();
  return crypto.createHash('sha256').update(envSeed).digest();
}

function encryptSmsIrSecret(plaintext: string, secretSeed: string): string {
  const clean = plaintext.trim();
  if (!clean || isPlaceholderSecret(clean)) return '';
  const key = deriveEncryptionKey(secretSeed);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptSmsIrSecret(token: string, secretSeed: string): string {
  if (!token) return '';
  const parts = token.split('.');
  if (parts.length !== 3) return '';
  try {
    const key = deriveEncryptionKey(secretSeed);
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const payload = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(payload), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function extractSmsTemplateParams(content: string): string[] {
  const found: string[] = [];
  const regex = /#([A-Za-z0-9_]+)#/g;
  let match = regex.exec(content || '');
  while (match) {
    if (!found.includes(match[1])) {
      found.push(match[1]);
    }
    match = regex.exec(content || '');
  }
  return found;
}

export function mapSmsIrError(statusCode: number | null | undefined, fallback = ''): string {
  if (typeof statusCode === 'number' && statusCode in SMSIR_ERROR_MAP) {
    return SMSIR_ERROR_MAP[statusCode];
  }
  const clean = fallback.trim();
  if (clean && /[\u0600-\u06FF]/.test(clean)) {
    return clean;
  }
  if (typeof statusCode === 'number') {
    return `خطای درگاه SMS.ir (کد ${statusCode}).`;
  }
  return 'ارتباط با درگاه پیامک SMS.ir با خطا مواجه شد.';
}

export function mapSmsIrDeliveryState(deliveryState: number | null | undefined): string {
  if (deliveryState === null || deliveryState === undefined) {
    return SMSIR_DELIVERY_STATE_MAP.null;
  }
  return SMSIR_DELIVERY_STATE_MAP[String(deliveryState)] || `وضعیت ${deliveryState}`;
}

export function normalizeSmsIrTemplate(raw: Record<string, unknown>) {
  const tplId = Number(raw.templateId ?? raw.id ?? 0) || 0;
  const content = String(raw.content ?? raw.template ?? '').trim();
  const params = extractSmsTemplateParams(content);
  const statusCode = Number(raw.status ?? 2) || 2;
  const typeCode = Number(raw.type ?? raw.templateType ?? 1) || 1;
  return {
    id: tplId,
    templateId: tplId,
    name: String(raw.name ?? raw.title ?? `قالب ${tplId}`).trim(),
    content,
    parameterName: String(raw.parameterName ?? (params[0] || 'Code')),
    parameters: params,
    type: typeCode,
    typeLabel: typeCode === 1 ? 'اعتبارسنجی (OTP)' : 'غیراعتبارسنجی',
    status: statusCode,
    statusLabel: SMSIR_TEMPLATE_STATUS_LABELS[statusCode] || `وضعیت ${statusCode}`,
    editable: statusCode !== 1,
    selectableForOtp: statusCode === 2 && typeCode === 1,
    isActive: raw.isActive !== false,
  };
}

class SmsIrGatewayError extends Error {
  statusCode: number | null;
  httpStatus: number | null;

  constructor(message: string, statusCode: number | null = null, httpStatus: number | null = null) {
    super(message);
    this.statusCode = statusCode;
    this.httpStatus = httpStatus;
  }
}

async function callSmsIrApi(
  apiKey: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  endpointPath: string,
  body?: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || isPlaceholderSecret(cleanKey)) {
    throw new SmsIrGatewayError('کلید وب سرویس (X-API-KEY) برای درگاه SMS.ir تنظیم نشده است.');
  }
  if (!SMSIR_BASE_URL.startsWith('https://')) {
    throw new SmsIrGatewayError('آدرس سرویس SMS.ir باید با پروتکل امن HTTPS باشد.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const resp = await fetch(`${SMSIR_BASE_URL}${endpointPath}`, {
      method,
      headers: {
        'X-API-KEY': cleanKey,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await resp.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      throw new SmsIrGatewayError('پاسخ دریافتی از SMS.ir قابل پردازش نیست.', null, resp.status);
    }

    const gwStatusRaw = payload.status;
    let gwCode: number | null =
      typeof gwStatusRaw === 'number'
        ? gwStatusRaw
        : gwStatusRaw !== undefined && gwStatusRaw !== null
          ? Number(gwStatusRaw)
          : resp.ok
            ? 1
            : 0;
    if (!Number.isFinite(gwCode)) gwCode = null;
    if (gwCode === null && (resp.status === 401 || resp.status === 403)) gwCode = 10;
    if (gwCode === null && resp.status === 429) gwCode = 20;

    if (!resp.ok || gwCode !== 1) {
      throw new SmsIrGatewayError(
        mapSmsIrError(gwCode, String(payload.message || '')),
        gwCode,
        resp.status,
      );
    }
    return payload;
  } catch (err) {
    if (err instanceof SmsIrGatewayError) throw err;
    throw new SmsIrGatewayError('امکان برقراری ارتباط با سرورهای SMS.ir وجود ندارد.');
  } finally {
    clearTimeout(timeout);
  }
}

export function createInitialSmsIrState(createdAt: string): StoredSmsIrState {
  return {
    config: {
      enabled: true,
      environment: 'sandbox',
      sandboxApiKeyEncrypted: '',
      productionApiKeyEncrypted: '',
      sandboxTemplateId: 123456,
      productionTemplateId: null,
      parameterName: 'Code',
      selectedLineNumber: '',
      otpLength: 5,
      otpExpirySeconds: 120,
      otpResendCooldownSeconds: 60,
      otpMaxAttempts: 5,
      otpMaxResendsPerWindow: 5,
      lastTestedAt: null,
      lastTestStatus: 'not_tested',
      lastErrorMessage: '',
      updatedAt: createdAt,
    },
    sandboxTemplates: [
      {
        templateId: 123456,
        name: 'قالب پیش فرض تایید سندباکس SMS.ir',
        content: 'کد تایید شما در سامانه املاک کاشانه: #Code#',
        parameterName: 'Code',
        templateType: 1,
        status: 2,
        isActive: true,
        createdAt,
        updatedAt: createdAt,
      },
    ],
    logs: [],
    otpChallenges: [],
    customers: [
      {
        id: 'usr-user-1',
        firstName: 'کاربر',
        lastName: 'نمونه تبریز',
        fullName: 'کاربر نمونه تبریز',
        phone: '09140000099',
        passwordHash: hashCustomerPassword('User@1404'),
        isPhoneVerified: true,
        isActive: true,
        joinedAt: createdAt,
      },
    ],
    customerSessions: [],
  };
}

export function ensureSmsIrState(raw: unknown, createdAt: string): StoredSmsIrState {
  const defaults = createInitialSmsIrState(createdAt);
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<StoredSmsIrState>;
  const sandboxTemplates =
    Array.isArray(obj.sandboxTemplates) && obj.sandboxTemplates.length > 0
      ? obj.sandboxTemplates
      : defaults.sandboxTemplates;
  if (!sandboxTemplates.some((t) => Number(t.templateId) === 123456)) {
    sandboxTemplates.unshift(defaults.sandboxTemplates[0]);
  }
  const customers =
    Array.isArray(obj.customers) && obj.customers.length > 0
      ? obj.customers
      : defaults.customers;
  return {
    config: {
      ...defaults.config,
      ...(obj.config || {}),
      otpLength: Math.max(4, Math.min(8, Number(obj.config?.otpLength ?? defaults.config.otpLength) || 5)),
    },
    sandboxTemplates,
    logs: Array.isArray(obj.logs) ? obj.logs.slice(0, 300) : [],
    otpChallenges: Array.isArray(obj.otpChallenges) ? obj.otpChallenges.slice(0, 500) : [],
    customers,
    customerSessions: Array.isArray(obj.customerSessions) ? obj.customerSessions.slice(0, 500) : [],
  };
}

function resolveApiKeyForEnv(
  state: StoredSmsIrState,
  envName: SmsIrEnvironment,
  secretSeed: string,
): { apiKey: string; source: 'panel' | 'env' | 'none' } {
  if (envName === 'production') {
    const panelKey = decryptSmsIrSecret(state.config.productionApiKeyEncrypted, secretSeed);
    if (panelKey && !isPlaceholderSecret(panelKey)) return { apiKey: panelKey, source: 'panel' };
    const envKey = (process.env.SMSIR_PRODUCTION_API_KEY || '').trim();
    if (envKey && !isPlaceholderSecret(envKey)) return { apiKey: envKey, source: 'env' };
    return { apiKey: '', source: 'none' };
  }
  const panelKey = decryptSmsIrSecret(state.config.sandboxApiKeyEncrypted, secretSeed);
  if (panelKey && !isPlaceholderSecret(panelKey)) return { apiKey: panelKey, source: 'panel' };
  const envKey = (process.env.SMSIR_SANDBOX_API_KEY || '').trim();
  if (envKey && !isPlaceholderSecret(envKey)) return { apiKey: envKey, source: 'env' };
  return { apiKey: '', source: 'none' };
}

function serializeSmsIrSettings(state: StoredSmsIrState, secretSeed: string) {
  const cfg = state.config;
  const sb = resolveApiKeyForEnv(state, 'sandbox', secretSeed);
  const prod = resolveApiKeyForEnv(state, 'production', secretSeed);
  return {
    enabled: Boolean(cfg.enabled),
    environment: cfg.environment,
    hasSandboxApiKey: Boolean(sb.apiKey),
    sandboxApiKeyMasked: maskSmsIrKey(sb.apiKey),
    sandboxKeySource: sb.source,
    hasProductionApiKey: Boolean(prod.apiKey),
    productionApiKeyMasked: maskSmsIrKey(prod.apiKey),
    productionKeySource: prod.source,
    sandboxTemplateId: Number(cfg.sandboxTemplateId || 123456),
    productionTemplateId: cfg.productionTemplateId ? Number(cfg.productionTemplateId) : null,
    parameterName: cfg.parameterName || 'Code',
    selectedLineNumber: cfg.selectedLineNumber || '',
    otpLength: Number(cfg.otpLength || 5),
    otpExpirySeconds: Number(cfg.otpExpirySeconds || 120),
    otpResendCooldownSeconds: Number(cfg.otpResendCooldownSeconds || 60),
    otpMaxAttempts: Number(cfg.otpMaxAttempts || 5),
    otpMaxResendsPerWindow: Number(cfg.otpMaxResendsPerWindow || 5),
    lastTestedAt: cfg.lastTestedAt,
    lastTestStatus: cfg.lastTestStatus || 'not_tested',
    lastErrorMessage: cfg.lastErrorMessage || '',
    updatedAt: cfg.updatedAt,
  };
}

function signCustomerJwt(
  payload: { sub: string; sid: string; kind: 'access' | 'refresh' },
  jwtSecret: string,
  ttlSeconds: number,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const full = {
    sub: payload.sub,
    sid: payload.sid,
    scope: 'customer',
    kind: payload.kind,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', jwtSecret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

function verifyCustomerJwt(
  token: string,
  jwtSecret: string,
  expectedKind?: 'access' | 'refresh',
): { sub: string; sid: string; kind: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expectedSig = crypto.createHmac('sha256', jwtSecret).update(`${h}.${p}`).digest('base64url');
  try {
    const a = Buffer.from(s, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as {
      sub?: string;
      sid?: string;
      scope?: string;
      kind?: string;
      exp?: number;
    };
    if (
      parsed.scope !== 'customer' ||
      !parsed.sub ||
      !parsed.sid ||
      typeof parsed.exp !== 'number' ||
      parsed.exp * 1000 <= Date.now()
    ) {
      return null;
    }
    if (expectedKind && parsed.kind !== expectedKind) return null;
    return { sub: parsed.sub, sid: parsed.sid, kind: parsed.kind || 'access' };
  } catch {
    return null;
  }
}

function serializeCustomerPublic(user: StoredCustomerUser) {
  return {
    id: user.id,
    first_name: user.firstName,
    last_name: user.lastName,
    firstName: user.firstName,
    lastName: user.lastName,
    full_name: user.fullName,
    fullName: user.fullName,
    phone: user.phone,
    is_phone_verified: user.isPhoneVerified,
    isPhoneVerified: user.isPhoneVerified,
    joined_at: user.joinedAt,
  };
}

function generateNumericOtpCode(length: number): string {
  const safeLen = Math.max(4, Math.min(8, length));
  let out = '';
  for (let i = 0; i < safeLen; i += 1) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

function hashOtpCode(code: string, phone: string, purpose: OtpPurpose, salt: string, secretSeed: string): string {
  return crypto
    .createHmac('sha256', `${secretSeed}:otp`)
    .update(`${phone}:${purpose}:${salt}:${code}`)
    .digest('hex');
}

function verifyOtpHash(
  code: string,
  phone: string,
  purpose: OtpPurpose,
  challenge: StoredOtpChallenge,
  secretSeed: string,
): boolean {
  const expected = hashOtpCode(code, phone, purpose, challenge.salt, secretSeed);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(challenge.codeHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface RegisterSmsRoutesDeps {
  app: Express;
  getState: () => StoredSmsIrState;
  getJwtSecret: () => string;
  saveStore: () => void;
  authorizeAdmin: (req: Request, res: Response, requiredPermission?: 'settings' | 'user_logins') => unknown;
  pushLoginEvent: (entry: SmsIrUserLoginAuditEntry) => void;
  maskIp: (rawIp?: string) => string;
}

export function registerSmsIrAndCustomerAuthRoutes(deps: RegisterSmsRoutesDeps): void {
  const { app, getState, getJwtSecret, saveStore, authorizeAdmin, pushLoginEvent, maskIp } = deps;

  const clientIp = (req: Request) => {
    const xff = req.header('x-forwarded-for');
    return xff ? xff.split(',')[0].trim() : req.ip || '127.0.0.1';
  };

  const deviceLabel = (req: Request) => String(req.header('user-agent') || 'مرورگر وب').slice(0, 140);

  const appendSmsLog = (entry: Omit<StoredSmsIrMessageLog, 'id' | 'createdAt' | 'lastCheckedAt'>) => {
    const state = getState();
    state.logs.unshift({
      id: `smslog-${crypto.randomUUID().slice(0, 10)}`,
      lastCheckedAt: null,
      createdAt: nowIso(),
      ...entry,
    });
    if (state.logs.length > 300) state.logs.length = 300;
  };

  const issueCustomerSession = (user: StoredCustomerUser, jwtSecret: string) => {
    const state = getState();
    const sid = `cses-${crypto.randomUUID().slice(0, 12)}`;
    const now = nowIso();
    state.customerSessions.unshift({
      id: sid,
      customerId: user.id,
      expiresAt: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
      isRevoked: false,
      createdAt: now,
    });
    if (state.customerSessions.length > 500) state.customerSessions.length = 500;
    user.lastLoginAt = now;
    return {
      access: signCustomerJwt({ sub: user.id, sid, kind: 'access' }, jwtSecret, 3600),
      refresh: signCustomerJwt({ sub: user.id, sid, kind: 'refresh' }, jwtSecret, 30 * 86400),
    };
  };

  const dispatchOtpChallenge = async (phone: string, purpose: OtpPurpose, ip: string) => {
    const state = getState();
    const cfg = state.config;
    const secretSeed = getJwtSecret();
    const nowMs = Date.now();

    // IP-based anti-spam throttle (15 requests / 10 min)
    const ipRecent = (otpIpWindowBuckets.get(ip) || []).filter((ts) => nowMs - ts < 600_000);
    if (ipRecent.length >= 15) {
      return { ok: false as const, status: 429, detail: 'تعداد درخواست های کد تایید از نشانی شما بیش از حد مجاز است.' };
    }
    ipRecent.push(nowMs);
    otpIpWindowBuckets.set(ip, ipRecent);

    const cooldownSec = Math.max(30, Number(cfg.otpResendCooldownSeconds) || 60);
    const maxResends = Math.max(2, Number(cfg.otpMaxResendsPerWindow) || 5);
    const expirySec = Math.max(60, Number(cfg.otpExpirySeconds) || 120);
    const maxAttempts = Math.max(3, Number(cfg.otpMaxAttempts) || 5);
    const otpLen = Math.max(4, Math.min(8, Number(cfg.otpLength) || 5));

    const latestForPhone = state.otpChallenges.find(
      (c) => c.phone === phone && c.purpose === purpose && !c.isUsed && new Date(c.expiresAt).getTime() > nowMs,
    );
    if (latestForPhone) {
      const elapsedSec = (nowMs - new Date(latestForPhone.createdAt).getTime()) / 1000;
      if (elapsedSec < cooldownSec) {
        const waitSec = Math.max(1, Math.ceil(cooldownSec - elapsedSec));
        return {
          ok: false as const,
          status: 429,
          detail: `لطفا ${waitSec} ثانیه دیگر برای درخواست مجدد کد تایید صبر کنید.`,
          retryAfterSeconds: waitSec,
        };
      }
    }

    const recent15m = state.otpChallenges.filter(
      (c) => c.phone === phone && c.purpose === purpose && nowMs - new Date(c.createdAt).getTime() < 900_000,
    );
    if (recent15m.length >= maxResends) {
      return {
        ok: false as const,
        status: 429,
        detail: 'تعداد دفعات ارسال کد تایید بیش از سقف مجاز بوده است. لطفا دقایقی بعد دوباره تلاش کنید.',
      };
    }

    // Invalidate all previous unconsumed challenges for same (phone, purpose)
    for (const item of state.otpChallenges) {
      if (item.phone === phone && item.purpose === purpose && !item.isUsed) {
        item.isUsed = true;
      }
    }

    const rawCode = generateNumericOtpCode(otpLen);
    const salt = crypto.randomBytes(12).toString('hex');
    const challenge: StoredOtpChallenge = {
      id: `otp-${crypto.randomUUID().slice(0, 12)}`,
      phone,
      purpose,
      salt,
      codeHash: hashOtpCode(rawCode, phone, purpose, salt, secretSeed),
      attemptsUsed: 0,
      maxAttempts,
      isUsed: false,
      expiresAt: new Date(nowMs + expirySec * 1000).toISOString(),
      createdAt: new Date(nowMs).toISOString(),
    };
    state.otpChallenges.unshift(challenge);
    if (state.otpChallenges.length > 500) state.otpChallenges.length = 500;

    const maskedPhone = maskIranPhone(phone);
    const paramName = (cfg.parameterName || 'Code').trim();

    if (!cfg.enabled) {
      challenge.isUsed = true;
      appendSmsLog({
        messageId: '',
        phoneMasked: maskedPhone,
        purpose,
        environment: cfg.environment,
        templateId: cfg.environment === 'production' ? cfg.productionTemplateId : cfg.sandboxTemplateId,
        templateNameSnapshot: '',
        lineNumber: cfg.selectedLineNumber || '',
        sendStatus: 'failed',
        gatewayStatusCode: null,
        deliveryState: null,
        deliveryLabel: 'درگاه پیامک غیرفعال است',
        errorMessage: 'سرویس ارسال پیامک SMS.ir در پنل مدیریت غیرفعال است.',
      });
      saveStore();
      return {
        ok: false as const,
        status: 503,
        detail: 'ارسال پیامک تایید در حال حاضر از پنل مدیریت غیرفعال شده است.',
      };
    }

    if (cfg.environment === 'production') {
      const { apiKey } = resolveApiKeyForEnv(state, 'production', secretSeed);
      if (!apiKey) {
        challenge.isUsed = true;
        const msg = 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.';
        appendSmsLog({
          messageId: '',
          phoneMasked: maskedPhone,
          purpose,
          environment: 'production',
          templateId: cfg.productionTemplateId,
          templateNameSnapshot: '',
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'failed',
          gatewayStatusCode: null,
          deliveryState: null,
          deliveryLabel: 'خطای پیکربندی',
          errorMessage: msg,
        });
        saveStore();
        return { ok: false as const, status: 503, detail: msg };
      }
      if (!cfg.productionTemplateId) {
        challenge.isUsed = true;
        const msg = 'شناسه قالب تایید (Template ID) برای محیط عملیاتی انتخاب نشده است.';
        appendSmsLog({
          messageId: '',
          phoneMasked: maskedPhone,
          purpose,
          environment: 'production',
          templateId: null,
          templateNameSnapshot: '',
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'failed',
          gatewayStatusCode: null,
          deliveryState: null,
          deliveryLabel: 'خطای پیکربندی قالب',
          errorMessage: msg,
        });
        saveStore();
        return { ok: false as const, status: 400, detail: msg };
      }

      try {
        const resPayload = await callSmsIrApi(apiKey, 'POST', '/send/verify', {
          mobile: phone,
          templateId: Number(cfg.productionTemplateId),
          parameters: [{ name: paramName, value: rawCode }],
        });
        const dataObj = (resPayload.data && typeof resPayload.data === 'object' ? resPayload.data : {}) as Record<
          string,
          unknown
        >;
        const msgId = String(dataObj.messageId ?? '').trim();
        appendSmsLog({
          messageId: msgId,
          phoneMasked: maskedPhone,
          purpose,
          environment: 'production',
          templateId: Number(cfg.productionTemplateId),
          templateNameSnapshot: `قالب عملیاتی #${cfg.productionTemplateId}`,
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'sent',
          gatewayStatusCode: Number(resPayload.status ?? 1),
          deliveryState: null,
          deliveryLabel: mapSmsIrDeliveryState(null),
          errorMessage: '',
        });
        saveStore();
        return {
          ok: true as const,
          environment: 'production' as const,
          expiresInSeconds: expirySec,
          cooldownSeconds: cooldownSec,
          otpLength: otpLen,
          maskedPhone,
          message: 'کد تایید به شماره همراه شما پیامک شد.',
        };
      } catch (err) {
        challenge.isUsed = true;
        const gwErr = err instanceof SmsIrGatewayError ? err : new SmsIrGatewayError('خطا در ارسال پیامک تایید.');
        appendSmsLog({
          messageId: '',
          phoneMasked: maskedPhone,
          purpose,
          environment: 'production',
          templateId: Number(cfg.productionTemplateId),
          templateNameSnapshot: `قالب عملیاتی #${cfg.productionTemplateId}`,
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'failed',
          gatewayStatusCode: gwErr.statusCode,
          deliveryState: null,
          deliveryLabel: 'ارسال ناموفق',
          errorMessage: gwErr.message,
        });
        saveStore();
        return { ok: false as const, status: 502, detail: gwErr.message };
      }
    }

    // Strictly isolated Sandbox dispatch
    const sbTplId = Number(cfg.sandboxTemplateId || 123456);
    const sbTpl = state.sandboxTemplates.find((t) => Number(t.templateId) === sbTplId);
    const tplSnap = sbTpl ? sbTpl.name : `قالب سندباکس #${sbTplId}`;
    const { apiKey: sbKey } = resolveApiKeyForEnv(state, 'sandbox', secretSeed);
    if (sbKey) {
      try {
        const resPayload = await callSmsIrApi(sbKey, 'POST', '/send/verify', {
          mobile: phone,
          templateId: sbTplId,
          parameters: [{ name: paramName, value: rawCode }],
        });
        const dataObj = (resPayload.data && typeof resPayload.data === 'object' ? resPayload.data : {}) as Record<
          string,
          unknown
        >;
        const msgId = String(dataObj.messageId ?? '').trim();
        appendSmsLog({
          messageId: msgId,
          phoneMasked: maskedPhone,
          purpose,
          environment: 'sandbox',
          templateId: sbTplId,
          templateNameSnapshot: tplSnap,
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'sent',
          gatewayStatusCode: Number(resPayload.status ?? 1),
          deliveryState: null,
          deliveryLabel: 'سندباکس SMS.ir (تحویل واقعی انجام نمی شود)',
          errorMessage: '',
        });
        saveStore();
        return {
          ok: true as const,
          environment: 'sandbox' as const,
          expiresInSeconds: expirySec,
          cooldownSeconds: cooldownSec,
          otpLength: otpLen,
          maskedPhone,
          message: 'کد تایید در محیط سندباکس SMS.ir ارسال شد.',
        };
      } catch (err) {
        challenge.isUsed = true;
        const gwErr = err instanceof SmsIrGatewayError ? err : new SmsIrGatewayError('خطای سندباکس SMS.ir');
        appendSmsLog({
          messageId: '',
          phoneMasked: maskedPhone,
          purpose,
          environment: 'sandbox',
          templateId: sbTplId,
          templateNameSnapshot: tplSnap,
          lineNumber: cfg.selectedLineNumber || '',
          sendStatus: 'failed',
          gatewayStatusCode: gwErr.statusCode,
          deliveryState: null,
          deliveryLabel: 'ارسال سندباکس ناموفق',
          errorMessage: gwErr.message,
        });
        saveStore();
        return { ok: false as const, status: 502, detail: gwErr.message };
      }
    }

    // Local sandbox simulation when no sandbox API key is entered yet (never exposes raw OTP code)
    appendSmsLog({
      messageId: `sandbox-${crypto.randomBytes(6).toString('hex')}`,
      phoneMasked: maskedPhone,
      purpose,
      environment: 'sandbox',
      templateId: sbTplId,
      templateNameSnapshot: tplSnap,
      lineNumber: cfg.selectedLineNumber || '',
      sendStatus: 'sandbox_simulated',
      gatewayStatusCode: 1,
      deliveryState: null,
      deliveryLabel: 'تست شبیه سازی شده سندباکس (تحویل واقعی انجام نشده)',
      errorMessage: '',
    });
    saveStore();
    return {
      ok: true as const,
      environment: 'sandbox' as const,
      expiresInSeconds: expirySec,
      cooldownSeconds: cooldownSec,
      otpLength: otpLen,
      maskedPhone,
      message: 'کد تایید در محیط سندباکس ثبت شد (برای ارسال واقعی، کلید سندباکس یا محیط عملیاتی را تنظیم کنید).',
    };
  };

  const verifyOtpChallenge = (
    phone: string,
    code: string,
    purpose: OtpPurpose,
  ): { ok: true } | { ok: false; status: number; detail: string } => {
    const state = getState();
    const secretSeed = getJwtSecret();
    const cleanCode = String(code || '').replace(/[۰-۹٠-٩]/g, (ch) => {
      const idx = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(ch);
      return idx >= 0 ? String(idx % 10) : ch;
    }).replace(/\D/g, '');
    if (!cleanCode) {
      return { ok: false, status: 400, detail: 'کد تایید الزامی است.' };
    }
    const challenge = state.otpChallenges.find(
      (c) => c.phone === phone && c.purpose === purpose && !c.isUsed && new Date(c.expiresAt).getTime() > Date.now(),
    );
    if (!challenge) {
      return { ok: false, status: 400, detail: 'کد تایید منقضی شده یا وجود ندارد. لطفا کد جدید دریافت کنید.' };
    }
    if (challenge.attemptsUsed >= challenge.maxAttempts) {
      challenge.isUsed = true;
      saveStore();
      return { ok: false, status: 429, detail: 'حداکثر تعداد تلاش نادرست به پایان رسید. لطفا کد جدید درخواست کنید.' };
    }
    if (!verifyOtpHash(cleanCode, phone, purpose, challenge, secretSeed)) {
      challenge.attemptsUsed += 1;
      if (challenge.attemptsUsed >= challenge.maxAttempts) {
        challenge.isUsed = true;
      }
      saveStore();
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attemptsUsed);
      return {
        ok: false,
        status: 400,
        detail:
          remaining > 0
            ? `کد تایید وارد شده نادرست است. (${remaining} تلاش باقیمانده)`
            : 'کد تایید نادرست بود و به دلیل اتمام تلاش های مجاز باطل شد.',
      };
    }
    challenge.isUsed = true;
    saveStore();
    return { ok: true };
  };

  // --- Customer Auth Endpoints ---
  app.post('/api/v1/auth/otp/request/', async (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    if (!phone) {
      return res.status(400).json({ detail: 'شماره موبایل معتبر نیست. لطفا شماره خود را با ۰۹ وارد کنید.' });
    }
    const allowedPurpose = new Set<OtpPurpose>(['register_verify', 'login_otp', 'password_reset']);
    const purpose = allowedPurpose.has(String(body.purpose) as OtpPurpose)
      ? (String(body.purpose) as OtpPurpose)
      : 'login_otp';
    const result = await dispatchOtpChallenge(phone, purpose, clientIp(req));
    if (!result.ok) {
      return res.status(result.status).json({
        detail: result.detail,
        retryAfterSeconds: 'retryAfterSeconds' in result ? result.retryAfterSeconds : undefined,
      });
    }
    return res.json({
      message: result.message,
      masked_phone: result.maskedPhone,
      maskedPhone: result.maskedPhone,
      environment: result.environment,
      expires_in_seconds: result.expiresInSeconds,
      expiresInSeconds: result.expiresInSeconds,
      cooldown_seconds: result.cooldownSeconds,
      cooldownSeconds: result.cooldownSeconds,
      otp_length: result.otpLength,
      otpLength: result.otpLength,
    });
  });

  // 2-Step OTP-Verified Signup (Step 1: validate & store pending registration + send OTP; NEVER create user yet)
  app.post('/api/v1/auth/register/request-otp/', async (req: Request, res: Response) => {
    const body = req.body || {};
    const firstName = String(body.first_name ?? body.firstName ?? '').trim();
    const lastName = String(body.last_name ?? body.lastName ?? '').trim();
    const phone = normalizeIranPhone(body.phone);
    const password = String(body.password ?? '');

    if (!firstName || !lastName) {
      return res.status(400).json({ detail: 'نام و نام خانوادگی الزامی است.' });
    }
    if (!phone) {
      return res.status(400).json({ detail: 'شماره موبایل معتبر نیست. لطفا شماره خود را با ۰۹ وارد کنید.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ detail: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' });
    }

    const state = getState();
    if (state.customers.some((u) => u.phone === phone)) {
      return res.status(409).json({ detail: 'این شماره موبایل قبلا ثبت نام شده است.' });
    }

    const result = await dispatchOtpChallenge(phone, 'register_verify', clientIp(req));
    if (!result.ok) {
      return res.status(result.status).json({
        detail: result.detail,
        retryAfterSeconds: 'retryAfterSeconds' in result ? result.retryAfterSeconds : undefined,
      });
    }

    const created = nowIso();
    const pendingList = Array.isArray(state.pendingRegistrations)
      ? state.pendingRegistrations.filter(
          (p) => p.phone !== phone && new Date(p.expiresAt).getTime() > Date.now(),
        )
      : [];
    const pendingExpiryMs = Math.max(result.expiresInSeconds, 300) * 1000;
    pendingList.push({
      phone,
      firstName: firstName.slice(0, 80),
      lastName: lastName.slice(0, 80),
      passwordHash: hashCustomerPassword(password),
      createdAt: created,
      expiresAt: new Date(Date.now() + pendingExpiryMs).toISOString(),
    });
    state.pendingRegistrations = pendingList;
    saveStore();

    return res.json({
      message: result.message,
      masked_phone: result.maskedPhone,
      maskedPhone: result.maskedPhone,
      environment: result.environment,
      expires_in_seconds: result.expiresInSeconds,
      expiresInSeconds: result.expiresInSeconds,
      cooldown_seconds: result.cooldownSeconds,
      cooldownSeconds: result.cooldownSeconds,
      otp_length: result.otpLength,
      otpLength: result.otpLength,
    });
  });

  // 2-Step OTP-Verified Signup (Step 2: verify OTP, create verified user, issue JWT)
  app.post('/api/v1/auth/register/verify-otp/', (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    if (!phone) {
      return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    }

    const state = getState();
    const pendingList = Array.isArray(state.pendingRegistrations) ? state.pendingRegistrations : [];
    const pending = pendingList.find(
      (p) => p.phone === phone && new Date(p.expiresAt).getTime() > Date.now(),
    );
    if (!pending) {
      return res.status(400).json({
        detail: 'درخواست ثبت نام منقضی شده یا یافت نشد. لطفا اطلاعات را دوباره ثبت کنید.',
      });
    }

    const ver = verifyOtpChallenge(phone, String(body.code || ''), 'register_verify');
    if (!ver.ok) {
      return res.status(ver.status).json({ detail: ver.detail });
    }

    if (state.customers.some((u) => u.phone === phone)) {
      state.pendingRegistrations = pendingList.filter((p) => p.phone !== phone);
      saveStore();
      return res.status(409).json({ detail: 'این شماره موبایل قبلا ثبت نام شده است.' });
    }

    const created = nowIso();
    const newUser: StoredCustomerUser = {
      id: `usr-${crypto.randomUUID().slice(0, 10)}`,
      firstName: pending.firstName,
      lastName: pending.lastName,
      fullName: `${pending.firstName} ${pending.lastName}`.trim(),
      phone,
      passwordHash: pending.passwordHash,
      isPhoneVerified: true,
      isActive: true,
      joinedAt: created,
      lastLoginAt: created,
    };
    state.customers.push(newUser);
    state.pendingRegistrations = pendingList.filter((p) => p.phone !== phone);
    const tokens = issueCustomerSession(newUser, getJwtSecret());

    pushLoginEvent({
      id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
      userId: newUser.id,
      userName: newUser.fullName,
      phone: newUser.phone,
      role: 'user',
      eventType: 'register',
      eventTypeLabel: 'ثبت نام تایید شده با پیامک',
      status: 'success',
      statusLabel: 'موفق',
      methodLabel: 'ثبت نام دو مرحله ای SMS.ir',
      ipMasked: maskIp(clientIp(req)),
      deviceLabel: deviceLabel(req),
      createdAt: created,
    });
    saveStore();

    return res.status(201).json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeCustomerPublic(newUser),
      message: 'ثبت نام و تایید شماره همراه با موفقیت انجام شد.',
    });
  });

  app.post('/api/v1/auth/register/', async (req: Request, res: Response) => {
    const body = req.body || {};
    const firstName = String(body.first_name ?? body.firstName ?? '').trim();
    const lastName = String(body.last_name ?? body.lastName ?? '').trim();
    const phone = normalizeIranPhone(body.phone);
    const password = String(body.password ?? '');
    if (!firstName || !lastName) {
      return res.status(400).json({ detail: 'نام و نام خانوادگی الزامی است.' });
    }
    if (!phone) {
      return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ detail: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' });
    }

    const state = getState();
    if (state.customers.some((u) => u.phone === phone)) {
      return res.status(409).json({ detail: 'این شماره موبایل قبلا ثبت نام شده است.' });
    }
    const created = nowIso();
    const newUser: StoredCustomerUser = {
      id: `usr-${crypto.randomUUID().slice(0, 10)}`,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      phone,
      passwordHash: hashCustomerPassword(password),
      isPhoneVerified: false,
      isActive: true,
      joinedAt: created,
    };
    state.customers.push(newUser);
    const tokens = issueCustomerSession(newUser, getJwtSecret());
    pushLoginEvent({
      id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
      userId: newUser.id,
      userName: newUser.fullName,
      phone: newUser.phone,
      role: 'user',
      eventType: 'register',
      eventTypeLabel: 'ثبت نام و ورود',
      status: 'success',
      statusLabel: 'موفق',
      methodLabel: 'ثبت نام حساب کاربری',
      ipMasked: maskIp(clientIp(req)),
      deviceLabel: deviceLabel(req),
      createdAt: created,
    });
    const verification = await dispatchOtpChallenge(phone, 'register_verify', clientIp(req));
    saveStore();
    return res.status(201).json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeCustomerPublic(newUser),
      verification: verification.ok
        ? {
            sent: true,
            message: verification.message,
            expires_in_seconds: verification.expiresInSeconds,
            otp_length: verification.otpLength,
          }
        : { sent: false, detail: verification.detail },
    });
  });

  app.post('/api/v1/auth/verify-phone/', (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    if (!phone) return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    const ver = verifyOtpChallenge(phone, String(body.code || ''), 'register_verify');
    if (!ver.ok) return res.status(ver.status).json({ detail: ver.detail });
    const state = getState();
    const user = state.customers.find((u) => u.phone === phone);
    if (!user) return res.status(404).json({ detail: 'حساب کاربری یافت نشد.' });
    user.isPhoneVerified = true;
    saveStore();
    return res.json({
      message: 'شماره همراه شما با موفقیت تایید شد.',
      user: serializeCustomerPublic(user),
    });
  });

  app.post('/api/v1/auth/login/', (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    const password = String(body.password || '');
    if (!phone || !password) {
      return res.status(400).json({ detail: 'شماره موبایل و رمز عبور الزامی است.' });
    }
    const state = getState();
    const user = state.customers.find((u) => u.phone === phone);
    if (!user || !user.isActive || !verifyCustomerPassword(password, user.passwordHash)) {
      pushLoginEvent({
        id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
        userId: user?.id,
        userName: user?.fullName || 'کاربر سایت',
        phone,
        role: 'user',
        eventType: 'login_password',
        eventTypeLabel: 'ورود با رمز عبور',
        status: 'failed',
        statusLabel: 'ناموفق',
        methodLabel: 'ورود با رمز عبور',
        ipMasked: maskIp(clientIp(req)),
        deviceLabel: deviceLabel(req),
        createdAt: nowIso(),
      });
      saveStore();
      return res.status(401).json({ detail: 'شماره همراه یا رمز عبور نادرست است.' });
    }
    const tokens = issueCustomerSession(user, getJwtSecret());
    pushLoginEvent({
      id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
      userId: user.id,
      userName: user.fullName,
      phone: user.phone,
      role: 'user',
      eventType: 'login_password',
      eventTypeLabel: 'ورود با رمز عبور',
      status: 'success',
      statusLabel: 'موفق',
      methodLabel: 'ورود با رمز عبور',
      ipMasked: maskIp(clientIp(req)),
      deviceLabel: deviceLabel(req),
      createdAt: nowIso(),
    });
    saveStore();
    return res.json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeCustomerPublic(user),
    });
  });

  app.post('/api/v1/auth/login-otp/', (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    if (!phone) return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    const ver = verifyOtpChallenge(phone, String(body.code || ''), 'login_otp');
    if (!ver.ok) {
      pushLoginEvent({
        id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
        userName: 'کاربر سایت',
        phone,
        role: 'user',
        eventType: 'login_otp',
        eventTypeLabel: 'ورود با کد یکبار مصرف',
        status: 'failed',
        statusLabel: 'ناموفق',
        methodLabel: 'ورود با کد پیامکی SMS.ir',
        ipMasked: maskIp(clientIp(req)),
        deviceLabel: deviceLabel(req),
        createdAt: nowIso(),
      });
      saveStore();
      return res.status(ver.status).json({ detail: ver.detail });
    }
    const state = getState();
    let user = state.customers.find((u) => u.phone === phone);
    if (!user) {
      const created = nowIso();
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 10)}`,
        firstName: 'کاربر',
        lastName: 'کاشانه',
        fullName: 'کاربر کاشانه',
        phone,
        passwordHash: hashCustomerPassword(crypto.randomBytes(16).toString('hex')),
        isPhoneVerified: true,
        isActive: true,
        joinedAt: created,
      };
      state.customers.push(user);
    } else {
      user.isPhoneVerified = true;
    }
    const tokens = issueCustomerSession(user, getJwtSecret());
    pushLoginEvent({
      id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
      userId: user.id,
      userName: user.fullName,
      phone: user.phone,
      role: 'user',
      eventType: 'login_otp',
      eventTypeLabel: 'ورود با کد یکبار مصرف',
      status: 'success',
      statusLabel: 'موفق',
      methodLabel: 'ورود با کد پیامکی SMS.ir',
      ipMasked: maskIp(clientIp(req)),
      deviceLabel: deviceLabel(req),
      createdAt: nowIso(),
    });
    saveStore();
    return res.json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeCustomerPublic(user),
    });
  });

  app.post('/api/v1/auth/refresh/', (req: Request, res: Response) => {
    const refresh = String(req.body?.refresh || '').trim();
    const verified = verifyCustomerJwt(refresh, getJwtSecret(), 'refresh');
    if (!verified) {
      return res.status(401).json({ detail: 'توکن نوسازی نامعتبر یا منقضی شده است.' });
    }
    const state = getState();
    const session = state.customerSessions.find((s) => s.id === verified.sid && !s.isRevoked);
    const user = state.customers.find((u) => u.id === verified.sub && u.isActive);
    if (!session || !user || new Date(session.expiresAt).getTime() <= Date.now()) {
      return res.status(401).json({ detail: 'نشست کاربری معتبر نیست.' });
    }
    return res.json({
      access: signCustomerJwt({ sub: user.id, sid: session.id, kind: 'access' }, getJwtSecret(), 3600),
      refresh,
    });
  });

  app.post('/api/v1/auth/logout/', (req: Request, res: Response) => {
    const authHeader = String(req.header('Authorization') || '');
    const token = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const verified = verifyCustomerJwt(token, getJwtSecret());
    if (verified) {
      const state = getState();
      const session = state.customerSessions.find((s) => s.id === verified.sid);
      if (session) session.isRevoked = true;
      const user = state.customers.find((u) => u.id === verified.sub);
      if (user) {
        pushLoginEvent({
          id: `ulog-${crypto.randomUUID().slice(0, 10)}`,
          userId: user.id,
          userName: user.fullName,
          phone: user.phone,
          role: 'user',
          eventType: 'logout',
          eventTypeLabel: 'خروج از حساب',
          status: 'success',
          statusLabel: 'موفق',
          methodLabel: 'خروج از حساب',
          ipMasked: maskIp(clientIp(req)),
          deviceLabel: deviceLabel(req),
          createdAt: nowIso(),
        });
      }
      saveStore();
    }
    return res.json({ message: 'خروج از حساب کاربری با موفقیت انجام شد.' });
  });

  app.post('/api/v1/auth/password-reset/', async (req: Request, res: Response) => {
    const phone = normalizeIranPhone(req.body?.phone);
    if (!phone) return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    const result = await dispatchOtpChallenge(phone, 'password_reset', clientIp(req));
    if (!result.ok) {
      return res.status(result.status).json({ detail: result.detail });
    }
    return res.json({
      message: result.message,
      masked_phone: result.maskedPhone,
      expires_in_seconds: result.expiresInSeconds,
      otp_length: result.otpLength,
    });
  });

  app.post('/api/v1/auth/password-reset/confirm/', (req: Request, res: Response) => {
    const body = req.body || {};
    const phone = normalizeIranPhone(body.phone);
    const tokenCode = String(body.token ?? body.code ?? '').trim();
    const newPassword = String(body.new_password ?? body.newPassword ?? '');
    if (!phone) return res.status(400).json({ detail: 'شماره موبایل معتبر نیست.' });
    if (newPassword.length < 8) {
      return res.status(400).json({ detail: 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' });
    }
    const ver = verifyOtpChallenge(phone, tokenCode, 'password_reset');
    if (!ver.ok) return res.status(ver.status).json({ detail: ver.detail });
    const state = getState();
    const user = state.customers.find((u) => u.phone === phone);
    if (!user) return res.status(404).json({ detail: 'حساب کاربری با این شماره یافت نشد.' });
    user.passwordHash = hashCustomerPassword(newPassword);
    user.isPhoneVerified = true;
    saveStore();
    return res.json({ message: 'رمز عبور جدید با موفقیت تنظیم شد.' });
  });

  // --- Admin SMS.ir Endpoints ---
  app.get('/api/v1/admin/sms/settings/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    res.json(serializeSmsIrSettings(getState(), getJwtSecret()));
  });

  const updateSmsSettingsHandler = async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const cfg = state.config;
    const secretSeed = getJwtSecret();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    if ('enabled' in body) cfg.enabled = Boolean(body.enabled);
    if ('environment' in body) {
      const envVal = String(body.environment || '').trim().toLowerCase();
      if (envVal !== 'sandbox' && envVal !== 'production') {
        return res.status(400).json({ detail: 'محیط انتخابی باید سندباکس یا عملیاتی باشد.' });
      }
      cfg.environment = envVal;
    }

    if (body.clearSandboxApiKey || body.clear_sandbox_api_key) {
      cfg.sandboxApiKeyEncrypted = '';
    } else if (typeof (body.sandboxApiKey ?? body.sandbox_api_key) === 'string') {
      const rawSb = String(body.sandboxApiKey ?? body.sandbox_api_key ?? '').trim();
      if (rawSb) cfg.sandboxApiKeyEncrypted = encryptSmsIrSecret(rawSb, secretSeed);
    }

    if (body.clearProductionApiKey || body.clear_production_api_key) {
      cfg.productionApiKeyEncrypted = '';
    } else if (typeof (body.productionApiKey ?? body.production_api_key) === 'string') {
      const rawProd = String(body.productionApiKey ?? body.production_api_key ?? '').trim();
      if (rawProd) cfg.productionApiKeyEncrypted = encryptSmsIrSecret(rawProd, secretSeed);
    }

    if ('sandboxTemplateId' in body || 'sandbox_template_id' in body) {
      const n = Number(body.sandboxTemplateId ?? body.sandbox_template_id);
      if (!Number.isInteger(n) || n <= 0) {
        return res.status(400).json({ detail: 'شناسه قالب سندباکس باید عدد مثبت باشد.' });
      }
      cfg.sandboxTemplateId = n;
    }

    if ('productionTemplateId' in body || 'production_template_id' in body) {
      const val = body.productionTemplateId ?? body.production_template_id;
      if (val === null || val === '') {
        cfg.productionTemplateId = null;
      } else {
        const n = Number(val);
        if (!Number.isInteger(n) || n <= 0) {
          return res.status(400).json({ detail: 'شناسه قالب عملیاتی باید عدد مثبت باشد.' });
        }
        cfg.productionTemplateId = n;
      }
    }

    if ('parameterName' in body || 'parameter_name' in body) {
      const pname = String(body.parameterName ?? body.parameter_name ?? 'Code').trim();
      if (!/^[A-Za-z0-9_]{1,40}$/.test(pname)) {
        return res.status(400).json({ detail: 'نام پارامتر قالب فقط باید شامل حروف انگلیسی، عدد یا _ باشد.' });
      }
      cfg.parameterName = pname;
    }

    if ('selectedLineNumber' in body || 'selected_line_number' in body) {
      cfg.selectedLineNumber = String(body.selectedLineNumber ?? body.selected_line_number ?? '').trim().slice(0, 32);
    }

    const boundInt = (k1: string, k2: string, minV: number, maxV: number, label: string, cur: number) => {
      if (!(k1 in body) && !(k2 in body)) return { ok: true as const, value: cur };
      const v = Number(body[k1] ?? body[k2]);
      if (!Number.isInteger(v) || v < minV || v > maxV) {
        return { ok: false as const, detail: `${label} باید عددی بین ${minV} تا ${maxV} باشد.` };
      }
      return { ok: true as const, value: v };
    };

    const r1 = boundInt('otpLength', 'otp_length', 4, 8, 'طول کد تایید', cfg.otpLength);
    if (!r1.ok) return res.status(400).json({ detail: r1.detail });
    const r2 = boundInt('otpExpirySeconds', 'otp_expiry_seconds', 60, 600, 'مدت اعتبار کد', cfg.otpExpirySeconds);
    if (!r2.ok) return res.status(400).json({ detail: r2.detail });
    const r3 = boundInt(
      'otpResendCooldownSeconds',
      'otp_resend_cooldown_seconds',
      30,
      300,
      'فاصله ارسال مجدد',
      cfg.otpResendCooldownSeconds,
    );
    if (!r3.ok) return res.status(400).json({ detail: r3.detail });
    const r4 = boundInt('otpMaxAttempts', 'otp_max_attempts', 3, 10, 'حداکثر تلاش خطا', cfg.otpMaxAttempts);
    if (!r4.ok) return res.status(400).json({ detail: r4.detail });
    const r5 = boundInt(
      'otpMaxResendsPerWindow',
      'otp_max_resends_per_window',
      2,
      15,
      'سقف ارسال مجدد',
      cfg.otpMaxResendsPerWindow,
    );
    if (!r5.ok) return res.status(400).json({ detail: r5.detail });

    cfg.otpLength = r1.value;
    cfg.otpExpirySeconds = r2.value;
    cfg.otpResendCooldownSeconds = r3.value;
    cfg.otpMaxAttempts = r4.value;
    cfg.otpMaxResendsPerWindow = r5.value;

    // Validate production template status=2 & type=1 if key is configured
    if (cfg.environment === 'production' && cfg.productionTemplateId) {
      const { apiKey } = resolveApiKeyForEnv(state, 'production', secretSeed);
      if (apiKey) {
        try {
          const tplResp = await callSmsIrApi(apiKey, 'GET', `/templates/${cfg.productionTemplateId}`);
          const tplData = (tplResp.data && typeof tplResp.data === 'object' ? tplResp.data : {}) as Record<
            string,
            unknown
          >;
          const normalized = normalizeSmsIrTemplate(tplData);
          if (!normalized.selectableForOtp) {
            return res.status(400).json({
              detail: 'قالب انتخابی باید دارای وضعیت تایید شده آماده ارسال (status=2) و از نوع اعتبارسنجی (type=1) باشد.',
            });
          }
        } catch (err) {
          const msg = err instanceof SmsIrGatewayError ? err.message : 'اعتبارسنجی قالب در SMS.ir ناموفق بود.';
          return res.status(400).json({ detail: msg });
        }
      }
    }

    cfg.updatedAt = nowIso();
    saveStore();
    return res.json(serializeSmsIrSettings(state, secretSeed));
  };

  app.put('/api/v1/admin/sms/settings/', updateSmsSettingsHandler);
  app.patch('/api/v1/admin/sms/settings/', updateSmsSettingsHandler);

  app.post('/api/v1/admin/sms/test/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const cfg = state.config;
    const secretSeed = getJwtSecret();
    const envRaw = String(req.body?.environment || '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envRaw === 'production' || envRaw === 'sandbox' ? envRaw : cfg.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);
    const now = nowIso();

    if (!apiKey) {
      cfg.lastTestedAt = now;
      cfg.lastTestStatus = targetEnv === 'production' ? 'error' : 'sandbox_local';
      cfg.lastErrorMessage =
        targetEnv === 'production'
          ? 'کلید وب سرویس عملیاتی SMS.ir ثبت نشده است.'
          : 'کلید سندباکس ثبت نشده؛ حالت شبیه ساز محلی سندباکس آماده تست است.';
      cfg.updatedAt = now;
      saveStore();
      return res.json({
        ok: targetEnv === 'sandbox',
        environment: targetEnv,
        credit: null,
        linesCount: 0,
        message: cfg.lastErrorMessage,
        settings: serializeSmsIrSettings(state, secretSeed),
      });
    }

    try {
      const creditResp = await callSmsIrApi(apiKey, 'GET', '/credit');
      const linesResp = await callSmsIrApi(apiKey, 'GET', '/line');
      const creditVal = Number(creditResp.data ?? 0) || 0;
      const linesCount = Array.isArray(linesResp.data) ? linesResp.data.length : 0;
      cfg.lastTestedAt = now;
      cfg.lastTestStatus = 'connected';
      cfg.lastErrorMessage = '';
      cfg.updatedAt = now;
      saveStore();
      return res.json({
        ok: true,
        environment: targetEnv,
        credit: creditVal,
        linesCount,
        message: `اتصال به درگاه SMS.ir (${targetEnv === 'production' ? 'عملیاتی' : 'سندباکس'}) با موفقیت تایید شد.`,
        settings: serializeSmsIrSettings(state, secretSeed),
      });
    } catch (err) {
      const msg = err instanceof SmsIrGatewayError ? err.message : 'خطا در تست اتصال SMS.ir';
      cfg.lastTestedAt = now;
      cfg.lastTestStatus = 'error';
      cfg.lastErrorMessage = msg;
      cfg.updatedAt = now;
      saveStore();
      return res.status(400).json({ detail: msg });
    }
  });

  app.get('/api/v1/admin/sms/credit/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const secretSeed = getJwtSecret();
    const envParam = String(req.query.environment || '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envParam === 'production' || envParam === 'sandbox' ? envParam : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);
    if (!apiKey) {
      if (targetEnv === 'sandbox') {
        return res.json({ environment: 'sandbox', credit: 0, simulated: true });
      }
      return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.' });
    }
    try {
      const payload = await callSmsIrApi(apiKey, 'GET', '/credit');
      return res.json({ environment: targetEnv, credit: Number(payload.data ?? 0) || 0, simulated: false });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در استعلام اعتبار' });
    }
  });

  app.get('/api/v1/admin/sms/lines/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const secretSeed = getJwtSecret();
    const envParam = String(req.query.environment || '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envParam === 'production' || envParam === 'sandbox' ? envParam : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);
    if (!apiKey) {
      if (targetEnv === 'sandbox') {
        return res.json({ environment: 'sandbox', lines: ['30007732000000'], simulated: true });
      }
      return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.' });
    }
    try {
      const payload = await callSmsIrApi(apiKey, 'GET', '/line');
      const raw = Array.isArray(payload.data) ? payload.data : [];
      const lines = Array.from(
        new Set(
          raw
            .map((item) =>
              item && typeof item === 'object'
                ? String((item as Record<string, unknown>).lineNumber ?? (item as Record<string, unknown>).number ?? '')
                : String(item ?? ''),
            )
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      );
      return res.json({ environment: targetEnv, lines, simulated: false });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در دریافت خطوط' });
    }
  });

  app.get('/api/v1/admin/sms/templates/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const secretSeed = getJwtSecret();
    const envParam = String(req.query.environment || '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envParam === 'production' || envParam === 'sandbox' ? envParam : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);

    if (targetEnv === 'sandbox' && !apiKey) {
      const results = state.sandboxTemplates
        .filter((t) => t.isActive)
        .map((t) =>
          normalizeSmsIrTemplate({
            templateId: t.templateId,
            name: t.name,
            content: t.content,
            parameterName: t.parameterName,
            type: t.templateType,
            status: t.status,
            isActive: t.isActive,
          }),
        );
      return res.json({ environment: 'sandbox', results, isolatedSandbox: true });
    }

    if (!apiKey) {
      return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir برای دریافت قالب ها ثبت نشده است.' });
    }
    try {
      const payload = await callSmsIrApi(apiKey, 'GET', '/templates');
      const raw = Array.isArray(payload.data) ? payload.data : [];
      const results = raw
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => normalizeSmsIrTemplate(item));
      return res.json({ environment: targetEnv, results, isolatedSandbox: targetEnv === 'sandbox' });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در دریافت قالب ها' });
    }
  });

  app.post('/api/v1/admin/sms/templates/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const secretSeed = getJwtSecret();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const content = String(body.content || '').trim();
    if (name.length < 2) return res.status(400).json({ detail: 'نام قالب باید حداقل ۲ کاراکتر باشد.' });
    const params = extractSmsTemplateParams(content);
    if (params.length === 0) {
      return res.status(400).json({ detail: 'متن قالب باید حداقل یک پارامتر به شکل #Code# داشته باشد.' });
    }
    const envRaw = String(body.environment ?? req.query.environment ?? '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envRaw === 'production' || envRaw === 'sandbox' ? envRaw : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);

    if (targetEnv === 'sandbox' && !apiKey) {
      const maxId = state.sandboxTemplates.reduce((acc, item) => Math.max(acc, item.templateId), 123456);
      const now = nowIso();
      const created: StoredSmsIrSandboxTemplate = {
        templateId: maxId + 1,
        name,
        content,
        parameterName: params[0],
        templateType: 1,
        status: 2,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      state.sandboxTemplates.push(created);
      saveStore();
      return res.status(201).json(
        normalizeSmsIrTemplate({
          templateId: created.templateId,
          name: created.name,
          content: created.content,
          parameterName: created.parameterName,
          type: created.templateType,
          status: created.status,
          isActive: created.isActive,
        }),
      );
    }

    if (!apiKey) return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.' });
    try {
      const payload = await callSmsIrApi(apiKey, 'POST', '/templates', { name, content });
      const dataObj = (payload.data && typeof payload.data === 'object' ? payload.data : {}) as Record<string, unknown>;
      return res.status(201).json(normalizeSmsIrTemplate(dataObj));
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در ایجاد قالب' });
    }
  });

  const updateTemplateHandler = async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const templateId = Number(req.params.templateId);
    if (!Number.isInteger(templateId) || templateId <= 0) {
      return res.status(400).json({ detail: 'شناسه قالب معتبر نیست.' });
    }
    const state = getState();
    const secretSeed = getJwtSecret();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const content = String(body.content || '').trim();
    if (name.length < 2) return res.status(400).json({ detail: 'نام قالب باید حداقل ۲ کاراکتر باشد.' });
    const params = extractSmsTemplateParams(content);
    if (params.length === 0) {
      return res.status(400).json({ detail: 'متن قالب باید حداقل یک پارامتر به شکل #Code# داشته باشد.' });
    }
    const envRaw = String(body.environment ?? req.query.environment ?? '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envRaw === 'production' || envRaw === 'sandbox' ? envRaw : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);

    if (targetEnv === 'sandbox' && !apiKey) {
      const tpl = state.sandboxTemplates.find((t) => Number(t.templateId) === templateId);
      if (!tpl) return res.status(404).json({ detail: 'قالب سندباکس یافت نشد.' });
      if (tpl.status === 1) {
        return res.status(400).json({ detail: 'قالب با وضعیت ۱ (تایید در انتظار) قابل ویرایش نیست.' });
      }
      tpl.name = name;
      tpl.content = content;
      tpl.parameterName = params[0];
      tpl.updatedAt = nowIso();
      saveStore();
      return res.json(
        normalizeSmsIrTemplate({
          templateId: tpl.templateId,
          name: tpl.name,
          content: tpl.content,
          parameterName: tpl.parameterName,
          type: tpl.templateType,
          status: tpl.status,
          isActive: tpl.isActive,
        }),
      );
    }

    if (!apiKey) return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.' });
    try {
      const curPayload = await callSmsIrApi(apiKey, 'GET', `/templates/${templateId}`);
      const curData = (curPayload.data && typeof curPayload.data === 'object' ? curPayload.data : {}) as Record<
        string,
        unknown
      >;
      if (Number(curData.status ?? 0) === 1) {
        return res.status(400).json({ detail: 'قالب با وضعیت ۱ در SMS.ir قابل ویرایش نیست.' });
      }
      const updPayload = await callSmsIrApi(apiKey, 'PUT', `/templates/${templateId}`, { name, content });
      const updData = (
        updPayload.data && typeof updPayload.data === 'object'
          ? updPayload.data
          : { id: templateId, name, content }
      ) as Record<string, unknown>;
      return res.json(normalizeSmsIrTemplate(updData));
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در ویرایش قالب' });
    }
  };

  app.put('/api/v1/admin/sms/templates/:templateId/', updateTemplateHandler);
  app.patch('/api/v1/admin/sms/templates/:templateId/', updateTemplateHandler);

  app.delete('/api/v1/admin/sms/templates/:templateId/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const templateId = Number(req.params.templateId);
    if (!Number.isInteger(templateId) || templateId <= 0) {
      return res.status(400).json({ detail: 'شناسه قالب معتبر نیست.' });
    }
    const state = getState();
    const secretSeed = getJwtSecret();
    const envRaw = String(req.query.environment || '').trim().toLowerCase();
    const targetEnv: SmsIrEnvironment =
      envRaw === 'production' || envRaw === 'sandbox' ? envRaw : state.config.environment;
    const { apiKey } = resolveApiKeyForEnv(state, targetEnv, secretSeed);

    if (targetEnv === 'sandbox' && !apiKey) {
      if (templateId === 123456) {
        return res.status(400).json({ detail: 'قالب پیش فرض سندباکس (123456) قابل حذف نیست.' });
      }
      const before = state.sandboxTemplates.length;
      state.sandboxTemplates = state.sandboxTemplates.filter((t) => Number(t.templateId) !== templateId);
      if (state.sandboxTemplates.length === before) {
        return res.status(404).json({ detail: 'قالب سندباکس مورد نظر یافت نشد.' });
      }
      saveStore();
      return res.json({ deleted: true, templateId });
    }

    if (!apiKey) return res.status(400).json({ detail: 'کلید وب سرویس عملیاتی SMS.ir تنظیم نشده است.' });
    try {
      await callSmsIrApi(apiKey, 'DELETE', `/templates/${templateId}`);
      return res.json({ deleted: true, templateId });
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در حذف قالب' });
    }
  });

  app.get('/api/v1/admin/sms/logs/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const state = getState();
    const envFilter = String(req.query.environment || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || '').trim().toLowerCase();
    let results = [...state.logs];
    if (envFilter === 'sandbox' || envFilter === 'production') {
      results = results.filter((item) => item.environment === envFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      results = results.filter((item) => item.sendStatus === statusFilter);
    }
    return res.json({ results: results.slice(0, 150) });
  });

  app.post('/api/v1/admin/sms/logs/:messageId/check-delivery/', async (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'settings')) return;
    const cleanId = String(req.params.messageId || '').trim();
    const state = getState();
    const log = state.logs.find((item) => item.messageId === cleanId);
    if (!log) return res.status(404).json({ detail: 'گزارش پیامکی با این شناسه یافت نشد.' });

    if (log.sendStatus === 'sandbox_simulated' || cleanId.startsWith('sandbox-')) {
      log.lastCheckedAt = nowIso();
      log.deliveryState = null;
      log.deliveryLabel = 'تست شبیه سازی شده سندباکس (تحویل واقعی به گوشی انجام نشده)';
      saveStore();
      return res.json(log);
    }

    const { apiKey } = resolveApiKeyForEnv(state, log.environment, getJwtSecret());
    if (!apiKey) {
      return res.status(400).json({ detail: 'کلید وب سرویس متناظر با محیط این پیامک ثبت نشده است.' });
    }
    try {
      const report = await callSmsIrApi(apiKey, 'GET', `/send/${encodeURIComponent(cleanId)}`);
      const dataObj = (report.data && typeof report.data === 'object' ? report.data : {}) as Record<string, unknown>;
      const rawState = dataObj.deliveryState;
      const numState = rawState !== null && rawState !== undefined ? Number(rawState) : null;
      log.deliveryState = numState !== null && Number.isFinite(numState) ? numState : null;
      log.deliveryLabel = mapSmsIrDeliveryState(log.deliveryState);
      log.lastCheckedAt = nowIso();
      saveStore();
      return res.json(log);
    } catch (err) {
      return res.status(400).json({ detail: err instanceof SmsIrGatewayError ? err.message : 'خطا در استعلام تحویل' });
    }
  });

  // --- Admin Registered Users Management ---
  app.get('/api/v1/admin/registered-users/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'user_logins')) return;
    const state = getState();
    const search = String(req.query.search || req.query.q || '').trim().toLowerCase();
    const verifiedFilter = String(req.query.verified || 'all').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();

    const all = state.customers.map((u) => ({
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      fullName: u.fullName || `${u.firstName} ${u.lastName}`.trim(),
      phone: u.phone,
      email: '',
      isPhoneVerified: Boolean(u.isPhoneVerified),
      isActive: u.isActive !== false,
      createdAt: u.joinedAt,
      updatedAt: u.lastLoginAt || u.joinedAt,
      lastLoginAt: u.lastLoginAt || null,
    }));

    const summary = {
      total: all.length,
      verifiedCount: all.filter((u) => u.isPhoneVerified).length,
      unverifiedCount: all.filter((u) => !u.isPhoneVerified).length,
      activeCount: all.filter((u) => u.isActive).length,
      inactiveCount: all.filter((u) => !u.isActive).length,
    };

    let filtered = [...all];
    if (search) {
      filtered = filtered.filter(
        (u) =>
          u.fullName.toLowerCase().includes(search) ||
          u.firstName.toLowerCase().includes(search) ||
          u.lastName.toLowerCase().includes(search) ||
          u.phone.includes(search),
      );
    }
    if (verifiedFilter === 'verified') {
      filtered = filtered.filter((u) => u.isPhoneVerified);
    } else if (verifiedFilter === 'unverified') {
      filtered = filtered.filter((u) => !u.isPhoneVerified);
    }
    if (statusFilter === 'active') {
      filtered = filtered.filter((u) => u.isActive);
    } else if (statusFilter === 'inactive') {
      filtered = filtered.filter((u) => !u.isActive);
    }

    filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return res.json({
      summary,
      results: filtered,
      count: filtered.length,
    });
  });

  app.patch('/api/v1/admin/registered-users/:id/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'user_logins')) return;
    const userId = String(req.params.id || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const state = getState();
    const user = state.customers.find((u) => u.id === userId);
    if (!user) {
      return res.status(404).json({ detail: 'کاربر مورد نظر یافت نشد.' });
    }
    if (typeof body.isActive === 'boolean') {
      user.isActive = body.isActive;
      if (!body.isActive) {
        for (const sess of state.customerSessions) {
          if (sess.customerId === user.id) {
            sess.isRevoked = true;
          }
        }
      }
    }
    saveStore();
    return res.json({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: user.fullName || `${user.firstName} ${user.lastName}`.trim(),
      phone: user.phone,
      email: '',
      isPhoneVerified: Boolean(user.isPhoneVerified),
      isActive: user.isActive !== false,
      createdAt: user.joinedAt,
      updatedAt: user.lastLoginAt || user.joinedAt,
      lastLoginAt: user.lastLoginAt || null,
    });
  });
}
