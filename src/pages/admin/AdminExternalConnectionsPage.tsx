import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import {
  extractProxiesFromText,
  recomputeParsedCandidates,
  type ParsedProxyCandidate,
} from '../../lib/proxyLinkParser';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  ExternalConnectionsOverview,
  TelegramProxyEndpoint,
  TelegramProxyProbeResult,
  TelegramProxyProtocol,
} from '../../types/kashaneh';

const PROTOCOL_LABELS: Record<string, string> = {
  socks5h: 'SOCKS5h (با DNS از پروکسی)',
  socks5: 'SOCKS5',
  https: 'HTTPS Proxy',
  http: 'HTTP Proxy',
  mtproto: 'MTProto',
};

const DEFAULT_PORT_BY_PROTOCOL: Record<TelegramProxyProtocol, number> = {
  socks5h: 1080,
  socks5: 1080,
  https: 443,
  http: 8080,
  mtproto: 443,
};

function healthBadge(status: string): {
  label: string;
  variant: 'success' | 'danger' | 'warning' | 'neutral';
} {
  switch (status) {
    case 'healthy':
      return { label: 'سالم و متصل', variant: 'success' };
    case 'unhealthy':
      return { label: 'ناموفق / قطع', variant: 'danger' };
    case 'disabled':
      return { label: 'غیرفعال', variant: 'neutral' };
    default:
      return { label: 'بررسی نشده', variant: 'warning' };
  }
}

function effectiveModeBadge(mode: string): {
  label: string;
  variant: 'success' | 'gold' | 'warning' | 'neutral';
} {
  switch (mode) {
    case 'proxy':
      return { label: 'عبور از پروکسی فعال', variant: 'success' };
    case 'env_proxy':
      return { label: 'پروکسی متغیر محیطی سرور', variant: 'gold' };
    case 'proxy_unassigned':
      return { label: 'پروکسی فعال (نیازمند پروکسی سالم)', variant: 'warning' };
    default:
      return { label: 'اتصال مستقیم (بدون پروکسی)', variant: 'neutral' };
  }
}

function serviceCategoryLabel(category: string): string {
  switch (category) {
    case 'messaging':
      return 'پیام رسان اصلی';
    case 'other_messengers':
      return 'سایر پیام رسان ها';
    case 'maps':
      return 'سرویس نقشه و مکان یابی';
    case 'ai_providers':
      return 'ارائه دهندگان هوش مصنوعی';
    default:
      return 'سایر API های خارجی';
  }
}

interface ProxyFormState {
  id?: string;
  name: string;
  protocol: TelegramProxyProtocol;
  host: string;
  port: string;
  username: string;
  password: string;
  secret: string;
  hasExistingSecret?: boolean;
  clearCredentials: boolean;
  priority: string;
  isEnabled: boolean;
  isDefault: boolean;
  activateAfterTest: boolean;
}

const EMPTY_FORM: ProxyFormState = {
  name: '',
  protocol: 'socks5h',
  host: '',
  port: '1080',
  username: '',
  password: '',
  secret: '',
  hasExistingSecret: false,
  clearCredentials: false,
  priority: '10',
  isEnabled: true,
  isDefault: false,
  activateAfterTest: false,
};

