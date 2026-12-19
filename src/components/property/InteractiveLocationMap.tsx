import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import mapLibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import {
  AlertTriangle,
  Box,
  Check,
  Compass,
  Copy,
  Crosshair,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Pentagon,
  Plus,
  RefreshCw,
  Route,
  Ruler,
  Search,
  Share2,
  Tag,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useMapConfig } from '../../contexts/MapConfigContext';
import { toPersianDigits } from '../../lib/formatters';
import { MapStyleThumbnail } from './MapStyleThumbnail';
import {
  buildOsmDirectionsUrl,
  buildOsmViewUrl,
  createCircleGeoJsonPolygon,
  formatAreaFa,
  formatCoordinatesPair,
  formatDistanceFa,
  formatDurationFa,
  haversineMeters,
  isValidLatLng,
  normalizeAddressForCopy,
  normalizeLatLng,
  polygonAreaSquareMeters,
  polylineLengthMeters,
} from '../../lib/geoMath';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  ConfidentialSecondaryMarker,
  GeoGeocodeResult,
  GeoReverseResult,
  GeoSearchResult,
  LatLngPoint,
  MapRouteResult,
  MapServiceStatus,
  PublicMapConfig,
} from '../../types/kashaneh';

export const TABRIZ_DEFAULT_CENTER: LatLngPoint = { lat: 38.0792, lng: 46.2887 };

type SimpleGeoJsonFeature = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: Record<string, unknown>;
};

type SimpleGeoJsonFeatureCollection = {
  type: 'FeatureCollection';
  features: SimpleGeoJsonFeature[];
};

maplibregl.setWorkerUrl(mapLibreWorkerUrl);

let rtlPluginInitialized = false;
function ensureMapLibreRtlPlugin(): void {
  if (typeof window === 'undefined' || rtlPluginInitialized) return;
  try {
    const status = maplibregl.getRTLTextPluginStatus?.();
    if (!status || status === 'unavailable') {
      maplibregl.setRTLTextPlugin('/vendor/mapbox-gl-rtl-text.js', true);
    }
    rtlPluginInitialized = true;
  } catch {
    rtlPluginInitialized = true;
  }
}

function checkWebGlSupported(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    if (gl2) return true;
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function createPinDomElement(color = '#0B1F3A', accent = '#C59B27', size = 34): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.style.borderRadius = '9999px';
  wrap.style.background = color;
  wrap.style.border = '3px solid #FFFFFF';
  wrap.style.boxShadow = '0 4px 14px rgba(11, 31, 58, 0.45)';
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'center';
  wrap.style.justifyContent = 'center';
  wrap.style.cursor = 'pointer';
  const dot = document.createElement('span');
  dot.style.width = `${Math.max(8, Math.round(size * 0.34))}px`;
  dot.style.height = `${Math.max(8, Math.round(size * 0.34))}px`;
  dot.style.borderRadius = '9999px';
  dot.style.background = accent;
  dot.style.display = 'block';
  wrap.appendChild(dot);
  return wrap;
}

export interface MapMultiMarkerItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  lat: number;
  lng: number;
  polygon?: LatLngPoint[];
  color?: string;
  isSelected?: boolean;
}

export interface InteractiveLocationMapProps {
  province?: string;
  city: string;
  district: string;
  address?: string;
  resolvedAddressLabel?: string;
  coordinates?: { lat: number; lng: number } | null;
  locationSelected?: boolean;
  approximateMode?: boolean;
  pickerMode?: boolean;
  locked?: boolean;
  staticMode?: boolean;
  searchable?: boolean;
  autoReverseOnPick?: boolean;
  enableShareAndGeocode?: boolean;
  enableBoundaryOverlay?: boolean;
  boundaryPolygon?: LatLngPoint[];
  onBoundaryPolygonChange?: (points: LatLngPoint[]) => void;
  polygonLabel?: string;
  secondaryMarkers?: ConfidentialSecondaryMarker[];
  onSecondaryMarkersChange?: (markers: ConfidentialSecondaryMarker[]) => void;
  allowSecondaryMarkers?: boolean;
  multiMarkers?: MapMultiMarkerItem[];
  onMarkerClick?: (id: string) => void;
  onBoundsChange?: (bbox: string) => void;
  showSearchInBoundsButton?: boolean;
  onSearchInBounds?: (bbox: string) => void;
  filterPolygon?: LatLngPoint[];
  onFilterPolygonChange?: (points: LatLngPoint[]) => void;
  allowFilterPolygon?: boolean;
  radiusCircle?: { lat: number; lng: number; radiusKm: number } | null;
  allowMeasurement?: boolean;
  allowPolygonDraw?: boolean;
  allowRouting?: boolean;
  styleOverride?: string;
  activeStyleIdOverride?: string;
  onStyleChange?: (styleId: string) => void;
  simpleMode?: boolean;
  minimalReadOnly?: boolean;
  default3d?: boolean;
  configOverrides?: Partial<PublicMapConfig>;
  searchPlaceholder?: string;
  focusLabel?: string;
  loadingLocation?: boolean;
  mapHeightClass?: string;
  onPickCoordinates?: (coords: { lat: number; lng: number }) => void;
  onClearLocation?: () => void;
  onSelectSearchResult?: (result: GeoSearchResult) => void;
  onReverseAddressResolved?: (result: GeoReverseResult) => void;
}

type ActiveTool =
  | 'none'
  | 'measure_distance'
  | 'measure_area'
  | 'draw_polygon'
  | 'draw_filter_polygon'
  | 'pick_route_origin'
  | 'add_secondary_marker';

const OVERLAY_IDS = {
  approxSource: 'kashaneh-approx-circle-src',
  approxFill: 'kashaneh-approx-circle-fill',
  approxLine: 'kashaneh-approx-circle-line',
  radiusSource: 'kashaneh-radius-src',
  radiusFill: 'kashaneh-radius-fill',
  radiusLine: 'kashaneh-radius-line',
  polySource: 'kashaneh-boundary-poly-src',
  polyFill: 'kashaneh-boundary-poly-fill',
  polyLine: 'kashaneh-boundary-poly-line',
  polyPtsSource: 'kashaneh-boundary-pts-src',
  polyPtsLayer: 'kashaneh-boundary-pts-layer',
  multiPolySource: 'kashaneh-multi-poly-src',
  multiPolyFill: 'kashaneh-multi-poly-fill',
  multiPolyLine: 'kashaneh-multi-poly-line',
  filterPolySource: 'kashaneh-filter-poly-src',
  filterPolyFill: 'kashaneh-filter-poly-fill',
  filterPolyLine: 'kashaneh-filter-poly-line',
  measureSource: 'kashaneh-measure-src',
  measureFill: 'kashaneh-measure-fill',
  measureLine: 'kashaneh-measure-line',
  measurePtsLayer: 'kashaneh-measure-pts-layer',
  routeSource: 'kashaneh-route-src',
  routeLine: 'kashaneh-route-line',
};

function applyMapLibreStyleLayerPreferences(
  map: maplibregl.Map,
  opts: {
    showLabels: boolean;
    showStreetNames: boolean;
    showPlaceNames: boolean;
    show3dBuildings: boolean;
  }
): void {
  try {
    const style = map.getStyle();
    if (!style || !Array.isArray(style.layers)) return;
    for (const layer of style.layers) {
      const id = String(layer.id || '').toLowerCase();
      const type = String(layer.type || '').toLowerCase();
      const srcLayer = String((layer as { 'source-layer'?: unknown })['source-layer'] || '').toLowerCase();

      if (type === 'fill-extrusion' || id.includes('building-3d') || id.includes('3d')) {
        map.setLayoutProperty(layer.id, 'visibility', opts.show3dBuildings ? 'visible' : 'none');
        continue;
      }

      if (type === 'symbol') {
        const isStreet =
          srcLayer.includes('transportation') ||
          id.includes('road') ||
          id.includes('street') ||
          id.includes('highway') ||
          id.includes('motorway') ||
          id.includes('path');
        const isPlace =
          srcLayer.includes('place') ||
          id.includes('place') ||
          id.includes('city') ||
          id.includes('town') ||
          id.includes('village') ||
          id.includes('suburb') ||
          id.includes('neighbourhood') ||
          id.includes('country') ||
          id.includes('state');

        let visible = opts.showLabels;
        if (visible && isStreet && !opts.showStreetNames) visible = false;
        if (visible && isPlace && !opts.showPlaceNames) visible = false;
        map.setLayoutProperty(layer.id, 'visibility', visible ? 'visible' : 'none');
      }
    }
  } catch {
    // Style may still be loading
  }
}

