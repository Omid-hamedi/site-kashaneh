import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  dealTypeLabel,
  formatNumberFa,
  formatToman,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { Property } from '../../types/kashaneh';

interface PriceDraft {
  price: number;
  deposit: number;
  monthlyRent: number;
}

export function AdminPricingPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [properties, setProperties] = useState<Property[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PriceDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPrices = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kashanehApi.listProperties({ includeAllStatuses: true, pageSize: 100 });
      setProperties(res.results);
      const map: Record<string, PriceDraft> = {};
      for (const p of res.results) {
        map[p.id] = { price: p.price, deposit: p.deposit, monthlyRent: p.monthlyRent };
      }
      setDrafts(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری جدول قیمت ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPrices();
  }, []);

  const updateDraft = (id: string, field: keyof PriceDraft, value: number) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] ?? { price: 0, deposit: 0, monthlyRent: 0 }),
        [field]: Number.isFinite(value) && value >= 0 ? value : 0,
      },
    }));
  };

  const saveRow = async (prop: Property) => {
    const draft = drafts[prop.id];
    if (!draft) return;
    setSavingId(prop.id);
    try {
      const updated = await kashanehApi.updatePropertyPrice(
        prop.id,
        draft,
        user?.fullName ?? 'مدیر سیستم'
      );
      setProperties((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
      showToast('قیمت بروزرسانی شد', `${updated.code} با موفقیت ذخیره شد.`, 'success');
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'بروزرسانی قیمت ناموفق بود.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AdminLayout title="مدیریت قیمت ها" breadcrumb="قیمت گذاری">
      <SeoHead
        title="مدیریت قیمت ها | پنل کاشانه"
        description="بروزرسانی سریع قیمت کل، متری، ودیعه و اجاره ماهیانه املاک کاشانه."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadPrices} />}

      {!loading && !error && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">کد</th>
                  <th className="px-4 py-3 font-medium">عنوان ملک</th>
                  <th className="px-4 py-3 font-medium">نوع</th>
                  <th className="px-4 py-3 font-medium">متراژ</th>
                  <th className="px-4 py-3 font-medium">قیمت فروش / ودیعه (تومان)</th>
                  <th className="px-4 py-3 font-medium">اجاره ماهیانه (تومان)</th>
                  <th className="px-4 py-3 font-medium">محاسبه متری</th>
                  <th className="px-4 py-3 font-medium">ذخیره</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {properties.map((prop) => {
                  const draft = drafts[prop.id] ?? {
                    price: prop.price,
                    deposit: prop.deposit,
                    monthlyRent: prop.monthlyRent,
                  };
                  const sizeVal = prop.area ?? prop.landArea ?? 0;
                  const isPriceDeal =
                    prop.dealType === 'sale' ||
                    prop.dealType === 'presale' ||
                    prop.dealType === 'partnership';
                  const perMeter =
                    (prop.dealType === 'sale' || prop.dealType === 'presale') && sizeVal > 0
                      ? Math.round(draft.price / sizeVal)
                      : 0;

                  const isDirty =
                    draft.price !== prop.price ||
                    draft.deposit !== prop.deposit ||
                    draft.monthlyRent !== prop.monthlyRent;

                  return (
                    <tr key={prop.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                        {toPersianDigits(prop.code)}
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px]">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {prop.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{prop.district}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {dealTypeLabel(prop.dealType)}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {sizeVal > 0 ? `${formatNumberFa(sizeVal)} متر` : 'ثبت نشده'}
                      </td>
                      <td className="px-4 py-3.5">
                        {isPriceDeal ? (
                          <input
                            type="number"
                            dir="ltr"
                            value={draft.price}
                            onChange={(e) => updateDraft(prop.id, 'price', Number(e.target.value))}
                            className="h-9 w-40 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        ) : (
                          <input
                            type="number"
                            dir="ltr"
                            value={draft.deposit}
                            onChange={(e) =>
                              updateDraft(prop.id, 'deposit', Number(e.target.value))
                            }
                            className="h-9 w-40 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {prop.dealType === 'rent' ? (
                          <input
                            type="number"
                            dir="ltr"
                            value={draft.monthlyRent}
                            onChange={(e) =>
                              updateDraft(prop.id, 'monthlyRent', Number(e.target.value))
                            }
                            className="h-9 w-36 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {perMeter > 0 ? formatToman(perMeter) : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <Button
                          size="sm"
                          variant={isDirty ? 'primary' : 'outline'}
                          disabled={!isDirty}
                          isLoading={savingId === prop.id}
                          onClick={() => saveRow(prop)}
                        >
                          <Save className="h-3.5 w-3.5" />
                          ثبت
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
