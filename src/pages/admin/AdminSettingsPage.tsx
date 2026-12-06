import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Database,
  KeyRound,
  MapPin,
  Palette,
  Save,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { BrandEmblem } from '../../components/layout/BrandEmblem';
import { getSafeHttpUrl } from '../../components/layout/SocialBrandIcons';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Textarea, Select } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { AndroidAppDownloadConfig, SiteSettings } from '../../types/kashaneh';

async function resizeEmblemTo512(file: File): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('امکان پردازش تصویر لوگو وجود ندارد.'));
      el.src = objectUrl;
    });
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.clearRect(0, 0, size, size);
    const scale = Math.min(size / img.width, size / img.height);
    const drawWidth = Math.round(img.width * scale);
    const drawHeight = Math.round(img.height * scale);
    const offsetX = Math.round((size - drawWidth) / 2);
    const offsetY = Math.round((size - drawHeight) / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
    const outputMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
    const outputExt = outputMime === 'image/png' ? 'png' : 'webp';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('تبدیل تصویر ۵۱۲×۵۱۲ ناموفق بود.'))),
        outputMime,
        0.95
      );
    });
    return new File([blob], `brand-emblem-512.${outputExt}`, { type: outputMime });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function AdminSettingsPage() {
  const { user, isPrimaryAdmin, hasPermission } = useAuth();
  const canEditSettings = hasPermission('settings');
  const isAdmin = canEditSettings;
  const { showToast } = useToast();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [androidConfig, setAndroidConfig] = useState<AndroidAppDownloadConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingAndroid, setSavingAndroid] = useState(false);

  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const [siteData, appData] = await Promise.all([
        kashanehApi.getSiteSettings(),
        kashanehApi.getAndroidAppConfig(),
      ]);
      setSettings(siteData);
      setAndroidConfig(appData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات سامانه');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !canEditSettings) return;
    const phoneChecks = [
      !settings.mainPhone.includes('placeholder')
        ? validatePhoneErrorFa(settings.mainPhone, { required: false, label: 'شماره تماس اصلی' })
        : null,
      !settings.officePhone.includes('placeholder')
        ? validatePhoneErrorFa(settings.officePhone, { required: false, label: 'تلفن ثابت دفتر' })
        : null,
      !settings.supportPhone.includes('placeholder')
        ? validatePhoneErrorFa(settings.supportPhone, { required: false, label: 'شماره پشتیبانی' })
        : null,
    ].filter(Boolean);
    if (phoneChecks.length > 0) {
      showToast('شماره تماس نامعتبر', String(phoneChecks[0]), 'error');
      return;
    }

    const socialFields: Array<{ label: string; value: string }> = [
      { label: 'اینستاگرام', value: settings.instagramUrl },
      { label: 'تلگرام', value: settings.telegramUrl },
      { label: 'واتساپ', value: settings.whatsappUrl },
      { label: 'روبیکا', value: settings.rubikaUrl },
    ];
    for (const item of socialFields) {
      if (item.value.trim() && !getSafeHttpUrl(item.value)) {
        showToast(
          'لینک شبکه اجتماعی نامعتبر',
          `آدرس ${item.label} باید با http:// یا https:// معتبر وارد شود.`,
          'error'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await kashanehApi.updateSiteSettings(settings);
      setSettings(updated);
      showToast(
        'تنظیمات سامانه ذخیره شد',
        'تغییرات برند، تماس، شبکه های اجتماعی، نقشه، کمیسیون و محدودیت رسانه اعمال گردید.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'ذخیره تنظیمات با خطا مواجه شد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUploadBrandEmblem = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !settings || !isAdmin) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('فرمت نامعتبر', 'نشان برند باید با فرمت PNG، JPG یا WebP باشد.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('حجم فایل زیاد است', 'حداکثر حجم مجاز برای نشان تجاری ۱۰ مگابایت است.', 'error');
      return;
    }
    setUploadingLogo(true);
    try {
      const normalizedFile = await resizeEmblemTo512(file);
      const asset = await kashanehApi.uploadMediaFile(normalizedFile, {
        scope: 'brand_logo',
        title: settings.brandName || 'نشان تجاری کاشانه',
        alt: settings.brandName || 'نشان تجاری کاشانه',
        dimensions: '512x512',
      });
      const updated = await kashanehApi.updateSiteSettings({
        ...settings,
        brandLogoUrl: asset.url,
      });
      setSettings(updated);
      showToast('نشان تجاری ۵۱۲×۵۱۲ بروزرسانی شد', 'لوگوی جدید در تمام بخش های سایت اعمال گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در بارگذاری نشان تجاری',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveBrandEmblem = async () => {
    if (!settings || !isAdmin) return;
    setUploadingLogo(true);
    try {
      const updated = await kashanehApi.updateSiteSettings({
        ...settings,
        brandLogoUrl: '',
      });
      setSettings(updated);
      showToast('لوگوی اختصاصی حذف شد', 'نشان پیش فرض کاشانه بازگردانی شد.', 'info');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin || !user) return;
    if (newAdminPassword.trim().length < 8) {
      showToast('رمز کوتاه است', 'رمز عبور جدید مدیر اصلی باید حداقل ۸ کاراکتر باشد.', 'error');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      showToast('عدم تطابق', 'تکرار رمز عبور جدید با مقدار وارد شده یکسان نیست.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await kashanehApi.createOrUpdateAdminUser({
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username || 'admin',
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        password: newAdminPassword,
      });
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      showToast('رمز عبور مدیریت تغییر یافت', 'در ورود بعدی از رمز جدید استفاده کنید.', 'success');
    } catch (err) {
      showToast(
        'خطا در تغییر رمز عبور',
        err instanceof Error ? err.message : 'تغییر رمز عبور ناموفق بود.',
        'error'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveAndroid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!androidConfig || !isAdmin) return;
    setSavingAndroid(true);
    try {
      const updated = await kashanehApi.updateAndroidAppConfig(
        {
          appTitle: androidConfig.appTitle,
          versionName: androidConfig.versionName,
          versionCode: androidConfig.versionCode,
          releaseNotes: androidConfig.releaseNotes,
          fileSizeLabel: androidConfig.fileSizeLabel,
          sha256Checksum: androidConfig.sha256Checksum,
          directDownloadEnabled: androidConfig.direct.enabled,
          apkDownloadUrl: androidConfig.direct.url,
          bazaarDownloadEnabled: androidConfig.bazaar.enabled,
          bazaarUrl: androidConfig.bazaar.url,
        },
        user?.username || user?.fullName || 'مدیر سیستم'
      );
      setAndroidConfig(updated);
      showToast(
        'تنظیمات دانلود اپلیکیشن Android ذخیره شد',
        'اطلاعات نسخه، وضعیت فعال بودن و لینک های دانلود بروزرسانی گردید.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در اعتبارسنجی یا ذخیره تنظیمات اپلیکیشن',
        err instanceof Error ? err.message : 'مقادیر وارد شده را بررسی کنید.',
        'error'
      );
    } finally {
      setSavingAndroid(false);
    }
  };

  return (
    <AdminLayout title="تنظیمات عمومی سامانه" breadcrumb="تنظیمات عمومی">
      <SeoHead
        title="تنظیمات عمومی سامانه | پنل کاشانه"
        description="تنظیمات هویت بصری، شماره ها، نقشه دفتر، کمیسیون معاملات و قوانین رسانه در کاشانه."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadSettings} />}

      {!loading && !error && settings && (
        <div className="mx-auto max-w-5xl space-y-6">
          {!isAdmin && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                تغییر تنظیمات تنها با دسترسی مدیر کل مجاز است. در حال حاضر در حالت مشاهده هستید.
              </span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-6">
            {/* Brand Name & 512x512 Emblem Upload */}
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  نام مجموعه و نشان تجاری (لوگو ۵۱۲×۵۱۲)
                </h2>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="flex items-center gap-4">
                  <div
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-200 p-2 dark:border-slate-700"
                    style={{
                      backgroundImage:
                        'repeating-conic-gradient(#e2e8f0 0% 25%, transparent 0% 50%)',
                      backgroundSize: '12px 12px',
                    }}
                  >
                    <BrandEmblem
                      logoUrl={settings.brandLogoUrl}
                      brandName={settings.brandName}
                      variant="light"
                      sizeClassName="h-16 w-16"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                      {settings.brandName}
                    </p>
                    <p className="text-xs text-slate-500">{settings.tagline}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      ابعاد استاندارد: ۵۱۲×۵۱۲ پیکسل (PNG با حفظ شفافیت، JPG یا WebP)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D] ${
                      !isAdmin || uploadingLogo ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingLogo
                        ? 'در حال پردازش و بارگذاری...'
                        : settings.brandLogoUrl
                          ? 'تغییر نشان تجاری'
                          : 'بارگذاری نشان تجاری'}
                    </span>
                    <input
                      type="file"
                      disabled={!isAdmin || uploadingLogo}
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        void handleUploadBrandEmblem(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  {settings.brandLogoUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!isAdmin || uploadingLogo}
                      onClick={handleRemoveBrandEmblem}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      حذف لوگو
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="نام مجموعه"
                  disabled={!isAdmin}
                  value={settings.brandName}
                  onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                />
                <Input
                  label="شعار برند"
                  disabled={!isAdmin}
                  value={settings.tagline}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                />
              </div>
            </div>

            {/* Phones, Address & Map */}
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#C59B27]" />
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    اطلاعات تماس دفتر، شبکه ها و نقشه موقعیت
                  </h2>
                </div>
                <Switch
                  checked={settings.officeMapConfigured}
                  disabled={!isAdmin}
                  onChange={(officeMapConfigured) =>
                    setSettings({ ...settings, officeMapConfigured })
                  }
                  label="نمایش نقشه دفتر در تماس با ما"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="شماره تماس اصلی"
                  dir="ltr"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  placeholder={PHONE_PLACEHOLDER_FA}
                  disabled={!isAdmin}
                  value={settings.mainPhone.includes('placeholder') ? '' : settings.mainPhone}
                  onChange={(e) =>
                    setSettings({ ...settings, mainPhone: sanitizePhoneInput(e.target.value) })
                  }
                />
                <Input
                  label="تلفن ثابت دفتر"
                  dir="ltr"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  placeholder={PHONE_PLACEHOLDER_FA}
                  disabled={!isAdmin}
                  value={settings.officePhone.includes('placeholder') ? '' : settings.officePhone}
                  onChange={(e) =>
                    setSettings({ ...settings, officePhone: sanitizePhoneInput(e.target.value) })
                  }
                />
                <Input
                  label="شماره پشتیبانی"
                  dir="ltr"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  placeholder={PHONE_PLACEHOLDER_FA}
                  disabled={!isAdmin}
                  value={settings.supportPhone.includes('placeholder') ? '' : settings.supportPhone}
                  onChange={(e) =>
                    setSettings({ ...settings, supportPhone: sanitizePhoneInput(e.target.value) })
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="ایمیل پشتیبانی"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.supportEmail}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                />
                <Input
                  label="ساعات کاری دفتر"
                  disabled={!isAdmin}
                  value={settings.workingHours}
                  onChange={(e) => setSettings({ ...settings, workingHours: e.target.value })}
                />
              </div>

              <Input
                label="نشانی دفتر مرکزی"
                disabled={!isAdmin}
                value={settings.officeAddress}
                onChange={(e) => setSettings({ ...settings, officeAddress: e.target.value })}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="لینک اینستاگرام (فوتر و تماس)"
                  dir="ltr"
                  placeholder="https://instagram.com/..."
                  disabled={!canEditSettings}
                  value={settings.instagramUrl}
                  onChange={(e) => setSettings({ ...settings, instagramUrl: e.target.value })}
                />
                <Input
                  label="لینک تلگرام (فوتر و تماس)"
                  dir="ltr"
                  placeholder="https://t.me/..."
                  disabled={!canEditSettings}
                  value={settings.telegramUrl}
                  onChange={(e) => setSettings({ ...settings, telegramUrl: e.target.value })}
                />
                <Input
                  label="لینک واتساپ (فوتر و تماس)"
                  dir="ltr"
                  placeholder="https://wa.me/..."
                  disabled={!canEditSettings}
                  value={settings.whatsappUrl}
                  onChange={(e) => setSettings({ ...settings, whatsappUrl: e.target.value })}
                />
                <Input
                  label="لینک روبیکا (فوتر و تماس)"
                  dir="ltr"
                  placeholder="https://rubika.ir/..."
                  disabled={!canEditSettings}
                  value={settings.rubikaUrl}
                  onChange={(e) => setSettings({ ...settings, rubikaUrl: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="مختصات پیش فرض نقشه"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.defaultMapCenter}
                  onChange={(e) => setSettings({ ...settings, defaultMapCenter: e.target.value })}
                />
                <Input
                  label="سطح بزرگنمایی پیش فرض نقشه"
                  type="number"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.defaultMapZoom}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultMapZoom: Number(e.target.value) || 14 })
                  }
                />
              </div>
            </div>

            {/* Commission Rules */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  تنظیمات ابزار محاسبه کمیسیون معاملات
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="درصد پایه کمیسیون خرید و فروش (٪)"
                  type="number"
                  step="0.05"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.commissionConfig.salePercentRate}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      commissionConfig: {
                        ...settings.commissionConfig,
                        salePercentRate: Number(e.target.value) || 0.25,
                      },
                    })
                  }
                />
                <Input
                  label="ضریب کمیسیون رهن و اجاره (از اجاره یک ماه)"
                  type="number"
                  step="0.05"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.commissionConfig.rentMonthFactor}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      commissionConfig: {
                        ...settings.commissionConfig,
                        rentMonthFactor: Number(e.target.value) || 0.25,
                      },
                    })
                  }
                />
                <Input
                  label="درصد مالیات بر ارزش افزوده (٪)"
                  type="number"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.commissionConfig.taxPercent}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      commissionConfig: {
                        ...settings.commissionConfig,
                        taxPercent: Number(e.target.value) || 10,
                      },
                    })
                  }
                />
              </div>

              <Textarea
                label="توضیح نمایش داده شده در ابزار محاسبه کمیسیون"
                rows={2}
                disabled={!isAdmin}
                value={settings.commissionConfig.configurableNote}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    commissionConfig: {
                      ...settings.commissionConfig,
                      configurableNote: e.target.value,
                    },
                  })
                }
              />
            </div>

            {/* Storage, Media Limits & Backup */}
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  محدودیت های رسانه، فضای ذخیره سازی و پشتیبان گیری
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <Input
                  label="تعداد فایل در هر صفحه"
                  type="number"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.itemsPerPage}
                  onChange={(e) =>
                    setSettings({ ...settings, itemsPerPage: Number(e.target.value) || 9 })
                  }
                />
                <Input
                  label="حداکثر تصویر هر ملک (ادمین)"
                  type="number"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.maxImagesPerProperty}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxImagesPerProperty: Math.min(30, Number(e.target.value) || 30),
                    })
                  }
                />
                <Input
                  label="حداکثر تصویر در فرم مشتری"
                  type="number"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.maxUserAdImages}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxUserAdImages: Math.min(20, Number(e.target.value) || 10),
                    })
                  }
                />
                <Select
                  label="دوره پشتیبان گیری خودکار"
                  disabled={!isAdmin}
                  value={settings.backupFrequency}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      backupFrequency: e.target.value as 'daily' | 'weekly',
                    })
                  }
                >
                  <option value="daily">روزانه</option>
                  <option value="weekly">هفتگی</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="حداکثر حجم مجاز رسانه"
                  disabled={!isAdmin}
                  value={settings.maxMediaSizeLabel}
                  onChange={(e) => setSettings({ ...settings, maxMediaSizeLabel: e.target.value })}
                />
                <Input
                  label="فرمت های مجاز رسانه"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={settings.allowedMediaFormatsLabel}
                  onChange={(e) =>
                    setSettings({ ...settings, allowedMediaFormatsLabel: e.target.value })
                  }
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <Switch
                  checked={settings.autoBackupEnabled}
                  disabled={!isAdmin}
                  onChange={(autoBackupEnabled) => setSettings({ ...settings, autoBackupEnabled })}
                  label="پشتیبان گیری خودکار فعال باشد"
                />
                <Switch
                  checked={settings.maintenanceMode}
                  disabled={!isAdmin}
                  onChange={(maintenanceMode) => setSettings({ ...settings, maintenanceMode })}
                  label="حالت تعمیر و نگهداری سایت"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={!isAdmin} isLoading={saving}>
                <Save className="h-4 w-4" />
                ذخیره تنظیمات سامانه
              </Button>
            </div>
          </form>

          {/* Admin Password Change — Primary Admin Only */}
          {isPrimaryAdmin && (
            <form
              onSubmit={handlePasswordChange}
              className="space-y-4 rounded-2xl border border-[#C59B27]/40 bg-white p-6 dark:bg-[#0B172A]"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  تغییر رمز عبور مدیر اصلی سامانه
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="رمز عبور جدید"
                  type="password"
                  dir="ltr"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="حداقل ۸ کاراکتر"
                />
                <Input
                  label="تکرار رمز عبور جدید"
                  type="password"
                  dir="ltr"
                  value={confirmAdminPassword}
                  onChange={(e) => setConfirmAdminPassword(e.target.value)}
                  placeholder="تکرار رمز جدید"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="outline" isLoading={savingPassword}>
                  بروزرسانی رمز عبور
                </Button>
              </div>
            </form>
          )}

          {/* Central Android App Download Configuration */}
          {androidConfig && (
            <form
              onSubmit={handleSaveAndroid}
              className="space-y-5 rounded-2xl border border-[#C59B27]/45 bg-white p-6 dark:border-[#C59B27]/35 dark:bg-[#0B172A]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#C59B27]" />
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    تنظیمات مرکزی دانلود اپلیکیشن Android
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                    باز شدن پنجره: {formatNumberFa(androidConfig.stats.modalOpenCount)}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                    کلیک APK مستقیم: {formatNumberFa(androidConfig.stats.directDownloadClicks)}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                    کلیک کافه بازار: {formatNumberFa(androidConfig.stats.bazaarRedirectClicks)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="عنوان اپلیکیشن"
                  disabled={!isAdmin}
                  value={androidConfig.appTitle}
                  onChange={(e) =>
                    setAndroidConfig({ ...androidConfig, appTitle: e.target.value })
                  }
                />
                <Input
                  label="نسخه اپلیکیشن (Version Name)"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={androidConfig.versionName}
                  onChange={(e) =>
                    setAndroidConfig({ ...androidConfig, versionName: e.target.value })
                  }
                  placeholder="مثال: 1.0.0"
                />
                <Input
                  label="حجم فایل (Size Label)"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={androidConfig.fileSizeLabel}
                  onChange={(e) =>
                    setAndroidConfig({ ...androidConfig, fileSizeLabel: e.target.value })
                  }
                  placeholder="مثال: 24 MB"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="کد نسخه عددی (Version Code)"
                  type="number"
                  min={1}
                  dir="ltr"
                  disabled={!isAdmin}
                  value={androidConfig.versionCode}
                  onChange={(e) =>
                    setAndroidConfig({
                      ...androidConfig,
                      versionCode: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
                <div className="sm:col-span-2">
                  <Input
                    label="هش امنیتی SHA-256 فایل APK (اختیاری)"
                    dir="ltr"
                    disabled={!isAdmin}
                    value={androidConfig.sha256Checksum}
                    onChange={(e) =>
                      setAndroidConfig({ ...androidConfig, sha256Checksum: e.target.value })
                    }
                    placeholder="64 کاراکتر هگزادسیمال جهت بررسی اصالت فایل"
                  />
                </div>
              </div>

              <Textarea
                label="توضیحات نسخه و تغییرات (Release Notes)"
                rows={2}
                disabled={!isAdmin}
                value={androidConfig.releaseNotes}
                onChange={(e) =>
                  setAndroidConfig({ ...androidConfig, releaseNotes: e.target.value })
                }
                placeholder="توضیحات این نسخه بدون نیاز به تغییر کد Frontend"
              />

              <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="space-y-3">
                  <Switch
                    checked={androidConfig.direct.enabled}
                    disabled={!isAdmin}
                    onChange={(enabled) =>
                      setAndroidConfig({
                        ...androidConfig,
                        direct: { ...androidConfig.direct, enabled },
                      })
                    }
                    label="فعال سازی دانلود مستقیم فایل APK"
                  />
                  <Input
                    label="آدرس امن فایل APK (HTTPS و پسوند .apk — خالی = به زودی)"
                    dir="ltr"
                    disabled={!isAdmin}
                    value={androidConfig.direct.url}
                    onChange={(e) =>
                      setAndroidConfig({
                        ...androidConfig,
                        direct: { ...androidConfig.direct, url: e.target.value },
                      })
                    }
                    placeholder="https://dl.your-domain.ir/releases/kashaneh.apk"
                  />
                </div>

                <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <Switch
                    checked={androidConfig.bazaar.enabled}
                    disabled={!isAdmin}
                    onChange={(enabled) =>
                      setAndroidConfig({
                        ...androidConfig,
                        bazaar: { ...androidConfig.bazaar, enabled },
                      })
                    }
                    label="فعال سازی دریافت از فروشگاه کافه بازار"
                  />
                  <Input
                    label="لینک رسمی صفحه اپلیکیشن در کافه بازار (https://cafebazaar.ir/... — خالی = به زودی)"
                    dir="ltr"
                    disabled={!isAdmin}
                    value={androidConfig.bazaar.url}
                    onChange={(e) =>
                      setAndroidConfig({
                        ...androidConfig,
                        bazaar: { ...androidConfig.bazaar, url: e.target.value },
                      })
                    }
                    placeholder="https://cafebazaar.ir/app/ir.kashaneh.app"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={!isAdmin} isLoading={savingAndroid}>
                  <Save className="h-4 w-4" />
                  ذخیره تنظیمات اپلیکیشن Android
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
