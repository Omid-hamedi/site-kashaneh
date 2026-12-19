import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="صفحه مورد نظر یافت نشد | کاشانه"
        description="متاسفانه نشانی درخواست شده در سامانه کاشانه یافت نشد."
        noIndex
      />
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
        <p className="text-6xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
          ۴۰۴
        </p>
        <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
          صفحه مورد نظر یافت نشد
        </h1>
        <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
          نشانی وارد شده ممکن است تغییر کرده یا حذف شده باشد. می توانید به صفحه اصلی یا فهرست
          املاک بازگردید.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/">
            <Button>
              <ArrowRight className="h-4 w-4" />
              بازگشت به صفحه اصلی
            </Button>
          </Link>
          <Link to="/properties">
            <Button variant="outline">مشاهده فهرست املاک</Button>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
