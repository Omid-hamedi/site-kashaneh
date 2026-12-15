import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calculator,
  Copy,
  Database,
  Globe,
  KeyRound,
  Link2,
  MapPin,
  MessageSquare,
  Palette,
  Save,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { PanelBackgroundColorCard } from '../../components/admin/PanelBackgroundColorCard';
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
  validateAndNormalizePublicSiteUrlFa,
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
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [siteUrlError, setSiteUrlError] = useState<string | null>(null);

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

    const siteUrlCheck = validateAndNormalizePublicSiteUrlFa(settings.publicSiteUrl || '');
    if (!siteUrlCheck.ok) {
      setSiteUrlError(siteUrlCheck.error);
      showToast('آدرس اصلی سایت نامعتبر', siteUrlCheck.error, 'error');
      return;
    }
    setSiteUrlError(null);

    setSaving(true);
    try {
      const updated = await kashanehApi.updateSiteSettings({
        ...settings,
        publicSiteUrl: siteUrlCheck.value,
      });
      setSettings(updated);
      showToast(
        'تنظیمات سامانه ذخیره شد',
        'تغییرات برند، آیکون و آدرس اصلی سایت (متصل به سئو)، تماس و محدودیت رسانه اعمال گردید.',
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

  const handleUploadFavicon = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !settings || !isAdmin) return;
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const allowedFavMime = ['image/png', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];
    if (!allowedFavMime.includes(file.type) && ext !== 'ico') {
      showToast('فرمت آیکون نامعتبر است', 'فایل Favicon باید با فرمت ICO، PNG یا WebP باشد.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('حجم آیکون زیاد است', 'حداکثر حجم مجاز برای آیکون سایت (Favicon) برابر ۲ مگابایت است.', 'error');
      return;
    }
    setUploadingFavicon(true);
    try {
      const asset = await kashanehApi.uploadMediaFile(file, {
        scope: 'favicon',
        title: `${settings.brandName || 'کاشانه'} - Favicon`,
        alt: settings.brandName || 'آیکون سایت',
        dimensions: ext === 'ico' ? 'ICO Multi-Size' : 'Favicon',
      });
      const updated = await kashanehApi.updateSiteSettings({
        ...settings,
        faviconUrl: asset.url,
      });
      setSettings(updated);
      showToast('آیکون سایت (Favicon) بروزرسانی شد', 'آیکون جدید بلافاصله در تب مرورگر اعمال گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در بارگذاری آیکون سایت',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setUploadingFavicon(false);
    }
  };

  const handleRemoveFavicon = async () => {
    if (!settings || !isAdmin) return;
    setUploadingFavicon(true);
    try {
      const updated = await kashanehApi.updateSiteSettings({
        ...settings,
        faviconUrl: '',
      });
      setSettings(updated);
      showToast('آیکون اختصاصی سایت حذف شد', 'آیکون پیش فرض یا لوگوی برند به عنوان آیکون تب مرورگر نمایش داده می شود.', 'info');
    } finally {
      setUploadingFavicon(false);
    }
  };

  const handleCopyPublicSiteUrl = async () => {
    const raw = (settings?.publicSiteUrl || '').trim();
    const target = raw || (typeof window !== 'undefined' ? window.location.origin : '');
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      showToast('نشانی سایت کپی شد', target, 'success');
    } catch {
      showToast('امکان کپی خودکار نبود', 'آدرس را به صورت دستی انتخاب و کپی کنید.', 'info');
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

          <PanelBackgroundColorCard persistKey="settings_panel_background_color" />

          <form onSubmit={handleSave} className="space-y-5">
            {/* Brand Name & 512x512 Emblem Upload */}
            <AdminSection
              title="نام مجموعه و نشان تجاری (لوگو ۵۱۲×۵۱۲)"
              description="مدیریت نام برند، شعار تجاری و بارگذاری لوگوی اصلی وب سایت."
              icon={<Palette className="h-4 w-4" />}
              persistKey="settings_brand"
              variant="default"
              bodyClassName="space-y-5"
            >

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
            </AdminSection>

            {/* Site Favicon & Central Website URL (Synced directly with SEO) */}
            <AdminSection
              title="آیکون اختصاصی سایت (Favicon) و آدرس اصلی اینترنتی (متصل به سئو)"
              description="مدیریت آیکون تب مرورگر و دامنه مرکزی متصل به Canonical، Sitemap و ربات ها."
              icon={<Globe className="h-4 w-4" />}
              persistKey="settings_domain_favicon"
              variant="gold"
              bodyClassName="space-y-5"
              headerActions={
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <Link2 className="h-3.5 w-3.5" />
                  منبع واحد برای Canonical، Sitemap و robots.txt
                </span>
              }
            >

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-700 dark:bg-[#0B172A]">
                    {settings.faviconUrl ? (
                      <img
                        src={settings.faviconUrl}
                        alt="Favicon"
                        className="h-10 w-10 rounded-md object-contain"
                      />
                    ) : (
                      <BrandEmblem
                        logoUrl={settings.brandLogoUrl}
                        brandName={settings.brandName}
                        variant="light"
                        sizeClassName="h-10 w-10"
                      />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] shadow-2xs dark:border-slate-700 dark:bg-[#0B172A]">
                      {settings.faviconUrl ? (
                        <img src={settings.faviconUrl} alt="" className="h-3.5 w-3.5 rounded-xs object-contain" />
                      ) : (
                        <Globe className="h-3.5 w-3.5 text-[#C59B27]" />
                      )}
                      <span className="max-w-[180px] truncate font-medium text-slate-700 dark:text-slate-200">
                        {settings.brandName || 'املاک کاشانه'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      فرمت های مجاز Favicon: ICO، PNG یا WebP (حداکثر ۲ مگابایت، پیشنهاد ۳۲×۳۲ یا ۶۴×۶۴ پیکسل)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D] ${
                      !isAdmin || uploadingFavicon ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingFavicon
                        ? 'در حال بارگذاری...'
                        : settings.faviconUrl
                          ? 'تغییر آیکون سایت'
                          : 'بارگذاری آیکون سایت'}
                    </span>
                    <input
                      type="file"
                      disabled={!isAdmin || uploadingFavicon}
                      accept=".ico,image/x-icon,image/vnd.microsoft.icon,image/png,image/webp"
                      onChange={(e) => {
                        void handleUploadFavicon(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  {settings.faviconUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!isAdmin || uploadingFavicon}
                      onClick={handleRemoveFavicon}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      حذف آیکون
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[260px] flex-1">
                    <Input
                      label="آدرس اصلی اینترنتی سایت (URL مرکزی)"
                      dir="ltr"
                      disabled={!isAdmin}
                      placeholder="https://your-domain.ir"
                      value={settings.publicSiteUrl || ''}
                      error={siteUrlError || undefined}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings({ ...settings, publicSiteUrl: val });
                        const check = validateAndNormalizePublicSiteUrlFa(val);
                        setSiteUrlError(check.ok ? null : check.error);
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyPublicSiteUrl}
                    className="h-10 shrink-0"
                  >
                    <Copy className="h-4 w-4" />
                    کپی نشانی
                  </Button>
                </div>
                <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  این نشانی تنها مرجع دامنه در کل سامانه است و به صورت خودکار در Canonical URL صفحات، نقشه سایت (sitemap.xml)، فایل robots.txt، تگ های Open Graph و لینک آگهی ربات ها استفاده می شود. در صورت خالی ماندن، دامنه جاری سرور مبنا قرار می گیرد.
                </p>
              </div>
            </AdminSection>

            {/* Phones, Address & Map */}
            <AdminSection
              title="اطلاعات تماس دفتر، شبکه ها و نقشه موقعیت"
              description="تنظیم شماره های تماس، آدرس دفتر، لینک شبکه های اجتماعی و موقعیت نقشه."
              icon={<MapPin className="h-4 w-4" />}
              persistKey="settings_contact_map"
              variant="jade"
              bodyClassName="space-y-5"
              headerActions={
                <Switch
                  checked={settings.officeMapConfigured}
                  disabled={!isAdmin}
                  onChange={(officeMapConfigured) =>
                    setSettings({ ...settings, officeMapConfigured })
                  }
                  label="نمایش نقشه دفتر در تماس با ما"
                />
              }
            >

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
            </AdminSection>

            {/* Commission Rules */}
            <AdminSection
              title="تنظیمات ابزار محاسبه کمیسیون معاملات"
              description="تعریف درصد کمیسیون فروش، ضریب رهن و اجاره و مالیات بر ارزش افزوده."
              icon={<Calculator className="h-4 w-4" />}
              persistKey="settings_commission"
              variant="cream"
              bodyClassName="space-y-4"
            >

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
            </AdminSection>

            {/* Storage, Media Limits & Backup */}
            <AdminSection
              title="محدودیت های رسانه، فضای ذخیره سازی و پشتیبان گیری"
              description="تعداد فایل در صفحه، سقف تصویر هر آگهی، پشتیبان گیری و حالت تعمیر سایت."
              icon={<Database className="h-4 w-4" />}
              persistKey="settings_media_backup"
              variant="slate"
              bodyClassName="space-y-5"
            >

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
            </AdminSection>

            <div className="flex justify-end">
              <Button type="submit" disabled={!isAdmin} isLoading={saving}>
                <Save className="h-4 w-4" />
                ذخیره تنظیمات سامانه
              </Button>
            </div>
          </form>

          {/* Admin Password Change — Primary Admin Only */}
          {isPrimaryAdmin && (
            <form onSubmit={handlePasswordChange}>
              <AdminSection
                title="تغییر رمز عبور مدیر اصلی سامانه"
                description="بروزرسانی امن رمز عبور ورود مدیریت ارشد."
                icon={<KeyRound className="h-4 w-4" />}
                persistKey="settings_primary_password"
                variant="gold"
                defaultOpen={false}
                bodyClassName="space-y-4"
              >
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
              </AdminSection>
            </form>
          )}

          {/* SMS.ir Gateway Quick Access Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex items-start gap-3">
              <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  تنظیمات درگاه پیامک اختصاصی SMS.ir و کد یکبار مصرف (OTP)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  مدیریت کلید وب سرویس X-API-KEY، محیط سندباکس/عملیاتی، قالب های تایید و گزارش تحویل در بخش ارتباطات خارجی قرار دارد.
                </p>
              </div>
            </div>
            <Link to="/admin/external-connections">
              <Button size="sm" variant="outline">
                باز کردن تنظیمات SMS.ir
              </Button>
            </Link>
          </div>

          {/* Central Android App Download Configuration */}
          {androidConfig && (
            <form onSubmit={handleSaveAndroid}>
              <AdminSection
                title="تنظیمات مرکزی دانلود اپلیکیشن Android"
                description="مدیریت نسخه فایل APK، لینک کافه بازار و آمار کلیک های دانلود."
                icon={<Smartphone className="h-4 w-4" />}
                persistKey="settings_android_app"
                variant="sky"
                bodyClassName="space-y-5"
                headerActions={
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
                }
              >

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
              </AdminSection>
            </form>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
