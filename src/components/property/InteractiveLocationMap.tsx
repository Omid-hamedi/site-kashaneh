import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { NeshanReverseResult, NeshanSearchResult } from '../../types/kashaneh';

export const TABRIZ_DEFAULT_CENTER = { lat: 38.0792, lng: 46.2887 };
const TABRIZ_DEFAULT_ZOOM = 13;
const NESHAN_CSS_URL = 'https://static.neshan.org/sdk/leaflet/v1.9.4/neshan-sdk/v1.0.8/index.css';
const NESHAN_JS_URL = 'https://static.neshan.org/sdk/leaflet/v1.9.4/neshan-sdk/v1.0.8/index.js';

interface NeshanLeafletGlobal {
  Map: new (
    element: HTMLElement,
    options: {
      key: string;
      maptype?: string;
      poi?: boolean;
      traffic?: boolean;
      center: [number, number];
      zoom: number;
      zoomControl?: boolean;
    }
  ) => NeshanMapInstance;
  circle: (
    latlng: [number, number],
    options: {
      radius: number;
      color: string;
      fillColor: string;
      fillOpacity: number;
      weight: number;
    }
  ) => NeshanLayerInstance;
  marker: (
    latlng: [number, number],
    options?: {
      draggable?: boolean;
      icon?: unknown;
    }
  ) => NeshanMarkerInstance;
  divIcon: (options: {
    className?: string;
    html: string;
    iconSize: [number, number];
    iconAnchor: [number, number];
  }) => unknown;
}

interface NeshanMapInstance {
  on: (event: string, handler: (e: { latlng: { lat: number; lng: number } }) => void) => void;
  setView: (center: [number, number], zoom?: number, options?: { animate?: boolean }) => void;
  getCenter?: () => { lat: number; lng: number };
  getZoom: () => number;
  setZoom: (zoom: number) => void;
  invalidateSize: () => void;
  remove: () => void;
}

interface NeshanLayerInstance {
  addTo: (map: NeshanMapInstance) => this;
  setLatLng: (latlng: [number, number]) => void;
  remove: () => void;
}

interface NeshanMarkerInstance extends NeshanLayerInstance {
  on: (event: string, handler: () => void) => void;
  getLatLng: () => { lat: number; lng: number };
}

declare global {
  interface Window {
    L?: NeshanLeafletGlobal;
  }
}

let neshanSdkPromise: Promise<NeshanLeafletGlobal> | null = null;

function ensureNeshanCss(): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector('link[data-neshan-sdk-css="true"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = NESHAN_CSS_URL;
  link.setAttribute('data-neshan-sdk-css', 'true');
  document.head.appendChild(link);
}

