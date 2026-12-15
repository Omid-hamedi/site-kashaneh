import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidIranMobile(phone: string): boolean {
  const normalized = toEnglishDigits(phone).replace(/[\s-]/g, '');
  return /^09\d{9}$/.test(normalized);
}

export function toEnglishDigits(input: string): string {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return input
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}

export const PHONE_PLACEHOLDER_FA = 'شماره را با صفر وارد کنید';

export function sanitizePhoneInput(raw: string): string {
  return toEnglishDigits(raw)
    .replace(/\D/g, '')
    .slice(0, 13);
}

export function isValidDigitsPhone(phone: string): boolean {
  const normalized = sanitizePhoneInput(phone);
  return /^0\d{7,12}$/.test(normalized);
}

export function validatePhoneErrorFa(
  phone: string,
  options: { required?: boolean; mobileOnly?: boolean; label?: string } = {}
): string | null {
  const { required = true, mobileOnly = false, label = 'شماره تماس' } = options;
  const cleaned = sanitizePhoneInput(phone);
  if (!cleaned) {
    return required ? `${label} الزامی است.` : null;
  }
  if (!cleaned.startsWith('0')) {
    return `${label} باید با صفر شروع شود.`;
  }
  if (cleaned.length > 13) {
    return `${label} نباید بیشتر از ۱۳ رقم باشد.`;
  }
  if (mobileOnly) {
    if (!/^09\d{9}$/.test(cleaned)) {
      return `${label} موبایل معتبر نیست (مثال: 09140000000).`;
    }
  } else if (cleaned.length < 8) {
    return `${label} باید حداقل ۸ رقم و حداکثر ۱۳ رقم و با صفر شروع شود.`;
  }
  return null;
}

const CENTRAL_SITE_URL_STORAGE_KEY = 'kashaneh_central_public_site_url';
const FALLBACK_FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%230B1F3A'/%3E%3Cpath d='M16 30L32 16l16 14v18H36V36h-8v12H16V30z' fill='%23C59B27'/%3E%3C/svg%3E";
let cachedCentralSiteUrl = '';

export function validateAndNormalizePublicSiteUrlFa(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const val = raw.trim();
  if (!val) return { ok: true, value: '' };
  if (/[\s<>"'`\\]/.test(val) || val.toLowerCase().includes('placeholder')) {
    return {
      ok: false,
      error: 'آدرس اینترنتی سایت نباید شامل فاصله، کاراکتر غیرمجاز یا مقدار آزمایشی باشد.',
    };
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'آدرس اصلی سایت باید با https:// یا http:// شروع شود.' };
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return { ok: false, error: 'دامنه آدرس اینترنتی سایت معتبر نیست.' };
    }
    if (parsed.search || parsed.hash) {
      return { ok: false, error: 'آدرس اصلی سایت نباید شامل پارامتر یا هشتگ (#) باشد.' };
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return { ok: true, value: `${parsed.protocol}//${parsed.host}${cleanPath}` };
  } catch {
    return {
      ok: false,
      error: 'فرمت آدرس اینترنتی معتبر نیست (مثال: https://example.ir).',
    };
  }
}

export function setCentralPublicSiteUrl(url?: string): void {
  const checked = validateAndNormalizePublicSiteUrlFa(url || '');
  const clean = checked.ok ? checked.value : '';
  cachedCentralSiteUrl = clean;
  if (typeof window !== 'undefined') {
    try {
      if (clean) {
        window.localStorage.setItem(CENTRAL_SITE_URL_STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(CENTRAL_SITE_URL_STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }
}

export function getCentralPublicSiteUrl(): string {
  if (cachedCentralSiteUrl) return cachedCentralSiteUrl;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(CENTRAL_SITE_URL_STORAGE_KEY) || '';
      if (stored) {
        cachedCentralSiteUrl = stored;
        return stored;
      }
    } catch {
      // ignore
    }
  }
  return '';
}

export function buildCanonicalUrl(path: string, overrideBaseUrl?: string): string {
  const base =
    (overrideBaseUrl || '').trim().replace(/\/+$/, '') ||
    getCentralPublicSiteUrl() ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

export function syncDocumentFavicon(faviconUrl?: string, brandLogoUrl?: string): void {
  if (typeof document === 'undefined') return;
  const candidate = (faviconUrl || '').trim() || (brandLogoUrl || '').trim();
  const safeCandidate =
    candidate &&
    !candidate.toLowerCase().startsWith('javascript:') &&
    !candidate.toLowerCase().startsWith('vbscript:')
      ? candidate
      : FALLBACK_FAVICON_DATA_URI;
  let linkEl = document.getElementById('kashaneh-dynamic-favicon') as HTMLLinkElement | null;
  if (!linkEl) {
    linkEl = document.head.querySelector('link[rel~="icon"]') as HTMLLinkElement | null;
  }
  if (!linkEl) {
    linkEl = document.createElement('link');
    linkEl.id = 'kashaneh-dynamic-favicon';
    linkEl.rel = 'icon';
    document.head.appendChild(linkEl);
  }
  const lower = safeCandidate.toLowerCase();
  if (lower.endsWith('.ico')) {
    linkEl.type = 'image/x-icon';
  } else if (lower.endsWith('.png')) {
    linkEl.type = 'image/png';
  } else if (lower.endsWith('.webp')) {
    linkEl.type = 'image/webp';
  } else if (lower.startsWith('data:image/svg+xml')) {
    linkEl.type = 'image/svg+xml';
  } else {
    linkEl.removeAttribute('type');
  }
  if (linkEl.getAttribute('href') !== safeCandidate) {
    linkEl.setAttribute('href', safeCandidate);
  }
}
