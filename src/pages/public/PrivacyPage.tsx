import React, { useEffect, useState } from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { SafeFormattedContent } from '../../components/ui/SafeFormattedContent';
import { kashanehApi } from '../../services/kashanehApi';
import type { LegalContentSection } from '../../types/kashaneh';

const FALLBACK_PRIVACY_SECTIONS: LegalContentSection[] = [
  {
    id: 'privacy-1',
    docType: 'privacy',
    title: '۱. اطلاعات گردآوری شده',
    summary: '',
    content:
      '<p>کاشانه تنها اطلاعات ضروری برای ارائه خدمات جستجو، احراز هویت و ارتباط با مشاوران شامل نام، شماره تماس، ایمیل و فهرست املاک نشان شده را ذخیره می کند.</p>',
    isActive: true,
    sortOrder: 1,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'privacy-2',
    docType: 'privacy',
    title: '۲. امنیت و نگهداری داده ها',
    summary: '',
    content:
      '<p>نشست های کاربری با توکن های رمزنگاری شده مدیریت می شوند و اطلاعات شخصی کاربران به هیچ عنوان به اشخاص ثالث یا شرکت های تبلیغاتی واگذار یا فروخته نمی شود.</p>',
    isActive: true,
    sortOrder: 2,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'privacy-3',
    docType: 'privacy',
    title: '۳. حریم خصوصی مالکان',
    summary: '',
    content:
      '<p>نشانی دقیق پلاک ثبتی و شماره تماس شخصی مالکان در صفحات عمومی منتشر نمی شود و بازدید حضوری صرفا با هماهنگی مشاور مسئول فایل صورت می پذیرد.</p>',
    isActive: true,
    sortOrder: 3,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'privacy-4',
    docType: 'privacy',
    title: '۴. درخواست حذف اطلاعات',
    summary: '',
    content:
      '<p>کاربران می توانند در هر زمان از طریق پشتیبانی رسمی کاشانه درخواست بروزرسانی یا حذف کامل اطلاعات حساب کاربری خود را ارسال کنند.</p>',
    isActive: true,
    sortOrder: 4,
    versionLabel: 'آذر ۱۴۰۴',
  },
];

export function PrivacyPage() {
  const [sections, setSections] = useState<LegalContentSection[]>(FALLBACK_PRIVACY_SECTIONS);

  useEffect(() => {
    let active = true;
    kashanehApi
      .getPublicSiteContent('privacy')
      .then((res) => {
        if (!active || !res.privacy.length) return;
        setSections(res.privacy);
      })
      .catch(() => {
        // Keep seeded fallback sections silently
      });
    return () => {
      active = false;
    };
  }, []);

  const versionLabel = sections[0]?.versionLabel || 'آذر ۱۴۰۴';

  return (
    <PublicLayout>
      <SeoHead
        title="سیاست حفظ حریم خصوصی | کاشانه"
        description="نحوه جمع آوری، نگهداری و حفاظت از اطلاعات کاربران در سامانه املاک کاشانه."
        canonicalPath="/privacy"
      />

      <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
            سیاست حفظ حریم خصوصی کاربران
          </h1>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            آخرین بروزرسانی: {versionLabel}
          </p>

          <div className="mt-8 space-y-6 text-sm leading-8 text-slate-700 dark:text-slate-300">
            {sections.map((section) => (
              <section key={section.id}>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {section.title}
                </h2>
                {section.summary ? (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {section.summary}
                  </p>
                ) : null}
                <div className="mt-2">
                  <SafeFormattedContent content={section.content} />
                </div>
              </section>
            ))}
          </div>
        </div>
      </article>
    </PublicLayout>
  );
}
