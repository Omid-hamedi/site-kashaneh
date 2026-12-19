import crypto from 'node:crypto';
import type { CatalogSummaryItem } from './server.ts';
import {
  type LatLngPoint,
  haversineMeters,
  isPointInBbox,
  isPointInPolygon,
  isValidLatLng,
  sanitizePolygonPoints,
} from './src/lib/geoMath.ts';

export type ExpressDealType = 'sale' | 'sell' | 'presale' | 'pre_sell' | 'mortgage' | 'rent' | 'partnership';
export type ExpressPropertyStatus =
  | 'active'
  | 'inactive'
  | 'sold'
  | 'rented'
  | 'pending_deletion'
  | 'archived';

export interface StoredNegotiationEntry {
  id: string;
  date: string;
  summary: string;
  by: string;
}

export interface StoredConfidentialMarker {
  id: string;
  label: string;
  title?: string;
  kind?: 'entrance' | 'parking' | 'meter' | 'warehouse' | 'custom';
  note?: string;
  lat: number;
  lng: number;
}

export interface StoredPropertyConfidential {
  ownerName: string;
  ownerPhone: string;
  exactAddress: string;
  plaqueNumber?: string;
  registrySection?: string;
  postalCode?: string;
  mapAddress?: string;
  mapNotes?: string;
  latitude?: number | null;
  longitude?: number | null;
  geoMetadata?: Record<string, unknown>;
  parcelPolygon?: LatLngPoint[];
  secondaryMarkers?: StoredConfidentialMarker[];
  mapUpdatedAt?: string | null;
  internalNotes: string;
  negotiationHistory: StoredNegotiationEntry[];
}

