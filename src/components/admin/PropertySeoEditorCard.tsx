import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Monitor,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Switch } from '../ui/Dialog';
import { Input, Select, Textarea } from '../ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  DealType,
  PropertyCategorySlug,
  PropertyImage,
  SeoAnalysisResult,
} from '../../types/kashaneh';

export interface PropertySeoFormValues {
  slug: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  canonicalUrl: string;
  schemaType: string;
  noIndex: boolean;
}

interface PropertySeoEditorCardProps {
  isOpen: boolean;
  onToggle: () => void;
  propertyId?: string;
  code: string;
  title: string;
  category: PropertyCategorySlug;
  dealType: DealType;
  city: string;
  district: string;
  area: string;
  landArea: string;
  price: string;
  deposit: string;
  monthlyRent: string;
  description: string;
  images: PropertyImage[];
  values: PropertySeoFormValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<PropertySeoFormValues>) => void;
  onClearError: (field: string) => void;
}

export function PropertySeoEditorCard({
  isOpen,
  onToggle,
  propertyId,
  code,
  title,
  category,
  dealType,
  city,
  district,
  area,
  landArea,
  price,
  deposit,
  monthlyRent,
  description,
  images,
  values,
  errors,
  onChange,
  onClearError,
}: PropertySeoEditorCardProps) {
  const { showToast } = useToast();
  const [keywordInput, setKeywordInput] = useState('');
  const [serpMode, setSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [suggesting, setSuggesting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<SeoAnalysisResult | null>(null);

  const effectiveTitle = (values.seoTitle || title || 'آگهی ملک در املاک کاشانه').trim();
  const effectiveDescription = (
    values.seoDescription ||
    description ||
    'مشاهده جزئیات کامل، متراژ و تصاویر ملک در سامانه املاک کاشانه'
  ).trim();
  const effectiveSlug = (values.slug || code || 'property').trim();

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const res = await kashanehApi.analyzeSeo({
        title: effectiveTitle,
        description: effectiveDescription,
        keywords: values.seoKeywords,
        slug: values.slug,
        ogTitle: values.ogTitle,
        ogDescription: values.ogDescription,
        ogImageUrl: values.ogImageUrl || images[0]?.url || '',
        schemaType: values.schemaType,
        schemaEnabled: true,
        canonicalUrl: values.canonicalUrl,
        images: images.map((im) => ({ url: im.url, alt: im.alt })),
        propertyId,
        propertyCode: code,
        contentText: description,
      });
      setAnalysis(res);
    } catch {
      // ignore transient preview error
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void runAnalysis();
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    values.seoTitle,
    values.seoDescription,
    values.slug,
    values.seoKeywords.join(','),
    values.ogTitle,
    values.ogDescription,
    values.ogImageUrl,
    values.canonicalUrl,
    values.schemaType,
    title,
    description,
    images.length,
  ]);

  const handleAutoSuggest = async () => {
    setSuggesting(true);
    try {
      const suggestion = await kashanehApi.suggestPropertySeo({
        title: title.trim() || undefined,
        category,
        dealType,
        city: city.trim() || undefined,
        district: district.trim() || undefined,
        area: Number(area) || undefined,
        landArea: Number(landArea) || undefined,
        price: Number(price) || undefined,
        deposit: Number(deposit) || undefined,
        monthlyRent: Number(monthlyRent) || undefined,
        code: code.trim() || undefined,
      });
      onChange({
        seoTitle: suggestion.seoTitle || values.seoTitle,
        seoDescription: suggestion.seoDescription || values.seoDescription,
        seoKeywords: suggestion.seoKeywords.length ? suggestion.seoKeywords : values.seoKeywords,
        slug: suggestion.slug || values.slug,
        ogTitle: suggestion.ogTitle || values.ogTitle,
        ogDescription: suggestion.ogDescription || values.ogDescription,
        schemaType: suggestion.schemaType || values.schemaType,
        ogImageUrl: values.ogImageUrl || images[0]?.url || '',
      });
      onClearError('seoTitle');
      onClearError('seoDescription');
      onClearError('slug');
      showToast('پیشنهاد سئو اعمال شد', 'عنوان، توضیحات، کلمات کلیدی و نامک تولید گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در پیشنهاد سئو',
        err instanceof Error ? err.message : 'تولید پیشنهاد خودکار ناموفق بود.',
        'error'
      );
    } finally {
      setSuggesting(false);
    }
  };

  const addKeywordsFromText = (raw: string) => {
    const items = raw
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length === 0) return;
    const merged = Array.from(new Set([...values.seoKeywords, ...items])).slice(0, 15);
    onChange({ seoKeywords: merged });
    setKeywordInput('');
  };

  const removeKeyword = (kw: string) => {
    onChange({ seoKeywords: values.seoKeywords.filter((k) => k !== kw) });
  };

  const scoreVariant =
    !analysis
      ? 'neutral'
      : analysis.score >= 80
      ? 'success'
      : analysis.score >= 55
      ? 'gold'
      : 'danger';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 p-6 text-right"
      >
        <div className="flex items-center gap-2.5">
          <Search className="h-5 w-5 text-[#C59B27]" />
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              ۵. تنظیمات سئو و شبکه های اجتماعی این ملک (SEO)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              عنوان سئو، نامک (Slug)، توضیحات متا، کلمات کلیدی، Open Graph، اسکیما JSON-LD و پیش نمایش گوگل
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {analysis && (
            <Badge variant={scoreVariant}>
              امتیاز سئو: {formatNumberFa(analysis.score)} از ۱۰۰
            </Badge>
          )}
          <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600 dark:bg-[#11223D] dark:text-slate-300">
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="space-y-5 border-t border-slate-100 p-6 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="gold"
                isLoading={suggesting}
                onClick={() => void handleAutoSuggest()}
              >
                <Sparkles className="h-4 w-4" />
                پیشنهاد خودکار سئو
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                isLoading={analyzing}
                onClick={() => void runAnalysis()}
              >
                <Globe className="h-4 w-4" />
                تحلیل مجدد سئو
              </Button>
            </div>
            <div data-field="noIndex">
              <Switch
                checked={values.noIndex}
                onChange={(checked) => onChange({ noIndex: checked })}
                label="عدم ایندکس در گوگل (noindex)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div data-field="seoTitle">
              <Input
                label={`عنوان سئو (Meta Title) — ${formatNumberFa(values.seoTitle.length)} کاراکتر`}
                placeholder="پیش فرض بر اساس الگوی سئو و عنوان ملک"
                value={values.seoTitle}
                onChange={(e) => {
                  onClearError('seoTitle');
                  onChange({ seoTitle: e.target.value });
                }}
                error={errors.seoTitle}
                hint="طول ایده آل: بین ۳۰ تا ۶۵ کاراکتر"
              />
            </div>
            <div data-field="slug">
              <Input
                label="نامک اختصاصی صفحه (URL Slug)"
                dir="ltr"
                placeholder="apt-tabriz-valiasr-140m"
                value={values.slug}
                onChange={(e) => {
                  onClearError('slug');
                  onChange({ slug: e.target.value });
                }}
                error={errors.slug}
                hint="در صورت خالی بودن، خودکار از عنوان و کد ملک ساخته می شود"
              />
            </div>
          </div>

          <div data-field="seoDescription">
            <Textarea
              label={`توضیحات متا (Meta Description) — ${formatNumberFa(values.seoDescription.length)} کاراکتر`}
              rows={2}
              placeholder="خلاصه جذاب آگهی برای نمایش در نتایج گوگل (۱۲۰ تا ۱۶۰ کاراکتر)..."
              value={values.seoDescription}
              onChange={(e) => {
                onClearError('seoDescription');
                onChange({ seoDescription: e.target.value });
              }}
              error={errors.seoDescription}
            />
          </div>

          {/* Keywords Tag Manager */}
          <div data-field="seoKeywords" className="space-y-2">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              کلمات کلیدی سئو ({formatNumberFa(values.seoKeywords.length)} برچسب)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addKeywordsFromText(keywordInput);
                  }
                }}
                placeholder="کلمه کلیدی را بنویسید و Enter بزنید (مثلا: خرید آپارتمان ولیعصر تبریز)"
                className="h-10 min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addKeywordsFromText(keywordInput)}
              >
                <Plus className="h-3.5 w-3.5" />
                افزودن
              </Button>
            </div>
            {values.seoKeywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {values.seoKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C59B27]/40 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#0B1F3A] dark:bg-[#13294B] dark:text-[#E2C265]"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => removeKeyword(kw)}
                      aria-label={`حذف ${kw}`}
                      className="cursor-pointer rounded text-slate-500 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div data-field="ogTitle">
              <Input
                label="عنوان شبکه اجتماعی (OG Title)"
                value={values.ogTitle}
                onChange={(e) => {
                  onClearError('ogTitle');
                  onChange({ ogTitle: e.target.value });
                }}
                placeholder={effectiveTitle}
                error={errors.ogTitle}
              />
            </div>
            <div data-field="ogImageUrl">
              <Input
                label="تصویر اشتراک گذاری (OG Image URL)"
                dir="ltr"
                value={values.ogImageUrl}
                onChange={(e) => {
                  onClearError('ogImageUrl');
                  onChange({ ogImageUrl: e.target.value });
                }}
                placeholder={images[0]?.url || 'https://...'}
                error={errors.ogImageUrl}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2" data-field="ogDescription">
              <Input
                label="توضیحات شبکه اجتماعی (OG Description)"
                value={values.ogDescription}
                onChange={(e) => {
                  onClearError('ogDescription');
                  onChange({ ogDescription: e.target.value });
                }}
                placeholder={effectiveDescription.slice(0, 140)}
                error={errors.ogDescription}
              />
            </div>
            <div data-field="schemaType">
              <Select
                label="نوع اسکیما (Schema.org)"
                value={values.schemaType}
                onChange={(e) => onChange({ schemaType: e.target.value })}
              >
                <option value="RealEstateListing">RealEstateListing (استاندارد ملک)</option>
                <option value="Apartment">Apartment (آپارتمان)</option>
                <option value="SingleFamilyResidence">SingleFamilyResidence (ویلایی/حیاط)</option>
                <option value="Place">Place (زمین/مکان)</option>
                <option value="Product">Product (تجاری/کالا)</option>
              </Select>
            </div>
          </div>

          <div data-field="canonicalUrl">
            <Input
              label="آدرس کانونیکال (Canonical URL - اختیاری)"
              dir="ltr"
              value={values.canonicalUrl}
              onChange={(e) => {
                onClearError('canonicalUrl');
                onChange({ canonicalUrl: e.target.value });
              }}
              placeholder="در صورت خالی بودن به صورت خودکار تنظیم می شود"
              error={errors.canonicalUrl}
            />
          </div>

          {/* Live Google SERP Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                پیش نمایش زنده نتیجه گوگل (SERP Preview)
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-[#0B172A]">
                <button
                  type="button"
                  onClick={() => setSerpMode('desktop')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold',
                    serpMode === 'desktop'
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                      : 'text-slate-500'
                  )}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  دسکتاپ
                </button>
                <button
                  type="button"
                  onClick={() => setSerpMode('mobile')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold',
                    serpMode === 'mobile'
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                      : 'text-slate-500'
                  )}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  موبایل
                </button>
              </div>
            </div>
            <div
              className={cn(
                'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]',
                serpMode === 'mobile' ? 'max-w-sm' : 'w-full'
              )}
            >
              <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-400" dir="ltr">
                {values.canonicalUrl || `https://kashaneh.ir/properties/${effectiveSlug}`}
              </p>
              <p className="mt-1 line-clamp-1 text-base font-bold text-blue-700 dark:text-blue-400">
                {effectiveTitle}
              </p>
              <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                {effectiveDescription}
              </p>
            </div>
          </div>

          {/* Duplicate Issues & Actionable Checklist */}
          {analysis && (
            <div className="space-y-3">
              {analysis.duplicateIssues.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>هشدار تکراری بودن در سایت:</span>
                  </div>
                  <ul className="list-inside list-disc space-y-1">
                    {analysis.duplicateIssues.map((dup, idx) => (
                      <li key={`${dup.field}-${dup.code}-${idx}`}>{dup.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {analysis.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className={cn(
                      'flex items-start gap-2 rounded-xl border px-3 py-2 text-xs',
                      chk.passed
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200'
                    )}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {chk.label} ({formatNumberFa(chk.points)}/{formatNumberFa(chk.max_points)})
                      </p>
                      {!chk.passed && chk.suggestion && (
                        <p className="mt-0.5 text-[11px] opacity-90">{chk.suggestion}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
