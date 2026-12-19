import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  Map as MapIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Star,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { MapStyleThumbnail } from '../../components/property/MapStyleThumbnail';
import { Button } from '../../components/ui/Button';
import { useMapConfig } from '../../contexts/MapConfigContext';
import { useToast } from '../../contexts/ToastContext';
import { toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AdminMapSettings,
  GeocodingProviderKey,
  MapServiceStatus,
  MapStyleItem,
  MapStyleTestResult,
  RoutingProviderKey,
} from '../../types/kashaneh';

const DEFAULT_FALLBACK_SETTINGS: AdminMapSettings = {
  engine: 'openfreemap-maplibre',
  activeStyleId: 'liberty',
  activeStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
  styles: [],
  defaultCenter: { lat: 38.0792, lng: 46.2887 },
  defaultZoom: 13,
  minZoom: 4,
  maxZoom: 19,
  defaultPitch: 0,
  defaultBearing: 0,
  allowRotation: true,
  allowPitch: true,
  showLabels: true,
  showStreetNames: true,
  showPlaceNames: true,
  show3dBuildings: false,
  showMarkers: true,
  showControls: true,
  showZoomControl: true,
  showCompassControl: true,
  showFullscreenControl: true,
  showScaleControl: true,
  enableGeolocation: true,
  enableRouting: true,
  enableMeasurement: true,
  enablePolygonDraw: true,
  enableBoundaryOverlay: true,
  mobileDefaultZoom: 12,
  mobileCompactControls: true,
  mobileShowTools: true,
  geocodingProvider: 'nominatim',
  customGeocodingUrl: '',
  routingProvider: 'osrm',
  customRoutingUrl: '',
  updatedAt: '',
};

function ToggleField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-[#060F1D]/70 dark:hover:bg-[#060F1D]">
      <div className="min-w-0">
        <div className="text-xs font-bold text-[#0B1F3A] dark:text-white">{label}</div>
        {hint && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0B1F3A]"
      />
    </label>
  );
}

