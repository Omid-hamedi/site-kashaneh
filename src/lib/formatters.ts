import type {
  CustomerRequestStatus,
  DealType,
  PropertyCategorySlug,
  PropertyPrefix,
  PropertyStatus,
  PublishJobStatus,
  UserRole,
} from '../types/kashaneh';
import { formatJalaliDate, formatJalaliDateTime } from './jalali';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export const ORDERED_CATEGORIES: Array<{
  slug: PropertyCategorySlug;
  label: string;
  prefix: PropertyPrefix;
}> = [
  { slug: 'apartment', label: 'آپارتمان', prefix: 'APT' },
  { slug: 'courtyard', label: 'حیاط', prefix: 'HAY' },
  { slug: 'shop', label: 'مغازه', prefix: 'MAG' },
  { slug: 'villa_garden', label: 'باغ و ویلا', prefix: 'BAG' },
  { slug: 'land', label: 'زمین و کلنگی', prefix: 'ZAM' },
  { slug: 'industrial', label: 'سوله و کارخانه', prefix: 'SOL' },
];

export const ALL_DEAL_TYPES: Array<{ value: DealType; label: string }> = [
  { value: 'sale', label: 'خرید' },
  { value: 'sell', label: 'به فروش' },
  { value: 'presale', label: 'پیش خرید' },
  { value: 'pre_sell', label: 'پیش فروش' },
  { value: 'mortgage', label: 'رهن' },
  { value: 'rent', label: 'اجاره' },
  { value: 'partnership', label: 'مشارکت' },
];

export function allowedDealTypesForCategory(category?: PropertyCategorySlug | 'all' | string): DealType[] {
  if (!category || category === 'all') {
    return ['sale', 'sell', 'presale', 'pre_sell', 'mortgage', 'rent', 'partnership'];
  }
  switch (category) {
    case 'apartment':
      return ['sale', 'sell', 'presale', 'pre_sell', 'mortgage', 'rent', 'partnership'];
    case 'courtyard':
    case 'shop':
    case 'villa_garden':
      return ['sale', 'sell', 'mortgage', 'rent', 'partnership'];
    case 'land':
    case 'industrial':
      return ['sale', 'sell', 'partnership'];
    default:
      return ['sale', 'sell', 'mortgage', 'rent', 'partnership'];
  }
}

export function categoryHasBedrooms(category?: PropertyCategorySlug | 'all' | string): boolean {
  return category === 'apartment' || category === 'courtyard' || category === 'villa_garden';
}

export function categoryHasFloor(category?: PropertyCategorySlug | 'all' | string): boolean {
  return category === 'apartment' || category === 'shop';
}

export function categoryHasTotalFloors(category?: PropertyCategorySlug | 'all' | string): boolean {
  return category === 'apartment' || category === 'shop' || category === 'villa_garden';
}

export function categoryHasYearBuilt(category?: PropertyCategorySlug | 'all' | string): boolean {
  return category !== 'land';
}

export function categoryIsVillaGarden(category?: PropertyCategorySlug | 'all' | string): boolean {
  return category === 'villa_garden';
}

export function facilityOptionsForCategory(category?: PropertyCategorySlug | 'all' | string): string[] {
  switch (category) {
    case 'apartment':
      return ['آسانسور', 'پارکینگ', 'انباری', 'بالکن', 'پکیج و رادیاتور', 'لابی'];
    case 'courtyard':
      return ['انباری', 'بالکن', 'حیاط اختصاصی', 'زیرزمین'];
    case 'shop':
      return ['انشعابات کامل', 'کرکره برقی', 'شیشه سکوریت', 'بالکن تجاری', 'سرویس بهداشتی'];
    case 'villa_garden':
      return ['استخر', 'انشعابات کامل', 'سهمیه آب', 'نگهبانی', 'آلاچیق', 'پارکینگ'];
    case 'land':
      return ['دستور نقشه', 'حصارکشی', 'بر اصلی خیابان'];
    case 'industrial':
      return ['برق سه فاز', 'گاز صنعتی', 'اداری و دفتری', 'جرثقیل سقفی', 'تریلی رو'];
    default:
      return ['آسانسور', 'پارکینگ', 'انباری', 'بالکن', 'انشعابات کامل', 'برق سه فاز'];
  }
}

