import React, { useEffect, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { SafeFormattedContent, stripHtmlToPlainText } from '../../components/ui/SafeFormattedContent';
import { EmptyState } from '../../components/ui/StateViews';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_FAQS } from '../../services/seedData';
import type { ManagedFaqItem } from '../../types/kashaneh';

const FALLBACK_FAQS: ManagedFaqItem[] = INITIAL_FAQS.map((item, idx) => ({
  ...item,
  isActive: true,
  sortOrder: idx + 1,
}));

export function FaqPage() {
  const [faqs, setFaqs] = useState<ManagedFaqItem[]>(FALLBACK_FAQS);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>(FALLBACK_FAQS[0]?.id ?? '');

  useEffect(() => {
    let active = true;
    kashanehApi
      .getPublicSiteContent('faq')
      .then((res) => {
        if (!active || !res.faqs.length) return;
        setFaqs(res.faqs);
        setOpenId((prev) =>
          res.faqs.some((f) => f.id === prev) ? prev : res.faqs[0]?.id ?? ''
        );
      })
      .catch(() => {
        // Keep seeded fallback FAQs silently if backend is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const q = query.trim();
  const filtered = faqs.filter((item) => {
    if (!q) return true;
    const plainAnswer = stripHtmlToPlainText(item.answer);
    return (
      item.question.includes(q) ||
      plainAnswer.includes(q) ||
      item.category.includes(q)
    );
  });

  return (
    <PublicLayout>
      <SeoHead
        title="سوالات متداول | کاشانه"
        description="پاسخ به پرسش های رایج درباره خرید، فروش، رهن و اجاره، استعلام اسناد و نحوه همکاری با سامانه املاک کاشانه."
        canonicalPath="/faq"
        schemaData={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: stripHtmlToPlainText(item.answer),
            },
          })),
        }}
      />

      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">
            سوالات متداول
          </h1>
          <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
            پاسخ پرسش های پرتکرار درباره فرآیند بررسی فایل ها، قراردادها و استفاده از خدمات کاشانه
          </p>

          <div className="relative mt-6">
            <Search className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در سوالات متداول..."
              aria-label="جستجو در سوالات متداول"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-10 pl-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-100"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="پرسشی با این عبارت یافت نشد"
            description="عبارت جستجو را تغییر دهید تا همه سوالات متداول نمایش داده شوند."
            actionLabel="نمایش همه سوالات"
            onAction={() => setQuery('')}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? '' : item.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-right"
                  >
                    <div>
                      <span className="text-xs font-semibold text-[#C59B27] dark:text-[#D4AF37]">
                        {item.category}
                      </span>
                      <h2 className="mt-1 text-sm font-bold text-slate-900 sm:text-base dark:text-white">
                        {item.question}
                      </h2>
                    </div>
                    <ChevronDown
                      className={cn(
                        'h-5 w-5 shrink-0 text-slate-400 transition-transform duration-150',
                        isOpen && 'rotate-180'
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-800">
                      <SafeFormattedContent content={item.answer} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
