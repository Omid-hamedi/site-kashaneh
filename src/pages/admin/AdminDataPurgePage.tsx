import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileWarning,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  DataPurgeAuditLogEntry,
  DataPurgeCandidate,
  DataPurgeDependencyResult,
  DataPurgeEntityType,
  DataPurgeRecycleBinItem,
  DataPurgeSummary,
  DataPurgeTargetInput,
} from '../../types/kashaneh';

const ENTITY_OPTIONS: Array<{ value: DataPurgeEntityType | 'all'; label: string }> = [
  { value: 'all', label: 'همه موجودیت ها' },
  { value: 'property', label: 'املاک و فایل ها' },
  { value: 'customer_request', label: 'درخواست های مشتری' },
  { value: 'media_asset', label: 'فایل های رسانه' },
  { value: 'announcement', label: 'اطلاعیه ها و پیام ها' },
  { value: 'saved_location', label: 'موقعیت های ذخیره شده' },
  { value: 'ad_template', label: 'قالب های آگهی' },
  { value: 'coding_rule', label: 'قواعد کدگذاری املاک' },
];

const ACTION_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'همه عملیات' },
  { value: 'soft_delete', label: 'انتقال به سطل بازیافت' },
  { value: 'restore', label: 'بازگرداندن' },
  { value: 'permanent_delete', label: 'حذف دائمی' },
];

function entityTypeLabel(type: DataPurgeEntityType): string {
  return ENTITY_OPTIONS.find((item) => item.value === type)?.label ?? type;
}

