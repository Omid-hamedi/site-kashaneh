import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Info, Percent } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Input, Select } from '../../components/ui/FormControls';
import { formatNumberFa, formatTomanParts, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_SITE_SETTINGS } from '../../services/seedData';
import type { CommissionConfig } from '../../types/kashaneh';

type CalcDealMode = 'sale' | 'presale' | 'mortgage' | 'rent';

export function CommissionToolPage() {
  const [config, setConfig] = useState<CommissionConfig>(INITIAL_SITE_SETTINGS.commissionConfig);
  const [dealMode, setDealMode] = useState<CalcDealMode>('sale');
  const [salePrice, setSalePrice] = useState('8000000000');
  const [depositAmount, setDepositAmount] = useState('500000000');
  const [rentAmount, setRentAmount] = useState('25000000');

  useEffect(() => {
    void kashanehApi.getSiteSettings().then((s) => {
      if (s.commissionConfig) setConfig(s.commissionConfig);
    });
  }, []);

  const numericPrice = Math.max(0, Number(salePrice) || 0);
  const numericDeposit = Math.max(0, Number(depositAmount) || 0);
  const numericRent = Math.max(0, Number(rentAmount) || 0);

  let baseCommissionPerSide = 0;
  if (dealMode === 'sale' || dealMode === 'presale') {
    baseCommissionPerSide = Math.round(numericPrice * (config.salePercentRate / 100));
  } else if (dealMode === 'mortgage') {
    const equivalentRent = (numericDeposit * 0.03);
    baseCommissionPerSide = Math.round(equivalentRent * config.rentMonthFactor);
  } else {
    const convertedDepositToRent = numericDeposit * 0.03;
    baseCommissionPerSide = Math.round(
      (numericRent + convertedDepositToRent) * config.rentMonthFactor
    );
  }

  const taxPerSide = Math.round(baseCommissionPerSide * (config.taxPercent / 100));
  const totalPerSide = baseCommissionPerSide + taxPerSide;
  const totalBothSides = totalPerSide * 2;

  const baseParts = formatTomanParts(baseCommissionPerSide);
  const totalSideParts = formatTomanParts(totalPerSide);
  const totalBothParts = formatTomanParts(totalBothSides);

  return (
    <PublicLayout>
      <SeoHead
        title="محاسبه گر کمیسیون املاک | ابزارهای کاشانه"
        description="محاسبه حق الزحمه معاملات خرید، پیش خرید، رهن و اجاره با نرخ های قابل تنظیم از پنل مدیریت."
        canonicalPath="/tools/commission"
      />

      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link
            to="/tools"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C59B27] hover:underline"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به ابزارها
          </Link>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
            <Percent className="h-6 w-6 text-[#C59B27]" />
            محاسبه گر کمیسیون املاک
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            برآورد حق الزحمه هر طرف معامله و مالیات بر ارزش افزوده بر اساس تعرفه پیکربندی شده در
            سامانه
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 md:col-span-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <Select
              label="نوع معامله"
              value={dealMode}
              onChange={(e) => setDealMode(e.target.value as CalcDealMode)}
            >
              <option value="sale">خرید و فروش</option>
              <option value="presale">پیش خرید آپارتمان</option>
              <option value="mortgage">رهن کامل</option>
              <option value="rent">رهن و اجاره</option>
            </Select>

            {dealMode === 'sale' || dealMode === 'presale' ? (
              <Input
                label="مبلغ کل معامله (تومان)"
                type="number"
                dir="ltr"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
              />
            ) : dealMode === 'mortgage' ? (
              <Input
                label="مبلغ رهن کامل (تومان)"
                type="number"
                dir="ltr"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            ) : (
              <>
                <Input
                  label="مبلغ رهن / ودیعه (تومان)"
                  type="number"
                  dir="ltr"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                />
                <Input
                  label="اجاره ماهانه (تومان)"
                  type="number"
                  dir="ltr"
                  value={rentAmount}
                  onChange={(e) => setRentAmount(e.target.value)}
                />
              </>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300">
              <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                <Info className="h-4 w-4" />
                <span>نرخ های فعلی قابل تنظیم از پنل مدیریت:</span>
              </div>
              <p className="mt-1">
                نرخ خرید و فروش: {toPersianDigits(config.salePercentRate)}٪ هر طرف · ضریب اجاره:{' '}
                {toPersianDigits(config.rentMonthFactor)} ماه · مالیات: {toPersianDigits(config.taxPercent)}٪
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {config.configurableNote}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 md:col-span-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              خلاصه محاسبه کمیسیون
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">کمیسیون پایه (هر طرف)</span>
                <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                  {baseParts.numberText}
                  {baseParts.unitText && (
                    <span className="mr-1 text-xs font-normal text-slate-500">
                      {baseParts.unitText}
                    </span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">
                  مالیات ({toPersianDigits(config.taxPercent)}٪ هر طرف)
                </span>
                <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatNumberFa(taxPerSide)}
                  <span className="mr-1 text-xs font-normal text-slate-500">تومان</span>
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#0B1F3A]/5 p-4 dark:bg-[#060F1D]">
                <span className="font-semibold text-[#0B1F3A] dark:text-white">
                  مجموع سهم هر طرف
                </span>
                <span className="text-lg font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                  {totalSideParts.numberText}
                  {totalSideParts.unitText && (
                    <span className="mr-1 text-xs font-normal text-slate-500">
                      {totalSideParts.unitText}
                    </span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/10 p-4">
                <span className="font-semibold text-[#0B1F3A] dark:text-[#E2C265]">
                  جمع کل دو طرف معامله
                </span>
                <span className="text-lg font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                  {totalBothParts.numberText}
                  {totalBothParts.unitText && (
                    <span className="mr-1 text-xs font-normal text-slate-500">
                      {totalBothParts.unitText}
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