export function AdminMapSettingsPage() {
  const { showToast } = useToast();
  const { reloadMapConfig } = useMapConfig();

  const [settings, setSettings] = useState<AdminMapSettings>(DEFAULT_FALLBACK_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<MapServiceStatus | null>(null);

  const [newStyleName, setNewStyleName] = useState('');
  const [newStyleUrl, setNewStyleUrl] = useState('');
  const [newStyleDesc, setNewStyleDesc] = useState('');
  const [newStyleActivate, setNewStyleActivate] = useState(false);
  const [addingStyle, setAddingStyle] = useState(false);

  const [testingStyleId, setTestingStyleId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, MapStyleTestResult>>({});
  const [customTestResult, setCustomTestResult] = useState<MapStyleTestResult | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await kashanehApi.getAdminMapConfig();
      setSettings(data);
    } catch (err) {
      showToast(
        'خطا در دریافت تنظیمات نقشه',
        err instanceof Error ? err.message : 'اتصال به سرور نقشه برقرار نشد.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const checkStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await kashanehApi.getMapServiceStatus();
      setServiceStatus(st);
    } catch (err) {
      showToast(
        'خطا در بررسی وضعیت سرویس ها',
        err instanceof Error ? err.message : 'بررسی وضعیت ناموفق بود.',
        'error'
      );
    } finally {
      setStatusLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadSettings();
    void checkStatus();
  }, [loadSettings, checkStatus]);

  const activeStyle = useMemo<MapStyleItem | undefined>(() => {
    return settings.styles.find((s) => s.id === settings.activeStyleId) ?? settings.styles[0];
  }, [settings.styles, settings.activeStyleId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await kashanehApi.updateAdminMapConfig({
        defaultCenter: settings.defaultCenter,
        defaultZoom: settings.defaultZoom,
        minZoom: settings.minZoom,
        maxZoom: settings.maxZoom,
        defaultPitch: settings.defaultPitch,
        defaultBearing: settings.defaultBearing,
        allowRotation: settings.allowRotation,
        allowPitch: settings.allowPitch,
        showLabels: settings.showLabels,
        showStreetNames: settings.showStreetNames,
        showPlaceNames: settings.showPlaceNames,
        show3dBuildings: settings.show3dBuildings,
        showMarkers: settings.showMarkers,
        showControls: settings.showControls,
        showZoomControl: settings.showZoomControl,
        showCompassControl: settings.showCompassControl,
        showFullscreenControl: settings.showFullscreenControl,
        showScaleControl: settings.showScaleControl,
        enableGeolocation: settings.enableGeolocation,
        enableRouting: settings.enableRouting,
        enableMeasurement: settings.enableMeasurement,
        enablePolygonDraw: settings.enablePolygonDraw,
        enableBoundaryOverlay: settings.enableBoundaryOverlay,
        mobileDefaultZoom: settings.mobileDefaultZoom,
        mobileCompactControls: settings.mobileCompactControls,
        mobileShowTools: settings.mobileShowTools,
        geocodingProvider: settings.geocodingProvider,
        customGeocodingUrl: settings.customGeocodingUrl,
        routingProvider: settings.routingProvider,
        customRoutingUrl: settings.customRoutingUrl,
      });
      setSettings(updated);
      await reloadMapConfig();
      showToast('ذخیره موفق', 'تنظیمات نقشه OpenFreeMap در سراسر سایت اعمال شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'ذخیره تنظیمات نقشه انجام نشد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const updated = await kashanehApi.resetAdminMapConfig();
      setSettings(updated);
      await reloadMapConfig();
      showToast('بازنشانی انجام شد', 'تنظیمات نقشه به حالت پیش فرض OpenFreeMap Liberty بازگشت.', 'info');
    } catch (err) {
      showToast(
        'خطا در بازنشانی',
        err instanceof Error ? err.message : 'بازنشانی تنظیمات انجام نشد.',
        'error'
      );
    } finally {
      setResetting(false);
    }
  };

  const handleActivateStyle = async (styleId: string) => {
    try {
      const updated = await kashanehApi.activateAdminMapStyle(styleId);
      setSettings(updated);
      await reloadMapConfig();
      showToast('استایل فعال شد', 'سبک انتخابی نقشه در کل سایت فعال شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در فعال سازی استایل',
        err instanceof Error ? err.message : 'تغییر استایل انجام نشد.',
        'error'
      );
    }
  };

  const handleSetDefaultStyle = async (styleId: string) => {
    try {
      const updated = await kashanehApi.setDefaultAdminMapStyle(styleId);
      setSettings(updated);
      await reloadMapConfig();
      showToast('استایل پیش فرض تنظیم شد', 'این استایل به عنوان پیش فرض نقشه های جدید ذخیره شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در تنظیم استایل پیش فرض',
        err instanceof Error ? err.message : 'تغییر استایل پیش فرض انجام نشد.',
        'error'
      );
    }
  };

  const handleToggleStyleEnabled = async (styleId: string, nextEnabled: boolean) => {
    try {
      const updated = await kashanehApi.updateAdminMapStyle(styleId, { isEnabled: nextEnabled });
      setSettings(updated);
      await reloadMapConfig();
      showToast(
        nextEnabled ? 'استایل فعال شد' : 'استایل غیرفعال شد',
        nextEnabled
          ? 'این استایل در انتخاب گر عمومی نقشه ها نمایش داده می شود.'
          : 'این استایل از انتخاب گر عمومی نقشه ها مخفی شد.',
        'info'
      );
    } catch (err) {
      showToast(
        'خطا در تغییر وضعیت استایل',
        err instanceof Error ? err.message : 'حداقل یک استایل باید فعال بماند.',
        'error'
      );
    }
  };

  const handleDeleteStyle = async (styleId: string) => {
    try {
      const updated = await kashanehApi.deleteAdminMapStyle(styleId);
      setSettings(updated);
      await reloadMapConfig();
      showToast('استایل حذف شد', 'استایل سفارشی از فهرست حذف شد.', 'info');
    } catch (err) {
      showToast(
        'خطا در حذف استایل',
        err instanceof Error ? err.message : 'حذف استایل انجام نشد.',
        'error'
      );
    }
  };

  const handleTestStyle = async (payload: { styleId?: string; styleUrl?: string }) => {
    const key = payload.styleId || 'custom';
    setTestingStyleId(key);
    try {
      const res = await kashanehApi.testAdminMapStyle(payload);
      if (payload.styleId) {
        setTestResults((prev) => ({ ...prev, [payload.styleId!]: res }));
      } else {
        setCustomTestResult(res);
      }
      if (res.ok) {
        showToast(
          'آزمون استایل موفق بود',
          `تعداد لایه ها: ${toPersianDigits(res.capabilities.layerCount)} | منابع: ${toPersianDigits(res.capabilities.sourceCount)}`,
          'success'
        );
      } else {
        showToast('آزمون استایل ناموفق', res.error || 'ساختار استایل معتبر نیست.', 'error');
      }
    } catch (err) {
      showToast(
        'خطا در آزمون استایل',
        err instanceof Error ? err.message : 'بررسی فایل JSON استایل ناموفق بود.',
        'error'
      );
    } finally {
      setTestingStyleId(null);
    }
  };

  const handleAddCustomStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStyleName.trim() || !newStyleUrl.trim()) {
      showToast('اطلاعات ناقص', 'نام و آدرس HTTPS فایل استایل MapLibre الزامی است.', 'error');
      return;
    }
    setAddingStyle(true);
    try {
      const { config } = await kashanehApi.addAdminMapStyle({
        name: newStyleName.trim(),
        styleUrl: newStyleUrl.trim(),
        description: newStyleDesc.trim(),
        activate: newStyleActivate,
      });
      setSettings(config);
      setNewStyleName('');
      setNewStyleUrl('');
      setNewStyleDesc('');
      setNewStyleActivate(false);
      setCustomTestResult(null);
      await reloadMapConfig();
      showToast('استایل جدید ثبت شد', 'استایل سفارشی MapLibre به گالری اضافه شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در افزودن استایل',
        err instanceof Error ? err.message : 'ثبت استایل سفارشی ناموفق بود.',
        'error'
      );
    } finally {
      setAddingStyle(false);
    }
  };

  const updateField = <K extends keyof AdminMapSettings>(key: K, value: AdminMapSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <AdminLayout
      title="مدیریت و تنظیمات نقشه"
      breadcrumb="سیستم مکانی OpenFreeMap و MapLibre GL JS"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleReset()}
            disabled={resetting || loading}
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">بازنشانی پیش فرض</span>
          </Button>
          <Button size="sm" onClick={() => void handleSave()} disabled={saving || loading}>
            <Save className="h-4 w-4" />
            <span>{saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Section 1: Service Health & Live Preview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                  وضعیت سرویس های نقشه و پیش نمایش زنده
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  موتور اختصاصی پروژه: OpenFreeMap + MapLibre GL JS (بدون وابستگی به سرویس های تجاری خارجی)
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void checkStatus()}
              disabled={statusLoading}
            >
              <RefreshCw className={`h-4 w-4 ${statusLoading ? 'animate-spin' : ''}`} />
              <span>بررسی مجدد سرویس ها</span>
            </Button>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">سرور استایل نقشه</span>
                {serviceStatus?.styleReachable ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                )}
              </div>
              <p className="mt-1 text-xs font-bold text-[#0B1F3A] dark:text-white">
                {activeStyle?.name || 'OpenFreeMap Liberty'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {serviceStatus
                  ? serviceStatus.styleReachable
                    ? 'در دسترس و استاندارد'
                    : serviceStatus.styleError || 'غیرقابل دسترس'
                  : 'در حال بررسی...'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">سرویس جستجو و آدرس دهی</span>
                {serviceStatus?.geocodingReachable ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-500" />
                )}
              </div>
              <p className="mt-1 text-xs font-bold text-[#0B1F3A] dark:text-white uppercase">
                {settings.geocodingProvider}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {serviceStatus
                  ? serviceStatus.geocodingReachable
                    ? 'اتصال فعال'
                    : 'آفلاین یا محدود شده'
                  : 'در حال بررسی...'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">سرویس مسیریابی</span>
                {settings.routingProvider === 'none' || !settings.enableRouting ? (
                  <AlertTriangle className="h-4 w-4 text-slate-400" />
                ) : serviceStatus?.routingReachable ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-500" />
                )}
              </div>
              <p className="mt-1 text-xs font-bold text-[#0B1F3A] dark:text-white uppercase">
                {settings.enableRouting ? settings.routingProvider : 'غیرفعال'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {!settings.enableRouting || settings.routingProvider === 'none'
                  ? 'در تنظیمات غیرفعال است'
                  : serviceStatus?.routingReachable
                    ? 'اتصال OSRM فعال'
                    : 'در دسترس نیست (بدون مسیر فرضی)'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold text-[#0B1F3A] dark:text-white">
                پیش نمایش زنده با تنظیمات فعلی (برای تغییر مرکز پیش فرض روی نقشه کلیک کنید)
              </span>
              <span dir="ltr" className="text-[11px] text-slate-500">
                {settings.defaultCenter.lat.toFixed(5)}, {settings.defaultCenter.lng.toFixed(5)} | Z:
                {toPersianDigits(settings.defaultZoom)}
              </span>
            </div>
            <InteractiveLocationMap
              city="تبریز"
              district=""
              coordinates={settings.defaultCenter}
              locationSelected
              approximateMode={false}
              pickerMode
              searchable
              mapHeightClass="h-72 sm:h-80"
              activeStyleIdOverride={settings.activeStyleId}
              onStyleChange={(styleId) => void handleActivateStyle(styleId)}
              configOverrides={settings}
              onPickCoordinates={(coords) => updateField('defaultCenter', coords)}
            />
          </div>
        </section>

        {/* Section 2: Style Gallery & Custom Styles */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                گالری استایل های OpenFreeMap و افزودن استایل سفارشی
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                استایل فعال در کل سایت و پنل مدیریت استفاده می شود. امکان آزمون JSON قبل از فعال سازی فراهم است.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {settings.styles.map((style) => {
              const testRes = testResults[style.id];
              const isTesting = testingStyleId === style.id;
              const isStyleActive = Boolean(style.isActive || style.id === settings.activeStyleId);
              const isStyleDefault = Boolean(style.isDefault || style.id === settings.defaultStyleId);
              const isStyleEnabled = style.isEnabled !== false;
              return (
                <div
                  key={style.id}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                    isStyleActive
                      ? 'border-[#C59B27] bg-[#C59B27]/5 dark:bg-[#C59B27]/10'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-[#060F1D]/60'
                  }`}
                >
                  <div>
                    <div className="mb-3">
                      <MapStyleThumbnail
                        styleId={style.id}
                        name={style.name}
                        isActive={isStyleActive}
                        isDefault={isStyleDefault}
                        isDisabled={!isStyleEnabled}
                        supports3d={style.capabilities.supports3dBuildings}
                      />
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-extrabold text-[#0B1F3A] dark:text-white">
                        {style.name}
                      </h3>
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={isStyleEnabled}
                          onChange={(e) => void handleToggleStyleEnabled(style.id, e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-[#0B1F3A]"
                        />
                        <span>{isStyleEnabled ? 'مجاز' : 'مخفی'}</span>
                      </label>
                    </div>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                      {style.description || 'استایل برداری MapLibre GL JS'}
                    </p>
                    <p
                      dir="ltr"
                      className="mt-2 truncate rounded-lg bg-white px-2 py-1 text-[10px] text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {style.styleUrl}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                      {isStyleActive && (
                        <span className="rounded bg-[#C59B27] px-1.5 py-0.5 font-bold text-[#060F1D]">
                          فعال فعلی
                        </span>
                      )}
                      {isStyleDefault && (
                        <span className="rounded bg-[#0B1F3A] px-1.5 py-0.5 font-bold text-[#E2C265]">
                          پیش فرض سایت
                        </span>
                      )}
                      {style.capabilities.supports3dBuildings && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          پشتیبانی سه بعدی
                        </span>
                      )}
                      {style.capabilities.layerCount > 0 && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {toPersianDigits(style.capabilities.layerCount)} لایه
                        </span>
                      )}
                      {(testRes?.ok || style.testStatus === 'ok') && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          JSON سالم
                        </span>
                      )}
                      {(testRes && !testRes.ok) || style.testStatus === 'error' ? (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                          خطای اتصال
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800">
                    {!isStyleActive && isStyleEnabled && (
                      <Button
                        size="sm"
                        onClick={() => void handleActivateStyle(style.id)}
                        className="text-[11px] px-2.5 py-1.5"
                      >
                        فعال سازی
                      </Button>
                    )}
                    {!isStyleDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleSetDefaultStyle(style.id)}
                        className="text-[11px] px-2.5 py-1.5"
                      >
                        <Star className="h-3 w-3 text-[#C59B27]" />
                        پیش فرض
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isTesting}
                      onClick={() => void handleTestStyle({ styleId: style.id, styleUrl: style.styleUrl })}
                      className="text-[11px] px-2.5 py-1.5"
                    >
                      {isTesting ? 'در حال آزمون...' : 'آزمون JSON'}
                    </Button>
                    {!style.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteStyle(style.id)}
                        className="mr-auto rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="حذف استایل سفارشی"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void handleAddCustomStyle(e)}
            className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-[#060F1D]/60"
          >
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F3A] dark:text-white">
              <Plus className="h-4 w-4 text-[#C59B27]" />
              <span>افزودن استایل سفارشی HTTPS (استاندارد MapLibre v8)</span>
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="text"
                value={newStyleName}
                onChange={(e) => setNewStyleName(e.target.value)}
                placeholder="نام استایل (مثال: نقشه اختصاصی تبریز)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="url"
                dir="ltr"
                value={newStyleUrl}
                onChange={(e) => setNewStyleUrl(e.target.value)}
                placeholder="https://tiles.example.com/styles/custom.json"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newStyleDesc}
                onChange={(e) => setNewStyleDesc(e.target.value)}
                placeholder="توضیحات کوتاه (اختیاری)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={newStyleActivate}
                  onChange={(e) => setNewStyleActivate(e.target.checked)}
                />
                <span>بلافاصله به عنوان استایل فعال انتخاب شود</span>
              </label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!newStyleUrl.trim() || testingStyleId === 'custom'}
                  onClick={() => void handleTestStyle({ styleUrl: newStyleUrl.trim() })}
                >
                  آزمون آدرس
                </Button>
                <Button type="submit" size="sm" disabled={addingStyle}>
                  {addingStyle ? 'در حال ثبت...' : 'افزودن استایل'}
                </Button>
              </div>
            </div>
            {customTestResult && (
              <p
                className={`mt-2 text-xs font-medium ${
                  customTestResult.ok ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {customTestResult.ok
                  ? `آدرس معتبر است (${toPersianDigits(customTestResult.capabilities.layerCount)} لایه، ${toPersianDigits(customTestResult.capabilities.sourceCount)} منبع داده).`
                  : customTestResult.error}
              </p>
            )}
          </form>
        </section>

        {/* Section 3: Display, Camera & Layers */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                تنظیمات نمایش، دوربین و لایه های نقشه
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                کنترل مرکز پیش فرض، زوم، زاویه دید، لایه ساختمان سه بعدی و برچسب معابر و محله ها
              </p>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="col-span-2 sm:col-span-1 lg:col-span-2">
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                مختصات مرکز پیش فرض
              </label>
              <input
                type="text"
                dir="ltr"
                value={`${Number(settings.defaultCenter.lat).toFixed(4)}, ${Number(settings.defaultCenter.lng).toFixed(4)}`}
                onChange={(e) => {
                  const parts = e.target.value
                    .replace(/،/g, ',')
                    .split(/[,\s]+/)
                    .filter(Boolean);
                  if (parts.length === 2) {
                    const lat = Number(parts[0]);
                    const lng = Number(parts[1]);
                    if (
                      Number.isFinite(lat) &&
                      Number.isFinite(lng) &&
                      lat >= -90 &&
                      lat <= 90 &&
                      lng >= -180 &&
                      lng <= 180
                    ) {
                      updateField('defaultCenter', { lat, lng });
                    }
                  }
                }}
                placeholder="38.0792, 46.2887"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                زوم پیش فرض
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={settings.defaultZoom}
                onChange={(e) => updateField('defaultZoom', Number(e.target.value) || 13)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                حداقل / حداکثر زوم
              </label>
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={settings.minZoom}
                  onChange={(e) => updateField('minZoom', Number(e.target.value) || 4)}
                  className="w-1/2 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={5}
                  max={22}
                  value={settings.maxZoom}
                  onChange={(e) => updateField('maxZoom', Number(e.target.value) || 19)}
                  className="w-1/2 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                زاویه دید (Pitch)
              </label>
              <input
                type="number"
                min={0}
                max={75}
                value={settings.defaultPitch}
                onChange={(e) => updateField('defaultPitch', Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                جهت نقشه (Bearing)
              </label>
              <input
                type="number"
                min={-180}
                max={180}
                value={settings.defaultBearing}
                onChange={(e) => updateField('defaultBearing', Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ToggleField
              label="نمایش ساختمان های سه بعدی"
              hint="فعال سازی لایه fill-extrusion در استایل هایی مانند Liberty"
              checked={settings.show3dBuildings}
              onChange={(v) => updateField('show3dBuildings', v)}
            />
            <ToggleField
              label="نمایش کلی برچسب ها"
              checked={settings.showLabels}
              onChange={(v) => updateField('showLabels', v)}
            />
            <ToggleField
              label="نمایش نام خیابان ها و معابر"
              checked={settings.showStreetNames}
              onChange={(v) => updateField('showStreetNames', v)}
            />
            <ToggleField
              label="نمایش نام محله ها و شهرها"
              checked={settings.showPlaceNames}
              onChange={(v) => updateField('showPlaceNames', v)}
            />
            <ToggleField
              label="امکان چرخش نقشه"
              checked={settings.allowRotation}
              onChange={(v) => updateField('allowRotation', v)}
            />
            <ToggleField
              label="امکان تغییر زاویه سه بعدی"
              checked={settings.allowPitch}
              onChange={(v) => updateField('allowPitch', v)}
            />
            <ToggleField
              label="نمایش نشانگرها (Marker)"
              checked={settings.showMarkers}
              onChange={(v) => updateField('showMarkers', v)}
            />
          </div>
        </section>

        {/* Section 4: Controls, Tools & Mobile */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                  کنترل ها و ابزارهای تحلیلی
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ToggleField
                label="نمایش کنترل های نقشه"
                checked={settings.showControls}
                onChange={(v) => updateField('showControls', v)}
              />
              <ToggleField
                label="دکمه بزرگنمایی / کوچک نمایی"
                checked={settings.showZoomControl}
                onChange={(v) => updateField('showZoomControl', v)}
              />
              <ToggleField
                label="قطب نما و بازنشانی شمال"
                checked={settings.showCompassControl}
                onChange={(v) => updateField('showCompassControl', v)}
              />
              <ToggleField
                label="حالت تمام صفحه"
                checked={settings.showFullscreenControl}
                onChange={(v) => updateField('showFullscreenControl', v)}
              />
              <ToggleField
                label="مقیاس متری نقشه"
                checked={settings.showScaleControl}
                onChange={(v) => updateField('showScaleControl', v)}
              />
              <ToggleField
                label="مکان یاب GPS کاربر"
                checked={settings.enableGeolocation}
                onChange={(v) => updateField('enableGeolocation', v)}
              />
              <ToggleField
                label="ابزار مسیریابی (OSRM)"
                checked={settings.enableRouting}
                onChange={(v) => updateField('enableRouting', v)}
              />
              <ToggleField
                label="ابزار فاصله سنج و مساحت سنج"
                checked={settings.enableMeasurement}
                onChange={(v) => updateField('enableMeasurement', v)}
              />
              <ToggleField
                label="ترسیم و ویرایش چندضلعی ملک"
                checked={settings.enablePolygonDraw}
                onChange={(v) => updateField('enablePolygonDraw', v)}
              />
              <ToggleField
                label="نمایش لایه محدوده و مرز"
                checked={settings.enableBoundaryOverlay}
                onChange={(v) => updateField('enableBoundaryOverlay', v)}
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                    تنظیمات اختصاصی موبایل
                  </h2>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    زوم پیش فرض در نمایشگر موبایل
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={19}
                    value={settings.mobileDefaultZoom}
                    onChange={(e) => updateField('mobileDefaultZoom', Number(e.target.value) || 12)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <ToggleField
                  label="کنترل های فشرده در موبایل"
                  checked={settings.mobileCompactControls}
                  onChange={(v) => updateField('mobileCompactControls', v)}
                />
                <ToggleField
                  label="نمایش ابزارهای اندازه گیری و مسیریابی در موبایل"
                  checked={settings.mobileShowTools}
                  onChange={(v) => updateField('mobileShowTools', v)}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C59B27]">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                    ارائه دهندگان جستجو، آدرس دهی و مسیریابی
                  </h2>
                </div>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-slate-600 dark:text-slate-300">
                    سرویس جستجو و تبدیل مختصات به آدرس
                  </label>
                  <select
                    value={settings.geocodingProvider}
                    onChange={(e) => updateField('geocodingProvider', e.target.value as GeocodingProviderKey)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="nominatim">OpenStreetMap Nominatim (پیش فرض)</option>
                    <option value="photon">Komoot Photon</option>
                    <option value="custom">سرور سفارشی HTTPS</option>
                  </select>
                </div>
                {settings.geocodingProvider === 'custom' && (
                  <input
                    type="url"
                    dir="ltr"
                    value={settings.customGeocodingUrl}
                    onChange={(e) => updateField('customGeocodingUrl', e.target.value)}
                    placeholder="https://nominatim.example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                )}
                <div>
                  <label className="mb-1 block font-bold text-slate-600 dark:text-slate-300">
                    سرویس مسیریابی
                  </label>
                  <select
                    value={settings.routingProvider}
                    onChange={(e) => updateField('routingProvider', e.target.value as RoutingProviderKey)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="osrm">OSRM Public Routing (پیش فرض)</option>
                    <option value="custom">سرور OSRM اختصاصی HTTPS</option>
                    <option value="none">غیرفعال</option>
                  </select>
                </div>
                {settings.routingProvider === 'custom' && (
                  <input
                    type="url"
                    dir="ltr"
                    value={settings.customRoutingUrl}
                    onChange={(e) => updateField('customRoutingUrl', e.target.value)}
                    placeholder="https://osrm.example.com/route/v1/driving"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end gap-3 pb-4">
          <Button variant="outline" onClick={() => void handleReset()} disabled={resetting}>
            <RotateCcw className="h-4 w-4" />
            <span>بازنشانی کامل به پیش فرض</span>
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            <MapIcon className="h-4 w-4" />
            <span>{saving ? 'در حال ذخیره...' : 'ذخیره و اعمال در کل سایت'}</span>
          </Button>
        </div>
      </div>
    </AdminLayout>
  );
}
