import crypto from 'node:crypto';

export type AnnouncementType = 'announcement' | 'tutorial' | 'warning' | 'site_update';
export type AnnouncementDisplayMode = 'top_bar' | 'inline_card' | 'floating_modal' | 'tutorial_box';
export type AnnouncementAppearanceTheme = 'auto' | 'navy' | 'gold' | 'emerald' | 'amber' | 'rose' | 'sky';
export type AnnouncementAudience = 'all' | 'authenticated' | 'guests' | 'admins';
export type AnnouncementBehaviorMode = 'dismiss_forever' | 'reshow_next_visit';
export type AnnouncementPublishStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export type UiVisibilityCategory =
  | 'nav_menu'
  | 'nav_submenu'
  | 'homepage_section'
  | 'action_button'
  | 'ui_icon'
  | 'optional_feature'
  | 'admin_section';

export interface StoredAnnouncementMessage {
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
  createdById: string;
  createdByLabel: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

export interface StoredAnnouncementUserState {
  id: string;
  messageId: string;
  actorKey: string;
  dismissedVersion: number;
  lastViewedVersion: number;
  dismissedAt: string | null;
  lastViewedAt: string | null;
  updatedAt: string;
}

export interface StoredUiVisibilityRule {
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
  isProtectedForPrimaryAdmin: boolean;
  sortOrder: number;
  updatedByLabel: string;
  updatedAt: string;
}

export const MESSAGE_TYPE_CHOICES: Array<{ key: AnnouncementType; label: string }> = [
  { key: 'announcement', label: 'اطلاعیه' },
  { key: 'tutorial', label: 'آموزش' },
  { key: 'warning', label: 'هشدار' },
  { key: 'site_update', label: 'به روزرسانی سایت' },
];

export const DISPLAY_MODE_CHOICES: Array<{ key: AnnouncementDisplayMode; label: string }> = [
  { key: 'top_bar', label: 'نوار اطلاع رسانی بالای صفحه' },
  { key: 'inline_card', label: 'کارت اطلاعیه داخل صفحه' },
  { key: 'floating_modal', label: 'پنجره شناور' },
  { key: 'tutorial_box', label: 'پیام آموزشی' },
];

export const APPEARANCE_THEME_CHOICES: Array<{ key: AnnouncementAppearanceTheme; label: string }> = [
  { key: 'auto', label: 'خودکار بر اساس نوع پیام' },
  { key: 'navy', label: 'آبی تیره کاشانه' },
  { key: 'gold', label: 'طلایی کاشانه' },
  { key: 'emerald', label: 'سبز تایید' },
  { key: 'amber', label: 'کهربایی هشدار' },
  { key: 'rose', label: 'قرمز مهم' },
  { key: 'sky', label: 'آبی آموزشی' },
];

export const AUDIENCE_CHOICES: Array<{ key: AnnouncementAudience; label: string }> = [
  { key: 'all', label: 'همه کاربران' },
  { key: 'authenticated', label: 'فقط کاربران واردشده' },
  { key: 'guests', label: 'فقط کاربران مهمان' },
  { key: 'admins', label: 'مدیران پنل' },
];

export const BEHAVIOR_MODE_CHOICES: Array<{ key: AnnouncementBehaviorMode; label: string }> = [
  { key: 'dismiss_forever', label: 'بستن دائمی برای کاربر تا انتشار نسخه جدید' },
  { key: 'reshow_next_visit', label: 'نمایش مجدد در بازدیدهای بعدی' },
];

export const TARGET_PAGE_CATALOG: Array<{ key: string; label: string; scope: 'public' | 'admin' }> = [
  { key: 'all_public', label: 'همه صفحات عمومی سایت', scope: 'public' },
  { key: 'home', label: 'صفحه اصلی', scope: 'public' },
  { key: 'properties', label: 'فهرست املاک', scope: 'public' },
  { key: 'special_properties', label: 'ملک های ویژه', scope: 'public' },
  { key: 'property_detail', label: 'جزئیات ملک', scope: 'public' },
  { key: 'submit_ad', label: 'ثبت آگهی مشتری', scope: 'public' },
  { key: 'chatbot', label: 'چت بات هوشمند', scope: 'public' },
  { key: 'tools', label: 'ابزارهای محاسبه و کمیسیون', scope: 'public' },
  { key: 'about', label: 'درباره ما', scope: 'public' },
  { key: 'contact', label: 'تماس با ما', scope: 'public' },
  { key: 'favorites_compare', label: 'علاقه مندی ها و مقایسه', scope: 'public' },
  { key: 'my_requests', label: 'درخواست های من', scope: 'public' },
  { key: 'login', label: 'ورود و ثبت نام', scope: 'public' },
  { key: 'admin_all', label: 'همه صفحات پنل مدیریت', scope: 'admin' },
];

export const VISIBILITY_CATEGORY_CHOICES: Array<{ key: UiVisibilityCategory; label: string }> = [
  { key: 'nav_menu', label: 'منو و ناوبری اصلی' },
  { key: 'nav_submenu', label: 'زیرمنو و لینک ها' },
  { key: 'homepage_section', label: 'بخش ها و کارت های صفحه اصلی' },
  { key: 'action_button', label: 'دکمه ها و ابزارک های اقدام' },
  { key: 'ui_icon', label: 'آیکون ها و نشانگرها' },
  { key: 'optional_feature', label: 'صفحات و امکانات جانبی' },
  { key: 'admin_section', label: 'بخش های پنل مدیریت' },
];

interface DefaultVisibilitySeed {
  sectionKey: string;
  title: string;
  category: UiVisibilityCategory;
  locationLabel: string;
  parentKey: string;
  routePath: string;
  description: string;
  desktopVisible: boolean;
  mobileVisible: boolean;
  isProtectedForPrimaryAdmin: boolean;
  sortOrder: number;
}

export const DEFAULT_VISIBILITY_SECTIONS: DefaultVisibilitySeed[] = [
  {
    sectionKey: 'nav_home',
    title: 'منوی صفحه اصلی',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و منوی کشویی موبایل',
    parentKey: '',
    routePath: '/',
    description: 'لینک مستقیم بازگشت به صفحه نخست در منوی هدر سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 10,
  },
  {
    sectionKey: 'nav_properties',
    title: 'منو و کشوی ملک ها',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و منوی کشویی موبایل',
    parentKey: '',
    routePath: '/properties',
    description: 'گزینه اصلی فهرست همه املاک همراه با منوی بازشوی دسته ها و معاملات.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 20,
  },
  {
    sectionKey: 'nav_special_properties',
    title: 'منو و کشوی ملک های ویژه',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و منوی کشویی موبایل',
    parentKey: '',
    routePath: '/properties/special',
    description: 'منوی تخصصی املاک ویژه به همراه زیرمنوی دسته بندی های ویژه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 30,
  },
  {
    sectionKey: 'nav_submit_ad',
    title: 'منوی ثبت آگهی',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و منوی کشویی موبایل',
    parentKey: '',
    routePath: '/submit-ad',
    description: 'دکمه و لینک ثبت آگهی توسط کاربران و مالکان در هدر سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 40,
  },
  {
    sectionKey: 'nav_chatbot',
    title: 'منوی چت بات هوشمند',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و فوتر',
    parentKey: '',
    routePath: '/chatbot',
    description: 'لینک دسترسی سریع به دستیار هوشمند ملکی کاشانه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 50,
  },
  {
    sectionKey: 'nav_tools',
    title: 'منوی ابزارهای ملکی',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و فوتر',
    parentKey: '',
    routePath: '/tools',
    description: 'لینک صفحه ابزارهای تبدیل رهن و اجاره و محاسبه کمیسیون.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 60,
  },
  {
    sectionKey: 'nav_contact',
    title: 'منوی تماس با ما',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و فوتر',
    parentKey: '',
    routePath: '/contact',
    description: 'لینک صفحه تماس با دفتر مرکزی کاشانه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 70,
  },
  {
    sectionKey: 'nav_about',
    title: 'منوی درباره ما',
    category: 'nav_menu',
    locationLabel: 'نوار بالای سایت و فوتر',
    parentKey: '',
    routePath: '/about',
    description: 'لینک معرفی مجموعه و پیام مدیریت املاک کاشانه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 80,
  },
  {
    sectionKey: 'submenu_properties_categories',
    title: 'زیرمنوی دسته بندی در کشوی ملک ها',
    category: 'nav_submenu',
    locationLabel: 'کشوی بازشوی منوی ملک ها و ملک های ویژه',
    parentKey: 'nav_properties',
    routePath: '/properties',
    description: 'نمایش فهرست ۶ دسته استاندارد ملک هنگام بازشدن کشوی منو.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 90,
  },
  {
    sectionKey: 'submenu_properties_deals',
    title: 'زیرمنوی نوع معامله در کشوی ملک ها',
    category: 'nav_submenu',
    locationLabel: 'ستون دوم کشوی منوی ملک ها',
    parentKey: 'submenu_properties_categories',
    routePath: '/properties',
    description: 'نمایش انواع معامله مجاز (فروش، رهن و اجاره، پیش خرید) درون کشو.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 100,
  },
  {
    sectionKey: 'nav_favorites',
    title: 'آیکون علاقه مندی ها در هدر',
    category: 'ui_icon',
    locationLabel: 'نوار ابزار بالای سایت',
    parentKey: '',
    routePath: '/favorites',
    description: 'دکمه آیکون قلب و لینک علاقه مندی ها در منوی کشویی و هدر.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 110,
  },
  {
    sectionKey: 'nav_compare',
    title: 'گزینه مقایسه املاک در منو',
    category: 'nav_submenu',
    locationLabel: 'منوی کاربر و کشوی موبایل',
    parentKey: '',
    routePath: '/compare',
    description: 'لینک دسترسی به صفحه مقایسه املاک از منوی حساب کاربری و موبایل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 120,
  },
  {
    sectionKey: 'nav_theme_toggle',
    title: 'دکمه تغییر حالت روشن و تاریک',
    category: 'action_button',
    locationLabel: 'نوار ابزار بالای سایت و کشوی موبایل',
    parentKey: '',
    routePath: '',
    description: 'کنترل تغییر پوسته روشن و تاریک برای بازدیدکنندگان سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 130,
  },
  {
    sectionKey: 'nav_auth_button',
    title: 'دکمه ورود و ثبت نام در هدر',
    category: 'action_button',
    locationLabel: 'نوار ابزار بالای سایت',
    parentKey: '',
    routePath: '/login',
    description: 'دکمه ورود و ثبت نام کاربران در نوار بالای سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 140,
  },
  {
    sectionKey: 'footer_categories_links',
    title: 'ستون دسته بندی املاک در فوتر',
    category: 'nav_submenu',
    locationLabel: 'فوتر پایین تمام صفحات',
    parentKey: '',
    routePath: '',
    description: 'فهرست پیوندهای ۶ دسته بندی ملک در فوتر سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 150,
  },
  {
    sectionKey: 'footer_quick_links',
    title: 'ستون دسترسی سریع در فوتر',
    category: 'nav_submenu',
    locationLabel: 'فوتر پایین تمام صفحات',
    parentKey: '',
    routePath: '',
    description: 'لینک های دسترسی سریع صفحات اصلی در فوتر سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 160,
  },
  {
    sectionKey: 'footer_social_icons',
    title: 'آیکون های رسمی شبکه های اجتماعی فوتر',
    category: 'ui_icon',
    locationLabel: 'فوتر پایین تمام صفحات',
    parentKey: '',
    routePath: '',
    description: 'آیکون های رسمی اینستاگرام، تلگرام، واتساپ و روبیکا در فوتر.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 170,
  },
  {
    sectionKey: 'home_hero_section',
    title: 'بخش اسلایدر و جستجوی سریع صفحه اصلی',
    category: 'homepage_section',
    locationLabel: 'بالای صفحه اصلی',
    parentKey: '',
    routePath: '/',
    description: 'بنر اصلی معرفی مجموعه به همراه اسلایدر و نوار جستجوی سریع املاک.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 180,
  },
  {
    sectionKey: 'feature_submit_ad_cta',
    title: 'دکمه ثبت آگهی در بنر صفحه اصلی',
    category: 'action_button',
    locationLabel: 'بنر صفحه اصلی',
    parentKey: 'home_hero_section',
    routePath: '/submit-ad',
    description: 'دکمه فراخوان ثبت آگهی ملک شما در بخش نخست صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 190,
  },
  {
    sectionKey: 'home_deal_cards',
    title: 'کارت های سه گانه ورود سریع معاملات',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - زیر بنر',
    parentKey: '',
    routePath: '/',
    description: 'سه کارت خرید و فروش، رهن و اجاره، و پیش خرید و مشارکت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 200,
  },
  {
    sectionKey: 'home_regular_properties',
    title: 'اسلایدر آگهی های عادی صفحه اصلی',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - بخش ملک ها',
    parentKey: '',
    routePath: '/',
    description: 'نمایش سه کارت اخیر آگهی های عادی با دکمه ورق زدن در صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 210,
  },
  {
    sectionKey: 'home_categories_grid',
    title: 'شبکه ۶ دسته بندی املاک صفحه اصلی',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - بخش دسته بندی ها',
    parentKey: '',
    routePath: '/',
    description: 'کارت های ۶ دسته رسمی املاک با شمارنده فایل های فعال.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 220,
  },
  {
    sectionKey: 'home_special_card',
    title: 'کارت قابل انتخاب ملک ویژه در صفحه اصلی',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - کنار دسته بندی ها',
    parentKey: 'home_categories_grid',
    routePath: '/properties/special',
    description: 'کارت طلایی ملک ویژه که با کلیک پنل فایل های ویژه را باز می کند.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 230,
  },
  {
    sectionKey: 'home_locations_section',
    title: 'بخش محدوده ها و محله های دارای فایل',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - میانه صفحه',
    parentKey: '',
    routePath: '/',
    description: 'کارت محله ها و شهرهای فعال آذربایجان شرقی در صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 240,
  },
  {
    sectionKey: 'home_latest_section',
    title: 'بخش جدیدترین فایل های ثبت شده',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - پایین صفحه',
    parentKey: '',
    routePath: '/',
    description: 'فهرست تازه ترین آگهی های تایید شده در صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 250,
  },
  {
    sectionKey: 'home_about_section',
    title: 'بخش معرفی مجموعه کاشانه در صفحه اصلی',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - بخش درباره کاشانه',
    parentKey: '',
    routePath: '/about',
    description: 'تصویر دفتر، آمار و دکمه های آشنایی با مجموعه در صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 260,
  },
  {
    sectionKey: 'home_testimonials_section',
    title: 'بخش دیدگاه مشتریان و مالکان',
    category: 'homepage_section',
    locationLabel: 'صفحه اصلی - انتهای صفحه',
    parentKey: '',
    routePath: '/',
    description: 'نمایش نظرات تایید شده مشتریان و مالکان در صفحه اصلی.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 270,
  },
  {
    sectionKey: 'widget_android_download',
    title: 'آیکون و پنجره دانلود اپلیکیشن اندروید',
    category: 'ui_icon',
    locationLabel: 'گوشه پایین راست صفحه اصلی',
    parentKey: '',
    routePath: '/',
    description: 'دکمه دایره ای شناور دانلود مستقیم و کافه بازار نسخه اندروید.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 280,
  },
  {
    sectionKey: 'widget_floating_contact',
    title: 'دکمه شناور تماس با کاشانه',
    category: 'action_button',
    locationLabel: 'گوشه پایین چپ صفحات عمومی',
    parentKey: '',
    routePath: '/contact',
    description: 'دکمه ثابت دسترسی سریع به تماس با مجموعه در گوشه صفحه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 290,
  },
  {
    sectionKey: 'widget_floating_compare',
    title: 'دکمه شناور مقایسه املاک',
    category: 'ui_icon',
    locationLabel: 'گوشه پایین چپ بالای دکمه تماس',
    parentKey: '',
    routePath: '/compare',
    description: 'دکمه شناور شمارنده املاک انتخاب شده برای مقایسه.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 300,
  },
  {
    sectionKey: 'feature_favorites_button',
    title: 'آیکون نشان کردن روی کارت املاک',
    category: 'ui_icon',
    locationLabel: 'کارت های ملک در صفحات عمومی',
    parentKey: '',
    routePath: '/favorites',
    description: 'دکمه آیکون قلب روی تصویر کارت هر ملک برای افزودن به علاقه مندی ها.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 310,
  },
  {
    sectionKey: 'feature_compare_button',
    title: 'آیکون مقایسه روی کارت املاک',
    category: 'ui_icon',
    locationLabel: 'کارت های ملک در صفحات عمومی',
    parentKey: '',
    routePath: '/compare',
    description: 'دکمه آیکون مقایسه روی تصویر کارت هر ملک.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 320,
  },
  {
    sectionKey: 'feature_chatbot',
    title: 'صفحه و بخش چت بات هوش مصنوعی',
    category: 'optional_feature',
    locationLabel: 'مسیر /chatbot و دسترسی منو',
    parentKey: '',
    routePath: '/chatbot',
    description: 'نمایش قابلیت گفتگوی هوشمند ملکی در رابط کاربری سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 330,
  },
  {
    sectionKey: 'feature_tools_calculator',
    title: 'بخش ماشین حساب تبدیل رهن و اجاره',
    category: 'optional_feature',
    locationLabel: 'صفحه ابزارها و مسیر /tools/calculator',
    parentKey: '',
    routePath: '/tools/calculator',
    description: 'نمایش ابزار محاسبه و تبدیل رهن به اجاره در بخش ابزارهای سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 340,
  },
  {
    sectionKey: 'feature_tools_commission',
    title: 'بخش محاسبه گر کمیسیون املاک',
    category: 'optional_feature',
    locationLabel: 'صفحه ابزارها و مسیر /tools/commission',
    parentKey: '',
    routePath: '/tools/commission',
    description: 'نمایش ابزار محاسبه حق الزحمه معاملات ملکی در سایت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 350,
  },
  {
    sectionKey: 'admin_overview',
    title: 'بخش داشبورد پنل مدیریت',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/dashboard',
    description: 'نمایش آیتم داشبورد و نمای کلی در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 400,
  },
  {
    sectionKey: 'admin_properties',
    title: 'بخش مدیریت املاک در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/properties',
    description: 'نمایش آیتم مدیریت املاک و فایل ها در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 410,
  },
  {
    sectionKey: 'admin_ads',
    title: 'بخش آگهی ها و قالب های انتشار در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/ads',
    description: 'نمایش بخش مستقل مدیریت قالب ها و ساختار متن آگهی ها در پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 415,
  },
  {
    sectionKey: 'admin_saved_locations',
    title: 'بخش مکان های ذخیره شده در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/saved-locations',
    description: 'نمایش آیتم مکان های ذخیره شده نقشه در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 420,
  },
  {
    sectionKey: 'admin_map_settings',
    title: 'بخش مدیریت و تنظیمات نقشه در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/map-settings',
    description: 'نمایش آیتم مدیریت استایل ها، تنظیمات نمایش و ابزارهای نقشه OpenFreeMap در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 425,
  },
  {
    sectionKey: 'admin_confidential',
    title: 'بخش اطلاعات محرمانه در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/private-information',
    description: 'نمایش آیتم اطلاعات محرمانه در منوی کناری پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 430,
  },
  {
    sectionKey: 'admin_coding',
    title: 'بخش انواع ملک و کدگذاری در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/categories',
    description: 'نمایش آیتم انواع ملک و کدگذاری در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 440,
  },
  {
    sectionKey: 'admin_reports',
    title: 'بخش آمار و گزارش ها در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/reports',
    description: 'نمایش آیتم آمار و گزارش ها در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 450,
  },
  {
    sectionKey: 'admin_homepage',
    title: 'بخش مدیریت صفحه اصلی در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/homepage',
    description: 'نمایش آیتم مدیریت صفحه اصلی در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 460,
  },
  {
    sectionKey: 'admin_about_contact',
    title: 'بخش تنظیمات درباره ما و تماس با ما در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/about-contact-settings',
    description: 'نمایش آیتم تنظیمات صفحات درباره ما و تماس با ما در پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 470,
  },
  {
    sectionKey: 'admin_messages',
    title: 'بخش مدیریت پیام ها و اطلاعیه ها در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/messages',
    description: 'نمایش آیتم مدیریت پیام ها، اطلاعیه ها و آموزش ها در پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 475,
  },
  {
    sectionKey: 'admin_integrations',
    title: 'بخش ارتباطات، شبکه ها و ربات ها در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/integrations',
    description: 'نمایش آیتم ربات های تلگرام و روبیکا در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 480,
  },
  {
    sectionKey: 'admin_external_connections',
    title: 'بخش مدیریت ارتباطات خارجی و پروکسی',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/external-connections',
    description: 'نمایش آیتم مدیریت ارتباطات خارجی و پروکسی تلگرام در پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 490,
  },
  {
    sectionKey: 'admin_chatbot',
    title: 'بخش تنظیمات چت بات در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/chatbot',
    description: 'نمایش آیتم تنظیمات چت بات هوش مصنوعی در منوی پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 500,
  },
  {
    sectionKey: 'admin_requests',
    title: 'بخش ثبت درخواست مشتری در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/customer-requests',
    description: 'نمایش آیتم درخواست های ثبت شده مشتریان در منوی پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 510,
  },
  {
    sectionKey: 'admin_user_logins',
    title: 'بخش ورود کاربران در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/user-logins',
    description: 'نمایش آیتم گزارش ورود و خروج کاربران در منوی پنل.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 520,
  },
  {
    sectionKey: 'admin_settings',
    title: 'بخش تنظیمات عمومی سامانه در پنل',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/settings',
    description: 'نمایش آیتم تنظیمات عمومی سامانه در منوی پنل مدیریت.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: false,
    sortOrder: 530,
  },
  {
    sectionKey: 'admin_visibility',
    title: 'بخش پنهان کردن (محافظت شده برای مدیر اصلی)',
    category: 'admin_section',
    locationLabel: 'منوی کناری پنل مدیریت',
    parentKey: '',
    routePath: '/admin/visibility',
    description: 'این بخش جهت جلوگیری از قفل شدن دسترسی مدیر اصلی همیشه برای مدیر اصلی قابل دسترسی می ماند.',
    desktopVisible: true,
    mobileVisible: true,
    isProtectedForPrimaryAdmin: true,
    sortOrder: 540,
  },
];

const VALID_PAGE_KEYS = new Set(TARGET_PAGE_CATALOG.map((p) => p.key));
const VALID_MESSAGE_TYPES = new Set<string>(MESSAGE_TYPE_CHOICES.map((c) => c.key));
const VALID_DISPLAY_MODES = new Set<string>(DISPLAY_MODE_CHOICES.map((c) => c.key));
const VALID_APPEARANCE_THEMES = new Set<string>(APPEARANCE_THEME_CHOICES.map((c) => c.key));
const VALID_AUDIENCES = new Set<string>(AUDIENCE_CHOICES.map((c) => c.key));
const VALID_BEHAVIORS = new Set<string>(BEHAVIOR_MODE_CHOICES.map((c) => c.key));
const SAFE_GUEST_TOKEN_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export function normalizeGuestToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('customer:') || cleaned.startsWith('admin:')) return null;
  if (!SAFE_GUEST_TOKEN_RE.test(cleaned)) return null;
  return cleaned;
}

