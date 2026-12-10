import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  FileText,
  Globe,
  Hash,
  Home,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { AnnouncementHost } from '../ui/AnnouncementRenderer';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, roleLabel } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminPermissionKey, SystemLog } from '../../types/kashaneh';
import { BrandEmblem, useSiteBrand } from '../layout/BrandEmblem';

type RoutePermissionRequirement = AdminPermissionKey | 'primary_only';

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end: boolean;
  permission: RoutePermissionRequirement;
  sectionKey?: string;
}

const ADMIN_NAV: AdminNavItem[] = [
  { to: '/admin/dashboard', label: 'داشبورد', icon: LayoutDashboard, end: true, permission: 'overview', sectionKey: 'admin_overview' },
  { to: '/admin/properties', label: 'مدیریت املاک و فایل ها', icon: Building2, end: false, permission: 'properties', sectionKey: 'admin_properties' },
  { to: '/admin/saved-locations', label: 'مکان های ذخیره شده', icon: MapPin, end: true, permission: 'saved_locations', sectionKey: 'admin_saved_locations' },
  { to: '/admin/private-information', label: 'اطلاعات محرمانه', icon: Lock, end: true, permission: 'confidential', sectionKey: 'admin_confidential' },
  { to: '/admin/categories', label: 'انواع ملک و کدگذاری', icon: Hash, end: true, permission: 'coding', sectionKey: 'admin_coding' },
  { to: '/admin/reports', label: 'آمار و گزارش ها', icon: BarChart3, end: true, permission: 'reports', sectionKey: 'admin_reports' },
  { to: '/admin/homepage', label: 'مدیریت صفحه اصلی', icon: Home, end: true, permission: 'content', sectionKey: 'admin_homepage' },
  {
    to: '/admin/about-contact-settings',
    label: 'تنظیمات درباره ما و تماس با ما',
    icon: FileText,
    end: true,
    permission: 'content',
    sectionKey: 'admin_about_contact',
  },
  { to: '/admin/messages', label: 'مدیریت پیام ها', icon: Megaphone, end: true, permission: 'messages', sectionKey: 'admin_messages' },
  { to: '/admin/visibility', label: 'پنهان کردن', icon: EyeOff, end: true, permission: 'visibility', sectionKey: 'admin_visibility' },
  { to: '/admin/ads', label: 'آگهی ها و قالب های انتشار', icon: Sparkles, end: false, permission: 'ad_templates', sectionKey: 'admin_ads' },
  { to: '/admin/integrations', label: 'ارتباطات، شبکه ها و ربات ها', icon: Send, end: false, permission: 'bots', sectionKey: 'admin_integrations' },
  {
    to: '/admin/external-connections',
    label: 'مدیریت ارتباطات خارجی',
    icon: Globe,
    end: false,
    permission: 'bots',
    sectionKey: 'admin_external_connections',
  },
  { to: '/admin/chatbot', label: 'تنظیمات چت بات', icon: Bot, end: true, permission: 'chatbot', sectionKey: 'admin_chatbot' },
  { to: '/admin/customer-requests', label: 'ثبت درخواست مشتری', icon: Inbox, end: false, permission: 'requests', sectionKey: 'admin_requests' },
  { to: '/admin/user-logins', label: 'ورود کاربران', icon: Users, end: true, permission: 'user_logins', sectionKey: 'admin_user_logins' },
  { to: '/admin/settings', label: 'تنظیمات عمومی سامانه', icon: Settings, end: true, permission: 'settings', sectionKey: 'admin_settings' },
  { to: '/admin/users', label: 'حساب ها و امنیت مدیران', icon: ShieldCheck, end: false, permission: 'primary_only' },
];

const SUPPLEMENTAL_LINKS: Array<{
  to: string;
  label: string;
  anyOf: RoutePermissionRequirement[];
}> = [
  { to: '/admin/seo', label: 'سئو', anyOf: ['content'] },
  { to: '/admin/logs', label: 'لاگ سیستم', anyOf: ['settings'] },
  { to: '/admin/security', label: 'امنیت و نشست ها', anyOf: ['primary_only'] },
  { to: '/admin/media', label: 'رسانه ها', anyOf: ['content', 'properties'] },
];