function loadNeshanSdk(): Promise<NeshanLeafletGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('محیط مرورگر در دسترس نیست.'));
  }
  if (window.L && typeof window.L.Map === 'function') {
    ensureNeshanCss();
    return Promise.resolve(window.L);
  }
  if (neshanSdkPromise) {
    return neshanSdkPromise;
  }

  neshanSdkPromise = new Promise<NeshanLeafletGlobal>((resolve, reject) => {
    ensureNeshanCss();

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-neshan-sdk-js="true"]'
    );
    if (existingScript) {
      if (window.L && typeof window.L.Map === 'function') {
        resolve(window.L);
        return;
      }
      existingScript.addEventListener('load', () => {
        if (window.L && typeof window.L.Map === 'function') {
          resolve(window.L);
        } else {
          neshanSdkPromise = null;
          reject(new Error('بارگذاری کتابخانه نقشه نشان کامل نشد.'));
        }
      });
      existingScript.addEventListener('error', () => {
        neshanSdkPromise = null;
        reject(new Error('امکان دریافت فایل های نقشه نشان وجود ندارد.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = NESHAN_JS_URL;
    script.async = true;
    script.defer = true;
    script.setAttribute('data-neshan-sdk-js', 'true');
    script.onload = () => {
      if (window.L && typeof window.L.Map === 'function') {
        resolve(window.L);
      } else {
        neshanSdkPromise = null;
        reject(new Error('کتابخانه نقشه نشان مقداردهی نشد.'));
      }
    };
    script.onerror = () => {
      script.remove();
      neshanSdkPromise = null;
      reject(new Error('اتصال به سرویس نقشه نشان برقرار نشد. لطفا اینترنت خود را بررسی کنید.'));
    };
    document.head.appendChild(script);
  });

  return neshanSdkPromise;
}

function getConfiguredNeshanApiKey(): string {
  const raw = (import.meta.env?.VITE_NESHAN_MAP_API_KEY as string | undefined)?.trim() ?? '';
  if (!raw || raw.startsWith('CHANGE_ME')) {
    return '';
  }
  return raw;
}

function neshanCategoryLabel(category?: string): string {
  switch ((category || '').toLowerCase()) {
    case 'place':
      return 'مکان / کسب و کار';
    case 'municipal':
      return 'معبر / محله شهری';
    case 'region':
      return 'منطقه / شهر';
    default:
      return '';
  }
}

function createPinIcon(L: NeshanLeafletGlobal) {
  return L.divIcon({
    className: 'kashaneh-neshan-pin',
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:#0B1F3A;border:3px solid #FFFFFF;box-shadow:0 4px 14px rgba(11,31,58,0.45);display:flex;align-items:center;justify-content:center;"><span style="width:11px;height:11px;border-radius:9999px;background:#C59B27;display:block;"></span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export interface InteractiveLocationMapProps {
  city: string;
  district: string;
  address?: string;
  coordinates?: { lat: number; lng: number } | null;
  locationSelected?: boolean;
  approximateMode?: boolean;
  pickerMode?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  focusLabel?: string;
  loadingLocation?: boolean;
  mapHeightClass?: string;
  onPickCoordinates?: (coords: { lat: number; lng: number }) => void;
  onClearLocation?: () => void;
  onSelectSearchResult?: (result: NeshanSearchResult) => void;
  onReverseAddressResolved?: (result: NeshanReverseResult) => void;
}

export function InteractiveLocationMap({
  city,
  district,
  address,
  coordinates,
  locationSelected,
  approximateMode = true,
  pickerMode = false,
  searchable,
  searchPlaceholder = 'جستجوی خیابان، محله، میدان یا نام مکان در تبریز و سراسر کشور...',
  focusLabel,
  loadingLocation = false,
  mapHeightClass = 'h-64 sm:h-72 md:h-80',
  onPickCoordinates,
  onClearLocation,
  onSelectSearchResult,
  onReverseAddressResolved,
}: InteractiveLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<NeshanMapInstance | null>(null);
  const markerRef = useRef<NeshanMarkerInstance | null>(null);
  const circleRef = useRef<NeshanLayerInstance | null>(null);
  const onPickRef = useRef(onPickCoordinates);
  onPickRef.current = onPickCoordinates;

  const isSearchEnabled = typeof searchable === 'boolean' ? searchable : pickerMode;

  const hasPropCoords =
    Boolean(coordinates) &&
    typeof coordinates?.lat === 'number' &&
    Number.isFinite(coordinates.lat) &&
    typeof coordinates?.lng === 'number' &&
    Number.isFinite(coordinates.lng);
  const isPropLocationSelected =
    typeof locationSelected === 'boolean' ? locationSelected && hasPropCoords : hasPropCoords;

  // Local preview coordinates used only when explorer mode searches without external coordinates
  const [previewCoords, setPreviewCoords] = useState<{ lat: number; lng: number } | null>(null);
  const effectiveCoords = isPropLocationSelected && coordinates ? coordinates : previewCoords;
  const isLocationSelected = Boolean(effectiveCoords);

  const [sdkState, setSdkState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  // Neshan place search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NeshanSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedPlaceLabel, setSelectedPlaceLabel] = useState<string | null>(null);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);

  const searchSeqRef = useRef(0);
  const skipNextAutoSearchRef = useRef(false);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const mapCenterRef = useRef<{ lat: number; lng: number }>(
    effectiveCoords ?? TABRIZ_DEFAULT_CENTER
  );

  useEffect(() => {
    if (effectiveCoords) {
      mapCenterRef.current = effectiveCoords;
    }
  }, [effectiveCoords?.lat, effectiveCoords?.lng]);

  const apiKey = getConfiguredNeshanApiKey();
  const shouldRenderMapCanvas =
    !loadingLocation && (pickerMode || isSearchEnabled || isLocationSelected);

  const runSearch = useCallback(
    async (rawQuery: string, overrideCenter?: { lat: number; lng: number }) => {
      const clean = rawQuery.trim();
      if (clean.length < 2) {
        setSearchResults([]);
        setSearchError(null);
        setHasSearched(false);
        setDropdownOpen(false);
        return;
      }

      const reqId = ++searchSeqRef.current;
      setSearchLoading(true);
      setSearchError(null);
      setDropdownOpen(true);

      const liveCenter =
        overrideCenter ??
        (typeof mapRef.current?.getCenter === 'function' ? mapRef.current.getCenter() : null) ??
        effectiveCoords ??
        mapCenterRef.current ??
        TABRIZ_DEFAULT_CENTER;

      try {
        const results = await kashanehApi.searchNeshanPlaces(clean, {
          lat: liveCenter.lat,
          lng: liveCenter.lng,
        });
        if (searchSeqRef.current !== reqId) return;
        setSearchResults(results);
        setHasSearched(true);
      } catch (err) {
        if (searchSeqRef.current !== reqId) return;
        setSearchResults([]);
        setHasSearched(true);
        setSearchError(
          err instanceof Error ? err.message : 'خطا در برقراری ارتباط با سرویس جستجوی نشان.'
        );
      } finally {
        if (searchSeqRef.current === reqId) {
          setSearchLoading(false);
        }
      }
    },
    [effectiveCoords]
  );

  // Live autocomplete typing debounce (>= 2 chars)
  useEffect(() => {
    if (!isSearchEnabled) return;
    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }
    const clean = searchQuery.trim();
    if (clean.length < 2) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setSearchError(null);
      setHasSearched(false);
      setDropdownOpen(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(clean);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [searchQuery, isSearchEnabled, runSearch]);

  // Close search suggestions on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(ev.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [dropdownOpen]);

  useEffect(() => {
    if (!shouldRenderMapCanvas) return;
    if (typeof window === 'undefined') return;
    if (!apiKey) {
      setSdkState('error');
      setSdkError(
        'کلید وب مپ نشان (VITE_NESHAN_MAP_API_KEY) در تنظیمات محیطی تعریف نشده است.'
      );
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    setSdkState('loading');
    setSdkError(null);

    loadNeshanSdk()
      .then((L) => {
        if (cancelled || !containerRef.current) return;

        const initialLat =
          isLocationSelected && effectiveCoords ? effectiveCoords.lat : TABRIZ_DEFAULT_CENTER.lat;
        const initialLng =
          isLocationSelected && effectiveCoords ? effectiveCoords.lng : TABRIZ_DEFAULT_CENTER.lng;
        const initialZoom =
          !isLocationSelected
            ? TABRIZ_DEFAULT_ZOOM
            : approximateMode && !pickerMode
              ? 14
              : 15;

        const map = new L.Map(containerRef.current, {
          key: apiKey,
          maptype: 'neshan',
          poi: true,
          traffic: false,
          center: [initialLat, initialLng],
          zoom: initialZoom,
          zoomControl: false,
        });
        mapRef.current = map;
        mapCenterRef.current = { lat: initialLat, lng: initialLng };

        map.on('moveend', () => {
          if (typeof map.getCenter === 'function') {
            const c = map.getCenter();
            if (Number.isFinite(c?.lat) && Number.isFinite(c?.lng)) {
              mapCenterRef.current = {
                lat: Number(c.lat.toFixed(6)),
                lng: Number(c.lng.toFixed(6)),
              };
            }
          }
        });

        if (pickerMode) {
          map.on('click', (ev) => {
            const pickedLat = Number(ev.latlng.lat.toFixed(6));
            const pickedLng = Number(ev.latlng.lng.toFixed(6));
            setReverseError(null);
            onPickRef.current?.({ lat: pickedLat, lng: pickedLng });
          });
        }

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            mapRef.current?.invalidateSize();
          });
          resizeObserver.observe(containerRef.current);
        }

        window.setTimeout(() => {
          if (!cancelled) mapRef.current?.invalidateSize();
        }, 120);

        setSdkState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setSdkState('error');
        setSdkError(
          err instanceof Error ? err.message : 'خطا در بارگذاری سرویس نقشه نشان.'
        );
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [apiKey, shouldRenderMapCanvas, retryNonce, pickerMode, approximateMode]);

  // Synchronize marker / approximate circle cleanly without recreating the map instance
  useEffect(() => {
    const map = mapRef.current;
    const L = typeof window !== 'undefined' ? window.L : undefined;
    if (!map || !L || sdkState !== 'ready') return;

    if (approximateMode && !pickerMode) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (isLocationSelected && effectiveCoords) {
        if (circleRef.current) {
          circleRef.current.setLatLng([effectiveCoords.lat, effectiveCoords.lng]);
        } else {
          circleRef.current = L.circle([effectiveCoords.lat, effectiveCoords.lng], {
            radius: 450,
            color: '#2563EB',
            fillColor: '#60A5FA',
            fillOpacity: 0.22,
            weight: 2,
          }).addTo(map);
        }
        map.setView([effectiveCoords.lat, effectiveCoords.lng], 14, { animate: true });
      } else if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      return;
    }

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }

    if (isLocationSelected && effectiveCoords) {
      const targetPos: [number, number] = [effectiveCoords.lat, effectiveCoords.lng];
      if (markerRef.current) {
        markerRef.current.setLatLng(targetPos);
      } else {
        const marker = L.marker(targetPos, {
          draggable: pickerMode,
          icon: createPinIcon(L),
        }).addTo(map);
        if (pickerMode) {
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            setReverseError(null);
            onPickRef.current?.({
              lat: Number(pos.lat.toFixed(6)),
              lng: Number(pos.lng.toFixed(6)),
            });
          });
        }
        markerRef.current = marker;
      }
      const nextZoom = Math.max(map.getZoom(), 15);
      map.setView(targetPos, nextZoom, { animate: true });
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
      map.setView(
        [TABRIZ_DEFAULT_CENTER.lat, TABRIZ_DEFAULT_CENTER.lng],
        TABRIZ_DEFAULT_ZOOM,
        { animate: true }
      );
    }
  }, [
    sdkState,
    effectiveCoords?.lat,
    effectiveCoords?.lng,
    isLocationSelected,
    approximateMode,
    pickerMode,
  ]);

  const handleSelectSearchItem = (item: NeshanSearchResult) => {
    skipNextAutoSearchRef.current = true;
    setSearchQuery(item.title);
    setSelectedPlaceLabel(item.address ? `${item.title} (${item.address})` : item.title);
    setDropdownOpen(false);
    setReverseError(null);

    const nextCoords = {
      lat: Number(item.lat.toFixed(6)),
      lng: Number(item.lng.toFixed(6)),
    };

    if (pickerMode || onPickRef.current) {
      onPickRef.current?.(nextCoords);
    } else {
      setPreviewCoords(nextCoords);
    }

    if (mapRef.current) {
      mapRef.current.setView([nextCoords.lat, nextCoords.lng], 15, { animate: true });
    }

    onSelectSearchResult?.(item);
  };

  const handleReverseGeocodeClick = async () => {
    if (!effectiveCoords || !onReverseAddressResolved) return;
    setReverseLoading(true);
    setReverseError(null);
    try {
      const result = await kashanehApi.reverseGeocodeNeshan(
        effectiveCoords.lat,
        effectiveCoords.lng
      );
      onReverseAddressResolved(result);
    } catch (err) {
      setReverseError(
        err instanceof Error ? err.message : 'امکان دریافت نشانی متنی برای این مختصات وجود ندارد.'
      );
    } finally {
      setReverseLoading(false);
    }
  };

  const handleClearSearch = () => {
    searchSeqRef.current += 1;
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
    setHasSearched(false);
    setDropdownOpen(false);
    setSelectedPlaceLabel(null);
    if (!pickerMode) {
      setPreviewCoords(null);
    }
  };

  const handleZoomIn = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.min(18, map.getZoom() + 1));
  };

  const handleZoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.max(6, map.getZoom() - 1));
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setReverseError('مرورگر شما از دریافت موقعیت جغرافیایی پشتیبانی نمی کند.');
      return;
    }
    setLocatingUser(true);
    setReverseError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        mapCenterRef.current = coords;
        if (mapRef.current) {
          mapRef.current.setView([coords.lat, coords.lng], 15, { animate: true });
        }
        if (pickerMode && onPickRef.current) {
          onPickRef.current(coords);
        }
        if (searchQuery.trim().length >= 2) {
          void runSearch(searchQuery, coords);
        }
      },
      () => {
        setLocatingUser(false);
        setReverseError('دسترسی به موقعیت جغرافیایی مرورگر تایید نشد.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleRecenterTabriz = () => {
    const map = mapRef.current;
    if (!map) return;
    if (isLocationSelected && effectiveCoords && !pickerMode) {
      map.setView(
        [effectiveCoords.lat, effectiveCoords.lng],
        approximateMode ? 14 : 15,
        { animate: true }
      );
      return;
    }
    map.setView(
      [TABRIZ_DEFAULT_CENTER.lat, TABRIZ_DEFAULT_CENTER.lng],
      TABRIZ_DEFAULT_ZOOM,
      { animate: true }
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Compass className="h-4 w-4 shrink-0 text-[#C59B27]" />
          <span>
            {focusLabel
              ? focusLabel
              : pickerMode
                ? `تعیین موقعیت روی نقشه نشان (${city || 'تبریز'})`
                : isSearchEnabled && !approximateMode
                  ? `جستجو و مشاهده موقعیت روی نقشه نشان (${city || 'تبریز'})`
                  : approximateMode
                    ? `محدوده تقریبی در ${district || city}`
                    : `موقعیت دقیق ملک روی نقشه نشان (${district || city})`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!approximateMode && isLocationSelected && effectiveCoords && (
            <span
              className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200"
              dir="ltr"
            >
              {toPersianDigits(effectiveCoords.lat.toFixed(6))},{' '}
              {toPersianDigits(effectiveCoords.lng.toFixed(6))}
            </span>
          )}

          {pickerMode && isLocationSelected && onReverseAddressResolved && (
            <button
              type="button"
              disabled={reverseLoading}
              onClick={() => void handleReverseGeocodeClick()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/10 px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] transition hover:bg-[#C59B27]/20 disabled:opacity-60 dark:text-[#E2C265]"
            >
              {reverseLoading ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
              دریافت نشانی متنی این نقطه
            </button>
          )}

          {pickerMode && isLocationSelected && onClearLocation && (
            <button
              type="button"
              onClick={onClearLocation}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف موقعیت
            </button>
          )}

          {approximateMode && !pickerMode && isLocationSelected && (
            <span className="text-xs font-medium text-[#B4881E] dark:text-[#D4AF37]">
              نمایش محدوده تقریبی
            </span>
          )}
        </div>
      </div>

      {isSearchEnabled && (
        <div
          ref={searchWrapperRef}
          role="search"
          aria-label="جستجوی مکان در نقشه نشان"
          className="relative border-b border-slate-200 bg-slate-50/75 px-4 py-3 dark:border-slate-800 dark:bg-[#060F1D]/75"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2 && (searchResults.length > 0 || searchError || hasSearched)) {
                    setDropdownOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runSearch(searchQuery);
                  } else if (e.key === 'Escape') {
                    setDropdownOpen(false);
                  }
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-11 sm:h-10 w-full rounded-xl border border-slate-200 bg-white pr-9 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:focus:border-[#C59B27]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="پاک کردن عبارت جستجو"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locatingUser}
                title="تنظیم مرکز جستجو روی موقعیت فعلی من"
                className="inline-flex h-11 sm:h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {locatingUser ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-[#047857] dark:text-[#C59B27]" />
                )}
                <span>موقعیت من</span>
              </button>
              <button
                type="button"
                onClick={() => void runSearch(searchQuery)}
                disabled={searchLoading || searchQuery.trim().length < 2}
                className="inline-flex h-11 sm:h-10 flex-1 sm:flex-initial shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 text-xs font-semibold text-white transition hover:bg-[#13294B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#C59B27] dark:text-[#060F1D] dark:hover:bg-[#d6ac33]"
              >
                {searchLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                جستجوی مکان
              </button>
            </div>
          </div>

          {selectedPlaceLabel && !dropdownOpen && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#0B1F3A] dark:text-[#E2C265]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C59B27]" />
              <span className="truncate">مکان انتخابی: {selectedPlaceLabel}</span>
            </p>
          )}

          {reverseError && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              {reverseError}
            </p>
          )}

          {dropdownOpen && (
            <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#0B172A]">
              {searchLoading && (
                <div className="flex items-center justify-center gap-2 px-4 py-5 text-xs text-slate-500 dark:text-slate-300">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#C59B27]" />
                  <span>در حال جستجو در نقشه نشان...</span>
                </div>
              )}

              {!searchLoading && searchError && (
                <div className="flex items-start gap-2 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{searchError}</span>
                </div>
              )}

              {!searchLoading && !searchError && hasSearched && searchResults.length === 0 && (
                <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  نتیجه ای برای این عبارت یافت نشد. نام محله، خیابان یا شهر دیگری را امتحان کنید.
                </div>
              )}

              {!searchLoading && !searchError && searchResults.length > 0 && (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((item, idx) => {
                    const catLabel = neshanCategoryLabel(item.category);
                    const metaParts = [item.neighbourhood, item.region].filter(Boolean);
                    return (
                      <li key={`${item.poiHash || ''}-${item.lat}-${item.lng}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => handleSelectSearchItem(item)}
                          className="flex min-h-[44px] w-full cursor-pointer items-start gap-3 px-4 py-3 text-right transition hover:bg-slate-50 dark:hover:bg-[#11223D]"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#0B1F3A]/10 text-[11px] font-bold text-[#0B1F3A] tabular-nums dark:bg-[#C59B27]/20 dark:text-[#E2C265]">
                            {toPersianDigits(idx + 1)}
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-bold text-[#0B1F3A] dark:text-white">
                                {item.title}
                              </p>
                              {catLabel && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {catLabel}
                                </span>
                              )}
                            </div>
                            {item.address && (
                              <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                                {item.address}
                              </p>
                            )}
                            {metaParts.length > 0 && (
                              <p className="truncate text-[10px] text-slate-400 dark:text-slate-400">
                                {metaParts.join(' · ')}
                              </p>
                            )}
                          </div>
                          <span
                            dir="ltr"
                            className="mt-0.5 hidden sm:inline shrink-0 font-mono text-[10px] text-slate-400 tabular-nums"
                          >
                            {toPersianDigits(item.lat.toFixed(4))}, {toPersianDigits(item.lng.toFixed(4))}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {loadingLocation ? (
        <div
          className={`flex ${mapHeightClass} flex-col items-center justify-center gap-2 bg-slate-50 text-xs text-slate-500 dark:bg-[#060F1D] dark:text-slate-400`}
        >
          <RefreshCw className="h-5 w-5 animate-spin text-[#C59B27]" />
          <span>در حال دریافت اطلاعات موقعیت ملک...</span>
        </div>
      ) : !pickerMode && !isSearchEnabled && !isLocationSelected ? (
        <div className="flex flex-col items-center justify-center bg-slate-50/70 px-6 py-12 text-center dark:bg-[#060F1D]/70">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1F3A]/10 text-[#C59B27] dark:bg-[#11223D]">
            <MapPin className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#0B1F3A] dark:text-white">
            برای این ملک موقعیتی روی نقشه ثبت نشده است.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {approximateMode
              ? `محدوده متنی: ${address || `${city}، ${district}`}`
              : 'می توانید در بخش ویرایش ملک، موقعیت جغرافیایی را روی نقشه نشان ثبت کنید.'}
          </p>
        </div>
      ) : (
        <div className={`relative ${mapHeightClass} w-full overflow-hidden bg-slate-100 dark:bg-[#060F1D]`}>
          {/* Inner map container uses LTR so Leaflet/Neshan tile and pointer math stays exact */}
          <div
            ref={containerRef}
            dir="ltr"
            className="z-0 h-full w-full"
            aria-label={`نقشه نشان ${city} ${district}`}
          />

          {sdkState === 'loading' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-100/90 text-xs font-medium text-slate-600 dark:bg-[#060F1D]/90 dark:text-slate-300">
              <RefreshCw className="h-5 w-5 animate-spin text-[#C59B27]" />
              <span>در حال بارگذاری نقشه نشان...</span>
            </div>
          )}

          {sdkState === 'error' && (
            <div
              role="alert"
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-50/95 px-6 text-center dark:bg-[#060F1D]/95"
            >
              <AlertTriangle className="h-7 w-7 text-amber-500" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  امکان نمایش نقشه نشان در حال حاضر وجود ندارد
                </p>
                <p className="max-w-md text-xs leading-6 text-slate-600 dark:text-slate-300">
                  {sdkError}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                تلاش مجدد
              </button>
            </div>
          )}

          {sdkState === 'ready' && (
            <div className="absolute bottom-3 left-3 z-[400] flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleZoomIn}
                aria-label="بزرگنمایی نقشه"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-[#0B1F3A] shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B172A]/95 dark:text-[#D4AF37]"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                aria-label="کوچکنمایی نقشه"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-[#0B1F3A] shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B172A]/95 dark:text-[#D4AF37]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleRecenterTabriz}
                title={pickerMode ? 'بازگشت مرکز نقشه به تبریز' : 'تمرکز مجدد نقشه'}
                aria-label="تمرکز مجدد نقشه"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-[#0B1F3A] shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B172A]/95 dark:text-[#D4AF37]"
              >
                <LocateFixed className="h-4 w-4" />
              </button>
            </div>
          )}

          {sdkState === 'ready' && approximateMode && !pickerMode && isLocationSelected && (
            <div className="pointer-events-none absolute top-3 right-3 z-[400] rounded-xl border border-blue-200 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-[#0B1F3A] shadow-xs backdrop-blur-xs dark:border-blue-900/60 dark:bg-[#0B172A]/90 dark:text-slate-100">
              محدوده تقریبی ملک (بدون افشای پلاک دقیق)
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          {pickerMode
            ? isLocationSelected
              ? 'موقعیت انتخاب شد. می توانید نشانگر را بکشید، نقطه دیگری را کلیک یا با جستجوی نشان جابجا کنید.'
              : 'نام خیابان یا محله را جستجو کنید یا مستقیما روی نقشه نشان کلیک نمایید (مرکز پیش فرض: تبریز).'
            : isSearchEnabled
              ? 'برای یافتن محله یا خیابان روی نقشه نشان، عبارت دلخواه را در کادر بالا جستجو کنید.'
              : isLocationSelected
                ? address || `محدوده عمومی: ${city}، ${district}`
                : 'موقعیت جغرافیایی ثبت نشده است.'}
        </span>
        {approximateMode && !pickerMode && isLocationSelected && (
          <span className="text-[11px] text-slate-500">
            موقعیت دقیق تنها پس از هماهنگی با دفتر ارائه می شود
          </span>
        )}
      </div>
    </div>
  );
}

