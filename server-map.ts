import type { Express, Request, Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  type LatLngPoint,
  coarsenLatLng,
  formatAreaFa,
  formatDistanceFa,
  haversineMeters,
  isValidLatLng,
  normalizeLatLng,
  polygonAreaSquareMeters,
  polylineLengthMeters,
} from './src/lib/geoMath.ts';

export type GeocodingProviderKey = 'nominatim' | 'photon' | 'custom';
export type RoutingProviderKey = 'osrm' | 'custom' | 'none';

export interface MapStyleCapabilities {
  supports3dBuildings: boolean;
  supportsStreetLabels: boolean;
  supportsPlaceLabels: boolean;
  layerCount: number;
  sourceCount: number;
}

export interface StoredMapStyleItem {
  id: string;
  name: string;
  description: string;
  styleUrl: string;
  isBuiltIn: boolean;
  isOpenFreeMap: boolean;
  isActive: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  lastTestedAt: string | null;
  testStatus: 'not_tested' | 'ok' | 'error';
  testError: string;
  capabilities: MapStyleCapabilities;
  updatedAt: string;
}

export interface StoredMapSettings {
  activeStyleId: string;
  defaultStyleId?: string;
  styles: StoredMapStyleItem[];
  defaultCenter: LatLngPoint;
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  defaultPitch: number;
  defaultBearing: number;
  allowRotation: boolean;
  allowPitch: boolean;
  showLabels: boolean;
  showStreetNames: boolean;
  showPlaceNames: boolean;
  show3dBuildings: boolean;
  showMarkers: boolean;
  showControls: boolean;
  showZoomControl: boolean;
  showCompassControl: boolean;
  showFullscreenControl: boolean;
  showScaleControl: boolean;
  enableGeolocation: boolean;
  enableRouting: boolean;
  enableMeasurement: boolean;
  enablePolygonDraw: boolean;
  enableBoundaryOverlay: boolean;
  mobileDefaultZoom: number;
  mobileCompactControls: boolean;
  mobileShowTools: boolean;
  geocodingProvider: GeocodingProviderKey;
  customGeocodingUrl: string;
  routingProvider: RoutingProviderKey;
  customRoutingUrl: string;
  updatedAt: string;
}

export interface GeoSearchResult {
  title: string;
  address: string;
  neighbourhood: string;
  city: string;
  state: string;
  country: string;
  category: string;
  type: string;
  provider: string;
  lat: number;
  lng: number;
}

export interface GeoReverseResult {
  formattedAddress: string;
  country: string;
  state: string;
  county: string;
  city: string;
  municipalityZone: string;
  neighbourhood: string;
  mainStreet: string;
  secondaryStreet: string;
  alley: string;
  houseNumber: string;
  postalCode: string;
  placeName: string;
  routeName: string;
  provider: string;
  lat: number;
  lng: number;
}

export interface GeoDivisionItem {
  id: string;
  name: string;
  parentId?: string;
  lat?: number;
  lng?: number;
}

export interface MapSettingsStoreContext {
  getMapSettings: () => StoredMapSettings;
  setMapSettings: (next: StoredMapSettings) => void;
  saveStore: () => void;
  getScopeKey: (req: Request) => string;
  checkRateLimit: (scopeKey: string) => boolean;
  authorizeAdmin: (
    req: Request,
    res: Response,
    requiredPermissions: string | string[],
    options?: { crudAction?: 'view' | 'create' | 'edit' | 'delete' | false },
  ) => unknown | null;
}

export const OPENFREEMAP_DEFAULT_STYLES: Array<{
  id: string;
  name: string;
  description: string;
  styleUrl: string;
  supports3dBuildings: boolean;
}> = [
  {
    id: 'liberty',
    name: 'OpenFreeMap Liberty (پیش فرض)',
    description: 'سبک استاندارد برداری با نام معابر، محله ها، پلاک ها و پشتیبانی از لایه سه بعدی ساختمان ها',
    styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
    supports3dBuildings: true,
  },
  {
    id: 'bright',
    name: 'OpenFreeMap Bright',
    description: 'سبک روشن و پرکنتراست مناسب نمایش دقیق مرزها و آدرس های شهری',
    styleUrl: 'https://tiles.openfreemap.org/styles/bright',
    supports3dBuildings: false,
  },
  {
    id: 'positron',
    name: 'OpenFreeMap Positron',
    description: 'سبک مینیمال روشن برای تمرکز بر نشانگرهای املاک و محدوده های جستجو',
    styleUrl: 'https://tiles.openfreemap.org/styles/positron',
    supports3dBuildings: false,
  },
  {
    id: 'dark',
    name: 'OpenFreeMap Dark',
    description: 'سبک تیره با کنتراست بالا برای پایش نقشه و تحلیل املاک',
    styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    supports3dBuildings: false,
  },
  {
    id: 'fiord',
    name: 'OpenFreeMap Fiord',
    description: 'سبک آبی تیره مدرن مناسب داشبوردهای مدیریتی و نمایش شبانه',
    styleUrl: 'https://tiles.openfreemap.org/styles/fiord',
    supports3dBuildings: false,
  },
];

