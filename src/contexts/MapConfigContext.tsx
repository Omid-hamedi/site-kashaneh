import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { kashanehApi } from '../services/kashanehApi';
import type { MapStyleItem, PublicMapConfig } from '../types/kashaneh';

export const DEFAULT_OPENFREEMAP_STYLES: MapStyleItem[] = [
  {
    id: 'liberty',
    name: 'OpenFreeMap Liberty (پیش فرض)',
    description: 'سبک استاندارد برداری با نام معابر، محله ها و ساختمان های سه بعدی',
    styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
    isBuiltIn: true,
    isOpenFreeMap: true,
    isActive: true,
    isEnabled: true,
    isDefault: true,
    lastTestedAt: null,
    testStatus: 'not_tested',
    testError: '',
    capabilities: {
      supports3dBuildings: true,
      supportsStreetLabels: true,
      supportsPlaceLabels: true,
      layerCount: 0,
      sourceCount: 0,
    },
    updatedAt: '',
  },
  {
    id: 'bright',
    name: 'OpenFreeMap Bright',
    description: 'سبک روشن و پرکنتراست مناسب نمایش مرزها و آدرس ها',
    styleUrl: 'https://tiles.openfreemap.org/styles/bright',
    isBuiltIn: true,
    isOpenFreeMap: true,
    isActive: false,
    lastTestedAt: null,
    testStatus: 'not_tested',
    testError: '',
    capabilities: {
      supports3dBuildings: false,
      supportsStreetLabels: true,
      supportsPlaceLabels: true,
      layerCount: 0,
      sourceCount: 0,
    },
    updatedAt: '',
  },
  {
    id: 'positron',
    name: 'OpenFreeMap Positron',
    description: 'سبک مینیمال روشن برای تمرکز بر نشانگرها و محدوده ها',
    styleUrl: 'https://tiles.openfreemap.org/styles/positron',
    isBuiltIn: true,
    isOpenFreeMap: true,
    isActive: false,
    lastTestedAt: null,
    testStatus: 'not_tested',
    testError: '',
    capabilities: {
      supports3dBuildings: false,
      supportsStreetLabels: true,
      supportsPlaceLabels: true,
      layerCount: 0,
      sourceCount: 0,
    },
    updatedAt: '',
  },
  {
    id: 'dark',
    name: 'OpenFreeMap Dark',
    description: 'سبک تیره با کنتراست بالا برای پایش نقشه',
    styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    isBuiltIn: true,
    isOpenFreeMap: true,
    isActive: false,
    lastTestedAt: null,
    testStatus: 'not_tested',
    testError: '',
    capabilities: {
      supports3dBuildings: false,
      supportsStreetLabels: true,
      supportsPlaceLabels: true,
      layerCount: 0,
      sourceCount: 0,
    },
    updatedAt: '',
  },
  {
    id: 'fiord',
    name: 'OpenFreeMap Fiord',
    description: 'سبک آبی تیره مدرن مناسب داشبوردهای مدیریتی',
    styleUrl: 'https://tiles.openfreemap.org/styles/fiord',
    isBuiltIn: true,
    isOpenFreeMap: true,
    isActive: false,
    lastTestedAt: null,
    testStatus: 'not_tested',
    testError: '',
    capabilities: {
      supports3dBuildings: false,
      supportsStreetLabels: true,
      supportsPlaceLabels: true,
      layerCount: 0,
      sourceCount: 0,
    },
    updatedAt: '',
  },
];

export const FALLBACK_PUBLIC_MAP_CONFIG: PublicMapConfig = {
  engine: 'openfreemap-maplibre',
  activeStyleId: 'liberty',
  defaultStyleId: 'liberty',
  activeStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
  styles: DEFAULT_OPENFREEMAP_STYLES,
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
  updatedAt: '',
};

interface MapConfigContextValue {
  config: PublicMapConfig;
  loading: boolean;
  error: string | null;
  activeStyleUrl: string;
  styles: MapStyleItem[];
  reloadMapConfig: () => Promise<void>;
}

const MapConfigContext = createContext<MapConfigContextValue>({
  config: FALLBACK_PUBLIC_MAP_CONFIG,
  loading: false,
  error: null,
  activeStyleUrl: FALLBACK_PUBLIC_MAP_CONFIG.activeStyleUrl,
  styles: DEFAULT_OPENFREEMAP_STYLES,
  reloadMapConfig: async () => undefined,
});

export function MapConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<PublicMapConfig>(FALLBACK_PUBLIC_MAP_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const reloadMapConfig = useCallback(async () => {
    setLoading(true);
    try {
      const remote = await kashanehApi.getMapConfig();
      setConfig({
        ...FALLBACK_PUBLIC_MAP_CONFIG,
        ...remote,
        styles: remote.styles.length > 0 ? remote.styles : DEFAULT_OPENFREEMAP_STYLES,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات نقشه');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadMapConfig();
    const handler = () => {
      void reloadMapConfig();
    };
    window.addEventListener('kashaneh:map-config-updated', handler);
    return () => window.removeEventListener('kashaneh:map-config-updated', handler);
  }, [reloadMapConfig]);

  return (
    <MapConfigContext.Provider
      value={{
        config,
        loading,
        error,
        activeStyleUrl: config.activeStyleUrl || FALLBACK_PUBLIC_MAP_CONFIG.activeStyleUrl,
        styles: config.styles.length > 0 ? config.styles : DEFAULT_OPENFREEMAP_STYLES,
        reloadMapConfig,
      }}
    >
      {children}
    </MapConfigContext.Provider>
  );
}

export function useMapConfig(): MapConfigContextValue {
  return useContext(MapConfigContext);
}
