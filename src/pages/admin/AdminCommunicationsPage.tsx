import React, { useEffect, useState } from 'react';
import { Activity, Bot, Eye, RefreshCw, Save, Send, Wifi } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDateTimeFa,
  formatNumberFa,
  formatToman,
  publishStatusLabel,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  Property,
  PublicationHistoryItem,
  PublishJobStatus,
  SocialChannelConfig,
} from '../../types/kashaneh';

const PLATFORM_LABELS: Record<SocialChannelConfig['platform'], string> = {
  telegram: 'تلگرام',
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
  const [sampleProp, setSampleProp] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [checkingPlatform, setCheckingPlatform] = useState<'telegram' | 'rubika' | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ch, hist, props] = await Promise.all([
        kashanehApi.listSocialChannels(),
        kashanehApi.listPublicationHistory(),
        kashanehApi.listProperties({ pageSize: 1 }),
      ]);
      setChannels(ch);
      setHistory(hist);
      setSampleProp(props.results[0] ?? null);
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
      const saved = await kashanehApi.updateSocialChannel(ch.id, {
        platform: ch.platform,
        name: ch.name,
        enabled: ch.enabled,
        destination: ch.destination,
        secondaryDestination: ch.secondaryDestination,
        autoShareFeatured: ch.autoShareFeatured,
        notifyOnPriceChange: ch.notifyOnPriceChange,
        includePriceInCaption: ch.includePriceInCaption,
        commands: ch.commands,
      });
      setChannels((prev) => prev.map((item) => (item.id === saved.id || item.platform === saved.platform ? saved : item)));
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
          `API در دسترس است اما Listener فعال نیست`,
          res.statusReason || 'برای پاسخ به /start سرویس polling را فعال کنید.',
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

  return (
    <AdminLayout
      title="ارتباطات، شبکه های اجتماعی و ربات ها"
      breadcrumb="ارتباطات، شبکه ها و ربات ها"
    >
      <SeoHead
        title="ارتباطات، شبکه ها و ربات ها | پنل کاشانه"
        description="پیکربندی کانال ها و ربات های اختصاصی تلگرام و روبیکا و وضعیت واقعی سرویس دریافت پیام."
      />

      {loading && <TableSkeleton rows={5} />}
      {!loading && error && <ErrorState description={error} onRetry={loadData} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-4 py-3 text-xs leading-6 text-[#0B1F3A] dark:text-[#E2C265]">
            وضعیت «متصل» تنها زمانی نمایش داده می شود که توکن معتبر در فایل محیطی سرور تنظیم شده، اتصال API تایید شده و سرویس دریافت پیام (Long Polling) دارای Heartbeat فعال باشد. در غیر این صورت وضعیت دقیق «قطع شده» یا «خطا» گزارش می شود.
          </div>

          {/* Channels & Dedicated Bots Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {channels.map((ch) => {
              const connInfo = CONNECTION_LABELS[ch.connectionStatus] ?? CONNECTION_LABELS.disconnected;
              return (
                <div
                  key={ch.id}
                  className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37]">
                          <Send className="h-4 w-4" />
                        </div>
                        <div>
                          <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                            {ch.name}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">
                              بستر: {PLATFORM_LABELS[ch.platform]}
                            </span>
                            <Badge variant={connInfo.variant}>{connInfo.label}</Badge>
                            {ch.botUsername && (
                              <span dir="ltr" className="font-mono text-[11px] text-slate-500">
                                @{ch.botUsername}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <Switch
                        checked={ch.enabled}
                        onChange={(enabled) => updateLocal(ch.id, { enabled })}
                        label={ch.enabled ? 'فعال' : 'متوقف'}
                      />
                    </div>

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
                          توکن سرور:{' '}
                          <strong className={ch.tokenConfigured ? 'text-emerald-600' : 'text-rose-600'}>
                            {ch.tokenConfigured ? 'تنظیم شده' : 'تنظیم نشده'}
                          </strong>
                        </div>
                        <div>
                          سرویس Listener:{' '}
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
                        <div className="col-span-2 tabular-nums">
                          آخرین پیام دریافتی:{' '}
                          {ch.lastMessageReceivedAt
                            ? formatDateTimeFa(ch.lastMessageReceivedAt)
                            : 'هنوز پیامی دریافت نشده'}
                        </div>
                      </div>
                      {ch.lastErrorMessage && (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                          آخرین خطا: {ch.lastErrorMessage}
                        </p>
                      )}
                    </div>

                    <Input
                      label="مقصد اصلی / شناسه کانال یا شماره"
                      dir="ltr"
                      value={ch.destination}
                      onChange={(e) => updateLocal(ch.id, { destination: e.target.value })}
                    />

                    <Input
                      label="مقصد دوم / گروه همکاران (اختیاری)"
                      dir="ltr"
                      value={ch.secondaryDestination ?? ''}
                      onChange={(e) => updateLocal(ch.id, { secondaryDestination: e.target.value })}
                      placeholder="شناسه یا لینک مقصد دوم"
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
                </div>
              );
            })}
          </div>

          {/* Visual Publication Preview */}
          {sampleProp && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2 text-base font-bold text-[#0B1F3A] dark:text-white">
                <Eye className="h-4 w-4 text-[#C59B27]" />
                <h2>پیش نمایش قالب انتشار پیام در کانال ها</h2>
              </div>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-7 text-slate-700 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-200">
                <p className="font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                  کد فایل: {toPersianDigits(sampleProp.code)} | {sampleProp.title}
                </p>
                <p>
                  محدوده عمومی: {sampleProp.city}، {sampleProp.district}
                </p>
                {(sampleProp.area ?? sampleProp.landArea) && (
                  <p>متراژ: {formatNumberFa(sampleProp.area ?? sampleProp.landArea ?? 0)} متر مربع</p>
                )}
                {sampleProp.price > 0 && <p>قیمت کل: {formatToman(sampleProp.price)}</p>}
                <p className="mt-1 text-slate-500">املاک کاشانه — تماس با دفتر فروش</p>
              </div>
            </div>
          )}

          {/* Publication Jobs Status & Retry Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                وضعیت انتشار به ازای هر ملک و مقصد (۷ وضعیت)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                وضعیت های در صف، در حال ارسال، موفق، ناموفق، در انتظار حذف، حذف شده و حذف ناموفق
              </p>
            </div>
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
                          {PLATFORM_LABELS[item.platform]}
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
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