export const IRAN_PROVINCES_AND_CITIES: Array<{
  id: string;
  name: string;
  lat: number;
  lng: number;
  cities: Array<{ id: string; name: string; lat: number; lng: number }>;
}> = [
  {
    id: '3',
    name: 'آذربایجان شرقی',
    lat: 38.0792,
    lng: 46.2887,
    cities: [
      { id: '301', name: 'تبریز', lat: 38.0792, lng: 46.2887 },
      { id: '302', name: 'مراغه', lat: 37.3921, lng: 46.2391 },
      { id: '303', name: 'مرند', lat: 38.4329, lng: 45.7749 },
      { id: '304', name: 'میانه', lat: 37.421, lng: 47.715 },
      { id: '305', name: 'اهر', lat: 38.4774, lng: 47.0699 },
      { id: '306', name: 'بناب', lat: 37.3404, lng: 46.0561 },
      { id: '307', name: 'سراب', lat: 37.9408, lng: 47.5367 },
      { id: '308', name: 'آذرشهر', lat: 37.759, lng: 45.9783 },
      { id: '309', name: 'اسکو', lat: 37.9158, lng: 46.1235 },
      { id: '310', name: 'سهند', lat: 37.9416, lng: 46.1157 },
      { id: '311', name: 'شبستر', lat: 38.1803, lng: 45.7028 },
      { id: '312', name: 'جلفا', lat: 38.934, lng: 45.6308 },
      { id: '313', name: 'ملکان', lat: 37.1458, lng: 46.1028 },
      { id: '314', name: 'بستان آباد', lat: 37.8463, lng: 46.8354 },
      { id: '315', name: 'عجب شیر', lat: 37.4775, lng: 45.8942 },
      { id: '316', name: 'هریس', lat: 38.2481, lng: 47.1167 },
      { id: '317', name: 'کلیبر', lat: 38.8669, lng: 47.0372 },
      { id: '318', name: 'سردرود', lat: 38.0278, lng: 46.1436 },
      { id: '319', name: 'باسمنج', lat: 37.9978, lng: 46.4694 },
    ],
  },
  {
    id: '4',
    name: 'آذربایجان غربی',
    lat: 37.5527,
    lng: 45.0761,
    cities: [
      { id: '401', name: 'ارومیه', lat: 37.5527, lng: 45.0761 },
      { id: '402', name: 'خوی', lat: 38.5503, lng: 44.9521 },
      { id: '403', name: 'بوکان', lat: 36.521, lng: 46.2089 },
      { id: '404', name: 'مهاباد', lat: 36.7631, lng: 45.7222 },
      { id: '405', name: 'میاندوآب', lat: 36.9694, lng: 46.1027 },
      { id: '406', name: 'سلماس', lat: 38.1973, lng: 44.7653 },
    ],
  },
  {
    id: '24',
    name: 'اردبیل',
    lat: 38.2498,
    lng: 48.2933,
    cities: [
      { id: '2401', name: 'اردبیل', lat: 38.2498, lng: 48.2933 },
      { id: '2402', name: 'پارس آباد', lat: 39.6482, lng: 47.9174 },
      { id: '2403', name: 'مشگین شهر', lat: 38.3989, lng: 47.6819 },
      { id: '2404', name: 'خلخال', lat: 37.6189, lng: 48.5258 },
    ],
  },
  {
    id: '19',
    name: 'زنجان',
    lat: 36.6736,
    lng: 48.4787,
    cities: [
      { id: '1901', name: 'زنجان', lat: 36.6736, lng: 48.4787 },
      { id: '1902', name: 'ابهر', lat: 36.1468, lng: 49.218 },
      { id: '1903', name: 'خرمدره', lat: 36.2031, lng: 49.1869 },
    ],
  },
  {
    id: '23',
    name: 'تهران',
    lat: 35.6892,
    lng: 51.389,
    cities: [
      { id: '2301', name: 'تهران', lat: 35.6892, lng: 51.389 },
      { id: '2302', name: 'شهریار', lat: 35.6596, lng: 51.059 },
      { id: '2303', name: 'اسلامشهر', lat: 35.5522, lng: 51.235 },
      { id: '2304', name: 'پردیس', lat: 35.747, lng: 51.8053 },
      { id: '2305', name: 'ورامین', lat: 35.3252, lng: 51.6472 },
    ],
  },
  {
    id: '10',
    name: 'اصفهان',
    lat: 32.6546,
    lng: 51.668,
    cities: [
      { id: '1001', name: 'اصفهان', lat: 32.6546, lng: 51.668 },
      { id: '1002', name: 'کاشان', lat: 33.985, lng: 51.41 },
      { id: '1003', name: 'نجف آباد', lat: 32.6344, lng: 51.3668 },
    ],
  },
  {
    id: '7',
    name: 'فارس',
    lat: 29.5918,
    lng: 52.5837,
    cities: [
      { id: '701', name: 'شیراز', lat: 29.5918, lng: 52.5837 },
      { id: '702', name: 'مرودشت', lat: 29.8742, lng: 52.8025 },
    ],
  },
  {
    id: '9',
    name: 'خراسان رضوی',
    lat: 36.2605,
    lng: 59.6168,
    cities: [
      { id: '901', name: 'مشهد', lat: 36.2605, lng: 59.6168 },
      { id: '902', name: 'نیشابور', lat: 36.2133, lng: 58.7958 },
    ],
  },
  {
    id: '1',
    name: 'گیلان',
    lat: 37.2808,
    lng: 49.5832,
    cities: [
      { id: '101', name: 'رشت', lat: 37.2808, lng: 49.5832 },
      { id: '102', name: 'انزلی', lat: 37.4716, lng: 49.4622 },
      { id: '103', name: 'لاهیجان', lat: 37.2071, lng: 50.0034 },
    ],
  },
  {
    id: '2',
    name: 'مازندران',
    lat: 36.5659,
    lng: 53.0586,
    cities: [
      { id: '201', name: 'ساری', lat: 36.5659, lng: 53.0586 },
      { id: '202', name: 'بابل', lat: 36.5513, lng: 52.6789 },
      { id: '203', name: 'آمل', lat: 36.4696, lng: 52.3507 },
      { id: '204', name: 'رامسر', lat: 36.9025, lng: 50.6581 },
    ],
  },
  {
    id: '30',
    name: 'البرز',
    lat: 35.84,
    lng: 50.9391,
    cities: [
      { id: '3001', name: 'کرج', lat: 35.84, lng: 50.9391 },
      { id: '3002', name: 'فردیس', lat: 35.724, lng: 50.9885 },
    ],
  },
];

export function createDefaultMapSettings(nowIso: string = new Date().toISOString()): StoredMapSettings {
  return {
    activeStyleId: 'liberty',
    defaultStyleId: 'liberty',
    styles: OPENFREEMAP_DEFAULT_STYLES.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      styleUrl: item.styleUrl,
      isBuiltIn: true,
      isOpenFreeMap: true,
      isActive: item.id === 'liberty',
      isEnabled: true,
      isDefault: item.id === 'liberty',
      lastTestedAt: null,
      testStatus: 'not_tested',
      testError: '',
      capabilities: {
        supports3dBuildings: item.supports3dBuildings,
        supportsStreetLabels: true,
        supportsPlaceLabels: true,
        layerCount: 0,
        sourceCount: 0,
      },
      updatedAt: nowIso,
    })),
    defaultCenter: { lat: 38.0792, lng: 46.2887 },
    defaultZoom: 12,
    minZoom: 3,
    maxZoom: 19,
    defaultPitch: 0,
    defaultBearing: 0,
    allowRotation: true,
    allowPitch: true,
    showLabels: true,
    showStreetNames: true,
    showPlaceNames: true,
    show3dBuildings: true,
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
    mobileDefaultZoom: 11,
    mobileCompactControls: true,
    mobileShowTools: true,
    geocodingProvider: 'nominatim',
    customGeocodingUrl: '',
    routingProvider: 'osrm',
    customRoutingUrl: '',
    updatedAt: nowIso,
  };
}

