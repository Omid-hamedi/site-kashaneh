import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [phone, setPhone] = useState(sanitizePhoneInput(searchParams.get('phone') ?? ''));
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    const phoneErr = validatePhoneErrorFa(phone, { required: true, label: 'شماره تلفن' });
    if (phoneErr) {
      next.phone = phoneErr;
    }
    if (token.trim().length < 4) {
      next.token = 'کد تایید بازیابی باید حداقل ۴ کاراکتر باشد.';
    }
    if (newPassword.length < 8) {
      next.newPassword = 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.';
    }
    if (newPassword !== confirmPassword) {
      next.confirmPassword = 'تکرار رمز عبور با رمز جدید مطابقت ندارد.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessMsg(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await kashanehApi.confirmPasswordReset({
        phone: phone.trim(),
        token: token.trim(),
        newPassword,
      });
      setSuccessMsg(res.message);
      showToast('رمز عبور تغییر یافت', 'اکنون می توانید با رمز جدید وارد شوید.', 'success');
      window.setTimeout(() => navigate('/login'), 1000);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="تنظیم رمز عبور جدید"
      subtitle="کد تایید پیامکی و رمز عبور جدید خود را وارد نمایید."
    >
      <SeoHead
        title="تنظیم رمز عبور جدید | املاک کاشانه"
        description="ثبت رمز عبور جدید برای حساب کاربری املاک کاشانه."
        canonicalPath="/reset-password"
        noIndex
      />

      {serverError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {successMsg ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p>{successMsg}</p>
          </div>
          <Link to="/login" className="block">
            <Button className="w-full">انتقال به صفحه ورود</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="شماره تلفن"
            dir="ltr"
            type="tel"
            inputMode="numeric"
            maxLength={13}
            value={phone}
            onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
            error={errors.phone}
            placeholder={PHONE_PLACEHOLDER_FA}
          />

          <Input
            label="کد تایید پیامکی"
            dir="ltr"
            inputMode="numeric"
            value={token}
            onChange={(e) => setToken(sanitizePhoneInput(e.target.value))}
            error={errors.token}
            placeholder="کد ۵ رقمی پیامک شده"
          />

          <div>
            <label
              htmlFor="reset-password"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              رمز عبور جدید
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                aria-invalid={Boolean(errors.newPassword)}
                placeholder="حداقل ۸ کاراکتر"
                className={`h-11 w-full rounded-xl border bg-white pl-11 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:focus:border-[#C59B27] ${
                  errors.newPassword ? 'border-rose-500' : 'border-slate-200'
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
            {errors.newPassword && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {errors.newPassword}
              </p>
            )}
          </div>

          <Input
            label="تکرار رمز عبور جدید"
            type={showPassword ? 'text' : 'password'}
            dir="ltr"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            placeholder="تکرار رمز عبور جدید"
          />

          <Button type="submit" size="lg" className="w-full" isLoading={loading}>
            ثبت رمز عبور جدید
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
