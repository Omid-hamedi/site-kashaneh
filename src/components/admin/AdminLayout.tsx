import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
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
  FolderOpen,
  Globe,
  Hash,
  Home,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Pin,
  PinOff,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Wrench,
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
import { getCachedAdminPanelBg, kashanehApi } from '../../services/kashanehApi';
import type { AdminPanelPreferences, AdminPermissionKey, SystemLog } from '../../types/kashaneh';
import { BrandEmblem, useSiteBrand } from '../layout/BrandEmblem';

export type RoutePermissionRequirement = AdminPermissionKey | 'primary_only';

export interface AdminNavItem {
  id: string;
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end: boolean;
  permission: RoutePermissionRequirement;
  sectionKey?: string;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { id: 'dashboard', to: '/admin/dashboard', label: 'داشبورد', icon: LayoutDashboard, end: true, permission: 'overview', sectionKey: 'admin_overview' },
  { id: 'properties', to: '/admin/properties', label: 'مدیریت املاک و فایل ها', icon: Building2, end: false, permission: 'properties', sectionKey: 'admin_properties' },
  { id: 'map_settings', to: '/admin/map-settings', label: 'مدیریت و تنظیمات نقشه', icon: MapIcon, end: true, permission: 'map_settings', sectionKey: 'admin_map_settings' },
  { id: 'saved_locations', to: '/admin/saved-locations', label: 'مکان های ذخیره شده', icon: MapPin, end: true, permission: 'saved_locations', sectionKey: 'admin_saved_locations' },
  { id: 'private_information', to: '/admin/private-information', label: 'اطلاعات محرمانه', icon: Lock, end: true, permission: 'confidential', sectionKey: 'admin_confidential' },
  { id: 'categories', to: '/admin/categories', label: 'انواع ملک و کدگذاری', icon: Hash, end: true, permission: 'coding', sectionKey: 'admin_coding' },
  { id: 'reports', to: '/admin/reports', label: 'آمار و گزارش ها', icon: BarChart3, end: true, permission: 'reports', sectionKey: 'admin_reports' },
  { id: 'homepage', to: '/admin/homepage', label: 'مدیریت صفحه اصلی', icon: Home, end: true, permission: 'content', sectionKey: 'admin_homepage' },
  {
    id: 'active_areas',
    to: '/admin/active-areas',
    label: 'محدوده های دارای فایل فعال',
    icon: MapPin,
    end: true,
    permission: 'content',
    sectionKey: 'admin_homepage',
  },
  {
    id: 'about_contact',
    to: '/admin/about-contact-settings',
    label: 'تنظیمات درباره ما و تماس با ما',
    icon: FileText,
    end: true,
    permission: 'content',
    sectionKey: 'admin_about_contact',
  },
  {
    id: 'site_content',
    to: '/admin/site-content',
    label: 'مدیریت محتوای سایت',
    icon: FileText,
    end: true,
    permission: 'content',
    sectionKey: 'admin_site_content',
  },
  { id: 'messages', to: '/admin/messages', label: 'مدیریت پیام ها', icon: Megaphone, end: true, permission: 'messages', sectionKey: 'admin_messages' },
  { id: 'visibility', to: '/admin/visibility', label: 'پنهان کردن', icon: EyeOff, end: true, permission: 'visibility', sectionKey: 'admin_visibility' },
  { id: 'ads', to: '/admin/ads', label: 'آگهی ها و قالب های انتشار', icon: Sparkles, end: false, permission: 'ad_templates', sectionKey: 'admin_ads' },
  { id: 'integrations', to: '/admin/integrations', label: 'ارتباطات، شبکه ها و ربات ها', icon: Send, end: false, permission: 'bots', sectionKey: 'admin_integrations' },
  {
    id: 'external_connections',
    to: '/admin/external-connections',
    label: 'مدیریت ارتباطات خارجی',
    icon: Globe,
    end: false,
    permission: 'bots',
    sectionKey: 'admin_external_connections',
  },
  { id: 'chatbot', to: '/admin/chatbot', label: 'تنظیمات چت بات', icon: Bot, end: true, permission: 'chatbot', sectionKey: 'admin_chatbot' },
  { id: 'customer_requests', to: '/admin/customer-requests', label: 'ثبت درخواست مشتری', icon: Inbox, end: false, permission: 'requests', sectionKey: 'admin_requests' },
  { id: 'user_logins', to: '/admin/user-logins', label: 'ورود کاربران', icon: Users, end: true, permission: 'user_logins', sectionKey: 'admin_user_logins' },
  { id: 'registered_users', to: '/admin/registered-users', label: 'کاربران ثبت نام شده', icon: Users, end: true, permission: 'user_logins', sectionKey: 'admin_user_logins' },
  { id: 'panel_layout', to: '/admin/panel-layout', label: 'مدیریت چیدمان پنل', icon: LayoutGrid, end: true, permission: 'panel_layout', sectionKey: 'admin_panel_layout' },
  { id: 'settings', to: '/admin/settings', label: 'تنظیمات عمومی سامانه', icon: Settings, end: true, permission: 'settings', sectionKey: 'admin_settings' },
  { id: 'users', to: '/admin/users', label: 'حساب ها و امنیت مدیران', icon: ShieldCheck, end: false, permission: 'primary_only' },
];

