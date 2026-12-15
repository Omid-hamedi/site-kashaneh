import React, { useEffect, useState } from 'react';
import { Lock, Plus, Save, Search, ShieldCheck } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { ConfidentialAccessLog, Property } from '../../types/kashaneh';

export function AdminConfidentialPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [logs, setLogs] = useState<ConfidentialAccessLog[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable draft for selected property
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [newNegSummary, setNewNegSummary] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [propsRes, logsRes] = await Promise.all([
        kashanehApi.listProperties({ includeAllStatuses: true, pageSize: 100 }),
        kashanehApi.listConfidentialLogs(),
      ]);
      setProperties(propsRes.results);
      setLogs(logsRes);
      if (propsRes.results[0] && !selectedId) {
        selectProperty(propsRes.results[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات محرمانه');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectProperty = (prop: Property) => {
    setSelectedId(prop.id);
    setOwnerName(prop.confidential.ownerName);
    setOwnerPhone(prop.confidential.ownerPhone);
    setExactAddress(prop.confidential.exactAddress);
    setInternalNotes(prop.confidential.internalNotes);
  };

  const selectedProperty = properties.find((p) => p.id === selectedId);

  const filteredProps = properties.filter(
    (p) =>
      !q.trim() ||
      p.code.toLowerCase().includes(q.trim().toLowerCase()) ||
      p.title.includes(q.trim()) ||
      p.confidential.ownerName.includes(q.trim())
  );

  const handleSaveConfidential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty) return;
    setSaving(true);
    try {
      const nextNegHistory = newNegSummary.trim()
        ? [
            {
              id: `neg-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              summary: newNegSummary.trim(),
              by: user?.fullName ?? 'مدیر سیستم',
            },
            ...selectedProperty.confidential.negotiationHistory,
          ]
        : selectedProperty.confidential.negotiationHistory;

      const updated = await kashanehApi.updateConfidentialInfo(
        selectedProperty.id,
        {
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim(),
          exactAddress: exactAddress.trim(),
          internalNotes: internalNotes.trim(),
          negotiationHistory: nextNegHistory,
        },
        user?.fullName ?? 'مدیر سیستم'
      );

      setProperties((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNewNegSummary('');
      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast('اطلاعات محرمانه ذخیره شد', `پرونده ${updated.code} بروزرسانی گردید.`, 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title="مدیریت اطلاعات محرمانه مالکان" breadcrumb="اطلاعات محرمانه">
      <SeoHead
        title="اطلاعات محرمانه | پنل کاشانه"
        description="مشاهده و ویرایش شماره مالک، نشانی دقیق، یادداشت های داخلی و سوابق دسترسی محرمانه."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadData} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 p-4 text-xs leading-6 text-[#0B1F3A] dark:text-[#E2C265]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
            <span>
              تمامی اطلاعات این بخش شامل شماره تماس مالک، آدرس دقیق و یادداشت های مذاکره صرفا در
              پنل مدیریت نگهداری شده و به هیچ عنوان در صفحات عمومی نمایش داده نمی شوند. هرگونه
              تغییر در گزارش دسترسی زیر ثبت می شود.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Property selector */}
            <AdminSection
              title="انتخاب پرونده ملک"
              icon={<Search className="h-4 w-4" />}
              variant="slate"
              persistKey="confidential_selector"
              className="lg:col-span-4"
            >
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="جستجوی کد ملک یا نام مالک..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
                />
              </div>

              <div className="max-h-[420px] space-y-2 overflow-y-auto">
                {filteredProps.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => selectProperty(prop)}
                    className={`w-full rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                      prop.id === selectedId
                        ? 'border-[#C59B27] bg-[#0B1F3A] text-white'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#060F1D] dark:hover:bg-[#11223D]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{toPersianDigits(prop.code)}</span>
                      <Lock className="h-3.5 w-3.5 text-[#C59B27]" />
                    </div>
                    <p className="mt-1 truncate text-xs font-medium">{prop.title}</p>
                    <p
                      className={`mt-1 text-[11px] ${
                        prop.id === selectedId ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      مالک: {prop.confidential.ownerName}
                    </p>
                  </button>
                ))}
              </div>
            </AdminSection>

            {/* Confidential Detail Form */}
            <AdminSection
              title={selectedProperty ? `پرونده محرمانه: ${toPersianDigits(selectedProperty.code)}` : 'مشخصات محرمانه مالک'}
              icon={<Lock className="h-4 w-4" />}
              variant="gold"
              persistKey="confidential_form"
              className="lg:col-span-8"
            >
              {selectedProperty ? (
                <form onSubmit={handleSaveConfidential} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div>
                      <span className="text-xs font-bold text-[#C59B27]">
                        {toPersianDigits(selectedProperty.code)}
                      </span>
                      <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                        {selectedProperty.title}
                      </h2>
                    </div>
                    <span className="text-xs text-slate-500">
                      محدوده عمومی: {selectedProperty.district}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="نام و نام خانوادگی مالک"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                    />
                    <Input
                      label="شماره تماس محرمانه مالک"
                      dir="ltr"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                    />
                  </div>

                  <Input
                    label="آدرس دقیق پلاک و واحد (محرمانه)"
                    value={exactAddress}
                    onChange={(e) => setExactAddress(e.target.value)}
                  />

                  <Textarea
                    label="یادداشت های داخلی کارشناسان"
                    rows={3}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                  />

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                    <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                      ثبت سابقه مذاکره جدید
                    </h3>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={newNegSummary}
                        onChange={(e) => setNewNegSummary(e.target.value)}
                        placeholder="مثال: توافق اولیه روی قیمت متری ۳۲۰ میلیون تومان..."
                        className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B172A]"
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Plus className="h-3.5 w-3.5" />
                        با ذخیره ثبت می شود
                      </span>
                    </div>

                    {selectedProperty.confidential.negotiationHistory.length > 0 && (
                      <div className="mt-4 space-y-2">
                        {selectedProperty.confidential.negotiationHistory.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-lg bg-white p-2.5 text-xs dark:bg-[#0B172A]"
                          >
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>{item.by}</span>
                              <span dir="ltr">{item.date}</span>
                            </div>
                            <p className="mt-1 text-slate-700 dark:text-slate-200">{item.summary}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" isLoading={saving}>
                      <Save className="h-4 w-4" />
                      ذخیره اطلاعات محرمانه
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-sm text-slate-500">یک ملک را از لیست انتخاب کنید.</p>
              )}
            </AdminSection>
          </div>

          {/* Confidential Access Logs */}
          <AdminSection
            title="گزارش دسترسی و تغییرات اطلاعات محرمانه"
            icon={<ShieldCheck className="h-4 w-4" />}
            variant="default"
            persistKey="confidential_logs"
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">زمان</th>
                    <th className="px-4 py-3">کاربر</th>
                    <th className="px-4 py-3">کد ملک</th>
                    <th className="px-4 py-3">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 tabular-nums text-slate-500">
                        {formatDateTimeFa(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                        {log.actor}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#C59B27]">
                        {toPersianDigits(log.propertyCode)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{log.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSection>
        </div>
      )}
    </AdminLayout>
  );
}
