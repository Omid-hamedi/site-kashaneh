import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { ApiRequestError } from '../../services/httpClient';

export function AdminLoginPage() {
  const { adminLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/admin/dashboard';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim()) {
      setError('لطفا نام کاربری مدیریت را وارد کنید.');
      return;
    }
    if (!password.trim()) {
      setError('لطفا رمز عبور مدیریت را وارد کنید.');
      return;
    }

    setLoading(true);
    try {
      await adminLogin(username, password);
      showToast('ورود موفق به پنل مدیریت', 'نشست مدیریت املاک کاشانه فعال شد.', 'success');
      navigate(fromPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError('خطا در بررسی مشخصات ورود. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setLoading(false);
    }
  };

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
        description="ورود امن به پنل مدیریت املاک کاشانه با نام کاربری و رمز عبور مدیریتی."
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
          <div className="bg-gradient-to-l from-[#0B1F3A] to-[#13294B] p-6 text-white">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C59B27]/20 text-[#D4AF37]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold">ورود به پنل مدیریت کاشانه</h1>
            <p className="mt-1.5 text-xs leading-6 text-slate-200">
              دسترسی به داشبورد مدیریتی با نام کاربری و رمز عبور مجاز مدیران و اپراتورها انجام می
              شود.
            </p>
          </div>

          <div className="p-6 sm:p-7">
            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="admin-username"
                  className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <User className="h-4 w-4 text-[#C59B27]" />
                  نام کاربری مدیریت
                </label>
                <input
                  id="admin-username"
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:focus:border-[#C59B27]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Lock className="h-4 w-4 text-[#C59B27]" />
                  رمز عبور مدیریت
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:focus:border-[#C59B27]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute top-3.5 left-3.5 cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" isLoading={loading}>
                ورود به داشبورد مدیریت
              </Button>
            </form>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
              <p className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                حساب آزمایشی (پیش نمایش فرانت اند)
              </p>
              <p className="mt-1">
                نام کاربری:{' '}
                <code dir="ltr" className="font-mono font-bold text-[#0B1F3A] dark:text-white">
                  admin
                </code>{' '}
                · رمز عبور:{' '}
                <code dir="ltr" className="font-mono font-bold text-[#0B1F3A] dark:text-white">
                  Kashaneh@1404
                </code>
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="relative z-10 text-center text-xs text-slate-200">
        تمامی فعالیت های مدیریتی در سامانه املاک کاشانه ثبت می شوند.
      </p>
    </div>
  );
}
