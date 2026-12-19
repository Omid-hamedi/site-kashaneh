import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Switch, Dialog } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDateTimeFa,
  publishStatusLabel,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  BotPlatform,
  PublicationHistoryItem,
  PublishJobStatus,
  SocialChannelConfig,
  TelethonAuthMode,
  TelethonProxyMode,
  TelethonWritePayload,
} from '../../types/kashaneh';

const PLATFORM_LABELS: Record<BotPlatform, string> = {
  telegram: 'تلگرام',
  telegram_supplemental: 'تلگرام مکمل (Telethon)',
  rubika: 'روبیکا',
};

const CONNECTION_LABELS: Record<
  SocialChannelConfig['connectionStatus'],
  { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  connected: { label: 'متصل', variant: 'success' },
  connecting: { label: 'در حال اتصال', variant: 'warning' },
  pending_config: { label: 'در انتظار تنظیم مقصد', variant: 'warning' },
  disconnected: { label: 'قطع شده', variant: 'neutral' },
  error: { label: 'خطا', variant: 'danger' },
};

const CONNECTED_CHANNEL_STATUS_LABELS: Record<
  'connected' | 'missing_permissions' | 'removed' | 'error',
  { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  connected: { label: 'متصل', variant: 'success' },
  missing_permissions: { label: 'نقص دسترسی مدیر', variant: 'warning' },
  removed: { label: 'حذف شده', variant: 'neutral' },
  error: { label: 'خطا', variant: 'danger' },
};

interface TelethonSecretDraft {
  authMode: TelethonAuthMode;
  proxyMode: TelethonProxyMode;
  apiId: string;
  apiHash: string;
  botToken: string;
  sessionString: string;
  phoneNumber: string;
  sessionName: string;
  deviceModel: string;
  systemVersion: string;
  appVersion: string;
  useLargeMediaUpload: boolean;
  autoReconnect: boolean;
  floodSleepThreshold: number;
}

const DEFAULT_TELETHON_DRAFT: TelethonSecretDraft = {
  authMode: 'bot_token',
  proxyMode: 'central',
  apiId: '',
  apiHash: '',
  botToken: '',
  sessionString: '',
  phoneNumber: '',
  sessionName: 'kashaneh_supplemental',
  deviceModel: 'Kashaneh Server MTProto',
  systemVersion: 'Linux',
  appVersion: '7.0',
  useLargeMediaUpload: true,
  autoReconnect: true,
  floodSleepThreshold: 60,
};

function jobBadgeVariant(
  status: PublishJobStatus
): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'success':
      return 'success';
    case 'queued':
    case 'sending':
    case 'pending_delete':
      return 'warning';
    case 'failed':
    case 'delete_failed':
      return 'danger';
    case 'deleted':
    default:
      return 'neutral';
  }
}