export function ensureMapSettingsState(
  raw: Partial<StoredMapSettings> | undefined | null,
  nowIso: string = new Date().toISOString(),
): StoredMapSettings {
  const def = createDefaultMapSettings(nowIso);
  if (!raw || typeof raw !== 'object') return def;

  const builtInMap = new Map(def.styles.map((s) => [s.id, s]));
  const rawStyles = Array.isArray(raw.styles) ? raw.styles : [];
  const customStyles: StoredMapStyleItem[] = [];
  const mergedBuiltIns: StoredMapStyleItem[] = [];

  for (const b of def.styles) {
    const existing = rawStyles.find((s) => s && s.id === b.id);
    mergedBuiltIns.push({
      ...b,
      ...(existing
        ? {
            lastTestedAt: existing.lastTestedAt ?? null,
            testStatus: existing.testStatus ?? 'not_tested',
            testError: typeof existing.testError === 'string' ? existing.testError : '',
            capabilities: {
              ...b.capabilities,
              ...(existing.capabilities || {}),
            },
            updatedAt: existing.updatedAt || b.updatedAt,
            isEnabled: existing.isEnabled !== false,
          }
        : {}),
      styleUrl: b.styleUrl,
      isBuiltIn: true,
      isOpenFreeMap: true,
      isActive: false,
      isEnabled: existing ? existing.isEnabled !== false : true,
      isDefault: false,
    });
  }

  for (const item of rawStyles) {
    if (!item || typeof item !== 'object') continue;
    if (builtInMap.has(item.id) || item.isBuiltIn) continue;
    const styleUrl = typeof item.styleUrl === 'string' ? item.styleUrl.trim() : '';
    if (!styleUrl || styleUrl.toLowerCase().includes('neshan')) continue;
    customStyles.push({
      id: String(item.id || `custom-${Date.now()}`),
      name: String(item.name || 'استایل سفارشی').slice(0, 100),
      description: String(item.description || '').slice(0, 300),
      styleUrl,
      isBuiltIn: false,
      isOpenFreeMap: styleUrl.includes('tiles.openfreemap.org'),
      isActive: false,
      isEnabled: item.isEnabled !== false,
      isDefault: false,
      lastTestedAt: item.lastTestedAt ?? null,
      testStatus: item.testStatus ?? 'not_tested',
      testError: typeof item.testError === 'string' ? item.testError : '',
      capabilities: {
        supports3dBuildings: Boolean(item.capabilities?.supports3dBuildings),
        supportsStreetLabels: item.capabilities?.supportsStreetLabels !== false,
        supportsPlaceLabels: item.capabilities?.supportsPlaceLabels !== false,
        layerCount: Number(item.capabilities?.layerCount || 0),
        sourceCount: Number(item.capabilities?.sourceCount || 0),
      },
      updatedAt: item.updatedAt || nowIso,
    });
  }

  const allStyles = [...mergedBuiltIns, ...customStyles];
  if (!allStyles.some((s) => s.isEnabled !== false)) {
    const liberty = allStyles.find((s) => s.id === 'liberty') || allStyles[0];
    if (liberty) liberty.isEnabled = true;
  }
  const enabledStyles = allStyles.filter((s) => s.isEnabled !== false);
  const requestedDefaultId =
    typeof raw.defaultStyleId === 'string' && enabledStyles.some((s) => s.id === raw.defaultStyleId)
      ? raw.defaultStyleId
      : enabledStyles.some((s) => s.id === 'liberty')
        ? 'liberty'
        : enabledStyles[0]?.id || 'liberty';
  const requestedActiveId =
    typeof raw.activeStyleId === 'string' && enabledStyles.some((s) => s.id === raw.activeStyleId)
      ? raw.activeStyleId
      : requestedDefaultId;

  for (const s of allStyles) {
    s.isEnabled = s.isEnabled !== false;
    s.isDefault = s.id === requestedDefaultId;
    s.isActive = s.id === requestedActiveId;
  }

  const centerRaw = raw.defaultCenter;
  const validCenter =
    centerRaw && isValidLatLng(centerRaw.lat, centerRaw.lng)
      ? normalizeLatLng(Number(centerRaw.lat), Number(centerRaw.lng))
      : def.defaultCenter;

  const minZoom = clampNumber(raw.minZoom, 1, 16, def.minZoom);
  const maxZoom = clampNumber(raw.maxZoom, Math.max(minZoom + 1, 5), 22, def.maxZoom);
  const defaultZoom = clampNumber(raw.defaultZoom, minZoom, maxZoom, def.defaultZoom);
  const mobileDefaultZoom = clampNumber(raw.mobileDefaultZoom, minZoom, maxZoom, def.mobileDefaultZoom);

  return {
    activeStyleId: requestedActiveId,
    defaultStyleId: requestedDefaultId,
    styles: allStyles,
    defaultCenter: validCenter,
    defaultZoom,
    minZoom,
    maxZoom,
    defaultPitch: clampNumber(raw.defaultPitch, 0, 60, def.defaultPitch),
    defaultBearing: clampNumber(raw.defaultBearing, -180, 180, def.defaultBearing),
    allowRotation: raw.allowRotation !== undefined ? Boolean(raw.allowRotation) : def.allowRotation,
    allowPitch: raw.allowPitch !== undefined ? Boolean(raw.allowPitch) : def.allowPitch,
    showLabels: raw.showLabels !== undefined ? Boolean(raw.showLabels) : def.showLabels,
    showStreetNames: raw.showStreetNames !== undefined ? Boolean(raw.showStreetNames) : def.showStreetNames,
    showPlaceNames: raw.showPlaceNames !== undefined ? Boolean(raw.showPlaceNames) : def.showPlaceNames,
    show3dBuildings: raw.show3dBuildings !== undefined ? Boolean(raw.show3dBuildings) : def.show3dBuildings,
    showMarkers: raw.showMarkers !== undefined ? Boolean(raw.showMarkers) : def.showMarkers,
    showControls: raw.showControls !== undefined ? Boolean(raw.showControls) : def.showControls,
    showZoomControl: raw.showZoomControl !== undefined ? Boolean(raw.showZoomControl) : def.showZoomControl,
    showCompassControl: raw.showCompassControl !== undefined ? Boolean(raw.showCompassControl) : def.showCompassControl,
    showFullscreenControl: raw.showFullscreenControl !== undefined ? Boolean(raw.showFullscreenControl) : def.showFullscreenControl,
    showScaleControl: raw.showScaleControl !== undefined ? Boolean(raw.showScaleControl) : def.showScaleControl,
    enableGeolocation: raw.enableGeolocation !== undefined ? Boolean(raw.enableGeolocation) : def.enableGeolocation,
    enableRouting: raw.enableRouting !== undefined ? Boolean(raw.enableRouting) : def.enableRouting,
    enableMeasurement: raw.enableMeasurement !== undefined ? Boolean(raw.enableMeasurement) : def.enableMeasurement,
    enablePolygonDraw: raw.enablePolygonDraw !== undefined ? Boolean(raw.enablePolygonDraw) : def.enablePolygonDraw,
    enableBoundaryOverlay: raw.enableBoundaryOverlay !== undefined ? Boolean(raw.enableBoundaryOverlay) : def.enableBoundaryOverlay,
    mobileDefaultZoom,
    mobileCompactControls: raw.mobileCompactControls !== undefined ? Boolean(raw.mobileCompactControls) : def.mobileCompactControls,
    mobileShowTools: raw.mobileShowTools !== undefined ? Boolean(raw.mobileShowTools) : def.mobileShowTools,
    geocodingProvider:
      raw.geocodingProvider === 'photon' || raw.geocodingProvider === 'custom'
        ? raw.geocodingProvider
        : 'nominatim',
    customGeocodingUrl: typeof raw.customGeocodingUrl === 'string' ? raw.customGeocodingUrl.trim().slice(0, 400) : '',
    routingProvider:
      raw.routingProvider === 'custom' || raw.routingProvider === 'none'
        ? raw.routingProvider
        : 'osrm',
    customRoutingUrl: typeof raw.customRoutingUrl === 'string' ? raw.customRoutingUrl.trim().slice(0, 400) : '',
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso,
  };
}