interface SupplementalToolItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  anyOf: RoutePermissionRequirement[];
}

interface SupplementalCategory {
  id: string;
  title: string;
  items: SupplementalToolItem[];
}

const SUPPLEMENTAL_CATEGORIES: SupplementalCategory[] = [
  {
    id: 'content_seo',
    title: 'محتوا و سئو',
    items: [
      { to: '/admin/seo', label: 'مرکز سئو و نقشه سایت', icon: Search, anyOf: ['content'] },
      { to: '/admin/media', label: 'آرشیو عکس و ویدیو', icon: FolderOpen, anyOf: ['content', 'properties'] },
    ],
  },
  {
    id: 'system_security',
    title: 'سیستم و امنیت',
    items: [
      { to: '/admin/logs', label: 'لاگ های سامانه', icon: Activity, anyOf: ['settings'] },
      { to: '/admin/log-cleanup', label: 'مدیریت و پاک سازی لاگ ها', icon: Trash2, anyOf: ['settings'] },
      { to: '/admin/data-purge', label: 'مدیریت پاک سازی اطلاعات', icon: Trash2, anyOf: ['data_purge'] },
      { to: '/admin/security', label: 'امنیت و نشست ها', icon: ShieldAlert, anyOf: ['primary_only'] },
    ],
  },
  {
    id: 'personalization',
    title: 'شخصی سازی پنل',
    items: [
      { to: '/admin/panel-layout', label: 'چیدمان و سنجاق بخش ها', icon: LayoutGrid, anyOf: ['panel_layout'] },
    ],
  },
];

function resolveRoutePermissions(pathname: string): RoutePermissionRequirement[] | null {
  if (pathname === '/admin' || pathname === '/admin/dashboard') return ['overview'];
  if (pathname.startsWith('/admin/properties')) return ['properties'];
  if (pathname.startsWith('/admin/map-settings')) return ['map_settings'];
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
    pathname.startsWith('/admin/active-areas') ||
    pathname.startsWith('/admin/about-contact-settings') ||
    pathname.startsWith('/admin/site-content') ||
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
  if (pathname.startsWith('/admin/user-logins') || pathname.startsWith('/admin/registered-users')) return ['user_logins'];
  if (pathname.startsWith('/admin/panel-layout')) return ['panel_layout'];
  if (pathname.startsWith('/admin/data-purge')) return ['data_purge'];
  if (
    pathname.startsWith('/admin/settings') ||
    pathname.startsWith('/admin/logs') ||
    pathname.startsWith('/admin/log-cleanup')
  ) {
    return ['settings'];
  }
  if (pathname.startsWith('/admin/users') || pathname.startsWith('/admin/security')) {
    return ['primary_only'];
  }
  return null;
}

