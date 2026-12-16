import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useTheme } from '../../contexts/ThemeContext';
import { GENERATED_IMAGES } from '../../services/seedData';
import { BrandEmblem, useSiteBrand } from '../layout/BrandEmblem';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { brandName, brandLogoUrl } = useSiteBrand();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#050B16] dark:text-slate-100">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
        {/* Form Column */}
        <div className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-6 lg:px-14">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-[#0B1F3A] dark:text-white"
            >
              <BrandEmblem
                logoUrl={brandLogoUrl}
                brandName={brandName}
                variant="light"
                sizeClassName="h-7 w-7"
              />
              <span>{brandName}</span>
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D4AF37]" /> : <Moon className="h-4 w-4" />}
              </button>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#11223D]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                بازگشت به سایت
              </Link>
            </div>
          </div>

          <div className="mx-auto my-10 w-full max-w-md">
            <h1 className="text-2xl font-extrabold text-[#0B1F3A] dark:text-white">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{subtitle}</p>
            <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-[#0B172A]">
              {children}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-slate-500 dark:text-slate-400">
            <span>تمامی حقوق متعلق به سامانه املاک کاشانه است.</span>
            <Link
              to="/admin/login"
              className="font-semibold text-[#C59B27] hover:underline dark:text-[#D4AF37]"
            >
              مدیریت
            </Link>
          </div>
        </div>

        {/* Architectural Visual Column */}
        <div className="relative hidden lg:col-span-6 lg:block">
          <SafeImage
            src={GENERATED_IMAGES.hero}
            alt="فضای معماری مدرن کاشانه"
            loading="eager"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060F1D]/95 via-[#0B1F3A]/55 to-[#0B1F3A]/20" />
          <div className="absolute inset-x-10 bottom-12 text-white">
            <span className="inline-block rounded-lg border border-[#C59B27]/50 bg-[#C59B27]/15 px-3 py-1 text-xs font-semibold text-[#E2C265]">
              پلتفرم تخصصی املاک کاشانه
            </span>
            <h2 className="mt-3 text-2xl font-bold leading-snug text-balance">
              دسترسی یکپارچه به فایل های برگزیده، مقایسه تخصصی املاک و پنل کاربری
            </h2>
          </div>
        </div>
      </div>
    </div>
  );
}