export function serializePublicMapConfig(settings: StoredMapSettings) {
  const enabledStyles = settings.styles.filter((s) => s.isEnabled !== false);
  const publicStyles = enabledStyles.length > 0 ? enabledStyles : settings.styles.slice(0, 1);
  const activeStyle =
    publicStyles.find((s) => s.id === settings.activeStyleId) ||
    publicStyles.find((s) => s.id === settings.defaultStyleId) ||
    publicStyles[0];
  return {
    engine: 'maplibre-openfreemap' as const,
    activeStyleId: activeStyle?.id || settings.activeStyleId,
    defaultStyleId: settings.defaultStyleId || activeStyle?.id || 'liberty',
    activeStyleUrl: activeStyle?.styleUrl || 'https://tiles.openfreemap.org/styles/liberty',
    styles: publicStyles.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      styleUrl: s.styleUrl,
      isBuiltIn: s.isBuiltIn,
      isOpenFreeMap: s.isOpenFreeMap,
      isActive: s.id === (activeStyle?.id || settings.activeStyleId),
      isEnabled: s.isEnabled !== false,
      isDefault: s.id === (settings.defaultStyleId || 'liberty'),
      capabilities: s.capabilities,
      testStatus: s.testStatus,
    })),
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
    routingEnabled: settings.enableRouting && settings.routingProvider !== 'none',
    updatedAt: settings.updatedAt,
  };
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return (
      low === '::1' ||
      low.startsWith('fc') ||
      low.startsWith('fd') ||
      low.startsWith('fe80')
    );
  }
  return true;
}

export async function validateSafeExternalHttpsUrl(rawUrl: string): Promise<{ ok: true; url: string } | { ok: false; detail: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, detail: 'آدرس URL نمی تواند خالی باشد.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, detail: 'فرمت آدرس URL معتبر نیست.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, detail: 'برای امنیت و سازگاری با نقشه، آدرس استایل یا سرویس باید با https:// باشد.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, detail: 'استفاده از دامنه های محلی یا داخلی مجاز نیست.' };
  }
  if (host.includes('neshan')) {
    return { ok: false, detail: 'استفاده از سرویس های نشان مجاز نیست.' };
  }
  if (net.isIP(host)) {
    if (isPrivateOrLoopbackIp(host)) {
      return { ok: false, detail: 'استفاده از IP داخلی در این بخش مجاز نیست.' };
    }
  } else {
    try {
      const resolved = await dns.lookup(host, { all: true });
      if (resolved.some((r) => isPrivateOrLoopbackIp(r.address))) {
        return { ok: false, detail: 'دامنه به آدرس شبکه داخلی اشاره می کند و مجاز نیست.' };
      }
    } catch {
      // Allow DNS failures to be surfaced honestly when testing URL
    }
  }
  return { ok: true, url: parsed.toString() };
}

export async function inspectMapLibreStyleUrl(styleUrl: string): Promise<{
  ok: boolean;
  statusCode?: number;
  error: string;
  capabilities: MapStyleCapabilities;
}> {
  const emptyCaps: MapStyleCapabilities = {
    supports3dBuildings: false,
    supportsStreetLabels: false,
    supportsPlaceLabels: false,
    layerCount: 0,
    sourceCount: 0,
  };
  const check = await validateSafeExternalHttpsUrl(styleUrl);
  if (!check.ok) {
    return { ok: false, error: check.detail, capabilities: emptyCaps };
  }
  try {
    const resp = await fetch(check.url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-MapEngine/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return {
        ok: false,
        statusCode: resp.status,
        error: `پاسخ HTTP ${resp.status} از سرور استایل دریافت شد.`,
        capabilities: emptyCaps,
      };
    }
    const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!json || typeof json !== 'object' || Number(json.version) !== 8 || !Array.isArray(json.layers)) {
      return {
        ok: false,
        statusCode: resp.status,
        error: 'فایل دریافتی ساختار استاندارد MapLibre GL Style نسخه ۸ ندارد.',
        capabilities: emptyCaps,
      };
    }
    const layers = json.layers as Array<Record<string, unknown>>;
    const sources = json.sources && typeof json.sources === 'object' ? Object.keys(json.sources) : [];
    let supports3dBuildings = false;
    let supportsStreetLabels = false;
    let supportsPlaceLabels = false;
    for (const l of layers) {
      const id = String(l.id || '').toLowerCase();
      const type = String(l.type || '').toLowerCase();
      const srcLayer = String(l['source-layer'] || '').toLowerCase();
      if (type === 'fill-extrusion' || id.includes('3d')) {
        supports3dBuildings = true;
      }
      if (type === 'symbol' && (srcLayer.includes('transportation') || id.includes('road') || id.includes('street') || id.includes('highway'))) {
        supportsStreetLabels = true;
      }
      if (type === 'symbol' && (srcLayer.includes('place') || id.includes('place') || id.includes('city') || id.includes('town') || id.includes('neighbourhood'))) {
        supportsPlaceLabels = true;
      }
    }
    return {
      ok: true,
      statusCode: resp.status,
      error: '',
      capabilities: {
        supports3dBuildings,
        supportsStreetLabels,
        supportsPlaceLabels,
        layerCount: layers.length,
        sourceCount: sources.length,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'خطا در اتصال به سرور استایل نقشه.',
      capabilities: emptyCaps,
    };
  }
}

const geoCache = new Map<string, { expiresAt: number; payload: unknown }>();
function getCached<T>(key: string): T | null {
  const hit = geoCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    geoCache.delete(key);
    return null;
  }
  return hit.payload as T;
}
function setCached(key: string, payload: unknown, ttlMs: number): void {
  if (geoCache.size > 500) {
    const first = geoCache.keys().next().value;
    if (first) geoCache.delete(first);
  }
  geoCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
}

