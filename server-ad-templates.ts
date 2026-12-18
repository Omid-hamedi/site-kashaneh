import crypto from 'node:crypto';

export type AdTemplateDealScope = 'all' | 'sale_only' | 'rent_only' | 'mortgage_only';
export type AdTemplateDealType = 'all' | 'sale_presale' | 'sale' | 'presale' | 'rent_mortgage' | 'rent' | 'mortgage' | 'partnership';

export interface AdTemplateFieldConfig {
  id: string;
  fieldKey: string;
  label: string;
  enabled: boolean;
  showLabel: boolean;
  prefixText: string;
  suffixText: string;
  staticValue: string;
  dealScope: AdTemplateDealScope;
  booleanTrueText: string;
  booleanFalseText: string;
  sourceType: string;
}

export type AdTemplateMediaOrder = 'primary_first' | 'gallery_order' | 'videos_first';

export type AdTemplateLocationDisplayMode =
  | 'none'
  | 'city_neighbourhood'
  | 'approximate'
  | 'link_only'
  | 'exact_internal';

export const AD_LOCATION_DISPLAY_MODES: Array<{
  key: AdTemplateLocationDisplayMode;
  level: number;
  label: string;
  description: string;
}> = [
  {
    key: 'none',
    level: 1,
    label: 'عدم نمایش موقعیت',
    description: 'هیچ داده مکانی یا لینک نقشه ای در متن آگهی قرار نمی گیرد.',
  },
  {
    key: 'city_neighbourhood',
    level: 2,
    label: 'فقط نام شهر و محله',
    description: 'تنها نام استان، شهر و محله بدون مختصات و لینک نقشه نمایش داده می شود.',
  },
  {
    key: 'approximate',
    level: 3,
    label: 'موقعیت تقریبی + لینک محدوده',
    description: 'محدوده تقریبی و لینک مشاهده محدوده تقریبی روی نقشه عمومی نمایش داده می شود.',
  },
  {
    key: 'link_only',
    level: 4,
    label: 'لینک مشاهده موقعیت در سایت / نقشه',
    description: 'لینک صفحه ملک در سایت یا نقشه عمومی OpenStreetMap درج می شود.',
  },
  {
    key: 'exact_internal',
    level: 5,
    label: 'موقعیت دقیق (فقط پیش نمایش داخلی مدیریت)',
    description: 'مختصات و نشانی دقیق تنها در پیش نمایش داخلی پنل نمایش داده می شود و در انتشار عمومی کانال ها مسدود است.',
  },
];

export interface AdTemplateMediaPolicy {
  includeMedia: boolean;
  maxImages: number;
  includeVideo: boolean;
  mediaOrder: AdTemplateMediaOrder;
}

export interface AdPreviewMediaItem {
  id: string;
  title: string;
  mediaType: 'image' | 'video';
  isPrimary: boolean;
  sortOrder: number;
  url: string;
  thumbnailUrl: string;
  altText: string;
}

export interface StoredAdTemplate {
  id: string;
  key: string;
  name: string;
  description: string;
  categorySlug: string;
  dealType: AdTemplateDealType;
  isActive: boolean;
  isDefault: boolean;
  isSystemCore: boolean;
  headerText: string;
  footerText: string;
  dividerText: string;
  includeContactInfo: boolean;
  includeSocialLinks: boolean;
  includeSiteUrl: boolean;
  locationDisplayMode?: AdTemplateLocationDisplayMode;
  includeMapLink?: boolean;
  includeMedia: boolean;
  maxImages: number;
  includeVideo: boolean;
  mediaOrder: AdTemplateMediaOrder;
  fieldsConfig: AdTemplateFieldConfig[];
  sortOrder: number;
  createdByLabel: string;
  updatedByLabel: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

export interface StoredAdTemplateAuditLog {
  id: string;
  templateId: string | null;
  templateKey: string;
  templateName: string;
  action: string;
  source: string;
  actorType: string;
  actorLabel: string;
  details: string;
  beforeSnapshot?: Record<string, unknown>;
  afterSnapshot?: Record<string, unknown>;
  createdAt: string;
}

export interface StoredChatbotAdDraft {
  id: string;
  conversationId: string | null;
  actorScope: 'admin' | 'customer' | 'guest';
  actorLabel: string;
  templateId: string | null;
  templateKey: string;
  templateName: string;
  propertyId: string | null;
  propertyCode: string;
  categorySlug: string;
  dealType: string;
  inputPayload: Record<string, unknown>;
  renderedText: string;
  editedText: string;
  status: 'draft' | 'published';
  publishedPlatforms: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AdContactContext {
  brandName: string;
  officeAddress: string;
  mainPhone: string;
  supportPhone: string;
  workingHours: string;
  telegramUrl: string;
  instagramUrl: string;
  rubikaUrl: string;
  whatsappUrl: string;
  publicSiteUrl: string;
}

export const AVAILABLE_AD_FIELD_CATALOG: Array<{
  field_key: string;
  default_label: string;
  kind: string;
  deal_scope?: AdTemplateDealScope;
  default_suffix?: string;
}> = [
  { field_key: 'code', default_label: 'کد ملک', kind: 'core' },
  { field_key: 'title', default_label: 'عنوان آگهی', kind: 'core' },
  { field_key: 'category_title', default_label: 'نوع ملک', kind: 'core' },
  { field_key: 'deal_type_label', default_label: 'نوع معامله', kind: 'core' },
  { field_key: 'location', default_label: 'محدوده', kind: 'core' },
  { field_key: 'city_district', default_label: 'شهر و محله', kind: 'core' },
  { field_key: 'province', default_label: 'استان', kind: 'location' },
  { field_key: 'city', default_label: 'شهر', kind: 'location' },
  { field_key: 'neighbourhood', default_label: 'محله', kind: 'location' },
  { field_key: 'street', default_label: 'خیابان یا گذر عمومی', kind: 'location' },
  { field_key: 'public_address', default_label: 'نشانی عمومی ملک', kind: 'location' },
  { field_key: 'location_notes', default_label: 'توضیحات موقعیت مکانی', kind: 'location' },
  { field_key: 'coordinates', default_label: 'مختصات جغرافیایی', kind: 'location' },
  { field_key: 'map_link', default_label: 'لینک نقشه OpenStreetMap', kind: 'location' },
  { field_key: 'location_link', default_label: 'لینک مشاهده موقعیت ملک', kind: 'location' },
  { field_key: 'map_preview', default_label: 'خلاصه موقعیت روی نقشه', kind: 'location' },
  { field_key: 'boundary', default_label: 'وضعیت محدوده و مرز ثبت شده', kind: 'location' },
  { field_key: 'area', default_label: 'متراژ', kind: 'core', default_suffix: 'متر مربع' },
  { field_key: 'land_area', default_label: 'مساحت زمین', kind: 'core', default_suffix: 'متر مربع' },
  { field_key: 'bedrooms', default_label: 'تعداد خواب', kind: 'core', default_suffix: 'خواب' },
  { field_key: 'bathrooms', default_label: 'سرویس و حمام', kind: 'core' },
  { field_key: 'floor', default_label: 'طبقه', kind: 'core' },
  { field_key: 'total_floors', default_label: 'تعداد طبقات', kind: 'core' },
  { field_key: 'has_elevator', default_label: 'آسانسور', kind: 'boolean' },
  { field_key: 'has_parking', default_label: 'پارکینگ', kind: 'boolean' },
  { field_key: 'year_built', default_label: 'سال ساخت', kind: 'core' },
  { field_key: 'car_accessible_alley', default_label: 'وضعیت کوچه', kind: 'boolean' },
  { field_key: 'habitable', default_label: 'وضعیت سکونت', kind: 'boolean' },
  { field_key: 'has_villa', default_label: 'ویلا دارد', kind: 'boolean' },
  { field_key: 'fruit_garden', default_label: 'باغ میوه', kind: 'boolean' },
  { field_key: 'plantable_land', default_label: 'زمین خالی مناسب برای کاشت', kind: 'boolean' },
  { field_key: 'water_channels_count', default_label: 'تعداد راه آب', kind: 'dynamic' },
  { field_key: 'utilities', default_label: 'انشعابات', kind: 'dynamic' },
  { field_key: 'document_type', default_label: 'نوع سند', kind: 'dynamic' },
  { field_key: 'features', default_label: 'امکانات ویژه', kind: 'list' },
  { field_key: 'price', default_label: 'قیمت کل', kind: 'financial', deal_scope: 'sale_only', default_suffix: 'تومان' },
  { field_key: 'price_per_meter', default_label: 'قیمت هر متر', kind: 'financial', deal_scope: 'sale_only', default_suffix: 'تومان' },
  { field_key: 'deposit', default_label: 'رهن', kind: 'financial', deal_scope: 'rent_only', default_suffix: 'تومان' },
  { field_key: 'monthly_rent', default_label: 'اجاره', kind: 'financial', deal_scope: 'rent_only', default_suffix: 'تومان' },
  { field_key: 'full_mortgage', default_label: 'رهن کامل', kind: 'financial', deal_scope: 'mortgage_only', default_suffix: 'تومان' },
  { field_key: 'description', default_label: 'توضیحات', kind: 'text' },
  { field_key: 'divider', default_label: 'خط جداکننده', kind: 'static' },
  { field_key: 'office_address', default_label: 'آدرس دفتر', kind: 'contact' },
  { field_key: 'office_phones', default_label: 'تلفن دفتر', kind: 'contact' },
  { field_key: 'contact_links', default_label: 'لینک ها و راه های ارتباطی', kind: 'contact' },
  { field_key: 'site_link', default_label: 'لینک مشاهده آگهی در سایت', kind: 'contact' },
  { field_key: 'static', default_label: 'متن یا فیلد سفارشی', kind: 'static' },
];

const CONFIDENTIAL_FORBIDDEN_KEYS = [
  'owner_name',
  'owner_phone',
  'exact_address',
  'alley_plaque',
  'exact_lat',
  'exact_lng',
  'internal_notes',
];

export class ConfidentialLeakDetectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfidentialLeakDetectedError';
  }
}