export const DOCUMENT_TYPE_OPTIONS = [
  'تک برگ',
  'تک برگ سبز',
  'تک برگ جدید',
  'سند دفترچه ای',
  'سند عادی',
  'مالکیت',
  'قولنامه معتبر',
  'ششدانگ',
  'سند تجاری',
  'سرقفلی',
];

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function toEnglishDigits(value: string | number): string {
  return String(value)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function parseNumericInput(raw: string): number | null {
  const ascii = toEnglishDigits(raw)
    .replace(/[,٬،\s_]/g, '')
    .replace(/[^\d]/g, '');
  if (!ascii) return null;
  const num = Number(ascii);
  return Number.isFinite(num) ? num : null;
}

export function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return toPersianDigits(new Intl.NumberFormat('en-US').format(Math.round(value)));
}

export function formatTomanParts(amount: number): { numberText: string; unitText: string } {
  if (!amount || amount <= 0) {
    return { numberText: 'توافقی', unitText: '' };
  }
  return {
    numberText: formatNumberFa(amount),
    unitText: 'تومان',
  };
}

export function formatCommaSeparatedDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const digits = toEnglishDigits(String(value)).replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const PERSIAN_ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const PERSIAN_TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const PERSIAN_TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const PERSIAN_HUNDREDS = ['', 'یکصد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const PERSIAN_SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوادریلیون'];

function threeDigitChunkToPersianWords(chunk: number): string {
  if (chunk <= 0 || chunk >= 1000) return '';
  const parts: string[] = [];
  const h = Math.floor(chunk / 100);
  const rem = chunk % 100;
  if (h > 0) parts.push(PERSIAN_HUNDREDS[h]);
  if (rem >= 10 && rem < 20) {
    parts.push(PERSIAN_TEENS[rem - 10]);
  } else {
    const t = Math.floor(rem / 10);
    const o = rem % 10;
    if (t > 0) parts.push(PERSIAN_TENS[t]);
    if (o > 0) parts.push(PERSIAN_ONES[o]);
  }
  return parts.join(' و ');
}

export function numberToPersianWords(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const asciiDigits = toEnglishDigits(String(value)).replace(/[^\d]/g, '');
  if (!asciiDigits) return '';
  const cleaned = asciiDigits.replace(/^0+/, '') || '0';
  if (cleaned === '0') return 'صفر';

  const chunks: number[] = [];
  for (let end = cleaned.length; end > 0; end -= 3) {
    const start = Math.max(0, end - 3);
    chunks.push(Number(cleaned.slice(start, end)));
  }

  const words: string[] = [];
  for (let i = chunks.length - 1; i >= 0; i -= 1) {
    const val = chunks[i];
    if (!val) continue;
    const chunkText = threeDigitChunkToPersianWords(val);
    const scaleText = PERSIAN_SCALES[i] ?? '';
    words.push(scaleText ? `${chunkText} ${scaleText}` : chunkText);
  }
  return words.join(' و ');
}

export function formatToman(amount: number): string {
  if (!amount || amount <= 0) return 'توافقی';
  if (amount >= 1_000_000_000) {
    const billions = amount / 1_000_000_000;
    const rounded = Number.isInteger(billions) ? String(billions) : billions.toFixed(1).replace(/\.0$/, '');
    return `${toPersianDigits(rounded)} میلیارد تومان`;
  }
  if (amount >= 1_000_000) {
    const millions = Math.round(amount / 1_000_000);
    return `${formatNumberFa(millions)} میلیون تومان`;
  }
  return `${formatNumberFa(amount)} تومان`;
}

export function dealTypeLabel(dealType: DealType): string {
  switch (dealType) {
    case 'sale':
      return 'خرید';
    case 'sell':
      return 'به فروش';
    case 'presale':
      return 'پیش خرید';
    case 'pre_sell':
      return 'پیش فروش';
    case 'mortgage':
      return 'رهن';
    case 'rent':
      return 'اجاره';
    case 'partnership':
      return 'مشارکت';
    default:
      return dealType;
  }
}

export function customerRequestDealTypeLabel(dealType: DealType): string {
  switch (dealType) {
    case 'sale':
      return 'فروش';
    case 'sell':
      return 'به فروش';
    case 'presale':
      return 'پیش فروش';
    case 'pre_sell':
      return 'پیش فروش';
    default:
      return dealTypeLabel(dealType);
  }
}

export function categoryLabel(category: PropertyCategorySlug | string): string {
  const found = ORDERED_CATEGORIES.find((c) => c.slug === category);
  if (found) return found.label;
  return category;
}

export function prefixFromCategory(category: PropertyCategorySlug | string): PropertyPrefix {
  const found = ORDERED_CATEGORIES.find((c) => c.slug === category);
  return found ? found.prefix : 'APT';
}

