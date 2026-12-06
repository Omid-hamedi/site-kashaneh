import React, { useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { EmptyState } from '../../components/ui/StateViews';
import { cn } from '../../lib/utils';
import { INITIAL_FAQS } from '../../services/seedData';

export function FaqPage() {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>(INITIAL_FAQS[0]?.id ?? '');

  const filtered = INITIAL_FAQS.filter(
    (item) =>
      !query.trim() ||
      item.question.includes(query.trim()) ||
      item.answer.includes(query.trim()) ||
      item.category.includes(query.trim())
  );

  return (
    <PublicLayout>
      <SeoHead
        title="سوالات متداول | کاشانه"
        description="پاسخ به پرسش های رایج درباره خرید، فروش، رهن و اجاره، استعلام اسناد و نحوه همکاری با سامانه املاک کاشانه."
        canonicalPath="/faq"
        schemaData={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: INITIAL_FAQS.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.answer,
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
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-right cursor-pointer"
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
                    <div className="border-t border-slate-100 px-6 py-4 text-sm leading-7 text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      {item.answer}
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