const CONFIDENTIAL_PLACEHOLDER_SENTINELS = new Set([
  'ثبت نشده',
  'تنظیم نشده',
  'نامشخص',
  'ندارد',
  'خالی',
  'none',
  'null',
  'n/a',
  '-',
  '—',
]);

function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function normalizeGuardText(value: unknown): string {
  return toAsciiDigits(String(value ?? ''))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function digitsOnly(value: unknown): string {
  return toAsciiDigits(String(value ?? '')).replace(/\D+/g, '');
}

export function assertNoConfidentialLeak(
  renderedText: string,
  confidentialValues?: Record<string, unknown> | null,
  publicValues?: string[] | null,
): void {
  const lowered = renderedText.toLowerCase();
  for (const key of CONFIDENTIAL_FORBIDDEN_KEYS) {
    if (lowered.includes(key)) {
      throw new ConfidentialLeakDetectedError('افشای کلید محرمانه در خروجی آگهی شناسایی شد.');
    }
  }
  if (confidentialValues) {
    const normalizedRendered = normalizeGuardText(renderedText);
    const renderedDigits = digitsOnly(renderedText);
    const normalizedPublic = (publicValues ?? [])
      .map((v) => normalizeGuardText(v))
      .filter((v) => v.length >= 4);
    const publicDigitTokens = new Set(
      (publicValues ?? []).map((v) => digitsOnly(v)).filter((d) => d.length >= 7),
    );

    for (const k of ['owner_name', 'owner_phone', 'exact_address', 'alley_plaque']) {
      const rawVal = String(confidentialValues[k] ?? '').trim();
      const normVal = normalizeGuardText(rawVal);
      if (!normVal || CONFIDENTIAL_PLACEHOLDER_SENTINELS.has(normVal)) continue;

      if (k === 'owner_phone') {
        const phoneDigits = digitsOnly(rawVal);
        if (phoneDigits.length < 7 || publicDigitTokens.has(phoneDigits)) continue;
        if (renderedDigits.includes(phoneDigits)) {
          throw new ConfidentialLeakDetectedError(
            'اطلاعات محرمانه مالک یا آدرس دقیق نباید در خروجی آگهی منتشر شود.',
          );
        }
        continue;
      }

      if (normVal.length < 4) continue;
      if (normalizedPublic.some((pub) => pub.includes(normVal))) continue;
      if (normalizedRendered.includes(normVal)) {
        throw new ConfidentialLeakDetectedError(
          'اطلاعات محرمانه مالک یا آدرس دقیق نباید در خروجی آگهی منتشر شود.',
        );
      }
    }
  }
}

function makeField(
  fieldKey: string,
  label: string,
  opts: Partial<AdTemplateFieldConfig> = {},
): AdTemplateFieldConfig {
  return {
    id: opts.id ?? fieldKey,
    fieldKey,
    label,
    enabled: opts.enabled ?? true,
    showLabel: opts.showLabel ?? true,
    prefixText: opts.prefixText ?? '',
    suffixText: opts.suffixText ?? '',
    staticValue: opts.staticValue ?? '',
    dealScope: opts.dealScope ?? 'all',
    booleanTrueText: opts.booleanTrueText ?? 'دارد',
    booleanFalseText: opts.booleanFalseText ?? 'ندارد',
    sourceType: opts.sourceType ?? 'auto',
  };
}

interface DefaultTemplateSeed {
  key: string;
  name: string;
  description: string;
  categorySlug: string;
  dealType: AdTemplateDealType;
  isActive: boolean;
  isDefault: boolean;
  isSystemCore: boolean;
  headerText: string;
  footerText: string;
  dividerText: string;
  includeContactInfo: boolean;
  includeSocialLinks: boolean;
  includeSiteUrl: boolean;
  sortOrder: number;
  fieldsConfig: AdTemplateFieldConfig[];
}

export const DEFAULT_AD_TEMPLATES: DefaultTemplateSeed[] = [
  {
    key: 'sale_apartment',
    name: 'فروش آپارتمان',
    description: 'قالب استاندارد فروش و پیش فروش آپارتمان با مشخصات امکانات و قیمت کل',
    categorySlug: 'apartment',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش آپارتمان | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 10,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('bedrooms', 'تعداد خواب', { suffixText: 'خواب' }),
      makeField('has_elevator', 'آسانسور', { booleanTrueText: 'دارد', booleanFalseText: 'ندارد' }),
      makeField('has_parking', 'پارکینگ', { booleanTrueText: 'دارد', booleanFalseText: 'ندارد' }),
      makeField('year_built', 'سال ساخت'),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_courtyard',
    name: 'فروش حیاط',
    description: 'قالب استاندارد فروش خانه ویلایی و حیاط با وضعیت کوچه و سکونت',
    categorySlug: 'courtyard',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش حیاط | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 20,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('car_accessible_alley', 'وضعیت کوچه', {
        booleanTrueText: 'ماشین رو',
        booleanFalseText: 'ماشین نرو',
      }),
      makeField('habitable', 'وضعیت سکونت', {
        booleanTrueText: 'قابل سکونت است',
        booleanFalseText: 'قابل سکونت نیست',
      }),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_villa_garden',
    name: 'فروش باغ و ویلا',
    description: 'قالب استاندارد فروش باغ و ویلا با اطلاعات سند، وضعیت ویلا و راه آب',
    categorySlug: 'villa_garden',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش باغ و ویلا | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 30,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('land_area', 'مساحت زمین', { suffixText: 'متر مربع' }),
      makeField('document_type', 'نوع سند'),
      makeField('has_villa', 'ویلا دارد', { booleanTrueText: 'بله', booleanFalseText: 'خیر' }),
      makeField('total_floors', 'تعداد طبقات'),
      makeField('bedrooms', 'تعداد خواب', { suffixText: 'خواب' }),
      makeField('bathrooms', 'تعداد سرویس بهداشتی'),
      makeField('year_built', 'سال ساخت'),
      makeField('fruit_garden', 'باغ میوه', { booleanTrueText: 'دارد', booleanFalseText: 'ندارد' }),
      makeField('plantable_land', 'زمین خالی مناسب برای کاشت', {
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
      }),
      makeField('water_channels_count', 'تعداد راه آب'),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_land',
    name: 'فروش زمین',
    description: 'قالب استاندارد فروش زمین',
    categorySlug: 'land',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش زمین | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 40,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_shop',
    name: 'فروش مغازه',
    description: 'قالب استاندارد فروش مغازه و واحد تجاری با انشعابات و نوع سند',
    categorySlug: 'shop',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش مغازه | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 50,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('utilities', 'انشعابات'),
      makeField('document_type', 'نوع سند'),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_industrial',
    name: 'فروش سوله و کارخانه',
    description: 'قالب استاندارد فروش سوله، انبار و ملک صنعتی',
    categorySlug: 'industrial',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'فروش سوله و کارخانه | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 60,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'sale_kolangi',
    name: 'فروش کلنگی',
    description: 'قالب اختصاصی ملک های کلنگی و زمین دارای بنای فرسوده',
    categorySlug: 'land',
    dealType: 'sale',
    isActive: true,
    isDefault: false,
    isSystemCore: true,
    headerText: 'فروش کلنگی | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 70,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('location', 'محدوده'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('description', 'توضیحات'),
      makeField('price', 'قیمت کل', { suffixText: 'تومان', dealScope: 'sale_only' }),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'rent_apartment',
    name: 'رهن و اجاره آپارتمان',
    description: 'قالب رهن و اجاره یا رهن کامل آپارتمان با تفکیک خودکار شرایط مالی',
    categorySlug: 'apartment',
    dealType: 'rent_mortgage',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'رهن و اجاره آپارتمان | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 80,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('city_district', 'شهر و محله'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('bedrooms', 'تعداد خواب', { suffixText: 'خواب' }),
      makeField('deposit', 'رهن', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('monthly_rent', 'اجاره', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('divider', 'خط جداکننده', {
        showLabel: false,
        staticValue: '------------------------',
        dealScope: 'rent_only',
        sourceType: 'static',
      }),
      makeField('full_mortgage', 'رهن کامل', { suffixText: 'تومان', dealScope: 'mortgage_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'rent_courtyard',
    name: 'رهن و اجاره حیاط',
    description: 'قالب رهن و اجاره یا رهن کامل حیاط با تفکیک خودکار شرایط مالی',
    categorySlug: 'courtyard',
    dealType: 'rent_mortgage',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'رهن و اجاره حیاط | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 90,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('city_district', 'شهر و محله'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('deposit', 'رهن', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('monthly_rent', 'اجاره', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('divider', 'خط جداکننده', {
        showLabel: false,
        staticValue: '------------------------',
        dealScope: 'rent_only',
        sourceType: 'static',
      }),
      makeField('full_mortgage', 'رهن کامل', { suffixText: 'تومان', dealScope: 'mortgage_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
  {
    key: 'rent_shop',
    name: 'رهن و اجاره مغازه',
    description: 'قالب رهن و اجاره یا رهن کامل مغازه با انشعابات',
    categorySlug: 'shop',
    dealType: 'rent_mortgage',
    isActive: true,
    isDefault: true,
    isSystemCore: true,
    headerText: 'رهن و اجاره مغازه | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 100,
    fieldsConfig: [
      makeField('code', 'کد ملک'),
      makeField('city_district', 'شهر و محله'),
      makeField('area', 'متراژ', { suffixText: 'متر مربع' }),
      makeField('utilities', 'انشعابات'),
      makeField('deposit', 'رهن', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('monthly_rent', 'اجاره', { suffixText: 'تومان', dealScope: 'rent_only' }),
      makeField('divider', 'خط جداکننده', {
        showLabel: false,
        staticValue: '------------------------',
        dealScope: 'rent_only',
        sourceType: 'static',
      }),
      makeField('full_mortgage', 'رهن کامل', { suffixText: 'تومان', dealScope: 'mortgage_only' }),
      makeField('description', 'توضیحات'),
      makeField('office_address', 'آدرس دفتر'),
      makeField('contact_links', 'راه های ارتباطی', { showLabel: false }),
    ],
  },
];

const VALID_DEAL_SCOPES = new Set<string>(['all', 'sale_only', 'rent_only', 'mortgage_only']);
const VALID_TEMPLATE_DEAL_TYPES = new Set<string>([
  'all',
  'sale_presale',
  'sale',
  'presale',
  'rent_mortgage',
  'rent',
  'mortgage',
  'partnership',
]);

export function ensureDefaultAdTemplates(
  existing: StoredAdTemplate[] | undefined,
  timestamp: string,
): StoredAdTemplate[] {
  const byKey = new Map<string, StoredAdTemplate>();
  const custom: StoredAdTemplate[] = [];
  if (Array.isArray(existing)) {
    for (const row of existing) {
      if (row && typeof row.key === 'string' && row.key) {
        if (DEFAULT_AD_TEMPLATES.some((d) => d.key === row.key)) {
          byKey.set(row.key, row);
        } else {
          custom.push(row);
        }
      }
    }
  }

  const out: StoredAdTemplate[] = [];
  for (const seed of DEFAULT_AD_TEMPLATES) {
    const prev = byKey.get(seed.key);
    if (prev) {
      const legacyVillaKeys = ['code', 'location', 'area', 'price', 'description', 'office_address', 'contact_links'];
      const prevKeys = Array.isArray(prev.fieldsConfig) ? prev.fieldsConfig.map((f) => f.fieldKey) : [];
      const shouldUpgradeVilla =
        seed.key === 'sale_villa_garden' &&
        prevKeys.length === legacyVillaKeys.length &&
        prevKeys.every((k, i) => k === legacyVillaKeys[i]);
      out.push({
        ...prev,
        isSystemCore: true,
        includeMedia: prev.includeMedia ?? true,
        maxImages: typeof prev.maxImages === 'number' ? prev.maxImages : 5,
        includeVideo: prev.includeVideo ?? false,
        mediaOrder: prev.mediaOrder || 'primary_first',
        fieldsConfig:
          !shouldUpgradeVilla && Array.isArray(prev.fieldsConfig) && prev.fieldsConfig.length > 0
            ? prev.fieldsConfig
            : seed.fieldsConfig.map((f) => ({ ...f })),
      });
    } else {
      out.push({
        id: `adtmpl-${crypto.createHash('md5').update(seed.key).digest('hex').slice(0, 12)}`,
        key: seed.key,
        name: seed.name,
        description: seed.description,
        categorySlug: seed.categorySlug,
        dealType: seed.dealType,
        isActive: seed.isActive,
        isDefault: seed.isDefault,
        isSystemCore: true,
        headerText: seed.headerText,
        footerText: seed.footerText,
        dividerText: seed.dividerText,
        includeContactInfo: seed.includeContactInfo,
        includeSocialLinks: seed.includeSocialLinks,
        includeSiteUrl: seed.includeSiteUrl,
        includeMedia: true,
        maxImages: 5,
        includeVideo: false,
        mediaOrder: 'primary_first',
        fieldsConfig: seed.fieldsConfig.map((f) => ({ ...f })),
        sortOrder: seed.sortOrder,
        createdByLabel: 'system',
        updatedByLabel: 'system',
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
  }
  out.push(
    ...custom.map((c) => ({
      ...c,
      includeMedia: c.includeMedia ?? true,
      maxImages: typeof c.maxImages === 'number' ? c.maxImages : 5,
      includeVideo: c.includeVideo ?? false,
      mediaOrder: c.mediaOrder || 'primary_first',
    })),
  );
  out.sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name, 'fa'));
  return out;
}

export function normalizeFieldsConfigInput(rawFields: unknown): AdTemplateFieldConfig[] {
  if (!Array.isArray(rawFields)) {
    throw new Error('ساختار فیلدهای قالب باید به صورت آرایه ارسال شود.');
  }
  const normalized: AdTemplateFieldConfig[] = [];
  const seen = new Map<string, number>();
  for (let idx = 0; idx < rawFields.length; idx += 1) {
    const item = rawFields[idx] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const fkey = String(item.field_key ?? item.fieldKey ?? '').trim().slice(0, 80);
    if (!fkey) continue;
    const label = (String(item.label ?? fkey).trim() || fkey).slice(0, 120);
    const baseId = (String(item.id ?? fkey).trim() || `${fkey}_${idx}`).slice(0, 90);
    const cnt = (seen.get(baseId) ?? 0) + 1;
    seen.set(baseId, cnt);
    const uid = cnt === 1 ? baseId : `${baseId}_${cnt}`;
    const rawScope = String(item.deal_scope ?? item.dealScope ?? 'all').trim();
    const dealScope: AdTemplateDealScope = VALID_DEAL_SCOPES.has(rawScope)
      ? (rawScope as AdTemplateDealScope)
      : 'all';
    normalized.push({
      id: uid,
      fieldKey: fkey,
      label,
      enabled: item.enabled === undefined ? true : Boolean(item.enabled),
      showLabel: (item.show_label ?? item.showLabel) === undefined ? true : Boolean(item.show_label ?? item.showLabel),
      prefixText: String(item.prefix_text ?? item.prefixText ?? '').trim().slice(0, 120),
      suffixText: String(item.suffix_text ?? item.suffixText ?? '').trim().slice(0, 120),
      staticValue: String(item.static_value ?? item.staticValue ?? '').trim().slice(0, 500),
      dealScope,
      booleanTrueText: String(item.boolean_true_text ?? item.booleanTrueText ?? 'دارد').trim().slice(0, 60) || 'دارد',
      booleanFalseText: String(item.boolean_false_text ?? item.booleanFalseText ?? 'ندارد').trim().slice(0, 60) || 'ندارد',
      sourceType: String(item.source_type ?? item.sourceType ?? 'auto').trim().slice(0, 24) || 'auto',
    });
  }
  if (normalized.length === 0) {
    throw new Error('قالب آگهی باید حداقل یک فیلد معتبر داشته باشد.');
  }
  return normalized;
}

export function normalizeAdTemplateInput(
  raw: Record<string, unknown>,
  partial: boolean,
): Partial<StoredAdTemplate> {
  const out: Partial<StoredAdTemplate> = {};

  if ('name' in raw || !partial) {
    const name = String(raw.name ?? '').trim().slice(0, 160);
    if (!name) throw new Error('نام قالب آگهی الزامی است.');
    out.name = name;
  }

  if ('key' in raw || !partial) {
    let rawKey = String(raw.key ?? '').trim().toLowerCase();
    if (!rawKey && out.name) {
      rawKey = out.name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'custom_template';
    }
    rawKey = rawKey.replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
    if (!rawKey) throw new Error('شناسه کلیدی قالب نامعتبر است.');
    out.key = rawKey;
  }

  if ('description' in raw || !partial) {
    out.description = String(raw.description ?? '').trim().slice(0, 500);
  }

  if ('category_slug' in raw || 'categorySlug' in raw || !partial) {
    out.categorySlug = String(raw.category_slug ?? raw.categorySlug ?? '').trim().slice(0, 40);
  }

  if ('deal_type' in raw || 'dealType' in raw || !partial) {
    const dt = String(raw.deal_type ?? raw.dealType ?? 'sale_presale').trim();
    if (!VALID_TEMPLATE_DEAL_TYPES.has(dt)) {
      throw new Error('نوع معامله انتخاب شده برای قالب معتبر نیست.');
    }
    out.dealType = dt as AdTemplateDealType;
  }

  if ('is_active' in raw || 'isActive' in raw || !partial) {
    const v = raw.is_active ?? raw.isActive;
    out.isActive = v === undefined && !partial ? true : Boolean(v);
  }

  if ('is_default' in raw || 'isDefault' in raw || !partial) {
    const v = raw.is_default ?? raw.isDefault;
    out.isDefault = v === undefined && !partial ? false : Boolean(v);
  }

  if ('header_text' in raw || 'headerText' in raw || !partial) {
    out.headerText = String(raw.header_text ?? raw.headerText ?? '').trim().slice(0, 240);
  }

  if ('footer_text' in raw || 'footerText' in raw || !partial) {
    out.footerText = String(raw.footer_text ?? raw.footerText ?? '').trim().slice(0, 600);
  }

  if ('divider_text' in raw || 'dividerText' in raw || !partial) {
    const div = String(raw.divider_text ?? raw.dividerText ?? '------------------------').trim().slice(0, 64);
    out.dividerText = div || '------------------------';
  }

  if ('include_contact_info' in raw || 'includeContactInfo' in raw || !partial) {
    const v = raw.include_contact_info ?? raw.includeContactInfo;
    out.includeContactInfo = v === undefined && !partial ? true : Boolean(v);
  }

  if ('include_social_links' in raw || 'includeSocialLinks' in raw || !partial) {
    const v = raw.include_social_links ?? raw.includeSocialLinks;
    out.includeSocialLinks = v === undefined && !partial ? true : Boolean(v);
  }

  if ('include_site_url' in raw || 'includeSiteUrl' in raw || !partial) {
    const v = raw.include_site_url ?? raw.includeSiteUrl;
    out.includeSiteUrl = v === undefined && !partial ? true : Boolean(v);
  }

  if ('location_display_mode' in raw || 'locationDisplayMode' in raw || !partial) {
    const rawMode = String(raw.location_display_mode ?? raw.locationDisplayMode ?? 'approximate').trim();
    const validModes: AdTemplateLocationDisplayMode[] = [
      'none',
      'city_neighbourhood',
      'approximate',
      'link_only',
      'exact_internal',
    ];
    out.locationDisplayMode = validModes.includes(rawMode as AdTemplateLocationDisplayMode)
      ? (rawMode as AdTemplateLocationDisplayMode)
      : 'approximate';
  }

  if ('include_map_link' in raw || 'includeMapLink' in raw || !partial) {
    const v = raw.include_map_link ?? raw.includeMapLink;
    out.includeMapLink = v === undefined && !partial ? true : Boolean(v);
  }

  if ('include_media' in raw || 'includeMedia' in raw || !partial) {
    const v = raw.include_media ?? raw.includeMedia;
    out.includeMedia = v === undefined && !partial ? true : Boolean(v);
  }

  if ('max_images' in raw || 'maxImages' in raw || !partial) {
    const num = Number(raw.max_images ?? raw.maxImages ?? 5);
    out.maxImages = Number.isFinite(num) ? Math.max(0, Math.min(10, Math.round(num))) : 5;
  }

  if ('include_video' in raw || 'includeVideo' in raw || !partial) {
    const v = raw.include_video ?? raw.includeVideo;
    out.includeVideo = v === undefined && !partial ? false : Boolean(v);
  }

  if ('media_order' in raw || 'mediaOrder' in raw || !partial) {
    const mo = String(raw.media_order ?? raw.mediaOrder ?? 'primary_first').trim();
    if (!['primary_first', 'gallery_order', 'videos_first'].includes(mo)) {
      throw new Error('ترتیب پیوست رسانه قالب معتبر نیست.');
    }
    out.mediaOrder = mo as AdTemplateMediaOrder;
  }

  if ('sort_order' in raw || 'sortOrder' in raw || !partial) {
    const num = Number(raw.sort_order ?? raw.sortOrder ?? 100);
    out.sortOrder = Number.isFinite(num) ? Math.max(1, Math.min(999, Math.round(num))) : 100;
  }

  if ('fields_config' in raw || 'fieldsConfig' in raw || !partial) {
    out.fieldsConfig = normalizeFieldsConfigInput(raw.fields_config ?? raw.fieldsConfig);
  }

  return out;
}

export function serializeAdTemplate(tmpl: StoredAdTemplate) {
  return {
    id: tmpl.id,
    key: tmpl.key,
    name: tmpl.name,
    description: tmpl.description,
    category_slug: tmpl.categorySlug,
    deal_type: tmpl.dealType,
    is_active: tmpl.isActive,
    is_default: tmpl.isDefault,
    is_system_core: tmpl.isSystemCore,
    header_text: tmpl.headerText,
    footer_text: tmpl.footerText,
    divider_text: tmpl.dividerText,
    include_contact_info: tmpl.includeContactInfo,
    include_social_links: tmpl.includeSocialLinks,
    include_site_url: tmpl.includeSiteUrl,
    location_display_mode: tmpl.locationDisplayMode || 'approximate',
    include_map_link: tmpl.includeMapLink ?? true,
    include_media: tmpl.includeMedia ?? true,
    max_images: typeof tmpl.maxImages === 'number' ? tmpl.maxImages : 5,
    include_video: tmpl.includeVideo ?? false,
    media_order: tmpl.mediaOrder || 'primary_first',
    fields_config: tmpl.fieldsConfig.map((f) => ({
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
    })),
    sort_order: tmpl.sortOrder,
    created_by_label: tmpl.createdByLabel,
    updated_by_label: tmpl.updatedByLabel,
    created_at: tmpl.createdAt,
    updated_at: tmpl.updatedAt,
  };
}

export function serializeAdTemplateAudit(log: StoredAdTemplateAuditLog) {
  return {
    id: log.id,
    template_id: log.templateId,
    template_key: log.templateKey,
    template_name: log.templateName,
    action: log.action,
    source: log.source,
    actor_type: log.actorType,
    actor_label: log.actorLabel,
    details: log.details,
    before_snapshot: log.beforeSnapshot ?? {},
    after_snapshot: log.afterSnapshot ?? {},
    created_at: log.createdAt,
  };
}

export function serializeChatbotAdDraft(draft: StoredChatbotAdDraft) {
  const effective = (draft.editedText || draft.renderedText || '').trim();
  return {
    id: draft.id,
    conversation_id: draft.conversationId,
    template_id: draft.templateId,
    template_key: draft.templateKey,
    template_name: draft.templateName,
    property_id: draft.propertyId,
    property_code: draft.propertyCode,
    category_slug: draft.categorySlug,
    deal_type: draft.dealType,
    rendered_text: draft.renderedText,
    edited_text: draft.editedText,
    effective_text: effective,
    status: draft.status,
    published_platforms: [...draft.publishedPlatforms],
    created_at: draft.createdAt,
    updated_at: draft.updatedAt,
  };
}

function dealMatchesTemplate(propDeal: string, tmplDeal: string): boolean {
  const pd = (propDeal || '').trim().toLowerCase();
  const td = (tmplDeal || '').trim().toLowerCase();
  if (!td || td === 'all') return true;
  if (pd === td) return true;
  if (td === 'sale_presale' && ['sale', 'presale', 'sale_presale'].includes(pd)) return true;
  if (td === 'rent_mortgage' && ['rent', 'mortgage', 'rent_mortgage'].includes(pd)) return true;
  if (td === 'sale' && ['sale', 'presale'].includes(pd)) return true;
  if (td === 'rent' && pd === 'rent') return true;
  if (td === 'mortgage' && pd === 'mortgage') return true;
  if (td === 'partnership' && pd === 'partnership') return true;
  return false;
}

function detectKolangiHint(propertyData?: Record<string, unknown> | null): boolean {
  if (!propertyData) return false;
  if (String(propertyData.template_key ?? propertyData.templateKey ?? '').trim().toLowerCase() === 'sale_kolangi') {
    return true;
  }
  const sub = String(propertyData.subcategory ?? propertyData.property_type ?? '').trim().toLowerCase();
  if (sub === 'kolangi' || sub === 'کلنگی') return true;
  const feats = Array.isArray(propertyData.features) ? propertyData.features.join(' ') : '';
  const hay = `${propertyData.title ?? ''} ${propertyData.description ?? ''} ${propertyData.category_title ?? propertyData.categoryTitle ?? ''} ${feats}`;
  return hay.includes('کلنگی');
}

export function resolveAdTemplate(
  templates: StoredAdTemplate[],
  opts: {
    categorySlug?: string;
    dealType?: string;
    propertyData?: Record<string, unknown> | null;
    templateKey?: string | null;
    templateId?: string | null;
  },
): StoredAdTemplate {
  const nonDeleted = templates.filter((t) => !t.isDeleted);
  const active = nonDeleted.filter((t) => t.isActive);
  if (opts.templateId) {
    const found = nonDeleted.find((t) => t.id === opts.templateId);
    if (found) return found;
  }
  if (opts.templateKey) {
    const found = nonDeleted.find((t) => t.key === opts.templateKey);
    if (found) return found;
  }

  const cat = (opts.categorySlug ?? '').trim().toLowerCase();
  const deal = (opts.dealType ?? 'sale').trim().toLowerCase();

  if (cat === 'land' && ['sale', 'presale', 'sale_presale'].includes(deal) && detectKolangiHint(opts.propertyData)) {
    const kol = active.find((t) => t.key === 'sale_kolangi');
    if (kol) return kol;
  }

  const exactDefault = active
    .filter((t) => t.categorySlug.toLowerCase() === cat && dealMatchesTemplate(deal, t.dealType) && t.isDefault)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (exactDefault[0]) return exactDefault[0];

  const exactAny = active
    .filter((t) => t.categorySlug.toLowerCase() === cat && dealMatchesTemplate(deal, t.dealType))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (exactAny[0]) return exactAny[0];

  const dealFallback = active
    .filter((t) => dealMatchesTemplate(deal, t.dealType))
    .sort((a, b) => Number(!a.isDefault) - Number(!b.isDefault) || a.sortOrder - b.sortOrder);
  if (dealFallback[0]) return dealFallback[0];

  return active[0] ?? templates[0];
}

function inferDealMode(propertyData: Record<string, unknown>, pricing: Record<string, unknown>): 'sale' | 'rent' | 'mortgage' {
  const raw = String(propertyData.deal_type ?? propertyData.dealType ?? '').trim().toLowerCase();
  if (raw === 'sale' || raw === 'presale' || raw === 'sale_presale') return 'sale';
  if (raw === 'mortgage') return 'mortgage';
  if (raw === 'rent') return 'rent';

  if (pricing.price || propertyData.price) return 'sale';
  if ((pricing.deposit || propertyData.deposit) && (pricing.monthly_rent || pricing.monthlyRent || propertyData.monthly_rent || propertyData.monthlyRent)) {
    return 'rent';
  }
  if (pricing.full_mortgage || pricing.deposit || propertyData.deposit) return 'mortgage';
  const lbl = String(propertyData.deal_type_label ?? propertyData.dealTypeLabel ?? '');
  if (lbl.includes('رهن کامل')) return 'mortgage';
  if (lbl.includes('رهن') || lbl.includes('اجاره')) return 'rent';
  return 'sale';
}

function formatNumberStr(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return '';
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return '';
  return Math.round(num).toLocaleString('en-US');
}

function formatBoolStr(val: unknown, trueText: string, falseText: string): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'boolean') return val ? trueText : falseText;
  if (typeof val === 'number') return val !== 0 ? trueText : falseText;
  const s = String(val).trim().toLowerCase();
  if (['true', '1', 'yes', 'بله', 'دارد', 'ماشین رو', 'قابل سکونت است', 'قابل سکونت'].includes(s)) return trueText;
  if (['false', '0', 'no', 'خیر', 'ندارد', 'ماشین نرو', 'قابل سکونت نیست'].includes(s)) return falseText;
  return String(val).trim();
}

function buildDynamicLookup(propertyData: Record<string, unknown>): Record<string, unknown> {
  const lookup: Record<string, unknown> = {};
  const dyn = propertyData.dynamic_values ?? propertyData.dynamicValues;
  if (Array.isArray(dyn)) {
    for (const row of dyn) {
      if (!row || typeof row !== 'object') continue;
      const item = row as Record<string, unknown>;
      const key = String(item.field_key ?? item.fieldKey ?? '').trim();
      if (!key) continue;
      let val: unknown = item.display_value ?? item.displayValue ?? item.value_text ?? item.valueText ?? item.value;
      if (item.value_boolean !== undefined && item.value_boolean !== null) val = item.value_boolean;
      else if (item.valueBoolean !== undefined && item.valueBoolean !== null) val = item.valueBoolean;
      else if (item.value_number !== undefined && item.value_number !== null && (val === undefined || val === '')) val = item.value_number;
      else if (item.valueNumber !== undefined && item.valueNumber !== null && (val === undefined || val === '')) val = item.valueNumber;
      if (val !== undefined && val !== null && val !== '') lookup[key] = val;
    }
  } else if (dyn && typeof dyn === 'object') {
    for (const [k, v] of Object.entries(dyn as Record<string, unknown>)) {
      if (v !== undefined && v !== null && v !== '') lookup[k] = v;
    }
  }
  const extra = (propertyData.custom_fields ?? propertyData.extra_fields) as Record<string, unknown> | undefined;
  if (extra && typeof extra === 'object') {
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && v !== null && v !== '') lookup[k] = v;
    }
  }
  return lookup;
}

function resolveFieldValue(opts: {
  field: AdTemplateFieldConfig;
  propertyData: Record<string, unknown>;
  pricing: Record<string, unknown>;
  dynamicLookup: Record<string, unknown>;
  contactCtx: AdContactContext;
  template: StoredAdTemplate;
  includePrice: boolean;
  dealMode: 'sale' | 'rent' | 'mortgage';
}): { value: string; isCompleteBlock: boolean } {
  const { field, propertyData, pricing, dynamicLookup, contactCtx, template, includePrice, dealMode } = opts;
  const fkey = field.fieldKey;
  const trueTxt = field.booleanTrueText || 'دارد';
  const falseTxt = field.booleanFalseText || 'ندارد';

  if (fkey === 'divider') {
    return { value: field.staticValue || template.dividerText || '------------------------', isCompleteBlock: true };
  }
  if (fkey === 'static' || field.sourceType === 'static') {
    return { value: (field.staticValue || '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'code') return { value: String(propertyData.code ?? '').trim(), isCompleteBlock: false };
  if (fkey === 'title') return { value: String(propertyData.title ?? '').trim(), isCompleteBlock: false };
  if (fkey === 'category_title') {
    return { value: String(propertyData.category_title ?? propertyData.categoryTitle ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'deal_type_label') {
    return { value: String(propertyData.deal_type_label ?? propertyData.dealTypeLabel ?? '').trim(), isCompleteBlock: false };
  }
  const locMode: AdTemplateLocationDisplayMode = template.locationDisplayMode || 'approximate';
  const allowExact = Boolean(propertyData.__allowExactLocation);
  const effectiveLocMode: AdTemplateLocationDisplayMode =
    locMode === 'exact_internal' && !allowExact ? 'approximate' : locMode;

  const rawPubLat = Number(propertyData.public_latitude ?? propertyData.publicLatitude);
  const rawPubLng = Number(propertyData.public_longitude ?? propertyData.publicLongitude);
  const hasPubCoords =
    Boolean(propertyData.location_selected ?? propertyData.locationSelected) &&
    Number.isFinite(rawPubLat) &&
    Number.isFinite(rawPubLng);
  const rawExactLat = Number(propertyData.exact_lat ?? propertyData.latitude);
  const rawExactLng = Number(propertyData.exact_lng ?? propertyData.longitude);
  const hasExactCoords = allowExact && Number.isFinite(rawExactLat) && Number.isFinite(rawExactLng);

  const chosenLat = hasExactCoords ? rawExactLat : hasPubCoords ? rawPubLat : null;
  const chosenLng = hasExactCoords ? rawExactLng : hasPubCoords ? rawPubLng : null;
  const osmUrl =
    chosenLat !== null && chosenLng !== null
      ? `https://www.openstreetmap.org/?mlat=${chosenLat.toFixed(hasExactCoords ? 6 : 2)}&mlon=${chosenLng.toFixed(hasExactCoords ? 6 : 2)}#map=${hasExactCoords ? 16 : 13}/${chosenLat.toFixed(hasExactCoords ? 6 : 2)}/${chosenLng.toFixed(hasExactCoords ? 6 : 2)}`
      : '';
  const siteUrl = (contactCtx.publicSiteUrl || '').trim().replace(/\/+$/, '');
  const propSlug = String(propertyData.slug ?? propertyData.code ?? '').trim();
  const siteMapUrl = siteUrl && propSlug ? `${siteUrl}/properties/${propSlug}#map` : osmUrl;

  if (fkey === 'province') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.province ?? 'آذربایجان شرقی').trim(), isCompleteBlock: false };
  }
  if (fkey === 'city') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.city ?? 'تبریز').trim(), isCompleteBlock: false };
  }
  if (fkey === 'neighbourhood') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.district ?? propertyData.neighbourhood ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'street') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.street ?? propertyData.main_street ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'public_address') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.public_location_label ?? propertyData.publicLocationLabel ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'location_notes') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    return { value: String(propertyData.location_notes ?? propertyData.locationNotes ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'coordinates') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood' || chosenLat === null || chosenLng === null) {
      return { value: '', isCompleteBlock: false };
    }
    const prec = hasExactCoords ? 6 : 2;
    return {
      value: `${chosenLat.toFixed(prec)}, ${chosenLng.toFixed(prec)}${hasExactCoords ? ' (دقیق داخلی)' : ' (محدوده تقریبی)'}`,
      isCompleteBlock: false,
    };
  }
  if (fkey === 'map_link') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood') return { value: '', isCompleteBlock: false };
    return { value: osmUrl, isCompleteBlock: false };
  }
  if (fkey === 'location_link') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood') return { value: '', isCompleteBlock: false };
    return { value: siteMapUrl, isCompleteBlock: false };
  }
  if (fkey === 'map_preview') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood') return { value: '', isCompleteBlock: false };
    const lbl = String(propertyData.public_location_label ?? propertyData.publicLocationLabel ?? '').trim();
    return { value: [lbl, osmUrl].filter(Boolean).join(' - '), isCompleteBlock: false };
  }
  if (fkey === 'boundary') {
    if (effectiveLocMode === 'none' || effectiveLocMode === 'city_neighbourhood') return { value: '', isCompleteBlock: false };
    const poly = propertyData.boundary_polygon ?? propertyData.boundaryPolygon;
    if (Array.isArray(poly) && poly.length >= 3) {
      return { value: `محدوده مرزی روی نقشه مشخص شده (${poly.length} نقطه)`, isCompleteBlock: false };
    }
    return { value: '', isCompleteBlock: false };
  }
  if (fkey === 'location' || fkey === 'city_district') {
    if (effectiveLocMode === 'none') return { value: '', isCompleteBlock: false };
    const city = String(propertyData.city ?? 'تبریز').trim();
    const district = String(propertyData.district ?? '').trim();
    const locLabel = String(propertyData.public_location_label ?? propertyData.publicLocationLabel ?? '').trim();
    const base = district ? `${city} - ${district}` : city;
    if (fkey === 'location' && locLabel && !base.includes(locLabel) && effectiveLocMode !== 'city_neighbourhood') {
      return { value: `${base} (${locLabel})`, isCompleteBlock: false };
    }
    return { value: base, isCompleteBlock: false };
  }
  if (fkey === 'area') {
    const v = propertyData.area ?? propertyData.land_area ?? propertyData.landArea;
    return { value: formatNumberStr(v), isCompleteBlock: false };
  }
  if (fkey === 'land_area') {
    return { value: formatNumberStr(propertyData.land_area ?? propertyData.landArea), isCompleteBlock: false };
  }
  const catSlug = String(propertyData.category_slug ?? propertyData.categorySlug ?? propertyData.category ?? '')
    .trim()
    .toLowerCase();
  const rawHasVilla = propertyData.has_villa ?? propertyData.hasVilla ?? dynamicLookup.has_villa;
  let parsedHasVilla: boolean | undefined;
  if (typeof rawHasVilla === 'boolean') parsedHasVilla = rawHasVilla;
  else if (typeof rawHasVilla === 'number') parsedHasVilla = rawHasVilla !== 0;
  else if (typeof rawHasVilla === 'string' && rawHasVilla.trim()) {
    const s = rawHasVilla.trim().toLowerCase();
    if (['true', '1', 'yes', 'بله', 'دارد'].includes(s)) parsedHasVilla = true;
    else if (['false', '0', 'no', 'خیر', 'ندارد'].includes(s)) parsedHasVilla = false;
  }

  if (catSlug === 'villa_garden') {
    if (fkey === 'floor') return { value: '', isCompleteBlock: false };
    if (parsedHasVilla === true && (fkey === 'fruit_garden' || fkey === 'plantable_land')) {
      return { value: '', isCompleteBlock: false };
    }
    if (parsedHasVilla === false && ['total_floors', 'bedrooms', 'bathrooms', 'year_built'].includes(fkey)) {
      return { value: '', isCompleteBlock: false };
    }
  }

  if (
    fkey === 'bedrooms' ||
    fkey === 'bathrooms' ||
    fkey === 'floor' ||
    fkey === 'total_floors' ||
    fkey === 'year_built' ||
    fkey === 'water_channels_count'
  ) {
    const camel = fkey.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
    const raw = propertyData[fkey] ?? propertyData[camel] ?? dynamicLookup[fkey];
    if (raw === undefined || raw === null || raw === '' || raw === 0) return { value: '', isCompleteBlock: false };
    if (fkey === 'year_built') return { value: String(raw).trim(), isCompleteBlock: false };
    return { value: formatNumberStr(raw), isCompleteBlock: false };
  }
  if (fkey === 'has_elevator' || fkey === 'elevator') {
    let val: unknown = propertyData.has_elevator ?? propertyData.hasElevator ?? dynamicLookup.has_elevator ?? dynamicLookup.elevator;
    if (val === undefined && Array.isArray(propertyData.features)) {
      if (propertyData.features.some((x) => String(x).includes('آسانسور'))) val = true;
    }
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'has_parking' || fkey === 'parking') {
    let val: unknown = propertyData.has_parking ?? propertyData.hasParking;
    if (val === undefined && (propertyData.parking_count ?? propertyData.parkingCount) !== undefined) {
      val = Number(propertyData.parking_count ?? propertyData.parkingCount) > 0;
    }
    if (val === undefined) val = dynamicLookup.has_parking ?? dynamicLookup.parking;
    if (val === undefined && Array.isArray(propertyData.features)) {
      if (propertyData.features.some((x) => String(x).includes('پارکینگ'))) val = true;
    }
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'car_accessible_alley') {
    const val = propertyData.car_accessible_alley ?? propertyData.carAccessibleAlley ?? dynamicLookup.car_accessible_alley;
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'habitable') {
    const val = propertyData.habitable ?? dynamicLookup.habitable;
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'has_villa') {
    const hvTrue = field.booleanTrueText || 'بله';
    const hvFalse = field.booleanFalseText || 'خیر';
    return { value: formatBoolStr(parsedHasVilla ?? rawHasVilla, hvTrue, hvFalse), isCompleteBlock: false };
  }
  if (fkey === 'fruit_garden') {
    const val = propertyData.fruit_garden ?? propertyData.fruitGarden ?? dynamicLookup.fruit_garden;
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'plantable_land') {
    const val = propertyData.plantable_land ?? propertyData.plantableLand ?? dynamicLookup.plantable_land;
    return { value: formatBoolStr(val, trueTxt, falseTxt), isCompleteBlock: false };
  }
  if (fkey === 'utilities') {
    const val = propertyData.utilities ?? dynamicLookup.utilities;
    if (Array.isArray(val)) return { value: val.map((x) => String(x).trim()).filter(Boolean).join('، '), isCompleteBlock: false };
    return { value: String(val ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'document_type') {
    const val = propertyData.document_type ?? propertyData.documentType ?? dynamicLookup.document_type;
    return { value: String(val ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'features') {
    const feats = propertyData.features;
    if (Array.isArray(feats)) return { value: feats.map((x) => String(x).trim()).filter(Boolean).join('، '), isCompleteBlock: false };
    return { value: String(feats ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'description') {
    return { value: String(propertyData.description ?? '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'price') {
    if (!includePrice || dealMode !== 'sale') return { value: '', isCompleteBlock: false };
    return { value: formatNumberStr(pricing.price ?? propertyData.price), isCompleteBlock: false };
  }
  if (fkey === 'price_per_meter') {
    if (!includePrice || dealMode !== 'sale') return { value: '', isCompleteBlock: false };
    return {
      value: formatNumberStr(pricing.price_per_meter ?? pricing.pricePerMeter ?? propertyData.price_per_meter ?? propertyData.pricePerMeter),
      isCompleteBlock: false,
    };
  }
  if (fkey === 'deposit') {
    if (!includePrice || dealMode !== 'rent') return { value: '', isCompleteBlock: false };
    return { value: formatNumberStr(pricing.deposit ?? propertyData.deposit), isCompleteBlock: false };
  }
  if (fkey === 'monthly_rent') {
    if (!includePrice || dealMode !== 'rent') return { value: '', isCompleteBlock: false };
    return {
      value: formatNumberStr(pricing.monthly_rent ?? pricing.monthlyRent ?? propertyData.monthly_rent ?? propertyData.monthlyRent),
      isCompleteBlock: false,
    };
  }
  if (fkey === 'full_mortgage') {
    if (!includePrice || dealMode !== 'mortgage') return { value: '', isCompleteBlock: false };
    return {
      value: formatNumberStr(pricing.full_mortgage ?? pricing.deposit ?? propertyData.full_mortgage ?? propertyData.deposit),
      isCompleteBlock: false,
    };
  }
  if (fkey === 'office_address') {
    if (!template.includeContactInfo) return { value: '', isCompleteBlock: false };
    return { value: (contactCtx.officeAddress || '').trim(), isCompleteBlock: false };
  }
  if (fkey === 'office_phones') {
    if (!template.includeContactInfo) return { value: '', isCompleteBlock: false };
    const phones = Array.from(new Set([contactCtx.mainPhone.trim(), contactCtx.supportPhone.trim()].filter(Boolean)));
    return { value: phones.join(' | '), isCompleteBlock: false };
  }
  if (fkey === 'site_link') {
    if (!template.includeSiteUrl) return { value: '', isCompleteBlock: false };
    const siteUrl = (contactCtx.publicSiteUrl || '').trim().replace(/\/+$/, '');
    const slug = String(propertyData.slug ?? propertyData.code ?? '').trim();
    if (siteUrl && slug) return { value: `${siteUrl}/properties/${slug}`, isCompleteBlock: false };
    return { value: '', isCompleteBlock: false };
  }
  if (fkey === 'contact_links') {
    const parts: string[] = [];
    if (template.includeContactInfo) {
      if (contactCtx.mainPhone.trim()) parts.push(`تماس: ${contactCtx.mainPhone.trim()}`);
      if (contactCtx.supportPhone.trim() && contactCtx.supportPhone.trim() !== contactCtx.mainPhone.trim()) {
        parts.push(`پشتیبانی: ${contactCtx.supportPhone.trim()}`);
      }
    }
    if (template.includeSiteUrl) {
      const siteUrl = (contactCtx.publicSiteUrl || '').trim().replace(/\/+$/, '');
      const slug = String(propertyData.slug ?? propertyData.code ?? '').trim();
      if (siteUrl && slug) parts.push(`مشاهده جزئیات: ${siteUrl}/properties/${slug}`);
      else if (siteUrl) parts.push(`وب سایت: ${siteUrl}`);
    }
    if (template.includeSocialLinks) {
      const socials: string[] = [];
      if (contactCtx.telegramUrl.trim()) socials.push(`تلگرام: ${contactCtx.telegramUrl.trim()}`);
      if (contactCtx.rubikaUrl.trim()) socials.push(`روبیکا: ${contactCtx.rubikaUrl.trim()}`);
      if (contactCtx.instagramUrl.trim()) socials.push(`اینستاگرام: ${contactCtx.instagramUrl.trim()}`);
      if (contactCtx.whatsappUrl.trim()) socials.push(`واتساپ: ${contactCtx.whatsappUrl.trim()}`);
      if (socials.length > 0) parts.push(socials.join(' | '));
    }
    return { value: parts.join('\n'), isCompleteBlock: true };
  }

  const fallback = propertyData[fkey] ?? dynamicLookup[fkey];
  if (fallback === undefined || fallback === null || fallback === '') return { value: '', isCompleteBlock: false };
  if (typeof fallback === 'boolean') return { value: formatBoolStr(fallback, trueTxt, falseTxt), isCompleteBlock: false };
  if (Array.isArray(fallback)) {
    return { value: fallback.map((x) => String(x).trim()).filter(Boolean).join('، '), isCompleteBlock: false };
  }
  return { value: String(fallback).trim(), isCompleteBlock: false };
}

export function renderAdWithTemplate(opts: {
  template: StoredAdTemplate;
  propertyData: Record<string, unknown>;
  contactCtx?: Partial<AdContactContext>;
  includePrice?: boolean;
  confidentialValues?: Record<string, unknown> | null;
  allowExactLocation?: boolean;
}) {
  const { template, propertyData, includePrice = true, confidentialValues, allowExactLocation = false } = opts;
  const effectivePropertyData: Record<string, unknown> = {
    ...propertyData,
    __allowExactLocation: allowExactLocation,
  };
  const locMode: AdTemplateLocationDisplayMode = template.locationDisplayMode || 'approximate';
  if (locMode === 'exact_internal' && !allowExactLocation && confidentialValues) {
    // Public rendering/dispatch blocks level-5 exact location automatically
    effectivePropertyData.__allowExactLocation = false;
  }

  const rawCtx = opts.contactCtx || {};
  const contactCtx: AdContactContext = {
    brandName: rawCtx.brandName || 'املاک کاشانه',
    officeAddress: rawCtx.officeAddress || '',
    mainPhone: rawCtx.mainPhone || '',
    supportPhone: rawCtx.supportPhone || '',
    workingHours: rawCtx.workingHours || '',
    telegramUrl: rawCtx.telegramUrl || '',
    instagramUrl: rawCtx.instagramUrl || '',
    rubikaUrl: rawCtx.rubikaUrl || '',
    whatsappUrl: rawCtx.whatsappUrl || '',
    publicSiteUrl: rawCtx.publicSiteUrl || '',
  };
  const pricing = (
    effectivePropertyData.pricing && typeof effectivePropertyData.pricing === 'object'
      ? effectivePropertyData.pricing
      : {}
  ) as Record<string, unknown>;
  const dynamicLookup = buildDynamicLookup(effectivePropertyData);
  const dealMode = inferDealMode(effectivePropertyData, pricing);

  const lines: string[] = [];
  const usedFields: string[] = [];
  const skippedFields: string[] = [];

  if (template.headerText.trim()) {
    lines.push(template.headerText.trim());
  }

  for (const field of template.fieldsConfig) {
    if (!field.enabled) {
      skippedFields.push(field.fieldKey);
      continue;
    }
    if (field.dealScope === 'sale_only' && dealMode !== 'sale') {
      skippedFields.push(field.fieldKey);
      continue;
    }
    if (field.dealScope === 'rent_only' && dealMode !== 'rent') {
      skippedFields.push(field.fieldKey);
      continue;
    }
    if (field.dealScope === 'mortgage_only' && dealMode !== 'mortgage') {
      skippedFields.push(field.fieldKey);
      continue;
    }

    const { value, isCompleteBlock } = resolveFieldValue({
      field,
      propertyData: effectivePropertyData,
      pricing,
      dynamicLookup,
      contactCtx,
      template,
      includePrice,
      dealMode,
    });
    if (!value) {
      skippedFields.push(field.fieldKey);
      continue;
    }

    let line = '';
    if (isCompleteBlock) {
      line = value;
      if (field.prefixText) line = `${field.prefixText} ${line}`;
      if (field.suffixText) line = `${line} ${field.suffixText}`;
    } else {
      let bodyPart = field.suffixText ? `${value} ${field.suffixText}`.trim() : value;
      if (field.prefixText) bodyPart = `${field.prefixText} ${bodyPart}`.trim();
      line = field.showLabel && field.label ? `${field.label}: ${bodyPart}` : bodyPart;
    }
    lines.push(line);
    usedFields.push(field.fieldKey);
  }

  // Append automatic public map link if template enables includeMapLink & mode supports link
  const wantsAutoLink =
    (template.includeMapLink ?? true) &&
    (locMode === 'approximate' || locMode === 'link_only' || (locMode === 'exact_internal' && allowExactLocation)) &&
    !usedFields.includes('map_link') &&
    !usedFields.includes('location_link');
  if (wantsAutoLink) {
    const rawPubLat = Number(effectivePropertyData.public_latitude ?? effectivePropertyData.publicLatitude);
    const rawPubLng = Number(effectivePropertyData.public_longitude ?? effectivePropertyData.publicLongitude);
    const hasPubCoords =
      Boolean(effectivePropertyData.location_selected ?? effectivePropertyData.locationSelected) &&
      Number.isFinite(rawPubLat) &&
      Number.isFinite(rawPubLng);
    if (hasPubCoords) {
      const osmUrl = `https://www.openstreetmap.org/?mlat=${rawPubLat.toFixed(2)}&mlon=${rawPubLng.toFixed(2)}#map=13/${rawPubLat.toFixed(2)}/${rawPubLng.toFixed(2)}`;
      lines.push(`مشاهده محدوده روی نقشه: ${osmUrl}`);
    }
  }

  if (template.footerText.trim()) {
    lines.push(template.footerText.trim());
  }

  const renderedText = lines.filter((l) => l.trim().length > 0).join('\n').trim();
  const publicValues = [
    String(effectivePropertyData.city ?? ''),
    String(effectivePropertyData.district ?? ''),
    String(effectivePropertyData.public_location_label ?? effectivePropertyData.publicLocationLabel ?? ''),
    String(effectivePropertyData.title ?? ''),
    contactCtx.officeAddress,
    contactCtx.mainPhone,
    contactCtx.supportPhone,
  ].filter(Boolean);
  assertNoConfidentialLeak(renderedText, confidentialValues, publicValues);
  return {
    renderedText,
    templateId: template.id,
    templateKey: template.key,
    templateName: template.name,
    dealMode,
    locationDisplayMode: locMode,
    usedFields,
    skippedFields,
  };
}

export function extractContactContextFromStore(
  store: {
    siteSettings?: Record<string, unknown>;
    aboutContact?: Record<string, unknown>;
  },
  publicSiteUrl = '',
): AdContactContext {
  const s = (store.siteSettings ?? {}) as Record<string, unknown>;
  const ac = (store.aboutContact ?? {}) as Record<string, unknown>;
  const siteUrl = (publicSiteUrl || String(s.site_url ?? s.public_site_url ?? '')).trim().replace(/\/+$/, '');
  return {
    brandName: String(s.brand_name ?? ac.brand_name ?? 'املاک کاشانه').trim(),
    officeAddress: String(s.office_address ?? ac.office_address ?? 'تبریز، ولیعصر').trim(),
    mainPhone: String(s.main_phone ?? ac.main_phone ?? '04133300000').trim(),
    supportPhone: String(s.support_phone ?? ac.support_phone ?? '').trim(),
    workingHours: String(s.working_hours ?? ac.working_hours ?? '').trim(),
    telegramUrl: String(s.telegram_url ?? ac.telegram_url ?? '').trim(),
    instagramUrl: String(s.instagram_url ?? ac.instagram_url ?? '').trim(),
    rubikaUrl: String(s.rubika_url ?? ac.rubika_url ?? '').trim(),
    whatsappUrl: String(s.whatsapp_url ?? ac.whatsapp_url ?? '').trim(),
    publicSiteUrl: siteUrl,
  };
}

export function selectExpressMediaForAd(params: {
  propertyEntry?: {
    code?: string;
    images?: Array<{ id?: string; url: string; alt?: string }>;
    videoUrl?: string;
  } | null;
  archiveMedia?: Array<{
    id: string;
    title: string;
    url: string;
    alt?: string;
    mediaType: 'image' | 'video';
    propertyCode?: string;
    isPrimary?: boolean;
    sortOrder?: number;
  }>;
  template: Pick<StoredAdTemplate, 'includeMedia' | 'maxImages' | 'includeVideo' | 'mediaOrder'>;
  explicitMediaIds?: string[] | null;
}): {
  mediaItems: AdPreviewMediaItem[];
  availableMedia: AdPreviewMediaItem[];
  mediaPolicy: AdTemplateMediaPolicy;
} {
  const { propertyEntry, archiveMedia = [], template, explicitMediaIds } = params;
  const includeMedia = template.includeMedia ?? true;
  const maxImages = Math.max(0, Math.min(10, Number(template.maxImages ?? 5)));
  const includeVideo = template.includeVideo ?? false;
  const mediaOrder: AdTemplateMediaOrder = ['primary_first', 'gallery_order', 'videos_first'].includes(
    String(template.mediaOrder || 'primary_first'),
  )
    ? (template.mediaOrder as AdTemplateMediaOrder)
    : 'primary_first';

  const mediaPolicy: AdTemplateMediaPolicy = {
    includeMedia,
    maxImages,
    includeVideo,
    mediaOrder,
  };

  const propCode = String(propertyEntry?.code || '').trim().toLowerCase();
  const collected: AdPreviewMediaItem[] = [];
  const seenUrls = new Set<string>();
  const archiveByUrl = new Map(archiveMedia.map((m) => [m.url, m]));

  // 1) Collect explicit images & video attached to the property entry
  const propImages = Array.isArray(propertyEntry?.images) ? propertyEntry!.images : [];
  propImages.forEach((img, idx) => {
    const url = String(img.url || '').trim();
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    const archived = archiveByUrl.get(url);
    collected.push({
      id: String(archived?.id || img.id || `prop-img-${idx}`),
      title: archived?.title || img.alt || `تصویر ${idx + 1}`,
      mediaType: 'image',
      isPrimary: archived?.isPrimary ?? idx === 0,
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : idx,
      url,
      thumbnailUrl: url,
      altText: img.alt || archived?.alt || '',
    });
  });

  const propVideo = String(propertyEntry?.videoUrl || '').trim();
  if (propVideo && !seenUrls.has(propVideo)) {
    seenUrls.add(propVideo);
    const archived = archiveByUrl.get(propVideo);
    collected.push({
      id: String(archived?.id || 'prop-video-0'),
      title: archived?.title || 'ویدئوی معرفی ملک',
      mediaType: 'video',
      isPrimary: Boolean(archived?.isPrimary),
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : 100,
      url: propVideo,
      thumbnailUrl: propVideo,
      altText: archived?.alt || 'ویدئو',
    });
  }

  // 2) Merge any additional media library items linked via propertyCode
  if (propCode) {
    for (const m of archiveMedia) {
      if ((m.propertyCode || '').trim().toLowerCase() !== propCode) continue;
      if (!m.url || seenUrls.has(m.url)) continue;
      seenUrls.add(m.url);
      collected.push({
        id: m.id,
        title: m.title || 'رسانه ملک',
        mediaType: m.mediaType,
        isPrimary: Boolean(m.isPrimary),
        sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : collected.length,
        url: m.url,
        thumbnailUrl: m.url,
        altText: m.alt || '',
      });
    }
  }

  const orderedAll = [...collected].sort((a, b) => {
    if (mediaOrder === 'gallery_order') {
      return a.sortOrder - b.sortOrder || (a.isPrimary === b.isPrimary ? 0 : a.isPrimary ? -1 : 1);
    }
    if (mediaOrder === 'videos_first') {
      if (a.mediaType !== b.mediaType) return a.mediaType === 'video' ? -1 : 1;
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    }
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.mediaType !== b.mediaType) return a.mediaType === 'image' ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  if (Array.isArray(explicitMediaIds)) {
    const byId = new Map(orderedAll.map((item) => [item.id, item]));
    const selected: AdPreviewMediaItem[] = [];
    const seen = new Set<string>();
    for (const rawId of explicitMediaIds) {
      const sid = String(rawId || '').trim();
      if (!sid) continue;
      const found = byId.get(sid);
      if (!found) {
        throw new Error('شناسه رسانه انتخاب شده به این ملک تعلق ندارد.');
      }
      if (!seen.has(sid)) {
        seen.add(sid);
        selected.push(found);
      }
    }
    return { mediaItems: selected, availableMedia: orderedAll, mediaPolicy };
  }

  if (!includeMedia) {
    return { mediaItems: [], availableMedia: orderedAll, mediaPolicy };
  }

  const selectedImages = orderedAll.filter((m) => m.mediaType !== 'video').slice(0, maxImages);
  const selectedVideos = includeVideo ? orderedAll.filter((m) => m.mediaType === 'video') : [];
  const mediaItems =
    mediaOrder === 'videos_first'
      ? [...selectedVideos, ...selectedImages]
      : [...selectedImages, ...selectedVideos];

  return { mediaItems, availableMedia: orderedAll, mediaPolicy };
}

export function serializePreviewMediaItem(item: AdPreviewMediaItem) {
  return {
    id: item.id,
    title: item.title,
    media_type: item.mediaType,
    is_primary: item.isPrimary,
    sort_order: item.sortOrder,
    url: item.url,
    thumbnail_url: item.thumbnailUrl,
    alt_text: item.altText,
  };
}

