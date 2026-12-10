import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calculator, GitCompareArrows, Percent, Wrench } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { EmptyState } from '../../components/ui/StateViews';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { cn } from '../../lib/utils';

const TOOLS_LIST = [
  {
    sectionKey: 'feature_tools_calculator',
    to: '/tools/calculator',
    title: 'ماشین حساب معاملات',
    description:
      'ماشین حساب سریع و دقیق برای محاسبات روزانه مبلغ کل، قیمت هر متر مربع، سهم دانگ و پرداخت ها با سابقه محاسبات.',
    icon: Calculator,
    cta: 'باز کردن ماشین حساب',
  },
  {
    sectionKey: 'feature_tools_commission',
    to: '/tools/commission',
    title: 'محاسبه گر کمیسیون املاک',
    description:
      'برآورد حق الزحمه معاملات خرید، پیش خرید، رهن و اجاره بر اساس نرخ های قابل تنظیم در پنل مدیریت کاشانه.',
    icon: Percent,
    cta: 'محاسبه کمیسیون',
  },
  {
    sectionKey: 'nav_compare',
    to: '/compare',
    title: 'مقایسه همزمان املاک',
    description:
      'مقایسه مشخصات فنی، متراژ، شرایط مالی و امکانات تا ۴ ملک به صورت ستونی و شفاف.',
    icon: GitCompareArrows,
    cta: 'ورود به جدول مقایسه',
  },
];

export function ToolsPage() {
  const { isVisibleAnyDevice, getResponsiveVisibilityClass } = useSiteExperience();
  const visibleTools = TOOLS_LIST.filter((tool) => isVisibleAnyDevice(tool.sectionKey));

  return (
    <PublicLayout>
      <SeoHead
        title="ابزارهای کاربردی املاک | املاک کاشانه"
        description="مجموعه ابزارهای کاربردی کاشانه شامل ماشین حساب معاملات، محاسبه گر کمیسیون املاک و مقایسه املاک."
        canonicalPath="/tools"
      />

      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#13294B] py-12 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
            <Wrench className="h-4 w-4" />
            <span>بخش ابزارهای تخصصی</span>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold">ابزارهای محاسبه و بررسی املاک کاشانه</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-200">
            ابزارهای آنلاین برای تسهیل محاسبات مالی معاملات ملکی؛ این بخش ساختار ماژولار دارد و
            ابزارهای جدید به راحتی به آن اضافه می شوند.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {visibleTools.length === 0 ? (
          <EmptyState
            title="در حال حاضر کارتی در این بخش نمایش داده نمی شود"
            description="نمایش ابزارهای این بخش از تنظیمات پنل مدیریت قابل مدیریت است."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {visibleTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className={cn(
                    'group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-[#C59B27] hover:shadow-md dark:border-slate-800 dark:bg-[#0B172A]',
                    getResponsiveVisibilityClass(tool.sectionKey)
                  )}
                >
                  <div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37] transition-colors group-hover:bg-[#C59B27] group-hover:text-[#060F1D]">
                      <Icon className="h-6 w-6" />
                    </div>
                    <h2 className="mt-4 text-lg font-bold text-[#0B1F3A] dark:text-white">
                      {tool.title}
                    </h2>
                    <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
                      {tool.description}
                    </p>
                  </div>

                  <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#C59B27]">
                    <span>{tool.cta}</span>
                    <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
