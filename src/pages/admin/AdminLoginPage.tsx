import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Moon, ShieldCheck, Sun } from 'lucide-react';
import { SeoHead } from '../../components/seo/SeoHead';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export function AdminLoginPage() {
  const { canAccessAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/admin/dashboard';

  return (
    <div
      className="relative flex min-h-screen flex-col justify-between bg-[#1b2028] bg-cover bg-center bg-no-repeat px-4 py-8 text-slate-100"
      style={{ backgroundImage: "url('/assets/aistudio/M10119800-00_85c7492b.jpg')" }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060F1D]/75 via-[#060F1D]/55 to-[#060F1D]/85"
      />
      <SeoHead
        title="ورود مدیر سیستم | املاک کاشانه"
        description="صفحه دسترسی به پنل مدیریت سامانه املاک کاشانه."
        canonicalPath="/admin/login"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-lg font-extrabold text-white"
        >
          <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
            <rect width="32" height="32" rx="8" className="fill-[#0B1F3A] dark:fill-[#13294B]" />
            <path d="M8 17L16 9.5L24 17V24H19V18.5H13V24H8V17Z" className="fill-[#C59B27]" />
          </svg>
          <span>املاک کاشانه</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#D4AF37]" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به وب سایت
          </Link>
        </div>
      </div>

      <div className="relative z-10 mx-auto my-10 w-full max-w-md">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="bg-gradient-to-l from-[#0B1F3A] to-[#13294B] p-6 text-white sm:p-7">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C59B27]/20 text-[#D4AF37]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold">ورود به پنل مدیریت کاشانه</h1>
            <p className="mt-1.5 text-xs leading-6 text-slate-200">
              محیط مدیریتی و عملیاتی سامانه املاک کاشانه با کنترل دسترسی مجاز مدیران و اپراتورها.
            </p>
          </div>

          <div className="space-y-4 p-6 sm:p-7">
            {canAccessAdmin ? (
              <>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-6 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  نشست مدیریتی شما هم اکنون فعال است. می توانید مستقیما به داشبورد مدیریت منتقل شوید.
                </div>
                <Link
                  to={fromPath}
                  className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#0B1F3A] px-5 text-sm font-bold text-white transition hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D] dark:hover:bg-[#d6ac33]"
                >
                  ورود به داشبورد مدیریت
                </Link>
              </>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300">
                  ورود مستقیم از طریق فرم این صفحه در حال حاضر غیرفعال است. در صورت نیاز با مدیر ارشد سیستم هماهنگ کنید.
                </div>
                <Link
                  to="/"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-[#0B1F3A] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#060F1D] dark:text-[#E2C265] dark:hover:bg-[#11223D]"
                >
                  <ArrowRight className="h-4 w-4" />
                  بازگشت به صفحه اصلی وب سایت
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      <p className="relative z-10 text-center text-xs text-slate-200">
        تمامی فعالیت های مدیریتی در سامانه املاک کاشانه ثبت می شوند.
      </p>
    </div>
  );
}