export function statusLabel(status: PropertyStatus): string {
  switch (status) {
    case 'active':
      return 'موجود و فعال';
    case 'inactive':
      return 'غیرفعال';
    case 'sold':
      return 'فروخته شده';
    case 'rented':
      return 'اجاره رفته';
    case 'pending_deletion':
      return 'در انتظار حذف';
    case 'archived':
      return 'آرشیوشده';
    default:
      return status;
  }
}

export function customerRequestStatusLabel(status: CustomerRequestStatus): string {
  switch (status) {
    case 'pending_review':
      return 'در انتظار بررسی';
    case 'coordinating':
      return 'در حال هماهنگی';
    case 'needs_info':
      return 'نیازمند تکمیل اطلاعات';
    case 'approved':
      return 'تایید شده';
    case 'rejected':
      return 'رد شده';
    case 'converted':
      return 'تبدیل شده به آگهی';
    default:
      return status;
  }
}

export function publishStatusLabel(status: PublishJobStatus): string {
  switch (status) {
    case 'queued':
      return 'در صف';
    case 'sending':
      return 'در حال ارسال';
    case 'success':
      return 'موفق';
    case 'failed':
      return 'ناموفق';
    case 'pending_delete':
      return 'در انتظار حذف';
    case 'deleted':
      return 'حذف شده';
    case 'delete_failed':
      return 'حذف ناموفق';
    default:
      return status;
  }
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'مدیر ارشد';
    case 'editor':
      return 'ویرایشگر و اپراتور';
    case 'advisor':
      return 'کارشناس املاک';
    case 'user':
    default:
      return 'کاربر عضو';
  }
}

export function formatDateFa(iso: string): string {
  return formatJalaliDate(iso, 'long');
}

export function formatDateTimeFa(iso: string): string {
  return formatJalaliDateTime(iso);
}

export function formatFileSizeFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes >= 1024 * 1024) {
    return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
  }
  return `${formatNumberFa(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
}

export function getCurrentJalaliYear(): number {
  const now = new Date();
  const gy = now.getFullYear();
  const gm = now.getMonth() + 1;
  const gd = now.getDate();
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
  }
  return jy;
}

export function formatPropertyCodeSample(params: {
  prefix: string;
  sequenceNumber: number;
  digitsCount: number;
  separator?: string;
  pattern?: string;
  suffix?: string;
  includeYear?: boolean;
  categorySlug?: string;
}): string {
  const cleanPrefix = (params.prefix || 'OFC').trim().toUpperCase().slice(0, 12);
  const rawSep = (params.separator ?? '-').trim();
  const cleanSep = rawSep === '' || ['-', '_', '/', '.'].includes(rawSep) ? rawSep : '-';
  const cleanSuffix = (params.suffix || '').trim().toUpperCase().slice(0, 12);
  const includeYear = Boolean(params.includeYear) || (params.pattern || '').toUpperCase().includes('{YEAR}');
  let cleanPattern = (params.pattern || '').trim().toUpperCase();
  if (!cleanPattern) {
    cleanPattern = includeYear ? '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}' : '{PREFIX}{SEP}{SEQ}';
    if (cleanSuffix) cleanPattern += '{SEP}{SUFFIX}';
  }
  if (!cleanPattern.includes('{SEQ}')) {
    cleanPattern = `${cleanPattern}{SEP}{SEQ}`;
  }
  const digits = Math.max(3, Math.min(8, Math.floor(Number(params.digitsCount) || 4)));
  const seqNum = Math.max(1, Math.floor(Number(params.sequenceNumber) || 1001));
  const seqText = String(seqNum).padStart(digits, '0');
  const yearText = includeYear ? String(getCurrentJalaliYear()) : '';
  const catToken = (params.categorySlug || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  let rendered = cleanPattern
    .replaceAll('{PREFIX}', cleanPrefix)
    .replaceAll('{SEQ}', seqText)
    .replaceAll('{YEAR}', yearText)
    .replaceAll('{SUFFIX}', cleanSuffix)
    .replaceAll('{CAT}', catToken)
    .replaceAll('{SEP}', cleanSep);

  if (cleanSep) {
    const escaped = cleanSep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    rendered = rendered.replace(new RegExp(`${escaped}{2,}`, 'g'), cleanSep);
    rendered = rendered.replace(new RegExp(`^${escaped}+|${escaped}+$`, 'g'), '');
  } else {
    rendered = rendered.replace(/[-_/.]{2,}/g, '');
  }
  return (rendered || `${cleanPrefix}-${seqText}`).slice(0, 32);
}