export interface StoredConfidentialMapShareLink {
  id: string;
  propertyId: string;
  tokenHash: string;
  tokenEncrypted: string;
  accessMode: 'authorized_admin' | 'passcode_protected';
  passcodeHash: string;
  label: string;
  isActive: boolean;
  expiresAt: string | null;
  viewCount: number;
  lastAccessedAt: string | null;
  revokedAt: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPropertyImage {
  id: string;
  url: string;
  alt: string;
  isPrimary: boolean;
  order: number;
}

export interface StoredPropertyRecord {
  id: string;
  code: string;
  prefix: string;
  slug: string;
  title: string;
  dealType: ExpressDealType;
  category: string;
  status: ExpressPropertyStatus;
  version: number;
  deletionCountdownDays?: number;
  deletionDeadlineAt?: string;
  price: number;
  deposit: number;
  monthlyRent: number;
  pricePerMeter: number;
  area?: number;
  landArea?: number;
  bedrooms?: number;
  bathrooms?: number;
  floor?: number;
  totalFloors?: number;
  yearBuilt?: number;
  direction?: string;
  documentType?: string;
  habitable?: boolean;
  carAccessibleAlley?: boolean;
  hasVilla?: boolean;
  fruitGarden?: boolean;
  plantableLand?: boolean;
  waterChannelsCount?: number;
  utilities?: string[];
  equipment?: string[];
  city: string;
  province: string;
  district: string;
  publicLocationLabel: string;
  locationSelected: boolean;
  publicLatitude: number | null;
  publicLongitude: number | null;
  publicZoneRadiusMeters?: number;
  publicZonePolygon?: LatLngPoint[];
  boundaryPolygon?: LatLngPoint[];
  description: string;
  features: string[];
  images: StoredPropertyImage[];
  videoUrl?: string;
  videoTitle?: string;
  advisor: {
    id: string;
    name: string;
    title: string;
    phone: string;
    email: string;
  };
  assigneeName?: string;
  isFeatured: boolean;
  viewsCount: number;
  expiresAt?: string;
  registrationDate?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  schemaType?: string;
  noIndex?: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string;
  deleteReason: string;
  previousStateSnapshot: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCustomerRequest {
  id: string;
  trackingCode: string;
  isSampleTracking: boolean;
  userId?: string;
  requesterName: string;
  requesterPhone: string;
  category: string;
  dealType: ExpressDealType;
  province: string;
  city: string;
  district: string;
  area?: number;
  landArea?: number;
  proposedPrice?: number;
  proposedPricePerMeter?: number;
  deposit?: number;
  monthlyRent?: number;
  yearBuilt?: number;
  documentType?: string;
  features: string[];
  additionalDescription: string;
  exactAddress: string;
  coordinates?: { lat: number; lng: number };
  images: Array<{ id: string; name: string; previewUrl: string }>;
  videoName?: string;
  status: 'pending_review' | 'coordinating' | 'needs_info' | 'approved' | 'rejected' | 'converted';
  statusReasonOrNote?: string;
  internalNotes?: string;
  convertedPropertyId?: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredConfidentialAccessLog {
  id: string;
  timestamp: string;
  actor: string;
  propertyCode: string;
  action: string;
}

export interface StoredIdempotencyRecord {
  scopeKey: string;
  idempotencyKey: string;
  requestHash: string;
  statusCode: number;
  responseBody: unknown;
  createdAt: string;
}

export type DataPurgeEntityType =
  | 'property'
  | 'customer_request'
  | 'media_asset'
  | 'announcement'
  | 'saved_location'
  | 'ad_template'
  | 'coding_rule';

export interface StoredDataPurgeAuditLog {
  id: string;
  entityType: DataPurgeEntityType;
  entityId: string;
  entityLabel: string;
  actionType: 'soft_delete' | 'restore' | 'permanent_delete';
  actorId: string;
  actorUsername: string;
  actorLabel: string;
  reason: string;
  secondaryConfirmed: boolean;
  confirmationPhrase: string;
  beforeSnapshot: Record<string, unknown> | null;
  afterSnapshot: Record<string, unknown> | null;
  removedFiles: string[];
  status: 'success' | 'blocked' | 'failed';
  errorMessage: string;
  createdAt: string;
}

export interface PropertyStoreSlice {
  properties: StoredPropertyRecord[];
  propertyConfidentials: Record<string, StoredPropertyConfidential>;
  confidentialMapShares?: StoredConfidentialMapShareLink[];
  confidentialAccessLogs: StoredConfidentialAccessLog[];
  customerRequests: StoredCustomerRequest[];
  idempotencyRecords: StoredIdempotencyRecord[];
  dataPurgeAuditLogs: StoredDataPurgeAuditLog[];
  catalogContext: CatalogSummaryItem[];
  propertyLocations: Record<
    string,
    {
      propertyId: string;
      code?: string;
      locationSelected: boolean;
      latitude: number | null;
      longitude: number | null;
      publicLatitude: number | null;
      publicLongitude: number | null;
      updatedAt: string;
    }
  >;
  seoSettings: {
    indexedUrlsCount: number;
  };
}

export const EMPTY_EXPRESS_CONFIDENTIAL: StoredPropertyConfidential = {
  ownerName: '',
  ownerPhone: '',
  exactAddress: '',
  plaqueNumber: '',
  registrySection: '',
  postalCode: '',
  mapAddress: '',
  mapNotes: '',
  latitude: null,
  longitude: null,
  geoMetadata: {},
  parcelPolygon: [],
  secondaryMarkers: [],
  mapUpdatedAt: null,
  internalNotes: '',
  negotiationHistory: [],
};

const OFFICE_PUBLIC_CONTACT_PLACEHOLDER = {
  id: 'office-kashaneh',
  name: 'دفتر مرکزی املاک کاشانه',
  title: 'پاسخگویی عمومی فایل های مجموعه (نمونه پیش نمایش)',
  phone: 'پس از تایید نهایی ثبت می شود (نمونه)',
  email: 'contact@kashaneh-placeholder.example',
};

const IMG_HERO = '/src/assets/images/hero_luxury_architecture_1796062458171.jpg';
const IMG_APARTMENT = '/src/assets/images/property_modern_apartment_1796062459003.jpg';
const IMG_VILLA = '/src/assets/images/property_luxury_villa_1796062459025.jpg';
const IMG_COMMERCIAL = '/src/assets/images/property_commercial_office_1796062460484.jpg';
const IMG_INTERIOR = '/src/assets/images/property_penthouse_interior_1796062459553.jpg';
const IMG_STUDIO = '/src/assets/images/about_kashaneh_studio_1796062460485.jpg';

export function buildSeedPropertiesWithConfidential(): {
  properties: StoredPropertyRecord[];
  confidentials: Record<string, StoredPropertyConfidential>;
  locations: PropertyStoreSlice['propertyLocations'];
  logs: StoredConfidentialAccessLog[];
  requests: StoredCustomerRequest[];
} {
  const rawSeed: Array<
    Omit<
      StoredPropertyRecord,
      'version' | 'isDeleted' | 'deletedAt' | 'deletedBy' | 'deleteReason' | 'previousStateSnapshot'
    > & { confidential: StoredPropertyConfidential; exactLat?: number; exactLng?: number }
  > = [
    {
      id: 'prop-101',
      code: 'APT-1042',
      prefix: 'APT',
      slug: 'sample-apartment-valiasr-tabriz',
      title: 'آپارتمان ۱۸۵ متری نوساز سه خوابه (نمونه)',
      dealType: 'sale',
      category: 'apartment',
      status: 'active',
      price: 12950000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 70000000,
      area: 185,
      bedrooms: 3,
      bathrooms: 2,
      floor: 4,
      totalFloors: 6,
      yearBuilt: 1403,
      direction: 'جنوبی',
      documentType: 'تک برگ',
      equipment: ['پکیج و رادیاتور', 'کابینت هایگلاس', 'آیفون تصویری'],
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'ولیعصر',
      publicLocationLabel: 'تبریز، محدوده ولیعصر (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.06,
      publicLongitude: 46.35,
      exactLat: 38.06,
      exactLng: 46.35,
      description:
        'فایل نمونه جهت نمایش ساختار صفحه جزئیات آپارتمان. دارای نقشه مهندسی بدون پرتی، نورگیر جنوبی، پارکینگ سندی، آسانسور استاندارد و انباری اختصاصی. تمامی مشخصات پس از اتصال به سرویس اصلی جایگزین می شوند.',
      features: ['آسانسور', 'پارکینگ', 'انباری', 'بالکن', 'پکیج و رادیاتور'],
      images: [
        { id: 'img-101-1', url: IMG_HERO, alt: 'نمای بیرونی آپارتمان نمونه ولیعصر', isPrimary: true, order: 1 },
        { id: 'img-101-2', url: IMG_INTERIOR, alt: 'فضای پذیرایی و نشیمن نمونه', isPrimary: false, order: 2 },
        { id: 'img-101-3', url: IMG_APARTMENT, alt: 'نمای ساختمان مسکونی نمونه', isPrimary: false, order: 3 },
      ],
      videoUrl: '#sample-video-101',
      videoTitle: 'پیش نمایش تور ویدیویی آپارتمان نمونه',
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      expiresAt: '1405-03-01',
      confidential: {
        ownerName: 'مالک نمونه ۱ (فقط پنل مدیریت)',
        ownerPhone: '0914-000-0001 (نمونه)',
        exactAddress: 'تبریز، محدوده نمونه ولیعصر، کوچه و پلاک محرمانه نمونه',
        internalNotes: 'یادداشت داخلی نمونه برای تست بخش اطلاعات محرمانه در پنل مدیریت.',
        negotiationHistory: [
          {
            id: 'neg-1',
            date: '۱۴۰۴/۰۹/۰۵',
            summary: 'ثبت اولیه فایل نمونه در پیش نمایش سامانه',
            by: 'اپراتور نمونه ۱',
          },
        ],
      },
      isFeatured: true,
      viewsCount: 240,
      createdAt: '2025-11-28T09:30:00Z',
      updatedAt: '2025-11-30T10:00:00Z',
    },
    {
      id: 'prop-102',
      code: 'APT-1043',
      prefix: 'APT',
      slug: 'sample-presale-elgoli-tabriz',
      title: 'پیش خرید واحد ۱۴۰ متری در پروژه در حال ساخت (نمونه)',
      dealType: 'presale',
      category: 'apartment',
      status: 'active',
      price: 7700000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 55000000,
      area: 140,
      bedrooms: 2,
      bathrooms: 2,
      floor: 3,
      totalFloors: 7,
      yearBuilt: 1404,
      direction: 'شمالی جنوبی',
      documentType: 'قولنامه معتبر',
      equipment: ['درب ضد سرقت', 'پنجره دوجداره'],
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'ائل گلی',
      publicLocationLabel: 'تبریز، محدوده ائل گلی (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.03,
      publicLongitude: 46.36,
      exactLat: 38.03,
      exactLng: 46.36,
      description:
        'فایل نمونه برای نمایش نوع معامله پیش خرید که طبق قوانین کاشانه تنها برای دسته آپارتمان فعال است. وضعیت پیشرفت پروژه و شرایط پرداخت در قرارداد ثبت می گردد.',
      features: ['آسانسور', 'پارکینگ', 'انباری', 'بالکن'],
      images: [
        { id: 'img-102-1', url: IMG_APARTMENT, alt: 'نمای پروژه مسکونی نمونه ائل گلی', isPrimary: true, order: 1 },
        { id: 'img-102-2', url: IMG_INTERIOR, alt: 'نمونه پلان داخلی واحد', isPrimary: false, order: 2 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      expiresAt: '1405-04-15',
      confidential: {
        ownerName: 'سازنده نمونه ۲ (محرمانه)',
        ownerPhone: '0914-000-0002 (نمونه)',
        exactAddress: 'تبریز، محدوده نمونه ائل گلی، پلاک محرمانه',
        internalNotes: 'پیش فروش نمونه مرحله نازک کاری.',
        negotiationHistory: [],
      },
      isFeatured: true,
      viewsCount: 195,
      createdAt: '2025-11-26T14:00:00Z',
      updatedAt: '2025-11-29T11:20:00Z',
    },
    {
      id: 'prop-103',
      code: 'HAY-3011',
      prefix: 'HAY',
      slug: 'sample-courtyard-zafaranieh-tabriz',
      title: 'خانه حیاط دار ۲۴۰ متری دو نبش (نمونه)',
      dealType: 'sale',
      category: 'courtyard',
      status: 'active',
      price: 11800000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 0,
      area: 180,
      landArea: 240,
      bedrooms: 3,
      bathrooms: 2,
      yearBuilt: 1396,
      direction: 'جنوبی',
      documentType: 'ششدانگ',
      habitable: true,
      carAccessibleAlley: true,
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'زعفرانیه تبریز',
      publicLocationLabel: 'تبریز، محدوده زعفرانیه (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.04,
      publicLongitude: 46.34,
      exactLat: 38.04,
      exactLng: 46.34,
      description:
        'نمونه فایل دسته حیاط با فیلدهای اختصاصی تایید شده (قابل سکونت و کوچه ماشین رو). طبق الگوی کاشانه در دسته حیاط پارکینگ به صورت پیش فرض نمایش داده نمی شود مگر در موارد ثبت شده.',
      features: ['حیاط اختصاصی', 'انباری'],
      images: [
        { id: 'img-103-1', url: IMG_INTERIOR, alt: 'فضای بازسازی شده خانه حیاط دار نمونه', isPrimary: true, order: 1 },
        { id: 'img-103-2', url: IMG_STUDIO, alt: 'نمای جانبی نمونه حیاط دار', isPrimary: false, order: 2 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۲',
      expiresAt: '1405-02-20',
      confidential: {
        ownerName: 'مالک نمونه ۳ (محرمانه)',
        ownerPhone: '0914-000-0003 (نمونه)',
        exactAddress: 'تبریز، محدوده زعفرانیه، بن بست نمونه',
        internalNotes: 'کلید نزد دفتر نمونه می باشد.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 162,
      createdAt: '2025-11-24T10:15:00Z',
      updatedAt: '2025-11-27T16:10:00Z',
    },
    {
      id: 'prop-104',
      code: 'MAG-5018',
      prefix: 'MAG',
      slug: 'sample-shop-nesferah-tabriz',
      title: 'مغازه ۶۵ متری بر خیابان اصلی جهت اجاره (نمونه)',
      dealType: 'rent',
      category: 'shop',
      status: 'active',
      price: 0,
      deposit: 600000000,
      monthlyRent: 38000000,
      pricePerMeter: 0,
      area: 65,
      floor: 0,
      totalFloors: 1,
      yearBuilt: 1399,
      documentType: 'سند تجاری',
      utilities: ['آب تجاری', 'برق مستقل', 'گاز', 'تلفن'],
      equipment: ['کرکره برقی', 'شیشه سکوریت'],
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'نصف راه',
      publicLocationLabel: 'تبریز، محدوده نصف راه (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.08,
      publicLongitude: 46.26,
      exactLat: 38.08,
      exactLng: 46.26,
      description:
        'واحد تجاری نمونه در گذر پرتردد جهت نمایش قالب دسته مغازه با نوع معامله رهن و اجاره، انشعابات ثبت شده و سند تجاری.',
      features: ['انشعابات کامل', 'کرکره برقی', 'شیشه سکوریت', 'سرویس بهداشتی'],
      images: [
        { id: 'img-104-1', url: IMG_COMMERCIAL, alt: 'نمای واحد تجاری نمونه', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      expiresAt: '1405-01-30',
      confidential: {
        ownerName: 'مالک نمونه ۴ (محرمانه)',
        ownerPhone: '0914-000-0004 (نمونه)',
        exactAddress: 'تبریز، محدوده نصف راه، پلاک محرمانه تجاری',
        internalNotes: 'مناسب مشاغل تمیز و نمایشگاه.',
        negotiationHistory: [],
      },
      isFeatured: true,
      viewsCount: 148,
      createdAt: '2025-11-21T11:45:00Z',
      updatedAt: '2025-11-25T09:00:00Z',
    },
    {
      id: 'prop-105',
      code: 'BAG-2019',
      prefix: 'BAG',
      slug: 'sample-villa-garden-baghmisheh',
      title: 'باغ و ویلای ۶۰۰ متری دو طبقه با محوطه سازی (نمونه)',
      dealType: 'sale',
      category: 'villa_garden',
      status: 'active',
      price: 15600000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 26000000,
      area: 230,
      landArea: 600,
      hasVilla: true,
      totalFloors: 2,
      bedrooms: 3,
      bathrooms: 3,
      yearBuilt: 1401,
      direction: 'دو بر',
      documentType: 'تک برگ',
      waterChannelsCount: 1,
      utilities: ['آب', 'برق', 'گاز'],
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'باغمیشه',
      publicLocationLabel: 'تبریز، محدوده باغ ویلایی باغمیشه (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.07,
      publicLongitude: 46.38,
      exactLat: 38.07,
      exactLng: 46.38,
      description:
        'نمونه فایل در دسته باغ و ویلا شامل مساحت عرصه، زیربنای بنا، مدارک و امکانات ثبت شده واقعی بدون افزودن اطلاعات حدسی.',
      features: ['استخر', 'انشعابات کامل', 'سهمیه آب', 'آلاچیق', 'پارکینگ'],
      images: [
        { id: 'img-105-1', url: IMG_VILLA, alt: 'باغ ویلای مدرن نمونه', isPrimary: true, order: 1 },
        { id: 'img-105-2', url: IMG_HERO, alt: 'تراس و محوطه باغ ویلا', isPrimary: false, order: 2 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۲',
      expiresAt: '1405-05-01',
      confidential: {
        ownerName: 'مالک نمونه ۵ (محرمانه)',
        ownerPhone: '0914-000-0005 (نمونه)',
        exactAddress: 'محدوده باغی نمونه، کوی اختصاصی پلاک محرمانه',
        internalNotes: 'امکان معاوضه بخشی از ثمن معامله با آپارتمان در تبریز.',
        negotiationHistory: [],
      },
      isFeatured: true,
      viewsCount: 284,
      createdAt: '2025-11-19T08:00:00Z',
      updatedAt: '2025-11-28T13:15:00Z',
    },
    {
      id: 'prop-106',
      code: 'ZAM-4007',
      prefix: 'ZAM',
      slug: 'sample-land-sahand',
      title: 'زمین مسکونی ۳۲۰ متری مناسب ساخت یا مشارکت (نمونه)',
      dealType: 'partnership',
      category: 'land',
      status: 'active',
      price: 8960000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 28000000,
      area: 320,
      landArea: 320,
      direction: 'جنوبی',
      documentType: 'ششدانگ',
      province: 'آذربایجان شرقی',
      city: 'سهند',
      district: 'فاز ۱ سهند',
      publicLocationLabel: 'سهند، محدوده فاز ۱ (داده نمونه)',
      locationSelected: true,
      publicLatitude: 37.94,
      publicLongitude: 46.12,
      exactLat: 37.94,
      exactLng: 46.12,
      description:
        'نمونه فایل در دسته واحد زمین و کلنگی برای معاملات خرید یا مشارکت در ساخت. بدون فیلدهای غیرمرتبط نظیر آسانسور یا اتاق خواب.',
      features: ['دستور نقشه', 'حصارکشی'],
      images: [
        { id: 'img-106-1', url: IMG_STUDIO, alt: 'فایل زمین و کلنگی نمونه', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      expiresAt: '1405-03-10',
      confidential: {
        ownerName: 'مالک نمونه ۶ (محرمانه)',
        ownerPhone: '0914-000-0006 (نمونه)',
        exactAddress: 'شهر جدید سهند، قطعه محرمانه نمونه',
        internalNotes: 'سهم مشارکت پیشنهادی ۵۰-۵۰.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 94,
      createdAt: '2025-11-18T15:20:00Z',
      updatedAt: '2025-11-24T17:00:00Z',
    },
    {
      id: 'prop-107',
      code: 'SOL-6004',
      prefix: 'SOL',
      slug: 'sample-industrial-tabriz',
      title: 'سوله صنعتی ۹۰۰ متری با برق سه فاز (نمونه)',
      dealType: 'sale',
      category: 'industrial',
      status: 'active',
      price: 21500000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 23800000,
      area: 900,
      landArea: 1400,
      yearBuilt: 1397,
      documentType: 'تک برگ',
      utilities: ['برق سه فاز ۱۰۰ آمپر', 'گاز صنعتی', 'آب'],
      equipment: ['بخش اداری ۱۲۰ متری', 'کف اپوکسی'],
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'منطقه صنعتی غرب تبریز',
      publicLocationLabel: 'تبریز، محدوده منطقه صنعتی غرب (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.08,
      publicLongitude: 46.19,
      exactLat: 38.08,
      exactLng: 46.19,
      description:
        'نمونه فایل در دسته سوله و کارخانه ویژه معاملات خرید و مشارکت با نمایش انشعابات صنعتی و امکانات ثبت شده.',
      features: ['برق سه فاز', 'گاز صنعتی', 'اداری و دفتری', 'تریلی رو'],
      images: [
        { id: 'img-107-1', url: IMG_COMMERCIAL, alt: 'سوله و کارخانه نمونه', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۲',
      expiresAt: '1405-06-01',
      confidential: {
        ownerName: 'مالک نمونه ۷ (محرمانه)',
        ownerPhone: '0914-000-0007 (نمونه)',
        exactAddress: 'جاده صنعتی نمونه، سوله شماره محرمانه',
        internalNotes: 'ارتفاع تاج ۹ متر.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 118,
      createdAt: '2025-11-14T10:00:00Z',
      updatedAt: '2025-11-22T12:00:00Z',
    },
    {
      id: 'prop-108',
      code: 'APT-1039',
      prefix: 'APT',
      slug: 'sample-mortgage-apartment-valiasr',
      title: 'آپارتمان ۱۱۰ متری دو خوابه جهت رهن کامل (نمونه)',
      dealType: 'mortgage',
      category: 'apartment',
      status: 'active',
      price: 0,
      deposit: 1350000000,
      monthlyRent: 0,
      pricePerMeter: 0,
      area: 110,
      bedrooms: 2,
      bathrooms: 1,
      floor: 2,
      totalFloors: 5,
      yearBuilt: 1400,
      direction: 'شمالی',
      documentType: 'تک برگ',
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'ولیعصر',
      publicLocationLabel: 'تبریز، محدوده ولیعصر (داده نمونه)',
      locationSelected: true,
      publicLatitude: 38.06,
      publicLongitude: 46.35,
      exactLat: 38.06,
      exactLng: 46.35,
      description:
        'واحد نمونه با نوع معامله رهن کامل. در فیلترها هنگام انتخاب رهن کامل فقط بازه مبلغ رهن نمایش داده می شود.',
      features: ['آسانسور', 'پارکینگ', 'انباری'],
      images: [
        { id: 'img-108-1', url: IMG_INTERIOR, alt: 'آپارتمان رهن کامل نمونه', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      expiresAt: '1405-02-01',
      confidential: {
        ownerName: 'مالک نمونه ۸ (محرمانه)',
        ownerPhone: '0914-000-0008 (نمونه)',
        exactAddress: 'تبریز، ولیعصر، کوی محرمانه نمونه',
        internalNotes: 'آماده تحویل.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 131,
      createdAt: '2025-11-12T09:10:00Z',
      updatedAt: '2025-11-20T09:10:00Z',
    },
    {
      id: 'prop-109',
      code: 'APT-1031',
      prefix: 'APT',
      slug: 'sample-sold-apartment-admin',
      title: 'آپارتمان ۱۵۰ متری واگذارشده در ولیعصر (نمونه وضعیت قرمز)',
      dealType: 'sale',
      category: 'apartment',
      status: 'sold',
      price: 9800000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 65300000,
      area: 150,
      bedrooms: 3,
      bathrooms: 2,
      floor: 5,
      totalFloors: 5,
      yearBuilt: 1402,
      direction: 'جنوبی',
      documentType: 'تک برگ',
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'ولیعصر',
      publicLocationLabel: 'تبریز، ولیعصر (داده نمونه)',
      locationSelected: false,
      publicLatitude: null,
      publicLongitude: null,
      description: 'نمونه ملک با وضعیت فروخته شده در پنل مدیریت (رنگ قرمز و بدون حذف خودکار).',
      features: ['آسانسور', 'پارکینگ', 'انباری'],
      images: [
        { id: 'img-109-1', url: IMG_APARTMENT, alt: 'نمونه وضعیت فروخته شده', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۱',
      confidential: {
        ownerName: 'مالک نمونه ۹',
        ownerPhone: '0914-000-0009 (نمونه)',
        exactAddress: 'تبریز، ولیعصر، آدرس محرمانه',
        internalNotes: 'معامله انجام شد.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 310,
      createdAt: '2025-10-15T10:00:00Z',
      updatedAt: '2025-11-15T10:00:00Z',
    },
    {
      id: 'prop-110',
      code: 'MAG-5009',
      prefix: 'MAG',
      slug: 'sample-pending-deletion-shop',
      title: 'مغازه ۴۵ متری در انتظار حذف (نمونه وضعیت نارنجی)',
      dealType: 'sale',
      category: 'shop',
      status: 'pending_deletion',
      deletionCountdownDays: 5,
      deletionDeadlineAt: '2025-12-08T12:00:00Z',
      price: 6200000000,
      deposit: 0,
      monthlyRent: 0,
      pricePerMeter: 137700000,
      area: 45,
      floor: 0,
      totalFloors: 1,
      yearBuilt: 1395,
      documentType: 'سند تجاری',
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'نصف راه',
      publicLocationLabel: 'تبریز، نصف راه (داده نمونه)',
      locationSelected: false,
      publicLatitude: null,
      publicLongitude: null,
      description: 'نمونه فایل در انتظار حذف جهت نمایش هشدار، زمان باقی مانده و دکمه لغو حذف در پنل مدیریت.',
      features: ['انشعابات کامل'],
      images: [
        { id: 'img-110-1', url: IMG_COMMERCIAL, alt: 'نمونه در انتظار حذف', isPrimary: true, order: 1 },
      ],
      advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
      assigneeName: 'اپراتور نمونه ۲',
      confidential: {
        ownerName: 'مالک نمونه ۱۰',
        ownerPhone: '0914-000-0010 (نمونه)',
        exactAddress: 'تبریز، نصف راه، آدرس محرمانه',
        internalNotes: 'تست وضعیت در انتظار حذف.',
        negotiationHistory: [],
      },
      isFeatured: false,
      viewsCount: 74,
      createdAt: '2025-10-10T08:30:00Z',
      updatedAt: '2025-11-29T08:30:00Z',
    },
  ];

  const properties: StoredPropertyRecord[] = [];
  const confidentials: Record<string, StoredPropertyConfidential> = {};
  const locations: PropertyStoreSlice['propertyLocations'] = {};

  for (const item of rawSeed) {
    const { confidential, exactLat, exactLng, ...pub } = item;
    properties.push({
      ...pub,
      version: 1,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
    });
    confidentials[item.id] = confidential;
    if (item.locationSelected && typeof exactLat === 'number' && typeof exactLng === 'number') {
      locations[item.id] = {
        propertyId: item.id,
        code: item.code,
        locationSelected: true,
        latitude: Number(exactLat.toFixed(6)),
        longitude: Number(exactLng.toFixed(6)),
        publicLatitude: Number(exactLat.toFixed(2)),
        publicLongitude: Number(exactLng.toFixed(2)),
        updatedAt: item.updatedAt,
      };
    }
  }

  const logs: StoredConfidentialAccessLog[] = [
    {
      id: 'cl-1',
      timestamp: '2025-11-30T10:15:00Z',
      actor: 'مدیر نمونه (admin_kashaneh)',
      propertyCode: 'APT-1042',
      action: 'مشاهده اطلاعات محرمانه مالک در پنل مدیریت (رکورد نمونه)',
    },
  ];

  const requests: StoredCustomerRequest[] = [
    {
      id: 'req-101',
      trackingCode: 'REQ-SAMPLE-101 (نمونه)',
      isSampleTracking: true,
      userId: 'usr-user-1',
      requesterName: 'کاربر آزمایشی',
      requesterPhone: '09140000099',
      category: 'apartment',
      dealType: 'sale',
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'ولیعصر',
      area: 135,
      proposedPrice: 9200000000,
      yearBuilt: 1401,
      documentType: 'تک برگ',
      features: ['آسانسور', 'پارکینگ', 'انباری'],
      additionalDescription: 'درخواست نمونه جهت بررسی انتقال اطلاعات مشتری به فرم ایجاد ملک در پنل مدیریت.',
      exactAddress: 'تبریز، ولیعصر، خیابان نمونه، پلاک محرمانه ۱۲ (فقط مدیران مجاز)',
      coordinates: { lat: 38.058, lng: 46.345 },
      images: [{ id: 'rimg-1', name: 'apartment-sample.jpg', previewUrl: IMG_APARTMENT }],
      status: 'pending_review',
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: '2025-11-30T11:10:00Z',
      updatedAt: '2025-11-30T11:10:00Z',
    },
    {
      id: 'req-102',
      trackingCode: 'REQ-SAMPLE-102 (نمونه)',
      isSampleTracking: true,
      userId: 'usr-user-1',
      requesterName: 'کاربر آزمایشی',
      requesterPhone: '09140000099',
      category: 'courtyard',
      dealType: 'mortgage',
      province: 'آذربایجان شرقی',
      city: 'تبریز',
      district: 'زعفرانیه تبریز',
      area: 160,
      deposit: 1400000000,
      yearBuilt: 1395,
      documentType: 'ششدانگ',
      features: ['حیاط اختصاصی'],
      additionalDescription: 'خانه حیاط دار تمیز جهت رهن کامل.',
      exactAddress: 'تبریز، زعفرانیه، کوی نمونه، پلاک محرمانه ۷',
      images: [{ id: 'rimg-2', name: 'courtyard-sample.jpg', previewUrl: IMG_INTERIOR }],
      status: 'needs_info',
      statusReasonOrNote: 'لطفا وضعیت کوچه ماشین رو و عکس نمای حیاط را ارسال فرمایید.',
      internalNotes: 'تماس اولیه گرفته شد، منتظر ارسال عکس حیاط.',
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: '2025-11-27T15:00:00Z',
      updatedAt: '2025-11-28T09:40:00Z',
    },
    {
      id: 'req-103',
      trackingCode: 'REQ-SAMPLE-103 (نمونه)',
      isSampleTracking: true,
      userId: 'usr-other-2',
      requesterName: 'متقاضی دیگر (نباید در حساب کاربر آزمایشی دیده شود)',
      requesterPhone: '09140000088',
      category: 'land',
      dealType: 'partnership',
      province: 'آذربایجان شرقی',
      city: 'سهند',
      district: 'فاز ۱ سهند',
      area: 400,
      proposedPrice: 11000000000,
      documentType: 'تک برگ',
      features: ['دستور نقشه'],
      additionalDescription: 'پلاک زمین نمونه متعلق به کاربر دیگر جهت تست ایزوله سازی درخواست های من.',
      exactAddress: 'سهند، محدوده نمونه، قطعه ۱۴ (محرمانه)',
      images: [],
      status: 'coordinating',
      internalNotes: 'در حال بررسی دستور نقشه با مالک.',
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      deleteReason: '',
      previousStateSnapshot: null,
      createdAt: '2025-11-25T10:30:00Z',
      updatedAt: '2025-11-26T14:20:00Z',
    },
  ];

  return { properties, confidentials, locations, logs, requests };
}

export function ensureSeededPropertiesAndRequests(
  store: PropertyStoreSlice,
  options?: { propertiesFieldWasMissing?: boolean },
): void {
  if (!Array.isArray(store.properties) || options?.propertiesFieldWasMissing) {
    const seed = buildSeedPropertiesWithConfidential();
    store.properties = seed.properties;
    store.propertyConfidentials = {
      ...seed.confidentials,
      ...(store.propertyConfidentials || {}),
    };
    store.propertyLocations = {
      ...seed.locations,
      ...(store.propertyLocations || {}),
    };

    // Merge any pre-existing custom catalog items not in seed
    if (Array.isArray(store.catalogContext) && store.catalogContext.length > 0) {
      const existingIds = new Set(store.properties.map((p) => p.id));
      const existingCodes = new Set(store.properties.map((p) => p.code.toUpperCase()));
      const now = new Date().toISOString();
      for (const item of store.catalogContext) {
        const code = String(item.code || '').trim();
        const id = String(item.id || code || `prop-${crypto.randomUUID().slice(0, 8)}`);
        if (existingIds.has(id) || (code && existingCodes.has(code.toUpperCase()))) continue;
        store.properties.push({
          id,
          code: code || `APT-${Math.floor(1100 + Math.random() * 8000)}`,
          prefix: item.prefix || (code.split('-')[0] || 'APT'),
          slug: item.slug || code || id,
          title: item.title || 'فایل ملکی',
          dealType: (item.dealType || 'sale') as ExpressDealType,
          category: item.category || 'apartment',
          status: (item.status || 'active') as ExpressPropertyStatus,
          version: 1,
          price: Number(item.price || 0),
          deposit: Number(item.deposit || 0),
          monthlyRent: Number(item.monthlyRent || 0),
          pricePerMeter: Number(item.pricePerMeter || 0),
          area: item.area,
          landArea: item.landArea,
          bedrooms: item.bedrooms,
          bathrooms: item.bathrooms,
          floor: item.floor,
          totalFloors: item.totalFloors,
          yearBuilt: item.yearBuilt,
          documentType: item.documentType,
          habitable: item.habitable,
          carAccessibleAlley: item.carAccessibleAlley,
          hasVilla: item.hasVilla,
          fruitGarden: item.fruitGarden,
          plantableLand: item.plantableLand,
          waterChannelsCount: item.waterChannelsCount,
          utilities: item.utilities ? item.utilities.split('،').map((x) => x.trim()).filter(Boolean) : undefined,
          equipment: item.equipment,
          city: item.city || 'تبریز',
          province: 'آذربایجان شرقی',
          district: item.district || '',
          publicLocationLabel: item.publicLocationLabel || `${item.city || 'تبریز'}${item.district ? `، ${item.district}` : ''}`,
          locationSelected: Boolean(item.locationSelected && item.publicLatitude !== null && item.publicLongitude !== null),
          publicLatitude: typeof item.publicLatitude === 'number' ? Number(item.publicLatitude.toFixed(2)) : null,
          publicLongitude: typeof item.publicLongitude === 'number' ? Number(item.publicLongitude.toFixed(2)) : null,
          description: item.description || '',
          features: Array.isArray(item.features) ? item.features : [],
          images: Array.isArray(item.images)
            ? item.images.map((img, idx) => ({
                id: img.id || `img-${id}-${idx}`,
                url: img.url,
                alt: img.alt || item.title || 'تصویر ملک',
                isPrimary: idx === 0,
                order: idx + 1,
              }))
            : [],
          videoUrl: item.videoUrl,
          advisor: OFFICE_PUBLIC_CONTACT_PLACEHOLDER,
          isFeatured: Boolean(item.isFeatured),
          viewsCount: 0,
          seoTitle: item.seoTitle,
          seoDescription: item.seoDescription,
          seoKeywords: item.seoKeywords,
          ogTitle: item.ogTitle,
          ogDescription: item.ogDescription,
          ogImageUrl: item.ogImageUrl,
          canonicalUrl: item.canonicalUrl,
          schemaType: item.schemaType,
          noIndex: item.noIndex,
          isDeleted: false,
          deletedAt: null,
          deletedBy: '',
          deleteReason: '',
          previousStateSnapshot: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  if (!store.propertyConfidentials || typeof store.propertyConfidentials !== 'object') {
    store.propertyConfidentials = {};
  } else {
    // Preserve all stored geo metadata when migrating legacy keys
    for (const conf of Object.values(store.propertyConfidentials)) {
      if (!conf || typeof conf !== 'object') continue;
      const legacy = conf as unknown as Record<string, unknown>;
      if (!conf.geoMetadata && legacy.neshanMetadata && typeof legacy.neshanMetadata === 'object') {
        conf.geoMetadata = legacy.neshanMetadata as Record<string, unknown>;
      }
      if ('neshanMetadata' in legacy) {
        delete legacy.neshanMetadata;
      }
    }
  }
  if (!Array.isArray(store.confidentialAccessLogs)) {
    store.confidentialAccessLogs = buildSeedPropertiesWithConfidential().logs;
  }
  if (!Array.isArray(store.customerRequests)) {
    store.customerRequests = buildSeedPropertiesWithConfidential().requests;
  }
  if (!Array.isArray(store.idempotencyRecords)) {
    store.idempotencyRecords = [];
  }
  if (!Array.isArray(store.dataPurgeAuditLogs)) {
    store.dataPurgeAuditLogs = [];
  }
}

export function syncCatalogContextFromProperties(store: PropertyStoreSlice): void {
  const nonDeleted = (store.properties || []).filter((p) => !p.isDeleted);
  store.catalogContext = nonDeleted.map((p) => {
    const joined = [...(p.features || []), ...(p.equipment || [])].join(' ');
    const hasCoords =
      p.locationSelected &&
      typeof p.publicLatitude === 'number' &&
      Number.isFinite(p.publicLatitude) &&
      typeof p.publicLongitude === 'number' &&
      Number.isFinite(p.publicLongitude);
    return {
      id: p.id,
      code: p.code,
      prefix: p.prefix,
      slug: p.slug || p.code,
      title: p.title,
      dealType: p.dealType,
      category: p.category,
      city: p.city,
      district: p.district,
      price: p.price,
      pricePerMeter: p.pricePerMeter || undefined,
      deposit: p.deposit,
      monthlyRent: p.monthlyRent,
      area: p.area ?? p.landArea,
      landArea: p.landArea,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      floor: p.floor,
      totalFloors: p.totalFloors,
      yearBuilt: p.yearBuilt,
      documentType: p.documentType,
      habitable: p.habitable,
      carAccessibleAlley: p.carAccessibleAlley,
      hasVilla: p.hasVilla,
      fruitGarden: p.fruitGarden,
      plantableLand: p.plantableLand,
      waterChannelsCount: p.waterChannelsCount,
      utilities: Array.isArray(p.utilities) ? p.utilities.join('، ') : undefined,
      equipment: p.equipment,
      features: p.features,
      description: p.description,
      publicLocationLabel: p.publicLocationLabel,
      hasElevator: joined.includes('آسانسور'),
      hasParking: joined.includes('پارکینگ'),
      status: p.status,
      isFeatured: p.isFeatured,
      locationSelected: hasCoords,
      publicLatitude: hasCoords ? Number(p.publicLatitude!.toFixed(2)) : null,
      publicLongitude: hasCoords ? Number(p.publicLongitude!.toFixed(2)) : null,
      images: Array.isArray(p.images)
        ? p.images.map((img) => ({ id: img.id, url: img.url, alt: img.alt }))
        : [],
      videoUrl: p.videoUrl,
      videoTitle: p.videoTitle,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      seoKeywords: p.seoKeywords,
      ogTitle: p.ogTitle,
      ogDescription: p.ogDescription,
      ogImageUrl: p.ogImageUrl,
      canonicalUrl: p.canonicalUrl,
      schemaType: p.schemaType,
      noIndex: p.noIndex,
    } as CatalogSummaryItem & { videoTitle?: string };
  });

  const activeIndexed = nonDeleted.filter((p) => p.status === 'active' && !p.noIndex).length;
  if (store.seoSettings) {
    store.seoSettings.indexedUrlsCount = activeIndexed + 5;
  }
}

export function serializePublicProperty(p: StoredPropertyRecord) {
  const hasPubCoords =
    p.locationSelected &&
    typeof p.publicLatitude === 'number' &&
    Number.isFinite(p.publicLatitude) &&
    typeof p.publicLongitude === 'number' &&
    Number.isFinite(p.publicLongitude);
  const pubLat = hasPubCoords ? Number(p.publicLatitude!.toFixed(2)) : null;
  const pubLng = hasPubCoords ? Number(p.publicLongitude!.toFixed(2)) : null;

  return {
    id: p.id,
    code: p.code,
    prefix: p.prefix,
    slug: p.slug,
    title: p.title,
    dealType: p.dealType,
    category: p.category,
    status: p.status,
    version: p.version ?? 1,
    deletionCountdownDays: p.deletionCountdownDays,
    deletionDeadlineAt: p.deletionDeadlineAt,
    price: p.price,
    deposit: p.deposit,
    monthlyRent: p.monthlyRent,
    pricePerMeter: p.pricePerMeter,
    area: p.area,
    landArea: p.landArea,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    floor: p.floor,
    totalFloors: p.totalFloors,
    yearBuilt: p.yearBuilt,
    direction: p.direction,
    documentType: p.documentType,
    habitable: p.habitable,
    carAccessibleAlley: p.carAccessibleAlley,
    hasVilla: p.hasVilla,
    fruitGarden: p.fruitGarden,
    plantableLand: p.plantableLand,
    waterChannelsCount: p.waterChannelsCount,
    utilities: p.utilities,
    equipment: p.equipment,
    city: p.city,
    province: p.province,
    district: p.district,
    publicLocationLabel: p.publicLocationLabel,
    locationSelected: hasPubCoords,
    publicLatitude: pubLat,
    publicLongitude: pubLng,
    publicZoneRadiusMeters:
      typeof p.publicZoneRadiusMeters === 'number' && Number.isFinite(p.publicZoneRadiusMeters)
        ? Math.max(150, Math.min(5000, Math.round(p.publicZoneRadiusMeters)))
        : 600,
    publicZonePolygon: Array.isArray(p.publicZonePolygon) ? p.publicZonePolygon : [],
    boundaryPolygon: Array.isArray(p.boundaryPolygon) ? p.boundaryPolygon : [],
    coordinates:
      hasPubCoords && pubLat !== null && pubLng !== null
        ? { lat: pubLat, lng: pubLng, isApproximate: true, locationSelected: true }
        : undefined,
    description: p.description,
    features: p.features,
    images: p.images,
    videoUrl: p.videoUrl,
    videoTitle: p.videoTitle,
    advisor: p.advisor,
    isFeatured: p.isFeatured,
    viewsCount: p.viewsCount,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    seoKeywords: p.seoKeywords,
    ogTitle: p.ogTitle,
    ogDescription: p.ogDescription,
    ogImageUrl: p.ogImageUrl,
    canonicalUrl: p.canonicalUrl,
    schemaType: p.schemaType,
    noIndex: p.noIndex,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function serializeAdminProperty(
  p: StoredPropertyRecord,
  confidentialMap: Record<string, StoredPropertyConfidential>,
  includeConfidential: boolean,
) {
  const base = serializePublicProperty(p);
  const regDate =
    p.registrationDate ||
    p.expiresAt ||
    (p.createdAt ? p.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
  return {
    ...base,
    expiresAt: regDate,
    registrationDate: regDate,
    assigneeName: p.assigneeName,
    confidential: includeConfidential
      ? confidentialMap[p.id] || { ...EMPTY_EXPRESS_CONFIDENTIAL }
      : { ...EMPTY_EXPRESS_CONFIDENTIAL },
  };
}

export function effectivePropertyPriceExpress(p: StoredPropertyRecord): number {
  if (p.dealType === 'sale' || p.dealType === 'presale' || p.dealType === 'partnership') {
    return p.price;
  }
  if (p.dealType === 'mortgage') return p.deposit;
  return p.deposit + p.monthlyRent * 33;
}

export function searchAndFilterExpressProperties(
  properties: StoredPropertyRecord[],
  query: Record<string, unknown>,
  options?: { includeAllStatuses?: boolean; forceActiveOnly?: boolean; onlySpecialDefault?: boolean },
) {
  let list = properties.filter((p) => !p.isDeleted);
  if (options?.forceActiveOnly || !options?.includeAllStatuses) {
    list = list.filter((p) => p.status === 'active');
  } else if (typeof query.status === 'string' && query.status.trim() && query.status !== 'all') {
    list = list.filter((p) => p.status === query.status);
  }

  const featuredParam = query.onlySpecial ?? query.is_featured ?? (options?.onlySpecialDefault ? 'true' : undefined);
  if (featuredParam === true || featuredParam === 'true') {
    list = list.filter((p) => p.isFeatured === true);
  } else if (featuredParam === false || featuredParam === 'false') {
    list = list.filter((p) => !p.isFeatured);
  }

  if (query.onlyWithPhotos === true || query.has_photos === 'true') {
    list = list.filter((p) => Array.isArray(p.images) && p.images.length > 0);
  }

  const qRaw = String(query.q ?? query.search ?? '').trim().toLowerCase();
  if (qRaw) {
    list = list.filter(
      (p) =>
        p.title.toLowerCase().includes(qRaw) ||
        p.district.toLowerCase().includes(qRaw) ||
        p.city.toLowerCase().includes(qRaw) ||
        p.code.toLowerCase().includes(qRaw) ||
        p.description.toLowerCase().includes(qRaw),
    );
  }

  const codeRaw = String(query.code ?? '').trim().toLowerCase();
  if (codeRaw) {
    list = list.filter((p) => p.code.toLowerCase().includes(codeRaw));
  }

  const dealType = String(query.dealType ?? query.deal_type ?? '').trim();
  if (dealType && dealType !== 'all') {
    list = list.filter((p) => p.dealType === dealType);
  }

  const category = String(query.category ?? '').trim();
  if (category && category !== 'all') {
    list = list.filter((p) => p.category === category);
  }

  const province = String(query.province ?? '').trim();
  if (province) {
    list = list.filter((p) => (p.province || 'آذربایجان شرقی').includes(province));
  }

  const city = String(query.city ?? '').trim();
  if (city && city !== 'all') {
    list = list.filter((p) => p.city === city);
  }

  const district = String(query.district ?? '').trim();
  if (district && district !== 'all') {
    list = list.filter((p) => p.district.includes(district));
  }

  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const minPrice = num(query.minPrice ?? query.min_price);
  const maxPrice = num(query.maxPrice ?? query.max_price);
  if (minPrice !== null) list = list.filter((p) => effectivePropertyPriceExpress(p) >= minPrice);
  if (maxPrice !== null) list = list.filter((p) => effectivePropertyPriceExpress(p) <= maxPrice);

  const minDeposit = num(query.minDeposit ?? query.min_deposit);
  const maxDeposit = num(query.maxDeposit ?? query.max_deposit);
  if (minDeposit !== null) list = list.filter((p) => p.deposit >= minDeposit);
  if (maxDeposit !== null) list = list.filter((p) => p.deposit <= maxDeposit);

  const minRent = num(query.minRent ?? query.min_rent);
  const maxRent = num(query.maxRent ?? query.max_rent);
  if (minRent !== null) list = list.filter((p) => p.monthlyRent >= minRent);
  if (maxRent !== null) list = list.filter((p) => p.monthlyRent <= maxRent);

  const minArea = num(query.minArea ?? query.min_area);
  const maxArea = num(query.maxArea ?? query.max_area);
  if (minArea !== null) list = list.filter((p) => (p.area ?? p.landArea ?? 0) >= minArea);
  if (maxArea !== null) list = list.filter((p) => (p.area ?? p.landArea ?? 0) <= maxArea);

  const bedrooms = num(query.bedrooms);
  if (bedrooms !== null) list = list.filter((p) => (p.bedrooms ?? 0) >= bedrooms);

  const minYear = num(query.minYear ?? query.min_year);
  const maxYear = num(query.maxYear ?? query.max_year);
  if (minYear !== null) list = list.filter((p) => !p.yearBuilt || p.yearBuilt >= minYear);
  if (maxYear !== null) list = list.filter((p) => !p.yearBuilt || p.yearBuilt <= maxYear);

  const docType = String(query.documentType ?? query.document_type ?? '').trim();
  if (docType) {
    list = list.filter((p) => (p.documentType || '').includes(docType));
  }

  const floorRaw = String(query.floor ?? '').trim();
  if (floorRaw) {
    const floorNum = Number(floorRaw);
    if (Number.isFinite(floorNum)) {
      list = list.filter((p) => p.floor === floorNum);
    }
  }

  if (query.habitableOnly === true || query.habitable_only === 'true') {
    list = list.filter((p) => p.habitable === true);
  }
  if (query.carAccessibleAlleyOnly === true || query.car_accessible_alley_only === 'true') {
    list = list.filter((p) => p.carAccessibleAlley === true);
  }

  const rawFacs = query.facilities;
  const facs = Array.isArray(rawFacs)
    ? rawFacs.map((x) => String(x).trim()).filter(Boolean)
    : typeof rawFacs === 'string' && rawFacs.trim()
      ? rawFacs.split(',').map((x) => x.trim()).filter(Boolean)
      : [];
  if (facs.length > 0) {
    list = list.filter((p) => facs.every((fac) => p.features.some((f) => f.includes(fac))));
  }

  // Spatial filter 1: Bounding Box (?bbox=west,south,east,north)
  const rawBbox = String(query.bbox ?? '').trim();
  if (rawBbox) {
    const parts = rawBbox.split(',').map((v) => Number(v.trim()));
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      const [west, south, east, north] = parts;
      list = list.filter((p) => {
        if (!p.locationSelected || typeof p.publicLatitude !== 'number' || typeof p.publicLongitude !== 'number') {
          return false;
        }
        return isPointInBbox({ lat: p.publicLatitude, lng: p.publicLongitude }, { south, west, north, east });
      });
    }
  }

  // Spatial filter 2: Radius around coordinates (?nearLat=..&nearLng=..&radiusKm=..)
  const nearLat = Number(query.nearLat ?? query.near_lat);
  const nearLng = Number(query.nearLng ?? query.near_lng);
  const radiusKm = Number(query.radiusKm ?? query.radius_km);
  if (isValidLatLng(nearLat, nearLng) && Number.isFinite(radiusKm) && radiusKm > 0) {
    const maxMeters = radiusKm * 1000;
    list = list.filter((p) => {
      if (!p.locationSelected || typeof p.publicLatitude !== 'number' || typeof p.publicLongitude !== 'number') {
        return false;
      }
      return haversineMeters({ lat: nearLat, lng: nearLng }, { lat: p.publicLatitude, lng: p.publicLongitude }) <= maxMeters;
    });
  }

  // Spatial filter 3: Drawn search polygon (?polygon=[[lat,lng],...])
  const rawPoly = query.polygon;
  if (rawPoly) {
    let parsedPoly: unknown = rawPoly;
    if (typeof rawPoly === 'string' && rawPoly.trim()) {
      try {
        parsedPoly = JSON.parse(rawPoly);
      } catch {
        parsedPoly = [];
      }
    }
    const polyPoints = sanitizePolygonPoints(parsedPoly);
    if (polyPoints.length >= 3) {
      list = list.filter((p) => {
        if (!p.locationSelected || typeof p.publicLatitude !== 'number' || typeof p.publicLongitude !== 'number') {
          return false;
        }
        return isPointInPolygon({ lat: p.publicLatitude, lng: p.publicLongitude }, polyPoints);
      });
    }
  }

  const sort = String(query.sort ?? 'newest').trim();
  if (sort === 'price_asc') {
    list.sort((a, b) => effectivePropertyPriceExpress(a) - effectivePropertyPriceExpress(b));
  } else if (sort === 'price_desc') {
    list.sort((a, b) => effectivePropertyPriceExpress(b) - effectivePropertyPriceExpress(a));
  } else {
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const page = Math.max(1, Number(query.page || 1) || 1);
  const pageSize = Math.max(1, Math.min(200, Number(query.pageSize ?? query.page_size ?? 9) || 9));
  const count = list.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: list.slice(start, start + pageSize),
    count,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export function computeExpressAvailableLocations(properties: StoredPropertyRecord[]) {
  const active = properties.filter((p) => !p.isDeleted && p.status === 'active');
  const cities = Array.from(new Set(active.map((p) => p.city).filter(Boolean)));
  const districtsByCity: Record<string, string[]> = {};
  for (const p of active) {
    if (!p.city) continue;
    if (!districtsByCity[p.city]) districtsByCity[p.city] = [];
    if (p.district && !districtsByCity[p.city].includes(p.district)) {
      districtsByCity[p.city].push(p.district);
    }
  }
  return { cities, districtsByCity };
}

export function computeExpressCategorySummaries(
  properties: StoredPropertyRecord[],
  prefixConfigs: Array<{
    prefix: string;
    category: string;
    title: string;
    isActive?: boolean;
    isDeleted?: boolean;
  }>,
) {
  const activeProps = properties.filter((p) => !p.isDeleted && p.status === 'active');
  const coreOrder = ['apartment', 'courtyard', 'shop', 'villa_garden', 'land', 'industrial'];
  const coreMeta: Record<string, { prefix: string; title: string; deals: ExpressDealType[] }> = {
    apartment: { prefix: 'APT', title: 'آپارتمان', deals: ['sale', 'sell', 'presale', 'pre_sell', 'mortgage', 'rent', 'partnership'] },
    courtyard: { prefix: 'HAY', title: 'حیاط', deals: ['sale', 'sell', 'mortgage', 'rent', 'partnership'] },
    shop: { prefix: 'MAG', title: 'مغازه', deals: ['sale', 'sell', 'mortgage', 'rent', 'partnership'] },
    villa_garden: { prefix: 'BAG', title: 'باغ و ویلا', deals: ['sale', 'sell', 'mortgage', 'rent', 'partnership'] },
    land: { prefix: 'ZAM', title: 'زمین و کلنگی', deals: ['sale', 'sell', 'partnership'] },
    industrial: { prefix: 'SOL', title: 'سوله و کارخانه', deals: ['sale', 'sell', 'partnership', 'rent'] },
  };

  const results: Array<{
    slug: string;
    routePath: string;
    prefix: string;
    title: string;
    subtitle: string;
    description: string;
    allowedDeals: ExpressDealType[];
    count: number;
  }> = [];
  const seen = new Set<string>();

  for (const slug of coreOrder) {
    const cfg = prefixConfigs.find((c) => !c.isDeleted && c.category === slug);
    const meta = coreMeta[slug];
    const title = cfg?.title || meta.title;
    const prefix = cfg?.prefix || meta.prefix;
    seen.add(slug);
    results.push({
      slug,
      routePath: `/properties/category/${slug}`,
      prefix,
      title,
      subtitle: `کدهای ${prefix}`,
      description: `فهرست فایل های فعال در دسته ${title}`,
      allowedDeals: meta.deals,
      count: activeProps.filter((p) => p.category === slug).length,
    });
  }

  for (const cfg of prefixConfigs) {
    if (cfg.isDeleted || cfg.isActive === false || seen.has(cfg.category)) continue;
    seen.add(cfg.category);
    results.push({
      slug: cfg.category,
      routePath: `/properties/category/${cfg.category}`,
      prefix: cfg.prefix,
      title: cfg.title,
      subtitle: `کدهای ${cfg.prefix}`,
      description: `فهرست فایل های فعال در دسته ${cfg.title}`,
      allowedDeals: ['sale', 'sell', 'presale', 'pre_sell', 'mortgage', 'rent', 'partnership'],
      count: activeProps.filter((p) => p.category === cfg.category).length,
    });
  }

  return results;
}

export function computeExpressFilterRanges(
  properties: StoredPropertyRecord[],
  dealType?: string,
  category?: string,
) {
  let items = properties.filter((p) => !p.isDeleted && p.status === 'active');
  if (dealType && dealType !== 'all') items = items.filter((p) => p.dealType === dealType);
  if (category && category !== 'all') items = items.filter((p) => p.category === category);

  const salePrices = items.map((p) => p.price).filter((v) => v > 0);
  const deposits = items.map((p) => p.deposit).filter((v) => v > 0);
  const rents = items.map((p) => p.monthlyRent).filter((v) => v > 0);
  const areas = items.map((p) => p.area ?? p.landArea ?? 0).filter((v) => v > 0);
  const years = items.map((p) => p.yearBuilt ?? 0).filter((v) => v > 1300);

  return {
    price: {
      min: salePrices.length ? Math.min(...salePrices) : 0,
      max: salePrices.length ? Math.max(...salePrices) : 0,
    },
    deposit: {
      min: deposits.length ? Math.min(...deposits) : 0,
      max: deposits.length ? Math.max(...deposits) : 0,
    },
    rent: {
      min: rents.length ? Math.min(...rents) : 0,
      max: rents.length ? Math.max(...rents) : 0,
    },
    area: {
      min: areas.length ? Math.min(...areas) : 0,
      max: areas.length ? Math.max(...areas) : 0,
    },
    year_built: {
      min: years.length ? Math.min(...years) : 1380,
      max: years.length ? Math.max(...years) : 1404,
    },
    count: items.length,
  };
}

export function buildExpressAdminOverview(params: {
  properties: StoredPropertyRecord[];
  requests: StoredCustomerRequest[];
  usersCount: number;
  startDate?: string;
  endDate?: string;
}) {
  const { properties: allProps, requests: allReqs, usersCount, startDate, endDate } = params;
  const startMs = startDate ? Date.parse(startDate) : NaN;
  const endMs = endDate ? Date.parse(endDate) + 86_399_999 : NaN;

  const inRange = (iso: string) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return !startDate && !endDate;
    if (Number.isFinite(startMs) && t < startMs) return false;
    if (Number.isFinite(endMs) && t > endMs) return false;
    return true;
  };

  const properties = allProps.filter((p) => !p.isDeleted && inRange(p.createdAt));
  const requests = allReqs.filter((r) => !r.isDeleted && inRange(r.createdAt));
  const total = properties.length;

  const categoryLabels: Record<string, string> = {
    apartment: 'آپارتمان',
    courtyard: 'حیاط',
    shop: 'مغازه',
    villa_garden: 'باغ و ویلا',
    land: 'زمین و کلنگی',
    industrial: 'سوله و کارخانه',
  };
  const dealLabels: Record<string, string> = {
    sale: 'فروش',
    sell: 'فروش',
    presale: 'پیش خرید',
    pre_sell: 'پیش فروش',
    mortgage: 'رهن کامل',
    rent: 'رهن و اجاره',
    partnership: 'مشارکت',
  };

  const categoryDistribution = Object.entries(categoryLabels).map(([slug, label]) => {
    const count = properties.filter((p) => p.category === slug).length;
    return { label, count, percentage: total > 0 ? Math.round((count / total) * 100) : 0 };
  });

  const dealDistribution = Object.entries(dealLabels)
    .map(([dealType, label]) => {
      const count = properties.filter((p) => p.dealType === dealType).length;
      return { dealType, label, count, percentage: total > 0 ? Math.round((count / total) * 100) : 0 };
    })
    .filter((d) => d.count > 0 || total === 0);

  const activeProperties = properties.filter((p) => p.status === 'active').length;
  return {
    totalProperties: total,
    activeProperties,
    inactiveProperties: Math.max(0, total - activeProperties),
    registeredUsersCount: usersCount,
    totalRequestsCount: requests.length,
    saleCount: properties.filter(
      (p) =>
        p.dealType === 'sale' ||
        p.dealType === 'sell' ||
        p.dealType === 'presale' ||
        p.dealType === 'pre_sell' ||
        p.dealType === 'partnership',
    ).length,
    rentMortgageCount: properties.filter((p) => p.dealType === 'rent' || p.dealType === 'mortgage').length,
    featuredCount: properties.filter((p) => p.isFeatured).length,
    soldCount: properties.filter((p) => p.status === 'sold').length,
    rentedCount: properties.filter((p) => p.status === 'rented').length,
    pendingDeletionCount: properties.filter((p) => p.status === 'pending_deletion').length,
    pendingRequestsCount: requests.filter(
      (r) => r.status === 'pending_review' || r.status === 'coordinating',
    ).length,
    totalViews: properties.reduce((acc, p) => acc + (p.viewsCount || 0), 0),
    isSampleData: false,
    startDate,
    endDate,
    monthlySeries: [
      {
        month: 'کل دوره',
        listings: total,
        views: properties.reduce((acc, p) => acc + (p.viewsCount || 0), 0),
      },
    ],
    dealDistribution,
    categoryDistribution,
  };
}

export function hashPayloadCanonical(payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload ?? {}))
    .digest('hex');
}

export function checkExpressIdempotency(
  records: StoredIdempotencyRecord[],
  scopeKey: string,
  idempotencyKey: string,
  payloadHash: string,
): { action: 'replay'; statusCode: number; responseBody: unknown } | { action: 'conflict' } | { action: 'execute' } {
  const cleanKey = idempotencyKey.trim();
  if (!cleanKey) return { action: 'execute' };
  const existing = records.find((r) => r.scopeKey === scopeKey && r.idempotencyKey === cleanKey);
  if (!existing) return { action: 'execute' };
  if (existing.requestHash !== payloadHash) {
    return { action: 'conflict' };
  }
  return {
    action: 'replay',
    statusCode: existing.statusCode,
    responseBody: existing.responseBody,
  };
}

export function storeExpressIdempotencyResult(
  records: StoredIdempotencyRecord[],
  record: StoredIdempotencyRecord,
): void {
  const cleanKey = record.idempotencyKey.trim();
  if (!cleanKey) return;
  const idx = records.findIndex(
    (r) => r.scopeKey === record.scopeKey && r.idempotencyKey === cleanKey,
  );
  if (idx >= 0) {
    records[idx] = record;
  } else {
    records.unshift(record);
  }
  if (records.length > 400) records.length = 400;
}

export function checkExpressVersionLock(
  currentVersion: number,
  expectedVersionRaw: unknown,
): { ok: true } | { ok: false; currentVersion: number; expectedVersion: number } {
  if (expectedVersionRaw === undefined || expectedVersionRaw === null || expectedVersionRaw === '') {
    return { ok: true };
  }
  const expected = Number(expectedVersionRaw);
  if (!Number.isFinite(expected) || expected < 1) {
    return { ok: true };
  }
  if (Math.floor(expected) !== Math.floor(currentVersion)) {
    return {
      ok: false,
      currentVersion,
      expectedVersion: Math.floor(expected),
    };
  }
  return { ok: true };
}