const DEFAULT_PREFERENCES: AdminPanelPreferences = {
  pinnedDrawers: [],
  layoutConfig: {
    order: [],
    hiddenSections: [],
    groups: [],
    drawerGroups: {},
  },
};

const ADMIN_SIDEBAR_STORAGE_KEY = 'kashaneh_admin_sidebar_state_v1';

interface AdminSidebarPersistedState {
  scrollTop: number;
  collapsed: boolean;
  hiddenDrawerOpen: boolean;
  toolsDrawerOpen?: boolean;
  openToolCategories: Record<string, boolean>;
  collapsedGroups: Record<string, boolean>;
}

const DEFAULT_SIDEBAR_STATE: AdminSidebarPersistedState = {
  scrollTop: 0,
  collapsed: false,
  hiddenDrawerOpen: false,
  openToolCategories: {
    content_seo: true,
    system_security: true,
    personalization: false,
  },
  collapsedGroups: {},
};

let adminSidebarMemoryState: AdminSidebarPersistedState | null = null;

function readSavedAdminSidebarState(): AdminSidebarPersistedState {
  if (adminSidebarMemoryState) return adminSidebarMemoryState;
  try {
    const raw = window.sessionStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminSidebarPersistedState>;
      const hydrated: AdminSidebarPersistedState = {
        scrollTop: typeof parsed.scrollTop === 'number' && parsed.scrollTop >= 0 ? parsed.scrollTop : 0,
        collapsed: Boolean(parsed.collapsed),
        hiddenDrawerOpen: Boolean(parsed.hiddenDrawerOpen),
        toolsDrawerOpen:
          typeof parsed.toolsDrawerOpen === 'boolean' ? parsed.toolsDrawerOpen : undefined,
        openToolCategories: {
          ...DEFAULT_SIDEBAR_STATE.openToolCategories,
          ...(parsed.openToolCategories ?? {}),
        },
        collapsedGroups: { ...(parsed.collapsedGroups ?? {}) },
      };
      adminSidebarMemoryState = hydrated;
      return hydrated;
    }
  } catch {
    // ignore storage read failures
  }
  adminSidebarMemoryState = {
    ...DEFAULT_SIDEBAR_STATE,
    openToolCategories: { ...DEFAULT_SIDEBAR_STATE.openToolCategories },
    collapsedGroups: {},
  };
  return adminSidebarMemoryState;
}

