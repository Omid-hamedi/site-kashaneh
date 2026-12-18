import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  KeyRound,
  MessageSquareText,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  ChatbotAdEmojiLevel,
  ChatbotAdParagraphStyle,
  ChatbotAdToneStyle,
  ChatbotAdminSettings,
  ChatbotLogsResponse,
  ChatbotProvider,
  ChatbotSuggestedQuestion,
  ChatbotTestResult,
} from '../../types/kashaneh';

const DEFAULT_KASHANEH_SYSTEM_PROMPT =
  'شما دستیار هوشمند رسمی «املاک کاشانه» هستید و به زبان فارسی محترمانه، دقیق و شفاف پاسخ می دهید. سلام و احوال پرسی و سوالات درباره املاک، خرید، فروش، رهن، اجاره، متراژ، محدوده، مدارک سند و فایل های موجود کاشانه را راهنمایی کنید. در صورت پرسش درباره موضوعات کاملا نامرتبط با املاک، مودبانه توضیح دهید که فقط در حوزه املاک کاشانه پاسخگو هستید.';

const DEFAULT_AD_PROMPT_MASTER =
  'متن آگهی ملک را با لحن حرفه ای، خوانا و منظم بازنویسی کن. تمام اعداد، قیمت ها، متراژ، تعداد اتاق، طبقه، کد ملک، آدرس محدوده و شماره تماس را دقیقا بدون تغییر یا حذف حفظ کن.';

const DEFAULT_DIVAR_PROMPT_MASTER =
  'متن آگهی را اختصاصا برای انتشار در پلتفرم دیوار آماده و بازنویسی کن: تیتر کوتاه، گویا و بدون اغراق، بندبندی شفاف با بولت های منظم، بدون ایموجی اضافی یا لینک و تبلیغات مزاحم، و با حفظ دقیق تمام اعداد، قیمت، متراژ و مشخصات فنی ملک.';

const DEFAULT_AD_PROMPT_STRUCTURE = [
  'عنوان جذاب و معرفی کوتاه ملک',
  'کد ملک، نوع معامله و محدوده جغرافیایی',
  'متراژ، تعداد اتاق و مشخصات فنی',
  'شرایط قیمت یا رهن و اجاره',
  'امکانات و مزایای شاخص',
  'فراخوان تماس با دفتر املاک کاشانه',
];

const PROVIDER_DEFAULTS: Record<ChatbotProvider, { baseUrl: string; model: string }> = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.5-flash-lite',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
  },
  custom: {
    baseUrl: '',
    model: '',
  },
};

