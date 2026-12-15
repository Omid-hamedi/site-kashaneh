import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import { AdminSection } from './AdminSection';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Dialog, Switch } from '../ui/Dialog';
import { Input, Select, Textarea } from '../ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { SmsIrEnvironment, SmsIrMessageLog, SmsIrSettings, SmsIrTemplate } from '../../types/kashaneh';

function purposeLabelFa(purpose: string): string {
  switch (purpose) {
    case 'login_otp':
      return 'ورود با کد پیامکی';
    case 'register_verify':
      return 'تایید ثبت نام';
    case 'password_reset':
      return 'بازیابی رمز عبور';
    default:
      return purpose;
  }
}

export function SmsIrAdminSection() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<SmsIrSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [sandboxApiKeyInput, setSandboxApiKeyInput] = useState('');
  const [productionApiKeyInput, setProductionApiKeyInput] = useState('');
  const [clearSandboxKey, setClearSandboxKey] = useState(false);
  const [clearProductionKey, setClearProductionKey] = useState(false);

  const [credit, setCredit] = useState<number | null>(null);
  const [creditSimulated, setCreditSimulated] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [templates, setTemplates] = useState<SmsIrTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  const [logs, setLogs] = useState<SmsIrMessageLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [checkingMsgId, setCheckingMsgId] = useState<string | null>(null);
  const [logEnvFilter, setLogEnvFilter] = useState<SmsIrEnvironment | 'all'>('all');

  // Template modal
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<SmsIrTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplContent, setTplContent] = useState('کد تایید شما در املاک کاشانه: #Code#');
  const [tplSaving, setTplSaving] = useState(false);
  const [deleteTplTarget, setDeleteTplTarget] = useState<SmsIrTemplate | null>(null);
  const [tplDeleting, setTplDeleting] = useState(false);

  const loadGatewayResources = async (envName: SmsIrEnvironment) => {
    setTemplatesLoading(true);
    try {
      const [tplRes, creditRes, linesRes] = await Promise.allSettled([
        kashanehApi.listSmsTemplates(envName),
        kashanehApi.getSmsCredit(envName),
        kashanehApi.getSmsLines(envName),
      ]);
      if (tplRes.status === 'fulfilled') {
        setTemplates(tplRes.value.results);
      } else {
        setTemplates([]);
      }
      if (creditRes.status === 'fulfilled') {
        setCredit(creditRes.value.credit);
        setCreditSimulated(Boolean(creditRes.value.simulated));
      } else {
        setCredit(null);
      }
      if (linesRes.status === 'fulfilled') {
        setLines(linesRes.value.lines);
      } else {
        setLines([]);
      }
    } finally {
      setTemplatesLoading(false);
    }
  };

  const loadLogs = async (envFilter: SmsIrEnvironment | 'all' = logEnvFilter) => {
    setLogsLoading(true);
    try {
      const res = await kashanehApi.listSmsLogs({ environment: envFilter });
      setLogs(res.results);
    } catch {
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const cfg = await kashanehApi.getSmsSettings();
      setSettings(cfg);
      await Promise.all([loadGatewayResources(cfg.environment), loadLogs(logEnvFilter)]);
    } catch (err) {
      showToast(
        'خطا در بارگذاری تنظیمات پیامک',
        err instanceof Error ? err.message : 'امکان دریافت تنظیمات SMS.ir وجود ندارد.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateSmsSettings({
        enabled: settings.enabled,
        environment: settings.environment,
        sandboxApiKey: sandboxApiKeyInput.trim() || undefined,
        clearSandboxApiKey: clearSandboxKey,
        productionApiKey: productionApiKeyInput.trim() || undefined,
        clearProductionApiKey: clearProductionKey,
        sandboxTemplateId: settings.sandboxTemplateId,
        productionTemplateId: settings.productionTemplateId,
        parameterName: settings.parameterName,
        selectedLineNumber: settings.selectedLineNumber,
        otpLength: settings.otpLength,
        otpExpirySeconds: settings.otpExpirySeconds,
        otpResendCooldownSeconds: settings.otpResendCooldownSeconds,
        otpMaxAttempts: settings.otpMaxAttempts,
        otpMaxResendsPerWindow: settings.otpMaxResendsPerWindow,
      });
      setSettings(updated);
      setSandboxApiKeyInput('');
      setProductionApiKeyInput('');
      setClearSandboxKey(false);
      setClearProductionKey(false);
      await loadGatewayResources(updated.environment);
      showToast('تنظیمات درگاه SMS.ir ذخیره شد', 'تغییرات محیط، قالب و سیاست کد یکبار مصرف اعمال گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات پیامک',
        err instanceof Error ? err.message : 'مقادیر وارد شده را بررسی کنید.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!settings) return;
    setTesting(true);
    try {
      const res = await kashanehApi.testSmsConnection(settings.environment);
      setSettings(res.settings);
      if (typeof res.credit === 'number') setCredit(res.credit);
      showToast('نتیجه تست درگاه SMS.ir', res.message, res.ok ? 'success' : 'info');
      await loadGatewayResources(settings.environment);
    } catch (err) {
      showToast(
        'خطا در تست اتصال SMS.ir',
        err instanceof Error ? err.message : 'برقراری ارتباط با درگاه پیامک ناموفق بود.',
        'error'
      );
    } finally {
      setTesting(false);
    }
  };

  const openCreateTemplateModal = () => {
    setEditingTpl(null);
    setTplName('');
    setTplContent('کد تایید شما در سامانه املاک کاشانه: #Code#');
    setTplModalOpen(true);
  };

  const openEditTemplateModal = (tpl: SmsIrTemplate) => {
    if (!tpl.editable) {
      showToast('غیرقابل ویرایش', 'قالب با وضعیت ۱ (تایید در انتظار) قابل ویرایش نیست.', 'info');
      return;
    }
    setEditingTpl(tpl);
    setTplName(tpl.name);
    setTplContent(tpl.content);
    setTplModalOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setTplSaving(true);
    try {
      if (editingTpl) {
        await kashanehApi.updateSmsTemplate(editingTpl.templateId, {
          name: tplName,
          content: tplContent,
          environment: settings.environment,
        });
        showToast('قالب پیامک ویرایش شد', tplName, 'success');
      } else {
        await kashanehApi.createSmsTemplate({
          name: tplName,
          content: tplContent,
          environment: settings.environment,
        });
        showToast('قالب پیامک جدید ایجاد شد', tplName, 'success');
      }
      setTplModalOpen(false);
      await loadGatewayResources(settings.environment);
    } catch (err) {
      showToast(
        'خطا در ثبت قالب پیامک',
        err instanceof Error ? err.message : 'امکان ذخیره قالب وجود ندارد.',
        'error'
      );
    } finally {
      setTplSaving(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!deleteTplTarget || !settings) return;
    setTplDeleting(true);
    try {
      await kashanehApi.deleteSmsTemplate(deleteTplTarget.templateId, settings.environment);
      showToast('قالب حذف شد', deleteTplTarget.name, 'info');
      setDeleteTplTarget(null);
      await loadGatewayResources(settings.environment);
    } catch (err) {
      showToast(
        'خطا در حذف قالب',
        err instanceof Error ? err.message : 'امکان حذف قالب وجود ندارد.',
        'error'
      );
    } finally {
      setTplDeleting(false);
    }
  };

  const handleCheckDelivery = async (messageId: string) => {
    setCheckingMsgId(messageId);
    try {
      const updated = await kashanehApi.checkSmsLogDelivery(messageId);
      setLogs((prev) => prev.map((item) => (item.messageId === messageId ? updated : item)));
      showToast('وضعیت تحویل بروزرسانی شد', updated.deliveryLabel, 'success');
    } catch (err) {
      showToast(
        'خطا در استعلام تحویل',
        err instanceof Error ? err.message : 'امکان استعلام وضعیت وجود ندارد.',
        'error'
      );
    } finally {
      setCheckingMsgId(null);
    }
  };

  if (loading || !settings) {
    return (
      <AdminSection
        title="درگاه پیامک اختصاصی SMS.ir و کد یکبار مصرف (OTP)"
        description="تنظیمات کلید وب سرویس، ایزوله سازی محیط سندباکس/عملیاتی، قالب های اعتبارسنجی و گزارش تحویل."
        icon={<MessageSquare className="h-4 w-4" />}
        persistKey="ext_conn_smsir_otp"
        variant="default"
      >
        <div className="py-6 text-center text-xs text-slate-500">در حال بارگذاری تنظیمات SMS.ir...</div>
      </AdminSection>
    );
  }

  const isProdEnv = settings.environment === 'production';

  return (
    <AdminSection
      title="درگاه پیامک اختصاصی SMS.ir و کد یکبار مصرف (OTP)"
      description="احراز هویت مستقل با X-API-KEY، پشتیبانی از Sandbox و Production، مدیریت قالب و پایش تحویل پیامک."
      icon={<MessageSquare className="h-4 w-4" />}
      badge={
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={settings.enabled ? 'success' : 'neutral'}>
            {settings.enabled ? 'فعال' : 'غیرفعال'}
          </Badge>
          <Badge variant={isProdEnv ? 'gold' : 'navy'}>
            {isProdEnv ? 'محیط عملیاتی (Production)' : 'محیط سندباکس (Sandbox)'}
          </Badge>
          {credit !== null && (
            <Badge variant="navy">
              اعتبار: {formatNumberFa(credit)} {creditSimulated ? '(شبیه سازی)' : 'ریال/پیامک'}
            </Badge>
          )}
        </div>
      }
      persistKey="ext_conn_smsir_otp"
      variant="default"
      bodyClassName="space-y-6"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" isLoading={testing} onClick={() => void handleTestConnection()}>
            <Wifi className="h-3.5 w-3.5" />
            تست اتصال و اعتبار
          </Button>
          <Button size="sm" variant="outline" onClick={() => void loadAll()}>
            <RefreshCw className="h-3.5 w-3.5" />
            بروزرسانی
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSaveSettings} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-12 dark:border-slate-800 dark:bg-[#060F1D]">
          <div className="space-y-3 lg:col-span-6">
            <Switch
              checked={settings.enabled}
              onChange={(checked) => setSettings({ ...settings, enabled: checked })}
              label="فعال سازی ارسال کد یکبار مصرف (OTP) از طریق SMS.ir"
            />
            <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
              احراز هویت با درگاه به صورت انحصاری از طریق هدر <code dir="ltr">X-API-KEY</code> در سرور انجام می شود و هیچ کلیدی به مرورگر ارسال نمی گردد.
            </p>
          </div>
          <div className="lg:col-span-6">
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              انتخاب محیط فعال درگاه (ایزوله سازی کامل)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['sandbox', 'production'] as SmsIrEnvironment[]).map((envKey) => (
                <button
                  key={envKey}
                  type="button"
                  onClick={() => {
                    setSettings({ ...settings, environment: envKey });
                    void loadGatewayResources(envKey);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    settings.environment === envKey
                      ? envKey === 'production'
                        ? 'border-[#C59B27] bg-[#C59B27]/15 text-[#0B1F3A] dark:text-[#D4AF37]'
                        : 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-400'
                  }`}
                >
                  {envKey === 'sandbox' ? 'سندباکس (آزمایشی)' : 'عملیاتی (Production)'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Masked API Keys (Strict Isolation) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
                <KeyRound className="h-3.5 w-3.5 text-sky-500" />
                کلید وب سرویس سندباکس (Sandbox Key)
              </span>
              <Badge variant={settings.hasSandboxApiKey ? 'success' : 'neutral'}>
                {settings.hasSandboxApiKey
                  ? `ذخیره شده (${settings.sandboxApiKeyMasked})`
                  : 'شبیه ساز محلی بدون کلید'}
              </Badge>
            </div>
            <Input
              type="password"
              dir="ltr"
              value={sandboxApiKeyInput}
              onChange={(e) => {
                setSandboxApiKeyInput(e.target.value);
                setClearSandboxKey(false);
              }}
              placeholder={settings.hasSandboxApiKey ? 'برای جایگزینی کلید جدید وارد کنید' : 'کلید سندباکس SMS.ir (اختیاری)'}
            />
            {settings.hasSandboxApiKey && (
              <label className="flex items-center gap-2 text-[11px] text-rose-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearSandboxKey}
                  onChange={(e) => setClearSandboxKey(e.target.checked)}
                />
                حذف کلید سندباکس ذخیره شده هنگام ذخیره
              </label>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C59B27]" />
                کلید وب سرویس عملیاتی (Production Key)
              </span>
              <Badge variant={settings.hasProductionApiKey ? 'success' : 'warning'}>
                {settings.hasProductionApiKey
                  ? `ذخیره شده (${settings.productionApiKeyMasked})`
                  : 'تنظیم نشده'}
              </Badge>
            </div>
            <Input
              type="password"
              dir="ltr"
              value={productionApiKeyInput}
              onChange={(e) => {
                setProductionApiKeyInput(e.target.value);
                setClearProductionKey(false);
              }}
              placeholder={settings.hasProductionApiKey ? 'برای جایگزینی کلید جدید وارد کنید' : 'کلید X-API-KEY پنل عملیاتی SMS.ir'}
            />
            {settings.hasProductionApiKey && (
              <label className="flex items-center gap-2 text-[11px] text-rose-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearProductionKey}
                  onChange={(e) => setClearProductionKey(e.target.checked)}
                />
                حذف کلید عملیاتی ذخیره شده هنگام ذخیره
              </label>
            )}
          </div>
        </div>

        {/* Templates, Parameter Name, Lines & OTP Security Rules */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isProdEnv ? (
            <Input
              label="شناسه قالب عملیاتی (Template ID)"
              type="number"
              dir="ltr"
              value={settings.productionTemplateId ?? ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  productionTemplateId: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="مثال: 654321"
            />
          ) : (
            <Input
              label="شناسه قالب سندباکس (Template ID)"
              type="number"
              dir="ltr"
              value={settings.sandboxTemplateId}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  sandboxTemplateId: Math.max(1, Number(e.target.value) || 123456),
                })
              }
              placeholder="123456"
            />
          )}

          <Input
            label="نام پارامتر قالب (Parameter Name)"
            dir="ltr"
            value={settings.parameterName}
            onChange={(e) => setSettings({ ...settings, parameterName: e.target.value })}
            placeholder="Code"
          />

          <Select
            label="خط ارسال کننده ثبت شده (مدیریت خطوط)"
            value={settings.selectedLineNumber}
            onChange={(e) => setSettings({ ...settings, selectedLineNumber: e.target.value })}
          >
            <option value="">انتخاب خط از پنل SMS.ir</option>
            {lines.map((ln) => (
              <option key={ln} value={ln}>
                {ln}
              </option>
            ))}
          </Select>

          <Input
            label="تعداد ارقام کد OTP"
            type="number"
            min={4}
            max={8}
            dir="ltr"
            value={settings.otpLength}
            onChange={(e) =>
              setSettings({
                ...settings,
                otpLength: Math.max(4, Math.min(8, Number(e.target.value) || 5)),
              })
            }
          />
        </div>

        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
          نکته فنی ارسال با الگو (<code dir="ltr">/v1/send/verify</code>): در سرویس تایید سریع SMS.ir، خط ارسال به صورت خودکار بر اساس قالب تایید شده انجام می شود و فیلد خط صرفا برای مدیریت خطوط در حساب کاربری نگهداری می گردد.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="مدت اعتبار کد (ثانیه)"
            type="number"
            min={60}
            max={600}
            dir="ltr"
            value={settings.otpExpirySeconds}
            onChange={(e) =>
              setSettings({
                ...settings,
                otpExpirySeconds: Math.max(60, Math.min(600, Number(e.target.value) || 120)),
              })
            }
          />
          <Input
            label="فاصله ارسال مجدد (ثانیه)"
            type="number"
            min={30}
            max={300}
            dir="ltr"
            value={settings.otpResendCooldownSeconds}
            onChange={(e) =>
              setSettings({
                ...settings,
                otpResendCooldownSeconds: Math.max(30, Math.min(300, Number(e.target.value) || 60)),
              })
            }
          />
          <Input
            label="حداکثر تلاش نادرست"
            type="number"
            min={3}
            max={10}
            dir="ltr"
            value={settings.otpMaxAttempts}
            onChange={(e) =>
              setSettings({
                ...settings,
                otpMaxAttempts: Math.max(3, Math.min(10, Number(e.target.value) || 5)),
              })
            }
          />
          <Input
            label="سقف ارسال مجدد (۱۵ دقیقه)"
            type="number"
            min={2}
            max={15}
            dir="ltr"
            value={settings.otpMaxResendsPerWindow}
            onChange={(e) =>
              setSettings({
                ...settings,
                otpMaxResendsPerWindow: Math.max(2, Math.min(15, Number(e.target.value) || 5)),
              })
            }
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {settings.lastTestedAt
              ? `آخرین تست اتصال: ${formatDateTimeFa(settings.lastTestedAt)}`
              : 'هنوز تست اتصال انجام نشده است.'}
            {settings.lastErrorMessage ? ` — خطا: ${settings.lastErrorMessage}` : ''}
          </span>
          <Button type="submit" isLoading={saving}>
            <Save className="h-4 w-4" />
            ذخیره تنظیمات SMS.ir
          </Button>
        </div>
      </form>

      {/* Templates Table */}
      <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
              قالب های تایید پیامکی ({isProdEnv ? 'محیط عملیاتی SMS.ir' : 'محیط ایزوله سندباکس'})
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              برای OTP تنها قالب هایی با وضعیت ۲ (تایید شده آماده ارسال) و نوع ۱ (اعتبارسنجی) مجاز هستند. قالب با وضعیت ۱ قابل ویرایش نیست.
            </p>
          </div>
          <Button size="sm" variant="gold" onClick={openCreateTemplateModal}>
            <Plus className="h-3.5 w-3.5" />
            افزودن قالب جدید
          </Button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
              <tr>
                <th className="px-3 py-2.5">شناسه</th>
                <th className="px-3 py-2.5">نام و متن قالب</th>
                <th className="px-3 py-2.5">نوع و وضعیت</th>
                <th className="px-3 py-2.5">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {templatesLoading ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                    در حال دریافت قالب ها...
                  </td>
                </tr>
              ) : templates.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                    قالبی یافت نشد. برای مشاهده قالب های عملیاتی ابتدا کلید وب سرویس عملیاتی را ثبت کنید.
                  </td>
                </tr>
              ) : (
                templates.map((tpl) => {
                  const isActiveTpl = isProdEnv
                    ? settings.productionTemplateId === tpl.templateId
                    : settings.sandboxTemplateId === tpl.templateId;
                  return (
                    <tr key={tpl.templateId} className={isActiveTpl ? 'bg-emerald-50/40 dark:bg-emerald-950/15' : undefined}>
                      <td className="px-3 py-2.5 font-mono font-bold tabular-nums" dir="ltr">
                        {tpl.templateId}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-900 dark:text-white">{tpl.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{tpl.content}</p>
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={tpl.selectableForOtp ? 'success' : 'warning'}>
                            {tpl.statusLabel}
                          </Badge>
                          <Badge variant="neutral">{tpl.typeLabel}</Badge>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={isActiveTpl ? 'outline' : 'ghost'}
                            disabled={!tpl.selectableForOtp || isActiveTpl}
                            onClick={() => {
                              setSettings({
                                ...settings,
                                parameterName: tpl.parameterName || 'Code',
                                ...(isProdEnv
                                  ? { productionTemplateId: tpl.templateId }
                                  : { sandboxTemplateId: tpl.templateId }),
                              });
                              showToast('قالب انتخاب شد', `برای اعمال نهایی دکمه «ذخیره تنظیمات SMS.ir» را بزنید.`, 'info');
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isActiveTpl ? 'قالب فعال' : 'انتخاب برای OTP'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!tpl.editable}
                            onClick={() => openEditTemplateModal(tpl)}
                            title={tpl.editable ? 'ویرایش قالب' : 'قالب با وضعیت ۱ قابل ویرایش نیست'}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-600"
                            onClick={() => setDeleteTplTarget(tpl)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Logs Table */}
      <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
              گزارش ارسال و وضعیت تحویل پیامک ها ({toPersianDigits(logs.length)})
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              وضعیت ارسال اولیه به درگاه از وضعیت تحویل نهایی به گوشی گیرنده به صورت مجزا رصد می شود.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={logEnvFilter}
              onChange={(e) => {
                const next = e.target.value as SmsIrEnvironment | 'all';
                setLogEnvFilter(next);
                void loadLogs(next);
              }}
            >
              <option value="all">همه محیط ها</option>
              <option value="sandbox">سندباکس</option>
              <option value="production">عملیاتی</option>
            </Select>
            <Button size="sm" variant="outline" isLoading={logsLoading} onClick={() => void loadLogs(logEnvFilter)}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
              <tr>
                <th className="px-3 py-2.5">شماره / هدف</th>
                <th className="px-3 py-2.5">محیط و قالب</th>
                <th className="px-3 py-2.5">وضعیت ارسال</th>
                <th className="px-3 py-2.5">وضعیت تحویل</th>
                <th className="px-3 py-2.5">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-slate-400">
                    هنوز گزارشی برای ارسال کد یکبار مصرف ثبت نشده است.
                  </td>
                </tr>
              ) : (
                logs.slice(0, 30).map((log) => (
                  <tr key={log.id}>
                    <td className="px-3 py-2.5">
                      <span dir="ltr" className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {log.phoneMasked}
                      </span>
                      <p className="text-[11px] text-slate-500">{purposeLabelFa(log.purpose)}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={log.environment === 'production' ? 'gold' : 'navy'}>
                        {log.environment === 'production' ? 'عملیاتی' : 'سندباکس'}
                      </Badge>
                      <p className="mt-1 text-[11px] text-slate-500">
                        قالب: {log.templateId ? toPersianDigits(log.templateId) : '—'}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant={
                          log.sendStatus === 'sent'
                            ? 'success'
                            : log.sendStatus === 'sandbox_simulated'
                              ? 'neutral'
                              : 'danger'
                        }
                      >
                        {log.sendStatus === 'sent'
                          ? 'تحویل به درگاه'
                          : log.sendStatus === 'sandbox_simulated'
                            ? 'شبیه سازی سندباکس'
                            : 'ارسال ناموفق'}
                      </Badge>
                      {log.errorMessage && (
                        <p className="mt-1 max-w-xs text-[11px] text-rose-600">{log.errorMessage}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {log.deliveryLabel || 'نامشخص / در صف بررسی'}
                      </span>
                      {log.createdAt && (
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {formatDateTimeFa(log.createdAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {log.messageId ? (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={checkingMsgId === log.messageId}
                          onClick={() => void handleCheckDelivery(log.messageId)}
                        >
                          بررسی وضعیت تحویل
                        </Button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Template Dialog */}
      <Dialog
        open={tplModalOpen}
        onClose={() => !tplSaving && setTplModalOpen(false)}
        title={editingTpl ? 'ویرایش قالب پیامک SMS.ir' : 'ایجاد قالب پیامک جدید'}
        description="قالب باید شامل متغیر پارامتریک با علامت # مانند #Code# باشد."
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <Input
            label="نام قالب"
            required
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="مثال: کد ورود سامانه کاشانه"
          />
          <Textarea
            label="متن پیامک قالب"
            required
            rows={4}
            value={tplContent}
            onChange={(e) => setTplContent(e.target.value)}
            placeholder="کد تایید شما در املاک کاشانه: #Code#"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setTplModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" isLoading={tplSaving}>
              ذخیره قالب
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Template Confirm Dialog */}
      <Dialog
        open={Boolean(deleteTplTarget)}
        onClose={() => !tplDeleting && setDeleteTplTarget(null)}
        title="حذف قالب پیامک"
        description={
          deleteTplTarget
            ? `آیا از حذف قالب «${deleteTplTarget.name}» مطمئن هستید؟`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => setDeleteTplTarget(null)}>
            انصراف
          </Button>
          <Button type="button" variant="danger" isLoading={tplDeleting} onClick={() => void handleConfirmDeleteTemplate()}>
            تایید و حذف
          </Button>
        </div>
      </Dialog>
    </AdminSection>
  );
}
