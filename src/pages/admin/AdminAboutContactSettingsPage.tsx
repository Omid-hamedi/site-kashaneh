import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Copy,
  Globe,
  MapPin,
  Phone,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { getSafeHttpUrl } from '../../components/layout/SocialBrandIcons';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useToast } from '../../contexts/ToastContext';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { AboutContactConfig, AboutServiceCard } from '../../types/kashaneh';

const CARD_ICON_OPTIONS = [
  { value: 'building', label: 'ساختمان و املاک' },
  { value: 'shield', label: 'امنیت و حریم خصوصی' },
  { value: 'award', label: 'کیفیت و پشتیبانی' },
  { value: 'users', label: 'تیم مشاوران' },
  { value: 'phone', label: 'پاسخگویی مستقیم' },
  { value: 'map', label: 'پوشش نقشه شهری' },
  { value: 'check', label: 'تضمین معامله شفاف' },
];

export function AdminAboutContactSettingsPage() {
  const { hasPermission, user } = useAuth();
  const { publicSiteUrl } = useSiteExperience();
  const isAdmin = hasPermission('content');
  const { showToast } = useToast();

  const [config, setConfig] = useState<AboutContactConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [officeUploadPreview, setOfficeUploadPreview] = useState<string | null>(null);
  const [ownerUploadPreview, setOwnerUploadPreview] = useState<string | null>(null);
  const [uploadingOfficeImg, setUploadingOfficeImg] = useState(false);
  const [uploadingOwnerImg, setUploadingOwnerImg] = useState(false);

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await kashanehApi.getAboutContactConfig();
      setConfig(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات درباره ما و تماس با ما');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  useEffect(() => {
    return () => {
      if (officeUploadPreview) URL.revokeObjectURL(officeUploadPreview);
      if (ownerUploadPreview) URL.revokeObjectURL(ownerUploadPreview);
    };
  }, [officeUploadPreview, ownerUploadPreview]);

  const handleImageUpload = async (
    target: 'office' | 'owner',
    fileList: FileList | null
  ) => {
    const file = fileList?.[0];
    if (!file || !config || !isAdmin) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('فرمت نامعتبر', 'تصویر باید با فرمت JPG، PNG یا WebP باشد.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('حجم فایل زیاد است', 'حداکثر حجم مجاز برای تصویر ۱۵ مگابایت است.', 'error');
      return;
    }

    const preview = URL.createObjectURL(file);
    if (target === 'office') {
      setOfficeUploadPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return preview;
      });
      setUploadingOfficeImg(true);
    } else {
      setOwnerUploadPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return preview;
      });
      setUploadingOwnerImg(true);
    }

    try {
      const asset = await kashanehApi.uploadMediaFile(file, {
        scope: 'cms',
        title:
          target === 'office'
            ? config.aboutOfficeImageLabel || 'تصویر دفتر املاک کاشانه'
            : config.aboutOwnerName || 'تصویر مدیریت املاک کاشانه',
        alt:
          target === 'office'
            ? config.aboutOfficeImageLabel || 'تصویر دفتر املاک کاشانه'
            : config.aboutOwnerName || 'تصویر مدیریت املاک کاشانه',
      });

      setConfig((prev) =>
        prev
          ? {
              ...prev,
              ...(target === 'office'
                ? { aboutOfficeImageUrl: asset.url }
                : { aboutOwnerImageUrl: asset.url }),
            }
          : prev
      );
      showToast('تصویر روی سرور بارگذاری شد', 'برای ثبت نهایی تغییرات، دکمه ذخیره را بزنید.', 'success');
    } catch (err) {
      showToast(
        'خطا در بارگذاری تصویر',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      if (target === 'office') {
        setUploadingOfficeImg(false);
        setOfficeUploadPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      } else {
        setUploadingOwnerImg(false);
        setOwnerUploadPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    }
  };

  const handleParagraphChange = (idx: number, val: string) => {
    if (!config) return;
    const next = [...config.aboutStoryParagraphs];
    next[idx] = val;
    setConfig({ ...config, aboutStoryParagraphs: next });
  };

  const handleAddParagraph = () => {
    if (!config) return;
    setConfig({
      ...config,
      aboutStoryParagraphs: [...config.aboutStoryParagraphs, ''],
    });
  };

  const handleRemoveParagraph = (idx: number) => {
    if (!config || config.aboutStoryParagraphs.length <= 1) return;
    setConfig({
      ...config,
      aboutStoryParagraphs: config.aboutStoryParagraphs.filter((_, i) => i !== idx),
    });
  };

  const handleCardChange = (idx: number, patch: Partial<AboutServiceCard>) => {
    if (!config) return;
    const next = config.aboutCards.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    setConfig({ ...config, aboutCards: next });
  };

  const handleAddCard = () => {
    if (!config) return;
    setConfig({
      ...config,
      aboutCards: [
        ...config.aboutCards,
        {
          id: `card-${Date.now()}`,
          title: 'عنوان مزیت جدید',
          description: 'توضیح کوتاه درباره خدمات املاک کاشانه',
          icon: 'check',
        },
      ],
    });
  };

  const handleRemoveCard = (idx: number) => {
    if (!config || config.aboutCards.length <= 1) return;
    setConfig({
      ...config,
      aboutCards: config.aboutCards.filter((_, i) => i !== idx),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || !isAdmin) return;

    const phoneErrors = [
      validatePhoneErrorFa(config.mainPhone, { required: false, label: 'شماره تماس اصلی' }),
      validatePhoneErrorFa(config.officePhone, { required: false, label: 'تلفن ثابت دفتر' }),
      validatePhoneErrorFa(config.supportPhone, { required: false, label: 'شماره پشتیبانی' }),
    ].filter(Boolean);

    if (phoneErrors.length > 0) {
      showToast('شماره تماس نامعتبر', String(phoneErrors[0]), 'error');
      return;
    }

    const socialFields: Array<{ label: string; value: string }> = [
      { label: 'اینستاگرام', value: config.instagramUrl },
      { label: 'تلگرام', value: config.telegramUrl },
      { label: 'واتساپ', value: config.whatsappUrl },
      { label: 'روبیکا', value: config.rubikaUrl },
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

    const cleanedParagraphs = config.aboutStoryParagraphs
      .map((p) => p.trim())
      .filter(Boolean);
    const cleanedCards = config.aboutCards.filter((c) => c.title.trim().length > 0);

    setSaving(true);
    try {
      const updated = await kashanehApi.updateAboutContactConfig(
        {
          ...config,
          aboutStoryParagraphs:
            cleanedParagraphs.length > 0 ? cleanedParagraphs : config.aboutStoryParagraphs,
          aboutCards: cleanedCards.length > 0 ? cleanedCards : config.aboutCards,
        },
        user?.fullName ?? 'مدیر سیستم'
      );
      setConfig(updated);
      showToast(
        'تنظیمات درباره ما و تماس با ما ذخیره شد',
        'صفحات عمومی درباره ما و تماس با ما بلافاصله بروزرسانی شدند.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="تنظیمات صفحه درباره ما و تماس با ما"
      breadcrumb="درباره ما و تماس با ما"
    >
      <SeoHead
        title="تنظیمات درباره ما و تماس با ما | پنل کاشانه"
        description="مدیریت کامل متن ها، تصاویر دفتر و مدیریت، کارت های معرفی، شماره های تماس و موقعیت نقشه در صفحات درباره ما و تماس با ما."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadConfig} />}

      {!loading && !error && config && (
        <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-5">
          {!isAdmin && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <span>ویرایش محتوای درباره ما و تماس با ما فقط برای مدیر ارشد مجاز است.</span>
            </div>
          )}

          {/* Section 1: About Us Texts & Images */}
          <AdminSection
            title="۱. محتوا، تصاویر و معرفی صفحه «درباره ما»"
            description="تیتر، پاراگراف های تاریخچه و تصویر دفتر مرکزی در صفحه درباره ما."
            icon={<Building2 className="h-4 w-4" />}
            persistKey="about_hero_story"
            variant="default"
            bodyClassName="space-y-5"
            headerActions={
              <Button type="submit" size="sm" isLoading={saving} disabled={!isAdmin}>
                <Save className="h-4 w-4" />
                ذخیره همه تغییرات
              </Button>
            }
          >

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="برچسب بالای صفحه درباره ما"
                disabled={!isAdmin}
                value={config.aboutHeroBadge}
                onChange={(e) => setConfig({ ...config, aboutHeroBadge: e.target.value })}
              />
              <Input
                label="عنوان اصلی صفحه درباره ما"
                disabled={!isAdmin}
                value={config.aboutHeroTitle}
                onChange={(e) => setConfig({ ...config, aboutHeroTitle: e.target.value })}
              />
            </div>

            <Textarea
              label="توضیح زیرعنوان (Hero Subtitle)"
              rows={2}
              disabled={!isAdmin}
              value={config.aboutHeroSubtitle}
              onChange={(e) => setConfig({ ...config, aboutHeroSubtitle: e.target.value })}
            />

            <Input
              label="عنوان بخش تاریخچه و رویکرد"
              disabled={!isAdmin}
              value={config.aboutStoryTitle}
              onChange={(e) => setConfig({ ...config, aboutStoryTitle: e.target.value })}
            />

            {/* Story Paragraphs */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  پاراگراف های معرفی و تاریخچه
                </span>
                {isAdmin && (
                  <Button type="button" size="sm" variant="outline" onClick={handleAddParagraph}>
                    <Plus className="h-3.5 w-3.5" />
                    افزودن پاراگراف
                  </Button>
                )}
              </div>
              {config.aboutStoryParagraphs.map((para, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <div className="flex-1">
                    <Textarea
                      rows={2}
                      disabled={!isAdmin}
                      value={para}
                      onChange={(e) => handleParagraphChange(idx, e.target.value)}
                      placeholder={`پاراگراف ${idx + 1}...`}
                    />
                  </div>
                  {isAdmin && config.aboutStoryParagraphs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveParagraph(idx)}
                      className="mt-2 cursor-pointer rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      aria-label="حذف پاراگراف"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Office Image Upload */}
            <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-12 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="lg:col-span-5">
                <div className="aspect-[16/10] overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#0B172A]">
                  {officeUploadPreview || config.aboutOfficeImageUrl ? (
                    <SafeImage
                      src={officeUploadPreview || config.aboutOfficeImageUrl}
                      alt={config.aboutOfficeImageLabel}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-slate-400">
                      <Building2 className="mb-2 h-8 w-8 text-[#C59B27]" />
                      تصویر دفتر هنوز بارگذاری نشده است
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-col justify-between space-y-3 lg:col-span-7">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    تصویر دفتر املاک کاشانه
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    انتخاب مستقیم تصویر از کامپیوتر (JPG، PNG یا WebP تا ۱۵ مگابایت)
                  </p>
                </div>
                <Input
                  label="زیرنویس تصویر دفتر"
                  disabled={!isAdmin}
                  value={config.aboutOfficeImageLabel}
                  onChange={(e) => setConfig({ ...config, aboutOfficeImageLabel: e.target.value })}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D] ${
                      !isAdmin || uploadingOfficeImg ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingOfficeImg
                        ? 'در حال بارگذاری...'
                        : config.aboutOfficeImageUrl
                        ? 'جایگزینی تصویر دفتر'
                        : 'انتخاب تصویر دفتر از سیستم'}
                    </span>
                    <input
                      type="file"
                      disabled={!isAdmin || uploadingOfficeImg}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        void handleImageUpload('office', e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  {config.aboutOfficeImageUrl && isAdmin && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfig({ ...config, aboutOfficeImageUrl: '' })}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      حذف تصویر
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </AdminSection>

          {/* Section 2: Management & Owner Portrait */}
          <AdminSection
            title="۲. بخش مدیریت و موسس مجموعه"
            description="تصویر مدیر، پیام مدیریت و کارت های معرفی مزیت های مجموعه."
            icon={<UserCheck className="h-4 w-4" />}
            persistKey="about_management"
            variant="gold"
            bodyClassName="space-y-5"
          >

            <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-12 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="lg:col-span-4">
                <div className="mx-auto aspect-[3/4] max-w-[220px] overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#0B172A]">
                  {ownerUploadPreview || config.aboutOwnerImageUrl ? (
                    <SafeImage
                      src={ownerUploadPreview || config.aboutOwnerImageUrl}
                      alt={config.aboutOwnerName}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-slate-400">
                      <UserCheck className="mb-2 h-8 w-8 text-[#C59B27]" />
                      تصویر مدیریت هنوز بارگذاری نشده است
                    </div>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D] ${
                      !isAdmin || uploadingOwnerImg ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingOwnerImg
                        ? 'در حال بارگذاری...'
                        : config.aboutOwnerImageUrl
                        ? 'تغییر تصویر'
                        : 'آپلود تصویر مدیریت'}
                    </span>
                    <input
                      type="file"
                      disabled={!isAdmin || uploadingOwnerImg}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        void handleImageUpload('owner', e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  {config.aboutOwnerImageUrl && isAdmin && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfig({ ...config, aboutOwnerImageUrl: '' })}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="عنوان بخش مدیریت"
                    disabled={!isAdmin}
                    value={config.aboutManagementTitle}
                    onChange={(e) => setConfig({ ...config, aboutManagementTitle: e.target.value })}
                  />
                  <Input
                    label="سمت و عنوان مدیر"
                    disabled={!isAdmin}
                    value={config.aboutOwnerRoleTitle}
                    onChange={(e) => setConfig({ ...config, aboutOwnerRoleTitle: e.target.value })}
                  />
                </div>
                <Input
                  label="نام مدیر یا موسس"
                  disabled={!isAdmin}
                  value={config.aboutOwnerName}
                  onChange={(e) => setConfig({ ...config, aboutOwnerName: e.target.value })}
                />
                <Textarea
                  label="پیام مدیریت"
                  rows={3}
                  disabled={!isAdmin}
                  value={config.aboutOwnerMessage}
                  onChange={(e) => setConfig({ ...config, aboutOwnerMessage: e.target.value })}
                />
                <Input
                  label="یادداشت تکمیلی مدیریت"
                  disabled={!isAdmin}
                  value={config.aboutOwnerNote}
                  onChange={(e) => setConfig({ ...config, aboutOwnerNote: e.target.value })}
                />
              </div>
            </div>

            {/* Service Cards */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  کارت های معرفی اهداف و مزایا
                </span>
                {isAdmin && (
                  <Button type="button" size="sm" variant="outline" onClick={handleAddCard}>
                    <Plus className="h-3.5 w-3.5" />
                    افزودن کارت
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {config.aboutCards.map((card, idx) => (
                  <div
                    key={card.id || idx}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-[#0B172A]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#C59B27]">کارت {idx + 1}</span>
                      {isAdmin && config.aboutCards.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCard(idx)}
                          className="cursor-pointer rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label="حذف کارت"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <Select
                      label="آیکون کارت"
                      disabled={!isAdmin}
                      value={card.icon}
                      onChange={(e) => handleCardChange(idx, { icon: e.target.value })}
                    >
                      {CARD_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      label="عنوان کارت"
                      disabled={!isAdmin}
                      value={card.title}
                      onChange={(e) => handleCardChange(idx, { title: e.target.value })}
                    />
                    <Textarea
                      label="توضیحات کارت"
                      rows={2}
                      disabled={!isAdmin}
                      value={card.description}
                      onChange={(e) => handleCardChange(idx, { description: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </div>
          </AdminSection>

          {/* Section 3: Contact Us Page Settings */}
          <AdminSection
            title="۳. تنظیمات صفحه «تماس با ما» و موقعیت دفتر"
            description="شماره های تماس، ساعات کاری، لینک شبکه ها و انتخاب موقعیت دقیق روی نقشه."
            icon={<Phone className="h-4 w-4" />}
            persistKey="contact_office_map"
            variant="jade"
            bodyClassName="space-y-5"
            headerActions={
              <Switch
                checked={config.officeMapConfigured}
                disabled={!isAdmin}
                onChange={(officeMapConfigured) => setConfig({ ...config, officeMapConfigured })}
                label="نمایش نقشه دفتر در تماس با ما"
              />
            }
          >

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="h-4 w-4 shrink-0 text-[#C59B27]" />
                <div className="min-w-0">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    آدرس اصلی اینترنتی سایت (متصل به تنظیمات عمومی و سئو):
                  </span>
                  <span dir="ltr" className="mr-2 font-mono text-slate-600 dark:text-slate-300">
                    {publicSiteUrl ||
                      (typeof window !== 'undefined' ? window.location.origin : 'دامنه جاری سرور')}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const target =
                      publicSiteUrl ||
                      (typeof window !== 'undefined' ? window.location.origin : '');
                    if (!target) return;
                    try {
                      await navigator.clipboard.writeText(target);
                      showToast('نشانی سایت کپی شد', target, 'success');
                    } catch {
                      showToast('کپی دستی', 'نشانی را به صورت دستی کپی کنید.', 'info');
                    }
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  کپی آدرس
                </Button>
                <Link to="/admin/settings">
                  <Button type="button" size="sm" variant="ghost">
                    ویرایش در تنظیمات عمومی
                  </Button>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="برچسب بالای تماس با ما"
                disabled={!isAdmin}
                value={config.contactHeroBadge}
                onChange={(e) => setConfig({ ...config, contactHeroBadge: e.target.value })}
              />
              <Input
                label="عنوان اصلی تماس با ما"
                disabled={!isAdmin}
                value={config.contactHeroTitle}
                onChange={(e) => setConfig({ ...config, contactHeroTitle: e.target.value })}
              />
            </div>

            <Textarea
              label="توضیح زیرعنوان تماس با ما"
              rows={2}
              disabled={!isAdmin}
              value={config.contactHeroSubtitle}
              onChange={(e) => setConfig({ ...config, contactHeroSubtitle: e.target.value })}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="شماره تماس اصلی"
                dir="ltr"
                type="tel"
                inputMode="numeric"
                maxLength={13}
                placeholder={PHONE_PLACEHOLDER_FA}
                disabled={!isAdmin}
                value={config.mainPhone}
                onChange={(e) => setConfig({ ...config, mainPhone: sanitizePhoneInput(e.target.value) })}
              />
              <Input
                label="تلفن ثابت دفتر"
                dir="ltr"
                type="tel"
                inputMode="numeric"
                maxLength={13}
                placeholder={PHONE_PLACEHOLDER_FA}
                disabled={!isAdmin}
                value={config.officePhone}
                onChange={(e) =>
                  setConfig({ ...config, officePhone: sanitizePhoneInput(e.target.value) })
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
                value={config.supportPhone}
                onChange={(e) =>
                  setConfig({ ...config, supportPhone: sanitizePhoneInput(e.target.value) })
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="ایمیل رسمی دفتر"
                dir="ltr"
                disabled={!isAdmin}
                value={config.supportEmail}
                onChange={(e) => setConfig({ ...config, supportEmail: e.target.value })}
              />
              <Input
                label="ساعات کاری دفتر"
                disabled={!isAdmin}
                value={config.workingHours}
                onChange={(e) => setConfig({ ...config, workingHours: e.target.value })}
              />
            </div>

            <Input
              label="نشانی دفتر مرکزی"
              disabled={!isAdmin}
              value={config.officeAddress}
              onChange={(e) => setConfig({ ...config, officeAddress: e.target.value })}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="عنوان باکس اطلاعات تماس"
                disabled={!isAdmin}
                value={config.contactInfoTitle}
                onChange={(e) => setConfig({ ...config, contactInfoTitle: e.target.value })}
              />
              <Input
                label="عنوان فرم ارسال پیام"
                disabled={!isAdmin}
                value={config.contactFormTitle}
                onChange={(e) => setConfig({ ...config, contactFormTitle: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="لینک تلگرام رسمی"
                dir="ltr"
                disabled={!isAdmin}
                value={config.telegramUrl}
                onChange={(e) => setConfig({ ...config, telegramUrl: e.target.value })}
              />
              <Input
                label="لینک روبیکا رسمی"
                dir="ltr"
                disabled={!isAdmin}
                value={config.rubikaUrl}
                onChange={(e) => setConfig({ ...config, rubikaUrl: e.target.value })}
              />
              <Input
                label="لینک اینستاگرام رسمی"
                dir="ltr"
                disabled={!isAdmin}
                value={config.instagramUrl}
                onChange={(e) => setConfig({ ...config, instagramUrl: e.target.value })}
              />
              <Input
                label="لینک واتساپ رسمی"
                dir="ltr"
                placeholder="https://wa.me/..."
                disabled={!isAdmin}
                value={config.whatsappUrl}
                onChange={(e) => setConfig({ ...config, whatsappUrl: e.target.value })}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] dark:text-white">
                <MapPin className="h-4 w-4 text-[#C59B27]" />
                <span>انتخاب موقعیت دقیق دفتر روی نقشه</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="عنوان بخش نقشه"
                  disabled={!isAdmin}
                  value={config.contactMapTitle}
                  onChange={(e) => setConfig({ ...config, contactMapTitle: e.target.value })}
                />
                <Input
                  label="توضیح بخش نقشه"
                  disabled={!isAdmin}
                  value={config.contactMapSubtitle}
                  onChange={(e) => setConfig({ ...config, contactMapSubtitle: e.target.value })}
                />
              </div>

              <InteractiveLocationMap
                city="تبریز"
                district="دفتر مرکزی املاک کاشانه"
                address={config.officeAddress}
                approximateMode={false}
                pickerMode={isAdmin}
                searchable={isAdmin}
                autoReverseOnPick={isAdmin}
                locationSelected={config.officeLatitude !== null && config.officeLongitude !== null}
                coordinates={
                  config.officeLatitude !== null && config.officeLongitude !== null
                    ? { lat: config.officeLatitude, lng: config.officeLongitude }
                    : { lat: 38.0792, lng: 46.2887 }
                }
                onPickCoordinates={(coords) =>
                  setConfig({
                    ...config,
                    officeMapConfigured: true,
                    officeLatitude: coords.lat,
                    officeLongitude: coords.lng,
                  })
                }
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="عرض جغرافیایی دفتر (Latitude)"
                  type="number"
                  step="0.000001"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={config.officeLatitude ?? ''}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      officeLatitude: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
                <Input
                  label="طول جغرافیایی دفتر (Longitude)"
                  type="number"
                  step="0.000001"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={config.officeLongitude ?? ''}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      officeLongitude: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
            </div>
          </AdminSection>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving} disabled={!isAdmin}>
              <Save className="h-4 w-4" />
              ذخیره تنظیمات درباره ما و تماس با ما
            </Button>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
