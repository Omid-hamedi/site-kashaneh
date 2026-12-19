import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  FileSearch,
  Globe,
  Image as ImageIcon,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Search,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useToast } from '../../contexts/ToastContext';
import { categoryLabel, dealTypeLabel, formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { buildCanonicalUrl, cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  MediaAsset,
  Property,
  SeoAnalysisResult,
  SeoSettings,
} from '../../types/kashaneh';

type SeoTab = 'global' | 'analyzer' | 'duplicates' | 'bulk_alt' | 'technical';

export function AdminSeoPage() {
  const { user } = useAuth();
  const { publicSiteUrl } = useSiteExperience();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<SeoTab>('global');
  const [seo, setSeo] = useState<SeoSettings | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Global Keywords + Homepage live SERP analyzer
  const [globalKwInput, setGlobalKwInput] = useState('');
  const [globalSerpMode, setGlobalSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [globalAnalysis, setGlobalAnalysis] = useState<SeoAnalysisResult | null>(null);

  // Per-property 13-point analyzer & editor
  const [selectedPropId, setSelectedPropId] = useState<string>('');
  const [propSearch, setPropSearch] = useState('');
  const [propDraft, setPropDraft] = useState<{
    seoTitle: string;
    seoDescription: string;
    seoKeywords: string[];
    slug: string;
    ogTitle: string;
    ogDescription: string;
    ogImageUrl: string;
    canonicalUrl: string;
    schemaType: string;
    noIndex: boolean;
  }>({
    seoTitle: '',
    seoDescription: '',
    seoKeywords: [],
    slug: '',
    ogTitle: '',
    ogDescription: '',
    ogImageUrl: '',
    canonicalUrl: '',
    schemaType: 'RealEstateListing',
    noIndex: false,
  });
  const [propKwInput, setPropKwInput] = useState('');
  const [propSerpMode, setPropSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [propAnalysis, setPropAnalysis] = useState<SeoAnalysisResult | null>(null);
  const [analyzingProp, setAnalyzingProp] = useState(false);
  const [suggestingProp, setSuggestingProp] = useState(false);
  const [savingPropSeo, setSavingPropSeo] = useState(false);

  // Bulk alt editor
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [savingBulkAlt, setSavingBulkAlt] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [seoData, propsRes, mediaRes] = await Promise.all([
        kashanehApi.getSeoSettings(),
        kashanehApi.listProperties({ pageSize: 200, includeAllStatuses: true }),
        kashanehApi.listMedia({ mediaType: 'image' }),
      ]);
      setSeo(seoData);
      setProperties(propsRes.results);
      setMediaAssets(mediaRes);

      const drafts: Record<string, string> = {};
      for (const m of mediaRes) {
        drafts[m.id] = m.alt || '';
      }
      setAltDrafts(drafts);

      if (propsRes.results.length > 0) {
        setSelectedPropId((prev) => prev || propsRes.results[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات مرکز سئو');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedProp = useMemo(
    () => properties.find((p) => p.id === selectedPropId) ?? null,
    [properties, selectedPropId]
  );

  // Sync draft whenever selected property changes
  useEffect(() => {
    if (!selectedProp) return;
    setPropDraft({
      seoTitle: selectedProp.seoTitle || selectedProp.title || '',
      seoDescription:
        selectedProp.seoDescription || selectedProp.description?.slice(0, 160) || '',
      seoKeywords: selectedProp.seoKeywords ?? [],
      slug: selectedProp.slug || '',
      ogTitle: selectedProp.ogTitle || '',
      ogDescription: selectedProp.ogDescription || '',
      ogImageUrl: selectedProp.ogImageUrl || selectedProp.images[0]?.url || '',
      canonicalUrl: selectedProp.canonicalUrl || '',
      schemaType: selectedProp.schemaType || 'RealEstateListing',
      noIndex: Boolean(selectedProp.noIndex),
    });
  }, [selectedProp]);

  // Run deterministic analyzer for Global Homepage settings
  useEffect(() => {
    if (!seo || activeTab !== 'global') return;
    const timer = window.setTimeout(() => {
      void kashanehApi
        .analyzeSeo({
          title: seo.defaultTitle,
          description: seo.defaultDescription,
          keywords: seo.defaultKeywords ?? [],
          slug: '',
          ogTitle: seo.defaultOgTitle || seo.defaultTitle,
          ogDescription: seo.defaultOgDescription || seo.defaultDescription,
          ogImageUrl: seo.ogDefaultImage,
          schemaType: seo.defaultSchemaType || 'RealEstateListing',
          schemaEnabled: seo.enableSchemaMarkup,
          images: seo.ogDefaultImage ? [{ url: seo.ogDefaultImage, alt: seo.ogSiteName }] : [],
        })
        .then(setGlobalAnalysis)
        .catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, [seo, activeTab]);

  // Run deterministic analyzer for Selected Property
  const runPropertyAnalysis = useCallback(async () => {
    if (!selectedProp) return;
    setAnalyzingProp(true);
    try {
      const res = await kashanehApi.analyzeSeo({
        title: propDraft.seoTitle || selectedProp.title,
        description: propDraft.seoDescription || selectedProp.description,
        keywords: propDraft.seoKeywords,
        slug: propDraft.slug,
        ogTitle: propDraft.ogTitle || propDraft.seoTitle || selectedProp.title,
        ogDescription: propDraft.ogDescription || propDraft.seoDescription,
        ogImageUrl: propDraft.ogImageUrl || selectedProp.images[0]?.url || '',
        schemaType: propDraft.schemaType,
        schemaEnabled: seo?.enableSchemaMarkup ?? true,
        canonicalUrl: propDraft.canonicalUrl,
        images: selectedProp.images.map((im) => ({ url: im.url, alt: im.alt })),
        propertyId: selectedProp.id,
        propertyCode: selectedProp.code,
        contentText: selectedProp.description,
      });
      setPropAnalysis(res);
    } catch {
      // keep previous analysis
    } finally {
      setAnalyzingProp(false);
    }
  }, [selectedProp, propDraft, seo?.enableSchemaMarkup]);

  useEffect(() => {
    if (!selectedProp || activeTab !== 'analyzer') return;
    const timer = window.setTimeout(() => {
      void runPropertyAnalysis();
    }, 280);
    return () => window.clearTimeout(timer);
  }, [selectedProp, activeTab, runPropertyAnalysis]);

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seo) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateSeoSettings(seo);
      setSeo(updated);
      showToast('تنظیمات سئو ذخیره شد', 'تنظیمات سراسری متا تگ، کلمات کلیدی، OG و robots بروزرسانی شدند.', 'success');
    } catch (err) {
      showToast('خطا در ذخیره سئو', err instanceof Error ? err.message : 'ذخیره انجام نشد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSitemap = async () => {
    if (!seo) return;
    setRegenerating(true);
    try {
      const updated = await kashanehApi.updateSeoSettings({
        ...seo,
        lastSitemapGeneratedAt: new Date().toISOString(),
        indexedUrlsCount: properties.filter((p) => !p.noIndex && p.status === 'active').length + 18,
      });
      setSeo(updated);
      showToast(
        'نقشه سایت بروزرسانی شد',
        `${formatNumberFa(updated.indexedUrlsCount)} نشانی در sitemap ثبت شد.`,
        'success'
      );
    } catch (err) {
      showToast('خطا در تولید نقشه سایت', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleSuggestProperty = async () => {
    if (!selectedProp) return;
    setSuggestingProp(true);
    try {
      const suggestion = await kashanehApi.suggestPropertySeo({
        title: selectedProp.title,
        category: selectedProp.category,
        dealType: selectedProp.dealType,
        city: selectedProp.city,
        district: selectedProp.district,
        area: selectedProp.area,
        landArea: selectedProp.landArea,
        price: selectedProp.price,
        deposit: selectedProp.deposit,
        monthlyRent: selectedProp.monthlyRent,
        code: selectedProp.code,
      });
      setPropDraft((prev) => ({
        ...prev,
        seoTitle: suggestion.seoTitle || prev.seoTitle,
        seoDescription: suggestion.seoDescription || prev.seoDescription,
        seoKeywords: suggestion.seoKeywords.length ? suggestion.seoKeywords : prev.seoKeywords,
        slug: suggestion.slug || prev.slug,
        ogTitle: suggestion.ogTitle || prev.ogTitle,
        ogDescription: suggestion.ogDescription || prev.ogDescription,
        schemaType: suggestion.schemaType || prev.schemaType,
      }));
      showToast('پیشنهاد سئو تولید شد', 'عنوان، متا، کلمات کلیدی و نامک اختصاصی اعمال گردید.', 'success');
    } catch (err) {
      showToast('خطا در تولید پیشنهاد', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setSuggestingProp(false);
    }
  };

  const handleSavePropertySeo = async () => {
    if (!selectedProp) return;
    setSavingPropSeo(true);
    try {
      const saved = await kashanehApi.saveProperty(
        {
          ...selectedProp,
          slug: propDraft.slug.trim() || selectedProp.slug,
          seoTitle: propDraft.seoTitle.trim(),
          seoDescription: propDraft.seoDescription.trim(),
          seoKeywords: propDraft.seoKeywords,
          ogTitle: propDraft.ogTitle.trim(),
          ogDescription: propDraft.ogDescription.trim(),
          ogImageUrl: propDraft.ogImageUrl.trim(),
          canonicalUrl: propDraft.canonicalUrl.trim(),
          schemaType: propDraft.schemaType,
          noIndex: propDraft.noIndex,
        },
        user?.fullName ?? 'مدیر سئو'
      );
      setProperties((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      showToast('سئوی اختصاصی ملک ذخیره شد', `${saved.code} — ${saved.title}`, 'success');
    } catch (err) {
      showToast('خطا در ذخیره سئوی ملک', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setSavingPropSeo(false);
    }
  };

  // Site-wide Duplicate Detector across all catalog properties
  const siteDuplicateGroups = useMemo(() => {
    const titleMap = new Map<string, Property[]>();
    const descMap = new Map<string, Property[]>();
    const slugMap = new Map<string, Property[]>();

    for (const p of properties) {
      const t = (p.seoTitle || p.title || '').trim().toLowerCase();
      if (t) titleMap.set(t, [...(titleMap.get(t) ?? []), p]);

      const d = (p.seoDescription || p.description || '').trim().toLowerCase();
      if (d && d.length >= 10) descMap.set(d, [...(descMap.get(d) ?? []), p]);

      const s = (p.slug || '').trim().toLowerCase();
      if (s) slugMap.set(s, [...(slugMap.get(s) ?? []), p]);
    }

    const issues: Array<{
      kind: 'عنوان سئو' | 'توضیحات متا' | 'نامک (Slug)';
      value: string;
      items: Property[];
    }> = [];

    for (const [val, items] of titleMap.entries()) {
      if (items.length > 1) issues.push({ kind: 'عنوان سئو', value: val, items });
    }
    for (const [val, items] of descMap.entries()) {
      if (items.length > 1) issues.push({ kind: 'توضیحات متا', value: val, items });
    }
    for (const [val, items] of slugMap.entries()) {
      if (items.length > 1) issues.push({ kind: 'نامک (Slug)', value: val, items });
    }
    return issues;
  }, [properties]);

  const filteredProps = useMemo(() => {
    const q = propSearch.trim().toLowerCase();
    if (!q) return properties;
    return properties.filter((p) =>
      `${p.code} ${p.title} ${p.district} ${p.slug}`.toLowerCase().includes(q)
    );
  }, [properties, propSearch]);

  const handleBulkAutoFillMissingAlt = () => {
    setAltDrafts((prev) => {
      const next = { ...prev };
      for (const asset of mediaAssets) {
        if (!(next[asset.id] || '').trim()) {
          next[asset.id] = asset.propertyCode
            ? `${asset.title} (${asset.propertyCode})`
            : asset.title;
        }
      }
      return next;
    });
    showToast('پیش نویس Alt تکمیل شد', 'برای تصاویر بدون Alt متن مناسب جایگذاری گردید؛ دکمه ذخیره را بزنید.', 'info');
  };

  const handleSaveBulkAlt = async () => {
    const updates = mediaAssets
      .filter((a) => (altDrafts[a.id] ?? '') !== (a.alt ?? ''))
      .map((a) => ({ id: a.id, alt: (altDrafts[a.id] ?? '').trim() }));

    if (updates.length === 0) {
      showToast('تغییری وجود ندارد', 'ابتدا متن جایگزین یک یا چند تصویر را ویرایش کنید.', 'info');
      return;
    }
    setSavingBulkAlt(true);
    try {
      const res = await kashanehApi.bulkUpdateMediaAlt(updates);
      setMediaAssets((prev) =>
        prev.map((a) => {
          const hit = updates.find((u) => u.id === a.id);
          return hit ? { ...a, alt: hit.alt } : a;
        })
      );
      showToast(
        'متن جایگزین تصاویر بروزرسانی شد',
        `${formatNumberFa(res.updatedCount || updates.length)} تصویر در سرور بروزرسانی گردید.`,
        'success'
      );
    } catch (err) {
      showToast('خطا در ذخیره گروهی', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setSavingBulkAlt(false);
    }
  };

  const inspectedJsonLd = useMemo(() => {
    const target = selectedProp ?? properties[0];
    if (!target) return '{}';
    return JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': propDraft.schemaType || target.schemaType || seo?.defaultSchemaType || 'RealEstateListing',
        name: propDraft.seoTitle || target.seoTitle || target.title,
        description: propDraft.seoDescription || target.seoDescription || target.description,
        url: propDraft.canonicalUrl || `/properties/${propDraft.slug || target.slug || target.id}`,
        image: propDraft.ogImageUrl || target.ogImageUrl || target.images[0]?.url,
        address: {
          '@type': 'PostalAddress',
          addressLocality: target.district || target.city,
          addressRegion: target.province || 'آذربایجان شرقی',
          addressCountry: 'IR',
        },
        ...(target.price > 0
          ? { offers: { '@type': 'Offer', price: target.price, priceCurrency: 'IRR' } }
          : {}),
      },
      null,
      2
    );
  }, [selectedProp, properties, propDraft, seo?.defaultSchemaType]);

  const addGlobalKeyword = (raw: string) => {
    if (!seo) return;
    const parts = raw
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    setSeo({
      ...seo,
      defaultKeywords: Array.from(new Set([...(seo.defaultKeywords ?? []), ...parts])).slice(0, 20),
    });
    setGlobalKwInput('');
  };

  const addPropKeyword = (raw: string) => {
    const parts = raw
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    setPropDraft((prev) => ({
      ...prev,
      seoKeywords: Array.from(new Set([...prev.seoKeywords, ...parts])).slice(0, 15),
    }));
    setPropKwInput('');
  };

  const renderScoreBadge = (analysis: SeoAnalysisResult | null) => {
    if (!analysis) return <Badge variant="neutral">در حال تحلیل...</Badge>;
    const variant =
      analysis.score >= 80 ? 'success' : analysis.score >= 55 ? 'gold' : 'danger';
    const label =
      analysis.grade === 'excellent'
        ? 'عالی'
        : analysis.grade === 'good'
        ? 'خوب'
        : 'نیاز به بهبود';
    return (
      <Badge variant={variant}>
        امتیاز {formatNumberFa(analysis.score)} از ۱۰۰ ({label})
      </Badge>
    );
  };

  return (
    <AdminLayout
      title="مرکز جامع سئو، اسکیما و تحلیل ۱۳ شاخصی"
      breadcrumb="ابزارهای تکمیلی / سئو"
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadAll()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            بروزرسانی
          </Button>
          <Button
            size="sm"
            variant="gold"
            isLoading={regenerating}
            onClick={handleRegenerateSitemap}
          >
            <Globe className="h-4 w-4" />
            تولید مجدد Sitemap
          </Button>
        </div>
      }
    >
      <SeoHead
        title="مدیریت جامع سئو و متادیتا | پنل کاشانه"
        description="تنظیمات سئو سراسری و اختصاصی املاک، تحلیلگر ۱۳ شاخصی، تشخیص موارد تکراری، ویرایش گروهی Alt و Schema JSON-LD."
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { key: 'global' as const, label: 'تنظیمات سراسری و گوگل', icon: Globe },
          { key: 'analyzer' as const, label: 'تحلیلگر ۱۳ شاخصی و سئوی املاک', icon: FileSearch },
          {
            key: 'duplicates' as const,
            label: `تشخیص تکراری سایت (${formatNumberFa(siteDuplicateGroups.length)})`,
            icon: Copy,
          },
          { key: 'bulk_alt' as const, label: 'ویرایش گروهی Alt تصاویر', icon: ImageIcon },
          { key: 'technical' as const, label: 'اسکیما JSON-LD، نقشه سایت و robots.txt', icon: Code2 },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition',
                activeTab === tab.key
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#0B172A] dark:text-slate-300 dark:hover:bg-[#11223D]'
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadAll} />}

      {!loading && !error && seo && activeTab === 'global' && (
        <form onSubmit={handleSaveGlobal} className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500 dark:text-slate-400">نشانی های ایندکس پذیر</p>
              <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(seo.indexedUrlsCount)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500 dark:text-slate-400">آخرین تولید Sitemap</p>
              <p className="mt-2 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {formatDateTimeFa(seo.lastSitemapGeneratedAt)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500 dark:text-slate-400">امتیاز سئوی صفحه اصلی</p>
              <div className="mt-2">{renderScoreBadge(globalAnalysis)}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500 dark:text-slate-400">وضعیت Schema و Canonical</p>
              <p className="mt-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {seo.enableSchemaMarkup ? 'اسکیما فعال' : 'اسکیما غیرفعال'} ·{' '}
                {seo.enableCanonicalUrls ? 'Canonical فعال' : 'غیرفعال'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="h-4 w-4 shrink-0 text-[#C59B27]" />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                نشانی مرکزی سایت (مبنای Canonical، Sitemap XML و robots.txt):
              </span>
              <span dir="ltr" className="truncate font-mono font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                {publicSiteUrl ||
                  seo.effectivePublicSiteUrl ||
                  (typeof window !== 'undefined' ? window.location.origin : '')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  const target =
                    publicSiteUrl ||
                    seo.effectivePublicSiteUrl ||
                    (typeof window !== 'undefined' ? window.location.origin : '');
                  if (!target) return;
                  try {
                    await navigator.clipboard.writeText(target);
                    showToast('نشانی مرکزی سایت کپی شد', target, 'success');
                  } catch {
                    showToast('کپی دستی', 'نشانی را به صورت دستی کپی کنید.', 'info');
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                کپی نشانی
              </Button>
              <Link to="/admin/settings">
                <Button type="button" size="sm" variant="ghost">
                  تنظیم دامنه در تنظیمات عمومی
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Global Meta & Patterns */}
            <AdminSection
              title="تنظیمات متادیتا، الگوهای خودکار املاک و شبکه های اجتماعی"
              icon={<Globe className="h-4 w-4" />}
              variant="default"
              persistKey="seo_global_meta"
              className="xl:col-span-7"
              bodyClassName="space-y-5"
            >

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="الگوی عنوان صفحات"
                  value={seo.siteTitleTemplate}
                  onChange={(e) => setSeo({ ...seo, siteTitleTemplate: e.target.value })}
                />
                <Input
                  label="نام سایت در Open Graph"
                  value={seo.ogSiteName}
                  onChange={(e) => setSeo({ ...seo, ogSiteName: e.target.value })}
                />
              </div>

              <Input
                label={`عنوان پیش فرض صفحه اصلی (${formatNumberFa(seo.defaultTitle.length)} کاراکتر)`}
                value={seo.defaultTitle}
                onChange={(e) => setSeo({ ...seo, defaultTitle: e.target.value })}
              />

              <Textarea
                label={`توضیحات متا پیش فرض (${formatNumberFa(seo.defaultDescription.length)} کاراکتر)`}
                rows={3}
                value={seo.defaultDescription}
                onChange={(e) => setSeo({ ...seo, defaultDescription: e.target.value })}
              />

              {/* Default Keywords Tag Manager */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  کلمات کلیدی پیش فرض سایت ({formatNumberFa((seo.defaultKeywords ?? []).length)} برچسب)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={globalKwInput}
                    onChange={(e) => setGlobalKwInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addGlobalKeyword(globalKwInput);
                      }
                    }}
                    placeholder="کلمه کلیدی را تایپ و Enter بزنید..."
                    className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => addGlobalKeyword(globalKwInput)}>
                    <Plus className="h-3.5 w-3.5" />
                    افزودن
                  </Button>
                </div>
                {(seo.defaultKeywords ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(seo.defaultKeywords ?? []).map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C59B27]/40 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#0B1F3A] dark:bg-[#13294B] dark:text-[#E2C265]"
                      >
                        <Tag className="h-3 w-3 text-[#C59B27]" />
                        {kw}
                        <button
                          type="button"
                          onClick={() =>
                            setSeo({
                              ...seo,
                              defaultKeywords: (seo.defaultKeywords ?? []).filter((x) => x !== kw),
                            })
                          }
                          aria-label={`حذف ${kw}`}
                          className="cursor-pointer text-slate-400 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="الگوی خودکار عنوان املاک"
                  value={seo.propertyTitlePattern ?? ''}
                  onChange={(e) => setSeo({ ...seo, propertyTitlePattern: e.target.value })}
                  placeholder="{deal} {category} {area} متری در {district} {city} | {brand}"
                />
                <Select
                  label="نوع اسکیمای پیش فرض"
                  value={seo.defaultSchemaType || 'RealEstateListing'}
                  onChange={(e) => setSeo({ ...seo, defaultSchemaType: e.target.value })}
                >
                  <option value="RealEstateListing">RealEstateListing</option>
                  <option value="Organization">Organization</option>
                  <option value="RealEstateAgent">RealEstateAgent</option>
                </Select>
              </div>

              <Input
                label="الگوی خودکار توضیحات متا املاک"
                value={seo.propertyDescriptionPattern ?? ''}
                onChange={(e) => setSeo({ ...seo, propertyDescriptionPattern: e.target.value })}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="عنوان پیش فرض Open Graph"
                  value={seo.defaultOgTitle ?? ''}
                  onChange={(e) => setSeo({ ...seo, defaultOgTitle: e.target.value })}
                />
                <Input
                  label="تصویر پیش فرض اشتراک گذاری (OG Image)"
                  dir="ltr"
                  value={seo.ogDefaultImage}
                  onChange={(e) => setSeo({ ...seo, ogDefaultImage: e.target.value })}
                />
              </div>

              <Textarea
                label="توضیحات پیش فرض Open Graph"
                rows={2}
                value={seo.defaultOgDescription ?? ''}
                onChange={(e) => setSeo({ ...seo, defaultOgDescription: e.target.value })}
              />

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 dark:border-slate-700 dark:bg-[#060F1D]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                    اتصال به Google Search Console
                  </p>
                  <Badge variant={seo.googleSiteVerification ? 'success' : 'neutral'}>
                    {seo.googleSiteVerification ? 'کد تایید ثبت شده' : 'نیاز به ثبت کد'}
                  </Badge>
                </div>
                <Input
                  label="کد تایید متا تگ گوگل (google-site-verification)"
                  dir="ltr"
                  value={seo.googleSiteVerification ?? ''}
                  onChange={(e) => setSeo({ ...seo, googleSiteVerification: e.target.value })}
                  placeholder="مثال: abCdEf1234567890_XyZ (فقط مقدار content)"
                />
                <p className="text-[11px] leading-6 text-slate-600 dark:text-slate-400">
                  پس از افزودن دامنه واقعی در Search Console و انتخاب روش HTML Tag، مقدار content را اینجا ذخیره کنید تا در تگ head تمام صفحات عمومی قرار گیرد. سپس نشانی sitemap.xml را در بخش Sitemaps ثبت نمایید.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const base =
                        publicSiteUrl ||
                        seo.effectivePublicSiteUrl ||
                        (typeof window !== 'undefined' ? window.location.origin : '');
                      const target = `${base.replace(/\/+$/, '')}/sitemap.xml`;
                      try {
                        await navigator.clipboard.writeText(target);
                        showToast('نشانی sitemap.xml کپی شد', target, 'success');
                      } catch {
                        showToast('کپی دستی', target, 'info');
                      }
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    کپی نشانی Sitemap XML
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <Switch
                  checked={seo.enableSchemaMarkup}
                  onChange={(val) => setSeo({ ...seo, enableSchemaMarkup: val })}
                  label="تولید خودکار Schema.org JSON-LD"
                />
                <Switch
                  checked={seo.enableCanonicalUrls}
                  onChange={(val) => setSeo({ ...seo, enableCanonicalUrls: val })}
                  label="تنظیم خودکار Canonical URL"
                />
                <Switch
                  checked={seo.autoGenerateSitemap}
                  onChange={(val) => setSeo({ ...seo, autoGenerateSitemap: val })}
                  label="بروزرسانی خودکار Sitemap"
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" isLoading={saving}>
                  <Save className="h-4 w-4" />
                  ذخیره تنظیمات سئو
                </Button>
              </div>
            </AdminSection>

            {/* Live SERP Preview + Homepage Checklist */}
            <div className="space-y-5 xl:col-span-5">
              <AdminSection
                title="پیش نمایش زنده گوگل (صفحه اصلی)"
                icon={<Monitor className="h-4 w-4" />}
                variant="sky"
                persistKey="seo_global_serp"
                headerActions={
                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setGlobalSerpMode('desktop')}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold',
                        globalSerpMode === 'desktop'
                          ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                          : 'text-slate-500'
                      )}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      دسکتاپ
                    </button>
                    <button
                      type="button"
                      onClick={() => setGlobalSerpMode('mobile')}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold',
                        globalSerpMode === 'mobile'
                          ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                          : 'text-slate-500'
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      موبایل
                    </button>
                  </div>
                }
              >

                <div
                  className={cn(
                    'rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]',
                    globalSerpMode === 'mobile' ? 'max-w-sm' : 'w-full'
                  )}
                >
                  <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-400" dir="ltr">
                    {buildCanonicalUrl('/', publicSiteUrl || seo.effectivePublicSiteUrl || undefined)}
                  </p>
                  <p className="mt-1 line-clamp-1 text-base font-bold text-blue-700 dark:text-blue-400">
                    {seo.defaultTitle}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                    {seo.defaultDescription}
                  </p>
                </div>
              </AdminSection>

              {globalAnalysis && (
                <AdminSection
                  title="چک لیست سلامت سئوی صفحه اصلی"
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  badge={renderScoreBadge(globalAnalysis)}
                  variant="jade"
                  persistKey="seo_global_checklist"
                >
                  <div className="space-y-2">
                    {globalAnalysis.checks.map((chk) => (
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
                </AdminSection>
              )}
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: 13-point Analyzer & Per-Property SEO Editor */}
      {!loading && !error && activeTab === 'analyzer' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Property Picker */}
          <AdminSection
            title="انتخاب ملک برای بهینه سازی سئو"
            icon={<Search className="h-4 w-4" />}
            variant="slate"
            persistKey="seo_analyzer_picker"
            className="xl:col-span-4"
          >
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={propSearch}
                onChange={(e) => setPropSearch(e.target.value)}
                placeholder="جستجوی کد، عنوان یا محله..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
              />
            </div>

            <div className="mt-3 max-h-[600px] space-y-2 overflow-y-auto pl-1">
              {filteredProps.map((prop) => {
                const active = prop.id === selectedPropId;
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => setSelectedPropId(prop.id)}
                    className={cn(
                      'w-full cursor-pointer rounded-xl border p-3 text-right transition',
                      active
                        ? 'border-[#C59B27] bg-amber-50/70 dark:border-[#D4AF37] dark:bg-[#13294B]'
                        : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-[#060F1D]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#0B1F3A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-[#C59B27] dark:text-[#060F1D]">
                        {prop.code}
                      </span>
                      {prop.noIndex && <Badge variant="danger">noindex</Badge>}
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-xs font-bold text-[#0B1F3A] dark:text-white">
                      {prop.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {categoryLabel(prop.category)} · {dealTypeLabel(prop.dealType)} · {prop.district || prop.city}
                    </p>
                  </button>
                );
              })}
            </div>
          </AdminSection>

          {/* Per-property editor + Deterministic Analysis */}
          <div className="space-y-6 xl:col-span-8">
            {selectedProp ? (
              <>
                <AdminSection
                  title={`سئوی اختصاصی: ${selectedProp.code}`}
                  description={`${selectedProp.title} — تغییرات مستقیما روی صفحه عمومی همین ملک اعمال می شود.`}
                  icon={<Sparkles className="h-4 w-4" />}
                  variant="gold"
                  persistKey="seo_analyzer_editor"
                  bodyClassName="space-y-4"
                  headerActions={
                    <div className="flex flex-wrap items-center gap-2">
                      {renderScoreBadge(propAnalysis)}
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={suggestingProp}
                        onClick={() => void handleSuggestProperty()}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" />
                        پیشنهاد خودکار
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        isLoading={savingPropSeo}
                        onClick={() => void handleSavePropertySeo()}
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره سئوی ملک
                      </Button>
                    </div>
                  }
                >

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label={`عنوان سئو (${formatNumberFa(propDraft.seoTitle.length)} کاراکتر)`}
                      value={propDraft.seoTitle}
                      onChange={(e) => setPropDraft({ ...propDraft, seoTitle: e.target.value })}
                    />
                    <Input
                      label="نامک صفحه (URL Slug)"
                      dir="ltr"
                      value={propDraft.slug}
                      onChange={(e) => setPropDraft({ ...propDraft, slug: e.target.value })}
                    />
                  </div>

                  <Textarea
                    label={`توضیحات متا (${formatNumberFa(propDraft.seoDescription.length)} کاراکتر)`}
                    rows={2}
                    value={propDraft.seoDescription}
                    onChange={(e) => setPropDraft({ ...propDraft, seoDescription: e.target.value })}
                  />

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      کلمات کلیدی ملک ({formatNumberFa(propDraft.seoKeywords.length)})
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={propKwInput}
                        onChange={(e) => setPropKwInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            addPropKeyword(propKwInput);
                          }
                        }}
                        placeholder="کلمه کلیدی را وارد و Enter بزنید..."
                        className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
                      />
                      <Button type="button" size="sm" variant="outline" onClick={() => addPropKeyword(propKwInput)}>
                        <Plus className="h-3.5 w-3.5" />
                        افزودن
                      </Button>
                    </div>
                    {propDraft.seoKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {propDraft.seoKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C59B27]/40 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#0B1F3A] dark:bg-[#13294B] dark:text-[#E2C265]"
                          >
                            {kw}
                            <button
                              type="button"
                              onClick={() =>
                                setPropDraft((prev) => ({
                                  ...prev,
                                  seoKeywords: prev.seoKeywords.filter((k) => k !== kw),
                                }))
                              }
                              className="cursor-pointer text-slate-400 hover:text-rose-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="عنوان شبکه اجتماعی (OG Title)"
                      value={propDraft.ogTitle}
                      onChange={(e) => setPropDraft({ ...propDraft, ogTitle: e.target.value })}
                    />
                    <Input
                      label="تصویر اشتراک گذاری (OG Image URL)"
                      dir="ltr"
                      value={propDraft.ogImageUrl}
                      onChange={(e) => setPropDraft({ ...propDraft, ogImageUrl: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <Input
                        label="توضیحات Open Graph"
                        value={propDraft.ogDescription}
                        onChange={(e) => setPropDraft({ ...propDraft, ogDescription: e.target.value })}
                      />
                    </div>
                    <Select
                      label="نوع اسکیما"
                      value={propDraft.schemaType}
                      onChange={(e) => setPropDraft({ ...propDraft, schemaType: e.target.value })}
                    >
                      <option value="RealEstateListing">RealEstateListing</option>
                      <option value="Apartment">Apartment</option>
                      <option value="SingleFamilyResidence">SingleFamilyResidence</option>
                      <option value="Place">Place</option>
                      <option value="Product">Product</option>
                    </Select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 min-w-[240px]">
                      <Input
                        label="آدرس کانونیکال (Canonical URL)"
                        dir="ltr"
                        value={propDraft.canonicalUrl}
                        onChange={(e) => setPropDraft({ ...propDraft, canonicalUrl: e.target.value })}
                      />
                    </div>
                    <div className="pt-5">
                      <Switch
                        checked={propDraft.noIndex}
                        onChange={(checked) => setPropDraft({ ...propDraft, noIndex: checked })}
                        label="عدم ایندکس (noindex)"
                      />
                    </div>
                  </div>
                </AdminSection>

                {/* Live SERP + 13-Point Telemetry + Duplicate Check + Checklist */}
                <AdminSection
                  title="پیش نمایش گوگل و گزارش تحلیلگر ۱۳ شاخصی"
                  icon={<FileSearch className="h-4 w-4" />}
                  variant="sky"
                  persistKey="seo_analyzer_report"
                  bodyClassName="space-y-5"
                  headerActions={
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setPropSerpMode('desktop')}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold',
                            propSerpMode === 'desktop'
                              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                              : 'text-slate-500'
                          )}
                        >
                          <Monitor className="h-3.5 w-3.5" />
                          دسکتاپ
                        </button>
                        <button
                          type="button"
                          onClick={() => setPropSerpMode('mobile')}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold',
                            propSerpMode === 'mobile'
                              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                              : 'text-slate-500'
                          )}
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          موبایل
                        </button>
                      </div>
                      <Button size="sm" variant="outline" isLoading={analyzingProp} onClick={() => void runPropertyAnalysis()}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        بازمحاسبه
                      </Button>
                    </div>
                  }
                >

                  <div
                    className={cn(
                      'rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]',
                      propSerpMode === 'mobile' ? 'max-w-sm' : 'w-full'
                    )}
                  >
                    <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-400" dir="ltr">
                      {propDraft.canonicalUrl ||
                        buildCanonicalUrl(
                          `/properties/${propDraft.slug || selectedProp.id}`,
                          publicSiteUrl || seo?.effectivePublicSiteUrl || undefined,
                        )}
                    </p>
                    <p className="mt-1 line-clamp-1 text-base font-bold text-blue-700 dark:text-blue-400">
                      {propDraft.seoTitle || selectedProp.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                      {propDraft.seoDescription || selectedProp.description}
                    </p>
                  </div>

                  {propAnalysis && (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#060F1D]">
                          <p className="text-slate-500">تعداد کلمات محتوا</p>
                          <p className="mt-1 font-bold tabular-nums">{formatNumberFa(propAnalysis.wordCount)} کلمه</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#060F1D]">
                          <p className="text-slate-500">چگالی کلمه کلیدی اصلی</p>
                          <p className="mt-1 font-bold tabular-nums">{formatNumberFa(propAnalysis.primaryKeywordDensity)}٪</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#060F1D]">
                          <p className="text-slate-500">تصاویر دارای Alt</p>
                          <p className="mt-1 font-bold tabular-nums">
                            {formatNumberFa(propAnalysis.imagesWithAlt)} از {formatNumberFa(propAnalysis.imagesTotal)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#060F1D]">
                          <p className="text-slate-500">طول عنوان / متا</p>
                          <p className="mt-1 font-bold tabular-nums">
                            {formatNumberFa(propAnalysis.titleLength)} / {formatNumberFa(propAnalysis.descriptionLength)}
                          </p>
                        </div>
                      </div>

                      {propAnalysis.duplicateIssues.length > 0 && (
                        <div className="space-y-1 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200">
                          <p className="font-bold">هشدار تکراری بودن در سایت:</p>
                          <ul className="list-inside list-disc">
                            {propAnalysis.duplicateIssues.map((dup, i) => (
                              <li key={`${dup.field}-${dup.code}-${i}`}>{dup.message}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {propAnalysis.checks.map((chk) => (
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
                    </>
                  )}
                </AdminSection>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B172A]">
                یک ملک را از لیست انتخاب کنید.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Site-wide Duplicate Detector */}
      {!loading && !error && activeTab === 'duplicates' && (
        <AdminSection
          title="اسکنر سراسری عنوان، توضیحات متا و نامک تکراری"
          description="موارد تکراری باعث رقابت منفی صفحات در نتایج گوگل (Keyword Cannibalization) می شوند. با کلیک روی هر ملک، مستقیما سئوی آن را ویرایش کنید."
          icon={<Copy className="h-4 w-4" />}
          badge={<Badge variant="gold">{formatNumberFa(siteDuplicateGroups.length)} مورد تکراری</Badge>}
          variant="cream"
          persistKey="seo_duplicates"
          bodyClassName="space-y-4"
        >

          {siteDuplicateGroups.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>هیچ عنوان، توضیحات متا یا نامک تکراری در بین {formatNumberFa(properties.length)} ملک ثبت شده یافت نشد.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {siteDuplicateGroups.map((grp, idx) => (
                <div
                  key={`${grp.kind}-${idx}`}
                  className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-900/50 dark:bg-rose-950/20"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="danger">{grp.kind} تکراری</Badge>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      مقدار مشترک: «{grp.value.slice(0, 100)}»
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {grp.items.map((prop) => (
                      <div
                        key={prop.id}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B172A]"
                      >
                        <span className="font-mono font-bold text-[#C59B27]">{prop.code}</span>
                        <span>{prop.title}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedPropId(prop.id);
                            setActiveTab('analyzer');
                          }}
                        >
                          اصلاح در تحلیلگر
                        </Button>
                        <Link to={`/admin/properties/${prop.id}/edit`}>
                          <Button size="sm" variant="ghost">
                            فرم ملک
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminSection>
      )}

      {/* TAB 4: Bulk Image Alt Editor */}
      {!loading && !error && activeTab === 'bulk_alt' && (
        <AdminSection
          title="ویرایشگر گروهی متن جایگزین تصاویر (Alt Text)"
          description="متن جایگزین استاندارد برای دسترسی پذیری و سئوی تصاویر گوگل ضروری است."
          icon={<ImageIcon className="h-4 w-4" />}
          variant="default"
          persistKey="seo_bulk_alt"
          bodyClassName="space-y-4"
          headerActions={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={handleBulkAutoFillMissingAlt}>
                <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" />
                تکمیل خودکار موارد خالی
              </Button>
              <Button size="sm" variant="gold" isLoading={savingBulkAlt} onClick={() => void handleSaveBulkAlt()}>
                <Save className="h-3.5 w-3.5" />
                ذخیره گروهی Alt
              </Button>
            </div>
          }
        >

          {mediaAssets.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">تصویری در آرشیو رسانه یافت نشد.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-3 py-2.5">تصویر</th>
                    <th className="px-3 py-2.5">عنوان / کد ملک</th>
                    <th className="px-3 py-2.5">متن جایگزین سئو (Alt Text)</th>
                    <th className="px-3 py-2.5">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mediaAssets.map((asset) => {
                    const val = altDrafts[asset.id] ?? '';
                    const missing = !val.trim();
                    return (
                      <tr key={asset.id}>
                        <td className="px-3 py-2">
                          <div className="h-12 w-16 overflow-hidden rounded-lg bg-slate-100 dark:bg-[#060F1D]">
                            <SafeImage src={asset.url} alt={val || asset.title} />
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#0B1F3A] dark:text-white">{asset.title}</p>
                          {asset.propertyCode && (
                            <p className="font-mono text-[10px] text-slate-400">{asset.propertyCode}</p>
                          )}
                        </td>
                        <td className="px-3 py-2 min-w-[260px]">
                          <input
                            type="text"
                            value={val}
                            onChange={(e) =>
                              setAltDrafts((prev) => ({ ...prev, [asset.id]: e.target.value }))
                            }
                            placeholder="توضیح توصیفی تصویر..."
                            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={missing ? 'danger' : 'success'}>
                            {missing ? 'بدون Alt' : 'مناسب'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AdminSection>
      )}

      {/* TAB 5: Schema JSON-LD Inspector, Sitemap & robots.txt */}
      {!loading && !error && seo && activeTab === 'technical' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <AdminSection
            title="پیکربندی فایل robots.txt و نقشه سایت"
            icon={<Code2 className="h-4 w-4" />}
            variant="slate"
            persistKey="seo_technical_robots"
            className="xl:col-span-6"
          >
            <form onSubmit={handleSaveGlobal} className="space-y-4">
              <Textarea
                rows={8}
                dir="ltr"
                className="font-mono text-xs"
                value={seo.robotsTxt}
                onChange={(e) => setSeo({ ...seo, robotsTxt: e.target.value })}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  تعداد کل نشانی های فعال Sitemap: {formatNumberFa(seo.indexedUrlsCount)}
                </span>
                <Button type="submit" size="sm" isLoading={saving}>
                  <Save className="h-3.5 w-3.5" />
                  ذخیره robots.txt
                </Button>
              </div>
            </form>
          </AdminSection>

          <AdminSection
            title="بازرس ساختار Schema.org JSON-LD"
            icon={<Code2 className="h-4 w-4" />}
            badge={selectedProp ? <Badge variant="gold">{selectedProp.code}</Badge> : undefined}
            variant="gold"
            persistKey="seo_technical_schema"
            className="xl:col-span-6"
            bodyClassName="space-y-4"
          >
            <pre
              dir="ltr"
              className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-[11px] leading-5 text-slate-800 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-200"
            >
              {inspectedJsonLd}
            </pre>
            <p className="text-xs text-slate-500">
              این اسکیما به صورت خودکار در تگ head صفحه عمومی ملک قرار می گیرد.
            </p>
          </AdminSection>
        </div>
      )}
    </AdminLayout>
  );
}