export function InteractiveLocationMap({
  province = 'آذربایجان شرقی',
  city,
  district,
  address,
  resolvedAddressLabel,
  coordinates,
  locationSelected,
  approximateMode = true,
  pickerMode = false,
  locked = false,
  staticMode = false,
  searchable,
  autoReverseOnPick = false,
  enableShareAndGeocode = false,
  enableBoundaryOverlay = true,
  boundaryPolygon,
  onBoundaryPolygonChange,
  polygonLabel = 'محدوده ملک',
  secondaryMarkers,
  onSecondaryMarkersChange,
  allowSecondaryMarkers = false,
  multiMarkers,
  onMarkerClick,
  onBoundsChange,
  showSearchInBoundsButton = false,
  onSearchInBounds,
  filterPolygon,
  onFilterPolygonChange,
  allowFilterPolygon = false,
  radiusCircle = null,
  allowMeasurement = true,
  allowPolygonDraw = false,
  allowRouting = true,
  styleOverride,
  activeStyleIdOverride,
  onStyleChange,
  simpleMode = false,
  minimalReadOnly = false,
  default3d = false,
  configOverrides,
  searchPlaceholder = 'جستجوی خیابان، محله، میدان یا نام مکان...',
  focusLabel,
  loadingLocation = false,
  mapHeightClass = 'h-64 sm:h-72 md:h-80',
  onPickCoordinates,
  onClearLocation,
  onSelectSearchResult,
  onReverseAddressResolved,
}: InteractiveLocationMapProps) {
  const { config: globalConfig, styles } = useMapConfig();
  const effectiveConfig = useMemo<PublicMapConfig>(
    () => ({
      ...globalConfig,
      ...(configOverrides || {}),
    }),
    [globalConfig, configOverrides]
  );

  const isMobileViewport =
    typeof window !== 'undefined' ? window.innerWidth < 768 : false;

  const availableStyles = useMemo(
    () => {
      const enabled = styles.filter((s) => s.isEnabled !== false);
      return enabled.length > 0 ? enabled : styles;
    },
    [styles]
  );

  const [selectedStyleId, setSelectedStyleId] = useState<string>(
    activeStyleIdOverride || effectiveConfig.activeStyleId || effectiveConfig.defaultStyleId || 'liberty'
  );
  const [styleFallbackNotice, setStyleFallbackNotice] = useState<string | null>(null);
  const lastCameraRef = useRef<{
    center: [number, number];
    zoom: number;
    pitch: number;
    bearing: number;
  } | null>(null);

  useEffect(() => {
    setSelectedStyleId(
      activeStyleIdOverride || effectiveConfig.activeStyleId || effectiveConfig.defaultStyleId || 'liberty'
    );
    setStyleFallbackNotice(null);
  }, [activeStyleIdOverride, effectiveConfig.activeStyleId, effectiveConfig.defaultStyleId]);

  const activeStyleUrl = useMemo(() => {
    if (styleOverride?.trim()) return styleOverride.trim();
    const match = availableStyles.find((s) => s.id === selectedStyleId) || styles.find((s) => s.id === selectedStyleId);
    if (match?.styleUrl) return match.styleUrl;
    return effectiveConfig.activeStyleUrl || 'https://tiles.openfreemap.org/styles/liberty';
  }, [styleOverride, availableStyles, styles, selectedStyleId, effectiveConfig.activeStyleUrl]);

  const effectiveDefault3d = Boolean(
    !minimalReadOnly && (default3d || simpleMode || effectiveConfig.show3dBuildings)
  );
  const [local3dBuildings, setLocal3dBuildings] = useState<boolean>(effectiveDefault3d);
  const [localShowLabels, setLocalShowLabels] = useState<boolean>(effectiveConfig.showLabels);
  const [localShowStreetNames, setLocalShowStreetNames] = useState<boolean>(effectiveConfig.showStreetNames);
  const [localShowPlaceNames, setLocalShowPlaceNames] = useState<boolean>(effectiveConfig.showPlaceNames);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setLocal3dBuildings(
      minimalReadOnly ? false : default3d || simpleMode ? true : effectiveConfig.show3dBuildings
    );
    setLocalShowLabels(effectiveConfig.showLabels);
    setLocalShowStreetNames(effectiveConfig.showStreetNames);
    setLocalShowPlaceNames(effectiveConfig.showPlaceNames);
  }, [
    minimalReadOnly,
    default3d,
    simpleMode,
    effectiveConfig.show3dBuildings,
    effectiveConfig.showLabels,
    effectiveConfig.showStreetNames,
    effectiveConfig.showPlaceNames,
  ]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const multiMarkerRefs = useRef<maplibregl.Marker[]>([]);
  const secondaryMarkerRefs = useRef<maplibregl.Marker[]>([]);
  const mapReadyRef = useRef(false);

  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const effectivePicker = Boolean(pickerMode && !locked && !minimalReadOnly);
  const isSearchEnabled =
    !locked && !minimalReadOnly && (typeof searchable === 'boolean' ? searchable : pickerMode);
  const showAdminTools = Boolean(
    !minimalReadOnly && enableShareAndGeocode && effectivePicker && !approximateMode
  );

  const canMeasure = Boolean(
    allowMeasurement &&
      effectiveConfig.enableMeasurement &&
      (!isMobileViewport || effectiveConfig.mobileShowTools) &&
      !locked
  );
  const canRoute = Boolean(
    allowRouting &&
      effectiveConfig.enableRouting &&
      (!isMobileViewport || effectiveConfig.mobileShowTools)
  );
  const canDrawPolygon = Boolean(
    (allowPolygonDraw || onBoundaryPolygonChange) &&
      effectivePicker &&
      effectiveConfig.enablePolygonDraw
  );
  const canDrawFilterPolygon = Boolean(
    allowFilterPolygon && onFilterPolygonChange && !locked
  );

  const hasPropCoords =
    Boolean(coordinates) &&
    typeof coordinates?.lat === 'number' &&
    Number.isFinite(coordinates.lat) &&
    typeof coordinates?.lng === 'number' &&
    Number.isFinite(coordinates.lng);
  const isPropLocationSelected =
    typeof locationSelected === 'boolean' ? locationSelected && hasPropCoords : hasPropCoords;

  const [previewCoords, setPreviewCoords] = useState<LatLngPoint | null>(null);
  const effectiveCoords = isPropLocationSelected && coordinates ? coordinates : previewCoords;
  const isLocationSelected = Boolean(effectiveCoords);

  const [webglSupported] = useState<boolean>(() => checkWebGlSupported());
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mapError, setMapError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [currentBbox, setCurrentBbox] = useState<string>('');
  const [stylePanelOpen, setStylePanelOpen] = useState(false);

  // Active tool & geometry state
  const [activeTool, setActiveTool] = useState<ActiveTool>('none');
  const activeToolRef = useRef<ActiveTool>('none');
  activeToolRef.current = activeTool;

  const [measurePoints, setMeasurePoints] = useState<LatLngPoint[]>([]);
  const [internalPolygon, setInternalPolygon] = useState<LatLngPoint[]>(boundaryPolygon ?? []);
  const activePolygon = boundaryPolygon ?? internalPolygon;
  const activePolygonRef = useRef<LatLngPoint[]>(activePolygon);
  activePolygonRef.current = activePolygon;

  const filterPolygonRef = useRef<LatLngPoint[]>(filterPolygon ?? []);
  filterPolygonRef.current = filterPolygon ?? [];

  const [secondaryTitleDraft, setSecondaryTitleDraft] = useState('ورودی ملک / نقطه مرجع');
  const secondaryMarkersRef = useRef<ConfidentialSecondaryMarker[]>(secondaryMarkers ?? []);
  secondaryMarkersRef.current = secondaryMarkers ?? [];

  // Routing state
  const [routeResult, setRouteResult] = useState<MapRouteResult | null>(null);
  const [routeOrigin, setRouteOrigin] = useState<LatLngPoint | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Search / Reverse / Geocode / Status state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedPlaceLabel, setSelectedPlaceLabel] = useState<string | null>(null);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [lastReverseResult, setLastReverseResult] = useState<GeoReverseResult | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);

  const [serviceStatus, setServiceStatus] = useState<MapServiceStatus | null>(null);
  const [geocodeAddressInput, setGeocodeAddressInput] = useState('');
  const [geocodeLoading, setGeocodeLoading] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [geocodeResults, setGeocodeResults] = useState<GeoGeocodeResult[]>([]);
  const [copiedKey, setCopiedKey] = useState<'address' | 'coords' | 'share' | 'postal' | null>(null);

  const searchSeqRef = useRef(0);
  const reverseSeqRef = useRef(0);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const latestCoordsRef = useRef<LatLngPoint | null>(effectiveCoords);
  latestCoordsRef.current = effectiveCoords;
  const skipNextAutoSearchRef = useRef(false);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  const onPickRef = useRef(onPickCoordinates);
  onPickRef.current = onPickCoordinates;
  const onReverseRef = useRef(onReverseAddressResolved);
  onReverseRef.current = onReverseAddressResolved;
  const onPolyChangeRef = useRef(onBoundaryPolygonChange);
  onPolyChangeRef.current = onBoundaryPolygonChange;
  const onFilterPolyChangeRef = useRef(onFilterPolygonChange);
  onFilterPolyChangeRef.current = onFilterPolygonChange;
  const onSecondaryChangeRef = useRef(onSecondaryMarkersChange);
  onSecondaryChangeRef.current = onSecondaryMarkersChange;
  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;
  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;

  useEffect(() => {
    if (Array.isArray(boundaryPolygon)) {
      setInternalPolygon(boundaryPolygon);
    }
  }, [boundaryPolygon]);

  const defaultCenter = effectiveConfig.defaultCenter || TABRIZ_DEFAULT_CENTER;
  const targetCenter: LatLngPoint = useMemo(() => {
    if (effectiveCoords && isValidLatLng(effectiveCoords.lat, effectiveCoords.lng)) {
      return effectiveCoords;
    }
    if (Array.isArray(multiMarkers) && multiMarkers.length > 0) {
      return { lat: multiMarkers[0].lat, lng: multiMarkers[0].lng };
    }
    return defaultCenter;
  }, [effectiveCoords, multiMarkers, defaultCenter]);

  const targetZoom = useMemo(() => {
    const baseZoom = isMobileViewport
      ? effectiveConfig.mobileDefaultZoom || 12
      : effectiveConfig.defaultZoom || 13;
    if (isLocationSelected) {
      return approximateMode ? Math.min(baseZoom, 14) : Math.max(baseZoom, 15);
    }
    return baseZoom;
  }, [isMobileViewport, effectiveConfig.mobileDefaultZoom, effectiveConfig.defaultZoom, isLocationSelected, approximateMode]);

  const triggerReverseLookup = useCallback(async (lat: number, lng: number) => {
    const seq = ++reverseSeqRef.current;
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    // Clear stale address immediately so old location never appears as current
    setLastReverseResult(null);
    setSelectedPlaceLabel(null);
    setReverseLoading(true);
    setReverseError(null);
    try {
      const result = await kashanehApi.reverseGeocodeMap(lat, lng, { signal: controller.signal });
      if (seq !== reverseSeqRef.current || controller.signal.aborted) return;
      setLastReverseResult(result);
      if (result.formattedAddress) {
        setSelectedPlaceLabel(result.formattedAddress);
      } else {
        setSelectedPlaceLabel(null);
      }
      onReverseRef.current?.(result);
    } catch (err) {
      if (seq !== reverseSeqRef.current || controller.signal.aborted) return;
      const errName = (err as { name?: string })?.name;
      if (errName === 'AbortError') return;
      setLastReverseResult(null);
      setSelectedPlaceLabel(null);
      setReverseError(err instanceof Error ? err.message : 'خطا در تبدیل مختصات به نشانی.');
    } finally {
      if (seq === reverseSeqRef.current) {
        setReverseLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort();
      }
    };
  }, []);

  const commitPickedCoordinates = useCallback(
    (lat: number, lng: number, shouldReverse = autoReverseOnPick) => {
      const safe = normalizeLatLng(lat, lng, 6);
      setPreviewCoords(safe);
      latestCoordsRef.current = safe;
      // Invalidate previous reverse-geocode state whenever coordinates change
      setLastReverseResult(null);
      setSelectedPlaceLabel(null);
      setReverseError(null);
      onPickRef.current?.(safe);
      if (shouldReverse) {
        void triggerReverseLookup(safe.lat, safe.lng);
      }
    },
    [autoReverseOnPick, triggerReverseLookup]
  );

  const commitBoundaryPolygon = useCallback((pts: LatLngPoint[]) => {
    setInternalPolygon(pts);
    onPolyChangeRef.current?.(pts);
  }, []);

  // Sync overlays cleanly on MapLibre canvas
  const syncOverlays = useCallback(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current || !map.isStyleLoaded()) return;

    const ensureGeoJsonLayer = (
      sourceId: string,
      data: SimpleGeoJsonFeatureCollection,
      layers: Array<maplibregl.LayerSpecification>
    ) => {
      const existing = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data as unknown as Parameters<maplibregl.GeoJSONSource['setData']>[0]);
      } else {
        map.addSource(sourceId, {
          type: 'geojson',
          data: data as unknown as Parameters<maplibregl.GeoJSONSource['setData']>[0],
        });
        for (const l of layers) {
          if (!map.getLayer(l.id)) {
            map.addLayer(l);
          }
        }
      }
    };

    const emptyFc: SimpleGeoJsonFeatureCollection = { type: 'FeatureCollection', features: [] };

    // 1. Approximate Circle (public mode)
    const approxFc: SimpleGeoJsonFeatureCollection =
      approximateMode && effectiveCoords && effectiveConfig.showMarkers
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'Polygon',
                  coordinates: [createCircleGeoJsonPolygon(effectiveCoords.lat, effectiveCoords.lng, 600, 56)],
                },
              },
            ],
          }
        : emptyFc;

    ensureGeoJsonLayer(OVERLAY_IDS.approxSource, approxFc, [
      {
        id: OVERLAY_IDS.approxFill,
        type: 'fill',
        source: OVERLAY_IDS.approxSource,
        paint: { 'fill-color': '#C59B27', 'fill-opacity': 0.16 },
      },
      {
        id: OVERLAY_IDS.approxLine,
        type: 'line',
        source: OVERLAY_IDS.approxSource,
        paint: { 'line-color': '#0B1F3A', 'line-width': 2.5, 'line-dasharray': [2, 2] },
      },
    ]);

    // 2. Search radius circle
    const radiusFc: SimpleGeoJsonFeatureCollection =
      radiusCircle && isValidLatLng(radiusCircle.lat, radiusCircle.lng) && radiusCircle.radiusKm > 0
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'Polygon',
                  coordinates: [
                    createCircleGeoJsonPolygon(radiusCircle.lat, radiusCircle.lng, radiusCircle.radiusKm * 1000, 60),
                  ],
                },
              },
            ],
          }
        : emptyFc;

    ensureGeoJsonLayer(OVERLAY_IDS.radiusSource, radiusFc, [
      {
        id: OVERLAY_IDS.radiusFill,
        type: 'fill',
        source: OVERLAY_IDS.radiusSource,
        paint: { 'fill-color': '#0284C7', 'fill-opacity': 0.1 },
      },
      {
        id: OVERLAY_IDS.radiusLine,
        type: 'line',
        source: OVERLAY_IDS.radiusSource,
        paint: { 'line-color': '#0284C7', 'line-width': 2 },
      },
    ]);

    // 3. Property boundary / parcel polygon
    const shouldShowBoundary = enableBoundaryOverlay && effectiveConfig.enableBoundaryOverlay && activePolygon.length >= 2;
    const polyFeatures: SimpleGeoJsonFeature[] = [];
    const polyPtFeatures: SimpleGeoJsonFeature[] = [];
    if (shouldShowBoundary) {
      if (activePolygon.length >= 3) {
        const ring = [...activePolygon, activePolygon[0]].map((p) => [p.lng, p.lat]);
        polyFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [ring] },
        });
      } else {
        polyFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: activePolygon.map((p) => [p.lng, p.lat]) },
        });
      }
      if (effectivePicker) {
        for (const p of activePolygon) {
          polyPtFeatures.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
          });
        }
      }
    }
    ensureGeoJsonLayer(
      OVERLAY_IDS.polySource,
      { type: 'FeatureCollection', features: polyFeatures },
      [
        {
          id: OVERLAY_IDS.polyFill,
          type: 'fill',
          source: OVERLAY_IDS.polySource,
          paint: { 'fill-color': '#0B1F3A', 'fill-opacity': 0.14 },
        },
        {
          id: OVERLAY_IDS.polyLine,
          type: 'line',
          source: OVERLAY_IDS.polySource,
          paint: { 'line-color': '#C59B27', 'line-width': 2.5 },
        },
      ]
    );
    ensureGeoJsonLayer(
      OVERLAY_IDS.polyPtsSource,
      { type: 'FeatureCollection', features: polyPtFeatures },
      [
        {
          id: OVERLAY_IDS.polyPtsLayer,
          type: 'circle',
          source: OVERLAY_IDS.polyPtsSource,
          paint: {
            'circle-radius': 5,
            'circle-color': '#FFFFFF',
            'circle-stroke-color': '#0B1F3A',
            'circle-stroke-width': 2,
          },
        },
      ]
    );

    // 4. Filter polygon
    const fPoly = filterPolygon ?? [];
    const fFeatures: SimpleGeoJsonFeature[] = [];
    if (fPoly.length >= 3) {
      fFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [[...fPoly, fPoly[0]].map((p) => [p.lng, p.lat])] },
      });
    } else if (fPoly.length >= 2) {
      fFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: fPoly.map((p) => [p.lng, p.lat]) },
      });
    }
    ensureGeoJsonLayer(
      OVERLAY_IDS.filterPolySource,
      { type: 'FeatureCollection', features: fFeatures },
      [
        {
          id: OVERLAY_IDS.filterPolyFill,
          type: 'fill',
          source: OVERLAY_IDS.filterPolySource,
          paint: { 'fill-color': '#10B981', 'fill-opacity': 0.16 },
        },
        {
          id: OVERLAY_IDS.filterPolyLine,
          type: 'line',
          source: OVERLAY_IDS.filterPolySource,
          paint: { 'line-color': '#059669', 'line-width': 2.5, 'line-dasharray': [2, 1] },
        },
      ]
    );

    // 5. Multi-marker polygons (saved locations regions)
    const multiPolyFeatures: SimpleGeoJsonFeature[] = [];
    for (const m of multiMarkers ?? []) {
      if (Array.isArray(m.polygon) && m.polygon.length >= 3) {
        multiPolyFeatures.push({
          type: 'Feature',
          properties: { id: m.id },
          geometry: {
            type: 'Polygon',
            coordinates: [[...m.polygon, m.polygon[0]].map((p) => [p.lng, p.lat])],
          },
        });
      }
    }
    ensureGeoJsonLayer(
      OVERLAY_IDS.multiPolySource,
      { type: 'FeatureCollection', features: multiPolyFeatures },
      [
        {
          id: OVERLAY_IDS.multiPolyFill,
          type: 'fill',
          source: OVERLAY_IDS.multiPolySource,
          paint: { 'fill-color': '#C59B27', 'fill-opacity': 0.14 },
        },
        {
          id: OVERLAY_IDS.multiPolyLine,
          type: 'line',
          source: OVERLAY_IDS.multiPolySource,
          paint: { 'line-color': '#C59B27', 'line-width': 2 },
        },
      ]
    );

    // 6. Measurement geometry
    const measFeatures: SimpleGeoJsonFeature[] = [];
    if (measurePoints.length >= 3 && activeTool === 'measure_area') {
      measFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [[...measurePoints, measurePoints[0]].map((p) => [p.lng, p.lat])],
        },
      });
    } else if (measurePoints.length >= 2) {
      measFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: measurePoints.map((p) => [p.lng, p.lat]),
        },
      });
    }
    for (const pt of measurePoints) {
      measFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] },
      });
    }
    ensureGeoJsonLayer(
      OVERLAY_IDS.measureSource,
      { type: 'FeatureCollection', features: measFeatures },
      [
        {
          id: OVERLAY_IDS.measureFill,
          type: 'fill',
          source: OVERLAY_IDS.measureSource,
          filter: ['==', '$type', 'Polygon'],
          paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.2 },
        },
        {
          id: OVERLAY_IDS.measureLine,
          type: 'line',
          source: OVERLAY_IDS.measureSource,
          filter: ['in', '$type', 'LineString', 'Polygon'],
          paint: { 'line-color': '#D97706', 'line-width': 3 },
        },
        {
          id: OVERLAY_IDS.measurePtsLayer,
          type: 'circle',
          source: OVERLAY_IDS.measureSource,
          filter: ['==', '$type', 'Point'],
          paint: {
            'circle-radius': 5.5,
            'circle-color': '#D97706',
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 2,
          },
        },
      ]
    );

    // 7. OSRM Driving Route
    const routeFc: SimpleGeoJsonFeatureCollection =
      routeResult && routeResult.geometry.coordinates.length >= 2
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: routeResult.geometry,
              },
            ],
          }
        : emptyFc;
    ensureGeoJsonLayer(OVERLAY_IDS.routeSource, routeFc, [
      {
        id: OVERLAY_IDS.routeLine,
        type: 'line',
        source: OVERLAY_IDS.routeSource,
        paint: { 'line-color': '#0284C7', 'line-width': 4.5, 'line-opacity': 0.9 },
      },
    ]);

    // 8. Primary Exact Marker (never rendered in approximateMode)
    if (!approximateMode && effectiveCoords && effectiveConfig.showMarkers) {
      const draggable = effectivePicker && activeTool === 'none';
      if (!markerRef.current) {
        const el = createPinDomElement('#0B1F3A', '#C59B27', 34);
        const mk = new maplibregl.Marker({ element: el, draggable })
          .setLngLat([effectiveCoords.lng, effectiveCoords.lat])
          .addTo(map);
        mk.on('dragend', () => {
          if (lockedRef.current) return;
          const pos = mk.getLngLat();
          commitPickedCoordinates(pos.lat, pos.lng);
        });
        markerRef.current = mk;
      } else {
        markerRef.current.setLngLat([effectiveCoords.lng, effectiveCoords.lat]);
        markerRef.current.setDraggable(draggable);
      }
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }

    // 9. Secondary markers (confidential dossier landmarks / entrances)
    secondaryMarkerRefs.current.forEach((m) => m.remove());
    secondaryMarkerRefs.current = [];
    if (!approximateMode && effectiveConfig.showMarkers && Array.isArray(secondaryMarkers)) {
      for (const sm of secondaryMarkers) {
        if (!isValidLatLng(sm.lat, sm.lng)) continue;
        const el = createPinDomElement('#065F46', '#FDE68A', 26);
        el.title = sm.title;
        const popup = new maplibregl.Popup({ offset: 14, closeButton: true }).setHTML(
          `<div dir="rtl" style="font-family:inherit;min-width:140px;text-align:right"><strong style="font-size:12px;color:#0B1F3A">${sm.title.replace(/</g, '&lt;')}</strong>${sm.note ? `<p style="margin:4px 0 0;font-size:11px;color:#475569">${sm.note.replace(/</g, '&lt;')}</p>` : ''}</div>`
        );
        const mk = new maplibregl.Marker({ element: el })
          .setLngLat([sm.lng, sm.lat])
          .setPopup(popup)
          .addTo(map);
        secondaryMarkerRefs.current.push(mk);
      }
    }

    // 10. Multi markers (properties map view / saved locations overview)
    multiMarkerRefs.current.forEach((m) => m.remove());
    multiMarkerRefs.current = [];
    if (effectiveConfig.showMarkers && Array.isArray(multiMarkers)) {
      for (const mm of multiMarkers) {
        if (!isValidLatLng(mm.lat, mm.lng)) continue;
        const bg = mm.isSelected ? '#C59B27' : mm.color || '#0B1F3A';
        const dot = mm.isSelected ? '#0B1F3A' : '#FFFFFF';
        const el = createPinDomElement(bg, dot, mm.isSelected ? 34 : 28);
        el.title = mm.title;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onMarkerClickRef.current?.(mm.id);
        });
        const popupHtml = `<div dir="rtl" style="font-family:inherit;min-width:160px;text-align:right">
          ${mm.badge ? `<div style="font-size:10px;font-weight:700;color:#C59B27;margin-bottom:2px">${mm.badge.replace(/</g, '&lt;')}</div>` : ''}
          <div style="font-size:12px;font-weight:700;color:#0B1F3A">${mm.title.replace(/</g, '&lt;')}</div>
          ${mm.subtitle ? `<div style="font-size:11px;color:#475569;margin-top:2px">${mm.subtitle.replace(/</g, '&lt;')}</div>` : ''}
        </div>`;
        const popup = new maplibregl.Popup({ offset: 14, closeButton: true }).setHTML(popupHtml);
        const mk = new maplibregl.Marker({ element: el })
          .setLngLat([mm.lng, mm.lat])
          .setPopup(popup)
          .addTo(map);
        multiMarkerRefs.current.push(mk);
      }
    }
  }, [
    approximateMode,
    effectiveCoords,
    effectivePicker,
    effectiveConfig.showMarkers,
    effectiveConfig.enableBoundaryOverlay,
    enableBoundaryOverlay,
    radiusCircle,
    activePolygon,
    filterPolygon,
    multiMarkers,
    secondaryMarkers,
    measurePoints,
    activeTool,
    routeResult,
    commitPickedCoordinates,
  ]);

  const syncOverlaysRef = useRef(syncOverlays);
  syncOverlaysRef.current = syncOverlays;

  const layerPrefsRef = useRef({
    showLabels: localShowLabels,
    showStreetNames: localShowStreetNames,
    showPlaceNames: localShowPlaceNames,
    show3dBuildings: local3dBuildings,
  });
  layerPrefsRef.current = {
    showLabels: localShowLabels,
    showStreetNames: localShowStreetNames,
    showPlaceNames: localShowPlaceNames,
    show3dBuildings: local3dBuildings,
  };

  // Initialize MapLibre GL JS
  useEffect(() => {
    if (!webglSupported) {
      setMapState('ready');
      return;
    }
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    ensureMapLibreRtlPlugin();
    setMapState('loading');
    setMapError(null);
    mapReadyRef.current = false;

    const initCenter = lastCameraRef.current?.center ?? [targetCenter.lng, targetCenter.lat];
    const initZoom = lastCameraRef.current?.zoom ?? targetZoom;
    const initPitch =
      lastCameraRef.current?.pitch ??
      (local3dBuildings
        ? Math.max(effectiveConfig.defaultPitch || 0, simpleMode || default3d ? 45 : 42)
        : effectiveConfig.defaultPitch || 0);
    const initBearing = lastCameraRef.current?.bearing ?? (effectiveConfig.defaultBearing || 0);

    const map = new maplibregl.Map({
      container: el,
      style: activeStyleUrl,
      center: initCenter,
      zoom: initZoom,
      minZoom: effectiveConfig.minZoom || 4,
      maxZoom: effectiveConfig.maxZoom || 19,
      pitch: initPitch,
      bearing: initBearing,
      interactive: !locked,
      scrollZoom: !locked,
      dragPan: !locked && !staticMode,
      doubleClickZoom: !locked,
      touchZoomRotate: !locked,
      boxZoom: !locked && !staticMode,
      keyboard: !locked && !staticMode,
      dragRotate: !minimalReadOnly && effectiveConfig.allowRotation && !locked && !staticMode,
      pitchWithRotate: !minimalReadOnly && effectiveConfig.allowPitch && !locked && !staticMode,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    if (effectiveConfig.showScaleControl) {
      map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');
    }

    mapRef.current = map;

    const onStyleLoad = () => {
      if (cancelled) return;
      mapReadyRef.current = true;
      setMapState('ready');
      applyMapLibreStyleLayerPreferences(map, layerPrefsRef.current);
      syncOverlaysRef.current();
    };

    map.on('style.load', onStyleLoad);
    map.on('load', onStyleLoad);
    map.on('error', (ev: { error?: { message?: string } }) => {
      if (cancelled) return;
      const msg = ev?.error?.message;
      if (msg && !mapReadyRef.current) {
        if (selectedStyleId !== 'liberty' && !styleOverride) {
          const fallbackStyle =
            availableStyles.find((s) => s.id === (effectiveConfig.defaultStyleId || 'liberty') && s.id !== selectedStyleId) ||
            availableStyles.find((s) => s.id === 'liberty') ||
            styles.find((s) => s.id === 'liberty');
          if (fallbackStyle && fallbackStyle.id !== selectedStyleId) {
            setStyleFallbackNotice(`استایل «${selectedStyleId}» بارگذاری نشد؛ نمایش با استایل جایگزین «${fallbackStyle.name}» ادامه یافت.`);
            setSelectedStyleId(fallbackStyle.id);
            return;
          }
        }
        setMapError('در دریافت نقشه یا لایه های OpenFreeMap مشکلی رخ داد. اتصال شبکه را بررسی کنید.');
        setMapState('error');
      }
    });

    const emitBbox = () => {
      try {
        const b = map.getBounds();
        const bboxStr = `${b.getWest().toFixed(6)},${b.getSouth().toFixed(6)},${b.getEast().toFixed(6)},${b.getNorth().toFixed(6)}`;
        setCurrentBbox(bboxStr);
        onBoundsChangeRef.current?.(bboxStr);
      } catch {
        // ignore
      }
    };
    map.on('moveend', emitBbox);

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (lockedRef.current) return;
      const pt = normalizeLatLng(e.lngLat.lat, e.lngLat.lng, 6);
      const tool = activeToolRef.current;

      if (tool === 'measure_distance' || tool === 'measure_area') {
        setMeasurePoints((prev) => [...prev, pt]);
        return;
      }
      if (tool === 'draw_polygon' && onPolyChangeRef.current) {
        const next = [...activePolygonRef.current, pt];
        commitBoundaryPolygon(next);
        return;
      }
      if (tool === 'draw_filter_polygon' && onFilterPolyChangeRef.current) {
        const next = [...filterPolygonRef.current, pt];
        onFilterPolyChangeRef.current(next);
        return;
      }
      if (tool === 'add_secondary_marker' && onSecondaryChangeRef.current) {
        const title = secondaryTitleDraft.trim() || `نقطه ${secondaryMarkersRef.current.length + 1}`;
        const next: ConfidentialSecondaryMarker[] = [
          ...secondaryMarkersRef.current,
          { id: `sec-${Date.now()}`, title, lat: pt.lat, lng: pt.lng },
        ];
        onSecondaryChangeRef.current(next);
        setActiveTool('none');
        return;
      }
      if (tool === 'pick_route_origin' && effectiveCoords) {
        setActiveTool('none');
        void runRouteRequest(pt, effectiveCoords);
        return;
      }
      if (effectivePicker) {
        commitPickedCoordinates(pt.lat, pt.lng);
      }
    });

    return () => {
      cancelled = true;
      try {
        const c = map.getCenter();
        lastCameraRef.current = {
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        };
      } catch {
        // ignore
      }
      mapReadyRef.current = false;
      markerRef.current?.remove();
      markerRef.current = null;
      multiMarkerRefs.current.forEach((m) => m.remove());
      multiMarkerRefs.current = [];
      secondaryMarkerRefs.current.forEach((m) => m.remove());
      secondaryMarkerRefs.current = [];
      map.remove();
      mapRef.current = null;
    };
    // Intentionally re-init only on retry or webgl/locked toggle or style URL override swap
  }, [retryNonce, webglSupported, activeStyleUrl]);

  // Apply lock / staticMode interaction changes dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (locked) {
      for (const h of [
        map.dragPan,
        map.scrollZoom,
        map.boxZoom,
        map.doubleClickZoom,
        map.keyboard,
        map.touchZoomRotate,
        map.dragRotate,
      ]) {
        h?.disable();
      }
      setActiveTool('none');
      return;
    }

    if (staticMode) {
      // Static mode: zooming stays enabled, panning & rotation are disabled
      map.dragPan?.disable();
      map.boxZoom?.disable();
      map.dragRotate?.disable();
      map.keyboard?.disable();
      map.scrollZoom?.enable();
      map.doubleClickZoom?.enable();
      map.touchZoomRotate?.enable();
      map.touchZoomRotate?.disableRotation?.();
      setActiveTool('none');
      return;
    }

    for (const h of [
      map.dragPan,
      map.scrollZoom,
      map.boxZoom,
      map.doubleClickZoom,
      map.keyboard,
      map.touchZoomRotate,
    ]) {
      h?.enable();
    }
    if (effectiveConfig.allowRotation) {
      map.dragRotate?.enable();
    } else {
      map.dragRotate?.disable();
    }
  }, [locked, staticMode, effectiveConfig.allowRotation]);

  // Apply camera updates on target coordinate changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    map.easeTo({
      center: [targetCenter.lng, targetCenter.lat],
      zoom: targetZoom,
      duration: 450,
    });
  }, [targetCenter.lat, targetCenter.lng, targetZoom]);

  // Apply layer visibility & 3D pitch changes dynamically without reloading map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    applyMapLibreStyleLayerPreferences(map, {
      showLabels: localShowLabels,
      showStreetNames: localShowStreetNames,
      showPlaceNames: localShowPlaceNames,
      show3dBuildings: local3dBuildings,
    });
    if (local3dBuildings && effectiveConfig.allowPitch && !locked) {
      map.easeTo({ pitch: Math.max(map.getPitch(), 45), duration: 350 });
    } else if (!local3dBuildings) {
      map.easeTo({ pitch: effectiveConfig.defaultPitch || 0, duration: 350 });
    }
  }, [
    localShowLabels,
    localShowStreetNames,
    localShowPlaceNames,
    local3dBuildings,
    effectiveConfig.allowPitch,
    effectiveConfig.defaultPitch,
    locked,
  ]);

  // Sync overlays when data changes
  useEffect(() => {
    syncOverlays();
  }, [syncOverlays]);

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load admin map status diagnostics when admin tools active
  useEffect(() => {
    if (!showAdminTools) return;
    let cancelled = false;
    void kashanehApi
      .getMapServiceStatus()
      .then((status) => {
        if (!cancelled) setServiceStatus(status);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [showAdminTools]);

  // Outside click closes search dropdown
  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(ev.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Autocomplete search
  const executePlaceSearch = useCallback(
    async (rawQuery: string) => {
      const clean = rawQuery.trim();
      if (clean.length < 2) {
        setSearchResults([]);
        setSearchError(null);
        setHasSearched(false);
        return;
      }
      const seq = ++searchSeqRef.current;
      setSearchLoading(true);
      setSearchError(null);
      try {
        const items = await kashanehApi.searchMapPlaces(clean, effectiveCoords ?? defaultCenter);
        if (seq !== searchSeqRef.current) return;
        setSearchResults(items);
        setHasSearched(true);
        setDropdownOpen(true);
      } catch (err) {
        if (seq !== searchSeqRef.current) return;
        setSearchResults([]);
        setHasSearched(true);
        setSearchError(err instanceof Error ? err.message : 'جستجو انجام نشد.');
      } finally {
        if (seq === searchSeqRef.current) {
          setSearchLoading(false);
        }
      }
    },
    [effectiveCoords, defaultCenter]
  );

  useEffect(() => {
    if (!isSearchEnabled) return;
    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }
    const clean = searchQuery.trim();
    if (clean.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setHasSearched(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void executePlaceSearch(clean);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [searchQuery, isSearchEnabled, executePlaceSearch]);

  const handleSelectSearchItem = (item: GeoSearchResult) => {
    skipNextAutoSearchRef.current = true;
    setSearchQuery(item.title);
    setSelectedPlaceLabel(item.address ? `${item.title} (${item.address})` : item.title);
    setDropdownOpen(false);
    setPreviewCoords({ lat: item.lat, lng: item.lng });
    mapRef.current?.easeTo({ center: [item.lng, item.lat], zoom: 16, duration: 500 });
    if (effectivePicker) {
      commitPickedCoordinates(item.lat, item.lng);
    }
    onSelectSearchResult?.(item);
  };

  const runRouteRequest = async (origin: LatLngPoint, target: LatLngPoint) => {
    setRouteLoading(true);
    setRouteError(null);
    setRouteOrigin(origin);
    try {
      const route = await kashanehApi.getMapRoute(origin, target);
      setRouteResult(route);
      if (mapRef.current && route.geometry.coordinates.length >= 2) {
        const bounds = new maplibregl.LngLatBounds();
        for (const [lng, lat] of route.geometry.coordinates) {
          bounds.extend([lng, lat]);
        }
        mapRef.current.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 550 });
      }
    } catch (err) {
      setRouteResult(null);
      setRouteError(
        err instanceof Error
          ? err.message
          : 'سرویس مسیریابی در دسترس نیست. مسیر فرضی تولید نمی شود.'
      );
    } finally {
      setRouteLoading(false);
    }
  };

  const handleLocateUser = () => {
    if (locked || !effectiveConfig.enableGeolocation) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setReverseError('مرورگر شما از موقعیت یاب GPS پشتیبانی نمی کند.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        mapRef.current?.easeTo({ center: [lng, lat], zoom: 16, duration: 500 });
        if (effectivePicker) {
          commitPickedCoordinates(lat, lng);
        } else {
          setPreviewCoords({ lat, lng });
        }
      },
      () => {
        setLocatingUser(false);
        setReverseError('دسترسی به موقعیت جغرافیایی دستگاه رد شد یا در دسترس نیست.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleRouteFromGps = () => {
    if (!effectiveCoords) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setActiveTool('pick_route_origin');
      return;
    }
    setRouteLoading(true);
    setRouteError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const origin = normalizeLatLng(pos.coords.latitude, pos.coords.longitude, 6);
        void runRouteRequest(origin, effectiveCoords);
      },
      () => {
        setRouteLoading(false);
        setActiveTool('pick_route_origin');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleForwardGeocode = async () => {
    const query = geocodeAddressInput.trim();
    if (query.length < 3) {
      setGeocodeError('حداقل ۳ کاراکتر از نشانی را وارد کنید.');
      return;
    }
    setGeocodeLoading(true);
    setGeocodeError(null);
    try {
      const items = await kashanehApi.geocodeMapAddress({ address: query, province, city });
      setGeocodeResults(items);
      if (items.length === 0) {
        setGeocodeError('مختصاتی برای این نشانی یافت نشد.');
      }
    } catch (err) {
      setGeocodeError(err instanceof Error ? err.message : 'خطا در تبدیل آدرس به مختصات.');
    } finally {
      setGeocodeLoading(false);
    }
  };

  const handleCopyText = async (
    value: string,
    key: 'address' | 'coords' | 'share' | 'postal'
  ) => {
    if (!value) return;
    const payload = key === 'address' ? normalizeAddressForCopy(value) : value.trim();
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // fallback copy for restricted iframe clipboard contexts
      try {
        const ta = document.createElement('textarea');
        ta.value = payload;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 2000);
      } catch {
        // ignore clipboard errors
      }
    }
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const distanceMeters = useMemo(() => {
    if (measurePoints.length < 2) return 0;
    return measurePoints.length === 2
      ? haversineMeters(measurePoints[0], measurePoints[1])
      : polylineLengthMeters(measurePoints);
  }, [measurePoints]);

  const measureAreaSqm = useMemo(
    () => (measurePoints.length >= 3 ? polygonAreaSquareMeters(measurePoints) : 0),
    [measurePoints]
  );

  const polygonAreaSqm = useMemo(
    () => (activePolygon.length >= 3 ? polygonAreaSquareMeters(activePolygon) : 0),
    [activePolygon]
  );
  const polygonPerimeterM = useMemo(
    () => (activePolygon.length >= 2 ? polylineLengthMeters(activePolygon.length >= 3 ? [...activePolygon, activePolygon[0]] : activePolygon) : 0),
    [activePolygon]
  );

  const displayAddressText =
    resolvedAddressLabel?.trim() ||
    lastReverseResult?.formattedAddress ||
    selectedPlaceLabel ||
    address ||
    `${province}، ${city}${district ? `، ${district}` : ''}`;

  const coordsString =
    effectiveCoords && isLocationSelected
      ? formatCoordinatesPair(effectiveCoords.lat, effectiveCoords.lng, 6)
      : '';

  const showControlsBar = !locked && !minimalReadOnly;

  return (
    <div
      ref={wrapperRef}
      dir="rtl"
      className={`space-y-3 ${isFullscreen ? 'bg-white p-4 dark:bg-slate-950' : ''}`}
    >
      {/* Search Bar */}
      {isSearchEnabled && (
        <div ref={searchWrapperRef} className="relative z-20">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim().length >= 2) setDropdownOpen(true);
                }}
                onFocus={() => {
                  if (searchResults.length > 0 || hasSearched) setDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void executePlaceSearch(searchQuery);
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-9 pl-9 text-xs sm:text-sm text-slate-900 focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setSearchError(null);
                    setHasSearched(false);
                    setDropdownOpen(false);
                  }}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="پاک کردن جستجو"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void executePlaceSearch(searchQuery)}
              disabled={searchLoading || searchQuery.trim().length < 2}
              className="rounded-xl bg-[#0B1F3A] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#142d52] disabled:opacity-50"
            >
              {searchLoading ? 'در حال جستجو...' : 'جستجو'}
            </button>

            {effectiveConfig.enableGeolocation && (
              <button
                type="button"
                onClick={handleLocateUser}
                disabled={locatingUser}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <LocateFixed className="h-4 w-4 text-[#C59B27]" />
                <span>{locatingUser ? 'مکان یابی...' : 'موقعیت من'}</span>
              </button>
            )}
          </div>

          {dropdownOpen && (searchResults.length > 0 || searchError || hasSearched) && (
            <div className="absolute right-0 left-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {searchError ? (
                <div className="p-3 text-xs text-rose-600 dark:text-rose-400">{searchError}</div>
              ) : searchResults.length === 0 ? (
                <div className="p-3 text-xs text-slate-500">مکانی با این عبارت یافت نشد.</div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((item, idx) => (
                    <li key={`${item.lat}-${item.lng}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectSearchItem(item)}
                        className="flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                            {item.title}
                          </div>
                          {item.address && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.address}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.city || item.state || item.provider}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Map Toolbar (Style, 3D, Labels, Tools) */}
      {!locked && !simpleMode && !minimalReadOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {styles.length > 0 && (
              <button
                type="button"
                onClick={() => setStylePanelOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Layers className="h-3.5 w-3.5 text-[#C59B27]" />
                <span>استایل نقشه</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLocal3dBuildings((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                local3dBuildings
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>ساختمان سه بعدی</span>
            </button>

            <button
              type="button"
              onClick={() => setLocalShowLabels((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                localShowLabels
                  ? 'border-slate-300 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-white'
                  : 'border-amber-400 bg-amber-50 text-amber-800'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>{localShowLabels ? 'برچسب ها فعال' : 'برچسب ها خاموش'}</span>
            </button>

            {canMeasure && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTool((t) => (t === 'measure_distance' ? 'none' : 'measure_distance'))
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                    activeTool === 'measure_distance'
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Ruler className="h-3.5 w-3.5" />
                  <span>فاصله سنج</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTool((t) => (t === 'measure_area' ? 'none' : 'measure_area'))
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                    activeTool === 'measure_area'
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Pentagon className="h-3.5 w-3.5" />
                  <span>مساحت سنج</span>
                </button>
              </>
            )}

            {canDrawPolygon && (
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) => (t === 'draw_polygon' ? 'none' : 'draw_polygon'))
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                  activeTool === 'draw_polygon'
                    ? 'border-[#C59B27] bg-[#C59B27] text-[#0B1F3A]'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                <span>ترسیم {polygonLabel}</span>
              </button>
            )}

            {canDrawFilterPolygon && (
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) =>
                    t === 'draw_filter_polygon' ? 'none' : 'draw_filter_polygon'
                  )
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                  activeTool === 'draw_filter_polygon'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                <span>فیلتر محدوده</span>
              </button>
            )}

            {allowSecondaryMarkers && effectivePicker && onSecondaryMarkersChange && (
              <button
                type="button"
                onClick={() =>
                  setActiveTool((t) =>
                    t === 'add_secondary_marker' ? 'none' : 'add_secondary_marker'
                  )
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                  activeTool === 'add_secondary_marker'
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>نقطه جانبی</span>
              </button>
            )}

            {canRoute && effectiveCoords && (
              <button
                type="button"
                onClick={handleRouteFromGps}
                disabled={routeLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200"
              >
                <Route className="h-3.5 w-3.5" />
                <span>{routeLoading ? 'مسیریابی...' : 'مسیریابی'}</span>
              </button>
            )}

            {showSearchInBoundsButton && currentBbox && onSearchInBounds && (
              <button
                type="button"
                onClick={() => onSearchInBounds(currentBbox)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-2.5 py-1.5 font-semibold text-white hover:bg-[#142d52]"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#C59B27]" />
                <span>جستجو در این محدوده</span>
              </button>
            )}
          </div>

          {effectivePicker && isLocationSelected && onClearLocation && (
            <button
              type="button"
              onClick={() => {
                setPreviewCoords(null);
                setLastReverseResult(null);
                setRouteResult(null);
                onClearLocation();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>حذف موقعیت</span>
            </button>
          )}
        </div>
      )}

      {/* Style selector drawer */}
      {stylePanelOpen && !locked && !simpleMode && !minimalReadOnly && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-extrabold text-[#0B1F3A] dark:text-white">
                انتخاب استایل ظاهری نقشه OpenFreeMap
              </span>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                تغییر استایل با یک کلیک و بدون بارگذاری مجدد صفحه (مختصات و محدوده ها حفظ می شوند)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localShowStreetNames}
                  onChange={(e) => setLocalShowStreetNames(e.target.checked)}
                />
                <span>نام معابر</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localShowPlaceNames}
                  onChange={(e) => setLocalShowPlaceNames(e.target.checked)}
                />
                <span>نام محله ها و شهرها</span>
              </label>
            </div>
          </div>
          {styleFallbackNotice && (
            <div className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{styleFallbackNotice}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
            {availableStyles.map((st) => {
              const isSelected = selectedStyleId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStyleFallbackNotice(null);
                    setSelectedStyleId(st.id);
                    onStyleChange?.(st.id);
                  }}
                  aria-pressed={isSelected}
                  className={`group flex flex-col gap-1.5 rounded-xl border p-1.5 text-right transition ${
                    isSelected
                      ? 'border-[#C59B27] bg-[#C59B27]/10 shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <MapStyleThumbnail
                    styleId={st.id}
                    name={st.name}
                    isActive={isSelected}
                    isDefault={Boolean(st.isDefault)}
                    supports3d={Boolean(st.capabilities?.supports3dBuildings)}
                    compact
                  />
                  <div className="px-0.5 pb-0.5">
                    <div
                      className={`truncate text-[11px] font-bold ${
                        isSelected
                          ? 'text-[#0B1F3A] dark:text-[#E2C265]'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {st.name.replace('OpenFreeMap ', '').replace(' (پیش فرض)', '')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Tool Helper Banner */}
      {activeTool !== 'none' && !locked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
          <div className="space-y-0.5">
            {activeTool === 'measure_distance' && (
              <span>
                حالت فاصله سنجی فعال است. نقاط مسیر را روی نقشه کلیک کنید — فاصله:{' '}
                <strong>{formatDistanceFa(distanceMeters)}</strong>
              </span>
            )}
            {activeTool === 'measure_area' && (
              <span>
                حالت مساحت سنجی فعال است. حداقل ۳ نقطه روی نقشه کلیک کنید — مساحت:{' '}
                <strong>{formatAreaFa(measureAreaSqm)}</strong>
              </span>
            )}
            {activeTool === 'draw_polygon' && (
              <span>
                برای ترسیم {polygonLabel} نقاط مرزی را روی نقشه کلیک کنید ({toPersianDigits(activePolygon.length)} نقطه)
              </span>
            )}
            {activeTool === 'draw_filter_polygon' && (
              <span>
                نقاط محدوده جستجو را روی نقشه کلیک کنید ({toPersianDigits((filterPolygon ?? []).length)} نقطه)
              </span>
            )}
            {activeTool === 'pick_route_origin' && (
              <span>برای مسیریابی، نقطه مبدا را روی نقشه کلیک کنید.</span>
            )}
            {activeTool === 'add_secondary_marker' && (
              <div className="flex flex-wrap items-center gap-2">
                <span>نام نشانگر جانبی:</span>
                <input
                  type="text"
                  value={secondaryTitleDraft}
                  onChange={(e) => setSecondaryTitleDraft(e.target.value)}
                  className="rounded border border-amber-300 bg-white px-2 py-0.5 text-xs text-slate-900"
                />
                <span>سپس روی نقشه کلیک کنید.</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(activeTool === 'measure_distance' || activeTool === 'measure_area') && (
              <>
                <button
                  type="button"
                  onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                  disabled={measurePoints.length === 0}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-40"
                >
                  <Undo2 className="h-3 w-3" />
                  <span>برگشت</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMeasurePoints([])}
                  className="rounded bg-white px-2 py-1 text-[11px] font-medium text-rose-600"
                >
                  پاک کردن
                </button>
              </>
            )}
            {activeTool === 'draw_polygon' && (
              <>
                <button
                  type="button"
                  onClick={() => commitBoundaryPolygon(activePolygon.slice(0, -1))}
                  disabled={activePolygon.length === 0}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-40"
                >
                  <Undo2 className="h-3 w-3" />
                  <span>برگشت</span>
                </button>
                <button
                  type="button"
                  onClick={() => commitBoundaryPolygon([])}
                  className="rounded bg-white px-2 py-1 text-[11px] font-medium text-rose-600"
                >
                  حذف چندضلعی
                </button>
              </>
            )}
            {activeTool === 'draw_filter_polygon' && onFilterPolygonChange && (
              <>
                <button
                  type="button"
                  onClick={() => onFilterPolygonChange((filterPolygon ?? []).slice(0, -1))}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                >
                  <Undo2 className="h-3 w-3" />
                  <span>برگشت</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFilterPolygonChange([])}
                  className="rounded bg-white px-2 py-1 text-[11px] font-medium text-rose-600"
                >
                  حذف محدوده
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setActiveTool('none')}
              className="rounded bg-amber-800 px-2 py-1 text-[11px] font-semibold text-white"
            >
              پایان
            </button>
          </div>
        </div>
      )}

      {/* Map Canvas / WebGL Fallback */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
        {!webglSupported ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 p-6 text-center text-xs text-slate-600 dark:text-slate-300">
            <AlertTriangle className="h-8 w-8 text-amber-500" />
            <p className="font-bold text-[#0B1F3A] dark:text-white">
              نمایش گرافیکی نقشه نیازمند پشتیبانی WebGL در مرورگر است
            </p>
            <p className="max-w-md text-slate-500 dark:text-slate-400">
              مختصات و ابزارهای متنی همچنان فعال هستند. {coordsString ? `مختصات فعلی: ${coordsString}` : displayAddressText}
            </p>
            {effectiveCoords && (
              <a
                href={buildOsmViewUrl(effectiveCoords.lat, effectiveCoords.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-[#0B1F3A] px-3.5 py-2 font-semibold text-white"
              >
                مشاهده موقعیت در OpenStreetMap
              </a>
            )}
          </div>
        ) : (
          <>
            <div
              ref={containerRef}
              className={`w-full ${
                locked ? 'touch-pan-y' : 'touch-none'
              } ${isFullscreen ? 'h-[70vh]' : mapHeightClass}`}
            />

            {/* Locked overlay badge */}
            {locked && (
              <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-[#0B1F3A]/90 px-3 py-1.5 text-[11px] font-semibold text-white shadow">
                <Lock className="h-3.5 w-3.5 text-[#C59B27]" />
                <span>نقشه قفل است (فقط خواندنی)</span>
              </div>
            )}

            {/* Approximate notice badge */}
            {approximateMode && isLocationSelected && (
              <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#0B1F3A] shadow dark:bg-slate-900/95 dark:text-white">
                <MapPin className="h-3.5 w-3.5 text-[#C59B27]" />
                <span>محدوده تقریبی محله (شعاع ۶۰۰ متر)</span>
              </div>
            )}

            {/* Map Controls */}
            {showControlsBar && !locked && (
              <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5">
                {true && (
                  <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow dark:border-slate-700 dark:bg-slate-900/95">
                    <button
                      type="button"
                      onClick={() => mapRef.current?.zoomIn()}
                      className="p-2 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      aria-label="بزرگنمایی"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => mapRef.current?.zoomOut()}
                      className="border-t border-slate-200 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      aria-label="کوچک نمایی"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                  </div>
                )}
                {effectiveConfig.showCompassControl && (
                  <button
                    type="button"
                    onClick={() => mapRef.current?.resetNorthPitch({ duration: 400 })}
                    className="rounded-xl border border-slate-200 bg-white/95 p-2 text-slate-700 shadow hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
                    title="بازنشانی جهت شمال"
                  >
                    <Compass className="h-4 w-4" />
                  </button>
                )}
                {effectiveConfig.showFullscreenControl && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    className="rounded-xl border border-slate-200 bg-white/95 p-2 text-slate-700 shadow hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
                    title="تمام صفحه"
                  >
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                )}
              </div>
            )}

            {/* Loading / Error overlay */}
            {(mapState === 'loading' || loadingLocation) && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-slate-900/20 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] shadow">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#C59B27]" />
                  <span>در حال بارگذاری نقشه OpenFreeMap...</span>
                </div>
              </div>
            )}

            {mapState === 'error' && mapError && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-white/95 p-4 text-center text-xs dark:bg-slate-950/95">
                <AlertTriangle className="h-6 w-6 text-rose-500" />
                <p className="font-semibold text-rose-700 dark:text-rose-400">{mapError}</p>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>تلاش مجدد</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Location Summary, Polygon Area, Routing & Structured Reverse Info */}
      {!simpleMode && !minimalReadOnly && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <div className="font-semibold text-[#0B1F3A] dark:text-white">
            {focusLabel ? `${focusLabel}: ` : ''}
            {displayAddressText}
          </div>
          {!approximateMode && coordsString && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                مختصات:{' '}
                <span dir="ltr" className="inline-block font-mono tabular-nums">
                  {coordsString}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyText(coordsString, 'coords')}
                className="inline-flex items-center gap-1 text-[#0B1F3A] hover:underline dark:text-[#C59B27]"
              >
                {copiedKey === 'coords' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>کپی مختصات</span>
              </button>
            </div>
          )}
          {activePolygon.length >= 3 && (
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              مساحت {polygonLabel}: {formatAreaFa(polygonAreaSqm)} | محیط: {formatDistanceFa(polygonPerimeterM)}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!approximateMode && effectivePicker && effectiveCoords && (
            <button
              type="button"
              onClick={() => {
                const latest = latestCoordsRef.current;
                if (latest) {
                  void triggerReverseLookup(latest.lat, latest.lng);
                }
              }}
              disabled={reverseLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reverseLoading ? 'animate-spin' : ''}`} />
              <span>تشخیص آدرس</span>
            </button>
          )}
          {effectiveCoords && (
            <a
              href={buildOsmViewUrl(effectiveCoords.lat, effectiveCoords.lng, approximateMode ? 14 : 16)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-[#C59B27]"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>مشاهده در OpenStreetMap</span>
            </a>
          )}
        </div>
      </div>
      )}

      {/* Routing Result / Honest Error */}
      {!simpleMode && !minimalReadOnly && (routeResult || routeError) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            routeError
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
              : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-100'
          }`}
        >
          {routeError ? (
            <span>{routeError}</span>
          ) : routeResult ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold">مسیر پیشنهادی خودرو:</span>
              <span>مسافت: {routeResult.distanceLabel || formatDistanceFa(routeResult.distanceMeters)}</span>
              <span>زمان تقریبی: {formatDurationFa(routeResult.durationSeconds)}</span>
              {effectiveCoords && routeOrigin && (
                <a
                  href={buildOsmDirectionsUrl(
                    effectiveCoords.lat,
                    effectiveCoords.lng,
                    routeOrigin.lat,
                    routeOrigin.lng
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold"
                >
                  باز کردن در مسیریاب OSM
                </a>
              )}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setRouteResult(null);
              setRouteError(null);
            }}
            className="text-[11px] font-semibold underline"
          >
            بستن
          </button>
        </div>
      )}

      {/* Reverse error */}
      {!minimalReadOnly && reverseError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
          {reverseError}
        </div>
      )}

      {/* Reverse Geocode Structured Details */}
      {!simpleMode && !minimalReadOnly && lastReverseResult && !approximateMode && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-bold text-[#0B1F3A] dark:text-white">
              جزئیات آدرس شناسایی شده ({lastReverseResult.provider})
            </span>
            {lastReverseResult.formattedAddress && (
              <button
                type="button"
                onClick={() => void handleCopyText(lastReverseResult.formattedAddress, 'address')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {copiedKey === 'address' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>کپی آدرس</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 text-[11px]">
            {[
              ['استان', lastReverseResult.state],
              ['شهرستان', lastReverseResult.county],
              ['شهر', lastReverseResult.city],
              ['منطقه شهرداری', lastReverseResult.municipalityZone],
              ['محله', lastReverseResult.neighbourhood],
              ['خیابان اصلی', lastReverseResult.mainStreet],
              ['معبر فرعی', lastReverseResult.secondaryStreet],
              ['کوچه', lastReverseResult.alley],
              ['پلاک', lastReverseResult.houseNumber],
              ['کد پستی', lastReverseResult.postalCode],
              ['نام مکان', lastReverseResult.placeName],
            ]
              .filter(([, val]) => Boolean(val && val.trim()))
              .map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/70"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{label}</span>
                    {label === 'کد پستی' && val && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(val, 'postal')}
                        className="inline-flex items-center gap-0.5 text-[#0B1F3A] hover:underline dark:text-[#C59B27]"
                      >
                        {copiedKey === 'postal' ? (
                          <Check className="h-2.5 w-2.5" />
                        ) : (
                          <Copy className="h-2.5 w-2.5" />
                        )}
                        <span>کپی</span>
                      </button>
                    )}
                  </div>
                  <div
                    dir={label === 'کد پستی' ? 'ltr' : undefined}
                    className={`font-semibold text-slate-800 dark:text-slate-100 ${
                      label === 'کد پستی' ? 'text-right font-mono tabular-nums' : ''
                    }`}
                  >
                    {val}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Admin Forward Geocoding + Service Status */}
      {!simpleMode && !minimalReadOnly && showAdminTools && (
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#0B1F3A] dark:text-white">
              تبدیل آدرس متنی به مختصات و اشتراک گذاری
            </span>
            <div className="flex items-center gap-2">
              {effectiveCoords && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      buildOsmViewUrl(effectiveCoords.lat, effectiveCoords.lng, 16),
                      'share'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  {copiedKey === 'share' ? <Check className="h-3 w-3" /> : <Share2 className="h-3 w-3" />}
                  <span>کپی لینک نقشه</span>
                </button>
              )}
              {serviceStatus && (
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    serviceStatus.styleReachable
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {serviceStatus.activeStyleName}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={geocodeAddressInput}
              onChange={(e) => setGeocodeAddressInput(e.target.value)}
              placeholder="مثال: تبریز، ولیعصر، خیابان همافر غربی..."
              className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void handleForwardGeocode()}
              disabled={geocodeLoading}
              className="rounded-xl bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142d52] disabled:opacity-50"
            >
              {geocodeLoading ? 'در حال تبدیل...' : 'یافتن مختصات'}
            </button>
          </div>

          {geocodeError && <p className="text-[11px] text-rose-600">{geocodeError}</p>}
          {geocodeResults.length > 0 && (
            <div className="space-y-1">
              {geocodeResults.map((g, i) => (
                <button
                  key={`${g.lat}-${g.lng}-${i}`}
                  type="button"
                  onClick={() => {
                    mapRef.current?.easeTo({ center: [g.lng, g.lat], zoom: 16, duration: 500 });
                    commitPickedCoordinates(g.lat, g.lng);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-right hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    {g.address || `${g.city} ${g.neighbourhood}`}
                  </span>
                  <span dir="ltr" className="text-[11px] text-slate-500">
                    {g.lat.toFixed(5)}, {g.lng.toFixed(5)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
