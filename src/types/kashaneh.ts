export type DealType = 'sale' | 'sell' | 'presale' | 'pre_sell' | 'mortgage' | 'rent' | 'partnership';

export type PropertyPrefix = 'APT' | 'HAY' | 'MAG' | 'BAG' | 'ZAM' | 'SOL' | (string & {});

export type PropertyCategorySlug =
  | 'apartment'
  | 'courtyard'
  | 'shop'
  | 'villa_garden'
  | 'land'
  | 'industrial';

export type PropertyStatus =
  | 'active'
  | 'inactive'
  | 'sold'
  | 'rented'
  | 'pending_deletion'
  | 'archived';

export type UserRole = 'admin' | 'editor' | 'advisor' | 'user';

export type CustomerRequestStatus =
  | 'pending_review'
  | 'coordinating'
  | 'needs_info'
  | 'approved'
  | 'rejected'
  | 'converted';

export type PublishJobStatus =
  | 'queued'
  | 'sending'
  | 'success'
  | 'failed'
  | 'pending_delete'
  | 'deleted'
  | 'delete_failed';

export interface PropertyImage {
  id: string;
  url: string;
  alt: string;
  isPrimary: boolean;
  order?: number;
}

export interface AdvisorInfo {
  id: string;
  name: string;
  title: string;
  phone: string;
  email: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface ConfidentialSecondaryMarker {
  id: string;
  title: string;
  category?: string;
  note?: string;
  lat: number;
  lng: number;
}

export interface PropertyConfidentialInfo {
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
  parcelPolygon?: LatLngPoint[];
  secondaryMarkers?: ConfidentialSecondaryMarker[];
  geoMetadata?: GeoReverseResult | Record<string, unknown>;
  mapUpdatedAt?: string | null;
  internalNotes: string;
  negotiationHistory: Array<{
    id: string;
    date: string;
    summary: string;
    by: string;
  }>;
}

export interface Property {
  id: string;
  code: string;
  prefix: PropertyPrefix;
  slug: string;
  title: string;
  dealType: DealType;
  category: PropertyCategorySlug;
  status: PropertyStatus;
  version?: number;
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
  province?: string;
  district: string;
  publicLocationLabel: string;
  locationSelected?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
  publicZoneRadiusMeters?: number;
  publicZonePolygon?: LatLngPoint[];
  boundaryPolygon?: LatLngPoint[];
  coordinates?: {
    lat: number;
    lng: number;
  };
  description: string;
  features: string[];
  images: PropertyImage[];
  videoUrl?: string;
  videoTitle?: string;
  advisor: AdvisorInfo;
  assigneeName?: string;
  confidential: PropertyConfidentialInfo;
  isFeatured: boolean;
  viewsCount: number;
  registrationDate?: string;
  expiresAt?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  schemaType?: string;
  noIndex?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyLocationPublic {
  propertyId: string;
  locationSelected: boolean;
  publicLatitude: number | null;
  publicLongitude: number | null;
  publicZoneRadiusMeters?: number;
  publicZonePolygon?: LatLngPoint[];
  isApproximate: boolean;
}

export interface PropertyLocationAdmin {
  propertyId: string;
  locationSelected: boolean;
  latitude: number | null;
  longitude: number | null;
  publicLatitude: number | null;
  publicLongitude: number | null;
  updatedAt?: string | null;
}

export type GeocodingProviderKey = 'nominatim' | 'photon' | 'custom';
export type RoutingProviderKey = 'osrm' | 'custom' | 'none';

export interface MapStyleCapabilities {
  supports3dBuildings: boolean;
  supportsStreetLabels: boolean;
  supportsPlaceLabels: boolean;
  layerCount: number;
  sourceCount: number;
}

export interface MapStyleItem {
  id: string;
  name: string;
  description: string;
  styleUrl: string;
  isBuiltIn: boolean;
  isOpenFreeMap: boolean;
  isActive: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  lastTestedAt: string | null;
  testStatus: 'not_tested' | 'ok' | 'error';
  testError: string;
  capabilities: MapStyleCapabilities;
  updatedAt: string;
}

export interface PublicMapConfig {
  engine: 'openfreemap-maplibre' | string;
  activeStyleId: string;
  defaultStyleId?: string;
  activeStyleUrl: string;
  activeStyleName?: string;
  styles: MapStyleItem[];
  defaultCenter: LatLngPoint;
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  defaultPitch: number;
  defaultBearing: number;
  allowRotation: boolean;
  allowPitch: boolean;
  showLabels: boolean;
  showStreetNames: boolean;
  showPlaceNames: boolean;
  show3dBuildings: boolean;
  showMarkers: boolean;
  showControls: boolean;
  showZoomControl: boolean;
  showCompassControl: boolean;
  showFullscreenControl: boolean;
  showScaleControl: boolean;
  enableGeolocation: boolean;
  enableRouting: boolean;
  enableMeasurement: boolean;
  enablePolygonDraw: boolean;
  enableBoundaryOverlay: boolean;
  mobileDefaultZoom: number;
  mobileCompactControls: boolean;
  mobileShowTools: boolean;
  updatedAt?: string;
}

export interface AdminMapSettings {
  engine?: 'openfreemap-maplibre' | string;
  activeStyleId: string;
  defaultStyleId?: string;
  activeStyleUrl?: string;
  activeStyleName?: string;
  styles: MapStyleItem[];
  defaultCenter: LatLngPoint;
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  defaultPitch: number;
  defaultBearing: number;
  allowRotation: boolean;
  allowPitch: boolean;
  showLabels: boolean;
  showStreetNames: boolean;
  showPlaceNames: boolean;
  show3dBuildings: boolean;
  showMarkers: boolean;
  showControls: boolean;
  showZoomControl: boolean;
  showCompassControl: boolean;
  showFullscreenControl: boolean;
  showScaleControl: boolean;
  enableGeolocation: boolean;
  enableRouting: boolean;
  enableMeasurement: boolean;
  enablePolygonDraw: boolean;
  enableBoundaryOverlay: boolean;
  mobileDefaultZoom: number;
  mobileCompactControls: boolean;
  mobileShowTools: boolean;
  geocodingProvider: GeocodingProviderKey;
  customGeocodingUrl: string;
  routingProvider: RoutingProviderKey;
  customRoutingUrl: string;
  updatedAt: string;
}

export interface MapStyleTestResult {
  ok: boolean;
  styleId: string | null;
  styleUrl: string;
  statusCode: number | null;
  error: string;
  capabilities: MapStyleCapabilities;
  testedAt: string;
}

export interface GeoSearchResult {
  title: string;
  address: string;
  neighbourhood: string;
  city: string;
  state: string;
  country: string;
  category: string;
  type: string;
  provider: string;
  lat: number;
  lng: number;
}

export interface GeoReverseResult {
  formattedAddress: string;
  country: string;
  state: string;
  county: string;
  city: string;
  municipalityZone: string;
  neighbourhood: string;
  mainStreet: string;
  secondaryStreet: string;
  alley: string;
  houseNumber: string;
  postalCode: string;
  placeName: string;
  routeName: string;
  routeType?: string;
  district?: string;
  village?: string;
  place?: string;
  provider: string;
  lat: number;
  lng: number;
}

export interface GeoDivisionItem {
  id: string;
  name: string;
  parentId?: string;
  lat?: number;
  lng?: number;
}

export interface GeoGeocodeResult {
  province: string;
  city: string;
  neighbourhood: string;
  address: string;
  lat: number;
  lng: number;
  coordinates: { lat: number; lng: number };
}

export interface MapServiceStatus {
  engine: string;
  activeStyleId: string;
  activeStyleName: string;
  styleReachable: boolean;
  styleError: string;
  geocodingProvider: GeocodingProviderKey | string;
  geocodingReachable: boolean;
  routingProvider: RoutingProviderKey | string;
  routingReachable: boolean;
  message: string;
}

export interface MapRouteResult {
  available: boolean;
  provider: string;
  distanceMeters: number;
  distanceLabel: string;
  durationSeconds: number;
  geometry: {
    type: 'LineString' | string;
    coordinates: [number, number][];
  };
}

export interface MapMeasureResult {
  mode: 'distance' | 'area';
  pointsCount: number;
  distanceMeters?: number;
  distanceLabel?: string;
  perimeterMeters?: number;
  perimeterLabel?: string;
  areaSquareMeters?: number;
  areaLabel?: string;
  centroid?: LatLngPoint | null;
}

export interface SavedLocationItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description: string;
  category?: string;
  address?: string;
  postalCode?: string;
  polygon?: LatLngPoint[];
  createdByUsername: string;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyFilters {
  q?: string;
  code?: string;
  dealType?: DealType | 'all';
  category?: PropertyCategorySlug | 'all';
  province?: string;
  city?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  minDeposit?: number;
  maxDeposit?: number;
  minRent?: number;
  maxRent?: number;
  minArea?: number;
  maxArea?: number;
  bedrooms?: number;
  minYear?: number;
  maxYear?: number;
  documentType?: string;
  floor?: string;
  habitableOnly?: boolean;
  carAccessibleAlleyOnly?: boolean;
  facilities?: string[];
  onlyWithPhotos?: boolean;
  onlySpecial?: boolean;
  bbox?: string;
  nearLat?: number;
  nearLng?: number;
  radiusKm?: number;
  polygon?: LatLngPoint[];
  sort?: 'newest' | 'price_asc' | 'price_desc';
  page?: number;
  pageSize?: number;
  includeAllStatuses?: boolean;
  status?: PropertyStatus | 'all';
}

export interface PaginatedResponse<T> {
  results: T[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface LocationItem {
  slug: string;
  name: string;
  city: string;
  province: string;
  description: string;
  propertyCount: number;
  imageUrl: string;
  imageConfig?: ManagedImageConfig;
  isActive?: boolean;
  order?: number;
  districts?: string[];
  linkQuery?: string;
}

export interface ManagedImageConfig {
  url: string;
  width?: number | null;
  height?: number | null;
  objectFit?: 'cover' | 'contain' | 'fill';
  objectPosition?: string;
  cropX?: number;
  cropY?: number;
  zoom?: number;
  aspectRatio?: string;
  alt?: string;
}

export interface ActiveAreasConfig {
  sectionTitle: string;
  sectionSubtitle: string;
  displayCount: number;
  cardLayout: 'grid-4' | 'grid-3' | 'grid-2';
  defaultImageUrl: string;
  items: LocationItem[];
  updatedAt?: string;
}

export interface RegisteredCustomerItem {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email: string;
  isPhoneVerified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface RegisteredCustomerSummary {
  total: number;
  verifiedCount: number;
  unverifiedCount: number;
  activeCount: number;
  inactiveCount: number;
}

export interface CategoryInfo {
  slug: PropertyCategorySlug;
  routePath: string;
  prefix: PropertyPrefix;
  title: string;
  subtitle: string;
  description: string;
  allowedDeals: DealType[];
  count: number;
}

export interface TestimonialItem {
  id: string;
  authorName: string;
  roleOrDistrict: string;
  dealSummary: string;
  quote: string;
  approved: boolean;
  isPlaceholder?: boolean;
}

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  imageUrl: string;
  propertyCode?: string;
}

export interface HomepageConfig {
  heroSlides: HeroSlide[];
  heroBadgeText: string;
  featuredTitle: string;
  featuredSubtitle: string;
  latestTitle: string;
  featuredPropertyIds: string[];
  latestPropertyIds: string[];
  sectionsLayout?: string[];
  featuredCount?: number;
  regularProperties?: Property[];
  featuredProperties?: Property[];
  latestProperties?: Property[];
  aboutHeading: string;
  aboutSummary: string;
  aboutHistoryText: string;
  aboutOwnerLabel: string;
  aboutOfficeLabel: string;
  footerTagline: string;
  footerLegalNote: string;
  testimonials: TestimonialItem[];
  stats: Array<{
    label: string;
    value: string;
    note: string;
    isSample?: boolean;
  }>;
}

export interface PropertyTypePrefixConfig {
  id: string;
  prefix: PropertyPrefix;
  category: PropertyCategorySlug | string;
  title: string;
  digitsCount: number;
  nextSequence: number;
  separator?: string;
  pattern?: string;
  suffix?: string;
  includeYear?: boolean;
  description?: string;
  templateId?: string | null;
  sampleCode?: string;
  usageCount?: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CodingLinkedProperty {
  id: string;
  code: string;
  title: string;
  status: string;
  category: string;
}

export interface CodingDependencyInfo {
  id: string;
  prefix: string;
  categorySlug: string;
  title: string;
  isActive: boolean;
  totalPropertiesCount: number;
  activePropertiesCount: number;
  registryCount: number;
  hasDependencies: boolean;
  canDeleteDirectly: boolean;
  linkedProperties: CodingLinkedProperty[];
}

export interface CodingTemplate {
  id: string;
  key: string;
  name: string;
  description: string;
  prefixSuggestion: string;
  categorySlug: string;
  titleSuggestion: string;
  separator: string;
  pattern: string;
  digitsCount: number;
  startSequence: number;
  suffix: string;
  includeYear: boolean;
  isSystemDefault: boolean;
  isActive: boolean;
  sampleCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface NextPropertyCodePreview {
  id?: string;
  prefix: string;
  categorySlug: string;
  title?: string;
  digitsCount?: number;
  nextSequence: number;
  separator?: string;
  pattern?: string;
  suffix?: string;
  includeYear?: boolean;
  isActive?: boolean;
  code: string;
  configured: boolean;
}

export interface CodeHistoryEntry {
  id: string;
  code: string;
  prefix: PropertyPrefix;
  sequenceNumber?: number;
  propertyId?: string;
  propertyTitle: string;
  createdAt: string;
  createdBy: string;
}

export interface ConfidentialAccessLog {
  id: string;
  timestamp: string;
  actor: string;
  propertyCode: string;
  action: string;
}

export const ADMIN_PERMISSION_KEYS = [
  'overview',
  'properties',
  'saved_locations',
  'map_settings',
  'confidential',
  'coding',
  'reports',
  'content',
  'messages',
  'visibility',
  'ad_templates',
  'bots',
  'chatbot',
  'requests',
  'user_logins',
  'panel_layout',
  'settings',
  'data_purge',
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_KEYS)[number];

export const ADMIN_CRUD_ACTIONS = ['view', 'create', 'edit', 'delete'] as const;
export type AdminCrudAction = (typeof ADMIN_CRUD_ACTIONS)[number];

export const ADMIN_ACTION_KEYS = [
  'publish_bot',
  'export_reports',
  'batch_media_delete',
  'manage_seo',
  'manage_proxies',
  'republish_messages',
  'assign_roles',
  'view_audit_logs',
  'permanent_purge_data',
] as const;
export type AdminStandaloneActionKey = (typeof ADMIN_ACTION_KEYS)[number];

export const ADMIN_ACTION_LABELS: Record<AdminStandaloneActionKey, string> = {
  publish_bot: 'انتشار مستقیم در تلگرام و روبیکا',
  export_reports: 'خروجی و دانلود گزارش های مدیریتی',
  batch_media_delete: 'حذف گروهی فایل های آرشیو رسانه',
  manage_seo: 'تغییر تنظیمات سئو و نقشه سایت',
  manage_proxies: 'مدیریت پروکسی و ارتباطات خارجی',
  republish_messages: 'بازانتشار اطلاعیه برای همه کاربران',
  assign_roles: 'مشاهده و مدیریت نقش های سفارشی',
  view_audit_logs: 'مشاهده گزارش تغییرات نقش ها',
  permanent_purge_data: 'پاک کردن دائمی اطلاعات از پایگاه داده',
};

export interface CrudGrantMap {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface GranularPermissionsPayload {
  crud?: Partial<Record<string, Partial<CrudGrantMap>>>;
  actions?: Partial<Record<AdminStandaloneActionKey, boolean>>;
  subsections?: Record<string, Record<string, boolean>>;
}

export interface CustomAdminRole {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: AdminPermissionKey[];
  crudPermissions: Record<string, CrudGrantMap>;
  actionPermissions: Record<AdminStandaloneActionKey, boolean>;
  subsectionPermissions: Record<string, Record<string, boolean>>;
  isSystemDefault: boolean;
  isActive: boolean;
  membersCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleAuditLogItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
}

export interface PanelLayoutGroup {
  id: string;
  title: string;
  collapsed?: boolean;
}

export interface AdminPanelPreferences {
  adminId?: string;
  pinnedDrawers: string[];
  layoutConfig: {
    order: string[];
    hiddenSections: string[];
    groups: PanelLayoutGroup[];
    drawerGroups: Record<string, string>;
    panelBackgroundColor?: string;
  };
  updatedAt?: string;
}

export interface AdminPermissionDefinition {
  key: AdminPermissionKey;
  label: string;
  description: string;
  group: string;
}

export const ADMIN_PERMISSION_DEFINITIONS: AdminPermissionDefinition[] = [
  {
    key: 'overview',
    label: 'داشبورد و نمای کلی',
    description: 'مشاهده خلاصه آمار پنل مدیریت و گزارش وضعیت کلی سامانه',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'properties',
    label: 'مدیریت املاک و فایل ها',
    description: 'ایجاد، ویرایش، انتشار و مدیریت وضعیت فایل های ملکی',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'saved_locations',
    label: 'مکان های ذخیره شده روی نقشه',
    description: 'ثبت، ویرایش و حذف مکان های پرکاربرد برای موقعیت یابی املاک',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'map_settings',
    label: 'مدیریت و تنظیمات نقشه',
    description: 'تنظیم استایل های OpenFreeMap، نمای سه بعدی، ابزارهای مکانی و سرویس دهنده های نقشه',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'confidential',
    label: 'اطلاعات محرمانه مالکان',
    description: 'مشاهده و ثبت شماره تماس مالک، آدرس دقیق و یادداشت های محرمانه',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'coding',
    label: 'انواع ملک و کدگذاری',
    description: 'مدیریت پیشوندها، توالی کدگذاری خودکار و قیمت گذاری پایه',
    group: 'املاک و عملیات پایه',
  },
  {
    key: 'requests',
    label: 'ثبت و بررسی درخواست مشتری',
    description: 'مشاهده درخواست های ثبت آگهی کاربران، تغییر وضعیت و تبدیل به ملک',
    group: 'کاربران و گزارش ها',
  },
  {
    key: 'reports',
    label: 'آمار و گزارش های سامانه',
    description: 'مشاهده نمودارها، گزارش بازدیدها و تحلیل وضعیت فایل ها',
    group: 'کاربران و گزارش ها',
  },
  {
    key: 'user_logins',
    label: 'گزارش ورود کاربران',
    description: 'پایش تاریخچه ورود و ثبت نام کاربران سایت',
    group: 'کاربران و گزارش ها',
  },
  {
    key: 'content',
    label: 'محتوای سایت، درباره ما و رسانه ها',
    description: 'ویرایش صفحه اصلی، درباره ما و تماس با ما، سئو و کتابخانه رسانه',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'messages',
    label: 'مدیریت پیام ها، اطلاعیه ها و آموزش ها',
    description: 'ایجاد، زمان بندی، انتشار نسخه جدید و مدیریت اطلاعیه های سایت و پنل',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'visibility',
    label: 'مدیریت نمایش و پنهان کردن بخش ها',
    description: 'کنترل نمایش دسکتاپ و موبایل منوها، کارت ها و بخش های سایت و پنل',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'ad_templates',
    label: 'مدیریت آگهی ها و قالب های انتشار',
    description: 'ساخت، ویرایش، ترتیب بندی فیلدها، پیش نمایش زنده و مدیریت قالب های رسمی آگهی',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'bots',
    label: 'ربات های تلگرام و روبیکا',
    description: 'تنظیم و بررسی وضعیت ربات ها و انتشار آگهی در پیام رسان ها',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'chatbot',
    label: 'چت بات هوش مصنوعی',
    description: 'پیکربندی کلید، مدل، پرامپت، سوالات پیشنهادی و گزارش های چت بات',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'panel_layout',
    label: 'مدیریت چیدمان و شخصی سازی پنل',
    description: 'سنجاق کردن، تغییر ترتیب، گروه بندی و مخفی سازی شخصی بخش های مجاز در سایدبار',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'settings',
    label: 'تنظیمات عمومی، لینک شبکه ها و لاگ ها',
    description: 'ویرایش اطلاعات دفتر، شبکه های اجتماعی فوتر، کمیسیون، اپلیکیشن و لاگ سیستم',
    group: 'محتوا، ربات ها و تنظیمات',
  },
  {
    key: 'data_purge',
    label: 'مدیریت پاک سازی اطلاعات',
    description: 'انتقال به سطل بازیافت، بازیابی داده های حذف شده، پاک سازی دائمی و مشاهده گزارش عملیات',
    group: 'ابزارهای تکمیلی پنل مدیریت',
  },
];

export interface UserAccount {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username?: string;
  email?: string;
  phone: string;
  role: UserRole;
  isPrimaryAdmin?: boolean;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: AdminPermissionKey[];
  crudPermissions?: Record<string, CrudGrantMap>;
  actionPermissions?: Record<AdminStandaloneActionKey, boolean>;
  subsectionPermissions?: Record<string, Record<string, boolean>>;
  granularPermissions?: GranularPermissionsPayload;
  isActive: boolean;
  joinedAt: string;
  lastLoginAt: string;
}

export interface AuthSession {
  access: string;
  refresh: string;
  user: UserAccount;
}

export interface MediaLinkedProperty {
  id: string;
  code: string;
  title: string;
  category: string;
  dealType: string;
  status: string;
}

export interface MediaDependencyInfo {
  id: string;
  title: string;
  url: string;
  linkedProperties: MediaLinkedProperty[];
  cmsUsages: string[];
  usageCount: number;
  activeCount: number;
  hasBlockingDependencies: boolean;
}

export interface MediaBatchActionResult {
  action: 'delete' | 'update_alt' | 'link_property';
  updatedCount?: number;
  deletedCount?: number;
  deletedIds?: string[];
  unlinkedUrls?: string[];
  blocking?: Array<{ id: string; title: string; activeCount: number; cmsUsages: string[] }>;
}

export interface MediaAsset {
  id: string;
  title: string;
  url: string;
  alt: string;
  propertyCode?: string;
  mediaType?: 'image' | 'video';
  fileType: 'image/jpeg' | 'image/webp' | 'image/png' | 'video/mp4' | 'video/webm' | string;
  dimensions: string;
  sizeLabel: string;
  sizeBytes?: number;
  contentHash?: string;
  scope?: 'library' | 'property' | 'cms' | 'brand_logo' | 'favicon' | 'request';
  isPrimary?: boolean;
  sortOrder?: number;
  linkedProperties?: MediaLinkedProperty[];
  cmsUsages?: string[];
  usageCount?: number;
  uploadedAt: string;
}

export type BotPlatform = 'telegram' | 'rubika' | 'telegram_supplemental';
export type TelethonAuthMode = 'bot_token' | 'user_session';
export type TelethonProxyMode = 'central' | 'mtproto_first' | 'direct';

export interface BotCommandConfig {
  id: string;
  command: string;
  description: string;
  enabled: boolean;
}

export interface TelethonChannelConfig {
  runtimeEngine: 'telethon_mtproto' | string;
  authMode: TelethonAuthMode;
  proxyMode: TelethonProxyMode;
  credentialSource: 'panel' | 'env' | 'none' | string;
  credentialsReady: boolean;
  hasApiId: boolean;
  apiIdMasked: string;
  hasApiHash: boolean;
  apiHashMasked: string;
  hasBotToken: boolean;
  botTokenMasked: string;
  hasSessionString: boolean;
  sessionStringMasked: string;
  hasPhoneNumber: boolean;
  phoneNumberMasked: string;
  sessionName: string;
  deviceModel: string;
  systemVersion: string;
  appVersion: string;
  useLargeMediaUpload: boolean;
  autoReconnect: boolean;
  floodSleepThreshold: number;
  lastDcId: number | null;
}

export interface TelethonWritePayload {
  authMode?: TelethonAuthMode;
  proxyMode?: TelethonProxyMode;
  apiId?: string;
  apiHash?: string;
  botToken?: string;
  sessionString?: string;
  phoneNumber?: string;
  sessionName?: string;
  deviceModel?: string;
  systemVersion?: string;
  appVersion?: string;
  useLargeMediaUpload?: boolean;
  autoReconnect?: boolean;
  floodSleepThreshold?: number;
  clearAllCredentials?: boolean;
  clearBotToken?: boolean;
  clearSessionString?: boolean;
  clearPhoneNumber?: boolean;
}

export type BotConnectedChannelStatus = 'connected' | 'missing_permissions' | 'removed' | 'error';

export interface BotConnectedChannel {
  chatId: string;
  title: string;
  username: string;
  status: BotConnectedChannelStatus;
  permissions: {
    canPostMessages?: boolean;
    canEditMessages?: boolean;
    canDeleteMessages?: boolean;
    canManageChat?: boolean;
  };
  lastVerifiedAt: string;
  addedVia: 'bot_invite' | 'bot_command' | 'manual';
  error?: string;
}

export interface BotAddToChannelGuide {
  enabled: boolean;
  supportsDirectDeepLink: boolean;
  deepLinkUrl: string;
  botUsername: string;
  requiredPermissions: string[];
  instructions: string[];
}

export interface SocialChannelConfig {
  id: string;
  platform: BotPlatform;
  name: string;
  enabled: boolean;
  envEnabled?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected' | 'error' | 'pending_config';
  statusReason?: string;
  tokenConfigured?: boolean;
  hasToken?: boolean;
  tokenMasked?: string;
  credentialSource?: 'panel' | 'env' | 'none' | string;
  envTokenConfigured?: boolean;
  allowedAdminIds?: string[];
  pollingActive?: boolean;
  botUsername?: string;
  lastHeartbeatAt?: string | null;
  lastSuccessfulApiAt?: string | null;
  lastMessageReceivedAt?: string | null;
  lastMessageRepliedAt?: string | null;
  lastErrorAt?: string | null;
  lastErrorMessage?: string;
  destination: string;
  secondaryDestination?: string;
  autoShareFeatured: boolean;
  notifyOnPriceChange: boolean;
  includePriceInCaption: boolean;
  addToChannelEnabled?: boolean;
  connectedChannels?: BotConnectedChannel[];
  addToChannelGuide?: BotAddToChannelGuide | null;
  commands: BotCommandConfig[];
  lastPublishedAt: string;
  status: 'active' | 'paused' | 'error';
  lastReport: string;
  capabilities?: {
    platform: BotPlatform;
    libraryName: string;
    supportsPublish: boolean;
    supportsEdit: boolean;
    supportsRemoteDelete: boolean;
    supportsReadOnlyCommands: boolean;
  };
  telethon?: TelethonChannelConfig | null;
}

export interface BotConnectionCheckResult {
  platform: BotPlatform;
  apiReachable: boolean;
  listenerActive: boolean;
  connectionStatus: SocialChannelConfig['connectionStatus'];
  statusReason: string;
  botUsername?: string;
  webhookUrl?: string;
  error?: string;
  checkedAt: string;
  bot?: SocialChannelConfig;
}

export interface PublicationHistoryItem {
  id: string;
  propertyId: string;
  platform: BotPlatform;
  propertyCode: string;
  propertyTitle: string;
  destination: string;
  status: PublishJobStatus;
  message: string;
  timestamp: string;
}

export interface CustomerAdRequest {
  id: string;
  trackingCode: string;
  isSampleTracking: boolean;
  userId: string;
  requesterName: string;
  requesterPhone: string;
  category: PropertyCategorySlug;
  dealType: DealType;
  province: string;
  city: string;
  district?: string;
  area?: number;
  proposedPrice?: number;
  proposedPricePerMeter?: number;
  deposit?: number;
  monthlyRent?: number;
  yearBuilt?: number;
  documentType?: string;
  features: string[];
  additionalDescription?: string;
  exactAddress: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  images: Array<{
    id: string;
    name: string;
    previewUrl: string;
  }>;
  video?: {
    name: string;
    previewUrl?: string;
  };
  status: CustomerRequestStatus;
  statusReasonOrNote?: string;
  internalNotes?: string;
  convertedPropertyId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommissionConfig {
  salePercentRate: number;
  rentMonthFactor: number;
  taxPercent: number;
  configurableNote: string;
}

export interface SeoSettings {
  siteTitleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultKeywords?: string[];
  ogSiteName: string;
  defaultOgTitle?: string;
  defaultOgDescription?: string;
  ogDefaultImage: string;
  propertyTitlePattern?: string;
  propertyDescriptionPattern?: string;
  defaultSchemaType?: string;
  enableSchemaMarkup: boolean;
  enableCanonicalUrls: boolean;
  autoGenerateSitemap: boolean;
  robotsTxt: string;
  googleSiteVerification?: string;
  lastSitemapGeneratedAt: string;
  indexedUrlsCount: number;
  effectivePublicSiteUrl?: string;
}

export interface SeoAnalysisCheck {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  max_points: number;
  suggestion: string;
}

export interface SeoDuplicateIssue {
  field: string;
  code: string;
  matchTitle: string;
  message: string;
}

export interface SeoAnalysisResult {
  score: number;
  grade: 'excellent' | 'good' | 'needs_work' | string;
  titleLength: number;
  descriptionLength: number;
  wordCount: number;
  keywordCount: number;
  primaryKeywordDensity: number;
  imagesTotal: number;
  imagesWithAlt: number;
  duplicateIssues: SeoDuplicateIssue[];
  checks: SeoAnalysisCheck[];
  canonicalEffective: string;
}

export interface SeoSuggestionResult {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  slug: string;
  ogTitle: string;
  ogDescription: string;
  schemaType: string;
}

export interface SystemLog {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error';
  module:
    | 'auth'
    | 'properties'
    | 'confidential'
    | 'coding'
    | 'homepage'
    | 'communications'
    | 'requests'
    | 'settings';
  actor: string;
  action: string;
  details: string;
}

export interface AdminSecuritySession {
  id: string;
  adminName: string;
  username: string;
  deviceLabel: string;
  ipMasked: string;
  status: 'active' | 'expired';
  lastActiveAt: string;
  eventNote: string;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  brandLogoUrl?: string;
  faviconUrl?: string;
  publicSiteUrl?: string;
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
  commissionConfig: CommissionConfig;
  maintenanceMode: boolean;
  itemsPerPage: number;
}

export interface AdminOverviewStats {
  totalProperties: number;
  activeProperties: number;
  inactiveProperties: number;
  registeredUsersCount: number;
  totalRequestsCount: number;
  saleCount: number;
  rentMortgageCount: number;
  featuredCount: number;
  soldCount: number;
  rentedCount: number;
  pendingDeletionCount: number;
  pendingRequestsCount: number;
  totalViews: number;
  isSampleData: boolean;
  startDate?: string;
  endDate?: string;
  monthlySeries: Array<{
    month: string;
    listings: number;
    views: number;
  }>;
  dealDistribution?: Array<{
    label: string;
    dealType: DealType;
    count: number;
    percentage: number;
  }>;
  categoryDistribution: Array<{
    label: string;
    count: number;
    percentage: number;
  }>;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export type AndroidAppTrackAction = 'modal_open' | 'direct_download' | 'bazaar_redirect';

export interface AndroidAppDownloadMethod {
  enabled: boolean;
  available: boolean;
  url: string;
  redirectPath: string;
  statusLabel: string;
}

export interface AndroidAppDownloadStats {
  modalOpenCount: number;
  directDownloadClicks: number;
  bazaarRedirectClicks: number;
}

export interface AndroidAppDownloadConfig {
  appTitle: string;
  versionName: string;
  versionCode: number;
  releaseNotes: string;
  fileSizeLabel: string;
  sha256Checksum: string;
  direct: AndroidAppDownloadMethod;
  bazaar: AndroidAppDownloadMethod;
  stats: AndroidAppDownloadStats;
  updatedAt?: string;
}

export interface AndroidAppUpdatePayload {
  appTitle?: string;
  versionName?: string;
  versionCode?: number;
  releaseNotes?: string;
  fileSizeLabel?: string;
  sha256Checksum?: string;
  directDownloadEnabled?: boolean;
  apkDownloadUrl?: string;
  bazaarDownloadEnabled?: boolean;
  bazaarUrl?: string;
}

export type ChatbotProvider = 'openai' | 'openrouter' | 'gemini' | 'custom';
export type ChatbotConnectionStatus = 'not_tested' | 'connected' | 'error';

export interface ChatbotMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelName?: string;
  tokensUsed?: number;
  adDraft?: ChatbotAdDraft | null;
  createdAt: string;
}

export interface ChatbotConversationItem {
  id: string;
  title: string;
  lastMessageAt: string;
  createdAt: string;
  messages?: ChatbotMessageItem[];
}

export interface ChatbotPublicConfig {
  enabled: boolean;
  isConfigured: boolean;
  available: boolean;
  provider: ChatbotProvider | string;
  modelName: string;
  welcomeMessage: string;
  maxTokens: number;
  rateLimitPerMinute: number;
  rateLimitPerDay: number;
}

export type ChatbotAdEmojiLevel = 'none' | 'balanced' | 'high';
export type ChatbotAdParagraphStyle = 'compact' | 'balanced' | 'spacious';
export type ChatbotAdToneStyle = 'formal' | 'persuasive' | 'luxury';

export interface ChatbotAdminSettings {
  enabled: boolean;
  provider: ChatbotProvider;
  apiBaseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  modelName: string;
  maxTokens: number;
  rateLimitPerMinute: number;
  rateLimitPerDay: number;
  welcomeMessage: string;
  systemPrompt: string;
  adPromptMaster: string;
  divarPromptMaster: string;
  adPromptEmojiLevel: ChatbotAdEmojiLevel;
  adPromptParagraphStyle: ChatbotAdParagraphStyle;
  adPromptToneStyle: ChatbotAdToneStyle;
  adPromptStructure: string[];
  lastConnectionStatus: ChatbotConnectionStatus;
  lastTestedAt?: string | null;
  lastErrorMessage?: string;
  updatedAt?: string | null;
}

export interface ChatbotAdminUpdatePayload {
  enabled?: boolean;
  provider?: ChatbotProvider;
  apiBaseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  modelName?: string;
  maxTokens?: number;
  rateLimitPerMinute?: number;
  rateLimitPerDay?: number;
  welcomeMessage?: string;
  systemPrompt?: string;
  adPromptMaster?: string;
  divarPromptMaster?: string;
  adPromptEmojiLevel?: ChatbotAdEmojiLevel;
  adPromptParagraphStyle?: ChatbotAdParagraphStyle;
  adPromptToneStyle?: ChatbotAdToneStyle;
  adPromptStructure?: string[];
}

export interface AdPolishResult {
  polishedText: string;
  usedAiModel: boolean;
  mode: 'llm' | 'structured_fallback';
  notice: string;
  targetPlatform?: 'standard' | 'divar';
}

export interface ChatbotTestResult {
  ok: boolean;
  status: ChatbotConnectionStatus;
  latencyMs?: number;
  tokensUsed?: number;
  sampleReply?: string;
  error?: string;
  testedAt?: string;
}

export interface ChatbotUsageLogItem {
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

export interface ChatbotSuggestedQuestion {
  id: string;
  questionText: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatbotLogsResponse {
  summary: {
    totalChatRequests: number;
    successfulChatRequests: number;
    failedEvents: number;
  };
  results: ChatbotUsageLogItem[];
}

export interface UserLoginEvent {
  id: string;
  userId?: string;
  userName: string;
  phone: string;
  role: UserRole | string;
  eventType: 'login' | 'register' | 'logout' | 'failed_login' | string;
  status: 'success' | 'failed' | string;
  methodLabel: string;
  ipMasked: string;
  deviceLabel: string;
  createdAt: string;
}

export interface UserLoginEventSummary {
  totalEvents: number;
  successfulLogins: number;
  uniqueUsers: number;
  todayEvents: number;
}

export interface AboutServiceCard {
  id: string;
  title: string;
  description: string;
  icon: 'building' | 'shield' | 'award' | 'users' | 'phone' | 'map' | 'check' | string;
}

export interface AboutContactConfig {
  aboutHeroBadge: string;
  aboutHeroTitle: string;
  aboutHeroSubtitle: string;
  aboutStoryTitle: string;
  aboutStoryParagraphs: string[];
  aboutOfficeImageUrl: string;
  aboutOfficeImageLabel: string;
  aboutOfficeImageConfig?: ManagedImageConfig;
  aboutManagementTitle: string;
  aboutOwnerRoleTitle: string;
  aboutOwnerName: string;
  aboutOwnerImageUrl: string;
  aboutOwnerImageConfig?: ManagedImageConfig;
  aboutOwnerMessage: string;
  aboutOwnerNote: string;
  aboutCards: AboutServiceCard[];
  contactHeroBadge: string;
  contactHeroTitle: string;
  contactHeroSubtitle: string;
  contactInfoTitle: string;
  contactFormTitle: string;
  contactFormSubtitle: string;
  contactSocialTitle: string;
  contactSocialSubtitle: string;
  contactImageUrl?: string;
  contactImageLabel?: string;
  contactImageConfig?: ManagedImageConfig;
  contactMapTitle: string;
  contactMapSubtitle: string;
  contactMapMode?: 'static' | 'dynamic';
  mainPhone: string;
  officePhone: string;
  supportPhone: string;
  supportEmail: string;
  officeAddress: string;
  workingHours: string;
  whatsappUrl: string;
  telegramUrl: string;
  rubikaUrl: string;
  instagramUrl: string;
  officeMapConfigured: boolean;
  officeLatitude: number | null;
  officeLongitude: number | null;
  updatedAt?: string;
}

export type TelegramProxyProtocol = 'socks5' | 'socks5h' | 'http' | 'https' | 'mtproto';
export type TelegramProxyHealthStatus = 'healthy' | 'unhealthy' | 'unknown' | 'disabled';

export interface ExternalServiceProfile {
  id: string;
  serviceKey: string;
  displayName: string;
  category: 'messaging' | 'ai_providers' | 'maps' | 'other_messengers' | 'external_apis' | string;
  isManaged: boolean;
  proxyEnabled: boolean;
  autoFailoverEnabled: boolean;
  fallbackToDirect: boolean;
  maxFailoverAttempts: number;
  cooldownSeconds: number;
  activeProxyId: string | null;
  activeProxyName: string | null;
  lastFailoverAt: string | null;
  lastHealthCheckAt: string | null;
  lastErrorMessage: string;
  extraConfig?: Record<string, unknown>;
  updatedAt?: string;
}

export interface TelegramProxyEndpoint {
  id: string;
  name: string;
  protocol: TelegramProxyProtocol | string;
  host: string;
  port: number;
  usernameMasked: string;
  hasCredentials: boolean;
  hasSecret?: boolean;
  secretMasked?: string;
  botApiSupported?: boolean;
  priority: number;
  isEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
  healthStatus: TelegramProxyHealthStatus | string;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  lastErrorMessage: string;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  inCooldown: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TelegramProxyConfig {
  serviceKey: string;
  proxyEnabled: boolean;
  autoFailoverEnabled: boolean;
  fallbackToDirect: boolean;
  maxFailoverAttempts: number;
  cooldownSeconds: number;
  activeProxyId: string | null;
  activeProxyName: string | null;
  lastFailoverAt: string | null;
  lastHealthCheckAt: string | null;
  lastErrorMessage: string;
  effectiveMode: 'direct' | 'proxy' | 'env_proxy' | 'proxy_unassigned' | string;
  allowLocalhostEnv: boolean;
  envProxyConfigured: boolean;
  standbyEligibleCount: number;
}

export interface ProxyProtocolCapability {
  id: string;
  label: string;
  supported: boolean;
  defaultPort: number;
  notes: string;
}

export interface MtprotoSupportInfo {
  supported: boolean;
  title: string;
  explanation: string;
  recommendedProtocols: string[];
}

export interface TelegramProxyProbeResult {
  ok: boolean;
  latencyMs: number | null;
  checkedAt: string;
  error: string;
  botUsername?: string;
  transportMode?: string;
}

export interface ExternalConnectionEvent {
  id: string;
  level: 'info' | 'warning' | 'error' | string;
  actorLabel: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface ExternalConnectionsOverview {
  services: ExternalServiceProfile[];
  telegramConfig: TelegramProxyConfig;
  telegramProxies: TelegramProxyEndpoint[];
  protocols: ProxyProtocolCapability[];
  mtprotoSupport: MtprotoSupportInfo;
  recentEvents: ExternalConnectionEvent[];
}

export interface TelegramProxyWritePayload {
  name: string;
  protocol: TelegramProxyProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
  secret?: string;
  clearCredentials?: boolean;
  priority?: number;
  isEnabled?: boolean;
  isDefault?: boolean;
  activateAfterTest?: boolean;
}

export type AnnouncementType = 'announcement' | 'tutorial' | 'warning' | 'site_update';
export type AnnouncementDisplayMode = 'top_bar' | 'inline_card' | 'floating_modal' | 'tutorial_box';
export type AnnouncementAppearanceTheme = 'auto' | 'navy' | 'gold' | 'emerald' | 'amber' | 'rose' | 'sky';
export type AnnouncementAudience = 'all' | 'authenticated' | 'guests' | 'admins';
export type AnnouncementBehaviorMode = 'dismiss_forever' | 'reshow_next_visit';
export type AnnouncementPublishStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export interface TargetPageOption {
  key: string;
  label: string;
  scope: 'public' | 'admin';
}

export interface AnnouncementCatalogOption {
  key: string;
  label: string;
}

export interface AnnouncementCatalog {
  messageTypes: AnnouncementCatalogOption[];
  displayModes: AnnouncementCatalogOption[];
  appearanceThemes: AnnouncementCatalogOption[];
  audiences: AnnouncementCatalogOption[];
  behaviors: AnnouncementCatalogOption[];
  targetPages: TargetPageOption[];
}

export interface AnnouncementMessage {
  id: string;
  title: string;
  body: string;
  messageType: AnnouncementType;
  displayMode: AnnouncementDisplayMode;
  appearanceTheme: AnnouncementAppearanceTheme;
  ctaLabel: string;
  ctaUrl: string;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  targetPages: string[];
  audience: AnnouncementAudience;
  behaviorMode: AnnouncementBehaviorMode;
  dismissible: boolean;
  version: number;
  viewCount: number;
  dismissCount: number;
  publishStatus: AnnouncementPublishStatus;
  createdByLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementWritePayload {
  title: string;
  body: string;
  messageType: AnnouncementType;
  displayMode: AnnouncementDisplayMode;
  appearanceTheme: AnnouncementAppearanceTheme;
  ctaLabel?: string;
  ctaUrl?: string;
  isActive: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  priority: number;
  targetPages: string[];
  audience: AnnouncementAudience;
  behaviorMode: AnnouncementBehaviorMode;
  dismissible: boolean;
}

export type UiVisibilityCategory =
  | 'nav_menu'
  | 'nav_submenu'
  | 'homepage_section'
  | 'action_button'
  | 'ui_icon'
  | 'optional_feature'
  | 'admin_section';

export interface UiVisibilityRule {
  id: string;
  sectionKey: string;
  title: string;
  category: UiVisibilityCategory;
  locationLabel: string;
  parentKey: string;
  routePath: string;
  description: string;
  desktopVisible: boolean;
  mobileVisible: boolean;
  defaultDesktopVisible: boolean;
  defaultMobileVisible: boolean;
  effectiveDesktopVisible: boolean;
  effectiveMobileVisible: boolean;
  isProtectedForPrimaryAdmin: boolean;
  sortOrder: number;
  updatedByLabel: string;
  updatedAt: string;
}

export interface UiVisibilityCategoryOption {
  key: UiVisibilityCategory;
  label: string;
}

export interface UiVisibilityUpdateItem {
  sectionKey: string;
  desktopVisible?: boolean;
  mobileVisible?: boolean;
}

export type AdTemplateDealScope = 'all' | 'sale_only' | 'rent_only' | 'mortgage_only';
export type AdTemplateDealType =
  | 'all'
  | 'sale_presale'
  | 'sale'
  | 'presale'
  | 'rent_mortgage'
  | 'rent'
  | 'mortgage'
  | 'partnership';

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

export interface AdTemplateFieldCatalogItem {
  fieldKey: string;
  defaultLabel: string;
  kind: string;
  dealScope?: AdTemplateDealScope;
  defaultSuffix?: string;
}

export type AdTemplateMediaOrder = 'primary_first' | 'gallery_order' | 'videos_first';
export type AdTemplateLocationDisplayMode =
  | 'none'
  | 'city_neighbourhood'
  | 'approximate'
  | 'link_only'
  | 'exact_internal';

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

export interface AdTemplate {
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
  includeMedia: boolean;
  maxImages: number;
  includeVideo: boolean;
  mediaOrder: AdTemplateMediaOrder;
  locationDisplayMode: AdTemplateLocationDisplayMode;
  includeMapLink: boolean;
  fieldsConfig: AdTemplateFieldConfig[];
  sortOrder: number;
  createdByLabel: string;
  updatedByLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdTemplateWritePayload {
  key?: string;
  name: string;
  description?: string;
  categorySlug?: string;
  dealType: AdTemplateDealType;
  isActive?: boolean;
  isDefault?: boolean;
  headerText?: string;
  footerText?: string;
  dividerText?: string;
  includeContactInfo?: boolean;
  includeSocialLinks?: boolean;
  includeSiteUrl?: boolean;
  includeMedia?: boolean;
  maxImages?: number;
  includeVideo?: boolean;
  mediaOrder?: AdTemplateMediaOrder;
  locationDisplayMode?: AdTemplateLocationDisplayMode;
  includeMapLink?: boolean;
  fieldsConfig: AdTemplateFieldConfig[];
  sortOrder?: number;
}

export interface AdTemplatePreviewResult {
  renderedText: string;
  templateId: string;
  templateKey: string;
  templateName: string;
  dealMode: 'sale' | 'rent' | 'mortgage' | string;
  locationDisplayMode?: AdTemplateLocationDisplayMode;
  usedFields: string[];
  skippedFields: string[];
  propertyCode: string;
  propertyTitle: string;
  mediaItems?: AdPreviewMediaItem[];
  availableMedia?: AdPreviewMediaItem[];
  mediaPolicy?: AdTemplateMediaPolicy;
  mediaCount?: number;
}

export interface AdTemplateAuditLogItem {
  id: string;
  templateId: string | null;
  templateKey: string;
  templateName: string;
  action: string;
  source: string;
  actorType: string;
  actorLabel: string;
  details: string;
  createdAt: string;
}

export interface ChatbotAdDraft {
  id: string;
  conversationId: string | null;
  templateId: string | null;
  templateKey: string;
  templateName: string;
  propertyId: string | null;
  propertyCode: string;
  categorySlug: string;
  dealType: string;
  renderedText: string;
  editedText: string;
  effectiveText: string;
  status: 'draft' | 'published' | string;
  publishedPlatforms: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BotPreviewResult {
  platform: BotPlatform;
  destination: string;
  caption: string;
  templateId: string;
  templateKey: string;
  templateName: string;
  usedFields: string[];
  skippedFields: string[];
  mediaItems?: AdPreviewMediaItem[];
  availableMedia?: AdPreviewMediaItem[];
  mediaPolicy?: AdTemplateMediaPolicy;
  mediaCount?: number;
}

export type DataPurgeEntityType =
  | 'property'
  | 'customer_request'
  | 'media_asset'
  | 'announcement'
  | 'saved_location'
  | 'ad_template'
  | 'coding_rule';

export interface DataPurgeSummary {
  totalActive: number;
  totalRecycleBin: number;
  auditLogsCount: number;
  byType: Record<
    DataPurgeEntityType,
    { label: string; activeCount: number; recycleBinCount: number }
  >;
}

export interface DataPurgeCandidate {
  entityType: DataPurgeEntityType;
  entityTypeLabel: string;
  entityId: string;
  label: string;
  subLabel: string;
  status: string;
  canSoftDelete: boolean;
  blockReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataPurgeDependencyIssue {
  code: string;
  title: string;
  count?: number;
}

export interface DataPurgeDependencyResult {
  entityType: DataPurgeEntityType;
  entityTypeLabel: string;
  entityId: string;
  entityLabel: string;
  isDeleted: boolean;
  canPermanentDelete: boolean;
  blockingDependencies: DataPurgeDependencyIssue[];
  warnings: DataPurgeDependencyIssue[];
}

export interface DataPurgeRecycleBinItem {
  entityType: DataPurgeEntityType;
  entityTypeLabel: string;
  entityId: string;
  label: string;
  subLabel: string;
  deletedAt: string | null;
  deletedBy: string;
  deleteReason: string;
  previousStateSnapshot: Record<string, unknown> | null;
  dependencyAnalysis: DataPurgeDependencyResult | null;
}

export interface DataPurgeTargetInput {
  entityType: DataPurgeEntityType;
  entityId: string;
}

export interface DataPurgeSoftDeleteResult {
  moved: Array<{ entityType: DataPurgeEntityType; entityId: string; label: string }>;
  errors: Array<{ entityType: DataPurgeEntityType; entityId: string; detail: string }>;
}

export interface DataPurgeRestoreResult {
  restored: Array<{ entityType: DataPurgeEntityType; entityId: string; label: string }>;
  errors: Array<{ entityType: DataPurgeEntityType; entityId: string; detail: string; code?: string }>;
}

export interface DataPurgePermanentDeleteResult {
  ok: boolean;
  statusCode: number;
  detail: string;
  deleted: Array<{
    entityType: DataPurgeEntityType;
    entityId: string;
    label: string;
    removedFiles: string[];
  }>;
  blocked: Array<{
    entityType: DataPurgeEntityType;
    entityId: string;
    detail: string;
    dependencies: DataPurgeDependencyResult;
  }>;
}

export interface DataPurgeAuditLogEntry {
  id: string;
  entityType: DataPurgeEntityType | string;
  entityId: string;
  entityLabel: string;
  actionType: 'soft_delete' | 'restore' | 'permanent_delete' | string;
  actorId: string;
  actorUsername: string;
  actorLabel: string;
  reason: string;
  secondaryConfirmed: boolean;
  confirmationPhrase: string;
  removedFiles: string[];
  status: 'success' | 'blocked' | string;
  errorMessage: string;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  createdAt: string;
}

export type SmsIrEnvironment = 'sandbox' | 'production';
export type OtpPurpose = 'register_verify' | 'login_otp' | 'password_reset';

export interface SmsIrSettings {
  enabled: boolean;
  environment: SmsIrEnvironment;
  hasSandboxApiKey: boolean;
  sandboxApiKeyMasked: string;
  sandboxKeySource: 'panel' | 'env' | 'none' | string;
  hasProductionApiKey: boolean;
  productionApiKeyMasked: string;
  productionKeySource: 'panel' | 'env' | 'none' | string;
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
  updatedAt?: string | null;
}

export interface SmsIrSettingsUpdatePayload {
  enabled?: boolean;
  environment?: SmsIrEnvironment;
  sandboxApiKey?: string;
  clearSandboxApiKey?: boolean;
  productionApiKey?: string;
  clearProductionApiKey?: boolean;
  sandboxTemplateId?: number;
  productionTemplateId?: number | null;
  parameterName?: string;
  selectedLineNumber?: string;
  otpLength?: number;
  otpExpirySeconds?: number;
  otpResendCooldownSeconds?: number;
  otpMaxAttempts?: number;
  otpMaxResendsPerWindow?: number;
}

export interface SmsIrTemplate {
  id: number;
  templateId: number;
  name: string;
  content: string;
  parameterName: string;
  parameters: string[];
  type: number;
  typeLabel: string;
  status: number;
  statusLabel: string;
  editable: boolean;
  selectableForOtp: boolean;
  isActive: boolean;
}

export interface SmsIrMessageLog {
  id: string;
  messageId: string;
  phoneMasked: string;
  purpose: string;
  environment: SmsIrEnvironment;
  templateId: number | null;
  templateNameSnapshot: string;
  lineNumber: string;
  sendStatus: 'sent' | 'failed' | 'sandbox_simulated' | string;
  gatewayStatusCode: number | null;
  deliveryState: number | null;
  deliveryLabel: string;
  errorMessage: string;
  lastCheckedAt: string | null;
  createdAt: string | null;
}

export interface OtpRequestResult {
  message: string;
  maskedPhone: string;
  environment?: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  otpLength: number;
}

export interface ManagedFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export type LegalDocType = 'privacy' | 'terms';

export interface LegalContentSection {
  id: string;
  docType: LegalDocType;
  title: string;
  summary: string;
  content: string;
  isActive: boolean;
  sortOrder: number;
  versionLabel: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicSiteContentPayload {
  faqs: ManagedFaqItem[];
  privacy: LegalContentSection[];
  terms: LegalContentSection[];
}

export interface FaqWritePayload {
  category: string;
  question: string;
  answer: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface LegalContentWritePayload {
  docType: LegalDocType;
  title: string;
  summary?: string;
  content: string;
  isActive?: boolean;
  sortOrder?: number;
  versionLabel?: string;
}

export type ConfidentialMapAccessMode = 'authorized_admin' | 'passcode_protected';

export interface ConfidentialMapShareLink {
  id: string;
  propertyId: string;
  accessMode: ConfidentialMapAccessMode;
  label: string;
  isActive: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  viewCount: number;
  lastAccessedAt: string | null;
  revokedAt: string | null;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
  sharePath: string;
}

export interface ConfidentialMapData {
  propertyId: string;
  propertyCode: string;
  propertyTitle: string;
  province: string;
  city: string;
  district: string;
  locationSelected: boolean;
  latitude: number | null;
  longitude: number | null;
  plaqueNumber: string;
  registrySection: string;
  postalCode: string;
  mapAddress: string;
  mapNotes: string;
  parcelPolygon?: LatLngPoint[];
  secondaryMarkers?: ConfidentialSecondaryMarker[];
  geoMetadata?: GeoReverseResult | Record<string, unknown>;
  mapUpdatedAt: string | null;
  shareLinks: ConfidentialMapShareLink[];
}

export interface ConfidentialMapSavePayload {
  latitude?: number | null;
  longitude?: number | null;
  clearLocation?: boolean;
  plaqueNumber?: string;
  registrySection?: string;
  postalCode?: string;
  mapAddress?: string;
  mapNotes?: string;
  parcelPolygon?: LatLngPoint[];
  secondaryMarkers?: ConfidentialSecondaryMarker[];
  geoMetadata?: GeoReverseResult | Record<string, unknown>;
}

export interface ConfidentialMapShareCreatePayload {
  accessMode: ConfidentialMapAccessMode;
  passcode?: string;
  expiresInDays?: number | null;
  label?: string;
}

export interface SharedConfidentialMapPayload {
  shareId: string;
  accessMode: ConfidentialMapAccessMode;
  label: string;
  expiresAt: string | null;
  property: {
    id: string;
    code: string;
    title: string;
    province: string;
    city: string;
    district: string;
  };
  map: {
    locationSelected: boolean;
    latitude: number | null;
    longitude: number | null;
    plaqueNumber: string;
    registrySection: string;
    postalCode: string;
    mapAddress: string;
    mapNotes: string;
    parcelPolygon?: LatLngPoint[];
    secondaryMarkers?: ConfidentialSecondaryMarker[];
    geoMetadata?: GeoReverseResult | Record<string, unknown>;
    mapUpdatedAt: string | null;
  };
}

export type LogCleanupInterval = 'weekly' | 'monthly' | 'yearly';

export interface LogCleanupSettings {
  autoCleanupEnabled: boolean;
  interval: LogCleanupInterval;
  batchSize: number;
  protectSecurityLogs: boolean;
  securityLogsRetentionMonths: number;
  lastRunAt: string | null;
  lastRunStatus: 'never' | 'success' | 'partial' | 'error';
  lastDeletedCount: number;
  nextScheduledRunAt: string | null;
  updatedAt: string;
}

export interface LogCleanupRunRecord {
  id: string;
  triggerType: 'manual' | 'scheduled';
  interval: LogCleanupInterval;
  cutoffDate: string;
  actorUsername: string;
  actorLabel: string;
  status: 'success' | 'partial' | 'error';
  totalDeleted: number;
  breakdown: Record<string, number>;
  securityLogsDeleted: number;
  durationMs: number;
  errorDetails: string;
  createdAt: string;
}

export interface LogCleanupSummary {
  settings: LogCleanupSettings;
  intervalEvaluated: LogCleanupInterval;
  cutoffDate: string;
  securityCutoffDate: string;
  totalLogsCount: number;
  eligibleCount: number;
  operationalCategories: Array<{
    key: string;
    label: string;
    total: number;
    eligible: number;
    protected: boolean;
  }>;
  securityCategories: Array<{
    key: string;
    label: string;
    total: number;
    eligible: number;
    protected: boolean;
    retentionMonths: number;
  }>;
  protectedEntities: Array<{
    key: string;
    label: string;
    reason: string;
  }>;
  recentRuns: LogCleanupRunRecord[];
  schedulerEngine: string;
}



