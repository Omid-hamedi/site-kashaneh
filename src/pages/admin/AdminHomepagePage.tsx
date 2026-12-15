import React, { useEffect, useState } from 'react';
import { Home, Image as ImageIcon, MessageSquareQuote, Plus, Save, Sparkles, Star, Trash2, Upload } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import { GENERATED_IMAGES } from '../../services/seedData';
import type { HomepageConfig, Property, TestimonialItem } from '../../types/kashaneh';

export function AdminHomepagePage() {
  const { showToast } = useToast();
  const [config, setConfig] = useState<HomepageConfig | null>(null);
  const [activeProperties, setActiveProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingSlideIdx, setUploadingSlideIdx] = useState<number | null>(null);
  const [slideProgress, setSlideProgress] = useState(0);

  const [newAuthor, setNewAuthor] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newDeal, setNewDeal] = useState('');
  const [newQuote, setNewQuote] = useState('');

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, propsRes] = await Promise.all([
        kashanehApi.getHomepageConfig(),
        kashanehApi.listProperties({ pageSize: 100 }),
      ]);
      setConfig(data);
      setActiveProperties(propsRes.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری تنظیمات صفحه اصلی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const saved = await kashanehApi.updateHomepageConfig(config);
      setConfig(saved);
      showToast('تغییرات صفحه اصلی ذخیره شد', 'محتوای صفحه نخست وب سایت بروزرسانی شد.', 'success');
    } finally {
      setSaving(false);
    }
  };

  const updateSlide = (idx: number, patch: Partial<HomepageConfig['heroSlides'][number]>) => {
    if (!config) return;
    const slides = config.heroSlides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setConfig({ ...config, heroSlides: slides });
  };

  const handleUploadSlideImage = async (idx: number, fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !config) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('فرمت نامعتبر', 'تصویر اسلاید باید JPG، PNG یا WebP باشد.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('حجم فایل زیاد است', 'حداکثر حجم مجاز ۱۵ مگابایت است.', 'error');
      return;
    }
    setUploadingSlideIdx(idx);
    setSlideProgress(0);
    try {
      const slideTitle = config.heroSlides[idx]?.title || `اسلاید ${idx + 1}`;
      const asset = await kashanehApi.uploadMediaFile(
        file,
        { scope: 'cms', title: slideTitle, alt: slideTitle },
        (pct) => setSlideProgress(pct)
      );
      updateSlide(idx, { imageUrl: asset.url });
      showToast('تصویر اسلاید بارگذاری شد', 'برای ثبت نهایی دکمه ذخیره چیدمان را بزنید.', 'success');
    } catch (err) {
      showToast('خطا در بارگذاری تصویر', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setUploadingSlideIdx(null);
      setSlideProgress(0);
    }
  };

  const toggleFeaturedSelection = (propId: string) => {
    if (!config) return;
    const list = config.featuredPropertyIds ?? [];
    const next = list.includes(propId) ? list.filter((x) => x !== propId) : [...list, propId];
    setConfig({ ...config, featuredPropertyIds: next });
  };

  const toggleLatestSelection = (propId: string) => {
    if (!config) return;
    const list = config.latestPropertyIds ?? [];
    const next = list.includes(propId) ? list.filter((x) => x !== propId) : [...list, propId];
    setConfig({ ...config, latestPropertyIds: next });
  };

  const addTestimonial = () => {
    if (!config || !newAuthor.trim() || !newQuote.trim()) return;
    const item: TestimonialItem = {
      id: `test-${Date.now()}`,
      authorName: newAuthor.trim(),
      roleOrDistrict: newRole.trim() || 'مشتری کاشانه (نمونه)',
      dealSummary: newDeal.trim() || 'معامله ملکی',
      quote: newQuote.trim(),
      approved: true,
      isPlaceholder: true,
    };
    setConfig({ ...config, testimonials: [item, ...config.testimonials] });
    setNewAuthor('');
    setNewRole('');
    setNewDeal('');
    setNewQuote('');
  };

  return (
    <AdminLayout title="مدیریت صفحه اصلی و درباره ما" breadcrumb="مدیریت صفحه اصلی">
      <SeoHead
        title="مدیریت صفحه اصلی | پنل کاشانه"
        description="تنظیم اسلایدر، انتخاب دستی املاک ویژه و جدید، متون درباره ما، نظرات تایید شده و فوتر سایت."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadConfig} />}

      {!loading && !error && config && (
        <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-5">
          {/* Texts & Titles */}
          <AdminSection
            title="متون کلیدی صفحه اصلی، درباره ما و فوتر"
            description="تنظیم تیترهای صفحه نخست، متون معرفی دفتر و کپی رایت فوتر سایت."
            icon={<Home className="h-4 w-4" />}
            persistKey="homepage_texts"
            variant="default"
            bodyClassName="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="نشان بالای بنر اصلی"
                value={config.heroBadgeText}
                onChange={(e) => setConfig({ ...config, heroBadgeText: e.target.value })}
              />
              <Input
                label="عنوان بخش ملک های ویژه"
                value={config.featuredTitle}
                onChange={(e) => setConfig({ ...config, featuredTitle: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="زیرعنوان ملک های ویژه"
                value={config.featuredSubtitle}
                onChange={(e) => setConfig({ ...config, featuredSubtitle: e.target.value })}
              />
              <Input
                label="عنوان جدیدترین ملک ها"
                value={config.latestTitle}
                onChange={(e) => setConfig({ ...config, latestTitle: e.target.value })}
              />
            </div>

            <Input
              label="عنوان بخش درباره کاشانه"
              value={config.aboutHeading}
              onChange={(e) => setConfig({ ...config, aboutHeading: e.target.value })}
            />

            <Textarea
              label="متن معرفی درباره کاشانه"
              rows={2}
              value={config.aboutSummary}
              onChange={(e) => setConfig({ ...config, aboutSummary: e.target.value })}
            />

            <Textarea
              label="متن تاریخچه کاشانه در صفحه درباره ما"
              rows={3}
              value={config.aboutHistoryText}
              onChange={(e) => setConfig({ ...config, aboutHistoryText: e.target.value })}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="برچسب جایگاه تصویر دفتر"
                value={config.aboutOfficeLabel}
                onChange={(e) => setConfig({ ...config, aboutOfficeLabel: e.target.value })}
              />
              <Input
                label="برچسب جایگاه تصویر مالک"
                value={config.aboutOwnerLabel}
                onChange={(e) => setConfig({ ...config, aboutOwnerLabel: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="متن معرفی فوتر سایت"
                value={config.footerTagline}
                onChange={(e) => setConfig({ ...config, footerTagline: e.target.value })}
              />
              <Input
                label="متن حقوقی و کپی رایت فوتر"
                value={config.footerLegalNote}
                onChange={(e) => setConfig({ ...config, footerLegalNote: e.target.value })}
              />
            </div>
          </AdminSection>

          {/* Manual Featured & Latest Selectors */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <AdminSection
              title="انتخاب دستی ملک های ویژه صفحه اصلی"
              description="فایل های تیک خورده در اسلایدر ملک های ویژه صفحه نخست نمایش داده می شوند."
              icon={<Star className="h-4 w-4" />}
              badge={
                <span className="rounded-lg bg-[#C59B27]/15 px-2 py-0.5 text-[11px] font-bold text-[#9B7716] tabular-nums dark:text-[#E2C265]">
                  {formatNumberFa((config.featuredPropertyIds ?? []).length)} انتخاب
                </span>
              }
              persistKey="homepage_featured_picker"
              variant="gold"
            >
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {activeProperties.map((p) => (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#060F1D]"
                  >
                    <span className="truncate font-medium">
                      <strong className="ml-1.5 font-mono text-[#C59B27]">{p.code}</strong>
                      {p.title}
                    </span>
                    <input
                      type="checkbox"
                      checked={(config.featuredPropertyIds ?? []).includes(p.id)}
                      onChange={() => toggleFeaturedSelection(p.id)}
                      className="h-4 w-4 accent-[#0B1F3A] dark:accent-[#C59B27]"
                    />
                  </label>
                ))}
              </div>
            </AdminSection>

            <AdminSection
              title="انتخاب دستی جدیدترین ملک های صفحه اصلی"
              description="فایل های انتخاب شده در بخش جدیدترین املاک صفحه اول اولویت نمایش دارند."
              icon={<Sparkles className="h-4 w-4" />}
              badge={
                <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700 tabular-nums dark:bg-sky-900/40 dark:text-sky-300">
                  {formatNumberFa((config.latestPropertyIds ?? []).length)} انتخاب
                </span>
              }
              persistKey="homepage_latest_picker"
              variant="sky"
            >
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {activeProperties.map((p) => (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#060F1D]"
                  >
                    <span className="truncate font-medium">
                      <strong className="ml-1.5 font-mono text-[#C59B27]">{p.code}</strong>
                      {p.title}
                    </span>
                    <input
                      type="checkbox"
                      checked={(config.latestPropertyIds ?? []).includes(p.id)}
                      onChange={() => toggleLatestSelection(p.id)}
                      className="h-4 w-4 accent-[#0B1F3A] dark:accent-[#C59B27]"
                    />
                  </label>
                ))}
              </div>
            </AdminSection>
          </div>

          {/* Hero Slides */}
          <AdminSection
            title="اسلایدر اصلی صفحه نخست"
            description="تنظیم تصاویر، تیتر و دکمه های فراخوان بنر اصلی وب سایت."
            icon={<ImageIcon className="h-4 w-4" />}
            badge={
              <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums dark:bg-amber-900/40 dark:text-amber-300">
                {formatNumberFa(config.heroSlides.length)} اسلاید
              </span>
            }
            persistKey="homepage_hero_slides"
            variant="cream"
            bodyClassName="space-y-4"
          >
            {config.heroSlides.map((slide, idx) => (
              <div
                key={slide.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={`عنوان اسلاید ${idx + 1}`}
                    value={slide.title}
                    onChange={(e) => updateSlide(idx, { title: e.target.value })}
                  />
                  <Input
                    label="متن دکمه فراخوان (CTA)"
                    value={slide.ctaLabel}
                    onChange={(e) => updateSlide(idx, { ctaLabel: e.target.value })}
                  />
                </div>
                <Input
                  label="زیرعنوان اسلاید"
                  value={slide.subtitle}
                  onChange={(e) => updateSlide(idx, { subtitle: e.target.value })}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="لینک دکمه"
                    dir="ltr"
                    value={slide.ctaLink}
                    onChange={(e) => updateSlide(idx, { ctaLink: e.target.value })}
                  />
                  <div className="space-y-2">
                    <Select
                      label="انتخاب از تصاویر آماده (یا بارگذاری از سیستم)"
                      value={slide.imageUrl}
                      onChange={(e) => updateSlide(idx, { imageUrl: e.target.value })}
                    >
                      {!Object.values(GENERATED_IMAGES).includes(slide.imageUrl) && slide.imageUrl && (
                        <option value={slide.imageUrl}>تصویر بارگذاری شده فعلی</option>
                      )}
                      <option value={GENERATED_IMAGES.hero}>معماری و نمای مدرن</option>
                      <option value={GENERATED_IMAGES.villa}>باغ و ویلا</option>
                      <option value={GENERATED_IMAGES.apartment}>ساختمان مسکونی تبریز</option>
                      <option value={GENERATED_IMAGES.commercial}>واحد تجاری و مغازه</option>
                    </Select>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="h-14 w-24 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                        <SafeImage src={slide.imageUrl} alt={slide.title} />
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#0B1F3A]/25 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B172A] dark:text-[#E2C265]">
                        <Upload className="h-3.5 w-3.5 text-[#C59B27]" />
                        <span>
                          {uploadingSlideIdx === idx
                            ? `در حال بارگذاری (${formatNumberFa(slideProgress)}٪)...`
                            : 'بارگذاری تصویر از سیستم'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            void handleUploadSlideImage(idx, e.target.files);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </AdminSection>

          {/* Approved Testimonials */}
          <AdminSection
            title="مدیریت نظرات مشتریان (تایید شده برای نمایش)"
            description="تایید، مخفی سازی یا افزودن دیدگاه های مشتریان برای نمایش در صفحه اصلی."
            icon={<MessageSquareQuote className="h-4 w-4" />}
            badge={
              <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums dark:bg-emerald-900/40 dark:text-emerald-300">
                {formatNumberFa(config.testimonials.length)} نظر
              </span>
            }
            persistKey="homepage_testimonials"
            variant="jade"
            bodyClassName="space-y-4"
          >
            <div className="space-y-3">
              {config.testimonials.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="max-w-xl">
                    <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {t.authorName} —{' '}
                      <span className="text-xs text-[#C59B27]">{t.dealSummary}</span>
                    </p>
                    <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                      {t.quote}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={t.approved}
                      onChange={(approved) =>
                        setConfig({
                          ...config,
                          testimonials: config.testimonials.map((item) =>
                            item.id === t.id ? { ...item, approved } : item
                          ),
                        })
                      }
                      label={t.approved ? 'تایید شده' : 'مخفی'}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          testimonials: config.testimonials.filter((item) => item.id !== t.id),
                        })
                      }
                      aria-label="حذف نظر"
                      className="cursor-pointer rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-xl border border-dashed border-slate-300 p-4 dark:border-slate-700">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                افزودن نظر جدید مشتری
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  placeholder="نام مشتری (نمونه)"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                />
                <Input
                  placeholder="محله / نقش"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                />
                <Input
                  placeholder="نوع معامله (مثلا خرید آپارتمان)"
                  value={newDeal}
                  onChange={(e) => setNewDeal(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder="متن دیدگاه مشتری..."
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#060F1D]"
                />
                <Button type="button" variant="outline" onClick={addTestimonial}>
                  <Plus className="h-4 w-4" />
                  افزودن به فهرست
                </Button>
              </div>
            </div>
          </AdminSection>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving}>
              <Save className="h-4 w-4" />
              ذخیره چیدمان صفحه اصلی
            </Button>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
