import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  GitCompareArrows,
  Heart,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCompare } from '../../contexts/CompareContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  dealTypeLabel,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import { BrandEmblem, useSiteBrand } from './BrandEmblem';
import type { PropertyCategorySlug } from '../../types/kashaneh';

interface CategoryDropdownProps {
  mode: 'all' | 'special';
  onNavigate?: () => void;
}

const MOBILE_TOPIC_DROPDOWN_LINKS = [
  { to: '/properties', label: 'ملک ها' },
  { to: '/properties/special', label: 'ملک های ویژه' },
  { to: '/submit-ad', label: 'ثبت آگهی' },
  { to: '/chatbot', label: 'مشاور هوشمند کاشانه' },
  { to: '/contact', label: 'تماس با ما' },
  { to: '/about', label: 'درباره ما' },
] as const;

function CategoryDropdownPanel({
  mode,
  onNavigate,
  showDeals,
}: CategoryDropdownProps & { showDeals: boolean }) {
  const [hoveredCategory, setHoveredCategory] = useState<PropertyCategorySlug>('apartment');
  const basePath = mode === 'special' ? '/properties/special' : '/properties';
  const allowedDeals = allowedDealTypesForCategory(hoveredCategory);

  return (
    <div className="absolute right-0 top-full pt-2 z-50">
      <div
        className={cn(
          'flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0B172A]',
          showDeals ? 'w-[440px]' : 'w-[240px]'
        )}
      >
        {/* Right Column: 6 Categories in exact order */}
        <div
          className={cn(
            'p-2 dark:border-slate-800 dark:bg-[#060F1D]',
            showDeals ? 'w-1/2 border-l border-slate-100 bg-slate-50/60' : 'w-full'
          )}
        >
          <p className="px-3 py-1.5 text-[11px] font-bold text-slate-400">
            {mode === 'special' ? 'دسته بندی ملک های ویژه' : 'دسته بندی ملک ها'}
          </p>
          <ul className="space-y-0.5">
            {ORDERED_CATEGORIES.map((cat) => {
              const targetUrl =
                mode === 'special'
                  ? `/properties/special?category=${cat.slug}`
                  : `/properties/category/${cat.slug}`;
              const isSelected = hoveredCategory === cat.slug;
              return (
                <li key={cat.slug}>
                  <Link
                    to={targetUrl}
                    onMouseEnter={() => setHoveredCategory(cat.slug)}
                    onClick={onNavigate}
                    className={cn(
                      'flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors',
                      isSelected
                        ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                        : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-[#11223D]'
                    )}
                  >
                    <span>{cat.label}</span>
                    <ChevronLeft className="h-3.5 w-3.5 opacity-75" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Left Column: Allowed deal types for selected category */}
        {showDeals && (
          <div className="w-1/2 p-3">
            <p className="px-2 py-1 text-[11px] font-bold text-[#C59B27]">
              نوع معامله در {ORDERED_CATEGORIES.find((c) => c.slug === hoveredCategory)?.label}
            </p>
            <ul className="mt-1 space-y-1">
              <li>
                <Link
                  to={
                    mode === 'special'
                      ? `${basePath}?category=${hoveredCategory}`
                      : `/properties/category/${hoveredCategory}`
                  }
                  onClick={onNavigate}
                  className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 dark:text-white dark:hover:bg-[#11223D]"
                >
                  همه معاملات مجاز
                </Link>
              </li>
              {allowedDeals.map((deal) => (
                <li key={deal}>
                  <Link
                    to={
                      mode === 'special'
                        ? `/properties/special?category=${hoveredCategory}&deal=${deal}`
                        : `/properties/category/${hoveredCategory}?deal=${deal}`
                    }
                    onClick={onNavigate}
                    className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A] dark:text-slate-300 dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]"
                  >
                    {dealTypeLabel(deal)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function Navbar() {
  const { user, isAuthenticated, canAccessAdmin, favorites, logout } = useAuth();
  const { compareIds } = useCompare();
  const { isVisibleOnDesktop, isVisibleOnMobile } = useSiteExperience();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { brandName, brandLogoUrl } = useSiteBrand();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [topicMenuOpen, setTopicMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'all' | 'special' | null>(null);
  const [mobileExpandedMenu, setMobileExpandedMenu] = useState<'all' | 'special' | null>(null);
  const [mobileExpandedCat, setMobileExpandedCat] = useState<PropertyCategorySlug | null>('apartment');
  const topicMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTopicMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!topicMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (topicMenuRef.current && !topicMenuRef.current.contains(event.target as Node)) {
        setTopicMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTopicMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [topicMenuOpen]);

  const showDeskSubmenuCat = isVisibleOnDesktop('submenu_properties_categories');
  const showDeskSubmenuDeals = isVisibleOnDesktop('submenu_properties_deals');
  const showMobSubmenuCat = isVisibleOnMobile('submenu_properties_categories');
  const showMobSubmenuDeals = isVisibleOnMobile('submenu_properties_deals');

  const handleLogout = () => {
    logout();
    setUserMenuOpen(false);
    setMobileOpen(false);
    showToast('خروج از حساب کاربری', 'نشست شما با موفقیت بسته شد.', 'info');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#060F1D]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        {/* Brand Logo & Wordmark + Mobile Topic Dropdown */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 sm:text-lg dark:text-white"
          >
            <BrandEmblem
              logoUrl={brandLogoUrl}
              brandName={brandName}
              variant="light"
              sizeClassName="h-7 w-7"
            />
            <span>{brandName}</span>
          </Link>

          <div ref={topicMenuRef} className="relative shrink-0 xl:hidden">
            <button
              type="button"
              onClick={() => setTopicMenuOpen((prev) => !prev)}
              aria-expanded={topicMenuOpen}
              aria-haspopup="menu"
              aria-label="منوی دسترسی سریع بخش ها"
              className={cn(
                'inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
                topicMenuOpen
                  ? 'border-[#C59B27] bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'border-slate-200 bg-slate-50 text-[#0B1F3A] hover:border-[#C59B27]/60 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:hover:bg-[#11223D]'
              )}
            >
              <span>بخش ها</span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', topicMenuOpen && 'rotate-180')}
              />
            </button>

            {topicMenuOpen && (
              <div
                role="menu"
                aria-label="لینک های موضوعی سایت"
                className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div className="space-y-0.5">
                  {MOBILE_TOPIC_DROPDOWN_LINKS.map((item) => {
                    const isCurrent =
                      item.to === '/properties'
                        ? location.pathname === '/properties' ||
                          location.pathname.startsWith('/properties/category')
                        : location.pathname.startsWith(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        role="menuitem"
                        onClick={() => setTopicMenuOpen(false)}
                        className={cn(
                          'flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors',
                          isCurrent
                            ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B1F3A] dark:text-slate-200 dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]'
                        )}
                      >
                        <span>{item.label}</span>
                        <ChevronLeft className="h-3.5 w-3.5 opacity-70" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Exact 8 Main Menu Items in Strict Spec Order */}
        <nav
          aria-label="منوی اصلی"
          className="hidden xl:flex items-center gap-5 text-[13px] font-medium text-slate-700 dark:text-slate-200"
        >
          {/* 1. صفحه اصلی */}
          {isVisibleOnDesktop('nav_home') && (
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                  isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                )
              }
            >
              صفحه اصلی
            </NavLink>
          )}

          {/* 2. ملک ها (Dropdown) */}
          {isVisibleOnDesktop('nav_properties') && (
            <div
              className="relative"
              onMouseEnter={() => showDeskSubmenuCat && setOpenDropdown('all')}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <NavLink
                to="/properties"
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1 py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                    isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                  )
                }
              >
                <span>ملک ها</span>
                {showDeskSubmenuCat && <ChevronDown className="h-3.5 w-3.5" />}
              </NavLink>
              {openDropdown === 'all' && showDeskSubmenuCat && (
                <CategoryDropdownPanel
                  mode="all"
                  showDeals={showDeskSubmenuDeals}
                  onNavigate={() => setOpenDropdown(null)}
                />
              )}
            </div>
          )}

          {/* 3. ملک های ویژه (Dropdown) */}
          {isVisibleOnDesktop('nav_special_properties') && (
            <div
              className="relative"
              onMouseEnter={() => showDeskSubmenuCat && setOpenDropdown('special')}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <NavLink
                to="/properties/special"
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1 py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                    isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                  )
                }
              >
                <span>ملک های ویژه</span>
                {showDeskSubmenuCat && <ChevronDown className="h-3.5 w-3.5" />}
              </NavLink>
              {openDropdown === 'special' && showDeskSubmenuCat && (
                <CategoryDropdownPanel
                  mode="special"
                  showDeals={showDeskSubmenuDeals}
                  onNavigate={() => setOpenDropdown(null)}
                />
              )}
            </div>
          )}

          {/* 4. ثبت آگهی (Immediately after ملک های ویژه) */}
          {isVisibleOnDesktop('nav_submit_ad') && (
            <NavLink
              to="/submit-ad"
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-1 rounded-xl bg-[#C59B27]/15 px-3 py-1.5 font-semibold text-[#0B1F3A] transition-colors hover:bg-[#C59B27]/25 dark:text-[#E2C265] whitespace-nowrap shrink-0',
                  isActive && 'bg-[#C59B27] text-[#060F1D] dark:bg-[#C59B27] dark:text-[#060F1D]'
                )
              }
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>ثبت آگهی</span>
            </NavLink>
          )}

          {/* 5. مشاور هوشمند کاشانه */}
          {isVisibleOnDesktop('nav_chatbot') && isVisibleOnDesktop('feature_chatbot') && (
            <NavLink
              to="/chatbot"
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-1.5 py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                  isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                )
              }
            >
              <Bot className="h-3.5 w-3.5 text-[#C59B27]" />
              <span>مشاور هوشمند کاشانه</span>
            </NavLink>
          )}

          {/* 6. ابزار */}
          {isVisibleOnDesktop('nav_tools') && (
            <NavLink
              to="/tools"
              className={({ isActive }) =>
                cn(
                  'py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                  isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                )
              }
            >
              ابزار
            </NavLink>
          )}

          {/* 7. تماس با ما */}
          {isVisibleOnDesktop('nav_contact') && (
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                cn(
                  'py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                  isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                )
              }
            >
              تماس با ما
            </NavLink>
          )}

          {/* 8. درباره ما */}
          {isVisibleOnDesktop('nav_about') && (
            <NavLink
              to="/about"
              className={({ isActive }) =>
                cn(
                  'py-1.5 transition-colors hover:text-[#0B1F3A] dark:hover:text-[#D4AF37] whitespace-nowrap shrink-0',
                  isActive && 'font-bold text-[#0B1F3A] dark:text-[#D4AF37]'
                )
              }
            >
              درباره ما
            </NavLink>
          )}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {isVisibleOnDesktop('nav_favorites') && (
            <Link
              to="/favorites"
              aria-label="علاقه مندی ها"
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D]"
            >
              <Heart className="h-4 w-4" />
            </Link>
          )}

          {isVisibleOnDesktop('nav_theme_toggle') && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 sm:h-9 sm:w-9 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D4AF37]" /> : <Moon className="h-4 w-4" />}
            </button>
          )}

          {isAuthenticated && user ? (
            <div className="relative hidden sm:block">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
              >
                <User className="h-4 w-4 text-[#C59B27]" />
                <span className="max-w-[110px] truncate">{user.fullName}</span>
              </Button>

              {userMenuOpen && (
                <div
                  className="absolute left-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-[#0B172A]"
                  onMouseLeave={() => setUserMenuOpen(false)}
                >
                  <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate" dir="ltr">
                      {user.phone}
                    </p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <Link
                      to="/my-requests"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#11223D]"
                    >
                      <ClipboardList className="h-4 w-4 text-[#C59B27]" />
                      درخواست های من
                    </Link>

                    {isVisibleOnDesktop('nav_favorites') && (
                      <Link
                        to="/favorites"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#11223D]"
                      >
                        <span className="flex items-center gap-2">
                          <Heart className="h-4 w-4" />
                          علاقه مندی ها
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">{favorites.length}</span>
                      </Link>
                    )}

                    {isVisibleOnDesktop('nav_compare') && (
                      <Link
                        to="/compare"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#11223D]"
                      >
                        <span className="flex items-center gap-2">
                          <GitCompareArrows className="h-4 w-4" />
                          مقایسه املاک
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">{compareIds.length}</span>
                      </Link>
                    )}

                    {canAccessAdmin && (
                      <Link
                        to="/admin/dashboard"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl border border-[#C59B27]/30 bg-[#C59B27]/10 px-3 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-[#C59B27]/20 dark:text-[#E2C265]"
                      >
                        <ShieldCheck className="h-4 w-4 text-[#C59B27]" />
                        بازگشت به پنل مدیریت
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      خروج از حساب
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            isVisibleOnDesktop('nav_auth_button') && (
              <Link to="/login" className="hidden sm:inline-flex">
                <Button variant="primary" size="sm">
                  ورود / ثبت نام
                </Button>
              </Link>
            )
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'}
            aria-expanded={mobileOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 xl:hidden dark:border-slate-800 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Touch-Friendly Mobile & Tablet Navigation Drawer (NO Admin Login link) */}
      {mobileOpen && (
        <div className="max-h-[82vh] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 xl:hidden dark:border-slate-800 dark:bg-[#060F1D]">
          <nav className="flex flex-col space-y-1">
            {/* 1. صفحه اصلی */}
            {isVisibleOnMobile('nav_home') && (
              <NavLink
                to="/"
                end
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200',
                    isActive && 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  )
                }
              >
                صفحه اصلی
              </NavLink>
            )}

            {/* 2 & 3: ملک ها + ملک های ویژه touch accordion */}
            {(['all', 'special'] as const)
              .filter((mode) =>
                mode === 'all'
                  ? isVisibleOnMobile('nav_properties')
                  : isVisibleOnMobile('nav_special_properties')
              )
              .map((mode) => {
                const label = mode === 'all' ? 'ملک ها' : 'ملک های ویژه';
                const isExpanded = mobileExpandedMenu === mode;
                return (
                  <div key={mode} className="rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between px-3 py-2">
                      <Link
                        to={mode === 'all' ? '/properties' : '/properties/special'}
                        onClick={() => setMobileOpen(false)}
                        className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                      >
                        {label}
                      </Link>
                      {showMobSubmenuCat && (
                        <button
                          type="button"
                          onClick={() => setMobileExpandedMenu(isExpanded ? null : mode)}
                          aria-label={`باز کردن دسته بندی ${label}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#11223D]"
                        >
                          <ChevronDown
                            className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')}
                          />
                        </button>
                      )}
                    </div>

                    {isExpanded && showMobSubmenuCat && (
                      <div className="space-y-1 border-t border-slate-100 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-[#0B172A]">
                        {ORDERED_CATEGORIES.map((cat) => {
                          const catOpen = mobileExpandedCat === cat.slug;
                          const deals = allowedDealTypesForCategory(cat.slug);
                          return (
                            <div key={cat.slug} className="rounded-lg bg-white dark:bg-[#060F1D]">
                              <div className="flex items-center justify-between px-3 py-2">
                                <Link
                                  to={
                                    mode === 'special'
                                      ? `/properties/special?category=${cat.slug}`
                                      : `/properties/category/${cat.slug}`
                                  }
                                  onClick={() => setMobileOpen(false)}
                                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                  {cat.label}
                                </Link>
                                {showMobSubmenuDeals && (
                                  <button
                                    type="button"
                                    onClick={() => setMobileExpandedCat(catOpen ? null : cat.slug)}
                                    aria-label={`معاملات ${cat.label}`}
                                    className="p-1 text-slate-400"
                                  >
                                    <ChevronDown
                                      className={cn('h-3.5 w-3.5 transition-transform', catOpen && 'rotate-180')}
                                    />
                                  </button>
                                )}
                              </div>
                              {catOpen && showMobSubmenuDeals && (
                                <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2 dark:border-slate-800">
                                  {deals.map((deal) => (
                                    <Link
                                      key={deal}
                                      to={
                                        mode === 'special'
                                          ? `/properties/special?category=${cat.slug}&deal=${deal}`
                                          : `/properties/category/${cat.slug}?deal=${deal}`
                                      }
                                      onClick={() => setMobileOpen(false)}
                                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                    >
                                      {dealTypeLabel(deal)}
                                    </Link>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* 4. ثبت آگهی (Immediately after ملک های ویژه) */}
            {isVisibleOnMobile('nav_submit_ad') && (
              <NavLink
                to="/submit-ad"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3 py-2.5 text-sm font-bold text-[#B4881E] dark:text-[#D4AF37]',
                    isActive && 'bg-[#C59B27] text-[#060F1D]'
                  )
                }
              >
                ثبت آگهی
              </NavLink>
            )}

            {/* 5. مشاور هوشمند کاشانه */}
            {isVisibleOnMobile('nav_chatbot') && isVisibleOnMobile('feature_chatbot') && (
              <NavLink
                to="/chatbot"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200',
                    isActive && 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  )
                }
              >
                <Bot className="h-4 w-4 text-[#C59B27]" />
                <span>مشاور هوشمند کاشانه</span>
              </NavLink>
            )}

            {/* 6. ابزار */}
            {isVisibleOnMobile('nav_tools') && (
              <NavLink
                to="/tools"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                ابزار
              </NavLink>
            )}

            {/* 7. تماس با ما */}
            {isVisibleOnMobile('nav_contact') && (
              <NavLink
                to="/contact"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                تماس با ما
              </NavLink>
            )}

            {/* 8. درباره ما */}
            {isVisibleOnMobile('nav_about') && (
              <NavLink
                to="/about"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                درباره ما
              </NavLink>
            )}

            {isAuthenticated && (
              <Link
                to="/my-requests"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                درخواست های من
              </Link>
            )}

            {isVisibleOnMobile('nav_favorites') && (
              <Link
                to="/favorites"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                <span>علاقه مندی ها</span>
                <span className="text-xs text-slate-500 tabular-nums">{favorites.length}</span>
              </Link>
            )}

            {isVisibleOnMobile('nav_compare') && (
              <Link
                to="/compare"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                <span>مقایسه املاک</span>
                <span className="text-xs text-slate-500 tabular-nums">{compareIds.length}</span>
              </Link>
            )}
          </nav>

          <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            {isAuthenticated && canAccessAdmin && (
              <Link
                to="/admin/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/15 px-3 py-2.5 text-xs font-bold text-[#0B1F3A] dark:text-[#E2C265]"
              >
                <ShieldCheck className="h-4 w-4 text-[#C59B27]" />
                <span>بازگشت به پنل مدیریت</span>
              </Link>
            )}

            <div className="flex items-center justify-between gap-3">
              {isVisibleOnMobile('nav_theme_toggle') && (
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-200"
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D4AF37]" /> : <Moon className="h-4 w-4" />}
                  {theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
                </button>
              )}

              {isAuthenticated ? (
                <Button variant="outline" className="flex-1" onClick={handleLogout}>
                  خروج از حساب
                </Button>
              ) : (
                isVisibleOnMobile('nav_auth_button') && (
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="primary" className="w-full">
                      ورود / ثبت نام
                    </Button>
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