function resolveRoutePermissions(pathname: string): RoutePermissionRequirement[] | null {
  if (pathname === '/admin' || pathname === '/admin/dashboard') return ['overview'];
  if (pathname.startsWith('/admin/properties')) return ['properties'];
  if (pathname.startsWith('/admin/saved-locations')) return ['saved_locations'];
  if (pathname.startsWith('/admin/private-information') || pathname.startsWith('/admin/confidential')) {
    return ['confidential'];
  }
  if (
    pathname.startsWith('/admin/categories') ||
    pathname.startsWith('/admin/coding') ||
    pathname.startsWith('/admin/pricing')
  ) {
    return ['coding'];
  }
  if (pathname.startsWith('/admin/reports')) return ['reports'];
  if (pathname.startsWith('/admin/messages')) return ['messages'];
  if (pathname.startsWith('/admin/visibility')) return ['visibility'];
  if (pathname.startsWith('/admin/ads') || pathname.startsWith('/admin/ad-templates')) {
    return ['ad_templates'];
  }
  if (
    pathname.startsWith('/admin/homepage') ||
    pathname.startsWith('/admin/about-contact-settings') ||
    pathname.startsWith('/admin/seo')
  ) {
    return ['content'];
  }
  if (pathname.startsWith('/admin/media')) return ['content', 'properties'];
  if (
    pathname.startsWith('/admin/external-connections') ||
    pathname.startsWith('/admin/telegram-proxies')
  ) {
    return ['bots', 'settings'];
  }
  if (
    pathname.startsWith('/admin/integrations') ||
    pathname.startsWith('/admin/communications') ||
    pathname.startsWith('/admin/bots')
  ) {
    return ['bots'];
  }
  if (pathname.startsWith('/admin/chatbot')) return ['chatbot'];
  if (pathname.startsWith('/admin/customer-requests')) return ['requests'];
  if (pathname.startsWith('/admin/user-logins')) return ['user_logins'];
  if (pathname.startsWith('/admin/settings') || pathname.startsWith('/admin/logs')) {
    return ['settings'];
  }
  if (pathname.startsWith('/admin/users') || pathname.startsWith('/admin/security')) {
    return ['primary_only'];
  }
  return null;
}

