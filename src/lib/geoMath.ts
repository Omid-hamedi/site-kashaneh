export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

const EARTH_RADIUS_M = 6371008.8;

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  const nLat = typeof lat === 'number' ? lat : Number(lat);
  const nLng = typeof lng === 'number' ? lng : Number(lng);
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  );
}

export function normalizeLatLng(lat: number, lng: number, precision = 6): LatLngPoint {
  const factor = 10 ** precision;
  return {
    lat: Math.round(lat * factor) / factor,
    lng: Math.round(lng * factor) / factor,
  };
}

export function coarsenLatLng(lat: number, lng: number): LatLngPoint {
  return {
    lat: Number(lat.toFixed(2)),
    lng: Number(lng.toFixed(2)),
  };
}

export function sanitizePolygonPoints(raw: unknown): LatLngPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: LatLngPoint[] = [];
  for (const pt of raw) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const a = Number(pt[0]);
      const b = Number(pt[1]);
      if (isValidLatLng(a, b)) {
        out.push(normalizeLatLng(a, b));
      }
      continue;
    }
    if (pt && typeof pt === 'object') {
      const obj = pt as Record<string, unknown>;
      const a = Number(obj.lat ?? obj.latitude);
      const b = Number(obj.lng ?? obj.lon ?? obj.longitude);
      if (isValidLatLng(a, b)) {
        out.push(normalizeLatLng(a, b));
      }
    }
  }
  return out.slice(0, 200);
}

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function polylineLengthMeters(points: LatLngPoint[]): number {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

export function polygonAreaSquareMeters(points: LatLngPoint[]): number {
  if (!Array.isArray(points) || points.length < 3) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    area +=
      toRad(p2.lng - p1.lng) *
      (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  return Math.abs((area * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function polygonCentroid(points: LatLngPoint[]): LatLngPoint | null {
  if (!Array.isArray(points) || points.length === 0) return null;
  let sumLat = 0;
  let sumLng = 0;
  for (const pt of points) {
    sumLat += pt.lat;
    sumLng += pt.lng;
  }
  return normalizeLatLng(sumLat / points.length, sumLng / points.length);
}

export function isPointInPolygon(point: LatLngPoint, polygon: LatLngPoint[]): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInBbox(point: LatLngPoint, bbox: BoundingBox): boolean {
  return (
    point.lat >= bbox.south &&
    point.lat <= bbox.north &&
    point.lng >= bbox.west &&
    point.lng <= bbox.east
  );
}

export function createCircleGeoJsonPolygon(
  centerLat: number,
  centerLng: number,
  radiusMeters: number,
  steps = 48,
): [number, number][] {
  const coords: [number, number][] = [];
  const latRad = (centerLat * Math.PI) / 180;
  const dLat = (radiusMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng =
    (radiusMeters / (EARTH_RADIUS_M * Math.max(0.01, Math.cos(latRad)))) *
    (180 / Math.PI);
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    coords.push([
      centerLng + dLng * Math.cos(angle),
      centerLat + dLat * Math.sin(angle),
    ]);
  }
  return coords;
}

export function formatDistanceFa(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '۰ متر';
  if (meters >= 1000) {
    return `${(meters / 1000).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} کیلومتر`;
  }
  return `${Math.round(meters).toLocaleString('fa-IR')} متر`;
}

export function formatDurationFa(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'کمتر از ۱ دقیقه';
  const totalMin = Math.round(seconds / 60);
  if (totalMin < 60) {
    return `${Math.max(1, totalMin).toLocaleString('fa-IR')} دقیقه`;
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0
    ? `${h.toLocaleString('fa-IR')} ساعت و ${m.toLocaleString('fa-IR')} دقیقه`
    : `${h.toLocaleString('fa-IR')} ساعت`;
}

export function formatAreaFa(sqMeters: number): string {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return '۰ متر مربع';
  if (sqMeters >= 10_000) {
    return `${(sqMeters / 10_000).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} هکتار (${Math.round(sqMeters).toLocaleString('fa-IR')} متر مربع)`;
  }
  return `${Math.round(sqMeters).toLocaleString('fa-IR')} متر مربع`;
}

export function buildOsmViewUrl(lat: number, lng: number, zoom = 15): string {
  const safeLat = Number(lat).toFixed(6);
  const safeLng = Number(lng).toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${safeLat}&mlon=${safeLng}#map=${Math.round(zoom)}/${safeLat}/${safeLng}`;
}

export function buildOsmDirectionsUrl(
  toLat: number,
  toLng: number,
  fromLat?: number | null,
  fromLng?: number | null,
): string {
  const dest = `${Number(toLat).toFixed(6)},${Number(toLng).toFixed(6)}`;
  if (
    typeof fromLat === 'number' &&
    typeof fromLng === 'number' &&
    isValidLatLng(fromLat, fromLng)
  ) {
    const src = `${Number(fromLat).toFixed(6)},${Number(fromLng).toFixed(6)}`;
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(`${src};${dest}`)}`;
  }
  return `https://www.openstreetmap.org/directions?route=%3B${encodeURIComponent(dest)}`;
}

const PERSIAN_DIGITS_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toAsciiDigits(raw: string): string {
  return String(raw || '').replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_DIGITS_MAP[ch] ?? ch);
}

export function formatCoordinatesPair(
  lat: number | null | undefined,
  lng: number | null | undefined,
  precision = 6
): string {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return '';
  }
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

export function parseCoordinatesInput(raw: string): LatLngPoint | null {
  const normalized = toAsciiDigits(raw)
    .replace(/،/g, ',')
    .replace(/;/g, ',')
    .trim();
  if (!normalized) return null;
  const parts = normalized
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!isValidLatLng(lat, lng)) return null;
  return normalizeLatLng(lat, lng, 6);
}

/**
 * Normalizes Persian addresses for clipboard copy so numbers next to colons,
 * hyphens, slashes, and punctuation keep exact visual reading order without ZWNJ.
 */
export function normalizeAddressForCopy(text: string): string {
  const cleaned = String(text || '')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  // Isolate numeric tokens containing punctuation (: - / .) with LTR isolate marks
  // so numbers do not jump around in RTL/LTR clipboard viewers.
  const isolated = cleaned.replace(
    /([0-9۰-۹٠-٩]+(?:[:./-][0-9۰-۹٠-٩]+)+)/g,
    '\u2066$1\u2069'
  );
  // Ensure colon followed by space + number stays cleanly ordered
  return isolated
    .replace(/\s*:\s*/g, ': ')
    .replace(/\s*،\s*/g, '، ')
    .trim();
}

export function sanitizePostalCode(raw: string | null | undefined): string {
  const ascii = toAsciiDigits(String(raw ?? '')).replace(/\D/g, '');
  return ascii.length >= 5 && ascii.length <= 12 ? ascii : '';
}