export function parseCookiesHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function sanitizeSafeCtaUrl(rawUrl: unknown): { ok: true; value: string } | { ok: false; detail: string } {
  const cleaned = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!cleaned) return { ok: true, value: '' };
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return { ok: true, value: cleaned.slice(0, 320) };
  }
  try {
    const parsed = new URL(cleaned);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname) {
      return { ok: true, value: cleaned.slice(0, 320) };
    }
  } catch {
    // invalid url
  }
  return {
    ok: false,
    detail: 'لینک دکمه پیام باید مسیر داخلی (/...) یا نشانی معتبر با https:// یا http:// باشد.',
  };
}

export function parseOptionalIsoDate(
  rawVal: unknown,
  fieldLabel: string,
): { ok: true; value: string | null } | { ok: false; detail: string } {
  if (rawVal === undefined || rawVal === null || rawVal === '' || rawVal === 'null') {
    return { ok: true, value: null };
  }
  const str = String(rawVal).trim();
  if (!str) return { ok: true, value: null };
  const ms = Date.parse(str);
  if (!Number.isFinite(ms)) {
    return { ok: false, detail: `فرمت تاریخ و ساعت ${fieldLabel} معتبر نیست.` };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}

export function computeAnnouncementStatus(
  msg: { isActive: boolean; startsAt: string | null; endsAt: string | null },
  nowMs = Date.now(),
): AnnouncementPublishStatus {
  if (!msg.isActive) return 'inactive';
  if (msg.startsAt) {
    const s = Date.parse(msg.startsAt);
    if (Number.isFinite(s) && s > nowMs) return 'scheduled';
  }
  if (msg.endsAt) {
    const e = Date.parse(msg.endsAt);
    if (Number.isFinite(e) && e < nowMs) return 'expired';
  }
  return 'active';
}

export function serializeAnnouncement(msg: StoredAnnouncementMessage, nowMs = Date.now()) {
  return {
    id: msg.id,
    title: msg.title,
    body: msg.body,
    message_type: msg.messageType,
    display_mode: msg.displayMode,
    appearance_theme: msg.appearanceTheme,
    cta_label: msg.ctaLabel,
    cta_url: msg.ctaUrl,
    is_active: msg.isActive,
    starts_at: msg.startsAt,
    ends_at: msg.endsAt,
    priority: msg.priority,
    target_pages: [...msg.targetPages],
    audience: msg.audience,
    behavior_mode: msg.behaviorMode,
    dismissible: msg.dismissible,
    version: msg.version,
    view_count: msg.viewCount,
    dismiss_count: msg.dismissCount,
    publish_status: computeAnnouncementStatus(msg, nowMs),
    created_by_label: msg.createdByLabel,
    created_at: msg.createdAt,
    updated_at: msg.updatedAt,
  };
}

export function validateAnnouncementPayload(
  raw: Record<string, unknown>,
  partial: boolean,
):
  | {
      ok: true;
      data: Partial<
        Pick<
          StoredAnnouncementMessage,
          | 'title'
          | 'body'
          | 'messageType'
          | 'displayMode'
          | 'appearanceTheme'
          | 'ctaLabel'
          | 'ctaUrl'
          | 'isActive'
          | 'startsAt'
          | 'endsAt'
          | 'priority'
          | 'targetPages'
          | 'audience'
          | 'behaviorMode'
          | 'dismissible'
        >
      >;
    }
  | { ok: false; detail: string } {
  const cleaned: Record<string, unknown> = {};

  if ('title' in raw || !partial) {
    const title = String(raw.title ?? '').trim();
    if (!title) return { ok: false, detail: 'عنوان پیام الزامی است.' };
    if (title.length > 180) return { ok: false, detail: 'عنوان پیام نباید بیش از ۱۸۰ کاراکتر باشد.' };
    cleaned.title = title;
  }

  if ('body' in raw || !partial) {
    const body = String(raw.body ?? '').trim();
    if (!body) return { ok: false, detail: 'متن پیام الزامی است.' };
    if (body.length > 4000) return { ok: false, detail: 'متن پیام نباید بیش از ۴۰۰۰ کاراکتر باشد.' };
    cleaned.body = body;
  }

  if ('message_type' in raw || 'messageType' in raw || !partial) {
    const mtype = String(raw.message_type ?? raw.messageType ?? 'announcement').trim();
    if (!VALID_MESSAGE_TYPES.has(mtype)) return { ok: false, detail: 'نوع پیام معتبر نیست.' };
    cleaned.messageType = mtype as AnnouncementType;
  }

  if ('display_mode' in raw || 'displayMode' in raw || !partial) {
    const dmode = String(raw.display_mode ?? raw.displayMode ?? 'inline_card').trim();
    if (!VALID_DISPLAY_MODES.has(dmode)) return { ok: false, detail: 'نحوه نمایش پیام معتبر نیست.' };
    cleaned.displayMode = dmode as AnnouncementDisplayMode;
  }

  if ('appearance_theme' in raw || 'appearanceTheme' in raw || !partial) {
    const theme = String(raw.appearance_theme ?? raw.appearanceTheme ?? 'auto').trim();
    if (!VALID_APPEARANCE_THEMES.has(theme)) return { ok: false, detail: 'رنگ یا ظاهر انتخاب شده معتبر نیست.' };
    cleaned.appearanceTheme = theme as AnnouncementAppearanceTheme;
  }

  if ('cta_label' in raw || 'ctaLabel' in raw || !partial) {
    cleaned.ctaLabel = String(raw.cta_label ?? raw.ctaLabel ?? '').trim().slice(0, 80);
  }

  if ('cta_url' in raw || 'ctaUrl' in raw || !partial) {
    const urlRes = sanitizeSafeCtaUrl(raw.cta_url ?? raw.ctaUrl ?? '');
    if (!urlRes.ok) return urlRes;
    cleaned.ctaUrl = urlRes.value;
  }

  if ('is_active' in raw || 'isActive' in raw || !partial) {
    cleaned.isActive = Boolean(raw.is_active ?? raw.isActive ?? true);
  }

  if ('priority' in raw || !partial) {
    const rawPrio = Number(raw.priority ?? 10);
    if (!Number.isFinite(rawPrio)) return { ok: false, detail: 'اولویت پیام باید عدد صحیح باشد.' };
    cleaned.priority = Math.max(1, Math.min(999, Math.round(rawPrio)));
  }

  if ('target_pages' in raw || 'targetPages' in raw || !partial) {
    const rawPages = raw.target_pages ?? raw.targetPages;
    let pages: string[] = [];
    if (rawPages === undefined || rawPages === null) {
      pages = ['all_public'];
    } else if (Array.isArray(rawPages)) {
      pages = Array.from(
        new Set(
          rawPages
            .map((p) => String(p ?? '').trim())
            .filter((p) => VALID_PAGE_KEYS.has(p)),
        ),
      );
    } else {
      return { ok: false, detail: 'فهرست صفحات هدف باید به صورت آرایه ارسال شود.' };
    }
    if (pages.length === 0) {
      return { ok: false, detail: 'حداقل یک صفحه یا گروه صفحات برای نمایش پیام انتخاب کنید.' };
    }
    cleaned.targetPages = pages;
  }

  if ('audience' in raw || !partial) {
    const aud = String(raw.audience ?? 'all').trim();
    if (!VALID_AUDIENCES.has(aud)) return { ok: false, detail: 'مخاطب هدف پیام معتبر نیست.' };
    cleaned.audience = aud as AnnouncementAudience;
  }

  if ('behavior_mode' in raw || 'behaviorMode' in raw || !partial) {
    const beh = String(raw.behavior_mode ?? raw.behaviorMode ?? 'dismiss_forever').trim();
    if (!VALID_BEHAVIORS.has(beh)) return { ok: false, detail: 'رفتار پس از بستن پیام معتبر نیست.' };
    cleaned.behaviorMode = beh as AnnouncementBehaviorMode;
  }

  if ('dismissible' in raw || !partial) {
    cleaned.dismissible = Boolean(raw.dismissible ?? true);
  }

  if ('starts_at' in raw || 'startsAt' in raw || !partial) {
    const sRes = parseOptionalIsoDate(raw.starts_at ?? raw.startsAt, 'شروع انتشار');
    if (!sRes.ok) return sRes;
    cleaned.startsAt = sRes.value;
  }

  if ('ends_at' in raw || 'endsAt' in raw || !partial) {
    const eRes = parseOptionalIsoDate(raw.ends_at ?? raw.endsAt, 'پایان انتشار');
    if (!eRes.ok) return eRes;
    cleaned.endsAt = eRes.value;
  }

  if (cleaned.startsAt && cleaned.endsAt) {
    if (Date.parse(String(cleaned.endsAt)) <= Date.parse(String(cleaned.startsAt))) {
      return { ok: false, detail: 'تاریخ پایان انتشار باید بعد از تاریخ شروع انتشار باشد.' };
    }
  }

  return { ok: true, data: cleaned };
}

export function isPageMatched(targetPages: string[], pageKey: string): boolean {
  const cleanKey = (pageKey || 'home').trim();
  const pages = new Set(targetPages || []);
  if (pages.size === 0) return false;
  if (cleanKey === 'admin_all' || cleanKey.startsWith('admin_')) {
    return pages.has('admin_all') || pages.has(cleanKey);
  }
  if (pages.has('all_public')) return true;
  return pages.has(cleanKey);
}

export function isAudienceMatched(
  audience: AnnouncementAudience,
  opts: { isCustomer: boolean; isAdmin: boolean },
): boolean {
  if (audience === 'admins') return opts.isAdmin;
  if (audience === 'authenticated') return opts.isCustomer || opts.isAdmin;
  if (audience === 'guests') return !opts.isCustomer && !opts.isAdmin;
  return true;
}

export function filterActiveMessagesForViewer(
  messages: StoredAnnouncementMessage[],
  states: StoredAnnouncementUserState[],
  opts: {
    actorKey: string;
    pageKey: string;
    isCustomer: boolean;
    isAdmin: boolean;
    nowMs?: number;
  },
) {
  const nowMs = opts.nowMs ?? Date.now();
  const dismissedByMsgId = new Map<string, number>();
  for (const st of states) {
    if (st.actorKey === opts.actorKey) {
      dismissedByMsgId.set(st.messageId, st.dismissedVersion);
    }
  }

  const matched = messages.filter((msg) => {
    if (msg.isDeleted) return false;
    if (computeAnnouncementStatus(msg, nowMs) !== 'active') return false;
    if (!isPageMatched(msg.targetPages, opts.pageKey)) return false;
    if (!isAudienceMatched(msg.audience, { isCustomer: opts.isCustomer, isAdmin: opts.isAdmin })) {
      return false;
    }
    if (msg.behaviorMode === 'dismiss_forever') {
      const dismissedVer = dismissedByMsgId.get(msg.id) ?? 0;
      if (dismissedVer >= msg.version) return false;
    }
    return true;
  });

  matched.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return matched.map((m) => serializeAnnouncement(m, nowMs));
}

export function ensureDefaultVisibilityRules(
  existing: StoredUiVisibilityRule[] | undefined,
  timestamp: string,
): StoredUiVisibilityRule[] {
  const map = new Map<string, StoredUiVisibilityRule>();
  if (Array.isArray(existing)) {
    for (const row of existing) {
      if (row && typeof row.sectionKey === 'string' && row.sectionKey) {
        map.set(row.sectionKey, row);
      }
    }
  }
  const merged: StoredUiVisibilityRule[] = [];
  for (const seed of DEFAULT_VISIBILITY_SECTIONS) {
    const prev = map.get(seed.sectionKey);
    if (prev) {
      merged.push({
        ...prev,
        title: seed.title,
        category: seed.category,
        locationLabel: seed.locationLabel,
        parentKey: seed.parentKey,
        routePath: seed.routePath,
        description: seed.description,
        defaultDesktopVisible: seed.desktopVisible,
        defaultMobileVisible: seed.mobileVisible,
        isProtectedForPrimaryAdmin: seed.isProtectedForPrimaryAdmin,
        sortOrder: seed.sortOrder,
        desktopVisible: seed.isProtectedForPrimaryAdmin ? true : Boolean(prev.desktopVisible),
        mobileVisible: seed.isProtectedForPrimaryAdmin ? true : Boolean(prev.mobileVisible),
      });
    } else {
      merged.push({
        id: `vis-${crypto.createHash('md5').update(seed.sectionKey).digest('hex').slice(0, 12)}`,
        sectionKey: seed.sectionKey,
        title: seed.title,
        category: seed.category,
        locationLabel: seed.locationLabel,
        parentKey: seed.parentKey,
        routePath: seed.routePath,
        description: seed.description,
        desktopVisible: seed.desktopVisible,
        mobileVisible: seed.mobileVisible,
        defaultDesktopVisible: seed.desktopVisible,
        defaultMobileVisible: seed.mobileVisible,
        isProtectedForPrimaryAdmin: seed.isProtectedForPrimaryAdmin,
        sortOrder: seed.sortOrder,
        updatedByLabel: 'system',
        updatedAt: timestamp,
      });
    }
  }
  merged.sort((a, b) => a.sortOrder - b.sortOrder);
  return merged;
}

export function serializeVisibilityRule(rule: StoredUiVisibilityRule) {
  return {
    id: rule.id,
    section_key: rule.sectionKey,
    title: rule.title,
    category: rule.category,
    location_label: rule.locationLabel,
    parent_key: rule.parentKey,
    route_path: rule.routePath,
    description: rule.description,
    desktop_visible: rule.desktopVisible,
    mobile_visible: rule.mobileVisible,
    default_desktop_visible: rule.defaultDesktopVisible,
    default_mobile_visible: rule.defaultMobileVisible,
    is_protected_for_primary_admin: rule.isProtectedForPrimaryAdmin,
    sort_order: rule.sortOrder,
    updated_by_label: rule.updatedByLabel,
    updated_at: rule.updatedAt,
  };
}

export function resolveEffectiveVisibilityMap(
  rules: StoredUiVisibilityRule[],
  isPrimaryAdmin: boolean,
) {
  const byKey = new Map<string, StoredUiVisibilityRule>();
  for (const r of rules) {
    byKey.set(r.sectionKey, r);
  }

  const checkEffective = (
    key: string,
    deviceField: 'desktopVisible' | 'mobileVisible',
    visited = new Set<string>(),
  ): boolean => {
    const rule = byKey.get(key);
    if (!rule) return true;
    if (isPrimaryAdmin && rule.isProtectedForPrimaryAdmin) return true;
    if (isPrimaryAdmin && rule.category === 'admin_section') {
      return Boolean(rule[deviceField]);
    }
    if (!rule[deviceField]) return false;
    if (rule.parentKey && byKey.has(rule.parentKey) && !visited.has(key)) {
      visited.add(key);
      return checkEffective(rule.parentKey, deviceField, visited);
    }
    return true;
  };

  const mapOut: Record<string, ReturnType<typeof serializeVisibilityRule> & {
    effective_desktop_visible: boolean;
    effective_mobile_visible: boolean;
  }> = {};

  for (const rule of rules) {
    const base = serializeVisibilityRule(rule);
    mapOut[rule.sectionKey] = {
      ...base,
      effective_desktop_visible: checkEffective(rule.sectionKey, 'desktopVisible'),
      effective_mobile_visible: checkEffective(rule.sectionKey, 'mobileVisible'),
    };
  }
  return mapOut;
}
