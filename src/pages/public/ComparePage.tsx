import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Trash2, X } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState, TableSkeleton } from '../../components/ui/StateViews';
import { useCompare } from '../../contexts/CompareContext';
import {
  categoryLabel,
  dealTypeLabel,
  formatNumberFa,
  formatToman,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { Property } from '../../types/kashaneh';

export function ComparePage() {
  const { compareIds, toggleCompare, removeFromCompare, clearCompare } = useCompare();
  const navigate = useNavigate();
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [selectedToAdd, setSelectedToAdd] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await kashanehApi.listProperties({ pageSize: 100 });
        if (active) setAllProperties(res.results);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const comparedProperties = compareIds
    .map((id) => allProperties.find((p) => p.id === id))
    .filter((p): p is Property => Boolean(p));

  const addableProperties = allProperties.filter((p) => !compareIds.includes(p.id));

  const handleAddProperty = () => {
    if (!selectedToAdd) return;
    toggleCompare(selectedToAdd);
    setSelectedToAdd('');
  };

  const renderFinancial = (p: Property) => {
    if (p.dealType === 'sale' || p.dealType === 'presale' || p.dealType === 'partnership') {
      return p.price > 0 ? formatToman(p.price) : 'توافقی';
    }
    if (p.dealType === 'mortgage') {
      return `رهن کامل: ${formatToman(p.deposit)}`;
    }
    return `رهن ${formatToman(p.deposit)} / اجاره ${formatToman(p.monthlyRent)}`;
  };

  return (
    <PublicLayout>
      <SeoHead
        title="مقایسه املاک | املاک کاشانه"
        description="مقایسه همزمان مشخصات، متراژ، شرایط مالی و امکانات تا ۴ ملک در سامانه املاک کاشانه."
        canonicalPath="/compare"
        noIndex
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl dark:text-white">
              جدول مقایسه املاک
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              امکان مقایسه همزمان تا ۴ فایل ملکی در کنار یکدیگر
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {compareIds.length < 4 && addableProperties.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="انتخاب ملک برای افزودن به مقایسه"
                  value={selectedToAdd}
                  onChange={(e) => setSelectedToAdd(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                >
                  <option value="">افزودن ملک به مقایسه...</option>
                  {addableProperties.map((p) => {
                    const size = p.area ?? p.landArea;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.district}
                        {size ? ` (${formatNumberFa(size)} متر)` : ''}
                      </option>
                    );
                  })}
                </select>
                <Button size="sm" onClick={handleAddProperty} disabled={!selectedToAdd}>
                  <Plus className="h-4 w-4" />
                  افزودن
                </Button>
              </div>
            )}

            {comparedProperties.length > 0 && (
              <Button variant="outline" size="sm" onClick={clearCompare}>
                <Trash2 className="h-4 w-4" />
                پاک کردن همه
              </Button>
            )}
          </div>
        </div>

        {loading && <TableSkeleton rows={6} />}

        {!loading && comparedProperties.length === 0 && (
          <EmptyState
            title="هنوز ملکی برای مقایسه انتخاب نشده است"
            description="از فهرست املاک تا ۴ فایل را با دکمه مقایسه انتخاب کنید تا مشخصات آن ها در این جدول کنار هم نمایش داده شوند."
            actionLabel="مشاهده فهرست املاک"
            onAction={() => navigate('/properties')}
          />
        )}

        {!loading && comparedProperties.length > 0 && (
          <>
            <p className="mb-2 text-xs text-slate-500 sm:hidden">
              برای مشاهده تمام ستون ها جدول را به صورت افقی پیمایش کنید.
            </p>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
              <table className="w-full min-w-[640px] text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="w-44 bg-slate-50 p-4 text-xs font-semibold text-slate-500 dark:bg-[#060F1D] dark:text-slate-400">
                      مشخصه ملک
                    </th>
                    {comparedProperties.map((prop) => {
                      const cover = prop.images[0];
                      return (
                        <th key={prop.id} className="min-w-[220px] p-4 align-top">
                          <div className="relative mb-3 aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                            <SafeImage src={cover?.url} alt={prop.title} />
                            <button
                              type="button"
                              onClick={() => removeFromCompare(prop.id)}
                              aria-label={`حذف ${prop.code} از مقایسه`}
                              className="absolute left-2 top-2 cursor-pointer rounded-lg bg-[#0B1F3A]/85 p-1.5 text-white hover:bg-rose-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <Link
                            to={`/properties/${prop.id}`}
                            className="line-clamp-2 text-sm font-bold text-[#0B1F3A] hover:text-[#C59B27] dark:text-white"
                          >
                            {prop.title}
                          </Link>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      کد ملک
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 font-mono text-xs font-semibold">
                        {p.code}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      نوع ملک و معامله
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 text-xs">
                        {categoryLabel(p.category)} · {dealTypeLabel(p.dealType)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      محدوده
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 text-xs">
                        {p.publicLocationLabel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      شرایط مالی
                    </td>
                    {comparedProperties.map((p) => (
                      <td
                        key={p.id}
                        className="p-4 text-sm font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]"
                      >
                        {renderFinancial(p)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      متراژ
                    </td>
                    {comparedProperties.map((p) => {
                      const size = p.area ?? p.landArea;
                      return (
                        <td key={p.id} className="p-4 text-xs tabular-nums">
                          {size ? `${formatNumberFa(size)} متر مربع` : 'ثبت نشده'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      تعداد خواب
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 text-xs tabular-nums">
                        {p.bedrooms && p.bedrooms > 0
                          ? `${formatNumberFa(p.bedrooms)} خواب`
                          : 'ثبت نشده'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      سال ساخت و سند
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 text-xs tabular-nums">
                        {p.yearBuilt ? toPersianDigits(p.yearBuilt) : 'ثبت نشده'}
                        {p.documentType ? ` · ${p.documentType}` : ''}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      امکانات شاخص
                    </td>
                    {comparedProperties.map((p) => (
                      <td key={p.id} className="p-4 text-xs leading-6 text-slate-600 dark:text-slate-300">
                        {p.features.length > 0 ? p.features.slice(0, 4).join('، ') : 'ثبت نشده'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
