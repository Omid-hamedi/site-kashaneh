const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const JALALI_WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

export const JALALI_WEEKDAY_NAMES = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
] as const;

export interface JalaliDate {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
}

export function toPersianDigitsInline(value: string | number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigitsInline(value: string | number): string {
  return String(value)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm = 1;
  let jd = 1;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthDays(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function jalaliToGregorianISO(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function dateToJalali(date: Date): JalaliDate {
  return gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function jalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  // Returns 0 = Shanbeh (Saturday), 1 = Yekshanbeh ... 6 = Jomeh (Friday)
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  const jsDay = new Date(gy, gm - 1, gd).getDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7;
}

export function todayJalali(): JalaliDate {
  return dateToJalali(new Date());
}

export function toJalaliISO(input?: string | Date): string {
  const date = input instanceof Date ? input : parseAnyDate(input);
  if (!date) return '';
  const { jy, jm, jd } = dateToJalali(date);
  return `${jy}-${String(jm).padStart(2, '0')}-${String(jd).padStart(2, '0')}`;
}

export function parseAnyDate(value?: string | null): Date | null {
  if (!value) return null;
  const normalized = toEnglishDigitsInline(value).trim();
  if (!normalized) return null;

  // Match Jalali date like 1405-01-20 or 1405/1/20
  const jMatch = normalized.match(/^(1[34]\d{2})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (jMatch) {
    const jy = Number(jMatch[1]);
    const jm = Number(jMatch[2]);
    const jd = Number(jMatch[3]);
    if (jm >= 1 && jm <= 12 && jd >= 1 && jd <= jalaliMonthDays(jy, jm)) {
      const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
      return new Date(gy, gm - 1, gd, 12, 0, 0);
    }
  }

  // Match ISO Gregorian date YYYY-MM-DD
  const gMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (gMatch) {
    const gy = Number(gMatch[1]);
    const gm = Number(gMatch[2]);
    const gd = Number(gMatch[3]);
    return new Date(gy, gm - 1, gd, 12, 0, 0);
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function parseGregorianISOToJalali(iso?: string | null): JalaliDate | null {
  const dt = parseAnyDate(iso);
  if (!dt) return null;
  return dateToJalali(dt);
}

export function formatJalaliDate(iso?: string | Date | null, style: 'long' | 'numeric' = 'long'): string {
  if (!iso) return 'نامشخص';
  const dt = iso instanceof Date ? iso : parseAnyDate(iso);
  if (!dt) return toPersianDigitsInline(String(iso));
  const { jy, jm, jd } = dateToJalali(dt);
  if (style === 'numeric') {
    return toPersianDigitsInline(
      `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`,
    );
  }
  const monthName = JALALI_MONTH_NAMES[jm - 1] ?? '';
  return `${toPersianDigitsInline(jd)} ${monthName} ${toPersianDigitsInline(jy)}`;
}

export function formatJalaliDateTime(iso?: string | Date | null): string {
  if (!iso) return 'نامشخص';
  const dt = iso instanceof Date ? iso : parseAnyDate(iso);
  if (!dt) return toPersianDigitsInline(String(iso));
  const { jy, jm, jd } = dateToJalali(dt);
  const monthName = JALALI_MONTH_NAMES[jm - 1] ?? '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${toPersianDigitsInline(jd)} ${monthName} ${toPersianDigitsInline(jy)}، ساعت ${toPersianDigitsInline(`${hh}:${mm}`)}`;
}

export function formatJalaliMonthYear(jy: number, jm: number): string {
  const monthName = JALALI_MONTH_NAMES[jm - 1] ?? '';
  return `${monthName} ${toPersianDigitsInline(jy)}`;
}
