export type DealType = 'sale' | 'presale' | 'mortgage' | 'rent' | 'partnership';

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

export interface PropertyConfidentialInfo {
  ownerName: string;
  ownerPhone: string;
  exactAddress: string;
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
  utilities?: string[];
  equipment?: string[];
  city: string;
  province?: string;
  district: string;
  publicLocationLabel: string;
  locationSelected?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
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
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyLocationPublic {
  propertyId: string;
  locationSelected: boolean;
  publicLatitude: number | null;
  publicLongitude: number | null;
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

export interface NeshanSearchResult {
  title: string;
  address: string;
  neighbourhood: string;
  region: string;
  type: string;
  category: string;
  lat: number;
  lng: number;
}

export interface NeshanReverseResult {
  formattedAddress: string;
  neighbourhood: string;
  routeName: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
}

export interface SavedLocationItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description: string;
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
  sort?: 'newest' | 'price_asc' | 'price_desc';
  page?: number;
  pageSize?: number;
  includeAllStatuses?: boolean;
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
  isActive: boolean;
}

export interface CodeHistoryEntry {
  id: string;
  code: string;
  prefix: PropertyPrefix;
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
  'confidential',
  'coding',
  'reports',
  'content',
  'bots',
  'chatbot',
  'requests',
  'user_logins',
  'settings',
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_KEYS)[number];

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
    key: 'settings',
    label: 'تنظیمات عمومی، لینک شبکه ها و لاگ ها',
    description: 'ویرایش اطلاعات دفتر، شبکه های اجتماعی فوتر، کمیسیون، اپلیکیشن و لاگ سیستم',
    group: 'محتوا، ربات ها و تنظیمات',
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
  permissions?: AdminPermissionKey[];
  isActive: boolean;
  joinedAt: string;
  lastLoginAt: string;
}

export interface AuthSession {
  access: string;
  refresh: string;
  user: UserAccount;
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
  scope?: 'library' | 'property' | 'cms' | 'brand_logo' | 'request';
  uploadedAt: string;
}

export interface BotCommandConfig {
  id: string;
  command: string;
  description: string;
  enabled: boolean;
}

export interface SocialChannelConfig {
  id: string;
  platform: 'telegram' | 'rubika';
  name: string;
  enabled: boolean;
  envEnabled?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected' | 'error' | 'pending_config';
  statusReason?: string;
  tokenConfigured?: boolean;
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
  commands: BotCommandConfig[];
  lastPublishedAt: string;
  status: 'active' | 'paused' | 'error';
  lastReport: string;
}

export interface BotConnectionCheckResult {
  platform: 'telegram' | 'rubika';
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
  platform: 'telegram' | 'rubika';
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
  ogSiteName: string;
  ogDefaultImage: string;
  enableSchemaMarkup: boolean;
  enableCanonicalUrls: boolean;
  autoGenerateSitemap: boolean;
  robotsTxt: string;
  lastSitemapGeneratedAt: string;
  indexedUrlsCount: number;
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
  aboutManagementTitle: string;
  aboutOwnerRoleTitle: string;
  aboutOwnerName: string;
  aboutOwnerImageUrl: string;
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
  contactMapTitle: string;
  contactMapSubtitle: string;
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
