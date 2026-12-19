import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Edit3,
  History,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Dialog } from '../../components/ui/Dialog';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  ChatbotAdDraft,
  ChatbotConversationItem,
  ChatbotMessageItem,
  ChatbotPublicConfig,
  ChatbotSuggestedQuestion,
} from '../../types/kashaneh';

const INTERNAL_ROUTE_LABELS: Record<string, string> = {
  '/properties': 'مشاهده همه ملک ها',
  '/properties/special': 'ملک های ویژه',
  '/submit-ad': 'ثبت آگهی ملک',
  '/tools': 'ابزارهای محاسباتی و کمیسیون',
  '/contact': 'تماس با املاک کاشانه',
  '/about': 'درباره املاک کاشانه',
};

function renderAssistantContent(content: string) {
  const parts = content.split(/(\/(?:properties(?:\/[^\s)]*)?|submit-ad|tools|contact|about))/g);
  return parts.map((part, idx) => {
    if (part.startsWith('/') && /^\/(?:properties|submit-ad|tools|contact|about)/.test(part)) {
      const cleanRoute = part.replace(/[.,،!؟]+$/, '');
      const label = INTERNAL_ROUTE_LABELS[cleanRoute] ?? cleanRoute;
      return (
        <Link
          key={`${cleanRoute}-${idx}`}
          to={cleanRoute}
          className="mx-1 inline-flex items-center rounded-lg border border-[#C59B27]/50 bg-[#C59B27]/15 px-2 py-0.5 text-xs font-bold text-[#0B1F3A] underline-offset-2 hover:bg-[#C59B27]/25 dark:text-[#E2C265]"
        >
          {label}
        </Link>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function ChatbotPage() {
  const { user, isAuthenticated, canAccessAdmin, hasPermission } = useAuth();
  const { showToast } = useToast();

  const canEditDraft =
    canAccessAdmin &&
    (hasPermission('ad_templates') || hasPermission('properties') || hasPermission('bots'));
  const canPublishDraft = canAccessAdmin && hasPermission('bots') && hasPermission('properties');

  const [config, setConfig] = useState<ChatbotPublicConfig | null>(null);
  const [suggestedQuestions, setSuggestedQuestions] = useState<ChatbotSuggestedQuestion[]>([]);
  const [conversations, setConversations] = useState<ChatbotConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatbotMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);

  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [historyOpenMobile, setHistoryOpenMobile] = useState(false);

  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftEditBuffer, setDraftEditBuffer] = useState<string>('');
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);
  const [publishConfirmState, setPublishConfirmState] = useState<{
    messageId: string;
    draft: ChatbotAdDraft;
    platform: 'telegram' | 'telegram_supplemental' | 'rubika';
  } | null>(null);
  const [publishingDraft, setPublishingDraft] = useState(false);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    window.requestAnimationFrame(() => {
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      }
    });
  };

  const loadChatbotData = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setLoadingInit(false);
      return;
    }
    setLoadingInit(true);
    setApiError(null);
    try {
      const [cfg, questions, convList] = await Promise.all([
        kashanehApi.getChatbotConfig(),
        kashanehApi.listSuggestedQuestions().catch(() => [] as ChatbotSuggestedQuestion[]),
        kashanehApi.listChatbotConversations(),
      ]);
      setConfig(cfg);
      setSuggestedQuestions(questions.filter((q) => q.isActive));
      setConversations(convList);
      if (convList.length > 0) {
        const firstId = convList[0].id;
        setActiveConvId(firstId);
        const detail = await kashanehApi.getChatbotConversation(firstId);
        setMessages(detail.messages ?? []);
      } else {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات مشاور هوشمند کاشانه');
    } finally {
      setLoadingInit(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    void loadChatbotData();
  }, [loadChatbotData]);

  const handleSelectConversation = async (convId: string) => {
    if (!user) return;
    setHistoryOpenMobile(false);
    setActiveConvId(convId);
    setLoadingThread(true);
    setApiError(null);
    setLastFailedMessage(null);
    try {
      const detail = await kashanehApi.getChatbotConversation(convId);
      setMessages(detail.messages ?? []);
      scrollToBottom();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'خطا در دریافت تاریخچه گفتگو');
    } finally {
      setLoadingThread(false);
    }
  };

  const handleNewConversation = async () => {
    if (!user) return;
    setHistoryOpenMobile(false);
    setApiError(null);
    setLastFailedMessage(null);
    try {
      const created = await kashanehApi.createChatbotConversation('گفتگوی جدید');
      setConversations((prev) => [created, ...prev]);
      setActiveConvId(created.id);
      setMessages([]);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'خطا در ایجاد گفتگوی جدید');
    }
  };

  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    try {
      await kashanehApi.deleteChatbotConversation(convId);
      const nextList = conversations.filter((c) => c.id !== convId);
      setConversations(nextList);
      if (activeConvId === convId) {
        if (nextList.length > 0) {
          void handleSelectConversation(nextList[0].id);
        } else {
          setActiveConvId(null);
          setMessages([]);
        }
      }
      showToast('گفتگو حذف شد', 'مکالمه انتخاب شده با موفقیت پاک شد.', 'info');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'خطا در حذف گفتگو');
    }
  };

  const handleSend = async (overrideText?: string) => {
    const clean = (overrideText ?? inputText).trim();
    if (!clean || sending || !user) return;

    setSending(true);
    setApiError(null);
    setLastFailedMessage(null);
    if (!overrideText) setInputText('');

    const optimisticUserMsg: ChatbotMessageItem = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: clean,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    scrollToBottom();

    try {
      const res = await kashanehApi.sendChatbotMessage({
        conversationId: activeConvId ?? undefined,
        message: clean,
        userLabel: user.phone || user.username || user.fullName,
      });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        res.userMessage,
        res.assistantMessage,
      ]);
      setActiveConvId(res.conversation.id);
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== res.conversation.id);
        return [res.conversation, ...filtered];
      });
      scrollToBottom();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      if (!overrideText) setInputText(clean);
      setLastFailedMessage(clean);
      const msg =
        err instanceof Error ? err.message : 'خطا در دریافت پاسخ از سرویس مشاور هوشمند کاشانه.';
      setApiError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleCopyDraft = async (draft: ChatbotAdDraft) => {
    const text = draft.effectiveText || draft.editedText || draft.renderedText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraftId(draft.id);
      showToast('کپی شد', 'متن پیش نویس آگهی در کلیپ بورد کپی شد.', 'success');
      window.setTimeout(() => setCopiedDraftId((curr) => (curr === draft.id ? null : curr)), 2000);
    } catch {
      showToast('خطا در کپی', 'دسترسی به کلیپ بورد در مرورگر مجاز نیست.', 'error');
    }
  };

  const handleSaveDraftEdit = async (messageId: string, draft: ChatbotAdDraft) => {
    const clean = draftEditBuffer.trim();
    if (!clean) {
      showToast('متن خالی است', 'متن آگهی نمی تواند خالی باشد.', 'error');
      return;
    }
    setSavingDraftId(draft.id);
    try {
      const updated = await kashanehApi.updateChatbotAdDraft(draft.id, clean);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, adDraft: updated } : m))
      );
      setEditingDraftId(null);
      showToast('پیش نویس ذخیره شد', 'تغییرات متن آگهی با موفقیت اعمال گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره پیش نویس',
        err instanceof Error ? err.message : 'ذخیره تغییرات انجام نشد.',
        'error'
      );
    } finally {
      setSavingDraftId(null);
    }
  };

  const handleConfirmPublishDraft = async () => {
    if (!publishConfirmState) return;
    const { messageId, draft, platform } = publishConfirmState;
    setPublishingDraft(true);
    try {
      const currentText =
        editingDraftId === draft.id && draftEditBuffer.trim()
          ? draftEditBuffer.trim()
          : draft.effectiveText || draft.editedText || draft.renderedText;
      const res = await kashanehApi.publishChatbotAdDraft(draft.id, {
        platform,
        confirm: true,
        editedText: currentText,
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, adDraft: res.draft } : m))
      );
      setPublishConfirmState(null);
      showToast(
        'آگهی منتشر شد',
        `پیش نویس آگهی با موفقیت در ${
          platform === 'telegram'
            ? 'تلگرام'
            : platform === 'telegram_supplemental'
              ? 'تلگرام مکمل (Telethon)'
              : 'روبیکا'
        } (${res.destination || '-'}) منتشر گردید.`,
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در انتشار آگهی',
        err instanceof Error ? err.message : 'انتشار در بستر انتخابی انجام نشد.',
        'error'
      );
    } finally {
      setPublishingDraft(false);
    }
  };

  const renderSidebarList = () => (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 p-4 dark:border-slate-800">
        <Button variant="gold" className="w-full" onClick={handleNewConversation}>
          <MessageSquarePlus className="h-4 w-4" />
          گفتگوی جدید
        </Button>
      </div>
      <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-slate-400">
            هنوز گفتگویی ثبت نشده است.
          </p>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConvId;
            return (
              <div
                key={conv.id}
                role="button"
                tabIndex={0}
                onClick={() => void handleSelectConversation(conv.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    void handleSelectConversation(conv.id);
                  }
                }}
                className={cn(
                  'group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs transition-colors',
                  isActive
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#11223D]'
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{conv.title}</p>
                  <p
                    className={cn(
                      'mt-0.5 text-[10px] tabular-nums',
                      isActive ? 'opacity-80' : 'text-slate-400'
                    )}
                  >
                    {formatDateTimeFa(conv.lastMessageAt)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="حذف گفتگو"
                  onClick={(e) => void handleDeleteConversation(conv.id, e)}
                  className={cn(
                    'rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100',
                    isActive
                      ? 'hover:bg-white/15'
                      : 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  )}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <PublicLayout hideFooter lockViewport>
      <SeoHead
        title="مشاور هوشمند کاشانه | املاک کاشانه"
        description="مشاور هوشمند کاشانه ویژه کاربران عضو جهت پرسش و پاسخ واقعی درباره املاک، خرید، فروش، رهن و اجاره."
        canonicalPath="/chatbot"
        noIndex
      />

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#C59B27] shadow-xs dark:bg-[#13294B]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#0B1F3A] sm:text-2xl dark:text-white">
                مشاور هوشمند کاشانه
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                پاسخگویی واقعی بر اساس آگهی های فعال کاشانه و راهنمای تخصصی معاملات ملکی
              </p>
            </div>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-2">
              {config && (
                <span
                  className={cn(
                    'rounded-xl border px-3 py-1.5 text-xs font-semibold',
                    config.available
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300'
                  )}
                >
                  {config.available
                    ? `متصل (${config.modelName})`
                    : config.enabled
                      ? 'در انتظار تنظیم کلید API در سرور'
                      : 'سرویس غیرفعال'}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                className="lg:hidden"
                onClick={() => setHistoryOpenMobile(true)}
              >
                <History className="h-4 w-4" />
                تاریخچه
              </Button>
            </div>
          )}
        </div>

        {/* Strict Access Gate for Unauthenticated Guests */}
        {!isAuthenticated || !user ? (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto py-4">
            <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C59B27]/15 text-[#C59B27]">
                <Lock className="h-8 w-8" />
              </div>
              <h2 className="mt-5 text-xl font-bold text-[#0B1F3A] dark:text-white">
                مشاور هوشمند کاشانه ویژه کاربران واردشده به سایت است
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                برای حفظ تاریخچه گفتگوهای شما و استفاده از مشاور هوشمند کاشانه، وارد حساب کاربری خود
                شوید یا ثبت نام نمایید.
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Link to="/login" state={{ from: '/chatbot' }}>
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    ورود به حساب کاربری
                  </Button>
                </Link>
                <Link to="/register" state={{ from: '/chatbot' }}>
                  <Button variant="gold" size="lg" className="w-full sm:w-auto">
                    ثبت نام رایگان
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Desktop Conversation History Sidebar */}
            <aside className="hidden min-h-0 lg:col-span-3 lg:block">
              <div className="h-full min-h-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
                {renderSidebarList()}
              </div>
            </aside>

            {/* Mobile History Drawer */}
            {historyOpenMobile && (
              <div className="fixed inset-0 z-50 flex lg:hidden">
                <div
                  className="fixed inset-0 bg-slate-950/60"
                  onClick={() => setHistoryOpenMobile(false)}
                />
                <div className="relative z-10 flex h-full w-72 max-w-full flex-col bg-white dark:bg-[#0B172A]">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      گفتگوهای من
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryOpenMobile(false)}
                      aria-label="بستن تاریخچه"
                      className="rounded-lg p-1 text-slate-500"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-hidden">{renderSidebarList()}</div>
                </div>
              </div>
            )}

            {/* Chat Workspace */}
            <section className="flex min-h-0 flex-col lg:col-span-9">
              <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
                {/* Notice if Chatbot disabled or API not configured */}
                {!loadingInit && config && !config.available && (
                  <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    {!config.enabled
                      ? 'مشاور هوشمند کاشانه در حال حاضر از سوی مدیریت غیرفعال شده است.'
                      : 'کلید اتصال سرویس هوش مصنوعی هنوز در سرور یا پنل مدیریت ثبت نشده است.'}
                  </div>
                )}

                {apiError && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{apiError}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {lastFailedMessage && (
                        <button
                          type="button"
                          onClick={() => void handleSend(lastFailedMessage)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 font-semibold text-rose-800 hover:bg-rose-200 dark:bg-rose-900/50 dark:text-rose-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                          تلاش مجدد
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setApiError(null)}
                        aria-label="بستن خطا"
                        className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Messages Scroll Area */}
                <div
                  ref={messagesContainerRef}
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-slate-50/40 p-4 sm:p-6 dark:bg-[#060F1D]/40"
                >
                  {loadingInit || loadingThread ? (
                    <div className="flex h-full items-center justify-center">
                      <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-[#C59B27]" />
                        <span>در حال بارگذاری گفتگو...</span>
                      </div>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#C59B27] shadow-sm dark:bg-[#13294B]">
                        <Sparkles className="h-8 w-8" />
                      </div>
                      <h2 className="mt-4 text-base font-bold text-[#0B1F3A] dark:text-white">
                        چگونه می توانم به شما کمک کنم؟
                      </h2>
                      <p className="mt-2 max-w-lg text-sm leading-7 text-slate-600 dark:text-slate-300">
                        {config?.welcomeMessage ||
                          'سلام! سوال خود را درباره خرید، فروش، رهن، اجاره یا جست و جوی املاک در کاشانه بپرسید.'}
                      </p>

                      {suggestedQuestions.length > 0 && (
                        <div className="mt-6 w-full max-w-2xl space-y-2">
                          <p className="text-[11px] font-bold text-slate-400">سؤالات پیشنهادی</p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {suggestedQuestions.map((sq) => (
                              <button
                                key={sq.id}
                                type="button"
                                disabled={sending}
                                onClick={() => void handleSend(sq.questionText)}
                                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 text-right text-xs font-medium text-[#0B1F3A] shadow-2xs transition hover:border-[#C59B27] hover:bg-[#C59B27]/10 dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-100"
                              >
                                {sq.questionText}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={cn(
                            'flex items-start gap-3',
                            isUser ? 'flex-row' : 'flex-row-reverse'
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-2xs',
                              isUser
                                ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                                : 'border border-[#C59B27]/30 bg-white text-[#C59B27] dark:bg-[#13294B]'
                            )}
                          >
                            {isUser ? (
                              <UserIcon className="h-4 w-4" />
                            ) : (
                              <Bot className="h-4 w-4" />
                            )}
                          </div>
                          <div
                            className={cn(
                              'max-w-[84%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-2xs',
                              isUser
                                ? 'bg-[#0B1F3A] text-white dark:bg-[#13294B]'
                                : 'border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100'
                            )}
                          >
                            <div className="whitespace-pre-wrap">
                              {isUser ? msg.content : renderAssistantContent(msg.content)}
                            </div>
                            {!isUser && msg.adDraft && (
                              <div className="mt-3 rounded-xl border border-[#C59B27]/40 bg-slate-50/90 p-3.5 text-xs dark:border-[#D4AF37]/30 dark:bg-[#060F1D]">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant="gold">
                                      {msg.adDraft.templateName || 'پیش نویس آگهی'}
                                    </Badge>
                                    {msg.adDraft.propertyCode && (
                                      <Badge variant="navy">{msg.adDraft.propertyCode}</Badge>
                                    )}
                                    <Badge
                                      variant={
                                        msg.adDraft.status === 'published' ? 'success' : 'neutral'
                                      }
                                    >
                                      {msg.adDraft.status === 'published' ? 'منتشر شده' : 'پیش نویس'}
                                    </Badge>
                                    {msg.adDraft.publishedPlatforms.map((pl) => (
                                      <Badge key={pl} variant="success">
                                        {pl === 'telegram'
                                          ? 'تلگرام'
                                          : pl === 'telegram_supplemental'
                                            ? 'تلگرام مکمل'
                                            : pl === 'rubika'
                                              ? 'روبیکا'
                                              : pl}
                                      </Badge>
                                    ))}
                                  </div>
                                </div>

                                {editingDraftId === msg.adDraft.id ? (
                                  <div className="mt-2.5 space-y-2">
                                    <textarea
                                      rows={8}
                                      value={draftEditBuffer}
                                      onChange={(e) => setDraftEditBuffer(e.target.value)}
                                      className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs leading-6 text-slate-900 focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Button
                                        size="sm"
                                        variant="gold"
                                        isLoading={savingDraftId === msg.adDraft.id}
                                        onClick={() =>
                                          void handleSaveDraftEdit(msg.id, msg.adDraft!)
                                        }
                                      >
                                        <Save className="h-3.5 w-3.5" />
                                        ذخیره ویرایش
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setEditingDraftId(null)}
                                      >
                                        انصراف
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <pre className="mt-2.5 whitespace-pre-wrap font-sans text-xs leading-6 text-slate-800 dark:text-slate-100">
                                    {msg.adDraft.effectiveText ||
                                      msg.adDraft.editedText ||
                                      msg.adDraft.renderedText}
                                  </pre>
                                )}

                                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void handleCopyDraft(msg.adDraft!)}
                                  >
                                    {copiedDraftId === msg.adDraft.id ? (
                                      <Check className="h-3.5 w-3.5" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedDraftId === msg.adDraft.id ? 'کپی شد' : 'کپی متن آگهی'}
                                  </Button>

                                  {canEditDraft && editingDraftId !== msg.adDraft.id && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setEditingDraftId(msg.adDraft!.id);
                                        setDraftEditBuffer(
                                          msg.adDraft!.effectiveText ||
                                            msg.adDraft!.editedText ||
                                            msg.adDraft!.renderedText
                                        );
                                      }}
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                      ویرایش متن
                                    </Button>
                                  )}

                                  {canPublishDraft && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        onClick={() =>
                                          setPublishConfirmState({
                                            messageId: msg.id,
                                            draft: msg.adDraft!,
                                            platform: 'telegram',
                                          })
                                        }
                                      >
                                        <Send className="h-3.5 w-3.5" />
                                        انتشار در تلگرام
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          setPublishConfirmState({
                                            messageId: msg.id,
                                            draft: msg.adDraft!,
                                            platform: 'telegram_supplemental',
                                          })
                                        }
                                      >
                                        <Send className="h-3.5 w-3.5" />
                                        انتشار در تلگرام مکمل
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="gold"
                                        onClick={() =>
                                          setPublishConfirmState({
                                            messageId: msg.id,
                                            draft: msg.adDraft!,
                                            platform: 'rubika',
                                          })
                                        }
                                      >
                                        <Send className="h-3.5 w-3.5" />
                                        انتشار در روبیکا
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}
                            <div
                              className={cn(
                                'mt-1.5 flex items-center gap-2 text-[10px] tabular-nums',
                                isUser ? 'text-slate-300' : 'text-slate-400'
                              )}
                            >
                              <span>{formatDateTimeFa(msg.createdAt)}</span>
                              {!isUser && msg.modelName && <span>· {msg.modelName}</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {sending && (
                    <div className="flex flex-row-reverse items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#C59B27]/30 bg-white text-[#C59B27] dark:bg-[#13294B]">
                        <Bot className="h-4 w-4 animate-pulse" />
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-400">
                        در حال پردازش و دریافت پاسخ از مشاور هوشمند کاشانه...
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Suggested Question Bar when thread is active */}
                {messages.length > 0 && suggestedQuestions.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#0B172A]">
                    <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                      پیشنهادها:
                    </span>
                    {suggestedQuestions.map((sq) => (
                      <button
                        key={sq.id}
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend(sq.questionText)}
                        className="shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-[#C59B27] hover:bg-[#C59B27]/10 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200"
                      >
                        {sq.questionText}
                      </button>
                    ))}
                  </div>
                )}

                {/* Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="border-t border-slate-200 bg-slate-50/80 p-3 sm:p-4 dark:border-slate-800 dark:bg-[#060F1D]"
                >
                  <div className="flex items-end gap-2.5">
                    <textarea
                      rows={2}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      placeholder="پرسش خود را درباره املاک، خرید، فروش، رهن یا اجاره بنویسید..."
                      disabled={sending}
                      className="max-h-32 min-h-[48px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-white dark:focus:border-[#C59B27]"
                    />
                    <Button
                      type="submit"
                      variant="gold"
                      disabled={sending || !inputText.trim()}
                      isLoading={sending}
                      className="h-12 px-5"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">ارسال</span>
                    </Button>
                  </div>
                  {config && (
                    <p className="mt-2 text-[11px] text-slate-400 tabular-nums">
                      محدودیت مجاز: حداکثر {formatNumberFa(config.rateLimitPerMinute)} پیام در دقیقه و{' '}
                      {formatNumberFa(config.rateLimitPerDay)} پیام در روز
                    </p>
                  )}
                </form>
              </div>
            </section>
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(publishConfirmState)}
        onClose={() => !publishingDraft && setPublishConfirmState(null)}
        title={
          publishConfirmState
            ? `تایید انتشار آگهی در ${
                publishConfirmState.platform === 'telegram'
                  ? 'تلگرام'
                  : publishConfirmState.platform === 'telegram_supplemental'
                    ? 'تلگرام مکمل (Telethon)'
                    : 'روبیکا'
              }`
            : undefined
        }
        description="پیش از ارسال نهایی در کانال یا ربات، متن آگهی را بررسی و تایید کنید."
        maxWidthClass="max-w-xl"
      >
        {publishConfirmState && (
          <div className="space-y-4">
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-6 text-slate-800 dark:text-slate-100">
                {publishConfirmState.draft.effectiveText ||
                  publishConfirmState.draft.editedText ||
                  publishConfirmState.draft.renderedText}
              </pre>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={publishingDraft}
                onClick={() => setPublishConfirmState(null)}
              >
                انصراف
              </Button>
              <Button
                variant="gold"
                size="sm"
                isLoading={publishingDraft}
                onClick={() => void handleConfirmPublishDraft()}
              >
                <Send className="h-3.5 w-3.5" />
                تایید و انتشار نهایی
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </PublicLayout>
  );
}