function cleanText(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeNominatimReverse(data: Record<string, unknown>, lat: number, lng: number): GeoReverseResult {
  const addr = (data.address && typeof data.address === 'object' ? data.address : {}) as Record<string, unknown>;
  const country = cleanText(addr.country);
  const state = cleanText(addr.state || addr.province);
  const county = cleanText(addr.county);
  const city = cleanText(addr.city || addr.town || addr.village || addr.municipality);
  const municipalityZone = cleanText(addr.city_district || addr.district || addr.borough);
  const neighbourhood = cleanText(addr.neighbourhood || addr.suburb || addr.quarter || addr.residential);
  const mainStreet = cleanText(addr.road || addr.street || addr.pedestrian || addr.highway);
  const secondaryStreet = cleanText(addr.footway || addr.path);
  const alley = cleanText(addr.alley);
  const houseNumber = cleanText(addr.house_number);
  const postalCode = cleanText(addr.postcode);
  const placeName = cleanText(data.name || addr.amenity || addr.building || addr.shop);
  const formattedAddress = cleanText(data.display_name);

  return {
    formattedAddress,
    country,
    state,
    county,
    city,
    municipalityZone,
    neighbourhood,
    mainStreet,
    secondaryStreet,
    alley,
    houseNumber,
    postalCode,
    placeName,
    routeName: mainStreet,
    provider: 'nominatim',
    lat: normalizeLatLng(lat, lng).lat,
    lng: normalizeLatLng(lat, lng).lng,
  };
}

function normalizePhotonReverse(data: Record<string, unknown>, lat: number, lng: number): GeoReverseResult {
  const features = Array.isArray(data.features) ? data.features : [];
  const first = (features[0] && typeof features[0] === 'object' ? features[0] : {}) as Record<string, unknown>;
  const props = (first.properties && typeof first.properties === 'object' ? first.properties : {}) as Record<string, unknown>;
  const country = cleanText(props.country);
  const state = cleanText(props.state);
  const county = cleanText(props.county);
  const city = cleanText(props.city || props.locality);
  const municipalityZone = cleanText(props.district);
  const neighbourhood = cleanText(props.suburb || props.district);
  const mainStreet = cleanText(props.street);
  const houseNumber = cleanText(props.housenumber);
  const postalCode = cleanText(props.postcode);
  const placeName = cleanText(props.name);
  const parts = [state, city, neighbourhood, mainStreet, placeName].filter(Boolean);
  return {
    formattedAddress: parts.join('، '),
    country,
    state,
    county,
    city,
    municipalityZone,
    neighbourhood,
    mainStreet,
    secondaryStreet: '',
    alley: '',
    houseNumber,
    postalCode,
    placeName,
    routeName: mainStreet,
    provider: 'photon',
    lat: normalizeLatLng(lat, lng).lat,
    lng: normalizeLatLng(lat, lng).lng,
  };
}

async function performSearch(
  term: string,
  lat: number | null,
  lng: number | null,
  settings: StoredMapSettings,
): Promise<{ ok: true; provider: string; items: GeoSearchResult[] } | { ok: false; statusCode: number; detail: string }> {
  const cacheKey = `search:${settings.geocodingProvider}:${term}:${lat?.toFixed(2) ?? ''}:${lng?.toFixed(2) ?? ''}`;
  const cached = getCached<{ provider: string; items: GeoSearchResult[] }>(cacheKey);
  if (cached) return { ok: true, ...cached };

  const tryPhoton = async (): Promise<GeoSearchResult[]> => {
    const qs = new URLSearchParams({ q: term, limit: '10' });
    if (lat !== null && lng !== null) {
      qs.set('lat', String(lat));
      qs.set('lon', String(lng));
    }
    const resp = await fetch(`https://photon.komoot.io/api/?${qs.toString()}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-RealEstate/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const payload = (await resp.json()) as { features?: Array<Record<string, unknown>> };
    const features = Array.isArray(payload.features) ? payload.features : [];
    const results: GeoSearchResult[] = [];
    for (const f of features) {
      const geom = (f.geometry && typeof f.geometry === 'object' ? f.geometry : {}) as { coordinates?: unknown };
      const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [];
      const fLng = Number(coords[0]);
      const fLat = Number(coords[1]);
      if (!isValidLatLng(fLat, fLng)) continue;
      const p = (f.properties && typeof f.properties === 'object' ? f.properties : {}) as Record<string, unknown>;
      const city = cleanText(p.city || p.locality);
      const state = cleanText(p.state);
      const neighbourhood = cleanText(p.district || p.suburb);
      const street = cleanText(p.street);
      const name = cleanText(p.name) || street || neighbourhood || city;
      const addrParts = [state, city, neighbourhood, street].filter(Boolean);
      results.push({
        title: name,
        address: addrParts.join('، '),
        neighbourhood,
        city,
        state,
        country: cleanText(p.country),
        category: cleanText(p.osm_key),
        type: cleanText(p.osm_value),
        provider: 'photon',
        lat: Number(fLat.toFixed(6)),
        lng: Number(fLng.toFixed(6)),
      });
    }
    return results;
  };

  const tryNominatim = async (baseUrl = 'https://nominatim.openstreetmap.org/search'): Promise<GeoSearchResult[]> => {
    const qs = new URLSearchParams({
      q: term,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '10',
      'accept-language': 'fa,en',
      countrycodes: 'ir',
    });
    if (lat !== null && lng !== null) {
      qs.set('viewbox', `${lng - 0.6},${lat + 0.6},${lng + 0.6},${lat - 0.6}`);
    }
    const sep = baseUrl.includes('?') ? '&' : '?';
    const resp = await fetch(`${baseUrl}${sep}${qs.toString()}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-RealEstate/1.0 (contact@kashaneh.ir)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const rows = (await resp.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows)) return [];
    const results: GeoSearchResult[] = [];
    for (const r of rows) {
      const fLat = Number(r.lat);
      const fLng = Number(r.lon);
      if (!isValidLatLng(fLat, fLng)) continue;
      const addr = (r.address && typeof r.address === 'object' ? r.address : {}) as Record<string, unknown>;
      const city = cleanText(addr.city || addr.town || addr.village);
      const state = cleanText(addr.state);
      const neighbourhood = cleanText(addr.neighbourhood || addr.suburb || addr.quarter);
      const displayName = cleanText(r.display_name);
      const title = cleanText(r.name) || cleanText(addr.road) || neighbourhood || city || displayName;
      results.push({
        title,
        address: displayName,
        neighbourhood,
        city,
        state,
        country: cleanText(addr.country),
        category: cleanText(r.category),
        type: cleanText(r.type),
        provider: 'nominatim',
        lat: Number(fLat.toFixed(6)),
        lng: Number(fLng.toFixed(6)),
      });
    }
    return results;
  };

  try {
    let items: GeoSearchResult[] = [];
    let usedProvider: string = settings.geocodingProvider;
    if (settings.geocodingProvider === 'photon') {
      items = await tryPhoton();
      if (items.length === 0) {
        items = await tryNominatim();
        usedProvider = 'nominatim';
      }
    } else if (settings.geocodingProvider === 'custom' && settings.customGeocodingUrl) {
      const check = await validateSafeExternalHttpsUrl(settings.customGeocodingUrl);
      if (check.ok) {
        items = await tryNominatim(check.url);
        usedProvider = 'custom';
      } else {
        items = await tryNominatim();
        usedProvider = 'nominatim';
      }
    } else {
      try {
        items = await tryNominatim();
        usedProvider = 'nominatim';
      } catch {
        items = await tryPhoton();
        usedProvider = 'photon';
      }
    }
    setCached(cacheKey, { provider: usedProvider, items }, 1000 * 60 * 5);
    return { ok: true, provider: usedProvider, items };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      detail: 'سرویس جستجوی مکانی در دسترس نیست. می توانید موقعیت را به صورت دستی روی نقشه انتخاب کنید.',
    };
  }
}

