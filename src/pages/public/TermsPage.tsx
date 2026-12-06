import React from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';

export function TermsPage() {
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
            آخرین بروزرسانی: آذر ۱۴۰۴
          </p>

          <div className="mt-8 space-y-6 text-sm leading-8 text-slate-700 dark:text-slate-300">
            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۱. پذیرش قوانین
              </h2>
              <p className="mt-2">
                استفاده از خدمات وب سایت کاشانه، ثبت نام در سامانه یا برقراری ارتباط با مشاوران به
                معنای مطالعه و پذیرش کامل قوانین مندرج در این صفحه است.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۲. صحت اطلاعات املاک
              </h2>
              <p className="mt-2">
                تمامی فایل های منتشر شده توسط کارشناسان کاشانه بررسی می شوند؛ با این حال قیمت ها و
                وضعیت موجودی ملک تا لحظه امضای قرارداد قطعی امکان تغییر دارد و استعلام نهایی پیش از
                عقد قرارداد الزامی است.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۳. حقوق مالکیت معنوی
              </h2>
              <p className="mt-2">
                تمامی تصاویر اختصاصی، متون تخصصی، کدهای نرم افزاری و طراحی رابط کاربری متعلق به
                مجموعه کاشانه است و هرگونه کپی برداری تجاری بدون مجوز کتبی ممنوع خواهد بود.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۴. مسئولیت حساب کاربری
              </h2>
              <p className="mt-2">
                حفظ محرمانگی رمز عبور و اطلاعات دسترسی حساب کاربری بر عهده کاربر است و در صورت
                مشاهده دسترسی غیرمجاز باید بلافاصله مراتب به پشتیبانی کاشانه اطلاع داده شود.
              </p>
            </section>
          </div>
        </div>
      </article>
    </PublicLayout>
  );
}
