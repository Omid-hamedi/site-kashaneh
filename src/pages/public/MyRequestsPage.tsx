import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Lock, Plus } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { EmptyState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import {
  categoryLabel,
  customerRequestDealTypeLabel,
  customerRequestStatusLabel,
  formatDateFa,
  formatNumberFa,
  formatToman,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { CustomerAdRequest, CustomerRequestStatus } from '../../types/kashaneh';

const STATUS_BADGE_CLASS: Record<CustomerRequestStatus, string> = {
  pending_review: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  coordinating: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  needs_info: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  rejected: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  converted: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
};

export function MyRequestsPage() {
  const { user, isAuthenticated } = useAuth();
  const [requests, setRequests] = useState<CustomerAdRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await kashanehApi.listMyCustomerRequests(user.id);
        if (active) setRequests(list);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <PublicLayout>
      <SeoHead
        title="درخواست های من | املاک کاشانه"
        description="مشاهده و پیگیری وضعیت درخواست های ثبت آگهی ملک ارسال شده توسط شما."
        canonicalPath="/my-requests"
        noIndex
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-[#0B1F3A] dark:text-[#D4AF37]">
              <ClipboardList className="h-5 w-5" />
              <h1 className="text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
                درخواست های ثبت آگهی من
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              پیگیری آخرین وضعیت درخواست های ارسالی شما (محدود به حساب کاربری خودتان)
            </p>
          </div>

          <Link to="/submit-ad">
            <Button variant="gold">
              <Plus className="h-4 w-4" />
              ثبت درخواست جدید
            </Button>
          </Link>
        </div>

        {!isAuthenticated ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0B172A]">
            <Lock className="mx-auto h-10 w-10 text-[#C59B27]" />
            <h2 className="mt-4 text-lg font-bold text-[#0B1F3A] dark:text-white">
              برای مشاهده درخواست ها وارد حساب کاربری شوید
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              هر کاربر تنها درخواست های ثبت شده توسط شماره تلفن خودش را مشاهده می کند.
            </p>
            <Link to="/login?redirect=/my-requests" className="mt-5 inline-block">
              <Button variant="gold">ورود به حساب کاربری</Button>
            </Link>
          </div>
        ) : loading ? (
          <TableSkeleton rows={4} />
        ) : requests.length === 0 ? (
          <EmptyState
            title="هنوز درخواستی ثبت نکرده اید"
            description="برای ثبت ملک خود جهت بررسی و انتشار توسط کارشناسان کاشانه، اولین آگهی را ثبت کنید."
            actionLabel="ثبت آگهی ملک"
            onAction={() => {
              window.location.href = '/submit-ad';
            }}
          />
        ) : (
          <div className="space-y-4">
            {requests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        dir="ltr"
                        className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-[#0B1F3A] dark:bg-[#060F1D] dark:text-[#D4AF37]"
                      >
                        {req.trackingCode}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          STATUS_BADGE_CLASS[req.status]
                        }`}
                      >
                        {customerRequestStatusLabel(req.status)}
                      </span>
                    </div>
                    <h2 className="mt-2.5 text-base font-bold text-[#0B1F3A] dark:text-white">
                      {customerRequestDealTypeLabel(req.dealType)} {categoryLabel(req.category)} در{' '}
                      {req.city}
                      {req.district ? ` (${req.district})` : ''}
                    </h2>
                  </div>

                  <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    تاریخ ثبت: {formatDateFa(req.createdAt)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600 sm:grid-cols-4 dark:text-slate-300">
                  <div>
                    <span className="text-slate-400">متراژ: </span>
                    <span className="font-semibold tabular-nums">
                      {req.area ? `${formatNumberFa(req.area)} متر` : 'ثبت نشده'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">مبلغ پیشنهادی: </span>
                    <span className="font-semibold tabular-nums">
                      {req.proposedPrice
                        ? formatToman(req.proposedPrice)
                        : req.deposit
                        ? formatToman(req.deposit)
                        : 'توافقی / نامشخص'}
                    </span>
                    {req.proposedPricePerMeter && req.proposedPricePerMeter > 0 && (
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        متری: {formatToman(req.proposedPricePerMeter)}
                      </p>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400">تصاویر پیوست: </span>
                    <span className="font-semibold tabular-nums">
                      {formatNumberFa(req.images.length)} تصویر
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">شماره تماس: </span>
                    <span className="font-semibold tabular-nums" dir="ltr">
                      {req.requesterPhone}
                    </span>
                  </div>
                </div>

                {req.statusReasonOrNote && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300">
                    <span className="font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                      پیام کارشناس:{' '}
                    </span>
                    {req.statusReasonOrNote}
                  </div>
                )}

                {req.convertedPropertyId && (
                  <div className="mt-3">
                    <Link
                      to={`/properties/${req.convertedPropertyId}`}
                      className="text-xs font-semibold text-[#C59B27] hover:underline"
                    >
                      مشاهده آگهی منتشر شده در سایت
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
