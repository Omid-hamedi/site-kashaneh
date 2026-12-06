import React, { useEffect, useState } from 'react';
import { Hash, Plus, Save, Search } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  CodeHistoryEntry,
  PropertyPrefix,
  PropertyTypePrefixConfig,
} from '../../types/kashaneh';

export function AdminCodingPage() {
  const { showToast } = useToast();
  const [configs, setConfigs] = useState<PropertyTypePrefixConfig[]>([]);
  const [history, setHistory] = useState<CodeHistoryEntry[]>([]);
  const [codeSearch, setCodeSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingPrefix, setSavingPrefix] = useState<PropertyPrefix | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newPrefix, setNewPrefix] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDigits, setNewDigits] = useState('4');
  const [newSeq, setNewSeq] = useState('1000');

  const loadCoding = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgs, hist] = await Promise.all([
        kashanehApi.listPrefixConfigs(),
        kashanehApi.listCodeHistory(),
      ]);
      setConfigs(cfgs);
      setHistory(hist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری تنظیمات کدگذاری');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCoding();
  }, []);

  const updateLocal = (prefix: PropertyPrefix, patch: Partial<PropertyTypePrefixConfig>) => {
    setConfigs((prev) => prev.map((c) => (c.prefix === prefix ? { ...c, ...patch } : c)));
  };

  const handleSaveConfig = async (cfg: PropertyTypePrefixConfig) => {
    setSavingPrefix(cfg.prefix);
    try {
      const next = await kashanehApi.updatePrefixConfig(cfg.prefix, cfg);
      setConfigs(next);
      showToast('الگوی کدگذاری ذخیره شد', `${cfg.title} (${cfg.prefix})`, 'success');
    } finally {
      setSavingPrefix(null);
    }
  };

  const handleAddType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrefix.trim() || !newTitle.trim()) {
      showToast('اطلاعات ناقص', 'پیشوند انگلیسی و نام نوع ملک الزامی است.', 'error');
      return;
    }
    try {
      const next = await kashanehApi.addPrefixConfig({
        prefix: newPrefix.trim(),
        title: newTitle.trim(),
        digitsCount: Math.max(3, Math.min(6, Number(newDigits) || 4)),
        nextSequence: Number(newSeq) || 1000,
      });
      setConfigs(next);
      setAddModalOpen(false);
      setNewPrefix('');
      setNewTitle('');
      showToast('نوع ملک جدید ثبت شد', `پیشوند ${newPrefix.toUpperCase()} افزوده شد.`, 'success');
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'ثبت ناموفق بود.', 'error');
    }
  };

  const filteredHistory = history.filter(
    (entry) =>
      !codeSearch.trim() ||
      entry.code.toLowerCase().includes(codeSearch.trim().toLowerCase()) ||
      entry.propertyTitle.includes(codeSearch.trim())
  );

  return (
    <AdminLayout
      title="انواع ملک و سیستم کدگذاری"
      breadcrumb="انواع ملک و کدگذاری"
      actions={
        <Button size="sm" onClick={() => setAddModalOpen(true)}>
          <Plus className="h-4 w-4" />
          افزودن نوع ملک جدید
        </Button>
      }
    >
      <SeoHead
        title="انواع ملک و کدگذاری | پنل کاشانه"
        description="مدیریت پیشوندهای ۶ گانه املاک (APT, HAY, MAG, BAG, ZAM, SOL)، افزودن نوع جدید و تاریخچه کدها."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadCoding} />}

      {!loading && !error && (
        <div className="space-y-6">
          {/* 6 Prefixes Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Hash className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  الگوهای کدگذاری شش گانه املاک و انواع افزوده شده
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                پیشوندهای اصلی: APT, HAY, MAG, BAG, ZAM, SOL
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">پیشوند</th>
                    <th className="px-4 py-3">نوع ملک</th>
                    <th className="px-4 py-3">تعداد ارقام کد</th>
                    <th className="px-4 py-3">شماره بعدی</th>
                    <th className="px-4 py-3">نمونه خروجی</th>
                    <th className="px-4 py-3">وضعیت</th>
                    <th className="px-4 py-3">ذخیره</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {configs.map((cfg) => {
                    const sampleCode = `${cfg.prefix}-${String(cfg.nextSequence).padStart(
                      cfg.digitsCount,
                      '0'
                    )}`;
                    return (
                      <tr key={cfg.id}>
                        <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#0B1F3A] dark:text-[#D4AF37]">
                          {cfg.prefix}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {cfg.title}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={3}
                            max={6}
                            dir="ltr"
                            value={cfg.digitsCount}
                            onChange={(e) =>
                              updateLocal(cfg.prefix, {
                                digitsCount: Math.max(3, Math.min(6, Number(e.target.value) || 4)),
                              })
                            }
                            className="h-9 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums dark:border-slate-700 dark:bg-[#060F1D]"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={100}
                            dir="ltr"
                            value={cfg.nextSequence}
                            onChange={(e) =>
                              updateLocal(cfg.prefix, {
                                nextSequence: Number(e.target.value) || 1000,
                              })
                            }
                            className="h-9 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums dark:border-slate-700 dark:bg-[#060F1D]"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#C59B27]" dir="ltr">
                          {sampleCode}
                        </td>
                        <td className="px-4 py-3">
                          <Switch
                            checked={cfg.isActive}
                            onChange={(isActive) => updateLocal(cfg.prefix, { isActive })}
                            label={cfg.isActive ? 'فعال' : 'غیرفعال'}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Button
                            size="sm"
                            variant="outline"
                            isLoading={savingPrefix === cfg.prefix}
                            onClick={() => handleSaveConfig(cfg)}
                          >
                            <Save className="h-3.5 w-3.5" />
                            ذخیره
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Code Search & History */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  جستجو و تاریخچه کدهای صادرشده
                </h2>
                <p className="text-xs text-slate-500">
                  {formatNumberFa(filteredHistory.length)} رکورد کدگذاری ثبت شده
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={codeSearch}
                  onChange={(e) => setCodeSearch(e.target.value)}
                  placeholder="جستجوی کد (مثلا APT-1042)..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-5 py-3">کد ملک</th>
                    <th className="px-5 py-3">پیشوند</th>
                    <th className="px-5 py-3">عنوان پرونده</th>
                    <th className="px-5 py-3">ایجادکننده</th>
                    <th className="px-5 py-3">زمان صدور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHistory.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        {toPersianDigits(item.code)}
                      </td>
                      <td className="px-5 py-3 font-mono">{item.prefix}</td>
                      <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200">
                        {item.propertyTitle}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                        {item.createdBy}
                      </td>
                      <td className="px-5 py-3 text-slate-500 tabular-nums">
                        {formatDateTimeFa(item.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="افزودن نوع ملک جدید"
        description="پیشوند انگلیسی ۳ یا ۴ حرفی و نام فارسی نوع ملک جدید را وارد کنید."
      >
        <form onSubmit={handleAddType} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="پیشوند کد (انگلیسی)"
              dir="ltr"
              placeholder="OFC"
              value={newPrefix}
              onChange={(e) => setNewPrefix(e.target.value)}
            />
            <Input
              label="عنوان نوع ملک"
              placeholder="مثال: دفتر اداری"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="تعداد ارقام کد"
              type="number"
              dir="ltr"
              value={newDigits}
              onChange={(e) => setNewDigits(e.target.value)}
            />
            <Input
              label="شماره شروع"
              type="number"
              dir="ltr"
              value={newSeq}
              onChange={(e) => setNewSeq(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit">افزودن نوع ملک</Button>
          </div>
        </form>
      </Dialog>
    </AdminLayout>
  );
}