export function AdminChatbotSettingsPage() {
  const { showToast } = useToast();

  const [settings, setSettings] = useState<ChatbotAdminSettings | null>(null);
  const [logsData, setLogsData] = useState<ChatbotLogsResponse | null>(null);
  const [suggestedQuestions, setSuggestedQuestions] = useState<ChatbotSuggestedQuestion[]>([]);
  const [questionDrafts, setQuestionDrafts] = useState<Record<string, string>>({});
  const [newQuestionText, setNewQuestionText] = useState('');
  const [creatingQuestion, setCreatingQuestion] = useState(false);
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [newStructureItem, setNewStructureItem] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingAdPrompt, setSavingAdPrompt] = useState(false);
  const [savingDivarPrompt, setSavingDivarPrompt] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ChatbotTestResult | null>(null);

  const syncQuestionState = (list: ChatbotSuggestedQuestion[]) => {
    const sorted = [...list].sort((a, b) => a.sortOrder - b.sortOrder);
    setSuggestedQuestions(sorted);
    const nextDrafts: Record<string, string> = {};
    for (const q of sorted) {
      nextDrafts[q.id] = q.questionText;
    }
    setQuestionDrafts(nextDrafts);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, logs, questions] = await Promise.all([
        kashanehApi.getAdminChatbotSettings(),
        kashanehApi.listAdminChatbotLogs(),
        kashanehApi.listAdminSuggestedQuestions(),
      ]);
      setSettings(cfg);
      setLogsData(logs);
      syncQuestionState(questions);
    } catch (err) {
      showToast(
        'خطا در بارگذاری تنظیمات',
        err instanceof Error ? err.message : 'دریافت تنظیمات چت بات ناموفق بود.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleProviderChange = (nextProvider: ChatbotProvider) => {
    if (!settings) return;
    const preset = PROVIDER_DEFAULTS[nextProvider];
    setSettings({
      ...settings,
      provider: nextProvider,
      apiBaseUrl: preset.baseUrl || settings.apiBaseUrl,
      modelName: preset.model || settings.modelName,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateAdminChatbotSettings({
        enabled: settings.enabled,
        provider: settings.provider,
        apiBaseUrl: settings.apiBaseUrl,
        apiKey: apiKeyInput.trim() || undefined,
        modelName: settings.modelName,
        maxTokens: settings.maxTokens,
        rateLimitPerMinute: settings.rateLimitPerMinute,
        rateLimitPerDay: settings.rateLimitPerDay,
        welcomeMessage: settings.welcomeMessage,
        systemPrompt: settings.systemPrompt,
        adPromptMaster: settings.adPromptMaster,
        divarPromptMaster: settings.divarPromptMaster,
        adPromptEmojiLevel: settings.adPromptEmojiLevel,
        adPromptParagraphStyle: settings.adPromptParagraphStyle,
        adPromptToneStyle: settings.adPromptToneStyle,
        adPromptStructure: settings.adPromptStructure,
      });
      setSettings(updated);
      setApiKeyInput('');
      showToast('تنظیمات ذخیره شد', 'پیکربندی چت بات هوشمند با موفقیت بروزرسانی شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'ذخیره تغییرات با خطا مواجه شد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingAdPrompt(true);
    try {
      const cleanedStructure = settings.adPromptStructure.map((s) => s.trim()).filter(Boolean);
      const updated = await kashanehApi.updateAdminChatbotSettings({
        adPromptMaster: settings.adPromptMaster,
        adPromptEmojiLevel: settings.adPromptEmojiLevel,
        adPromptParagraphStyle: settings.adPromptParagraphStyle,
        adPromptToneStyle: settings.adPromptToneStyle,
        adPromptStructure:
          cleanedStructure.length > 0 ? cleanedStructure : DEFAULT_AD_PROMPT_STRUCTURE,
      });
      setSettings(updated);
      showToast(
        'پرامپت آماده سازی آگهی ذخیره شد',
        'قواعد بهینه سازی متن آگهی برای چت بات و قالب های آگهی اعمال گردید.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره پرامپت آگهی',
        err instanceof Error ? err.message : 'ذخیره تنظیمات با خطا مواجه شد.',
        'error'
      );
    } finally {
      setSavingAdPrompt(false);
    }
  };

  const handleSaveDivarPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingDivarPrompt(true);
    try {
      const updated = await kashanehApi.updateAdminChatbotSettings({
        divarPromptMaster: settings.divarPromptMaster,
      });
      setSettings(updated);
      showToast(
        'پرامپت دیوار ذخیره شد',
        'تنظیمات اختصاصی تولید آگهی «مخصوص دیوار» با موفقیت بروزرسانی گردید.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره پرامپت دیوار',
        err instanceof Error ? err.message : 'ذخیره تنظیمات با خطا مواجه شد.',
        'error'
      );
    } finally {
      setSavingDivarPrompt(false);
    }
  };

  const handleMoveStructureItem = (idx: number, delta: -1 | 1) => {
    if (!settings) return;
    const target = idx + delta;
    if (target < 0 || target >= settings.adPromptStructure.length) return;
    const next = [...settings.adPromptStructure];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSettings({ ...settings, adPromptStructure: next });
  };

  const handleAddStructureItem = () => {
    if (!settings) return;
    const clean = newStructureItem.trim();
    if (!clean) return;
    setSettings({
      ...settings,
      adPromptStructure: [...settings.adPromptStructure, clean],
    });
    setNewStructureItem('');
  };

  const handleClearKey = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateAdminChatbotSettings({
        clearApiKey: true,
        enabled: false,
      });
      setSettings(updated);
      setApiKeyInput('');
      showToast('کلید پاک شد', 'کلید API قبلی حذف و سرویس چت بات موقتا غیرفعال شد.', 'info');
    } catch (err) {
      showToast(
        'خطا در حذف کلید',
        err instanceof Error ? err.message : 'حذف کلید ناموفق بود.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!settings) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await kashanehApi.testAdminChatbotConnection({
        provider: settings.provider,
        apiBaseUrl: settings.apiBaseUrl,
        apiKey: apiKeyInput.trim() || undefined,
        modelName: settings.modelName,
      });
      setTestResult(res);
      await loadAll();
      if (res.ok) {
        showToast('اتصال برقرار است', 'درخواست آزمایشی با موفقیت پاسخ دریافت کرد.', 'success');
      } else {
        showToast('خطا در اتصال آزمایشی', res.error || 'پاسخی از سرویس دریافت نشد.', 'error');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تست اتصال با خطا مواجه شد.';
      setTestResult({ ok: false, status: 'error', error: message });
      showToast('خطا در آزمایش اتصال', message, 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newQuestionText.trim();
    if (clean.length < 3) {
      showToast('متن کوتاه است', 'متن سؤال پیشنهادی باید حداقل ۳ کاراکتر باشد.', 'error');
      return;
    }
    setCreatingQuestion(true);
    try {
      const created = await kashanehApi.createSuggestedQuestion(clean, true);
      syncQuestionState([...suggestedQuestions, created]);
      setNewQuestionText('');
      showToast('سؤال پیشنهادی اضافه شد', created.questionText, 'success');
    } catch (err) {
      showToast(
        'خطا در افزودن سؤال',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setCreatingQuestion(false);
    }
  };

  const handleUpdateQuestionText = async (item: ChatbotSuggestedQuestion) => {
    const clean = (questionDrafts[item.id] ?? '').trim();
    if (clean.length < 3) {
      showToast('متن کوتاه است', 'متن سؤال نباید کمتر از ۳ کاراکتر باشد.', 'error');
      return;
    }
    setBusyQuestionId(item.id);
    try {
      const updated = await kashanehApi.updateSuggestedQuestion(item.id, { questionText: clean });
      syncQuestionState(suggestedQuestions.map((q) => (q.id === item.id ? updated : q)));
      showToast('سؤال ویرایش شد', updated.questionText, 'success');
    } catch (err) {
      showToast('خطا در ویرایش', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleToggleQuestionActive = async (item: ChatbotSuggestedQuestion, nextActive: boolean) => {
    setBusyQuestionId(item.id);
    try {
      const updated = await kashanehApi.updateSuggestedQuestion(item.id, { isActive: nextActive });
      syncQuestionState(suggestedQuestions.map((q) => (q.id === item.id ? updated : q)));
    } catch (err) {
      showToast('خطا در تغییر وضعیت', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleMoveQuestion = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= suggestedQuestions.length) return;
    const reordered = [...suggestedQuestions];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    syncQuestionState(reordered.map((q, idx) => ({ ...q, sortOrder: idx + 1 })));
    try {
      const serverList = await kashanehApi.reorderSuggestedQuestions(reordered.map((q) => q.id));
      syncQuestionState(serverList);
    } catch (err) {
      showToast('خطا در تغییر ترتیب', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
      await loadAll();
    }
  };

  const handleDeleteQuestion = async (item: ChatbotSuggestedQuestion) => {
    setBusyQuestionId(item.id);
    try {
      await kashanehApi.deleteSuggestedQuestion(item.id);
      syncQuestionState(suggestedQuestions.filter((q) => q.id !== item.id));
      showToast('سؤال حذف شد', item.questionText, 'info');
    } catch (err) {
      showToast('خطا در حذف', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setBusyQuestionId(null);
    }
  };

  const statusBadge = () => {
    if (!settings) return null;
    switch (settings.lastConnectionStatus) {
      case 'connected':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            متصل و آماده
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            خطای اتصال
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Activity className="h-3.5 w-3.5" />
            آزمایش نشده
          </span>
        );
    }
  };

  return (
    <AdminLayout
      title="تنظیمات چت بات هوشمند"
      breadcrumb="تنظیمات چت بات"
      actions={
        <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          بروزرسانی
        </Button>
      }
    >
      {loading || !settings ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
          <p className="text-sm text-slate-500">در حال بارگذاری تنظیمات چت بات...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500">وضعیت کلی سرویس</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-base font-extrabold text-[#0B1F3A] dark:text-white">
                  {settings.enabled ? 'فعال برای اعضا' : 'غیرفعال'}
                </span>
                <Bot className="h-5 w-5 text-[#C59B27]" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500">وضعیت اتصال API</p>
              <div className="mt-2">{statusBadge()}</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500">کلید API ذخیره شده</p>
              <p className="mt-2 text-sm font-bold text-[#0B1F3A] dark:text-white" dir="ltr">
                {settings.hasApiKey ? settings.apiKeyMasked || 'ثبت شده' : 'ثبت نشده'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <p className="text-xs text-slate-500">آمار گفتگو و خطاها</p>
              <p className="mt-2 text-sm font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(logsData?.summary.successfulChatRequests ?? 0)} پاسخ موفق /{' '}
                {formatNumberFa(logsData?.summary.failedEvents ?? 0)} خطا
              </p>
            </div>
          </div>

          {/* Main Chatbot Provider & Prompt Form */}
          <form onSubmit={handleSave}>
            <AdminSection
              title="پیکربندی سرویس دهنده هوش مصنوعی و کلید API"
              description="کلید API فقط در سمت سرور نگهداری می شود و از طریق محیط اجرایی (GEMINI_API_KEY یا تنظیمات امن سرور) به مدل واقعی متصل می گردد."
              icon={<KeyRound className="h-4 w-4" />}
              persistKey="chatbot_provider_config"
              variant="default"
              bodyClassName="space-y-6"
              headerActions={
                <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0B1F3A] dark:border-slate-700 dark:bg-[#060F1D] dark:text-white">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                    className="h-4 w-4 accent-[#C59B27]"
                  />
                  فعال سازی چت بات هوشمند در سایت
                </label>
              }
            >

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Select
                label="سرویس دهنده (AI Provider)"
                value={settings.provider}
                onChange={(e) => handleProviderChange(e.target.value as ChatbotProvider)}
              >
                <option value="gemini">Google Gemini (SDK رسمی گوگل)</option>
                <option value="openai">OpenAI (Chat Completions)</option>
                <option value="openrouter">OpenRouter</option>
                <option value="custom">وب سرویس اختصاصی سازگار (Custom HTTPS)</option>
              </Select>

              <Input
                label="نام مدل (Model Name)"
                dir="ltr"
                placeholder="gemini-3.5-flash-lite"
                value={settings.modelName}
                onChange={(e) => setSettings({ ...settings, modelName: e.target.value })}
              />

              <Input
                label="آدرس پایه وب سرویس (API Base URL)"
                dir="ltr"
                placeholder="https://generativelanguage.googleapis.com/v1beta"
                value={settings.apiBaseUrl}
                onChange={(e) => setSettings({ ...settings, apiBaseUrl: e.target.value })}
              />

              <div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Input
                      label={
                        settings.hasApiKey
                          ? `کلید API جدید (کلید فعلی: ${settings.apiKeyMasked})`
                          : 'کلید API سرویس هوش مصنوعی'
                      }
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      placeholder={
                        settings.hasApiKey
                          ? 'برای حفظ کلید فعلی، خالی بگذارید'
                          : 'کلید API را وارد کنید...'
                      }
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                    />
                  </div>
                  {settings.hasApiKey && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleClearKey()}
                      title="حذف کلید ذخیره شده"
                      className="h-10 shrink-0 text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="حداکثر طول پاسخ (Max Tokens)"
                type="number"
                min={64}
                max={4096}
                dir="ltr"
                value={String(settings.maxTokens)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    maxTokens: Math.max(64, Number(e.target.value) || 900),
                  })
                }
              />
              <Input
                label="سقف پیام در دقیقه (هر کاربر)"
                type="number"
                min={1}
                max={120}
                dir="ltr"
                value={String(settings.rateLimitPerMinute)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    rateLimitPerMinute: Math.max(1, Number(e.target.value) || 12),
                  })
                }
              />
              <Input
                label="سقف پیام روزانه (هر کاربر)"
                type="number"
                min={1}
                max={5000}
                dir="ltr"
                value={String(settings.rateLimitPerDay)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    rateLimitPerDay: Math.max(1, Number(e.target.value) || 100),
                  })
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Textarea
                label="پیام خوش آمدگویی در صفحه چت بات"
                rows={4}
                value={settings.welcomeMessage}
                onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })}
              />
              <div className="space-y-2">
                <Textarea
                  label="دستورالعمل سیستمی و محدودیت دامنه کاشانه (System Prompt)"
                  rows={4}
                  value={settings.systemPrompt}
                  onChange={(e) => setSettings({ ...settings, systemPrompt: e.target.value })}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, systemPrompt: DEFAULT_KASHANEH_SYSTEM_PROMPT })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#C59B27] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازگردانی پرامپت استاندارد دامنه کاشانه
                  </button>
                </div>
              </div>
            </div>

            {settings.lastErrorMessage && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                <strong>آخرین خطای ثبت شده:</strong> {settings.lastErrorMessage}
              </div>
            )}

            {testResult && (
              <div
                className={cn(
                  'rounded-xl border px-4 py-3 text-xs leading-6',
                  testResult.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200'
                )}
              >
                {testResult.ok ? (
                  <div className="space-y-1">
                    <p className="font-bold">
                      آزمایش اتصال موفق (تاخیر: {formatNumberFa(testResult.latencyMs ?? 0)} میلی ثانیه)
                    </p>
                    {testResult.sampleReply && <p>پاسخ نمونه: {testResult.sampleReply}</p>}
                  </div>
                ) : (
                  <p>
                    <strong>خطا در آزمایش اتصال:</strong> {testResult.error}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" variant="gold" isLoading={saving}>
                <Save className="h-4 w-4" />
                ذخیره تنظیمات چت بات
              </Button>
              <Button
                type="button"
                variant="outline"
                isLoading={testing}
                onClick={() => void handleTestConnection()}
              >
                <Send className="h-4 w-4" />
                ارسال درخواست آزمایشی (تست اتصال)
              </Button>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <KeyRound className="h-3.5 w-3.5" />
                پاسخ ها بر اساس آگهی های فعال واقعی سامانه تولید می شوند.
              </span>
            </div>
            </AdminSection>
          </form>

          {/* Specialized Ad Preparation Prompt Drawer */}
          <form onSubmit={handleSaveAdPrompt}>
            <AdminSection
              title="پرامپت تخصصی آماده سازی آگهی"
              description="تنظیمات لحن، ایموجی، بندبندی و ساختار بخش ها برای دکمه «بهینه سازی با چت بات هوشمند» در قالب های آگهی."
              icon={<Sparkles className="h-4 w-4" />}
              persistKey="chatbot_ad_polish_prompt"
              variant="gold"
              bodyClassName="space-y-5"
            >
              <div className="space-y-2">
                <Textarea
                  label="پرامپت اصلی آماده سازی آگهی"
                  rows={4}
                  value={settings.adPromptMaster}
                  onChange={(e) => setSettings({ ...settings, adPromptMaster: e.target.value })}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, adPromptMaster: DEFAULT_AD_PROMPT_MASTER })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#C59B27] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازگردانی پرامپت پیش فرض آگهی
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Select
                  label="سطح استفاده از ایموجی"
                  value={settings.adPromptEmojiLevel}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      adPromptEmojiLevel: e.target.value as ChatbotAdEmojiLevel,
                    })
                  }
                >
                  <option value="none">بدون ایموجی</option>
                  <option value="balanced">متعادل و حرفه ای</option>
                  <option value="high">پرانرژی و جذاب</option>
                </Select>

                <Select
                  label="فاصله گذاری پاراگراف ها"
                  value={settings.adPromptParagraphStyle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      adPromptParagraphStyle: e.target.value as ChatbotAdParagraphStyle,
                    })
                  }
                >
                  <option value="compact">فشرده (تک خطی)</option>
                  <option value="balanced">متعادل و استاندارد</option>
                  <option value="spacious">باز با خط خالی بین بخش ها</option>
                </Select>

                <Select
                  label="لحن نگارش آگهی"
                  value={settings.adPromptToneStyle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      adPromptToneStyle: e.target.value as ChatbotAdToneStyle,
                    })
                  }
                >
                  <option value="formal">رسمی و کارشناسی</option>
                  <option value="persuasive">فروش محور و ترغیبی</option>
                  <option value="luxury">لوکس و ممتاز</option>
                </Select>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                    ساختار ترتیبی بخش های آگهی
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        adPromptStructure: [...DEFAULT_AD_PROMPT_STRUCTURE],
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#C59B27] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازگردانی ساختار پیش فرض
                  </button>
                </div>

                <div className="space-y-2">
                  {settings.adPromptStructure.map((sec, idx) => (
                    <div
                      key={`${idx}-${sec.slice(0, 12)}`}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-[#060F1D]"
                    >
                      <span className="w-6 text-center text-[11px] font-bold text-slate-400 tabular-nums">
                        {formatNumberFa(idx + 1)}
                      </span>
                      <input
                        type="text"
                        value={sec}
                        onChange={(e) => {
                          const next = [...settings.adPromptStructure];
                          next[idx] = e.target.value;
                          setSettings({ ...settings, adPromptStructure: next });
                        }}
                        className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveStructureItem(idx, -1)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        aria-label="بالا"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === settings.adPromptStructure.length - 1}
                        onClick={() => handleMoveStructureItem(idx, 1)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        aria-label="پایین"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={settings.adPromptStructure.length <= 1}
                        onClick={() =>
                          setSettings({
                            ...settings,
                            adPromptStructure: settings.adPromptStructure.filter((_, i) => i !== idx),
                          })
                        }
                        className="cursor-pointer rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 disabled:opacity-30 dark:hover:bg-rose-950/40"
                        aria-label="حذف بخش"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newStructureItem}
                    onChange={(e) => setNewStructureItem(e.target.value)}
                    placeholder="عنوان بخش جدید در ساختار آگهی (مثال: شرایط دسترسی و حمل و نقل)..."
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={handleAddStructureItem}>
                    <Plus className="h-4 w-4" />
                    افزودن بخش
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">
                  حفظ خودکار تمامی قیمت ها، متراژ، کد ملک و مشخصات فنی در بهینه سازی آگهی فعال است.
                </span>
                <Button type="submit" variant="gold" isLoading={savingAdPrompt}>
                  <Save className="h-4 w-4" />
                  ذخیره پرامپت تخصصی آگهی
                </Button>
              </div>
            </AdminSection>
          </form>

          {/* Dedicated Divar Platform Prompt Drawer (Completely Independent from General Ad Prompt) */}
          <form onSubmit={handleSaveDivarPrompt}>
            <AdminSection
              title="پرامپت دیوار (اختصاصی پلتفرم دیوار)"
              description="دستورالعمل مستقل برای دکمه «مخصوص دیوار» در بخش قالب های آگهی؛ بدون تغییر یا تداخل با پرامپت عمومی بهینه سازی آگهی."
              icon={<Sparkles className="h-4 w-4" />}
              persistKey="chatbot_divar_prompt"
              variant="sky"
              bodyClassName="space-y-4"
            >
              <div className="space-y-2">
                <Textarea
                  label="پرامپت اختصاصی آماده سازی آگهی دیوار"
                  rows={4}
                  value={settings.divarPromptMaster}
                  onChange={(e) => setSettings({ ...settings, divarPromptMaster: e.target.value })}
                  placeholder="دستورالعمل اختصاصی نگارش تیتر، بندبندی و سبک مناسب آگهی در دیوار..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, divarPromptMaster: DEFAULT_DIVAR_PROMPT_MASTER })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#C59B27] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازگردانی به حالت پیش فرض
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">
                  این پرامپت فقط هنگام کلیک بر دکمه «مخصوص دیوار» اعمال می شود و با سایر قالب ها تداخل ندارد.
                </span>
                <Button type="submit" variant="gold" isLoading={savingDivarPrompt}>
                  <Save className="h-4 w-4" />
                  ذخیره پرامپت دیوار
                </Button>
              </div>
            </AdminSection>
          </form>

          {/* Suggested Questions CRUD Management */}
          <AdminSection
            title="مدیریت سؤالات پیشنهادی چت بات"
            description="این سؤالات در صفحه چت بات کاربران نمایش داده می شوند و با یک کلیک ارسال می شوند."
            icon={<MessageSquareText className="h-4 w-4" />}
            badge={
              <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums dark:bg-amber-900/40 dark:text-amber-300">
                {formatNumberFa(suggestedQuestions.length)} مورد ثبت شده
              </span>
            }
            persistKey="chatbot_suggested_questions"
            variant="gold"
            bodyClassName="space-y-5"
          >

            <form onSubmit={handleCreateQuestion} className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
                placeholder="متن سؤال پیشنهادی جدید را بنویسید (مثال: آپارتمان دو خوابه در ولیعصر معرفی کن)..."
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
              />
              <Button type="submit" isLoading={creatingQuestion}>
                <Plus className="h-4 w-4" />
                افزودن سؤال
              </Button>
            </form>

            {suggestedQuestions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                هنوز سؤال پیشنهادی تعریف نشده است.
              </p>
            ) : (
              <div className="space-y-2.5">
                {suggestedQuestions.map((item, idx) => {
                  const draft = questionDrafts[item.id] ?? item.questionText;
                  const dirty = draft.trim() !== item.questionText;
                  const isBusy = busyQuestionId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]"
                    >
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleMoveQuestion(idx, -1)}
                          disabled={idx === 0 || isBusy}
                          aria-label="انتقال به بالا"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveQuestion(idx, 1)}
                          disabled={idx === suggestedQuestions.length - 1 || isBusy}
                          aria-label="انتقال به پایین"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setQuestionDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-white"
                      />

                      <div className="flex items-center gap-2">
                        {dirty && (
                          <Button
                            type="button"
                            size="sm"
                            isLoading={isBusy}
                            onClick={() => void handleUpdateQuestionText(item)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            ثبت
                          </Button>
                        )}
                        <Switch
                          checked={item.isActive}
                          disabled={isBusy}
                          onChange={(val) => void handleToggleQuestionActive(item, val)}
                          label={item.isActive ? 'فعال' : 'مخفی'}
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteQuestion(item)}
                          aria-label="حذف سؤال پیشنهادی"
                          className="cursor-pointer rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </AdminSection>

          {/* Usage & Connection Error Logs */}
          <AdminSection
            title="گزارش استفاده و خطاهای اتصال چت بات"
            description="تاریخچه آخرین درخواست های مدل هوش مصنوعی، زمان پاسخ و خطاهای احتمالی."
            icon={<Activity className="h-4 w-4" />}
            badge={
              logsData ? (
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                  {formatNumberFa(logsData.results.length)} رویداد
                </span>
              ) : undefined
            }
            persistKey="chatbot_usage_logs"
            variant="slate"
            defaultOpen={false}
          >
            {!logsData || logsData.results.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز رویدادی برای چت بات ثبت نشده است.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2.5 pl-3">زمان</th>
                      <th className="py-2.5 px-3">کاربر / اپراتور</th>
                      <th className="py-2.5 px-3">رویداد</th>
                      <th className="py-2.5 px-3">مدل</th>
                      <th className="py-2.5 px-3">وضعیت</th>
                      <th className="py-2.5 pr-3">جزئیات / خطا</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {logsData.results.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pl-3 whitespace-nowrap tabular-nums text-slate-500">
                          {formatDateTimeFa(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200">
                          {log.userLabel || '-'}
                        </td>
                        <td className="py-2.5 px-3">{log.eventType}</td>
                        <td className="py-2.5 px-3" dir="ltr">
                          {log.modelName || '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={cn(
                              'rounded-lg px-2 py-0.5 text-[11px] font-semibold',
                              log.status === 'success'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            )}
                          >
                            {log.status === 'success' ? 'موفق' : 'ناموفق'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-500">
                          {log.errorDetail ||
                            (log.latencyMs > 0
                              ? `${formatNumberFa(log.latencyMs)} ms`
                              : 'ثبت شد')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminSection>
        </div>
      )}
    </AdminLayout>
  );
}