function writeSavedAdminSidebarState(next: Partial<AdminSidebarPersistedState>) {
  const merged: AdminSidebarPersistedState = {
    ...readSavedAdminSidebarState(),
    ...next,
  };
  adminSidebarMemoryState = merged;
  try {
    window.sessionStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage write failures
  }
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

  const initialSidebarState = useMemo(() => readSavedAdminSidebarState(), []);
  const isToolRoute = ['/admin/seo', '/admin/media', '/admin/logs', '/admin/log-cleanup', '/admin/security', '/admin/data-purge'].some(
    (p) => location.pathname.startsWith(p)
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialSidebarState.collapsed);
  const [hiddenDrawerOpen, setHiddenDrawerOpen] = useState(initialSidebarState.hiddenDrawerOpen);
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState<boolean>(
    () => initialSidebarState.toolsDrawerOpen ?? isToolRoute
  );
  const [openToolCategories, setOpenToolCategories] = useState<Record<string, boolean>>(
    () => initialSidebarState.openToolCategories
  );
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    () => initialSidebarState.collapsedGroups
  );
  const desktopSidebarRef = useRef<HTMLDivElement | null>(null);
  const mobileSidebarRef = useRef<HTMLElement | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentLogs, setRecentLogs] = useState<SystemLog[]>([]);
  const [panelPrefs, setPanelPrefs] = useState<AdminPanelPreferences>(DEFAULT_PREFERENCES);
  const [panelPrefsLoaded, setPanelPrefsLoaded] = useState(false);
  const [panelBgPreview, setPanelBgPreview] = useState<string | null>(null);
  const [updatingPin, setUpdatingPin] = useState<string | null>(null);

  useEffect(() => {
    writeSavedAdminSidebarState({
      collapsed,
      hiddenDrawerOpen,
      toolsDrawerOpen,
      openToolCategories,
      collapsedGroups,
    });
  }, [collapsed, hiddenDrawerOpen, toolsDrawerOpen, openToolCategories, collapsedGroups]);

  const handleSidebarScroll = useCallback((scrollTop: number) => {
    writeSavedAdminSidebarState({ scrollTop });
  }, []);

  useLayoutEffect(() => {
    const savedScrollTop = readSavedAdminSidebarState().scrollTop;
    if (desktopSidebarRef.current && Math.abs(desktopSidebarRef.current.scrollTop - savedScrollTop) > 1) {
      desktopSidebarRef.current.scrollTop = savedScrollTop;
    }
    if (
      sidebarOpen &&
      mobileSidebarRef.current &&
      Math.abs(mobileSidebarRef.current.scrollTop - savedScrollTop) > 1
    ) {
      mobileSidebarRef.current.scrollTop = savedScrollTop;
    }
  }, [
    location.pathname,
    panelPrefsLoaded,
    collapsed,
    hiddenDrawerOpen,
    toolsDrawerOpen,
    openToolCategories,
    collapsedGroups,
    sidebarOpen,
  ]);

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

  useEffect(() => {
    if (!canAccessAdmin) return;
    let active = true;
    void kashanehApi
      .getPanelPreferences()
      .then((prefs) => {
        if (active) {
          setPanelPrefs(prefs);
          setPanelPrefsLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setPanelPrefs(DEFAULT_PREFERENCES);
          setPanelPrefsLoaded(true);
        }
      });

    const handlePrefsUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminPanelPreferences>).detail;
      if (detail) {
        setPanelPrefs(detail);
        setPanelPrefsLoaded(true);
        setPanelBgPreview(null);
      }
    };
    const handleBgPreview = (ev: Event) => {
      const detail = (ev as CustomEvent<{ color: string | null }>).detail;
      if (detail && 'color' in detail) {
        setPanelBgPreview(detail.color);
      }
    };
    window.addEventListener('kashaneh:panel-preferences-updated', handlePrefsUpdate);
    window.addEventListener('kashaneh:panel-bg-preview', handleBgPreview);
    return () => {
      active = false;
      window.removeEventListener('kashaneh:panel-preferences-updated', handlePrefsUpdate);
      window.removeEventListener('kashaneh:panel-bg-preview', handleBgPreview);
    };
  }, [canAccessAdmin, user?.id]);

  const effectivePanelBg = useMemo(() => {
    if (panelBgPreview !== null) return panelBgPreview;
    if (panelPrefsLoaded) return panelPrefs.layoutConfig.panelBackgroundColor ?? '';
    return getCachedAdminPanelBg(user?.id);
  }, [panelBgPreview, panelPrefsLoaded, panelPrefs.layoutConfig.panelBackgroundColor, user?.id]);

  // Step 1: Strict RBAC filtering BEFORE applying any personal ordering, pinning, or grouping
  const permittedNavItems = useMemo(
    () => ADMIN_NAV.filter((item) => hasPermission(item.permission)),
    [hasPermission]
  );

  // Step 2: Global visibility filtering
  const viewportPermittedNavItems = useMemo(
    () =>
      permittedNavItems.filter(
        (item) =>
          !item.sectionKey ||
          item.sectionKey === 'admin_visibility' ||
          item.sectionKey === 'admin_panel_layout' ||
          isVisibleCurrentViewport(item.sectionKey)
      ),
    [permittedNavItems, isVisibleCurrentViewport]
  );

  // Step 3: Apply per-admin custom order and personal hiddenSections ONLY over permitted drawers
  const orderedPermittedItems = useMemo(() => {
    const order = panelPrefs.layoutConfig.order ?? [];
    if (order.length === 0) return viewportPermittedNavItems;
    const rank = new Map<string, number>();
    order.forEach((key, idx) => rank.set(key, idx));
    return [...viewportPermittedNavItems].sort((a, b) => {
      const ra = rank.get(a.to) ?? rank.get(a.id) ?? 9999;
      const rb = rank.get(b.to) ?? rank.get(b.id) ?? 9999;
      if (ra !== rb) return ra - rb;
      return viewportPermittedNavItems.indexOf(a) - viewportPermittedNavItems.indexOf(b);
    });
  }, [viewportPermittedNavItems, panelPrefs.layoutConfig.order]);

  const hiddenPersonalSet = useMemo(
    () => new Set(panelPrefs.layoutConfig.hiddenSections ?? []),
    [panelPrefs.layoutConfig.hiddenSections]
  );

  const visibleNavItems = useMemo(
    () =>
      orderedPermittedItems.filter(
        (item) =>
          item.to === '/admin/panel-layout' ||
          (!hiddenPersonalSet.has(item.to) && !hiddenPersonalSet.has(item.id))
      ),
    [orderedPermittedItems, hiddenPersonalSet]
  );

  const pinnedSet = useMemo(() => new Set(panelPrefs.pinnedDrawers ?? []), [panelPrefs.pinnedDrawers]);

  // Strict RBAC invariant: pinned list is intersected with permitted visible drawers
  const pinnedNavItems = useMemo(
    () => visibleNavItems.filter((item) => pinnedSet.has(item.to) || pinnedSet.has(item.id)),
    [visibleNavItems, pinnedSet]
  );

  const primaryAdminHiddenNavItems = useMemo(
    () =>
      isPrimaryAdmin
        ? permittedNavItems.filter(
            (item) =>
              item.sectionKey &&
              item.sectionKey !== 'admin_visibility' &&
              item.sectionKey !== 'admin_panel_layout' &&
              !isVisibleCurrentViewport(item.sectionKey)
          )
        : [],
    [isPrimaryAdmin, permittedNavItems, isVisibleCurrentViewport]
  );

  // Custom group layout calculation (only over visible permitted drawers)
  const groupedSections = useMemo(() => {
    const customGroups = panelPrefs.layoutConfig.groups ?? [];
    const drawerGroups = panelPrefs.layoutConfig.drawerGroups ?? {};
    const validGroupIds = new Set(customGroups.map((g) => g.id));

    const ungrouped: AdminNavItem[] = [];
    const byGroup = new Map<string, AdminNavItem[]>();
    for (const g of customGroups) byGroup.set(g.id, []);

    for (const item of visibleNavItems) {
      const gid = drawerGroups[item.to] ?? drawerGroups[item.id];
      if (gid && validGroupIds.has(gid)) {
        byGroup.get(gid)!.push(item);
      } else {
        ungrouped.push(item);
      }
    }

    return {
      ungrouped,
      groups: customGroups
        .map((g) => ({ ...g, items: byGroup.get(g.id) ?? [] }))
        .filter((g) => g.items.length > 0),
    };
  }, [visibleNavItems, panelPrefs.layoutConfig.groups, panelPrefs.layoutConfig.drawerGroups]);

  const visibleSupplementalCategories = useMemo(
    () =>
      SUPPLEMENTAL_CATEGORIES.map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => item.anyOf.some((perm) => hasPermission(perm))),
      })).filter((cat) => cat.items.length > 0),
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

  const handleTogglePin = useCallback(
    async (e: React.MouseEvent, item: AdminNavItem) => {
      e.preventDefault();
      e.stopPropagation();
      const key = item.to;
      const current = panelPrefs.pinnedDrawers ?? [];
      const isPinned = current.includes(key) || current.includes(item.id);
      const nextPinned = isPinned
        ? current.filter((x) => x !== key && x !== item.id)
        : [...current, key];
      setUpdatingPin(key);
      try {
        const updated = await kashanehApi.updatePanelPreferences({ pinnedDrawers: nextPinned });
        setPanelPrefs(updated);
      } catch (err) {
        showToast(
          'خطا در ذخیره سنجاق',
          err instanceof Error ? err.message : 'بروزرسانی سنجاق انجام نشد.',
          'error'
        );
      } finally {
        setUpdatingPin(null);
      }
    },
    [panelPrefs.pinnedDrawers, showToast]
  );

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

  const firstPermittedPath = visibleNavItems[0]?.to || viewportPermittedNavItems[0]?.to || '/';

  const renderDrawerRow = (item: AdminNavItem, isDesktopCollapsed: boolean, compact = false) => {
    const Icon = item.icon;
    const isDashboardRoot = item.to === '/admin/dashboard' && location.pathname === '/admin';
    const isPinned = pinnedSet.has(item.to) || pinnedSet.has(item.id);

    return (
      <div key={`${compact ? 'pin-' : ''}${item.to}`} className="group relative flex items-center gap-1">
        <NavLink
          to={item.to}
          end={item.end}
          title={isDesktopCollapsed ? item.label : undefined}
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) =>
            cn(
              'flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 transition-colors whitespace-nowrap',
              compact ? 'py-2 text-xs font-medium' : 'py-2.5 text-sm font-medium',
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

        {!isDesktopCollapsed && (
          <button
            type="button"
            disabled={updatingPin === item.to}
            onClick={(e) => void handleTogglePin(e, item)}
            title={isPinned ? 'حذف از سنجاق شده ها' : 'سنجاق به بالای پنل'}
            aria-label={isPinned ? `برداشتن سنجاق ${item.label}` : `سنجاق ${item.label}`}
            className={cn(
              'shrink-0 cursor-pointer rounded-lg p-1.5 transition',
              isPinned
                ? 'text-[#E2C265] hover:bg-white/10'
                : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white focus:opacity-100'
            )}
          >
            {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
    );
  };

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

        {/* Pinned Drawers Zone */}
        {!isDesktopCollapsed && pinnedNavItems.length > 0 && (
          <div className="mx-3 mt-3 rounded-xl border border-[#C59B27]/35 bg-[#C59B27]/10 p-2.5">
            <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-bold text-[#E2C265]">
              <span className="flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5" />
                بخش های سنجاق شده
              </span>
              <span className="rounded-full bg-[#C59B27]/25 px-1.5 py-0.5 text-[10px]">
                {pinnedNavItems.length}
              </span>
            </div>
            <div className="space-y-1">
              {pinnedNavItems.map((item) => renderDrawerRow(item, false, true))}
            </div>
          </div>
        )}

        <nav aria-label="بخش های مجاز مدیریت" className="space-y-2 p-3">
          {visibleNavItems.length > 0 ? (
            <>
              {groupedSections.ungrouped.length > 0 && (
                <div className="space-y-1">
                  {groupedSections.ungrouped.map((item) =>
                    renderDrawerRow(item, isDesktopCollapsed)
                  )}
                </div>
              )}

              {groupedSections.groups.map((grp) => {
                const isGroupCollapsed = Boolean(collapsedGroups[grp.id]);
                return (
                  <div
                    key={grp.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-1.5"
                  >
                    {!isDesktopCollapsed && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [grp.id]: !isGroupCollapsed,
                          }))
                        }
                        className="mb-1 flex w-full cursor-pointer items-center justify-between px-2 py-1 text-[11px] font-bold text-[#E2C265] hover:text-white"
                      >
                        <span className="truncate">{grp.title}</span>
                        <ChevronDown
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 transition-transform',
                            isGroupCollapsed && 'rotate-180'
                          )}
                        />
                      </button>
                    )}
                    {(!isGroupCollapsed || isDesktopCollapsed) && (
                      <div className="space-y-1">
                        {grp.items.map((item) => renderDrawerRow(item, isDesktopCollapsed))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            !isDesktopCollapsed && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200">
                هنوز هیچ بخش مدیریتی برای این حساب فعال یا نمایان نیست.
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

        {/* Categorized Collapsible Supplemental Tools Drawer */}
        {!isDesktopCollapsed && visibleSupplementalCategories.length > 0 && (
          <div className="mx-3 mt-2 overflow-hidden rounded-xl border border-white/10 bg-white/5 text-xs text-slate-300">
            <button
              type="button"
              onClick={() => setToolsDrawerOpen((prev) => !prev)}
              aria-expanded={toolsDrawerOpen}
              className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-right transition hover:bg-white/5"
            >
              <span className="flex items-center gap-2 font-bold text-[#E2C265]">
                <Wrench className="h-3.5 w-3.5" />
                <span>ابزارهای تکمیلی پنل</span>
              </span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 text-slate-300 transition-transform',
                  toolsDrawerOpen && 'rotate-180'
                )}
              />
            </button>

            {toolsDrawerOpen && (
              <div className="space-y-2 border-t border-white/10 p-2">
                {visibleSupplementalCategories.map((cat) => {
                  const catOpen = openToolCategories[cat.id] !== false;
                  return (
                    <div key={cat.id} className="rounded-lg bg-[#08162C]/70 p-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenToolCategories((prev) => ({
                            ...prev,
                            [cat.id]: !catOpen,
                          }))
                        }
                        className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                      >
                        <span>{cat.title}</span>
                        <ChevronDown
                          className={cn('h-3 w-3 transition-transform', catOpen && 'rotate-180')}
                        />
                      </button>
                      {catOpen && (
                        <div className="mt-1 space-y-1">
                          {cat.items.map((tool) => {
                            const ToolIcon = tool.icon;
                            return (
                              <NavLink
                                key={tool.to}
                                to={tool.to}
                                onClick={() => setSidebarOpen(false)}
                                className={({ isActive }) =>
                                  cn(
                                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition',
                                    isActive
                                      ? 'bg-[#C59B27] font-bold text-[#060F1D]'
                                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                                  )
                                }
                              >
                                <ToolIcon className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{tool.label}</span>
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3.5">
        {!isDesktopCollapsed && (
          <div className="mb-3">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="text-xs text-[#E2C265]">
              {isPrimaryAdmin
                ? 'مدیر اصلی سامانه'
                : user.customRoleName
                  ? `${user.customRoleName} (${roleLabel(user.role)})`
                  : `${roleLabel(user.role)} (مدیر فرعی)`}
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
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#F3F5F7] text-slate-900 dark:bg-[#040A14] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 bg-[#0B1F3A] text-white transition-all duration-200 lg:block',
          collapsed ? 'w-[74px]' : 'w-68'
        )}
      >
        <div
          ref={desktopSidebarRef}
          onScroll={(e) => handleSidebarScroll(e.currentTarget.scrollTop)}
          className="sticky top-0 h-dvh overflow-y-auto bg-[#0B1F3A]"
        >
          {renderSidebarContent(collapsed)}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside
            ref={mobileSidebarRef}
            onScroll={(e) => handleSidebarScroll(e.currentTarget.scrollTop)}
            className="relative z-10 h-dvh w-72 max-w-full overflow-y-auto bg-[#0B1F3A] text-white"
          >
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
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

        <main
          className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-6 lg:p-8 transition-colors duration-200"
          style={effectivePanelBg ? { backgroundColor: effectivePanelBg } : undefined}
        >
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