function makeTargetKey(entityType: DataPurgeEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function actionLabel(actionType: DataPurgeAuditLogEntry['actionType']): string {
  if (actionType === 'soft_delete') return 'انتقال به سطل بازیافت';
  if (actionType === 'restore') return 'بازگرداندن اطلاعات';
  return 'حذف دائمی';
}

function actionBadgeVariant(
  actionType: DataPurgeAuditLogEntry['actionType']
): 'warning' | 'success' | 'danger' {
  if (actionType === 'soft_delete') return 'warning';
  if (actionType === 'restore') return 'success';
  return 'danger';
}

function statusBadgeVariant(
  status: DataPurgeAuditLogEntry['status']
): 'success' | 'warning' | 'danger' {
  if (status === 'success') return 'success';
  if (status === 'blocked') return 'warning';
  return 'danger';
}

function statusText(status: DataPurgeAuditLogEntry['status']): string {
  if (status === 'success') return 'موفق';
  if (status === 'blocked') return 'مسدود شده';
  return 'ناموفق';
}

export function AdminDataPurgePage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const canPermanentPurge = Boolean(
    user?.isPrimaryAdmin || user?.actionPermissions?.permanent_purge_data
  );

  // Summary state
  const [summary, setSummary] = useState<DataPurgeSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Section 1: Soft Delete Candidates
  const [candEntityType, setCandEntityType] = useState<DataPurgeEntityType | 'all'>('all');
  const [candQuery, setCandQuery] = useState('');
  const [candidates, setCandidates] = useState<DataPurgeCandidate[]>([]);
  const [candLoading, setCandLoading] = useState(true);
  const [candError, setCandError] = useState<string | null>(null);
  const [selectedCandKeys, setSelectedCandKeys] = useState<string[]>([]);
  const [softDeleteReason, setSoftDeleteReason] = useState('');
  const [softDeleteConfirmOpen, setSoftDeleteConfirmOpen] = useState(false);
  const [softDeleting, setSoftDeleting] = useState(false);

  // Section 2 & 3: Recycle Bin & Permanent Delete
  const [binEntityType, setBinEntityType] = useState<DataPurgeEntityType | 'all'>('all');
  const [binQuery, setBinQuery] = useState('');
  const [binDeletedBy, setBinDeletedBy] = useState('');
  const [recycleBin, setRecycleBin] = useState<DataPurgeRecycleBinItem[]>([]);
  const [binLoading, setBinLoading] = useState(true);
  const [binError, setBinError] = useState<string | null>(null);
  const [selectedRestoreKeys, setSelectedRestoreKeys] = useState<string[]>([]);
  const [expandedSnapshotKey, setExpandedSnapshotKey] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreConflicts, setRestoreConflicts] = useState<
    Array<{ entityType: string; entityId: string; code?: string; detail: string }>
  >([]);

  // Permanent purge states
  const [selectedPermKeys, setSelectedPermKeys] = useState<string[]>([]);
  const [depMap, setDepMap] = useState<Record<string, DataPurgeDependencyResult>>({});
  const [analyzingDeps, setAnalyzingDeps] = useState(false);
  const [permAckChecked, setPermAckChecked] = useState(false);
  const [permPhrase, setPermPhrase] = useState('');
  const [permReason, setPermReason] = useState('');
  const [permDeleting, setPermDeleting] = useState(false);
  const [permOutcome, setPermOutcome] = useState<{
    deletedCount: number;
    removedFiles: string[];
    blocked: Array<{ entityType: string; entityId: string; detail: string }>;
  } | null>(null);

  // Section 4: Audit Logs
  const [logEntityType, setLogEntityType] = useState<DataPurgeEntityType | 'all'>('all');
  const [logActionType, setLogActionType] = useState<string>('all');
  const [logActor, setLogActor] = useState('');
  const [auditLogs, setAuditLogs] = useState<DataPurgeAuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const data = await kashanehApi.getDataPurgeSummary();
      setSummary(data);
    } catch {
      // Non-fatal; sections surface detailed errors if unreachable
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadCandidates = useCallback(async () => {
    setCandLoading(true);
    setCandError(null);
    try {
      const res = await kashanehApi.listDataPurgeCandidates({
        entityType: candEntityType,
        q: candQuery,
        pageSize: 100,
      });
      setCandidates(res.results);
      setSelectedCandKeys([]);
      setSoftDeleteConfirmOpen(false);
    } catch (err) {
      setCandError(err instanceof Error ? err.message : 'خطا در دریافت داده های فعال');
    } finally {
      setCandLoading(false);
    }
  }, [candEntityType, candQuery]);

  const loadRecycleBin = useCallback(async () => {
    setBinLoading(true);
    setBinError(null);
    try {
      const res = await kashanehApi.listDataPurgeRecycleBin({
        entityType: binEntityType,
        deletedBy: binDeletedBy,
        q: binQuery,
        pageSize: 100,
      });
      setRecycleBin(res.results);
      setSelectedRestoreKeys([]);
      setSelectedPermKeys([]);
    } catch (err) {
      setBinError(err instanceof Error ? err.message : 'خطا در دریافت سطل بازیافت');
    } finally {
      setBinLoading(false);
    }
  }, [binEntityType, binDeletedBy, binQuery]);

  const loadAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await kashanehApi.listDataPurgeAuditLogs({
        entityType: logEntityType,
        actionType: logActionType,
        actor: logActor,
        pageSize: 80,
      });
      setAuditLogs(res.results);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : 'خطا در دریافت گزارش ممیزی');
    } finally {
      setLogsLoading(false);
    }
  }, [logEntityType, logActionType, logActor]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadSummary(), loadCandidates(), loadRecycleBin(), loadAuditLogs()]);
  }, [loadSummary, loadCandidates, loadRecycleBin, loadAuditLogs]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    void loadRecycleBin();
  }, [loadRecycleBin]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  const selectedCandidates = useMemo(
    () =>
      candidates.filter((c) => selectedCandKeys.includes(makeTargetKey(c.entityType, c.entityId))),
    [candidates, selectedCandKeys]
  );

  const selectedRestoreTargets = useMemo<DataPurgeTargetInput[]>(
    () =>
      recycleBin
        .filter((item) => selectedRestoreKeys.includes(makeTargetKey(item.entityType, item.entityId)))
        .map((item) => ({ entityType: item.entityType, entityId: item.entityId })),
    [recycleBin, selectedRestoreKeys]
  );

  const selectedPermanentItems = useMemo(
    () =>
      recycleBin.filter((item) =>
        selectedPermKeys.includes(makeTargetKey(item.entityType, item.entityId))
      ),
    [recycleBin, selectedPermKeys]
  );

  const isPhraseValid = useMemo(() => {
    const clean = permPhrase.trim();
    return clean === 'حذف دائمی' || clean === 'CONFIRM_PERMANENT_DELETE';
  }, [permPhrase]);

  const hasAnySelectedBlocking = useMemo(() => {
    return selectedPermanentItems.some((item) => {
      const key = makeTargetKey(item.entityType, item.entityId);
      const analyzed = depMap[key];
      const blocking =
        analyzed?.blockingDependencies ?? item.dependencyAnalysis?.blockingDependencies ?? [];
      return blocking.length > 0;
    });
  }, [selectedPermanentItems, depMap]);

  const handleToggleCand = (item: DataPurgeCandidate) => {
    if (!item.canSoftDelete) return;
    const key = makeTargetKey(item.entityType, item.entityId);
    setSelectedCandKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSoftDeleteExecute = async () => {
    if (selectedCandidates.length === 0) return;
    setSoftDeleting(true);
    try {
      const result = await kashanehApi.softDeleteDataPurge({
        targets: selectedCandidates.map((c) => ({
          entityType: c.entityType,
          entityId: c.entityId,
        })),
        reason: softDeleteReason.trim(),
      });
      if (result.moved.length > 0) {
        showToast(
          'انتقال به سطل بازیافت انجام شد',
          `${formatNumberFa(result.moved.length)} مورد به سطل بازیافت منتقل شد.`,
          'success'
        );
      }
      if (result.errors.length > 0) {
        showToast(
          'موارد مسدود شده',
          `${formatNumberFa(result.errors.length)} مورد به دلیل وابستگی منتقل نشد: ${result.errors[0].detail}`,
          'error'
        );
      }
      setSoftDeleteReason('');
      setSoftDeleteConfirmOpen(false);
      await refreshAll();
    } catch (err) {
      showToast(
        'خطا در انتقال به سطل بازیافت',
        err instanceof Error ? err.message : 'عملیات ناموفق بود.',
        'error'
      );
    } finally {
      setSoftDeleting(false);
    }
  };

  const handleRestoreTargets = async (targets: DataPurgeTargetInput[]) => {
    if (targets.length === 0) return;
    setRestoring(true);
    setRestoreConflicts([]);
    try {
      const result = await kashanehApi.restoreDataPurge({
        targets,
        reason: 'بازگرداندن از بخش مدیریت پاک سازی اطلاعات',
      });
      if (result.restored.length > 0) {
        showToast(
          'بازگرداندن انجام شد',
          `${formatNumberFa(result.restored.length)} مورد با موفقیت بازیابی شد.`,
          'success'
        );
      }
      if (result.errors.length > 0) {
        setRestoreConflicts(result.errors);
        showToast(
          'تداخل یکتایی هنگام بازگرداندن',
          result.errors[0].detail,
          'error'
        );
      }
      await refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'عملیات ناموفق بود.';
      setRestoreConflicts([
        {
          entityType: targets[0]?.entityType ?? 'property',
          entityId: targets[0]?.entityId ?? '',
          code: 'RESTORE_CONFLICT',
          detail: msg,
        },
      ]);
      showToast('خطا در بازگرداندن اطلاعات', msg, 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleAnalyzeDependencies = async () => {
    const targets: DataPurgeTargetInput[] =
      selectedPermanentItems.length > 0
        ? selectedPermanentItems.map((i) => ({ entityType: i.entityType, entityId: i.entityId }))
        : recycleBin.map((i) => ({ entityType: i.entityType, entityId: i.entityId }));
    if (targets.length === 0) return;
    setAnalyzingDeps(true);
    try {
      const res = await kashanehApi.analyzeDataPurgeDependencies(targets);
      const nextMap: Record<string, DataPurgeDependencyResult> = { ...depMap };
      for (const entry of res.results) {
        nextMap[makeTargetKey(entry.entityType, entry.entityId)] = entry;
      }
      setDepMap(nextMap);
      showToast('تحلیل وابستگی ها بروزرسانی شد', `${formatNumberFa(res.results.length)} مورد بررسی شد.`, 'info');
    } catch (err) {
      showToast(
        'خطا در تحلیل وابستگی',
        err instanceof Error ? err.message : 'بررسی وابستگی ها ناموفق بود.',
        'error'
      );
    } finally {
      setAnalyzingDeps(false);
    }
  };

  const handlePermanentDeleteExecute = async () => {
    if (!canPermanentPurge || selectedPermanentItems.length === 0 || !permAckChecked || !isPhraseValid) {
      return;
    }
    setPermDeleting(true);
    setPermOutcome(null);
    try {
      const result = await kashanehApi.permanentDeleteDataPurge({
        targets: selectedPermanentItems.map((i) => ({
          entityType: i.entityType,
          entityId: i.entityId,
        })),
        secondaryConfirmed: true,
        confirmationPhrase: permPhrase.trim(),
        reason: permReason.trim(),
      });
      const removedFiles = result.deleted.flatMap((d) => d.removedFiles || []);
      setPermOutcome({
        deletedCount: result.deleted.length,
        removedFiles,
        blocked: result.blocked,
      });
      if (result.deleted.length > 0) {
        showToast(
          'حذف دائمی انجام شد',
          `${formatNumberFa(result.deleted.length)} مورد برای همیشه پاک شد (سابقه کدهای املاک محفوظ ماند).`,
          'success'
        );
      }
      if (result.blocked.length > 0) {
        showToast(
          'برخی موارد به دلیل وابستگی حذف نشدند',
          result.blocked[0].detail,
          'error'
        );
      }
      setPermAckChecked(false);
      setPermPhrase('');
      setPermReason('');
      await refreshAll();
    } catch (err) {
      showToast(
        'خطا در پاک کردن دائمی',
        err instanceof Error ? err.message : 'عملیات حذف دائمی ناموفق بود.',
        'error'
      );
    } finally {
      setPermDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت پاک سازی اطلاعات"
      breadcrumb="مدیریت پاک سازی اطلاعات"
      actions={
        <Button size="sm" variant="outline" onClick={() => void refreshAll()}>
          <RefreshCw className="h-4 w-4" />
          بروزرسانی وضعیت
        </Button>
      }
    >
      <SeoHead
        title="مدیریت پاک سازی اطلاعات | پنل کاشانه"
        description="انتقال امن به سطل بازیافت، بازیابی داده ها، حذف دائمی با تحلیل وابستگی و ممیزی عملیات."
      />

      <div className="space-y-6">
        {/* KPI Summary Strip */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(11,31,58,0.04)] dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                داده های فعال قابل مدیریت
              </span>
              <Database className="h-4 w-4 text-[#0B1F3A] dark:text-[#C59B27]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
              {summaryLoading ? '...' : formatNumberFa(summary?.totalActive ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              در ۷ بخش مختلف سامانه
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(11,31,58,0.04)] dark:border-amber-900/40 dark:bg-[#0B172A]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                موجود در سطل بازیافت
              </span>
              <ArchiveRestore className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums dark:text-amber-300">
              {summaryLoading ? '...' : formatNumberFa(summary?.totalRecycleBin ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              قابل بازگردانی پیش از پاک کردن دائمی
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(11,31,58,0.04)] dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                گزارش های ممیزی ثبت شده
              </span>
              <History className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-800 tabular-nums dark:text-slate-100">
              {summaryLoading ? '...' : formatNumberFa(summary?.auditLogsCount ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              ثبت کامل عامل، زمان و وضعیت عملیات
            </p>
          </div>
        </section>

        {/* Per-entity active vs recycle bin summary strip */}
        {summary?.byType && Object.keys(summary.byType).length > 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {(
              Object.entries(summary.byType) as Array<
                [DataPurgeEntityType, { label: string; activeCount: number; recycleBinCount: number }]
              >
            ).map(([entityType, item]) => (
              <div
                key={entityType}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-[#081222]"
              >
                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                  {item.label || entityTypeLabel(entityType)}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  <span>فعال: {formatNumberFa(item.activeCount)}</span>
                  <span className={item.recycleBinCount > 0 ? 'font-bold text-amber-700 dark:text-amber-300' : ''}>
                    بازیافت: {formatNumberFa(item.recycleBinCount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Drawer 1: Soft Delete */}
        <AdminSection
          title="۱. انتقال به سطل بازیافت (Soft Delete)"
          description="داده های انتخاب شده به صورت ایمن از نمایش عمومی و فهرست های فعال پنهان و به سطل بازیافت منتقل می شوند."
          icon={<Trash2 className="h-4 w-4" />}
          badge={
            <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums dark:bg-amber-950/60 dark:text-amber-300">
              {formatNumberFa(candidates.length)} رکورد فعال
            </span>
          }
          persistKey="data_purge_soft_delete"
          variant="default"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={candQuery}
                  onChange={(e) => setCandQuery(e.target.value)}
                  placeholder="جستجو بر اساس عنوان، کد ملک، شماره پیگیری یا نام فایل..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-4">
                <Select
                  aria-label="فیلتر نوع موجودیت داده های فعال"
                  value={candEntityType}
                  onChange={(e) =>
                    setCandEntityType(e.target.value as DataPurgeEntityType | 'all')
                  }
                >
                  {ENTITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-center md:col-span-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => void loadCandidates()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  جستجو
                </Button>
              </div>
            </div>

            {selectedCandidates.length > 0 && (
              <div className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-3.5 dark:border-amber-800/50 dark:bg-amber-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B1F3A] dark:text-amber-200">
                    {formatNumberFa(selectedCandidates.length)} مورد برای انتقال به سطل بازیافت انتخاب شده است
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedCandKeys([]);
                        setSoftDeleteConfirmOpen(false);
                      }}
                    >
                      لغو انتخاب
                    </Button>
                    {!softDeleteConfirmOpen && (
                      <Button
                        size="sm"
                        onClick={() => setSoftDeleteConfirmOpen(true)}
                      >
                        انتقال به سطل بازیافت
                      </Button>
                    )}
                  </div>
                </div>

                {softDeleteConfirmOpen && (
                  <div className="space-y-3 rounded-xl border border-amber-400/60 bg-white p-3 dark:border-amber-700/60 dark:bg-[#0B172A]">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      موارد انتخابی به سطل بازیافت منتقل شده و در بخش «بازگرداندن اطلاعات» قابل بازیابی خواهند بود.
                    </p>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                      <div className="md:col-span-8">
                        <Input
                          value={softDeleteReason}
                          onChange={(e) => setSoftDeleteReason(e.target.value)}
                          placeholder="دلیل انتقال به سطل بازیافت (اختیاری)..."
                        />
                      </div>
                      <div className="flex items-center gap-2 md:col-span-4">
                        <Button
                          size="sm"
                          isLoading={softDeleting}
                          onClick={() => void handleSoftDeleteExecute()}
                          className="flex-1"
                        >
                          تایید انتقال
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={softDeleting}
                          onClick={() => setSoftDeleteConfirmOpen(false)}
                        >
                          انصراف
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {candLoading && <TableSkeleton rows={5} />}
            {!candLoading && candError && (
              <ErrorState description={candError} onRetry={loadCandidates} />
            )}
            {!candLoading && !candError && candidates.length === 0 && (
              <EmptyState
                title="مورد فعالی برای این فیلتر یافت نشد"
                description="عبارت جستجو یا نوع موجودیت را تغییر دهید."
              />
            )}
            {!candLoading && !candError && candidates.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="w-10 px-3 py-3">انتخاب</th>
                      <th className="px-3 py-3 font-medium">نوع</th>
                      <th className="px-3 py-3 font-medium">عنوان / شناسه</th>
                      <th className="px-3 py-3 font-medium">وضعیت فعلی</th>
                      <th className="px-3 py-3 font-medium">تاریخ ثبت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {candidates.map((item) => {
                      const key = makeTargetKey(item.entityType, item.entityId);
                      const checked = selectedCandKeys.includes(key);
                      return (
                        <tr
                          key={key}
                          className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40"
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`انتخاب ${item.label}`}
                              disabled={!item.canSoftDelete}
                              checked={checked}
                              onChange={() => handleToggleCand(item)}
                              className="h-4 w-4 rounded accent-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-40 dark:accent-[#C59B27]"
                            />
                          </td>
                          <td className="px-3 py-3 text-xs">
                            <Badge variant="neutral">{entityTypeLabel(item.entityType)}</Badge>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {item.label}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {toPersianDigits(item.subLabel || item.entityId)}
                            </p>
                            {!item.canSoftDelete && item.blockReason && (
                              <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                {item.blockReason}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {item.status || 'فعال'}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {formatDateTimeFa(item.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AdminSection>

        {/* Drawer 2: Restore */}
        <AdminSection
          title="۲. بازگرداندن اطلاعات (سطل بازیافت)"
          description="مشاهده اسنپ شات کامل اطلاعات پیش از حذف، فیلتر بر اساس عامل حذف و بازگرداندن ایمن بدون تداخل کد یکتا."
          icon={<ArchiveRestore className="h-4 w-4" />}
          badge={
            <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
              {formatNumberFa(recycleBin.length)} مورد در سطل بازیافت
            </span>
          }
          persistKey="data_purge_restore"
          variant="jade"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={binQuery}
                  onChange={(e) => setBinQuery(e.target.value)}
                  placeholder="جستجو در سطل بازیافت..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-3">
                <Select
                  aria-label="فیلتر موجودیت در سطل بازیافت"
                  value={binEntityType}
                  onChange={(e) =>
                    setBinEntityType(e.target.value as DataPurgeEntityType | 'all')
                  }
                >
                  {ENTITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="md:col-span-4">
                <Input
                  value={binDeletedBy}
                  onChange={(e) => setBinDeletedBy(e.target.value)}
                  placeholder="فیلتر بر اساس نام کاربری حذف کننده..."
                />
              </div>
            </div>

            {restoreConflicts.length > 0 && (
              <div className="rounded-xl border border-rose-300 bg-rose-50/80 p-3.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200">
                <p className="font-bold">تداخل یکتایی هنگام بازگرداندن اطلاعات:</p>
                <ul className="mt-1.5 list-disc space-y-1 pr-5">
                  {restoreConflicts.map((c, idx) => (
                    <li key={`${c.entityId}-${idx}`}>{c.detail}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedRestoreTargets.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/20">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {formatNumberFa(selectedRestoreTargets.length)} مورد برای بازگرداندن انتخاب شده است
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedRestoreKeys([])}
                  >
                    لغو انتخاب
                  </Button>
                  <Button
                    size="sm"
                    isLoading={restoring}
                    onClick={() => void handleRestoreTargets(selectedRestoreTargets)}
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    بازگرداندن گروهی
                  </Button>
                </div>
              </div>
            )}

            {binLoading && <TableSkeleton rows={4} />}
            {!binLoading && binError && (
              <ErrorState description={binError} onRetry={loadRecycleBin} />
            )}
            {!binLoading && !binError && recycleBin.length === 0 && (
              <EmptyState
                title="سطل بازیافت خالی است"
                description="هیچ رکوردی در وضعیت حذف نرم قرار ندارد."
              />
            )}
            {!binLoading && !binError && recycleBin.length > 0 && (
              <div className="space-y-2.5">
                {recycleBin.map((item) => {
                  const key = makeTargetKey(item.entityType, item.entityId);
                  const checked = selectedRestoreKeys.includes(key);
                  const expanded = expandedSnapshotKey === key;
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#081222]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <input
                            type="checkbox"
                            aria-label={`انتخاب برای بازیابی ${item.label}`}
                            checked={checked}
                            onChange={() =>
                              setSelectedRestoreKeys((prev) =>
                                prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                              )
                            }
                            className="mt-1 h-4 w-4 rounded accent-[#0B1F3A] dark:accent-[#C59B27]"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="gold">{entityTypeLabel(item.entityType)}</Badge>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.label}
                              </span>
                              {item.subLabel && (
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  ({toPersianDigits(item.subLabel)})
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              حذف شده توسط: <strong className="text-slate-700 dark:text-slate-200">{item.deletedBy || 'نامشخص'}</strong>
                              {' · '}
                              زمان: {item.deletedAt ? formatDateTimeFa(item.deletedAt) : '—'}
                              {item.deleteReason ? ` · دلیل: ${item.deleteReason}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setExpandedSnapshotKey(expanded ? null : key)}
                          >
                            {expanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                بستن جزئیات
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                اسنپ شات وضعیت قبل
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            isLoading={restoring}
                            onClick={() =>
                              void handleRestoreTargets([
                                { entityType: item.entityType, entityId: item.entityId },
                              ])
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            بازگرداندن
                          </Button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-[#050C17]">
                          <p className="mb-1.5 font-semibold text-slate-700 dark:text-slate-200">
                            وضعیت ذخیره شده پیش از انتقال به سطل بازیافت:
                          </p>
                          <pre
                            dir="ltr"
                            className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-slate-700 dark:text-slate-300"
                          >
                            {JSON.stringify(item.previousStateSnapshot ?? {}, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AdminSection>

        {/* Drawer 3: Permanent Purge */}
        <AdminSection
          title="۳. پاک کردن دائمی (حذف کامل غیرقابل بازگشت)"
          description="حذف قطعی از دیتابیس و پاک سازی فایل های اختصاصی پس از بررسی وابستگی ها و تایید دو مرحله ای."
          icon={<ShieldAlert className="h-4 w-4" />}
          badge={
            <Badge variant={canPermanentPurge ? 'danger' : 'neutral'}>
              {canPermanentPurge ? 'دسترسی مجاز' : 'نیازمند دسترسی ویژه'}
            </Badge>
          }
          persistKey="data_purge_permanent"
          variant="cream"
        >
          {!canPermanentPurge ? (
            <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/20 dark:text-amber-200">
              <Lock className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-bold">مجوز پاک کردن دائمی اطلاعات برای حساب شما فعال نیست</p>
                <p>
                  انتقال به سطل بازیافت و بازیابی داده ها برای شما فعال است، اما حذف قطعی نیازمند مجوز مستقل
                  «پاک کردن دائمی اطلاعات» از سوی مدیر اصلی می باشد.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-[#081222] dark:text-slate-200">
                <span>
                  فقط مواردی که در سطل بازیافت قرار دارند و وابستگی مسدودکننده ندارند قابل پاک کردن دائمی هستند. تاریخچه کدهای املاک هرگز پاک نمی شود.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={analyzingDeps}
                  disabled={recycleBin.length === 0}
                  onClick={() => void handleAnalyzeDependencies()}
                >
                  <FileWarning className="h-3.5 w-3.5" />
                  تحلیل مجدد وابستگی ها
                </Button>
              </div>

              {recycleBin.length === 0 ? (
                <EmptyState
                  title="موردی در سطل بازیافت برای حذف دائمی وجود ندارد"
                  description="ابتدا داده های مورد نظر را از بخش ۱ به سطل بازیافت منتقل کنید."
                />
              ) : (
                <div className="space-y-2.5">
                  {recycleBin.map((item) => {
                    const key = makeTargetKey(item.entityType, item.entityId);
                    const analyzed = depMap[key];
                    const blocking =
                      analyzed?.blockingDependencies ??
                      item.dependencyAnalysis?.blockingDependencies ??
                      [];
                    const warnings =
                      analyzed?.warnings ?? item.dependencyAnalysis?.warnings ?? [];
                    const filesWarning = warnings.find(
                      (w) => w.code === 'PHYSICAL_MEDIA_PURGE' || w.code === 'DISK_FILE_DELETE'
                    );
                    const filesCount = filesWarning?.count ?? 0;
                    const isBlocked = blocking.length > 0;
                    const isSelected = selectedPermKeys.includes(key);

                    return (
                      <div
                        key={`perm-${key}`}
                        className={`rounded-xl border p-3.5 ${
                          isBlocked
                            ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/10'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#081222]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <input
                              type="checkbox"
                              aria-label={`انتخاب برای حذف دائمی ${item.label}`}
                              disabled={isBlocked}
                              checked={isSelected}
                              onChange={() =>
                                setSelectedPermKeys((prev) =>
                                  prev.includes(key)
                                    ? prev.filter((k) => k !== key)
                                    : [...prev, key]
                                )
                              }
                              className="mt-1 h-4 w-4 rounded accent-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={isBlocked ? 'danger' : 'neutral'}>
                                  {entityTypeLabel(item.entityType)}
                                </Badge>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.label}
                                </span>
                                {filesCount > 0 && (
                                  <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                    · {formatNumberFa(filesCount)} فایل فیزیکی اختصاصی
                                  </span>
                                )}
                              </div>

                              {blocking.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  {blocking.map((b, idx) => (
                                    <p
                                      key={`${b.code}-${idx}`}
                                      className="text-xs font-semibold text-rose-700 dark:text-rose-300"
                                    >
                                      مانع مسدودکننده: {b.title}
                                    </p>
                                  ))}
                                </div>
                              )}

                              {warnings.length > 0 && (
                                <div className="mt-1.5 space-y-1">
                                  {warnings.map((w, idx) => (
                                    <p
                                      key={`${w.code}-${idx}`}
                                      className="text-xs text-amber-700 dark:text-amber-300"
                                    >
                                      هشدار: {w.title}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <Badge variant={isBlocked ? 'danger' : 'success'}>
                            {isBlocked ? 'دارای وابستگی مسدودکننده' : 'آماده حذف دائمی'}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Inline Secondary Confirmation Panel */}
              {selectedPermanentItems.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-rose-300 bg-rose-50/70 p-4 dark:border-rose-800/70 dark:bg-rose-950/25">
                  <div className="flex items-start gap-2.5 text-rose-900 dark:text-rose-200">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-bold">
                        تایید دو مرحله ای پاک کردن دائمی ({formatNumberFa(selectedPermanentItems.length)} مورد)
                      </p>
                      <p>
                        پس از تایید نهایی، اطلاعات انتخاب شده به همراه فایل های رسانه اختصاصی متصل برای همیشه از سرور حذف شده و قابل بازیابی نخواهند بود. تاریخچه کدهای املاک ثبت شده دست نخورده باقی می ماند.
                      </p>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={permAckChecked}
                      onChange={(e) => setPermAckChecked(e.target.checked)}
                      className="h-4 w-4 rounded accent-rose-600"
                    />
                    متوجه غیرقابل بازگشت بودن این عملیات هستم
                  </label>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        برای تایید عبارت «حذف دائمی» را تایپ کنید:
                      </label>
                      <Input
                        value={permPhrase}
                        onChange={(e) => setPermPhrase(e.target.value)}
                        placeholder="حذف دائمی"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        دلیل ممیزی عملیات (اختیاری):
                      </label>
                      <Input
                        value={permReason}
                        onChange={(e) => setPermReason(e.target.value)}
                        placeholder="مثال: پاک سازی فایل های تستی منقضی شده"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={permDeleting}
                      onClick={() => {
                        setSelectedPermKeys([]);
                        setPermAckChecked(false);
                        setPermPhrase('');
                      }}
                    >
                      انصراف
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      isLoading={permDeleting}
                      disabled={
                        !permAckChecked ||
                        !isPhraseValid ||
                        hasAnySelectedBlocking ||
                        selectedPermanentItems.length === 0
                      }
                      onClick={() => void handlePermanentDeleteExecute()}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      تایید نهایی پاک کردن دائمی
                    </Button>
                  </div>
                </div>
              )}

              {permOutcome && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-700 dark:bg-[#081222]">
                  <p className="font-bold text-slate-900 dark:text-slate-100">
                    نتیجه آخرین عملیات حذف دائمی: {formatNumberFa(permOutcome.deletedCount)} مورد حذف شد
                  </p>
                  {permOutcome.removedFiles.length > 0 && (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      فایل های پاک شده از دیسک ({formatNumberFa(permOutcome.removedFiles.length)}):{' '}
                      <span dir="ltr" className="font-mono">
                        {permOutcome.removedFiles.join(', ')}
                      </span>
                    </p>
                  )}
                  {permOutcome.blocked.length > 0 && (
                    <p className="mt-1 text-rose-700 dark:text-rose-300">
                      موارد مسدودشده: {permOutcome.blocked.map((b) => b.detail).join(' | ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </AdminSection>

        {/* Drawer 4: Audit Logs */}
        <AdminSection
          title="۴. گزارش ممیزی پاک سازی اطلاعات"
          description="ثبت غیرقابل ویرایش تمامی عملیات انتقال به سطل بازیافت، بازیابی و حذف دائمی به همراه عامل و زمان دقیق."
          icon={<History className="h-4 w-4" />}
          badge={
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              {formatNumberFa(auditLogs.length)} رویداد
            </span>
          }
          persistKey="data_purge_audit_logs"
          variant="slate"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-4">
                <Select
                  aria-label="فیلتر نوع موجودیت گزارش ممیزی"
                  value={logEntityType}
                  onChange={(e) =>
                    setLogEntityType(e.target.value as DataPurgeEntityType | 'all')
                  }
                >
                  {ENTITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="md:col-span-4">
                <Select
                  aria-label="فیلتر نوع عملیات گزارش ممیزی"
                  value={logActionType}
                  onChange={(e) => setLogActionType(e.target.value)}
                >
                  {ACTION_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="md:col-span-4">
                <Input
                  value={logActor}
                  onChange={(e) => setLogActor(e.target.value)}
                  placeholder="جستجو بر اساس عامل عملیات..."
                />
              </div>
            </div>

            {logsLoading && <TableSkeleton rows={5} />}
            {!logsLoading && logsError && (
              <ErrorState description={logsError} onRetry={loadAuditLogs} />
            )}
            {!logsLoading && !logsError && auditLogs.length === 0 && (
              <EmptyState
                title="گزارشی برای نمایش وجود ندارد"
                description="پس از انجام عملیات حذف نرم، بازیابی یا حذف دائمی، گزارش ممیزی در این جدول ثبت می شود."
              />
            )}
            {!logsLoading && !logsError && auditLogs.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#081222]">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-3 font-medium">زمان</th>
                      <th className="px-3 py-3 font-medium">عملیات</th>
                      <th className="px-3 py-3 font-medium">موجودیت</th>
                      <th className="px-3 py-3 font-medium">عامل</th>
                      <th className="px-3 py-3 font-medium">وضعیت</th>
                      <th className="px-3 py-3 font-medium">جزئیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => {
                      const isExpanded = expandedLogId === log.id;
                      return (
                        <React.Fragment key={log.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                            <td className="px-3 py-3 whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-300">
                              {formatDateTimeFa(log.createdAt)}
                            </td>
                            <td className="px-3 py-3">
                              <Badge variant={actionBadgeVariant(log.actionType)}>
                                {actionLabel(log.actionType)}
                              </Badge>
                            </td>
                            <td className="px-3 py-3">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {log.entityLabel || log.entityId}
                              </span>
                              <span className="mr-1.5 text-slate-500">
                                ({entityTypeLabel(log.entityType as DataPurgeEntityType)})
                              </span>
                            </td>
                            <td className="px-3 py-3 text-slate-700 dark:text-slate-200">
                              {log.actorLabel || log.actorUsername}
                            </td>
                            <td className="px-3 py-3">
                              <Badge variant={statusBadgeVariant(log.status)}>
                                {statusText(log.status)}
                              </Badge>
                            </td>
                            <td className="px-3 py-3">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                                className="h-7 px-2 text-[11px]"
                              >
                                {isExpanded ? 'بستن' : 'مشاهده'}
                              </Button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/80 dark:bg-[#050C17]">
                              <td colSpan={6} className="px-4 py-3 text-xs">
                                <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                                  {log.reason && (
                                    <p>
                                      <strong>دلیل ثبت شده:</strong> {log.reason}
                                    </p>
                                  )}
                                  {log.errorMessage && (
                                    <p className="text-rose-700 dark:text-rose-300">
                                      <strong>پیام خطا / مسدودسازی:</strong> {log.errorMessage}
                                    </p>
                                  )}
                                  {log.removedFiles && log.removedFiles.length > 0 && (
                                    <p>
                                      <strong>فایل های پاک شده:</strong>{' '}
                                      <span dir="ltr" className="font-mono">
                                        {log.removedFiles.join(', ')}
                                      </span>
                                    </p>
                                  )}
                                  <div className="grid grid-cols-1 gap-2 pt-1 md:grid-cols-2">
                                    <div>
                                      <p className="mb-1 font-semibold">اسنپ شات قبل:</p>
                                      <pre
                                        dir="ltr"
                                        className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-white p-2 font-mono text-[10px] dark:border-slate-800 dark:bg-[#0B172A]"
                                      >
                                        {JSON.stringify(log.beforeSnapshot ?? {}, null, 2)}
                                      </pre>
                                    </div>
                                    <div>
                                      <p className="mb-1 font-semibold">اسنپ شات بعد:</p>
                                      <pre
                                        dir="ltr"
                                        className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-white p-2 font-mono text-[10px] dark:border-slate-800 dark:bg-[#0B172A]"
                                      >
                                        {JSON.stringify(log.afterSnapshot ?? {}, null, 2)}
                                      </pre>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AdminSection>
      </div>
    </AdminLayout>
  );
}