export function AdminExternalConnectionsPage() {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<ExternalConnectionsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [policySaving, setPolicySaving] = useState(false);
  const [healthCheckingAll, setHealthCheckingAll] = useState(false);
  const [testingProxyId, setTestingProxyId] = useState<string | null>(null);
  const [activatingProxyId, setActivatingProxyId] = useState<string | null>(null);
  const [togglingProxyId, setTogglingProxyId] = useState<string | null>(null);

  // Editable policy inputs synced with overview
  const [maxFailoverAttempts, setMaxFailoverAttempts] = useState('2');
  const [cooldownSeconds, setCooldownSeconds] = useState('90');

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProxyFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [draftTesting, setDraftTesting] = useState(false);
  const [draftTestResult, setDraftTestResult] = useState<TelegramProxyProbeResult | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  // Clipboard & Bulk Import modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importRawText, setImportRawText] = useState('');
  const [importCandidates, setImportCandidates] = useState<ParsedProxyCandidate[]>([]);
  const [importNotice, setImportNotice] = useState<{
    type: 'info' | 'warning' | 'success';
    message: string;
  } | null>(null);
  const [importSaving, setImportSaving] = useState(false);
  const [revealedSecretIds, setRevealedSecretIds] = useState<Record<string, boolean>>({});

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<TelegramProxyEndpoint | null>(null);
  const [deleting, setDeleting] = useState(false);

  const applyOverview = (data: ExternalConnectionsOverview) => {
    setOverview(data);
    setMaxFailoverAttempts(String(data.telegramConfig.maxFailoverAttempts));
    setCooldownSeconds(String(data.telegramConfig.cooldownSeconds));
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await kashanehApi.getExternalConnections();
      applyOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات ارتباطات خارجی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleToggleConfigFlag = async (patch: {
    proxyEnabled?: boolean;
    autoFailoverEnabled?: boolean;
    fallbackToDirect?: boolean;
  }) => {
    setPolicySaving(true);
    try {
      const next = await kashanehApi.updateTelegramProxyConfig(patch);
      applyOverview(next);
      showToast('سیاست مسیریابی بروزرسانی شد', 'تنظیمات بدون نیاز به ری استارت اعمال شد.', 'success');
    } catch (err) {
      showToast(
        'امکان تغییر وضعیت وجود ندارد',
        err instanceof Error ? err.message : 'خطا در بروزرسانی سیاست مسیریابی پروکسی.',
        'error'
      );
    } finally {
      setPolicySaving(false);
    }
  };

  const handleSaveNumericPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const attempts = Math.max(1, Math.min(5, Number(maxFailoverAttempts) || 2));
    const cooldown = Math.max(15, Math.min(300, Number(cooldownSeconds) || 90));
    setPolicySaving(true);
    try {
      const next = await kashanehApi.updateTelegramProxyConfig({
        maxFailoverAttempts: attempts,
        cooldownSeconds: cooldown,
      });
      applyOverview(next);
      showToast('پارامترهای Failover ذخیره شد', 'حداکثر تلاش و زمان قرنطینه موقت ثبت شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'امکان ذخیره تنظیمات وجود ندارد.',
        'error'
      );
    } finally {
      setPolicySaving(false);
    }
  };

  const handleHealthCheckAll = async () => {
    setHealthCheckingAll(true);
    try {
      const res = await kashanehApi.runTelegramProxiesHealthCheck();
      applyOverview(res.overview);
      const checkedCount = Number(res.summary.checked ?? 0);
      const healthyCount = Number(res.summary.healthy ?? 0);
      const switched = Boolean(res.summary.failover_triggered);
      showToast(
        'بررسی سلامت پروکسی ها انجام شد',
        `از ${toPersianDigits(checkedCount)} پروکسی فعال، ${toPersianDigits(healthyCount)} مورد سالم بود${
          switched ? ' و تغییر مسیر خودکار انجام شد.' : '.'
        }`,
        healthyCount > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast(
        'خطا در بررسی سلامت',
        err instanceof Error ? err.message : 'بررسی سلامت پروکسی ها ناموفق بود.',
        'error'
      );
    } finally {
      setHealthCheckingAll(false);
    }
  };

  const handleTestSaved = async (proxy: TelegramProxyEndpoint) => {
    setTestingProxyId(proxy.id);
    try {
      const res = await kashanehApi.testSavedTelegramProxy(proxy.id);
      applyOverview(res.overview);
      if (res.testResult.ok) {
        const latencyLabel =
          res.testResult.latencyMs !== null ? `${toPersianDigits(res.testResult.latencyMs)} میلی ثانیه` : '';
        showToast(
          `اتصال پروکسی «${proxy.name}» موفق بود`,
          `${latencyLabel}${res.testResult.botUsername ? ` | ربات: @${res.testResult.botUsername}` : ''}`,
          'success'
        );
      } else {
        showToast(
          `تست پروکسی «${proxy.name}» ناموفق بود`,
          res.testResult.error || 'پروکسی به Telegram API متصل نشد.',
          'error'
        );
      }
    } catch (err) {
      showToast(
        'خطا در تست اتصال',
        err instanceof Error ? err.message : 'امکان تست اتصال پروکسی وجود ندارد.',
        'error'
      );
    } finally {
      setTestingProxyId(null);
    }
  };

  const handleActivate = async (proxy: TelegramProxyEndpoint) => {
    setActivatingProxyId(proxy.id);
    try {
      const res = await kashanehApi.activateTelegramProxy(proxy.id, true);
      applyOverview(res.overview);
      showToast(
        `پروکسی «${proxy.name}» فعال شد`,
        'تست زنده اتصال تایید و تمام ترافیک تلگرام به این مسیر منتقل شد.',
        'success'
      );
    } catch (err) {
      await loadData();
      showToast(
        'فعال سازی متوقف شد',
        err instanceof Error
          ? err.message
          : 'تست زنده پروکسی موفق نبود و پروکسی فعال قبلی بدون تغییر باقی ماند.',
        'error'
      );
    } finally {
      setActivatingProxyId(null);
    }
  };

  const handleToggleEnabled = async (proxy: TelegramProxyEndpoint) => {
    setTogglingProxyId(proxy.id);
    try {
      const res = await kashanehApi.updateTelegramProxy(proxy.id, {
        isEnabled: !proxy.isEnabled,
      });
      applyOverview(res.overview);
      showToast(
        proxy.isEnabled ? 'پروکسی غیرفعال شد' : 'پروکسی فعال شد',
        proxy.name,
        'info'
      );
    } catch (err) {
      showToast(
        'خطا در تغییر وضعیت پروکسی',
        err instanceof Error ? err.message : 'امکان تغییر وضعیت وجود ندارد.',
        'error'
      );
    } finally {
      setTogglingProxyId(null);
    }
  };

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setShowSecret(false);
    setDraftTestResult(null);
    setModalOpen(true);
  };

  const openEditModal = (proxy: TelegramProxyEndpoint) => {
    const proto = (
      ['socks5h', 'socks5', 'http', 'https', 'mtproto'].includes(proxy.protocol)
        ? proxy.protocol
        : 'socks5h'
    ) as TelegramProxyProtocol;
    setForm({
      id: proxy.id,
      name: proxy.name,
      protocol: proto,
      host: proxy.host,
      port: String(proxy.port),
      username: '',
      password: '',
      secret: '',
      hasExistingSecret: Boolean(proxy.hasSecret),
      clearCredentials: false,
      priority: String(proxy.priority),
      isEnabled: proto === 'mtproto' ? false : proxy.isEnabled,
      isDefault: proto === 'mtproto' ? false : proxy.isDefault,
      activateAfterTest: false,
    });
    setShowPassword(false);
    setShowSecret(false);
    setDraftTestResult(null);
    setModalOpen(true);
  };

  const handleProtocolChange = (nextProto: TelegramProxyProtocol) => {
    setForm((prev) => {
      const shouldUpdatePort =
        !prev.id &&
        (prev.port === String(DEFAULT_PORT_BY_PROTOCOL[prev.protocol]) || !prev.port.trim());
      return {
        ...prev,
        protocol: nextProto,
        port: shouldUpdatePort ? String(DEFAULT_PORT_BY_PROTOCOL[nextProto]) : prev.port,
        isEnabled: nextProto === 'mtproto' ? false : prev.isEnabled,
        isDefault: nextProto === 'mtproto' ? false : prev.isDefault,
        activateAfterTest: nextProto === 'mtproto' ? false : prev.activateAfterTest,
      };
    });
    setDraftTestResult(null);
  };

  const runTextExtraction = (rawText: string, sourceLabel: 'clipboard' | 'manual') => {
    const existingList = overview?.telegramProxies ?? [];
    const trimmed = rawText.trim();
    setImportRawText(rawText);
    setRevealedSecretIds({});

    if (!trimmed) {
      setImportCandidates([]);
      setImportNotice({
        type: 'warning',
        message:
          sourceLabel === 'clipboard'
            ? 'کلیپ بورد خالی است. لینک ها یا مشخصات پروکسی را در کادر زیر وارد یا Paste کنید و دکمه تحلیل را بزنید.'
            : 'متنی برای تحلیل وارد نشده است.',
      });
      return;
    }

    const result = extractProxiesFromText(trimmed, existingList);
    setImportCandidates(result.candidates);

    if (result.candidates.length === 0) {
      setImportNotice({
        type: 'warning',
        message:
          'هیچ لینک یا مشخصات پروکسی معتبری در متن یافت نشد. فرمت های tg://proxy، t.me/proxy، socks5://، http://، https:// و متن استاندارد پشتیبانی می شوند.',
      });
      if (sourceLabel === 'clipboard') {
        showToast(
          'لینک پروکسی معتبری در کلیپ بورد یافت نشد',
          'می توانید متن یا لینک ها را به صورت دستی در کادر باز شده وارد کنید.',
          'info'
        );
      }
      return;
    }

    const readyCount = result.candidates.filter((c) => c.selected).length;
    const mtprotoCount = result.candidates.filter((c) => c.protocol === 'mtproto').length;
    const dupCount = result.candidates.filter((c) => Boolean(c.duplicateReason)).length;
    const msgParts = [
      `${toPersianDigits(result.candidates.length)} پروکسی شناسایی شد`,
      readyCount > 0 ? `${toPersianDigits(readyCount)} مورد آماده ذخیره` : 'مورد آماده جدیدی نیست',
      mtprotoCount > 0 ? `${toPersianDigits(mtprotoCount)} مورد MTProto (پشتیبانی نشده برای Bot API)` : '',
      dupCount > 0 ? `${toPersianDigits(dupCount)} مورد تکراری` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    setImportNotice({
      type: readyCount > 0 ? 'success' : 'info',
      message: msgParts,
    });

    if (sourceLabel === 'clipboard') {
      showToast(
        'اطلاعات پروکسی از کلیپ بورد استخراج شد',
        msgParts,
        readyCount > 0 ? 'success' : 'info'
      );
    }
  };

  const handleOpenClipboardImport = async (readClipboardImmediately = true) => {
    setImportModalOpen(true);
    setImportNotice(null);

    if (!readClipboardImmediately) return;

    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      setImportNotice({
        type: 'info',
        message:
          'مرورگر دسترسی مستقیم به کلیپ بورد را محدود کرده است. متن یا لینک پروکسی را در کادر زیر Paste کنید و «تحلیل و استخراج» را بزنید.',
      });
      return;
    }

    try {
      const clipText = await navigator.clipboard.readText();
      runTextExtraction(clipText, 'clipboard');
    } catch {
      setImportNotice({
        type: 'warning',
        message:
          'اجازه خواندن خودکار کلیپ بورد داده نشد. لطفا با Ctrl+V متن را در کادر زیر جایگذاری کرده و دکمه «تحلیل و استخراج» را بزنید.',
      });
      showToast(
        'نیاز به جایگذاری دستی',
        'مرورگر دسترسی کلیپ بورد را مسدود کرد؛ متن را در پنجره باز شده Paste کنید.',
        'info'
      );
    }
  };

  const handleQuickFillSingleFromClipboard = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      showToast(
        'دسترسی کلیپ بورد مسدود است',
        'از پنجره «افزودن از کلیپ بورد» برای Paste دستی استفاده کنید.',
        'info'
      );
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        showToast('کلیپ بورد خالی است', 'ابتدا یک لینک یا مشخصات پروکسی را کپی کنید.', 'info');
        return;
      }
      const res = extractProxiesFromText(clipText, overview?.telegramProxies ?? []);
      if (res.candidates.length === 0) {
        showToast(
          'لینک پروکسی معتبری یافت نشد',
          'لینک کپی شده با فرمت های پشتیبانی شده مطابقت ندارد.',
          'error'
        );
        return;
      }
      if (res.candidates.length > 1) {
        setModalOpen(false);
        setImportModalOpen(true);
        runTextExtraction(clipText, 'clipboard');
        return;
      }
      const first = res.candidates[0];
      setForm((prev) => ({
        ...prev,
        name: prev.name.trim() ? prev.name : first.name,
        protocol: first.protocol,
        host: first.host,
        port: first.port,
        username: first.protocol === 'mtproto' ? '' : first.username,
        password: first.protocol === 'mtproto' ? '' : first.password,
        secret: first.protocol === 'mtproto' ? first.secret : '',
        isEnabled: first.protocol === 'mtproto' ? false : prev.isEnabled,
        isDefault: first.protocol === 'mtproto' ? false : prev.isDefault,
        activateAfterTest: first.protocol === 'mtproto' ? false : prev.activateAfterTest,
      }));
      setDraftTestResult(null);
      showToast(
        'اطلاعات پروکسی از کلیپ بورد پر شد',
        first.protocol === 'mtproto'
          ? 'پروتکل MTProto تشخیص داده شد (پشتیبانی نشده برای Bot API؛ صرفا برای ذخیره در لیست).'
          : `${first.detectedFormatLabel} استخراج شد.`,
        first.protocol === 'mtproto' ? 'info' : 'success'
      );
    } catch {
      showToast(
        'عدم دسترسی به کلیپ بورد',
        'مرورگر اجازه خواندن خودکار نداد. از پنجره واردسازی متنی استفاده کنید.',
        'info'
      );
    }
  };

  const updateCandidateRow = (
    tempId: string,
    patch: Partial<ParsedProxyCandidate>
  ) => {
    setImportCandidates((prev) => {
      const updated = prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const merged = { ...row, ...patch };
        if (patch.protocol && patch.protocol !== row.protocol) {
          if (patch.protocol === 'mtproto') {
            merged.username = '';
            merged.password = '';
          } else {
            merged.secret = '';
          }
        }
        return merged;
      });
      return recomputeParsedCandidates(updated, overview?.telegramProxies ?? []);
    });
  };

  const removeCandidateRow = (tempId: string) => {
    setImportCandidates((prev) =>
      recomputeParsedCandidates(
        prev.filter((row) => row.tempId !== tempId),
        overview?.telegramProxies ?? []
      )
    );
  };

  const handleToggleSelectAllValid = (selectAll: boolean) => {
    setImportCandidates((prev) =>
      prev.map((row) => ({
        ...row,
        selected: selectAll ? !row.validationError && !row.duplicateReason : false,
      }))
    );
  };

  const handleBatchSaveCandidates = async () => {
    const selectedItems = importCandidates.filter(
      (c) => c.selected && !c.validationError && !c.duplicateReason
    );
    if (selectedItems.length === 0) {
      showToast(
        'موردی برای ذخیره انتخاب نشده است',
        'حداقل یک پروکسی معتبر و غیرتکراری را انتخاب کنید.',
        'error'
      );
      return;
    }

    setImportSaving(true);
    let latestOverview: ExternalConnectionsOverview | null = null;
    let savedCount = 0;
    let mtprotoSaved = 0;
    const failedItems: { name: string; reason: string }[] = [];
    const savedIds = new Set<string>();

    for (const item of selectedItems) {
      try {
        const isMtproto = item.protocol === 'mtproto';
        const res = await kashanehApi.createTelegramProxy({
          name: item.name.trim() || `${item.protocol.toUpperCase()} - ${item.host}:${item.port}`,
          protocol: item.protocol,
          host: item.host.trim(),
          port: Number(item.port),
          username: isMtproto ? '' : item.username.trim(),
          password: isMtproto ? '' : item.password,
          secret: isMtproto ? item.secret.trim() : '',
          priority: Math.max(1, Math.min(999, Number(item.priority) || 10)),
          isEnabled: isMtproto ? false : true,
          isDefault: false,
          activateAfterTest: false,
        });
        latestOverview = res.overview;
        savedCount += 1;
        if (isMtproto) mtprotoSaved += 1;
        savedIds.add(item.tempId);
      } catch (err) {
        failedItems.push({
          name: item.name,
          reason: err instanceof Error ? err.message : 'خطا در ثبت سرور پروکسی',
        });
      }
    }

    if (latestOverview) {
      applyOverview(latestOverview);
    } else {
      await loadData();
    }

    setImportSaving(false);

    if (failedItems.length === 0) {
      showToast(
        `${toPersianDigits(savedCount)} پروکسی با موفقیت ذخیره شد`,
        mtprotoSaved > 0
          ? `${toPersianDigits(mtprotoSaved)} مورد MTProto بدون فعال سازی در Bot API ذخیره گردید.`
          : 'همه پروکسی های انتخاب شده به فهرست اضافه شدند.',
        'success'
      );
      setImportModalOpen(false);
      setImportRawText('');
      setImportCandidates([]);
      setImportNotice(null);
    } else {
      setImportCandidates((prev) =>
        recomputeParsedCandidates(
          prev.filter((c) => !savedIds.has(c.tempId)),
          latestOverview?.telegramProxies ?? overview?.telegramProxies ?? []
        )
      );
      setImportNotice({
        type: 'warning',
        message: `${toPersianDigits(savedCount)} مورد ذخیره شد و ${toPersianDigits(
          failedItems.length
        )} مورد با خطا مواجه شد: ${failedItems[0].name} (${failedItems[0].reason})`,
      });
      showToast(
        'ذخیره گروهی به صورت ناقص انجام شد',
        `${toPersianDigits(savedCount)} موفق، ${toPersianDigits(failedItems.length)} ناموفق`,
        'error'
      );
    }
  };

  const handleDraftTest = async () => {
    if (form.protocol === 'mtproto') {
      showToast(
        'پشتیبانی نشده برای Bot API',
        'تست اتصال Bot API برای پروتکل MTProto قابل انجام نیست و این پروتکل فقط برای نگهداری کلاینت ذخیره می شود.',
        'info'
      );
      return;
    }
    setDraftTesting(true);
    setDraftTestResult(null);
    try {
      const portNum = Number(form.port);
      const res = await kashanehApi.testDraftTelegramProxy({
        proxyId: form.id,
        protocol: form.protocol,
        host: form.host.trim(),
        port: Number.isFinite(portNum) ? portNum : 0,
        username: form.clearCredentials ? '' : form.username.trim(),
        password: form.clearCredentials ? '' : form.password,
      });
      setDraftTestResult(res);
      if (res.ok) {
        showToast('تست اتصال موفق بود', 'امکان ذخیره و فعال سازی این پروکسی وجود دارد.', 'success');
      } else {
        showToast('تست اتصال ناموفق بود', res.error || 'خطا در برقراری ارتباط از طریق پروکسی.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در تست پیش نویس پروکسی.';
      setDraftTestResult({
        ok: false,
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        error: msg,
      });
      showToast('خطا در تست اتصال', msg, 'error');
    } finally {
      setDraftTesting(false);
    }
  };

  const handleSaveProxyForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const isMtproto = form.protocol === 'mtproto';
    const portNum = Number(form.port);
    const priorityNum = Math.max(1, Math.min(999, Number(form.priority) || 10));

    if (isMtproto && !form.id && !form.secret.trim()) {
      showToast(
        'کلید Secret الزامی است',
        'برای ذخیره پروکسی MTProto لطفا کلید Secret آن را وارد کنید.',
        'error'
      );
      return;
    }

    setFormSaving(true);
    try {
      if (form.id) {
        const res = await kashanehApi.updateTelegramProxy(form.id, {
          name: form.name.trim(),
          protocol: form.protocol,
          host: form.host.trim(),
          port: portNum,
          username: isMtproto
            ? ''
            : form.clearCredentials
            ? ''
            : form.username.trim()
            ? form.username.trim()
            : undefined,
          password: isMtproto ? undefined : form.password ? form.password : undefined,
          secret: isMtproto && form.secret.trim() ? form.secret.trim() : undefined,
          clearCredentials: isMtproto ? false : form.clearCredentials,
          priority: priorityNum,
          isEnabled: isMtproto ? false : form.isEnabled,
          isDefault: isMtproto ? false : form.isDefault,
        });
        applyOverview(res.overview);
        showToast('پروکسی ویرایش شد', `${res.proxy.name} بروزرسانی گردید.`, 'success');
      } else {
        const res = await kashanehApi.createTelegramProxy({
          name: form.name.trim(),
          protocol: form.protocol,
          host: form.host.trim(),
          port: portNum,
          username: isMtproto ? '' : form.username.trim(),
          password: isMtproto ? '' : form.password,
          secret: isMtproto ? form.secret.trim() : '',
          priority: priorityNum,
          isEnabled: isMtproto ? false : form.isEnabled,
          isDefault: isMtproto ? false : form.isDefault,
          activateAfterTest: isMtproto ? false : form.activateAfterTest,
        });
        applyOverview(res.overview);
        showToast(
          isMtproto
            ? 'پروکسی MTProto برای نگهداری ذخیره شد'
            : form.activateAfterTest
            ? 'پروکسی ثبت، تست و فعال شد'
            : 'پروکسی جدید ثبت شد',
          isMtproto
            ? `${res.proxy.name} با وضعیت «پشتیبانی نشده برای Bot API» ثبت گردید.`
            : res.proxy.name,
          isMtproto ? 'info' : 'success'
        );
      }
      setModalOpen(false);
    } catch (err) {
      showToast(
        'خطا در ذخیره پروکسی',
        err instanceof Error ? err.message : 'مشخصات وارد شده معتبر نیست.',
        'error'
      );
    } finally {
      setFormSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const next = await kashanehApi.deleteTelegramProxy(deleteTarget.id);
      applyOverview(next);
      showToast('پروکسی حذف شد', `${deleteTarget.name} از فهرست حذف گردید.`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        'خطا در حذف پروکسی',
        err instanceof Error ? err.message : 'امکان حذف پروکسی وجود ندارد.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const modeInfo = effectiveModeBadge(overview?.telegramConfig.effectiveMode ?? 'direct');

  return (
    <AdminLayout
      title="مدیریت ارتباطات خارجی و پروکسی تلگرام"
      breadcrumb="تنظیمات و شبکه"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/integrations">
            <Button size="sm" variant="outline">
              <Send className="h-3.5 w-3.5" />
              تنظیمات ربات ها
            </Button>
          </Link>
          <Button size="sm" variant="outline" onClick={() => void handleOpenClipboardImport(true)}>
            <ClipboardPaste className="h-3.5 w-3.5" />
            افزودن از کلیپ بورد
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            افزودن پروکسی جدید
          </Button>
        </div>
      }
    >
      <SeoHead
        title="مدیریت ارتباطات خارجی و پروکسی تلگرام | پنل کاشانه"
        description="مدیریت مرکزی پروکسی های تلگرام، تست زنده اتصال، تغییر مسیر خودکار Failover و رجیستری سرویس های خارجی بدون نیاز به ری استارت."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadData} />}

      {!loading && !error && overview && (
        <div className="space-y-6">
          {/* Section 1: Routing Policy Header & Active Telemetry */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37]">
                    <Globe className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                      سیاست مسیریابی ترافیک Telegram Bot API
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge variant={modeInfo.variant}>{modeInfo.label}</Badge>
                      {overview.telegramConfig.activeProxyName && (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          پروکسی فعال: {overview.telegramConfig.activeProxyName}
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        | آماده جایگزینی (Standby):{' '}
                        {toPersianDigits(overview.telegramConfig.standbyEligibleCount)} مورد
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={healthCheckingAll}
                  onClick={handleHealthCheckAll}
                >
                  <Activity className="h-4 w-4" />
                  بررسی سلامت همه پروکسی ها
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handleOpenClipboardImport(true)}>
                  <ClipboardPaste className="h-4 w-4" />
                  افزودن از کلیپ بورد
                </Button>
                <Button size="sm" variant="gold" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  افزودن پروکسی
                </Button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-3.5 lg:col-span-7">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
                  <Switch
                    checked={overview.telegramConfig.proxyEnabled}
                    disabled={policySaving}
                    onChange={(val) => void handleToggleConfigFlag({ proxyEnabled: val })}
                    label="فعال سازی عبور تمام ارتباطات ربات تلگرام از پروکسی"
                  />
                  <p className="mt-1.5 pr-14 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    پیش از روشن شدن حالت پروکسی، سیستم سلامت پروکسی فعال یا آماده جایگزینی را به صورت زنده تایید می کند.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
                  <Switch
                    checked={overview.telegramConfig.autoFailoverEnabled}
                    disabled={policySaving}
                    onChange={(val) => void handleToggleConfigFlag({ autoFailoverEnabled: val })}
                    label="تغییر مسیر خودکار (Auto Failover) هنگام قطع یا کندی شدید پروکسی"
                  />
                  <p className="mt-1.5 pr-14 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    در خطاهای اتصال شبکه، پیام های غیرایدمپوتنت مثل ارسال پیام تنها پیش از انتقال بسته تکرار می شوند تا پیام تکراری ارسال نشود.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
                  <Switch
                    checked={overview.telegramConfig.fallbackToDirect}
                    disabled={policySaving}
                    onChange={(val) => void handleToggleConfigFlag({ fallbackToDirect: val })}
                    label="بازگشت اضطراری به اتصال مستقیم در صورت خرابی تمام پروکسی ها"
                  />
                </div>
              </div>

              <form
                onSubmit={handleSaveNumericPolicy}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5 dark:border-slate-800 dark:bg-[#060F1D]"
              >
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                    محدودیت و قرنطینه Failover
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      label="حداکثر تلاش جایگزین"
                      dir="ltr"
                      value={maxFailoverAttempts}
                      onChange={(e) => setMaxFailoverAttempts(e.target.value)}
                    />
                    <Input
                      type="number"
                      min={15}
                      max={300}
                      label="مدت قرنطینه (ثانیه)"
                      dir="ltr"
                      value={cooldownSeconds}
                      onChange={(e) => setCooldownSeconds(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <p>
                      آخرین بررسی سلامت:{' '}
                      {overview.telegramConfig.lastHealthCheckAt
                        ? formatDateTimeFa(overview.telegramConfig.lastHealthCheckAt)
                        : 'ثبت نشده'}
                    </p>
                    <p>
                      آخرین Failover:{' '}
                      {overview.telegramConfig.lastFailoverAt
                        ? formatDateTimeFa(overview.telegramConfig.lastFailoverAt)
                        : 'ثبت نشده'}
                    </p>
                    {overview.telegramConfig.lastErrorMessage && (
                      <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                        آخرین خطا: {overview.telegramConfig.lastErrorMessage}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  className="mt-4 w-full"
                  isLoading={policySaving}
                >
                  ذخیره سیاست مسیریابی
                </Button>
              </form>
            </div>
          </div>

          {/* Section 2: Telegram Proxy Pool */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  فهرست پروکسی های تلگرام ({formatNumberFa(overview.telegramProxies.length)})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  سوییچ زنده بین پروکسی ها تنها پس از تایید سلامت اتصال به Telegram API انجام می شود.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={loadData}>
                <RefreshCw className="h-3.5 w-3.5" />
                بروزرسانی لیست
              </Button>
            </div>

            {overview.telegramProxies.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="هیچ پروکسی تلگرامی ثبت نشده است"
                  description="برای استقرار روی سرور داخل ایران، یک پروکسی SOCKS5h، SOCKS5 یا HTTP/HTTPS اضافه و تست کنید."
                  actionLabel="افزودن اولین پروکسی"
                  onAction={openCreateModal}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                    <tr>
                      <th className="px-4 py-3">اولویت</th>
                      <th className="px-4 py-3">عنوان و وضعیت</th>
                      <th className="px-4 py-3">پروتکل</th>
                      <th className="px-4 py-3">آدرس و احراز هویت</th>
                      <th className="px-4 py-3">سلامت و تاخیر</th>
                      <th className="px-4 py-3">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.telegramProxies.map((proxy) => {
                      const isMtproto =
                        proxy.protocol === 'mtproto' || proxy.botApiSupported === false;
                      const hb = healthBadge(proxy.healthStatus);
                      return (
                        <tr
                          key={proxy.id}
                          className={
                            proxy.isActive
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/15'
                              : isMtproto
                              ? 'bg-amber-50/30 dark:bg-amber-950/10'
                              : undefined
                          }
                        >
                          <td className="px-4 py-3.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37] tabular-nums">
                            {toPersianDigits(proxy.priority)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {proxy.name}
                              </span>
                              {proxy.isActive && !isMtproto && <Badge variant="success">فعال</Badge>}
                              {proxy.isDefault && !isMtproto && <Badge variant="gold">پیش فرض</Badge>}
                              {proxy.inCooldown && !isMtproto && <Badge variant="warning">قرنطینه موقت</Badge>}
                            </div>
                            {proxy.consecutiveFailures > 0 && !isMtproto && (
                              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                خطای متوالی: {toPersianDigits(proxy.consecutiveFailures)} بار
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-col items-start gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {PROTOCOL_LABELS[proxy.protocol] ?? proxy.protocol}
                              </span>
                              {isMtproto && (
                                <Badge variant="warning">پشتیبانی نشده برای Bot API</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <code
                              dir="ltr"
                              className="block font-mono text-slate-800 dark:text-slate-200"
                            >
                              {proxy.host}:{proxy.port}
                            </code>
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <KeyRound className="h-3 w-3" />
                              {isMtproto
                                ? proxy.hasSecret
                                  ? `Secret ذخیره شده (${proxy.secretMasked || 'محرمانه'})`
                                  : 'بدون Secret'
                                : proxy.hasCredentials
                                ? `کاربر: ${proxy.usernameMasked || 'رمز ذخیره شده'}`
                                : 'بدون نام کاربری/رمز'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            {isMtproto ? (
                              <div className="space-y-1">
                                <Badge variant="warning">پشتیبانی نشده برای Bot API</Badge>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  ذخیره شده صرفا برای کلاینت سازگار (غیرقابل فعال سازی در ربات)
                                </p>
                              </div>
                            ) : (
                              <>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge variant={hb.variant}>{hb.label}</Badge>
                                  {proxy.lastLatencyMs !== null && (
                                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                                      {toPersianDigits(proxy.lastLatencyMs)} ms
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                                  {proxy.lastCheckedAt
                                    ? `آخرین تست: ${formatDateTimeFa(proxy.lastCheckedAt)}`
                                    : 'هنوز تست نشده'}
                                </p>
                                {proxy.lastErrorMessage && (
                                  <p className="mt-1 max-w-xs truncate text-[11px] text-rose-600 dark:text-rose-400">
                                    {proxy.lastErrorMessage}
                                  </p>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {!isMtproto && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  isLoading={testingProxyId === proxy.id}
                                  onClick={() => handleTestSaved(proxy)}
                                >
                                  <Wifi className="h-3.5 w-3.5" />
                                  تست اتصال
                                </Button>
                              )}

                              {!isMtproto && !proxy.isActive && proxy.isEnabled && (
                                <Button
                                  size="sm"
                                  variant="gold"
                                  isLoading={activatingProxyId === proxy.id}
                                  onClick={() => handleActivate(proxy)}
                                >
                                  <Zap className="h-3.5 w-3.5" />
                                  فعال سازی
                                </Button>
                              )}

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(proxy)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                ویرایش
                              </Button>

                              {!isMtproto && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  isLoading={togglingProxyId === proxy.id}
                                  onClick={() => handleToggleEnabled(proxy)}
                                >
                                  {proxy.isEnabled ? 'غیرفعال' : 'فعال'}
                                </Button>
                              )}

                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                                onClick={() => setDeleteTarget(proxy)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                حذف
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section 3: MTProto Honest Info & Extensible Services Registry */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Services Registry */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  رجیستری سرویس های خارجی سامانه (معماری توسعه پذیر)
                </h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                در فاز اول، مدیریت پروکسی منحصرا برای تلگرام فعال شده و سرویس های روبیکا، نشان و چت بات بدون تغییر روی مسیر مستقیم باقی می مانند.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {overview.services.map((svc) => (
                  <div
                    key={svc.serviceKey}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                          {svc.displayName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {serviceCategoryLabel(svc.category)}
                        </p>
                      </div>
                      <Badge variant={svc.isManaged ? 'success' : 'neutral'}>
                        {svc.isManaged ? 'تحت مدیریت فعال' : 'مسیر مستقیم'}
                      </Badge>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {svc.isManaged
                        ? svc.proxyEnabled
                          ? `پروکسی فعال: ${svc.activeProxyName || 'متغیر محیطی'}`
                          : 'در حال حاضر روی اتصال مستقیم تنظیم شده است.'
                        : 'بدون عبور از پروکسی تلگرام (آماده اتصال در فازهای آتی)'}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Honest MTProto & Security Notice */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-950/20">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                      {overview.mtprotoSupport.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-6 text-amber-800 dark:text-amber-300">
                      {overview.mtprotoSupport.explanation}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300">
                <div className="mb-1.5 flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>پروتکل های پشتیبانی شده و امنیت VPS</span>
                </div>
                <ul className="list-disc space-y-1 pr-4">
                  <li>
                    پروتکل های استاندارد قابل استفاده:{' '}
                    <span dir="ltr" className="font-mono font-semibold">
                      SOCKS5h, SOCKS5, HTTPS, HTTP
                    </span>
                  </li>
                  <li>
                    رمزهای عبور پروکسی پیش از ذخیره با رمزنگاری استاندارد سرور قفل می شوند و هرگز در API یا لاگ ها بازگردانده نمی شوند.
                  </li>
                  <li>
                    آدرس های داخلی شبکه، سرویس های Docker و متادیتای ابری به صورت خودکار مسدود می شوند (مگر با مجوز صریح محیطی برای تونل لوکال).
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Section 4: Recent Events */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                تاریخچه رویدادها و Failover پروکسی تلگرام
              </h2>
            </div>
            {overview.recentEvents.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500">
                هنوز رویدادی برای مدیریت پروکسی ثبت نشده است.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.recentEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col gap-1 px-6 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            ev.level === 'error'
                              ? 'danger'
                              : ev.level === 'warning'
                              ? 'warning'
                              : 'navy'
                          }
                        >
                          {ev.actorLabel}
                        </Badge>
                        <span className="font-bold text-[#0B1F3A] dark:text-white">
                          {ev.action}
                        </span>
                      </div>
                      {ev.details && (
                        <p className="text-slate-500 dark:text-slate-400">{ev.details}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      {formatDateTimeFa(ev.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Proxy Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'ویرایش تنظیمات پروکسی تلگرام' : 'افزودن پروکسی جدید برای تلگرام'}
        description="پروکسی های SOCKS5h/SOCKS5 و HTTP/HTTPS با احراز هویت رمزنگاری شده پشتیبانی می شوند."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveProxyForm} className="space-y-4">
          {!form.id && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#060F1D]">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                لینک پروکسی را کپی کرده اید؟ با یک کلیک استخراج شود.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleQuickFillSingleFromClipboard()}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  پر کردن از کلیپ بورد
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setModalOpen(false);
                    void handleOpenClipboardImport(false);
                  }}
                >
                  <Layers className="h-3.5 w-3.5" />
                  واردسازی گروهی
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="عنوان پروکسی"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="مثال: پروکسی آلمان اصلی"
            />
            <Select
              label="پروتکل اتصال"
              value={form.protocol}
              onChange={(e) => handleProtocolChange(e.target.value as TelegramProxyProtocol)}
            >
              <option value="socks5h">SOCKS5h (پیشنهادی - DNS از پروکسی)</option>
              <option value="socks5">SOCKS5</option>
              <option value="https">HTTPS Proxy</option>
              <option value="http">HTTP Proxy</option>
              <option value="mtproto">MTProto (پشتیبانی نشده برای Bot API)</option>
            </Select>
          </div>

          {form.protocol === 'mtproto' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-6 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  پروکسی MTProto مخصوص کلاینت تلگرام است و در Telegram Bot API پشتیبانی نمی شود. این
                  مورد با وضعیت «پشتیبانی نشده برای Bot API» و کلید Secret رمزنگاری شده در فهرست نگهداری
                  می شود و امکان فعال سازی برای ربات را ندارد.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="میزبان / IP سرور پروکسی"
                dir="ltr"
                required
                value={form.host}
                onChange={(e) => setForm((p) => ({ ...p, host: e.target.value }))}
                placeholder="proxy.example.net یا 185.x.x.x"
              />
            </div>
            <Input
              label="پورت"
              type="number"
              min={1}
              max={65535}
              dir="ltr"
              required
              value={form.port}
              onChange={(e) => setForm((p) => ({ ...p, port: e.target.value }))}
            />
          </div>

          {form.protocol === 'mtproto' ? (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                کلید Secret MTProto {form.id && form.hasExistingSecret ? '(اختیاری در ویرایش)' : '*'}
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  dir="ltr"
                  required={!form.id || !form.hasExistingSecret}
                  value={form.secret}
                  onChange={(e) => setForm((p) => ({ ...p, secret: e.target.value }))}
                  placeholder={
                    form.id && form.hasExistingSecret
                      ? 'در صورت خالی ماندن، Secret قبلی حفظ می شود'
                      : 'dd00000000000000000000000000000000 یا ee...'
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  className="absolute inset-y-0 left-2 flex items-center text-slate-400 hover:text-slate-700"
                  aria-label="نمایش یا مخفی کردن Secret"
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                کلید Secret پیش از ذخیره به صورت رمزنگاری شده قفل می شود و در نمایش عادی مخفی می ماند.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="نام کاربری (اختیاری)"
                dir="ltr"
                disabled={form.clearCredentials}
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                placeholder={form.id ? 'بدون تغییر در صورت خالی بودن' : 'proxy_user'}
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  رمز عبور (اختیاری)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    disabled={form.clearCredentials}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder={form.id ? 'در صورت خالی ماندن، رمز قبلی حفظ می شود' : '••••••••'}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C59B27] focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 left-2 flex items-center text-slate-400 hover:text-slate-700"
                    aria-label="نمایش یا مخفی کردن رمز عبور"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {form.id && form.protocol !== 'mtproto' && (
            <Switch
              checked={form.clearCredentials}
              onChange={(val) => setForm((p) => ({ ...p, clearCredentials: val }))}
              label="حذف نام کاربری و رمز عبور ذخیره شده قبلی"
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="اولویت (عدد کمتر = اولویت بالاتر)"
              type="number"
              min={1}
              max={999}
              dir="ltr"
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
            />
            {form.protocol !== 'mtproto' && (
              <>
                <div className="flex items-end pb-2">
                  <Switch
                    checked={form.isEnabled}
                    onChange={(val) => setForm((p) => ({ ...p, isEnabled: val }))}
                    label="پروکسی فعال باشد"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <Switch
                    checked={form.isDefault}
                    onChange={(val) => setForm((p) => ({ ...p, isDefault: val }))}
                    label="پروکسی پیش فرض"
                  />
                </div>
              </>
            )}
          </div>

          {!form.id && form.protocol !== 'mtproto' && (
            <Switch
              checked={form.activateAfterTest}
              onChange={(val) => setForm((p) => ({ ...p, activateAfterTest: val }))}
              label="پس از تست موفق، بلافاصله به عنوان پروکسی فعال انتخاب شود"
            />
          )}

          {draftTestResult && (
            <div
              className={`rounded-xl border p-3.5 text-xs leading-6 ${
                draftTestResult.ok
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {draftTestResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {draftTestResult.ok
                    ? `اتصال موفق (${
                        draftTestResult.latencyMs !== null
                          ? `${toPersianDigits(draftTestResult.latencyMs)} میلی ثانیه`
                          : 'سریع'
                      })`
                    : 'تست اتصال ناموفق'}
                </span>
              </div>
              {draftTestResult.botUsername && (
                <p className="mt-1">ربات تایید شده: @{draftTestResult.botUsername}</p>
              )}
              {draftTestResult.error && <p className="mt-1">{draftTestResult.error}</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              isLoading={draftTesting}
              disabled={!form.host.trim() || form.protocol === 'mtproto'}
              onClick={handleDraftTest}
            >
              <Wifi className="h-4 w-4" />
              تست اتصال پیش از ذخیره
            </Button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
                انصراف
              </Button>
              <Button type="submit" isLoading={formSaving}>
                {form.id
                  ? form.protocol === 'mtproto'
                    ? 'ذخیره تغییرات MTProto'
                    : 'ذخیره تغییرات'
                  : form.protocol === 'mtproto'
                  ? 'ذخیره پروکسی MTProto (بدون فعال سازی Bot API)'
                  : 'ثبت پروکسی'}
              </Button>
            </div>
          </div>
        </form>
      </Dialog>

      {/* Clipboard & Bulk Proxy Import Modal */}
      <Dialog
        open={importModalOpen}
        onClose={() => !importSaving && setImportModalOpen(false)}
        title="افزودن خودکار و گروهی پروکسی از کلیپ بورد"
        description="پشتیبانی از لینک های tg://proxy، https://t.me/proxy، SOCKS5، HTTP/HTTPS، فرمت user:pass@host:port و متن ساده."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Textarea
              label="متن یا لینک های پروکسی (یک یا چند مورد در خطوط مجزا)"
              dir="ltr"
              rows={5}
              value={importRawText}
              onChange={(e) => setImportRawText(e.target.value)}
              placeholder={`tg://proxy?server=185.10.20.30&port=443&secret=dd000000000000000000000000000000\nsocks5://user:pass@proxy.example.net:1080\nhttp://185.20.30.40:8080\nhttps://t.me/socks?server=185.10.20.31&port=1080`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleOpenClipboardImport(true)}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  خواندن مجدد از کلیپ بورد
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  onClick={() => runTextExtraction(importRawText, 'manual')}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  تحلیل و استخراج
                </Button>
                {importRawText && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setImportRawText('');
                      setImportCandidates([]);
                      setImportNotice(null);
                    }}
                  >
                    پاک کردن
                  </Button>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                پس از استخراج می توانید مقادیر هر ردیف را قبل از ذخیره نهایی ویرایش کنید.
              </span>
            </div>
          </div>

          {importNotice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs leading-6 ${
                importNotice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : importNotice.type === 'warning'
                  ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-300'
              }`}
            >
              {importNotice.message}
            </div>
          )}

          {importCandidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="navy">
                    شناسایی شده: {toPersianDigits(importCandidates.length)}
                  </Badge>
                  <Badge variant="success">
                    آماده ثبت: {toPersianDigits(importCandidates.filter((c) => c.selected).length)}
                  </Badge>
                  {importCandidates.some((c) => c.protocol === 'mtproto') && (
                    <Badge variant="warning">
                      MTProto (پشتیبانی نشده برای Bot API):{' '}
                      {toPersianDigits(importCandidates.filter((c) => c.protocol === 'mtproto').length)}
                    </Badge>
                  )}
                  {importCandidates.some((c) => Boolean(c.duplicateReason)) && (
                    <Badge variant="neutral">
                      تکراری:{' '}
                      {toPersianDigits(importCandidates.filter((c) => Boolean(c.duplicateReason)).length)}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleToggleSelectAllValid(true)}
                  >
                    انتخاب همه معتبرها
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleToggleSelectAllValid(false)}
                  >
                    لغو انتخاب
                  </Button>
                </div>
              </div>

              <div className="max-h-[45vh] space-y-3 overflow-y-auto pl-1">
                {importCandidates.map((item) => {
                  const isMtproto = item.protocol === 'mtproto';
                  const hasIssue = Boolean(item.validationError || item.duplicateReason);
                  const isSecretRevealed = Boolean(revealedSecretIds[item.tempId]);

                  return (
                    <div
                      key={item.tempId}
                      className={`rounded-xl border p-3.5 text-xs transition-colors ${
                        hasIssue
                          ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/10'
                          : isMtproto
                          ? 'border-amber-200 bg-amber-50/40 dark:border-amber-800/50 dark:bg-amber-950/10'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]'
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2 font-bold text-[#0B1F3A] dark:text-white">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A]"
                            checked={item.selected}
                            disabled={hasIssue}
                            onChange={(e) =>
                              updateCandidateRow(item.tempId, { selected: e.target.checked })
                            }
                          />
                          <span>{item.detectedFormatLabel}</span>
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {isMtproto ? (
                            <Badge variant="warning">پشتیبانی نشده برای Bot API</Badge>
                          ) : (
                            <Badge variant="success">قابل استفاده در Bot API</Badge>
                          )}
                          {item.duplicateReason === 'existing' && (
                            <Badge variant="neutral">تکراری در لیست فعلی</Badge>
                          )}
                          {item.duplicateReason === 'batch' && (
                            <Badge variant="neutral">تکراری در متن وارد شده</Badge>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => removeCandidateRow(item.tempId)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {item.validationError && (
                        <p className="mb-2.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                          {item.validationError}
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-3">
                          <Input
                            label="عنوان"
                            value={item.name}
                            onChange={(e) =>
                              updateCandidateRow(item.tempId, { name: e.target.value })
                            }
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Select
                            label="نوع پروکسی"
                            value={item.protocol}
                            onChange={(e) =>
                              updateCandidateRow(item.tempId, {
                                protocol: e.target.value as TelegramProxyProtocol,
                              })
                            }
                          >
                            <option value="socks5h">SOCKS5h</option>
                            <option value="socks5">SOCKS5</option>
                            <option value="https">HTTPS</option>
                            <option value="http">HTTP</option>
                            <option value="mtproto">MTProto</option>
                          </Select>
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            label="آدرس / سرور"
                            dir="ltr"
                            value={item.host}
                            onChange={(e) =>
                              updateCandidateRow(item.tempId, { host: e.target.value })
                            }
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <Input
                            label="پورت"
                            dir="ltr"
                            type="number"
                            min={1}
                            max={65535}
                            value={item.port}
                            onChange={(e) =>
                              updateCandidateRow(item.tempId, { port: e.target.value })
                            }
                          />
                        </div>

                        {isMtproto ? (
                          <div className="sm:col-span-3">
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                              کلید Secret
                            </label>
                            <div className="relative">
                              <input
                                type={isSecretRevealed ? 'text' : 'password'}
                                dir="ltr"
                                value={item.secret}
                                onChange={(e) =>
                                  updateCandidateRow(item.tempId, { secret: e.target.value })
                                }
                                placeholder="dd..."
                                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedSecretIds((prev) => ({
                                    ...prev,
                                    [item.tempId]: !prev[item.tempId],
                                  }))
                                }
                                className="absolute inset-y-0 left-2 flex items-center text-slate-400 hover:text-slate-700"
                                aria-label="نمایش یا مخفی کردن Secret"
                              >
                                {isSecretRevealed ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="sm:col-span-1">
                              <Input
                                label="نام کاربری"
                                dir="ltr"
                                value={item.username}
                                onChange={(e) =>
                                  updateCandidateRow(item.tempId, { username: e.target.value })
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                رمز عبور
                              </label>
                              <div className="relative">
                                <input
                                  type={isSecretRevealed ? 'text' : 'password'}
                                  dir="ltr"
                                  value={item.password}
                                  onChange={(e) =>
                                    updateCandidateRow(item.tempId, { password: e.target.value })
                                  }
                                  placeholder="اختیاری"
                                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedSecretIds((prev) => ({
                                      ...prev,
                                      [item.tempId]: !prev[item.tempId],
                                    }))
                                  }
                                  className="absolute inset-y-0 left-2 flex items-center text-slate-400 hover:text-slate-700"
                                  aria-label="نمایش یا مخفی کردن رمز عبور"
                                >
                                  {isSecretRevealed ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <span className="text-xs text-slate-500">
              موارد MTProto پس از ذخیره به عنوان «پشتیبانی نشده برای Bot API» نمایش داده می شوند و به صورت تصادفی روی ربات فعال نمی شوند.
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={importSaving}
                onClick={() => setImportModalOpen(false)}
              >
                انصراف
              </Button>
              <Button
                type="button"
                isLoading={importSaving}
                disabled={
                  importCandidates.filter(
                    (c) => c.selected && !c.validationError && !c.duplicateReason
                  ).length === 0
                }
                onClick={handleBatchSaveCandidates}
              >
                <CheckCircle2 className="h-4 w-4" />
                ذخیره گروهی (
                {toPersianDigits(
                  importCandidates.filter(
                    (c) => c.selected && !c.validationError && !c.duplicateReason
                  ).length
                )}{' '}
                مورد)
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف پروکسی تلگرام"
        description={
          deleteTarget
            ? `آیا از حذف پروکسی «${deleteTarget.name}» مطمئن هستید؟ در صورت فعال بودن این پروکسی، ارتباط فعال برداشته می شود.`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            انصراف
          </Button>
          <Button variant="danger" isLoading={deleting} onClick={handleConfirmDelete}>
            تایید و حذف
          </Button>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
