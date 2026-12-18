import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import {
  InteractiveLocationMap,
  TABRIZ_DEFAULT_CENTER,
} from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input, Textarea } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateFa, toPersianDigits } from '../../lib/formatters';
import {
  formatCoordinatesPair,
  normalizeAddressForCopy,
  parseCoordinatesInput,
  sanitizePostalCode,
} from '../../lib/geoMath';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { LatLngPoint, SavedLocationItem } from '../../types/kashaneh';

export function AdminSavedLocationsPage() {
  const { showToast } = useToast();

  const [locations, setLocations] = useState<SavedLocationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Form & Map Editor State (always manual submit; never auto-saved on search)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [focusLabel, setFocusLabel] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('مرجع');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [postalManuallyEdited, setPostalManuallyEdited] = useState(false);
  const [addressManuallyEdited, setAddressManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [coordsInput, setCoordsInput] = useState('');
  const [polygon, setPolygon] = useState<LatLngPoint[]>([]);
  const [copiedField, setCopiedField] = useState<'address' | 'postal' | 'coords' | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<SavedLocationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLocations = useCallback(async (query = '') => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await kashanehApi.listAdminSavedLocations(query);
      setLocations(items);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'خطا در دریافت فهرست مکان های ذخیره شده.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLocations(searchTerm);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchTerm, loadLocations]);

  const parsedCoords = parseCoordinatesInput(coordsInput);
  const parsedLat = parsedCoords?.lat ?? NaN;
  const parsedLng = parsedCoords?.lng ?? NaN;
  const hasValidCoords = Boolean(parsedCoords);

  const copyTextValue = async (val: string, field: 'address' | 'postal' | 'coords') => {
    const clean = field === 'address' ? normalizeAddressForCopy(val) : val.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard error
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setFocusedId(null);
    setFocusLabel(undefined);
    setName('');
    setCategory('مرجع');
    setAddress('');
    setPostalCode('');
    setPostalManuallyEdited(false);
    setAddressManuallyEdited(false);
    setDescription('');
    setCoordsInput('');
    setPolygon([]);
    setFormErrors({});
  };

  const handleFocusOnMap = (item: SavedLocationItem) => {
    setFocusedId(item.id);
    setFocusLabel(`نمایش روی نقشه: ${item.name}`);
    setCoordsInput(formatCoordinatesPair(item.latitude, item.longitude, 6));
    setPostalCode(item.postalCode || '');
    setPostalManuallyEdited(Boolean(item.postalCode));
    setAddress(item.address || '');
    setAddressManuallyEdited(Boolean(item.address));
    setPolygon(Array.isArray(item.polygon) ? item.polygon : []);
    setFormErrors({});
    if (editingId && editingId !== item.id) {
      setEditingId(null);
    }
  };

  const handleStartEdit = (item: SavedLocationItem) => {
    setEditingId(item.id);
    setFocusedId(item.id);
    setFocusLabel(`در حال ویرایش: ${item.name}`);
    setName(item.name);
    setCategory(item.category || 'مرجع');
    setAddress(item.address || '');
    setAddressManuallyEdited(Boolean(item.address));
    setPostalCode(item.postalCode || '');
    setPostalManuallyEdited(Boolean(item.postalCode));
    setDescription(item.description || '');
    setCoordsInput(formatCoordinatesPair(item.latitude, item.longitude, 6));
    setPolygon(Array.isArray(item.polygon) ? item.polygon : []);
    setFormErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const cleanName = name.trim();
    if (!cleanName) {
      errs.name = 'وارد کردن نام مکان الزامی است.';
    } else if (cleanName.length > 160) {
      errs.name = 'نام مکان نباید بیش از ۱۶۰ کاراکتر باشد.';
    }

    if (!coordsInput.trim()) {
      errs.coords = 'لطفا نقطه مورد نظر را روی نقشه انتخاب کنید یا مختصات معتبر وارد نمایید.';
    } else if (!hasValidCoords) {
      errs.coords = 'قالب مختصات معتبر نیست. نمونه صحیح: 38.0962, 46.2738';
    }

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      if (editingId) {
        const updated = await kashanehApi.updateAdminSavedLocation(editingId, {
          name: cleanName,
          category: category.trim(),
          address: address.trim(),
          postalCode: sanitizePostalCode(postalCode) || postalCode.trim(),
          latitude: parsedLat,
          longitude: parsedLng,
          polygon,
          description: description.trim(),
        });
        setLocations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        setFocusedId(updated.id);
        setFocusLabel(`بروزرسانی شد: ${updated.name}`);
        showToast('مکان ذخیره شده بروزرسانی شد', updated.name, 'success');
      } else {
        const created = await kashanehApi.createAdminSavedLocation({
          name: cleanName,
          category: category.trim(),
          address: address.trim(),
          postalCode: sanitizePostalCode(postalCode) || postalCode.trim(),
          latitude: parsedLat,
          longitude: parsedLng,
          polygon,
          description: description.trim(),
        });
        setLocations((prev) => [created, ...prev]);
        setFocusedId(created.id);
        setFocusLabel(`ثبت شد: ${created.name}`);
        showToast('مکان جدید ذخیره شد', created.name, 'success');
        setName('');
        setAddress('');
        setPostalCode('');
        setPostalManuallyEdited(false);
        setAddressManuallyEdited(false);
        setDescription('');
        setPolygon([]);
      }
      setEditingId(null);
    } catch (err) {
      showToast(
        'خطا در ذخیره مکان',
        err instanceof Error ? err.message : 'عملیات ذخیره سازی ناموفق بود.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteAdminSavedLocation(deleteTarget.id);
      setLocations((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (editingId === deleteTarget.id || focusedId === deleteTarget.id) {
        resetForm();
      }
      showToast(
        'مکان ذخیره شده حذف شد',
        `مکان «${deleteTarget.name}» حذف شد و هیچ تغییری در موقعیت املاک ایجاد نشد.`,
        'success'
      );
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        'خطا در حذف مکان',
        err instanceof Error ? err.message : 'امکان حذف این مکان وجود ندارد.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت مکان های ذخیره شده"
      breadcrumb="مکان های ذخیره شده"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            resetForm();
            void loadLocations(searchTerm);
          }}
        >
          <RefreshCw className="h-4 w-4" />
          بروزرسانی فهرست
        </Button>
      }
    >
      <SeoHead
        title="مدیریت مکان های ذخیره شده | پنل مدیریت کاشانه"
        description="جستجو روی نقشه OpenFreeMap و مدیریت مکان های منتخب و محدوده های پرکاربرد مدیران به صورت مستقل از موقعیت آگهی های املاک."
      />

      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-4 py-3.5 text-xs leading-6 text-[#0B1F3A] dark:text-[#E2C265]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
          <div>
            <p className="font-bold">
              ذخیره سازی مستقل از پرونده املاک
            </p>
            <p className="mt-0.5 text-slate-700 dark:text-slate-300">
              مکان های ذخیره شده در این بخش برای علامت گذاری نقاط مرجع، دفاتر، پروژه ها و محدوده های پرکاربرد مدیران نگهداری می شوند و ویرایش یا حذف آن ها هیچ تاثیری بر مختصات املاک ثبت شده ندارد.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Map & Create/Edit Form */}
          <div className="space-y-5 lg:col-span-7">
            <AdminSection
              title="نقشه تعاملی OpenFreeMap و انتخاب مختصات"
              icon={<MapPin className="h-4 w-4" />}
              variant="sky"
              persistKey="saved_loc_map"
            >
              <InteractiveLocationMap
                city="تبریز"
                district={editingId ? 'ویرایش مکان ذخیره شده' : 'ثبت مکان جدید'}
                focusLabel={focusLabel}
                resolvedAddressLabel={address || description}
                approximateMode={false}
                pickerMode={true}
                searchable={true}
                autoReverseOnPick={true}
                enableShareAndGeocode={true}
                enableBoundaryOverlay={true}
                allowPolygonDraw={true}
                allowMeasurement={true}
                boundaryPolygon={polygon}
                onBoundaryPolygonChange={setPolygon}
                polygonLabel={name || 'محدوده مکان ذخیره شده'}
                multiMarkers={locations.map((loc) => ({
                  id: loc.id,
                  title: loc.name,
                  subtitle: loc.address || loc.description || '',
                  badge: loc.category || undefined,
                  lat: loc.latitude,
                  lng: loc.longitude,
                  polygon: loc.polygon,
                  isSelected: focusedId === loc.id,
                }))}
                onMarkerClick={(markerId) => {
                  const found = locations.find((item) => item.id === markerId);
                  if (found) handleFocusOnMap(found);
                }}
                mapHeightClass="h-72 sm:h-80 md:h-96"
                coordinates={hasValidCoords ? { lat: parsedLat, lng: parsedLng } : null}
                locationSelected={hasValidCoords}
                onPickCoordinates={(coords) => {
                  setCoordsInput(formatCoordinatesPair(coords.lat, coords.lng, 6));
                  // Moving the pin updates address & postal code on the upcoming reverse response
                  setAddressManuallyEdited(false);
                  setPostalManuallyEdited(false);
                  setFormErrors((prev) => {
                    const next = { ...prev };
                    delete next.coords;
                    return next;
                  });
                }}
                onClearLocation={() => {
                  setCoordsInput('');
                  setFocusLabel(undefined);
                }}
                onSelectSearchResult={(item) => {
                  if (!name.trim()) {
                    setName(item.title);
                  }
                  if (item.address) {
                    setAddress(item.address);
                    setAddressManuallyEdited(false);
                  }
                  setFocusLabel(`نقطه جستجو: ${item.title}`);
                }}
                onReverseAddressResolved={(res) => {
                  if (!name.trim()) {
                    setName(res.neighbourhood || res.routeName || res.city || 'مکان منتخب');
                  }
                  if (res.formattedAddress && !addressManuallyEdited) {
                    setAddress(res.formattedAddress);
                  }
                  const validPostal = sanitizePostalCode(res.postalCode);
                  if (!postalManuallyEdited) {
                    setPostalCode(validPostal);
                  }
                  showToast(
                    'نشانی از سرویس نقشه دریافت شد',
                    res.formattedAddress || 'نشانی متنی در فیلد آدرس درج شد.',
                    'success'
                  );
                }}
              />
            </AdminSection>

            <AdminSection
              title={editingId ? 'ویرایش مکان ذخیره شده' : 'افزودن مکان جدید به فهرست'}
              icon={<Plus className="h-4 w-4" />}
              variant="gold"
              persistKey="saved_loc_form"
              headerActions={
                (editingId || hasValidCoords || name || description) ? (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                    پاک کردن فرم
                  </button>
                ) : undefined
              }
            >
              <form onSubmit={handleSubmit} noValidate className="space-y-4">

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="نام مکان *"
                  placeholder="مثال: دفتر مرکزی کاشانه یا پروژه برج سهند"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFormErrors((prev) => {
                      const next = { ...prev };
                      delete next.name;
                      return next;
                    });
                  }}
                  error={formErrors.name}
                />
                <Input
                  label="دسته بندی مکان"
                  placeholder="مثال: دفتر، پروژه، مرجع، محدوده"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    نشانی یا آدرس مکان (اختیاری)
                  </label>
                  {address.trim() && (
                    <button
                      type="button"
                      onClick={() => void copyTextValue(address, 'address')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                    >
                      {copiedField === 'address' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>کپی آدرس</span>
                    </button>
                  )}
                </div>
                <Input
                  placeholder="آدرس دقیق یا شناسایی شده از نقشه..."
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setAddressManuallyEdited(true);
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      مختصات *
                    </label>
                    {hasValidCoords && (
                      <button
                        type="button"
                        onClick={() => void copyTextValue(coordsInput, 'coords')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                      >
                        {copiedField === 'coords' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>کپی مختصات</span>
                      </button>
                    )}
                  </div>
                  <Input
                    dir="ltr"
                    placeholder={`${TABRIZ_DEFAULT_CENTER.lat.toFixed(4)}, ${TABRIZ_DEFAULT_CENTER.lng.toFixed(4)}`}
                    value={coordsInput}
                    onChange={(e) => {
                      setCoordsInput(e.target.value);
                      setFormErrors((prev) => {
                        const next = { ...prev };
                        delete next.coords;
                        return next;
                      });
                    }}
                    error={formErrors.coords}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      کد پستی
                    </label>
                    {postalCode.trim() && (
                      <button
                        type="button"
                        onClick={() => void copyTextValue(postalCode, 'postal')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                      >
                        {copiedField === 'postal' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>کپی کد پستی</span>
                      </button>
                    )}
                  </div>
                  <Input
                    dir="ltr"
                    placeholder="مثال: 5157912345"
                    value={postalCode}
                    onChange={(e) => {
                      setPostalCode(e.target.value);
                      setPostalManuallyEdited(true);
                    }}
                  />
                </div>
              </div>

              <Textarea
                label="توضیحات یا آدرس یادداشت (اختیاری)"
                rows={3}
                placeholder="توضیحات تکمیلی، مسیر دسترسی یا یادداشت مدیریتی درباره این مکان..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    انصراف از ویرایش
                  </Button>
                )}
                <Button type="submit" variant="gold" isLoading={saving} disabled={saving}>
                  {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {editingId ? 'ذخیره تغییرات مکان' : 'ذخیره مکان در سیستم'}
                </Button>
              </div>
            </form>
            </AdminSection>
          </div>

          {/* Saved Locations Directory */}
          <div className="lg:col-span-5">
            <AdminSection
              title="فهرست مکان های ذخیره شده"
              icon={<Search className="h-4 w-4" />}
              variant="default"
              persistKey="saved_loc_directory"
              badge={
                <span className="rounded-lg bg-[#0B1F3A]/10 px-2.5 py-0.5 text-xs font-bold text-[#0B1F3A] tabular-nums dark:bg-[#C59B27]/20 dark:text-[#E2C265]">
                  {toPersianDigits(locations.length)} مورد
                </span>
              }
              bodyClassName="p-0"
            >
              <div className="space-y-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="جستجو در نام یا توضیحات مکان های ذخیره شده..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:focus:border-[#C59B27]"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label="پاک کردن جستجو"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                {loading && <TableSkeleton rows={4} />}

                {!loading && loadError && (
                  <ErrorState description={loadError} onRetry={() => void loadLocations(searchTerm)} />
                )}

                {!loading && !loadError && locations.length === 0 && (
                  <EmptyState
                    title={searchTerm.trim() ? 'مکانی با این جستجو یافت نشد' : 'هنوز مکانی ذخیره نشده است'}
                    description={
                      searchTerm.trim()
                        ? 'عبارت جستجو را تغییر دهید یا پاک کنید.'
                        : 'با جستجو روی نقشه یا کلیک روی نقشه سمت راست، اولین مکان مرجع خود را ذخیره کنید.'
                    }
                  />
                )}

                {!loading &&
                  !loadError &&
                  locations.map((item) => {
                    const isFocused = focusedId === item.id;
                    const isEditingItem = editingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'rounded-2xl border p-4 transition-colors',
                          isEditingItem
                            ? 'border-[#C59B27] bg-[#C59B27]/10'
                            : isFocused
                              ? 'border-[#0B1F3A] bg-slate-50 dark:border-[#C59B27]/70 dark:bg-[#11223D]'
                              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#060F1D]'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-bold text-[#0B1F3A] dark:text-white">
                              {item.name}
                            </h3>
                            <p
                              dir="ltr"
                              className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-300"
                            >
                              {formatCoordinatesPair(item.latitude, item.longitude, 6)}
                            </p>
                            {item.postalCode && (
                              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                کد پستی:{' '}
                                <span dir="ltr" className="font-mono font-semibold tabular-nums">
                                  {item.postalCode}
                                </span>
                              </p>
                            )}
                          </div>
                          {isFocused && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              فعال روی نقشه
                            </span>
                          )}
                        </div>

                        {(item.category || item.address || (item.polygon && item.polygon.length >= 3)) && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {item.category && (
                              <span className="rounded-md bg-[#0B1F3A]/10 px-2 py-0.5 font-semibold text-[#0B1F3A] dark:bg-[#C59B27]/15 dark:text-[#E2C265]">
                                {item.category}
                              </span>
                            )}
                            {item.polygon && item.polygon.length >= 3 && (
                              <span className="rounded-md bg-sky-100 px-2 py-0.5 font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                محدوده {toPersianDigits(item.polygon.length)} نقطه ای
                              </span>
                            )}
                          </div>
                        )}
                        {item.address && (
                          <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                            {item.address}
                          </p>
                        )}
                        {item.description && (
                          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                            {item.description}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <span className="tabular-nums">
                            ثبت: {formatDateFa(item.createdAt)}
                            {item.createdByUsername ? ` (${item.createdByUsername})` : ''}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFocusOnMap(item)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] transition hover:border-[#0B1F3A] dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200 dark:hover:border-[#C59B27]"
                            >
                              <Eye className="h-3 w-3" />
                              مشاهده روی نقشه
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] transition hover:bg-[#C59B27]/20 dark:text-[#E2C265]"
                            >
                              <Pencil className="h-3 w-3" />
                              ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                              حذف
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </AdminSection>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="تایید حذف مکان ذخیره شده"
        description={
          deleteTarget
            ? `آیا از حذف مکان «${deleteTarget.name}» اطمینان دارید؟`
            : undefined
        }
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            حذف این مکان فقط از فهرست مکان های ذخیره شده انجام می شود و هیچ تاثیری بر موقعیت جغرافیایی یا اطلاعات آگهی های املاک ثبت شده نخواهد گذاشت.
          </p>
          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleting}
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              <Trash2 className="h-4 w-4" />
              تایید و حذف نهایی
            </Button>
          </div>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