async function performReverse(
  lat: number,
  lng: number,
  settings: StoredMapSettings,
): Promise<{ ok: true; result: GeoReverseResult } | { ok: false; statusCode: number; detail: string }> {
  const norm = normalizeLatLng(lat, lng, 5);
  const cacheKey = `reverse:${settings.geocodingProvider}:${norm.lat}:${norm.lng}`;
  const cached = getCached<GeoReverseResult>(cacheKey);
  if (cached) return { ok: true, result: cached };

  const tryNominatimRev = async (): Promise<GeoReverseResult> => {
    const qs = new URLSearchParams({
      lat: String(norm.lat),
      lon: String(norm.lng),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '18',
      'accept-language': 'fa,en',
    });
    const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?${qs.toString()}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-RealEstate/1.0 (contact@kashaneh.ir)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as Record<string, unknown>;
    return normalizeNominatimReverse(data, lat, lng);
  };

  const tryPhotonRev = async (): Promise<GeoReverseResult> => {
    const qs = new URLSearchParams({
      lat: String(norm.lat),
      lon: String(norm.lng),
    });
    const resp = await fetch(`https://photon.komoot.io/reverse?${qs.toString()}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-RealEstate/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as Record<string, unknown>;
    return normalizePhotonReverse(data, lat, lng);
  };

  try {
    let result: GeoReverseResult;
    if (settings.geocodingProvider === 'photon') {
      try {
        result = await tryPhotonRev();
      } catch {
        result = await tryNominatimRev();
      }
    } else {
      try {
        result = await tryNominatimRev();
      } catch {
        result = await tryPhotonRev();
      }
    }
    setCached(cacheKey, result, 1000 * 60 * 15);
    return { ok: true, result };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      detail: 'سرویس تبدیل مختصات به آدرس در حال حاضر پاسخگو نیست. آدرس را می توانید به صورت دستی وارد کنید.',
    };
  }
}

export function registerExpressMapRoutes(app: Express, ctx: MapSettingsStoreContext): void {
  // --- Public & Admin Map Config ---
  app.get('/api/v1/map/config/', (_req: Request, res: Response) => {
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    return res.json(serializePublicMapConfig(settings));
  });

  app.get('/api/v1/admin/map/config/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, ['map_settings', 'properties', 'settings'], { crudAction: 'view' })) return;
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    return res.json(settings);
  });

  const updateMapConfigHandler = (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'edit' })) return;
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    const mergedRaw: Partial<StoredMapSettings> = {
      ...current,
      ...body,
      styles: current.styles,
      updatedAt: now,
    };

    if (typeof body.customGeocodingUrl === 'string' && body.customGeocodingUrl.trim()) {
      const urlVal = body.customGeocodingUrl.trim();
      if (!urlVal.startsWith('https://')) {
        return res.status(400).json({ detail: 'آدرس سرویس ژئوکدینگ سفارشی باید با https:// شروع شود.' });
      }
    }
    if (typeof body.customRoutingUrl === 'string' && body.customRoutingUrl.trim()) {
      const urlVal = body.customRoutingUrl.trim();
      if (!urlVal.startsWith('https://')) {
        return res.status(400).json({ detail: 'آدرس سرویس مسیریابی سفارشی باید با https:// شروع شود.' });
      }
    }

    const next = ensureMapSettingsState(mergedRaw, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  };

  app.put('/api/v1/admin/map/config/', updateMapConfigHandler);
  app.patch('/api/v1/admin/map/config/', updateMapConfigHandler);

  app.post('/api/v1/admin/map/config/reset/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'edit' })) return;
    const next = createDefaultMapSettings(new Date().toISOString());
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  });

  app.post('/api/v1/admin/map/styles/', async (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'create' })) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const name = cleanText(body.name);
    const description = cleanText(body.description);
    const rawUrl = typeof body.styleUrl === 'string' ? body.styleUrl.trim() : typeof body.style_url === 'string' ? body.style_url.trim() : '';

    if (!name || name.length > 100) {
      return res.status(400).json({ detail: 'نام استایل نقشه (حداکثر ۱۰۰ کاراکتر) الزامی است.' });
    }
    const urlCheck = await validateSafeExternalHttpsUrl(rawUrl);
    if (!urlCheck.ok) {
      return res.status(400).json({ detail: urlCheck.detail });
    }

    const inspect = await inspectMapLibreStyleUrl(urlCheck.url);
    const now = new Date().toISOString();
    const newStyle: StoredMapStyleItem = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      description: description || 'استایل سفارشی MapLibre',
      styleUrl: urlCheck.url,
      isBuiltIn: false,
      isOpenFreeMap: urlCheck.url.includes('tiles.openfreemap.org'),
      isActive: false,
      lastTestedAt: now,
      testStatus: inspect.ok ? 'ok' : 'error',
      testError: inspect.ok ? '' : inspect.error,
      capabilities: inspect.capabilities,
      updatedAt: now,
    };

    const current = ensureMapSettingsState(ctx.getMapSettings(), now);
    current.styles.push(newStyle);
    if (body.activate === true) {
      current.activeStyleId = newStyle.id;
    }
    const next = ensureMapSettingsState(current, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.status(201).json({ style: newStyle, config: next });
  });

  app.post('/api/v1/admin/map/styles/:id/activate/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'edit' })) return;
    const styleId = String(req.params.id || '').trim();
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const found = current.styles.find((s) => s.id === styleId);
    if (!found) {
      return res.status(404).json({ detail: 'استایل نقشه مورد نظر یافت نشد.' });
    }
    if (found.isEnabled === false) {
      return res.status(400).json({ detail: 'این استایل غیرفعال است. ابتدا آن را فعال کنید.' });
    }
    current.activeStyleId = found.id;
    const now = new Date().toISOString();
    current.updatedAt = now;
    const next = ensureMapSettingsState(current, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  });

  app.post('/api/v1/admin/map/styles/:id/default/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'edit' })) return;
    const styleId = String(req.params.id || '').trim();
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const found = current.styles.find((s) => s.id === styleId);
    if (!found) {
      return res.status(404).json({ detail: 'استایل نقشه مورد نظر یافت نشد.' });
    }
    found.isEnabled = true;
    current.defaultStyleId = found.id;
    const now = new Date().toISOString();
    found.updatedAt = now;
    current.updatedAt = now;
    const next = ensureMapSettingsState(current, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  });

  app.patch('/api/v1/admin/map/styles/:id/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'edit' })) return;
    const styleId = String(req.params.id || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const found = current.styles.find((s) => s.id === styleId);
    if (!found) {
      return res.status(404).json({ detail: 'استایل نقشه مورد نظر یافت نشد.' });
    }
    const nextEnabled =
      typeof body.isEnabled === 'boolean'
        ? body.isEnabled
        : typeof body.is_enabled === 'boolean'
          ? body.is_enabled
          : found.isEnabled !== false;

    if (!nextEnabled) {
      const remainingEnabled = current.styles.filter((s) => s.id !== styleId && s.isEnabled !== false);
      if (remainingEnabled.length === 0) {
        return res.status(400).json({ detail: 'حداقل یک استایل نقشه باید فعال باقی بماند.' });
      }
      found.isEnabled = false;
      if (current.defaultStyleId === styleId) {
        current.defaultStyleId = remainingEnabled[0].id;
      }
      if (current.activeStyleId === styleId) {
        current.activeStyleId = current.defaultStyleId || remainingEnabled[0].id;
      }
    } else {
      found.isEnabled = true;
    }

    if (body.isDefault === true || body.is_default === true) {
      found.isEnabled = true;
      current.defaultStyleId = found.id;
    }
    if (body.isActive === true || body.is_active === true) {
      found.isEnabled = true;
      current.activeStyleId = found.id;
    }

    const now = new Date().toISOString();
    found.updatedAt = now;
    current.updatedAt = now;
    const next = ensureMapSettingsState(current, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  });

  app.delete('/api/v1/admin/map/styles/:id/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'map_settings', { crudAction: 'delete' })) return;
    const styleId = String(req.params.id || '').trim();
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const target = current.styles.find((s) => s.id === styleId);
    if (!target) {
      return res.status(404).json({ detail: 'استایل نقشه مورد نظر یافت نشد.' });
    }
    if (target.isBuiltIn) {
      return res.status(400).json({ detail: 'استایل های پیش فرض OpenFreeMap قابل حذف نیستند.' });
    }
    current.styles = current.styles.filter((s) => s.id !== styleId);
    if (current.activeStyleId === styleId) {
      current.activeStyleId = 'liberty';
    }
    const now = new Date().toISOString();
    const next = ensureMapSettingsState(current, now);
    ctx.setMapSettings(next);
    ctx.saveStore();
    return res.json(next);
  });

  app.post('/api/v1/admin/map/styles/test/', async (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, ['map_settings', 'properties'], { crudAction: 'view' })) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const styleId = typeof body.styleId === 'string' ? body.styleId.trim() : '';
    const current = ensureMapSettingsState(ctx.getMapSettings());
    const targetStyle = styleId ? current.styles.find((s) => s.id === styleId) : undefined;
    const styleUrl =
      (typeof body.styleUrl === 'string' && body.styleUrl.trim()) ||
      targetStyle?.styleUrl ||
      '';
    if (!styleUrl) {
      return res.status(400).json({ detail: 'آدرس یا شناسه استایل نقشه برای آزمون الزامی است.' });
    }

    const inspect = await inspectMapLibreStyleUrl(styleUrl);
    const now = new Date().toISOString();
    if (targetStyle) {
      targetStyle.lastTestedAt = now;
      targetStyle.testStatus = inspect.ok ? 'ok' : 'error';
      targetStyle.testError = inspect.ok ? '' : inspect.error;
      if (inspect.ok) {
        targetStyle.capabilities = inspect.capabilities;
      }
      targetStyle.updatedAt = now;
      ctx.setMapSettings(ensureMapSettingsState(current, now));
      ctx.saveStore();
    }
    return res.json({
      ok: inspect.ok,
      styleId: targetStyle?.id || null,
      styleUrl,
      statusCode: inspect.statusCode ?? null,
      error: inspect.error,
      capabilities: inspect.capabilities,
      testedAt: now,
    });
  });

  // --- Map Service Status ---
  app.get('/api/v1/map/status/', async (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, ['map_settings', 'properties', 'saved_locations', 'confidential'])) return;
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    const activeStyle =
      settings.styles.find((s) => s.id === settings.activeStyleId) || settings.styles[0];

    const styleCheck = await inspectMapLibreStyleUrl(activeStyle.styleUrl);
    let geocodingOk = false;
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/status.php?format=json', {
        headers: { 'User-Agent': 'Kashaneh-RealEstate/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      geocodingOk = r.ok;
    } catch {
      geocodingOk = false;
    }

    let routingOk = false;
    if (settings.enableRouting && settings.routingProvider !== 'none') {
      try {
        const r = await fetch(
          'https://router.project-osrm.org/route/v1/driving/46.2887,38.0792;46.3000,38.0800?overview=false',
          { signal: AbortSignal.timeout(4500) },
        );
        routingOk = r.ok;
      } catch {
        routingOk = false;
      }
    }

    return res.json({
      engine: 'openfreemap-maplibre',
      activeStyleId: activeStyle.id,
      activeStyleName: activeStyle.name,
      styleReachable: styleCheck.ok,
      styleError: styleCheck.error,
      geocodingProvider: settings.geocodingProvider,
      geocodingReachable: geocodingOk,
      routingProvider: settings.routingProvider,
      routingReachable: routingOk,
      message: styleCheck.ok
        ? 'موتور نقشه OpenFreeMap و MapLibre GL JS آماده است.'
        : `عدم دسترسی به استایل فعال نقشه: ${styleCheck.error}`,
    });
  });

  // --- Place Search (Nominatim / Photon) ---
  app.get('/api/v1/map/search/', async (req: Request, res: Response) => {
    const scopeKey = ctx.getScopeKey(req);
    if (!ctx.checkRateLimit(`map-search:${scopeKey}`)) {
      return res.status(429).json({ detail: 'تعداد درخواست جستجوی مکانی بیش از حد مجاز است.' });
    }
    const term = String(req.query.term ?? req.query.q ?? '').trim();
    if (term.length < 2) {
      return res.status(400).json({ detail: 'حداقل ۲ کاراکتر برای جستجوی موقعیت وارد کنید.' });
    }
    const latRaw = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const lngRaw = req.query.lng !== undefined ? Number(req.query.lng) : null;
    const biasLat = latRaw !== null && isValidLatLng(latRaw, 0) ? latRaw : null;
    const biasLng = lngRaw !== null && isValidLatLng(0, lngRaw) ? lngRaw : null;

    const settings = ensureMapSettingsState(ctx.getMapSettings());
    const result = await performSearch(term, biasLat, biasLng, settings);
    if (!result.ok) {
      return res.status(result.statusCode).json({ detail: result.detail });
    }
    return res.json({
      count: result.items.length,
      provider: result.provider,
      items: result.items,
    });
  });

  // --- Structured Reverse Geocoding (No fabricated values) ---
  app.get('/api/v1/map/reverse/', async (req: Request, res: Response) => {
    const scopeKey = ctx.getScopeKey(req);
    if (!ctx.checkRateLimit(`map-reverse:${scopeKey}`)) {
      return res.status(429).json({ detail: 'تعداد درخواست تبدیل مختصات بیش از حد مجاز است.' });
    }
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidLatLng(lat, lng)) {
      return res.status(400).json({ detail: 'مختصات جغرافیایی (lat/lng) نامعتبر است.' });
    }
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    const out = await performReverse(lat, lng, settings);
    if (!out.ok) {
      return res.status(out.statusCode).json({ detail: out.detail });
    }
    return res.json(out.result);
  });

  // --- Forward Geocoding ---
  app.get('/api/v1/map/geocode/', async (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, ['properties', 'saved_locations', 'confidential', 'settings'])) return;
    const address = String(req.query.address ?? '').trim();
    const province = String(req.query.province ?? '').trim();
    const city = String(req.query.city ?? '').trim();
    const query = [address, city, province].filter(Boolean).join('، ');
    if (query.length < 3) {
      return res.status(400).json({ detail: 'نشانی یا شهر معتبر برای تبدیل به مختصات وارد کنید.' });
    }
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    const out = await performSearch(query, null, null, settings);
    if (!out.ok) {
      return res.status(out.statusCode).json({ detail: out.detail });
    }
    return res.json({
      count: out.items.length,
      provider: out.provider,
      items: out.items.map((item) => ({
        province: item.state,
        city: item.city,
        neighbourhood: item.neighbourhood,
        address: item.address,
        lat: item.lat,
        lng: item.lng,
        coordinates: { lat: item.lat, lng: item.lng },
      })),
    });
  });

  // --- Routing Proxy (OSRM / Custom; honest error when offline/disabled) ---
  app.get('/api/v1/map/route/', async (req: Request, res: Response) => {
    const scopeKey = ctx.getScopeKey(req);
    if (!ctx.checkRateLimit(`map-route:${scopeKey}`)) {
      return res.status(429).json({ detail: 'تعداد درخواست مسیریابی بیش از حد مجاز است.' });
    }
    const settings = ensureMapSettingsState(ctx.getMapSettings());
    if (!settings.enableRouting || settings.routingProvider === 'none') {
      return res.status(400).json({
        available: false,
        detail: 'ابزار مسیریابی در تنظیمات نقشه غیرفعال شده است.',
      });
    }
    const fromLat = Number(req.query.fromLat);
    const fromLng = Number(req.query.fromLng);
    const toLat = Number(req.query.toLat);
    const toLng = Number(req.query.toLng);
    if (!isValidLatLng(fromLat, fromLng) || !isValidLatLng(toLat, toLng)) {
      return res.status(400).json({ available: false, detail: 'مختصات مبدا و مقصد معتبر نیست.' });
    }

    let baseUrl = 'https://router.project-osrm.org/route/v1/driving';
    if (settings.routingProvider === 'custom' && settings.customRoutingUrl) {
      const check = await validateSafeExternalHttpsUrl(settings.customRoutingUrl);
      if (!check.ok) {
        return res.status(400).json({ available: false, detail: check.detail });
      }
      baseUrl = check.url.replace(/\/+$/, '');
    }

    const url = `${baseUrl}/${fromLng.toFixed(6)},${fromLat.toFixed(6)};${toLng.toFixed(6)},${toLat.toFixed(6)}?overview=full&geometries=geojson`;
    try {
      const resp = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'Kashaneh-RealEstate/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return res.status(502).json({
          available: false,
          detail: `سرویس مسیریابی پاسخ نامعتبر داد (HTTP ${resp.status}).`,
        });
      }
      const data = (await resp.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { type?: string; coordinates?: [number, number][] };
        }>;
      };
      const route = Array.isArray(data.routes) ? data.routes[0] : undefined;
      if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) {
        return res.status(404).json({
          available: false,
          detail: 'مسیر رانندگی بین دو نقطه انتخابی یافت نشد.',
        });
      }
      const distanceMeters = Number(route.distance || 0);
      const durationSeconds = Number(route.duration || 0);
      return res.json({
        available: true,
        provider: settings.routingProvider,
        distanceMeters,
        distanceLabel: formatDistanceFa(distanceMeters),
        durationSeconds,
        geometry: route.geometry,
      });
    } catch {
      return res.status(503).json({
        available: false,
        detail: 'سرویس مسیریابی موقتا در دسترس نیست. مسیر فرضی تولید نمی شود.',
      });
    }
  });

  // --- Geodesic Measurement Verification Helper ---
  app.post('/api/v1/map/measure/', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const mode = String(body.mode || 'distance').trim();
    const rawPts = Array.isArray(body.points) ? body.points : [];
    const points: LatLngPoint[] = rawPts
      .map((p) => {
        if (p && typeof p === 'object') {
          const rec = p as Record<string, unknown>;
          const lat = Number(rec.lat ?? rec.latitude);
          const lng = Number(rec.lng ?? rec.longitude);
          if (isValidLatLng(lat, lng)) return normalizeLatLng(lat, lng);
        }
        return null;
      })
      .filter((x): x is LatLngPoint => x !== null);

    if (mode === 'area') {
      if (points.length < 3) {
        return res.status(400).json({ detail: 'برای محاسبه مساحت حداقل ۳ نقطه لازم است.' });
      }
      const sqMeters = polygonAreaSquareMeters(points);
      const perimeterMeters = polylineLengthMeters([...points, points[0]]);
      return res.json({
        mode: 'area',
        areaSqMeters: Math.round(sqMeters * 100) / 100,
        areaLabel: formatAreaFa(sqMeters),
        perimeterMeters: Math.round(perimeterMeters * 100) / 100,
        perimeterLabel: formatDistanceFa(perimeterMeters),
      });
    }

    if (points.length < 2) {
      return res.status(400).json({ detail: 'برای محاسبه فاصله حداقل ۲ نقطه لازم است.' });
    }
    const totalMeters =
      points.length === 2 ? haversineMeters(points[0], points[1]) : polylineLengthMeters(points);
    return res.json({
      mode: 'distance',
      distanceMeters: Math.round(totalMeters * 100) / 100,
      distanceLabel: formatDistanceFa(totalMeters),
    });
  });

  // --- Administrative Divisions (Local Iran Provinces & Cities, Zero Neshan Dependency) ---
  app.get('/api/v1/map/divisions/provinces/', (_req: Request, res: Response) => {
    const items: GeoDivisionItem[] = IRAN_PROVINCES_AND_CITIES.map((p) => ({
      id: p.id,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
    }));
    return res.json({ count: items.length, items });
  });

  app.get('/api/v1/map/divisions/provinces/:provinceId/cities/', (req: Request, res: Response) => {
    const ref = decodeURIComponent(String(req.params.provinceId || '')).trim();
    const found = IRAN_PROVINCES_AND_CITIES.find(
      (p) => p.id === ref || p.name === ref || p.name.includes(ref),
    );
    if (!found) {
      return res.json({ count: 0, items: [] });
    }
    const items: GeoDivisionItem[] = found.cities.map((c) => ({
      id: c.id,
      name: c.name,
      parentId: found.id,
      lat: c.lat,
      lng: c.lng,
    }));
    return res.json({ count: items.length, items });
  });
}

export function normalizeLegacyExternalService(svc: Record<string, unknown>): Record<string, unknown> {
  if (svc.id === 'svc-neshan' || svc.serviceKey === 'neshan') {
    return {
      ...svc,
      id: 'svc-maps',
      serviceKey: 'maps',
      displayName: 'سرویس نقشه OpenFreeMap و ابزارهای مکانی',
      extraConfig: {
        ...(svc.extraConfig && typeof svc.extraConfig === 'object' ? (svc.extraConfig as Record<string, unknown>) : {}),
        engine: 'openfreemap-maplibre',
        status_note: 'موتور نقشه به OpenFreeMap + MapLibre GL JS و سرویس مکانی مستقل منتقل شده است.',
      },
    };
  }
  return svc;
}

export function sanitizeCoordsForStorage(lat: unknown, lng: unknown) {
  if (!isValidLatLng(lat, lng)) {
    return { ok: false as const, detail: 'مختصات جغرافیایی (lat/lng) معتبر نیست.' };
  }
  const exact = normalizeLatLng(Number(lat), Number(lng), 6);
  const pub = coarsenLatLng(exact.lat, exact.lng);
  return {
    ok: true as const,
    latitude: exact.lat,
    longitude: exact.lng,
    publicLatitude: pub.lat,
    publicLongitude: pub.lng,
  };
}