export function AdminCommunicationsPage() {
  const { showToast } = useToast();
  const [channels, setChannels] = useState<SocialChannelConfig[]>([]);
  const [history, setHistory] = useState<PublicationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [checkingPlatform, setCheckingPlatform] = useState<BotPlatform | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [telethonDraft, setTelethonDraft] = useState<TelethonSecretDraft>(DEFAULT_TELETHON_DRAFT);
  const [showDraftSecrets, setShowDraftSecrets] = useState(false);
  const [confirmClearAllTelethon, setConfirmClearAllTelethon] = useState(false);
  const [clearingTelethon, setClearingTelethon] = useState(false);
  const [botTokenDrafts, setBotTokenDrafts] = useState<Partial<Record<BotPlatform, string>>>({});
  const [showBotTokenDraft, setShowBotTokenDraft] = useState<Partial<Record<BotPlatform, boolean>>>({});
  const [adminIdsDrafts, setAdminIdsDrafts] = useState<Partial<Record<BotPlatform, string>>>({});
  const [clearBotTokenTarget, setClearBotTokenTarget] = useState<SocialChannelConfig | null>(null);
  const [clearingBotToken, setClearingBotToken] = useState(false);
  const [channelInputDrafts, setChannelInputDrafts] = useState<Partial<Record<BotPlatform, string>>>({});
  const [channelSetAsDest, setChannelSetAsDest] = useState<Partial<Record<BotPlatform, boolean>>>({});
  const [channelBusyKey, setChannelBusyKey] = useState<string | null>(null);
  const [togglingAddToChannel, setTogglingAddToChannel] = useState<BotPlatform | null>(null);

  const syncDraftsFromChannels = (list: SocialChannelConfig[]) => {
    const nextAdmins: Partial<Record<BotPlatform, string>> = {};
    for (const item of list) {
      nextAdmins[item.platform] = (item.allowedAdminIds || []).join(', ');
    }
    setAdminIdsDrafts(nextAdmins);
    const supp = list.find((c) => c.platform === 'telegram_supplemental')?.telethon;
    if (!supp) return;
    setTelethonDraft({
      authMode: supp.authMode,
      proxyMode: supp.proxyMode,
      apiId: '',
      apiHash: '',
      botToken: '',
      sessionString: '',
      phoneNumber: '',
      sessionName: supp.sessionName || 'kashaneh_supplemental',
      deviceModel: supp.deviceModel || 'Kashaneh Server MTProto',
      systemVersion: supp.systemVersion || 'Linux',
      appVersion: supp.appVersion || '7.0',
      useLargeMediaUpload: supp.useLargeMediaUpload,
      autoReconnect: supp.autoReconnect,
      floodSleepThreshold: supp.floodSleepThreshold || 60,
    });
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ch, hist] = await Promise.all([
        kashanehApi.listSocialChannels(),
        kashanehApi.listPublicationHistory(),
      ]);
      setChannels(ch);
      setHistory(hist);
      syncDraftsFromChannels(ch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری تنظیمات شبکه ها و ربات ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const updateLocal = (id: string, patch: Partial<SocialChannelConfig>) => {
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const toggleCommand = (channelId: string, cmdId: string, enabled: boolean) => {
    setChannels((prev) =>
      prev.map((c) =>
        c.id === channelId
          ? {
              ...c,
              commands: c.commands.map((cmd) => (cmd.id === cmdId ? { ...cmd, enabled } : cmd)),
            }
          : c
      )
    );
  };

  const handleSave = async (ch: SocialChannelConfig) => {
    setSavingId(ch.id);
    try {
      const telethonPatch: TelethonWritePayload | undefined =
        ch.platform === 'telegram_supplemental'
          ? {
              authMode: telethonDraft.authMode,
              proxyMode: telethonDraft.proxyMode,
              ...(telethonDraft.apiId.trim() ? { apiId: telethonDraft.apiId.trim() } : {}),
              ...(telethonDraft.apiHash.trim() ? { apiHash: telethonDraft.apiHash.trim() } : {}),
              ...(telethonDraft.botToken.trim() ? { botToken: telethonDraft.botToken.trim() } : {}),
              ...(telethonDraft.sessionString.trim()
                ? { sessionString: telethonDraft.sessionString.trim() }
                : {}),
              ...(telethonDraft.phoneNumber.trim()
                ? { phoneNumber: telethonDraft.phoneNumber.trim() }
                : {}),
              sessionName: telethonDraft.sessionName,
              deviceModel: telethonDraft.deviceModel,
              systemVersion: telethonDraft.systemVersion,
              appVersion: telethonDraft.appVersion,
              useLargeMediaUpload: telethonDraft.useLargeMediaUpload,
              autoReconnect: telethonDraft.autoReconnect,
              floodSleepThreshold: telethonDraft.floodSleepThreshold,
            }
          : undefined;

      const parsedAdminIds = (adminIdsDrafts[ch.platform] ?? (ch.allowedAdminIds || []).join(', '))
        .split(/[\n,]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      const tokenDraft = (botTokenDrafts[ch.platform] || '').trim();

      const saved = await kashanehApi.updateSocialChannel(ch.id, {
        platform: ch.platform,
        name: ch.name,
        enabled: ch.enabled,
        destination: ch.destination,
        secondaryDestination: ch.secondaryDestination,
        autoShareFeatured: ch.autoShareFeatured,
        notifyOnPriceChange: ch.notifyOnPriceChange,
        includePriceInCaption: ch.includePriceInCaption,
        addToChannelEnabled: ch.addToChannelEnabled !== false,
        allowedAdminIds: parsedAdminIds,
        commands: ch.commands,
        telethonPatch,
        ...(!telethonPatch && tokenDraft ? { botToken: tokenDraft } : {}),
      });
      setChannels((prev) =>
        prev.map((item) => (item.id === saved.id || item.platform === saved.platform ? saved : item))
      );
      setAdminIdsDrafts((prev) => ({
        ...prev,
        [saved.platform]: (saved.allowedAdminIds || []).join(', '),
      }));
      if (saved.platform !== 'telegram_supplemental') {
        setBotTokenDrafts((prev) => ({ ...prev, [saved.platform]: '' }));
        setShowBotTokenDraft((prev) => ({ ...prev, [saved.platform]: false }));
      }
      if (saved.platform === 'telegram_supplemental' && saved.telethon) {
        setTelethonDraft({
          authMode: saved.telethon.authMode,
          proxyMode: saved.telethon.proxyMode,
          apiId: '',
          apiHash: '',
          botToken: '',
          sessionString: '',
          phoneNumber: '',
          sessionName: saved.telethon.sessionName || 'kashaneh_supplemental',
          deviceModel: saved.telethon.deviceModel || 'Kashaneh Server MTProto',
          systemVersion: saved.telethon.systemVersion || 'Linux',
          appVersion: saved.telethon.appVersion || '7.0',
          useLargeMediaUpload: saved.telethon.useLargeMediaUpload,
          autoReconnect: saved.telethon.autoReconnect,
          floodSleepThreshold: saved.telethon.floodSleepThreshold || 60,
        });
        setShowDraftSecrets(false);
      }
      showToast('پیکربندی ذخیره شد', `${saved.name} بروزرسانی گردید.`, 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'تغییرات ذخیره نشد.',
        'error'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmClearBotToken = async () => {
    if (!clearBotTokenTarget) return;
    setClearingBotToken(true);
    try {
      const saved = await kashanehApi.updateSocialChannel(clearBotTokenTarget.id, {
        platform: clearBotTokenTarget.platform,
        clearBotToken: true,
      });
      setChannels((prev) =>
        prev.map((item) => (item.id === saved.id || item.platform === saved.platform ? saved : item))
      );
      setBotTokenDrafts((prev) => ({ ...prev, [saved.platform]: '' }));
      setClearBotTokenTarget(null);
      showToast(
        'توکن پنل حذف شد',
        `توکن ذخیره شده برای ${PLATFORM_LABELS[saved.platform]} با موفقیت پاک سازی گردید.`,
        'info'
      );
    } catch (err) {
      showToast(
        'خطا در حذف توکن',
        err instanceof Error ? err.message : 'حذف توکن انجام نشد.',
        'error'
      );
    } finally {
      setClearingBotToken(false);
    }
  };

  const handleClearTelethonCredential = async (
    ch: SocialChannelConfig,
    action: 'all' | 'bot_token' | 'session_string' | 'phone_number'
  ) => {
    setClearingTelethon(true);
    try {
      const telethonPatch: TelethonWritePayload =
        action === 'all'
          ? { clearAllCredentials: true }
          : action === 'bot_token'
            ? { clearBotToken: true }
            : action === 'session_string'
              ? { clearSessionString: true }
              : { clearPhoneNumber: true };

      const saved = await kashanehApi.updateSocialChannel(ch.id, {
        platform: 'telegram_supplemental',
        telethonPatch,
      });
      setChannels((prev) =>
        prev.map((item) => (item.id === saved.id || item.platform === saved.platform ? saved : item))
      );
      setConfirmClearAllTelethon(false);
      showToast(
        'پاک سازی انجام شد',
        action === 'all'
          ? 'تمام کلیدها و نشست های ذخیره شده Telethon حذف شدند.'
          : 'مقدار انتخاب شده با موفقیت پاک سازی شد.',
        'info'
      );
    } catch (err) {
      showToast(
        'خطا در پاک سازی',
        err instanceof Error ? err.message : 'پاک سازی انجام نشد.',
        'error'
      );
    } finally {
      setClearingTelethon(false);
    }
  };

  const handleCheckConnection = async (ch: SocialChannelConfig) => {
    setCheckingPlatform(ch.platform);
    try {
      const res = await kashanehApi.checkBotConnection(ch.platform);
      if (res.bot) {
        setChannels((prev) =>
          prev.map((item) =>
            item.platform === ch.platform ? { ...item, ...res.bot! } : item
          )
        );
      } else {
        updateLocal(ch.id, {
          connectionStatus: res.connectionStatus,
          statusReason: res.statusReason,
          pollingActive: res.listenerActive,
          botUsername: res.botUsername,
          lastErrorMessage: res.error ?? '',
        });
      }
      if (res.connectionStatus === 'connected') {
        showToast(
          `ربات ${PLATFORM_LABELS[ch.platform]} متصل است`,
          res.statusReason || 'سرویس دریافت پیام و API فعال هستند.',
          'success'
        );
      } else if (res.apiReachable) {
        showToast(
          'اعتبارسنجی موفق بود اما Listener فعال نیست',
          res.statusReason || 'برای پاسخ به /start سرویس کارگر مربوطه را فعال کنید.',
          'info'
        );
      } else {
        showToast(
          `خطا در اتصال ربات ${PLATFORM_LABELS[ch.platform]}`,
          res.error || res.statusReason || 'توکن یا ارتباط شبکه معتبر نیست.',
          'error'
        );
      }
    } catch (err) {
      showToast(
        'خطا در بررسی وضعیت اتصال',
        err instanceof Error ? err.message : 'امکان بررسی اتصال وجود ندارد.',
        'error'
      );
    } finally {
      setCheckingPlatform(null);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setRetryingId(jobId);
    try {
      const updated = await kashanehApi.retryPublicationJob(jobId);
      setHistory((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
      showToast('ارسال مجدد در صف قرار گرفت', `${updated.propertyCode} -> ${updated.destination}`, 'info');
    } finally {
      setRetryingId(null);
    }
  };

  const handleToggleAddToChannel = async (ch: SocialChannelConfig, nextEnabled: boolean) => {
    setTogglingAddToChannel(ch.platform);
    updateLocal(ch.id, { addToChannelEnabled: nextEnabled });
    try {
      const saved = await kashanehApi.updateSocialChannel(ch.id, {
        platform: ch.platform,
        addToChannelEnabled: nextEnabled,
      });
      setChannels((prev) =>
        prev.map((item) =>
          item.platform === ch.platform
            ? {
                ...item,
                addToChannelEnabled: saved.addToChannelEnabled,
                addToChannelGuide: saved.addToChannelGuide ?? item.addToChannelGuide,
                connectedChannels: saved.connectedChannels ?? item.connectedChannels,
              }
            : item
        )
      );
      showToast(
        nextEnabled ? 'قابلیت افزودن به کانال فعال شد' : 'قابلیت افزودن به کانال غیرفعال شد',
        `وضعیت این بخش برای ${PLATFORM_LABELS[ch.platform]} ذخیره گردید.`,
        'info'
      );
    } catch (err) {
      updateLocal(ch.id, { addToChannelEnabled: !nextEnabled });
      showToast(
        'خطا در تغییر وضعیت افزودن به کانال',
        err instanceof Error ? err.message : 'ذخیره تنظیم انجام نشد.',
        'error'
      );
    } finally {
      setTogglingAddToChannel(null);
    }
  };

  const handleVerifyBotChannel = async (
    ch: SocialChannelConfig,
    overrideRef?: string,
    overrideSetAsDest?: boolean
  ) => {
    const channelRef = (overrideRef ?? channelInputDrafts[ch.platform] ?? '').trim();
    if (!channelRef) {
      showToast('شناسه کانال را وارد کنید', 'لطفا شناسه @channel یا کد عددی کانال را وارد نمایید.', 'error');
      return;
    }
    const busyKey = overrideRef ? `recheck:${ch.platform}:${channelRef}` : `verify:${ch.platform}`;
    setChannelBusyKey(busyKey);
    try {
      const setAsDest =
        overrideSetAsDest !== undefined
          ? overrideSetAsDest
          : Boolean(channelSetAsDest[ch.platform] ?? true);
      const res = await kashanehApi.verifyBotChannelConnection(ch.platform, {
        channelRef,
        setAsDestination: setAsDest,
      });
      if (res.bot) {
        setChannels((prev) =>
          prev.map((item) =>
            item.platform === ch.platform
              ? {
                  ...item,
                  connectedChannels: res.bot!.connectedChannels,
                  addToChannelGuide: res.bot!.addToChannelGuide ?? item.addToChannelGuide,
                  destination: res.bot!.destination || item.destination,
                }
              : item
          )
        );
      }
      if (!overrideRef && res.ok) {
        setChannelInputDrafts((prev) => ({ ...prev, [ch.platform]: '' }));
      }
      if (res.ok) {
        showToast(
          'کانال بررسی و متصل شد',
          `${res.channel?.title || channelRef} با دسترسی های معتبر ثبت گردید.`,
          'success'
        );
      } else {
        showToast(
          'اتصال یا دسترسی کانال تایید نشد',
          res.error || res.channel?.error || 'ربات در کانال عضو نیست یا دسترسی ارسال پیام ندارد.',
          'error'
        );
      }
    } catch (err) {
      showToast(
        'خطا در بررسی کانال',
        err instanceof Error ? err.message : 'بررسی وضعیت کانال انجام نشد.',
        'error'
      );
    } finally {
      setChannelBusyKey(null);
    }
  };

  const handleSelectPrimaryDestination = async (ch: SocialChannelConfig, chatId: string) => {
    const busyKey = `primary:${ch.platform}:${chatId}`;
    setChannelBusyKey(busyKey);
    try {
      const saved = await kashanehApi.selectBotChannelDestination(ch.platform, chatId);
      setChannels((prev) =>
        prev.map((item) =>
          item.platform === ch.platform
            ? {
                ...item,
                destination: saved.destination,
                connectedChannels: saved.connectedChannels ?? item.connectedChannels,
              }
            : item
        )
      );
      showToast('مقصد اصلی بروزرسانی شد', `انتشارهای آتی در ${saved.destination} انجام می شود.`, 'success');
    } catch (err) {
      showToast(
        'خطا در انتخاب مقصد اصلی',
        err instanceof Error ? err.message : 'تغییر مقصد انجام نشد.',
        'error'
      );
    } finally {
      setChannelBusyKey(null);
    }
  };

  const handleDisconnectBotChannel = async (ch: SocialChannelConfig, chatId: string) => {
    const busyKey = `delete:${ch.platform}:${chatId}`;
    setChannelBusyKey(busyKey);
    try {
      const saved = await kashanehApi.disconnectBotChannel(ch.platform, chatId);
      setChannels((prev) =>
        prev.map((item) =>
          item.platform === ch.platform
            ? {
                ...item,
                destination: saved.destination,
                connectedChannels: saved.connectedChannels ?? [],
              }
            : item
        )
      );
      showToast('کانال از فهرست متصل حذف شد', `کانال ${chatId} از این ربات جدا گردید.`, 'info');
    } catch (err) {
      showToast(
        'خطا در حذف کانال',
        err instanceof Error ? err.message : 'حذف کانال انجام نشد.',
        'error'
      );
    } finally {
      setChannelBusyKey(null);
    }
  };

  return (
    <AdminLayout
      title="ارتباطات، شبکه های اجتماعی و ربات ها"
      breadcrumb="ارتباطات، شبکه ها و ربات ها"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/ads">
            <Button size="sm" variant="gold">
              قالب های آگهی
            </Button>
          </Link>
          <Link to="/admin/external-connections">
            <Button size="sm" variant="outline">
              <Globe className="h-3.5 w-3.5" />
              مدیریت پروکسی و ارتباطات خارجی
            </Button>
          </Link>
        </div>
      }
    >
      <SeoHead
        title="ارتباطات، شبکه ها و ربات ها | پنل کاشانه"
        description="پیکربندی کانال ها و ربات های اختصاصی تلگرام، تلگرام مکمل (Telethon) و روبیکا و وضعیت واقعی سرویس دریافت پیام."
      />

      {loading && <TableSkeleton rows={5} />}
      {!loading && error && <ErrorState description={error} onRetry={loadData} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-4 py-3 text-xs leading-6 text-[#0B1F3A] dark:text-[#E2C265]">
            وضعیت «متصل» تنها زمانی نمایش داده می شود که اطلاعات احراز هویت معتبر در سرور تنظیم شده، اتصال تایید شده و سرویس دریافت پیام (Long Polling یا کارگر مستقل Telethon MTProto) دارای Heartbeat فعال باشد. در غیر این صورت وضعیت دقیق «قطع شده» یا «خطا» گزارش می شود.
          </div>

          {/* Channels & Dedicated Bots Grid */}
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            {channels.map((ch) => {
              const connInfo = CONNECTION_LABELS[ch.connectionStatus] ?? CONNECTION_LABELS.disconnected;
              const isTelethon = ch.platform === 'telegram_supplemental';
              const telethonMeta = ch.telethon;
              return (
                <AdminSection
                  key={ch.id}
                  title={ch.name}
                  description={`بستر: ${PLATFORM_LABELS[ch.platform]}${ch.botUsername ? ` | @${ch.botUsername.replace(/^@+/, '')}` : ''}`}
                  icon={isTelethon ? <ShieldCheck className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                  badge={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={connInfo.variant}>{connInfo.label}</Badge>
                      {ch.capabilities?.libraryName && (
                        <Badge variant="neutral">{ch.capabilities.libraryName}</Badge>
                      )}
                    </div>
                  }
                  headerActions={
                    <Switch
                      checked={ch.enabled}
                      onChange={(enabled) => updateLocal(ch.id, { enabled })}
                      label={ch.enabled ? 'فعال' : 'متوقف'}
                    />
                  }
                  persistKey={`bot_panel_${ch.platform}`}
                  variant={isTelethon ? 'gold' : ch.platform === 'telegram' ? 'sky' : 'jade'}
                  bodyClassName="flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-4">

                    {/* Honest Runtime Telemetry Box */}
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                          <Activity className="h-3.5 w-3.5" />
                          وضعیت سرویس و Heartbeat
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={checkingPlatform === ch.platform}
                          onClick={() => handleCheckConnection(ch)}
                        >
                          <Wifi className="h-3.5 w-3.5" />
                          بررسی وضعیت اتصال
                        </Button>
                      </div>
                      {ch.statusReason && (
                        <p className="leading-5 text-slate-700 dark:text-slate-200">
                          {ch.statusReason}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <div>
                          {isTelethon ? 'کلیدهای سرور:' : 'توکن سرور:'}{' '}
                          <strong className={ch.tokenConfigured ? 'text-emerald-600' : 'text-rose-600'}>
                            {ch.tokenConfigured ? 'تنظیم شده' : 'تنظیم نشده'}
                          </strong>
                        </div>
                        <div>
                          {isTelethon ? 'سرویس Telethon:' : 'سرویس Listener:'}{' '}
                          <strong className={ch.pollingActive ? 'text-emerald-600' : 'text-slate-500'}>
                            {ch.pollingActive ? 'فعال' : 'غیرفعال'}
                          </strong>
                        </div>
                        <div className="tabular-nums">
                          آخرین اتصال API:{' '}
                          {ch.lastSuccessfulApiAt ? formatDateTimeFa(ch.lastSuccessfulApiAt) : 'ثبت نشده'}
                        </div>
                        <div className="tabular-nums">
                          آخرین Heartbeat:{' '}
                          {ch.lastHeartbeatAt ? formatDateTimeFa(ch.lastHeartbeatAt) : 'ثبت نشده'}
                        </div>
                        <div className="tabular-nums">
                          آخرین پیام دریافتی:{' '}
                          {ch.lastMessageReceivedAt
                            ? formatDateTimeFa(ch.lastMessageReceivedAt)
                            : 'ثبت نشده'}
                        </div>
                        <div className="tabular-nums">
                          آخرین پاسخ ارسالی:{' '}
                          {ch.lastMessageRepliedAt
                            ? formatDateTimeFa(ch.lastMessageRepliedAt)
                            : 'ثبت نشده'}
                        </div>
                      </div>
                      {ch.lastErrorMessage && (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                          آخرین خطا: {ch.lastErrorMessage}
                        </p>
                      )}
                    </div>

                    {/* Telethon MTProto Secure Credentials & Runtime Config */}
                    {isTelethon && (
                      <div className="space-y-3 rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/5 p-4 text-xs dark:border-[#C59B27]/30 dark:bg-[#060F1D]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>پیکربندی امن Telethon (پروتکل MTProto)</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={telethonMeta?.credentialsReady ? 'success' : 'warning'}>
                              {telethonMeta?.credentialsReady ? 'آماده اتصال' : 'نیازمند احراز هویت'}
                            </Badge>
                            {telethonMeta?.lastDcId && (
                              <Badge variant="neutral">DC {toPersianDigits(telethonMeta.lastDcId)}</Badge>
                            )}
                          </div>
                        </div>

                        <p className="text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                          کلیدهای Telethon پس از ثبت به صورت رمزنگاری شده در سرور نگهداری می شوند و هرگز به پنل بازگردانده نمی شوند. ربات اصلی تلگرام بدون هیچ تغییری به فعالیت مستقل خود ادامه می دهد.
                        </p>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Select
                            label="حالت احراز هویت Telethon"
                            value={telethonDraft.authMode}
                            onChange={(e) =>
                              setTelethonDraft((prev) => ({
                                ...prev,
                                authMode:
                                  e.target.value === 'user_session' ? 'user_session' : 'bot_token',
                              }))
                            }
                          >
                            <option value="bot_token">توکن ربات تلگرام (Bot Token)</option>
                            <option value="user_session">نشست حساب کاربری (StringSession)</option>
                          </Select>

                          <Select
                            label="سیاست عبور از پروکسی"
                            value={telethonDraft.proxyMode}
                            onChange={(e) =>
                              setTelethonDraft((prev) => ({
                                ...prev,
                                proxyMode:
                                  e.target.value === 'mtproto_first'
                                    ? 'mtproto_first'
                                    : e.target.value === 'direct'
                                      ? 'direct'
                                      : 'central',
                              }))
                            }
                          >
                            <option value="central">هماهنگ با مدیریت پروکسی مرکزی (SOCKS5/HTTP)</option>
                            <option value="mtproto_first">اولویت با پروکسی های MTProto ثبت شده</option>
                            <option value="direct">اتصال مستقیم بدون پروکسی</option>
                          </Select>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            منبع کلیدها:{' '}
                            <strong>
                              {telethonMeta?.credentialSource === 'panel'
                                ? 'ثبت شده در پنل (رمزنگاری شده)'
                                : telethonMeta?.credentialSource === 'env'
                                  ? 'فایل محیطی سرور'
                                  : 'تنظیم نشده'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowDraftSecrets((v) => !v)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[#0B1F3A] hover:text-[#C59B27] dark:text-[#D4AF37]"
                          >
                            {showDraftSecrets ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                پنهان کردن ورودی جدید
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                نمایش ورودی جدید
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <Input
                              label={`API ID${telethonMeta?.hasApiId ? ` (فعلی: ${telethonMeta.apiIdMasked})` : ''}`}
                              dir="ltr"
                              type={showDraftSecrets ? 'text' : 'password'}
                              autoComplete="off"
                              value={telethonDraft.apiId}
                              onChange={(e) =>
                                setTelethonDraft((prev) => ({ ...prev, apiId: e.target.value }))
                              }
                              placeholder={
                                telethonMeta?.hasApiId
                                  ? 'برای حفظ مقدار فعلی خالی بگذارید'
                                  : 'مثال: 12345678'
                              }
                            />
                          </div>
                          <div>
                            <Input
                              label={`API Hash${telethonMeta?.hasApiHash ? ` (فعلی: ${telethonMeta.apiHashMasked})` : ''}`}
                              dir="ltr"
                              type={showDraftSecrets ? 'text' : 'password'}
                              autoComplete="off"
                              value={telethonDraft.apiHash}
                              onChange={(e) =>
                                setTelethonDraft((prev) => ({ ...prev, apiHash: e.target.value }))
                              }
                              placeholder={
                                telethonMeta?.hasApiHash
                                  ? 'برای حفظ مقدار فعلی خالی بگذارید'
                                  : '۳۲ کاراکتر هگز از my.telegram.org'
                              }
                            />
                          </div>
                        </div>

                        {telethonDraft.authMode === 'bot_token' ? (
                          <div className="space-y-1.5">
                            <Input
                              label={`Bot Token تلگرام مکمل${telethonMeta?.hasBotToken ? ` (فعلی: ${telethonMeta.botTokenMasked})` : ''}`}
                              dir="ltr"
                              type={showDraftSecrets ? 'text' : 'password'}
                              autoComplete="off"
                              value={telethonDraft.botToken}
                              onChange={(e) =>
                                setTelethonDraft((prev) => ({ ...prev, botToken: e.target.value }))
                              }
                              placeholder={
                                telethonMeta?.hasBotToken
                                  ? 'برای حفظ توکن فعلی خالی بگذارید'
                                  : 'توکن دریافتی از @BotFather برای ربات مکمل'
                              }
                            />
                            {telethonMeta?.hasBotToken && (
                              <button
                                type="button"
                                disabled={clearingTelethon}
                                onClick={() => void handleClearTelethonCredential(ch, 'bot_token')}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-600 hover:underline"
                              >
                                <Trash2 className="h-3 w-3" />
                                حذف Bot Token ذخیره شده در پنل
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-1.5">
                              <Input
                                label={`StringSession کاربری${telethonMeta?.hasSessionString ? ` (فعلی: ${telethonMeta.sessionStringMasked || 'فایل نشست سرور'})` : ''}`}
                                dir="ltr"
                                type={showDraftSecrets ? 'text' : 'password'}
                                autoComplete="off"
                                value={telethonDraft.sessionString}
                                onChange={(e) =>
                                  setTelethonDraft((prev) => ({
                                    ...prev,
                                    sessionString: e.target.value,
                                  }))
                                }
                                placeholder={
                                  telethonMeta?.hasSessionString
                                    ? 'برای حفظ نشست فعلی خالی بگذارید'
                                    : 'رشته StringSession تولیدشده در محیط امن'
                                }
                              />
                              {telethonMeta?.hasSessionString && (
                                <button
                                  type="button"
                                  disabled={clearingTelethon}
                                  onClick={() =>
                                    void handleClearTelethonCredential(ch, 'session_string')
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-600 hover:underline"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  حذف StringSession ذخیره شده
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <Input
                                label={`شماره تلفن حساب (اختیاری)${telethonMeta?.hasPhoneNumber ? ` (فعلی: ${telethonMeta.phoneNumberMasked})` : ''}`}
                                dir="ltr"
                                type={showDraftSecrets ? 'text' : 'password'}
                                autoComplete="off"
                                value={telethonDraft.phoneNumber}
                                onChange={(e) =>
                                  setTelethonDraft((prev) => ({
                                    ...prev,
                                    phoneNumber: e.target.value,
                                  }))
                                }
                                placeholder="+989140000000"
                              />
                              {telethonMeta?.hasPhoneNumber && (
                                <button
                                  type="button"
                                  disabled={clearingTelethon}
                                  onClick={() =>
                                    void handleClearTelethonCredential(ch, 'phone_number')
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-600 hover:underline"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  حذف شماره ذخیره شده
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <Input
                            label="نام نشست (Session)"
                            dir="ltr"
                            value={telethonDraft.sessionName}
                            onChange={(e) =>
                              setTelethonDraft((prev) => ({ ...prev, sessionName: e.target.value }))
                            }
                          />
                          <Input
                            label="مدل دستگاه"
                            dir="ltr"
                            value={telethonDraft.deviceModel}
                            onChange={(e) =>
                              setTelethonDraft((prev) => ({ ...prev, deviceModel: e.target.value }))
                            }
                          />
                          <Input
                            label="آستانه FloodWait (ثانیه)"
                            dir="ltr"
                            type="number"
                            min={0}
                            max={300}
                            value={String(telethonDraft.floodSleepThreshold)}
                            onChange={(e) =>
                              setTelethonDraft((prev) => ({
                                ...prev,
                                floodSleepThreshold: Number(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          <Switch
                            checked={telethonDraft.useLargeMediaUpload}
                            onChange={(useLargeMediaUpload) =>
                              setTelethonDraft((prev) => ({ ...prev, useLargeMediaUpload }))
                            }
                            label="آپلود رسانه حجیم MTProto"
                          />
                          <Switch
                            checked={telethonDraft.autoReconnect}
                            onChange={(autoReconnect) =>
                              setTelethonDraft((prev) => ({ ...prev, autoReconnect }))
                            }
                            label="اتصال مجدد خودکار"
                          />
                        </div>

                        {telethonMeta?.credentialSource === 'panel' && (
                          <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
                            {confirmClearAllTelethon ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                                <span>تمام کلیدها و نشست های پنل برای تلگرام مکمل حذف شود؟</span>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={clearingTelethon}
                                    onClick={() => setConfirmClearAllTelethon(false)}
                                  >
                                    انصراف
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    isLoading={clearingTelethon}
                                    onClick={() => void handleClearTelethonCredential(ch, 'all')}
                                  >
                                    تایید حذف کامل
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmClearAllTelethon(true)}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-600 hover:underline"
                              >
                                <Trash2 className="h-3 w-3" />
                                پاک سازی تمام اطلاعات احراز هویت ذخیره شده در پنل
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Encrypted Bot Token & Credential Source Panel for Telegram & Rubika */}
                    {!isTelethon && (
                      <div className="space-y-3 rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/5 p-4 text-xs dark:border-[#C59B27]/30 dark:bg-[#060F1D]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>احراز هویت امن و توکن {PLATFORM_LABELS[ch.platform]}</span>
                          </div>
                          <Badge
                            variant={
                              ch.credentialSource === 'panel'
                                ? 'success'
                                : ch.credentialSource === 'env'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {ch.credentialSource === 'panel'
                              ? 'ثبت در پنل (رمزنگاری شده)'
                              : ch.credentialSource === 'env'
                                ? 'فایل محیطی سرور'
                                : 'تنظیم نشده'}
                          </Badge>
                        </div>

                        <p className="text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                          توکن وارد شده در سرور رمزنگاری می شود و هرگز به پنل بازگردانده نمی شود. تغییر توکن این ربات تنها سرویس همین بستر را بروزرسانی می کند.
                        </p>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            توکن فعلی:{' '}
                            <strong dir="ltr" className="font-mono text-[#0B1F3A] dark:text-slate-200">
                              {ch.hasToken ? ch.tokenMasked || '********' : 'تنظیم نشده'}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setShowBotTokenDraft((prev) => ({
                                ...prev,
                                [ch.platform]: !prev[ch.platform],
                              }))
                            }
                            className="inline-flex cursor-pointer items-center gap-1 text-[#0B1F3A] hover:text-[#C59B27] dark:text-[#D4AF37]"
                          >
                            {showBotTokenDraft[ch.platform] ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                پنهان کردن
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                نمایش ورودی جدید
                              </>
                            )}
                          </button>
                        </div>

                        <Input
                          label={`توکن جدید ربات ${PLATFORM_LABELS[ch.platform]}`}
                          dir="ltr"
                          type={showBotTokenDraft[ch.platform] ? 'text' : 'password'}
                          autoComplete="off"
                          value={botTokenDrafts[ch.platform] || ''}
                          onChange={(e) =>
                            setBotTokenDrafts((prev) => ({
                              ...prev,
                              [ch.platform]: e.target.value,
                            }))
                          }
                          placeholder={
                            ch.hasToken
                              ? 'برای حفظ توکن فعلی خالی بگذارید'
                              : ch.platform === 'telegram'
                                ? 'مثال: 123456789:AA...'
                                : 'توکن ربات دریافتی از روبیکا'
                          }
                        />

                        {ch.credentialSource === 'panel' && (
                          <button
                            type="button"
                            onClick={() => setClearBotTokenTarget(ch)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-600 hover:underline"
                          >
                            <Trash2 className="h-3 w-3" />
                            حذف توکن ذخیره شده در پنل
                            {ch.envTokenConfigured ? ' (بازگشت به توکن محیطی)' : ''}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          مقصد فعال انتشار (مدیریت مرکزی کانال ها):
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono font-bold text-[#0B1F3A] dark:text-[#E2C265]"
                        >
                          {ch.destination?.trim() ||
                            ch.connectedChannels?.find((c) => c.status === 'connected')?.username ||
                            ch.connectedChannels?.find((c) => c.status === 'connected')?.chatId ||
                            'هنوز کانالی متصل نشده است'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                        تمام مقصدهای انتشار فقط از بخش «افزودن به کانال» در همین صفحه مدیریت و انتخاب می شوند.
                      </p>
                    </div>

                    <Input
                      label="شناسه مدیران مجاز ربات (با کاما جدا کنید)"
                      dir="ltr"
                      value={adminIdsDrafts[ch.platform] ?? (ch.allowedAdminIds || []).join(', ')}
                      onChange={(e) =>
                        setAdminIdsDrafts((prev) => ({
                          ...prev,
                          [ch.platform]: e.target.value,
                        }))
                      }
                      placeholder="مثال: 123456789, 987654321"
                    />

                    <div className="space-y-2.5 pt-1">
                      <Switch
                        checked={ch.autoShareFeatured}
                        onChange={(autoShareFeatured) => updateLocal(ch.id, { autoShareFeatured })}
                        label="انتشار خودکار ملک های ویژه"
                      />
                      <Switch
                        checked={ch.notifyOnPriceChange}
                        onChange={(notifyOnPriceChange) =>
                          updateLocal(ch.id, { notifyOnPriceChange })
                        }
                        label="اعلان تغییر قیمت یا وضعیت"
                      />
                      <Switch
                        checked={ch.includePriceInCaption}
                        onChange={(includePriceInCaption) =>
                          updateLocal(ch.id, { includePriceInCaption })
                        }
                        label="درج قیمت در متن آگهی"
                      />
                    </div>

                    {/* Add Bot To Channel Management Panel */}
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                          <Megaphone className="h-3.5 w-3.5" />
                          <span>افزودن به کانال</span>
                          {Array.isArray(ch.connectedChannels) && ch.connectedChannels.length > 0 && (
                            <Badge variant="neutral">
                              {toPersianDigits(ch.connectedChannels.length)} کانال
                            </Badge>
                          )}
                        </div>
                        <Switch
                          checked={ch.addToChannelEnabled !== false}
                          disabled={togglingAddToChannel === ch.platform}
                          onChange={(val) => void handleToggleAddToChannel(ch, val)}
                          label={ch.addToChannelEnabled !== false ? 'فعال' : 'غیرفعال'}
                        />
                      </div>

                      {ch.addToChannelEnabled === false ? (
                        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] leading-5 text-slate-500 dark:border-slate-700 dark:bg-[#0B1F3A] dark:text-slate-400">
                          قابلیت «افزودن به کانال» برای ربات {PLATFORM_LABELS[ch.platform]} غیرفعال است و دستور یا دکمه اتصال کانال در این ربات نمایش داده نمی شود. سایر ربات ها مستقل عمل می کنند.
                        </p>
                      ) : (
                        <>
                          {ch.addToChannelGuide?.requiredPermissions &&
                            ch.addToChannelGuide.requiredPermissions.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  دسترسی های مورد نیاز مدیر کانال:
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {ch.addToChannelGuide.requiredPermissions.map((perm, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-[#0B1F3A] dark:text-slate-200"
                                    >
                                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                      {perm}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                          {ch.addToChannelGuide?.instructions &&
                            ch.addToChannelGuide.instructions.length > 0 && (
                              <ol className="list-inside list-decimal space-y-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                                {ch.addToChannelGuide.instructions.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            )}

                          {ch.addToChannelGuide?.supportsDirectDeepLink &&
                            ch.addToChannelGuide.deepLinkUrl && (
                              <a
                                href={ch.addToChannelGuide.deepLinkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C59B27]/50 bg-[#C59B27]/15 px-3 py-2 text-[11px] font-bold text-[#0B1F3A] transition hover:bg-[#C59B27]/25 dark:text-[#E2C265]"
                              >
                                <PlusCircle className="h-3.5 w-3.5" />
                                <span>افزودن ربات به کانال در تلگرام</span>
                                <ExternalLink className="h-3 w-3 opacity-80" />
                              </a>
                            )}

                          <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                            <Input
                              label="افزودن کانال (@username، لینک عمومی، لینک دعوت یا شناسه عددی)"
                              dir="ltr"
                              value={channelInputDrafts[ch.platform] ?? ''}
                              onChange={(e) =>
                                setChannelInputDrafts((prev) => ({
                                  ...prev,
                                  [ch.platform]: e.target.value,
                                }))
                              }
                              placeholder={
                                ch.platform === 'rubika'
                                  ? '@channel یا https://rubika.ir/channel یا شناسه چت'
                                  : '@channel یا https://t.me/channel یا -1001234567890'
                              }
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  className="h-3.5 w-3.5 accent-[#C59B27]"
                                  checked={Boolean(channelSetAsDest[ch.platform] ?? true)}
                                  onChange={(e) =>
                                    setChannelSetAsDest((prev) => ({
                                      ...prev,
                                      [ch.platform]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>تنظیم به عنوان مقصد اصلی انتشار</span>
                              </label>
                              <Button
                                size="sm"
                                variant="outline"
                                isLoading={channelBusyKey === `verify:${ch.platform}`}
                                onClick={() => void handleVerifyBotChannel(ch)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                بررسی و اتصال کانال
                              </Button>
                            </div>
                            {ch.platform === 'rubika' && (
                              <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-300">
                                توجه: در نسخه رسمی Rubika Bot API v3 متد استعلام دقیق مجوز ادمین (معادل getChatMember در تلگرام) وجود ندارد و getChat فقط قابل مشاهده بودن کانال را تایید می کند؛ لینک های دعوت خصوصی (joinc) پذیرفته نمی شوند و دسترسی نهایی ارسال در اولین انتشار واقعی بررسی می شود.
                              </p>
                            )}
                          </div>

                          {Array.isArray(ch.connectedChannels) && ch.connectedChannels.length > 0 && (
                            <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                              <p className="text-[11px] font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                                کانال های متصل شده
                              </p>
                              <div className="space-y-2">
                                {ch.connectedChannels.map((item) => {
                                  const st =
                                    CONNECTED_CHANNEL_STATUS_LABELS[item.status] ??
                                    CONNECTED_CHANNEL_STATUS_LABELS.error;
                                  const destNorm = (ch.destination || '').trim().toLowerCase();
                                  const isPrimary =
                                    Boolean(destNorm) &&
                                    (destNorm === (item.chatId || '').trim().toLowerCase() ||
                                      (Boolean(item.username) &&
                                        destNorm === item.username.trim().toLowerCase()));
                                  const refForRecheck = item.username || item.chatId;
                                  return (
                                    <div
                                      key={item.chatId || item.username}
                                      className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-[#0B1F3A]"
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0">
                                          <p className="truncate font-bold text-[#0B1F3A] dark:text-white">
                                            {item.title || item.username || item.chatId}
                                          </p>
                                          <p
                                            dir="ltr"
                                            className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400"
                                          >
                                            {item.username
                                              ? `${item.username}${item.chatId && item.chatId !== item.username ? ` (${item.chatId})` : ''}`
                                              : item.chatId}
                                          </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1">
                                          <Badge variant={st.variant}>{st.label}</Badge>
                                          {isPrimary && <Badge variant="gold">مقصد اصلی</Badge>}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                        {item.permissions.canPostMessages !== undefined && (
                                          <span
                                            className={
                                              item.permissions.canPostMessages
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-rose-600 dark:text-rose-400'
                                            }
                                          >
                                            ارسال پیام: {item.permissions.canPostMessages ? 'بله' : 'خیر'}
                                          </span>
                                        )}
                                        {item.permissions.canEditMessages !== undefined && (
                                          <span>
                                            ویرایش: {item.permissions.canEditMessages ? 'بله' : 'خیر'}
                                          </span>
                                        )}
                                        {item.permissions.canDeleteMessages !== undefined && (
                                          <span>
                                            حذف: {item.permissions.canDeleteMessages ? 'بله' : 'خیر'}
                                          </span>
                                        )}
                                        {item.lastVerifiedAt && (
                                          <span className="tabular-nums">
                                            تایید: {formatDateTimeFa(item.lastVerifiedAt)}
                                          </span>
                                        )}
                                      </div>

                                      {item.error && (
                                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                          {item.error}
                                        </p>
                                      )}

                                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                                        {!isPrimary && item.status === 'connected' && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            isLoading={
                                              channelBusyKey === `primary:${ch.platform}:${item.chatId}`
                                            }
                                            onClick={() =>
                                              void handleSelectPrimaryDestination(ch, item.chatId)
                                            }
                                          >
                                            تنظیم به عنوان مقصد اصلی
                                          </Button>
                                        )}
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          isLoading={
                                            channelBusyKey ===
                                            `recheck:${ch.platform}:${refForRecheck}`
                                          }
                                          onClick={() =>
                                            void handleVerifyBotChannel(ch, refForRecheck, isPrimary)
                                          }
                                        >
                                          <RefreshCw className="h-3 w-3" />
                                          بررسی مجدد
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          isLoading={
                                            channelBusyKey === `delete:${ch.platform}:${item.chatId}`
                                          }
                                          onClick={() =>
                                            void handleDisconnectBotChannel(ch, item.chatId)
                                          }
                                        >
                                          <Trash2 className="h-3 w-3 text-rose-600" />
                                          حذف
                                        </Button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Bot Commands */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                        <Bot className="h-3.5 w-3.5" />
                        <span>دستورات ربات اختصاصی</span>
                      </div>
                      <div className="space-y-2">
                        {ch.commands.map((cmd) => (
                          <div
                            key={cmd.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <code
                                dir="ltr"
                                className="font-mono font-bold text-[#0B1F3A] dark:text-white"
                              >
                                {cmd.command}
                              </code>
                              <p className="truncate text-[11px] text-slate-500">
                                {cmd.description}
                              </p>
                            </div>
                            <Switch
                              checked={cmd.enabled}
                              onChange={(val) => toggleCommand(ch.id, cmd.id, val)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                      <p className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                        آخرین گزارش:
                      </p>
                      <p className="mt-1">{ch.lastReport || 'گزارشی ثبت نشده است.'}</p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeFa(ch.lastPublishedAt)}
                      </p>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    className="w-full"
                    isLoading={savingId === ch.id}
                    onClick={() => handleSave(ch)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    ذخیره تنظیمات {PLATFORM_LABELS[ch.platform]}
                  </Button>
                </AdminSection>
              );
            })}
          </div>

          {/* Publication Jobs Status & Retry Table */}
          <AdminSection
            title="وضعیت انتشار به ازای هر ملک و مقصد (۷ وضعیت)"
            description="وضعیت های در صف، در حال ارسال، موفق، ناموفق، در انتظار حذف، حذف شده و حذف ناموفق"
            icon={<Activity className="h-4 w-4" />}
            badge={
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                {toPersianDigits(history.length)} گزارش
              </span>
            }
            persistKey="bot_publish_history"
            variant="slate"
            bodyClassName="p-0 sm:p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">بستر</th>
                    <th className="px-4 py-3">ملک</th>
                    <th className="px-4 py-3">مقصد</th>
                    <th className="px-4 py-3">وضعیت انتشار</th>
                    <th className="px-4 py-3">پیام / خطا</th>
                    <th className="px-4 py-3">زمان</th>
                    <th className="px-4 py-3">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {history.map((item) => {
                    const canRetry = item.status === 'failed' || item.status === 'delete_failed';
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-semibold">
                          {PLATFORM_LABELS[item.platform] ?? item.platform}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                            {toPersianDigits(item.propertyCode)}
                          </span>
                          <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-slate-500">
                            {item.propertyTitle}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500" dir="ltr">
                          {item.destination}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={jobBadgeVariant(item.status)}>
                            {publishStatusLabel(item.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {item.message}
                        </td>
                        <td className="px-4 py-3 text-slate-500 tabular-nums">
                          {formatDateTimeFa(item.timestamp)}
                        </td>
                        <td className="px-4 py-3">
                          {canRetry && (
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={retryingId === item.id}
                              onClick={() => handleRetryJob(item.id)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              تلاش مجدد
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminSection>
        </div>
      )}

      <Dialog
        open={Boolean(clearBotTokenTarget)}
        onClose={() => !clearingBotToken && setClearBotTokenTarget(null)}
        title="حذف توکن ربات ذخیره شده در پنل"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-xs leading-6 text-slate-600 dark:text-slate-300">
          <p>
            آیا از حذف توکن ذخیره شده برای ربات{' '}
            <strong className="text-[#0B1F3A] dark:text-white">
              {clearBotTokenTarget ? PLATFORM_LABELS[clearBotTokenTarget.platform] : ''}
            </strong>{' '}
            اطمینان دارید؟
          </p>
          {clearBotTokenTarget?.envTokenConfigured ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              پس از حذف، در صورت تنظیم بودن متغیر محیطی سرور (.env)، اتصال به صورت خودکار به توکن محیطی برمی گردد.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={clearingBotToken}
              onClick={() => setClearBotTokenTarget(null)}
            >
              انصراف
            </Button>
            <Button
              size="sm"
              variant="danger"
              isLoading={clearingBotToken}
              onClick={() => void handleConfirmClearBotToken()}
            >
              تایید و حذف توکن
            </Button>
          </div>
        </div>
      </Dialog>
    </AdminLayout>
  );
}

