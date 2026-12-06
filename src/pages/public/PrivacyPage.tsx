import React from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';

export function PrivacyPage() {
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
            آخرین بروزرسانی: آذر ۱۴۰۴
          </p>

          <div className="mt-8 space-y-6 text-sm leading-8 text-slate-700 dark:text-slate-300">
            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۱. اطلاعات گردآوری شده
              </h2>
              <p className="mt-2">
                کاشانه تنها اطلاعات ضروری برای ارائه خدمات جستجو، احراز هویت و ارتباط با مشاوران
                شامل نام، شماره تماس، ایمیل و فهرست املاک نشان شده را ذخیره می کند.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۲. امنیت و نگهداری داده ها
              </h2>
              <p className="mt-2">
                نشست های کاربری با توکن های رمزنگاری شده مدیریت می شوند و اطلاعات شخصی کاربران به
                هیچ عنوان به اشخاص ثالث یا شرکت های تبلیغاتی واگذار یا فروخته نمی شود.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۳. حریم خصوصی مالکان
              </h2>
              <p className="mt-2">
                نشانی دقیق پلاک ثبتی و شماره تماس شخصی مالکان در صفحات عمومی منتشر نمی شود و بازدید
                حضوری صرفا با هماهنگی مشاور مسئول فایل صورت می پذیرد.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ۴. درخواست حذف اطلاعات
              </h2>
              <p className="mt-2">
                کاربران می توانند در هر زمان از طریق ایمیل info@kashaneh.ir درخواست بروزرسانی یا حذف
                کامل اطلاعات حساب کاربری خود را ارسال کنند.
              </p>
            </section>
          </div>
        </div>
      </article>
    </PublicLayout>
  );
}
