import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bot, Building2, Calculator, Home, PlusCircle, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { cn } from '../../lib/utils';

interface BottomNavItem {
  key: string;
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  accent?: boolean;
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  const { isVisibleOnMobile } = useSiteExperience();

  const items: BottomNavItem[] = [];

  if (isVisibleOnMobile('nav_home')) {
    items.push({
      key: 'home',
      to: '/',
      label: 'خانه',
      icon: Home,
      isActive: pathname === '/',
    });
  }

  if (isVisibleOnMobile('nav_properties')) {
    items.push({
      key: 'properties',
      to: '/properties',
      label: 'املاک',
      icon: Building2,
      isActive: pathname === '/properties' || pathname.startsWith('/properties/'),
    });
  }

  if (isVisibleOnMobile('nav_submit_ad')) {
    items.push({
      key: 'submit',
      to: '/submit-ad',
      label: 'ثبت آگهی',
      icon: PlusCircle,
      isActive: pathname.startsWith('/submit-ad'),
      accent: true,
    });
  }

  if (isVisibleOnMobile('nav_chatbot') && isVisibleOnMobile('feature_chatbot')) {
    items.push({
      key: 'chatbot',
      to: '/chatbot',
      label: 'مشاور هوشمند کاشانه',
      icon: Bot,
      isActive: pathname.startsWith('/chatbot'),
    });
  } else if (isVisibleOnMobile('nav_tools')) {
    items.push({
      key: 'tools',
      to: '/tools',
      label: 'ابزار',
      icon: Calculator,
      isActive: pathname.startsWith('/tools'),
    });
  }

  items.push({
    key: 'account',
    to: isAuthenticated ? '/my-requests' : '/login',
    label: 'حساب من',
    icon: User,
    isActive:
      pathname.startsWith('/my-requests') ||
      pathname.startsWith('/login') ||
      pathname.startsWith('/register') ||
      pathname.startsWith('/favorites'),
  });

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="ناوبری سریع موبایل"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(11,31,58,0.08)] backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-[#060F1D]/95"
    >
      <div className="mx-auto flex h-14 max-w-md items-center justify-around px-1">
        {items.map((item) => {
          const Icon = item.icon;
          if (item.accent) {
            return (
              <Link
                key={item.key}
                to={item.to}
                className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 px-1"
              >
                <span
                  className={cn(
                    'flex h-8 w-11 items-center justify-center rounded-xl transition-transform active:scale-95',
                    item.isActive
                      ? 'bg-[#0B1F3A] text-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#060F1D]'
                      : 'bg-[#C59B27] text-[#060F1D] shadow-sm'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className={cn(
                    'text-[10px] font-bold leading-tight',
                    item.isActive
                      ? 'text-[#0B1F3A] dark:text-[#D4AF37]'
                      : 'text-[#8C6A11] dark:text-[#E2C265]'
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.key}
              to={item.to}
              className={cn(
                'flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[9px] sm:text-[10px] font-semibold transition-colors',
                item.isActive
                  ? 'text-[#0B1F3A] dark:text-[#D4AF37]'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Icon
                className={cn(
                  'h-[18px] w-[18px] shrink-0',
                  item.isActive && 'text-[#C59B27] dark:text-[#D4AF37]'
                )}
              />
              <span className="max-w-full truncate text-center leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