export function AdminLayout({
  title,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  breadcrumb?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const {
    user,
    isAuthenticated,
    isPrimaryAdmin,
    canAccessAdmin,
    hasPermission,
    verifyAdminSession,
    logout,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { brandName, brandLogoUrl } = useSiteBrand();
  const { isVisibleCurrentViewport } = useSiteExperience();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hiddenDrawerOpen, setHiddenDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentLogs, setRecentLogs] = useState<SystemLog[]>([]);

  const canViewLogs = hasPermission('settings');

  useEffect(() => {
    void verifyAdminSession();
    if (canViewLogs) {
      void kashanehApi
        .listLogs()
        .then((logs) => setRecentLogs(logs.slice(0, 5)))
        .catch(() => setRecentLogs([]));
    } else {
      setRecentLogs([]);
    }
  }, [location.pathname, verifyAdminSession, canViewLogs]);

  const permittedNavItems = useMemo(
    () => ADMIN_NAV.filter((item) => hasPermission(item.permission)),
    [hasPermission]
  );

  const visibleNavItems = useMemo(
    () =>
      permittedNavItems.filter(
        (item) =>
          !item.sectionKey ||
          item.sectionKey === 'admin_visibility' ||
          isVisibleCurrentViewport(item.sectionKey)
      ),
    [permittedNavItems, isVisibleCurrentViewport]
  );

  const primaryAdminHiddenNavItems = useMemo(
    () =>
      isPrimaryAdmin
        ? permittedNavItems.filter(
            (item) =>
              item.sectionKey &&
              item.sectionKey !== 'admin_visibility' &&
              !isVisibleCurrentViewport(item.sectionKey)
          )
        : [],
    [isPrimaryAdmin, permittedNavItems, isVisibleCurrentViewport]
  );

  const visibleSupplementalLinks = useMemo(
    () =>
      SUPPLEMENTAL_LINKS.filter((item) => item.anyOf.some((perm) => hasPermission(perm))),
    [hasPermission]
  );

  const routeRequiredPermissions = useMemo(
    () => resolveRoutePermissions(location.pathname),
    [location.pathname]
  );

  const hasCurrentRouteAccess = useMemo(() => {
    if (!canAccessAdmin || !user) return false;
    if (isPrimaryAdmin) return true;
    if (!routeRequiredPermissions) return true;
    return routeRequiredPermissions.some((perm) => hasPermission(perm));
  }, [canAccessAdmin, user, isPrimaryAdmin, routeRequiredPermissions, hasPermission]);

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  if (!canAccessAdmin || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-[#050B16]">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#0B1F3A] dark:text-white">
            عدم دسترسی به پنل مدیریت
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
            نقش کاربری شما ({user ? roleLabel(user.role) : 'کاربر'}) مجوز ورود به بخش مدیریتی
            املاک کاشانه را ندارد.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/">
              <Button>بازگشت به سایت</Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                logout();
                navigate('/admin/login');
              }}
            >
              ورود مدیر سیستم
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    showToast('خروج از پنل مدیریت', 'نشست مدیریتی با موفقیت بسته شد.', 'info');
    navigate('/admin/login');
  };

  const firstPermittedPath = visibleNavItems[0]?.to || '/';

  const renderSidebarContent = (isDesktopCollapsed: boolean) => (
    <div className="flex min-h-full flex-col justify-between bg-[#0B1F3A] text-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link
            to={firstPermittedPath}
            className="flex items-center gap-2.5 overflow-hidden text-base font-extrabold"
          >
            <BrandEmblem
              logoUrl={brandLogoUrl}
              brandName={brandName}
              variant="dark"
              sizeClassName="h-7 w-7"
            />
            {!isDesktopCollapsed && (
              <span className="truncate">
                {brandName === 'املاک کاشانه' ? 'مدیریت کاشانه' : brandName}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={isDesktopCollapsed ? 'باز کردن منوی کناری' : 'جمع کردن منوی کناری'}
            className="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 lg:flex"
          >
            {isDesktopCollapsed ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="بستن منو"
            className="rounded-lg p-1 text-slate-300 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="بخش های مجاز مدیریت" className="space-y-1 p-3">
          {visibleNavItems.length > 0 ? (
            visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isDashboardRoot =
                item.to === '/admin/dashboard' && location.pathname === '/admin';
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={isDesktopCollapsed ? item.label : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
                      isDesktopCollapsed && 'justify-center px-2',
                      isActive || isDashboardRoot
                        ? 'bg-[#C59B27] text-[#060F1D] font-bold shadow-xs'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isDesktopCollapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })
          ) : (
            !isDesktopCollapsed && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200">
                هنوز هیچ بخش مدیریتی برای این حساب فعال نشده است. با مدیر اصلی تماس بگیرید.
              </div>
            )
          )}
        </nav>

        {!isDesktopCollapsed && primaryAdminHiddenNavItems.length > 0 && (
          <div className="mx-3 mt-1 rounded-xl border border-white/10 bg-white/5 text-xs">
            <button
              type="button"
              onClick={() => setHiddenDrawerOpen((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-slate-300 hover:text-white"
            >
              <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                <EyeOff className="h-3.5 w-3.5" />
                <span>بخش های پنهان شده ({primaryAdminHiddenNavItems.length})</span>
              </span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform',
                  hiddenDrawerOpen && 'rotate-180'
                )}
              />
            </button>
            {hiddenDrawerOpen && (
              <div className="space-y-1 border-t border-white/10 p-2">
                {primaryAdminHiddenNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition',
                          isActive
                            ? 'bg-[#C59B27] font-bold text-[#060F1D]'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        )
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {!isDesktopCollapsed && visibleSupplementalLinks.length > 0 && (
          <div className="mx-3 mt-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-300">
            <p className="font-semibold text-[#E2C265]">ابزارهای تکمیلی پنل</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {visibleSupplementalLinks.map((item, idx) => (
                <React.Fragment key={item.to}>
                  {idx > 0 && <span>·</span>}
                  <Link to={item.to} className="underline hover:text-white">
                    {item.label}
                  </Link>
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3.5">
        {!isDesktopCollapsed && (
          <div className="mb-3">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="text-xs text-[#E2C265]">
              {isPrimaryAdmin ? 'مدیر اصلی سامانه' : `${roleLabel(user.role)} (مدیر فرعی)`}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Link to="/" title="مشاهده وب سایت">
            <Button
              variant="outline"
              size="sm"
              className={cn(
                'w-full border-white/20 bg-white/5 text-white hover:bg-white/15',
                isDesktopCollapsed ? 'justify-center px-0' : 'justify-start'
              )}
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              {!isDesktopCollapsed && <span>مشاهده وب سایت</span>}
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            title="خروج"
            className={cn(
              'w-full font-semibold text-rose-400 hover:bg-rose-500/15 hover:text-rose-300',
              isDesktopCollapsed ? 'justify-center px-0' : 'justify-start'
            )}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!isDesktopCollapsed && <span>خروج</span>}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#050B16] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 bg-[#0B1F3A] text-white transition-all duration-200 lg:block',
          collapsed ? 'w-[74px]' : 'w-68'
        )}
      >
        <div className="sticky top-0 h-dvh overflow-y-auto bg-[#0B1F3A]">
          {renderSidebarContent(collapsed)}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 h-dvh w-72 max-w-full overflow-y-auto bg-[#0B1F3A] text-white">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-[#0B172A]/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="باز کردن منوی مدیریت"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden dark:border-slate-800 dark:text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                پنل مدیریت کاشانه {breadcrumb ? `/ ${breadcrumb}` : ''}
              </p>
              <h1 className="truncate text-base font-bold text-[#0B1F3A] sm:text-lg dark:text-white">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {canViewLogs && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((p) => !p)}
                  aria-label="اعلان ها"
                  className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D]"
                >
                  <Bell className="h-4 w-4" />
                  {recentLogs.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#C59B27]" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute left-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-[#0B172A]">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                        آخرین رویدادهای پنل
                      </span>
                      <Link
                        to="/admin/logs"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-semibold text-[#C59B27] hover:underline"
                      >
                        مشاهده همه
                      </Link>
                    </div>
                    <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                      {recentLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-[#060F1D]"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {log.action}
                          </p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">{log.details}</p>
                          <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
                            {formatDateTimeFa(log.timestamp)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#D4AF37]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            {hasCurrentRouteAccess ? actions : null}
          </div>
        </header>

        <AnnouncementHost pageKey="admin_all" slot="top_bar" />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <AnnouncementHost pageKey="admin_all" slot="inline" containerClassName="mb-5" />
          <AnnouncementHost pageKey="admin_all" slot="modal" />
          {hasCurrentRouteAccess ? (
            children
          ) : (
            <div className="mx-auto my-12 max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#0B1F3A] dark:text-white">
                عدم دسترسی به این بخش
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                حساب مدیریتی شما مجوز دسترسی به این صفحه را ندارد. در صورت نیاز از مدیر اصلی سامانه
                بخواهید مجوز مربوطه را در بخش «حساب ها و امنیت مدیران» فعال کند.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {visibleNavItems.length > 0 ? (
                  <Button onClick={() => navigate(firstPermittedPath)}>
                    انتقال به بخش مجاز ({visibleNavItems[0].label})
                  </Button>
                ) : (
                  <Button onClick={() => navigate('/')}>بازگشت به صفحه اصلی سایت</Button>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
