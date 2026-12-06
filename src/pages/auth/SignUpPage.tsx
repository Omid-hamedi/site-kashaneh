import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  sanitizeText,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { ApiRequestError } from '../../services/httpClient';

export function SignUpPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/';

  // Strictly 4 fields: نام، نام خانوادگی، شماره تلفن، رمز عبور
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validate = () => {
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
    if (password.length < 6) {
      errors.password = 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const user = await register({
        firstName: sanitizeText(firstName),
        lastName: sanitizeText(lastName),
        phone: phone.trim(),
        password,
      });
      setSuccessMsg(`حساب کاربری ${user.fullName} با موفقیت ایجاد شد.`);
      showToast('ثبت نام موفق', `خوش آمدید ${user.fullName}`, 'success');
      window.setTimeout(() => navigate(redirectTarget, { replace: true }), 350);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
      } else {
        setFormError('خطا در ایجاد حساب کاربری. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="ثبت نام در املاک کاشانه"
      subtitle="با ایجاد حساب کاربری می توانید آگهی ملک ثبت کنید، درخواست های خود را پیگیری کنید و املاک دلخواه را ذخیره نمایید."
    >
      <SeoHead
        title="ثبت نام | املاک کاشانه"
        description="ایجاد حساب کاربری با نام، نام خانوادگی، شماره تلفن و رمز عبور در سامانه املاک کاشانه."
        canonicalPath="/register"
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

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
              placeholder="حداقل ۶ کاراکتر"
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
