import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Smartphone } from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  cn,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { ApiRequestError } from '../../services/httpClient';
import { kashanehApi } from '../../services/kashanehApi';

type LoginTab = 'password' | 'otp';

export function LoginPage() {
  const { login, loginWithOtp } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const fromState = (location.state as { from?: string } | null)?.from;
  const redirectQuery = searchParams.get('redirect');
  const targetAfterLogin = redirectQuery || fromState || '/';

  const [tab, setTab] = useState<LoginTab>('password');

  // Password tab state
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP tab state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLength, setOtpLength] = useState(5);
  const [otpSending, setOtpSending] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSuccessMsg(null);
    const errors: Record<string, string> = {};
    const phoneErr = validatePhoneErrorFa(phone, { required: true, label: 'شماره تلفن' });
    if (phoneErr) {
      errors.phone = phoneErr;
    }
    if (password.length < 6) {
      errors.password = 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    try {
      const user = await login(phone.trim(), password);
      setSuccessMsg(`خوش آمدید ${user.fullName}. در حال انتقال...`);
      showToast('ورود موفق', `خوش آمدید ${user.fullName}`, 'success');
      window.setTimeout(() => navigate(targetAfterLogin, { replace: true }), 300);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setAuthError(err.message);
      } else {
        setAuthError('خطا در احراز هویت. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setAuthError(null);
    setFieldErrors({});
    const otpPhoneErr = validatePhoneErrorFa(otpPhone, { required: true, label: 'شماره تلفن' });
    if (otpPhoneErr) {
      setFieldErrors({ otpPhone: otpPhoneErr });
      return;
    }
    setOtpSending(true);
    try {
      const res = await kashanehApi.requestOtp(otpPhone.trim(), 'login_otp');
      setOtpSent(true);
      setOtpLength(res.otpLength || 5);
      setCountdown(res.cooldownSeconds || 60);
      showToast('کد تایید ارسال شد', res.message, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ارسال کد تایید پیامکی ناموفق بود.';
      setAuthError(msg);
      showToast('خطا در ارسال کد تایید', msg, 'error');
    } finally {
      setOtpSending(false);
    }
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSuccessMsg(null);
    const otpPhoneErr = validatePhoneErrorFa(otpPhone, { required: true, label: 'شماره تلفن' });
    if (otpPhoneErr) {
      setFieldErrors({ otpPhone: otpPhoneErr });
      return;
    }
    if (otpCode.trim().length < 4) {
      setFieldErrors({ otpCode: `کد تایید باید ${formatNumberFa(otpLength)} رقم باشد.` });
      return;
    }

    setLoading(true);
    try {
      const user = await loginWithOtp(otpPhone.trim(), otpCode.trim());
      setSuccessMsg(`خوش آمدید ${user.fullName}. در حال انتقال...`);
      showToast('ورود با کد تایید موفق بود', `خوش آمدید ${user.fullName}`, 'success');
      window.setTimeout(() => navigate(targetAfterLogin, { replace: true }), 300);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'کد تایید نامعتبر است.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="ورود به حساب کاربری"
      subtitle="با شماره تلفن و رمز عبور یا کد یکبار مصرف پیامکی وارد حساب خود شوید."
    >
      <SeoHead
        title="ورود به حساب کاربری | املاک کاشانه"
        description="ورود به حساب کاربری با شماره تلفن و رمز عبور یا کد یکبار مصرف پیامکی در سامانه املاک کاشانه."
        canonicalPath="/login"
      />

      {/* Tabs */}
      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-[#060F1D]">
        <button
          type="button"
          onClick={() => {
            setTab('password');
            setAuthError(null);
            setFieldErrors({});
          }}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer',
            tab === 'password'
              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          )}
        >
          <KeyRound className="h-3.5 w-3.5" />
          ورود با رمز عبور
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('otp');
            setAuthError(null);
            setFieldErrors({});
          }}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer',
            tab === 'otp'
              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          )}
        >
          <Smartphone className="h-3.5 w-3.5" />
          ورود با کد یکبار مصرف
        </button>
      </div>

      {authError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {tab === 'password' ? (
        <form onSubmit={handlePasswordLogin} className="space-y-4" noValidate>
          <Input
            label="شماره تلفن"
            dir="ltr"
            type="tel"
            inputMode="numeric"
            maxLength={13}
            autoComplete="tel"
            placeholder={PHONE_PLACEHOLDER_FA}
            value={phone}
            onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
            error={fieldErrors.phone}
          />

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                رمز عبور
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#0B1F3A] hover:text-[#C59B27] hover:underline dark:text-[#D4AF37]"
              >
                فراموشی رمز عبور؟
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                placeholder="••••••••"
                className={`h-11 w-full rounded-xl border bg-white pl-11 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:focus:border-[#C59B27] ${
                  fieldErrors.password ? 'border-rose-500' : 'border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                className="absolute left-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
            حساب آزمایشی کاربر نمونه: <span dir="ltr" className="font-mono font-bold">09140000099</span> · رمز:{' '}
            <span dir="ltr" className="font-mono font-bold">User@1404</span>
          </div>

          <Button type="submit" size="lg" className="w-full" isLoading={loading}>
            ورود به حساب
          </Button>
        </form>
      ) : (
        <form onSubmit={handleOtpLogin} className="space-y-4" noValidate>
          <Input
            label="شماره تلفن"
            dir="ltr"
            type="tel"
            inputMode="numeric"
            maxLength={13}
            autoComplete="tel"
            placeholder={PHONE_PLACEHOLDER_FA}
            disabled={otpSent}
            value={otpPhone}
            onChange={(e) => setOtpPhone(sanitizePhoneInput(e.target.value))}
            error={fieldErrors.otpPhone}
          />

          {!otpSent ? (
            <Button type="button" size="lg" className="w-full" isLoading={otpSending} onClick={() => void handleSendOtp()}>
              ارسال کد تایید پیامکی
            </Button>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setCountdown(0);
                  }}
                  className="font-semibold text-[#0B1F3A] hover:underline dark:text-[#D4AF37] cursor-pointer"
                >
                  تغییر شماره تلفن
                </button>
                {countdown > 0 ? (
                  <span className="text-slate-500 tabular-nums dark:text-slate-400">
                    ارسال مجدد تا {formatNumberFa(countdown)} ثانیه
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={otpSending}
                    onClick={() => void handleSendOtp()}
                    className="font-semibold text-[#C59B27] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    ارسال مجدد کد
                  </button>
                )}
              </div>

              <Input
                label={`کد تایید پیامکی (${formatNumberFa(otpLength)} رقمی)`}
                dir="ltr"
                inputMode="numeric"
                maxLength={8}
                placeholder="مثال: 54821"
                value={otpCode}
                onChange={(e) => setOtpCode(sanitizePhoneInput(e.target.value))}
                error={fieldErrors.otpCode}
              />

              <Button type="submit" size="lg" className="w-full" isLoading={loading}>
                تایید و ورود به حساب
              </Button>
            </>
          )}
        </form>
      )}

      <div className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <div>
          حساب کاربری ندارید؟{' '}
          <Link
            to={
              targetAfterLogin !== '/'
                ? `/register?redirect=${encodeURIComponent(targetAfterLogin)}`
                : '/register'
            }
            className="font-semibold text-[#0B1F3A] hover:underline dark:text-[#D4AF37]"
          >
            ثبت نام در کاشانه
          </Link>
        </div>
        <div className="pt-1">
          <Link
            to="/admin/login"
            className="text-xs font-semibold text-[#C59B27] hover:underline dark:text-[#D4AF37]"
          >
            مدیریت
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
