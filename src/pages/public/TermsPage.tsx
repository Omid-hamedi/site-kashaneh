import React, { useEffect, useState } from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { SafeFormattedContent } from '../../components/ui/SafeFormattedContent';
import { kashanehApi } from '../../services/kashanehApi';
import type { LegalContentSection } from '../../types/kashaneh';

const FALLBACK_TERMS_SECTIONS: LegalContentSection[] = [
  {
    id: 'terms-1',
    docType: 'terms',
    title: '۱. پذیرش قوانین',
    summary: '',
    content:
      '<p>استفاده از خدمات وب سایت کاشانه، ثبت نام در سامانه یا برقراری ارتباط با مشاوران به معنای مطالعه و پذیرش کامل قوانین مندرج در این صفحه است.</p>',
    isActive: true,
    sortOrder: 1,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'terms-2',
    docType: 'terms',
    title: '۲. صحت اطلاعات املاک',
    summary: '',
    content:
      '<p>تمامی فایل های منتشر شده توسط کارشناسان کاشانه بررسی می شوند؛ با این حال قیمت ها و وضعیت موجودی ملک تا لحظه امضای قرارداد قطعی امکان تغییر دارد و استعلام نهایی پیش از عقد قرارداد الزامی است.</p>',
    isActive: true,
    sortOrder: 2,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'terms-3',
    docType: 'terms',
    title: '۳. حقوق مالکیت معنوی',
    summary: '',
    content:
      '<p>تمامی تصاویر اختصاصی، متون تخصصی، کدهای نرم افزاری و طراحی رابط کاربری متعلق به مجموعه کاشانه است و هرگونه کپی برداری تجاری بدون مجوز کتبی ممنوع خواهد بود.</p>',
    isActive: true,
    sortOrder: 3,
    versionLabel: 'آذر ۱۴۰۴',
  },
  {
    id: 'terms-4',
    docType: 'terms',
    title: '۴. مسئولیت حساب کاربری',
    summary: '',
    content:
      '<p>حفظ محرمانگی رمز عبور و اطلاعات دسترسی حساب کاربری بر عهده کاربر است و در صورت مشاهده دسترسی غیرمجاز باید بلافاصله مراتب به پشتیبانی کاشانه اطلاع داده شود.</p>',
    isActive: true,
    sortOrder: 4,
    versionLabel: 'آذر ۱۴۰۴',
  },
];

export function TermsPage() {
  const [sections, setSections] = useState<LegalContentSection[]>(FALLBACK_TERMS_SECTIONS);

  useEffect(() => {
    let active = true;
    kashanehApi
      .getPublicSiteContent('terms')
      .then((res) => {
        if (!active || !res.terms.length) return;
        setSections(res.terms);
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
        title="شرایط و قوانین استفاده | کاشانه"
        description="قوانین، مقررات و شرایط حقوقی استفاده از خدمات وب سایت و سامانه املاک کاشانه."
        canonicalPath="/terms"
      />

      <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
            شرایط و قوانین استفاده از سامانه کاشانه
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
