import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { toEnglishDigits, toPersianDigits } from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  sanitizeText,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { ApiRequestError } from '../../services/httpClient';
import { kashanehApi } from '../../services/kashanehApi';

export function SignUpPage() {
  const { setAuthSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/';

  // Step 1: registration form (4 fields)
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: SMS OTP verification
  const [otpCode, setOtpCode] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpLength, setOtpLength] = useState(6);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [otpInfoMsg, setOtpInfoMsg] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (step !== 'otp' || cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, cooldownSec]);

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (sanitizeText(firstName).length < 2) {
      errors.firstName = 'وارد کردن نام الزامی است (حداقل ۲ حرف).';
    }
    if (sanitizeText(lastName).length < 2) {
      errors.lastName = 'وارد کردن نام خانوادگی الزامی است (حداقل ۲ حرف).';
    }
    const phoneErr = validatePhoneErrorFa(phone, { required: true, label: 'شماره تلفن' });
    if (phoneErr) {
      errors.phone = phoneErr;
    }
    if (password.length < 8) {
      errors.password = 'رمز عبور باید حداقل ۸ کاراکتر باشد.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const requestSignupOtp = async (isResend = false) => {
    setFormError(null);
    if (!isResend) setSuccessMsg(null);
    if (isResend) setResending(true);
    else setLoading(true);
    try {
      const res = await kashanehApi.requestRegisterOtp({
        firstName: sanitizeText(firstName),
        lastName: sanitizeText(lastName),
        phone: toEnglishDigits(phone).trim(),
        password,
      });
      setMaskedPhone(res.maskedPhone || phone);
      setOtpLength(res.otpLength || 6);
      setCooldownSec(res.cooldownSeconds || 60);
      setOtpInfoMsg(res.message || 'کد تایید پیامکی ارسال شد.');
      setOtpCode('');
      setStep('otp');
      showToast('کد تایید ارسال شد', 'لطفا کد پیامک شده را وارد کنید.', 'info');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('خطا در ارسال کد تایید پیامکی. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const handleStepOneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!validateForm()) return;
    await requestSignupOtp(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    const cleanCode = toEnglishDigits(otpCode).replace(/\D/g, '');
    if (cleanCode.length < 4) {
      setFieldErrors({ otpCode: 'لطفا کد تایید پیامک شده را کامل وارد کنید.' });
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const session = await kashanehApi.verifyRegisterOtp({
        phone: toEnglishDigits(phone).trim(),
        code: cleanCode,
      });
      setAuthSession(session);
      setSuccessMsg(`حساب کاربری ${session.user.fullName} با موفقیت ایجاد و تایید شد.`);
      showToast('ثبت نام موفق', `خوش آمدید ${session.user.fullName}`, 'success');
      window.setTimeout(() => navigate(redirectTarget, { replace: true }), 350);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFormError(err.message);
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('خطا در تایید کد پیامکی. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setLoading(false);
    }
  };

  const formattedCountdown = `${Math.floor(cooldownSec / 60)}:${String(cooldownSec % 60).padStart(2, '0')}`;

  return (
    <AuthShell
      title={step === 'form' ? 'ثبت نام در املاک کاشانه' : 'تایید شماره تلفن همراه'}
      subtitle={
        step === 'form'
          ? 'با ایجاد حساب کاربری می توانید آگهی ملک ثبت کنید، درخواست های خود را پیگیری کنید و املاک دلخواه را ذخیره نمایید.'
          : 'کد تایید ارسال شده به شماره همراه خود را برای تکمیل ثبت نام وارد کنید.'
      }
    >
      <SeoHead
        title="ثبت نام | املاک کاشانه"
        description="ایجاد حساب کاربری با نام، نام خانوادگی، شماره تلفن و تایید پیامکی در سامانه املاک کاشانه."
        canonicalPath="/register"
        noIndex
      />

      {formError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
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

      {step === 'form' ? (
        <form onSubmit={handleStepOneSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="نام"
              placeholder="مثال: علی"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              error={fieldErrors.firstName}
            />
            <Input
              label="نام خانوادگی"
              placeholder="مثال: رضایی"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              error={fieldErrors.lastName}
            />
          </div>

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
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              رمز عبور
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                placeholder="حداقل ۸ کاراکتر"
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

          <Button type="submit" size="lg" className="w-full" isLoading={loading}>
            ثبت نام و ایجاد حساب
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#C59B27]" />
                <span>
                  کد تایید به شماره{' '}
                  <strong dir="ltr" className="font-mono tabular-nums">
                    {toPersianDigits(maskedPhone || phone)}
                  </strong>{' '}
                  ارسال شد.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setFormError(null);
                  setOtpCode('');
                }}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0B1F3A] hover:underline dark:text-[#D4AF37]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>ویرایش شماره</span>
              </button>
            </div>
            {otpInfoMsg && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">{otpInfoMsg}</p>
            )}
          </div>

          <Input
            label={`کد تایید پیامکی (${toPersianDigits(otpLength)} رقمی)`}
            dir="ltr"
            type="tel"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={Math.max(6, otpLength)}
            value={otpCode}
            onChange={(e) =>
              setOtpCode(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, otpLength))
            }
            error={fieldErrors.otpCode}
            placeholder="کد ارسال شده را وارد کنید"
            className="text-center font-mono text-lg tracking-[0.4em]"
          />

          <Button type="submit" size="lg" className="w-full" isLoading={loading}>
            تایید و تکمیل ثبت نام
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-600 dark:text-slate-400">
            {cooldownSec > 0 ? (
              <span>
                امکان ارسال مجدد کد تا{' '}
                <strong className="tabular-nums text-[#0B1F3A] dark:text-[#D4AF37]">
                  {toPersianDigits(formattedCountdown)}
                </strong>
              </span>
            ) : (
              <button
                type="button"
                disabled={resending}
                onClick={() => void requestSignupOtp(true)}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A] hover:underline disabled:opacity-60 dark:text-[#D4AF37]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>ارسال مجدد کد تایید</span>
              </button>
            )}
          </div>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
        قبلا ثبت نام کرده اید؟{' '}
        <Link
          to={
            redirectTarget !== '/'
              ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
              : '/login'
          }
          className="font-semibold text-[#0B1F3A] hover:underline dark:text-[#D4AF37]"
        >
          ورود به حساب
        </Link>
      </div>
    </AuthShell>
  );
}
