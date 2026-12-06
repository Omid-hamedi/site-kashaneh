import React, { useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Textarea } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { SeoSettings } from '../../types/kashaneh';

export function AdminSeoPage() {
  const { showToast } = useToast();
  const [seo, setSeo] = useState<SeoSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const loadSeo = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await kashanehApi.getSeoSettings();
      setSeo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات سئو');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSeo();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seo) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateSeoSettings(seo);
      setSeo(updated);
      showToast('تنظیمات سئو ذخیره شد', 'الگوهای متا تگ و فایل robots بروزرسانی شدند.', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSitemap = async () => {
    if (!seo) return;
    setRegenerating(true);
    try {
      const props = await kashanehApi.listProperties({ pageSize: 100 });
      const updated = await kashanehApi.updateSeoSettings({
        lastSitemapGeneratedAt: new Date().toISOString(),
        indexedUrlsCount: props.count + 16,
      });
      setSeo(updated);
      showToast(
        'نقشه سایت بروزرسانی شد',
        `${formatNumberFa(updated.indexedUrlsCount)} نشانی در sitemap.xml ثبت شد.`,
        'success'
      );
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت خودکار سئو و متادیتا"
      breadcrumb="سئو"
      actions={
        <Button
          size="sm"
          variant="outline"
          isLoading={regenerating}
          onClick={handleRegenerateSitemap}
        >
          <RefreshCw className="h-4 w-4" />
          تولید مجدد Sitemap
        </Button>
      }
    >
      <SeoHead
        title="مدیریت سئو | پنل کاشانه"
        description="مدیریت متا تگ ها، Open Graph، Schema.org، robots.txt و نقشه سایت."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadSeo} />}

      {!loading && !error && seo && (
        <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-6">
          {/* Sitemap Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">نشانی های ثبت شده</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                {formatNumberFa(seo.indexedUrlsCount)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">آخرین تولید Sitemap</p>
              <p className="mt-2 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {formatDateTimeFa(seo.lastSitemapGeneratedAt)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">اسکیما و Open Graph</p>
              <p className="mt-2 text-sm font-bold text-teal-700 dark:text-teal-400">
                {seo.enableSchemaMarkup ? 'فعال (خودکار)' : 'غیرفعال'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              الگوهای عنوان، توضیحات متا و شبکه های اجتماعی
            </h2>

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
              label="عنوان پیش فرض صفحه اصلی"
              value={seo.defaultTitle}
              onChange={(e) => setSeo({ ...seo, defaultTitle: e.target.value })}
            />

            <Textarea
              label="توضیحات متا پیش فرض (Meta Description)"
              rows={3}
              value={seo.defaultDescription}
              onChange={(e) => setSeo({ ...seo, defaultDescription: e.target.value })}
            />

            <div className="flex flex-wrap gap-6 pt-2">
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
                label="بروزرسانی خودکار sitemap.xml"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              پیکربندی فایل robots.txt
            </h2>
            <Textarea
              rows={6}
              dir="ltr"
              className="font-mono text-xs"
              value={seo.robotsTxt}
              onChange={(e) => setSeo({ ...seo, robotsTxt: e.target.value })}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving}>
              <Save className="h-4 w-4" />
              ذخیره تنظیمات سئو
            </Button>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
