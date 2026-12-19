import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GitCompareArrows, Heart, Lock, LogIn } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PropertyCard } from '../../components/property/PropertyCard';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { EmptyState, PropertyGridSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useCompare } from '../../contexts/CompareContext';
import { formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { Property } from '../../types/kashaneh';

export function FavoritesPage() {
  const { isAuthenticated, user, favorites } = useAuth();
  const { compareIds } = useCompare();
  const navigate = useNavigate();
  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      setItems([]);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await kashanehApi.listProperties({ pageSize: 100 });
        if (active) {
          setItems(res.results.filter((p) => favorites.includes(p.id)));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [favorites, isAuthenticated]);

  return (
    <PublicLayout>
      <SeoHead
        title="املاک ذخیره شده | املاک کاشانه"
        description="مشاهده فهرست املاک ذخیره شده و مورد علاقه در حساب کاربری املاک کاشانه."
        canonicalPath="/favorites"
        noIndex
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-[#0B1F3A] dark:text-[#D4AF37]">
              <Heart className="h-5 w-5" />
              <h1 className="text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
                املاک ذخیره شده
              </h1>
            </div>
            {isAuthenticated ? (
              <p className="mt-1.5 text-sm text-slate-600 tabular-nums dark:text-slate-400">
                {formatNumberFa(items.length)} ملک در حساب کاربری {user?.fullName} ذخیره شده است
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                دسترسی به املاک ذخیره شده فقط پس از ورود به حساب کاربری امکان پذیر است
              </p>
            )}
          </div>

          <Link to="/compare">
            <Button variant="outline">
              <GitCompareArrows className="h-4 w-4 text-[#C59B27]" />
              صفحه مقایسه املاک ({formatNumberFa(compareIds.length)})
            </Button>
          </Link>
        </div>

        {!isAuthenticated && (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A]/10 text-[#0B1F3A] dark:bg-[#D4AF37]/15 dark:text-[#D4AF37]">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-[#0B1F3A] dark:text-white">
              برای مشاهده املاک ذخیره شده وارد شوید
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
              املاک ذخیره شده در حساب کاربری شما نگهداری می شوند تا در دستگاه های مختلف به آن ها
              دسترسی داشته باشید.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={() => navigate('/login?redirect=/favorites')}>
                <LogIn className="h-4 w-4" />
                ورود به حساب کاربری
              </Button>
              <Link to="/register?redirect=/favorites">
                <Button size="lg" variant="outline">
                  ثبت نام سریع
                </Button>
              </Link>
            </div>
          </div>
        )}

        {isAuthenticated && loading && <PropertyGridSkeleton count={3} />}

        {isAuthenticated && !loading && items.length === 0 && (
          <EmptyState
            title="هنوز ملکی را ذخیره نکرده اید"
            description="در صفحه هر ملک یا روی کارت ملک ها، گزینه ذخیره را انتخاب کنید تا در این فهرست نمایش داده شود."
            actionLabel="مشاهده فهرست املاک"
            onAction={() => navigate('/properties')}
          />
        )}

        {isAuthenticated && !loading && items.length > 0 && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
