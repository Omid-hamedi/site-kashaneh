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

export function buildCanonicalUrl(path: string): string {
  if (typeof window === 'undefined') {
    return path;
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}${cleanPath}`;
}
