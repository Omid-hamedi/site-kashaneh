import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';

export function ForgotPasswordPage() {
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessMsg(null);

    const phoneErr = validatePhoneErrorFa(phone, { required: true, label: 'شماره تلفن' });
    if (phoneErr) {
      setPhoneError(phoneErr);
      return;
    }
    setPhoneError('');
    setLoading(true);
    try {
      const res = await kashanehApi.requestPasswordReset(phone.trim());
      setSuccessMsg(res.message);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'خطا در ارسال درخواست بازیابی.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="بازیابی رمز عبور"
      subtitle="شماره تلفن ثبت شده در حساب کاربری خود را وارد کنید تا کد بازیابی ارسال شود."
    >
      <SeoHead
        title="فراموشی رمز عبور | املاک کاشانه"
        description="بازیابی و بازنشانی رمز عبور حساب کاربری در سامانه املاک کاشانه با شماره تلفن."
        canonicalPath="/forgot-password"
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
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">درخواست ثبت شد</p>
              <p className="mt-1 text-xs leading-6">{successMsg}</p>
            </div>
          </div>

          <Link to={`/reset-password?phone=${encodeURIComponent(phone.trim())}`} className="block">
            <Button className="w-full">ادامه و ثبت رمز عبور جدید</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="شماره تلفن حساب کاربری"
            dir="ltr"
            type="tel"
            inputMode="numeric"
            maxLength={13}
            autoComplete="tel"
            placeholder={PHONE_PLACEHOLDER_FA}
            value={phone}
            onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
            error={phoneError}
          />
          <Button type="submit" size="lg" className="w-full" isLoading={loading}>
            درخواست کد بازیابی
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
        رمز عبور خود را به خاطر دارید؟{' '}
        <Link to="/login" className="font-semibold text-[#0B1F3A] hover:underline dark:text-[#D4AF37]">
          بازگشت به صفحه ورود
        </Link>
      </div>
    </AuthShell>
  );
}
