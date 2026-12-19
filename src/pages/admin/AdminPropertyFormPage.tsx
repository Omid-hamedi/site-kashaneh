import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Home,
  ImagePlus,
  Lock,
  MapPin,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
  Video,
  Wallet,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import {
  PropertySeoEditorCard,
  type PropertySeoFormValues,
} from '../../components/admin/PropertySeoEditorCard';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { LocationCascadeFields } from '../../components/property/LocationCascadeFields';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { FormattedPriceInput, Input, Select, Textarea } from '../../components/ui/FormControls';
import { JalaliDatePicker } from '../../components/ui/JalaliDatePicker';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ALL_DEAL_TYPES,
  DOCUMENT_TYPE_OPTIONS,
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  categoryHasBedrooms,
  categoryHasFloor,
  categoryHasTotalFloors,
  categoryHasYearBuilt,
  categoryIsVillaGarden,
  facilityOptionsForCategory,
  formatNumberFa,
  formatPropertyCodeSample,
  formatToman,
  prefixFromCategory,
} from '../../lib/formatters';
import {
  coarsenLatLng,
  createCircleGeoJsonPolygon,
  formatCoordinatesPair,
  parseCoordinatesInput,
} from '../../lib/geoMath';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { ApiRequestError } from '../../services/httpClient';
import { kashanehApi } from '../../services/kashanehApi';
import { GENERATED_IMAGES } from '../../services/seedData';
import type {
  CustomerAdRequest,
  DealType,
  GeoDivisionItem,
  GeoReverseResult,
  LatLngPoint,
  PropertyCategorySlug,
  PropertyImage,
  PropertyStatus,
  PropertyTypePrefixConfig,
} from '../../types/kashaneh';

const PRESET_GALLERY_CHOICES = [
  { label: 'آپارتمان مدرن', url: GENERATED_IMAGES.apartment },
  { label: 'پنت هاوس و تراس', url: GENERATED_IMAGES.hero },
  { label: 'باغ و ویلا', url: GENERATED_IMAGES.villa },
  { label: 'مغازه و واحد تجاری', url: GENERATED_IMAGES.commercial },
  { label: 'فضای داخلی', url: GENERATED_IMAGES.interior },
  { label: 'فضای دفتر', url: GENERATED_IMAGES.studio },
];

const FIELD_ORDER = [
  'code',
  'category',
  'dealType',
  'status',
  'deletionCountdownDays',
  'title',
  'province',
  'city',
  'district',
  'publicLocationLabel',
  'lat',
  'lng',
  'price',
  'pricePerMeter',
  'deposit',
  'monthlyRent',
  'area',
  'landArea',
  'documentType',
  'hasVilla',
  'totalFloors',
  'bedrooms',
  'bathrooms',
  'yearBuilt',
  'waterChannelsCount',
  'description',
  'images',
  'ownerPhone',
  'seoTitle',
  'slug',
  'seoDescription',
  'ogTitle',
  'ogImageUrl',
  'ogDescription',
  'canonicalUrl',
];

const SEO_FIELD_KEYS = new Set([
  'seoTitle',
  'slug',
  'seoDescription',
  'ogTitle',
  'ogImageUrl',
  'ogDescription',
  'canonicalUrl',
  'schemaType',
  'noIndex',
]);

const FIELD_LABELS: Record<string, string> = {
  code: 'کد اختصاصی ملک',
  category: 'نوع ملک',
  dealType: 'نوع معامله',
  status: 'وضعیت فایل',
  deletionCountdownDays: 'شمارش معکوس حذف',
  title: 'عنوان عمومی ملک',
  province: 'استان',
  city: 'شهر',
  district: 'محله',
  publicLocationLabel: 'محدوده عمومی',
  lat: 'عرض جغرافیایی',
  lng: 'طول جغرافیایی',
  price: 'قیمت کل',
  pricePerMeter: 'قیمت هر متر مربع',
  deposit: 'ودیعه / رهن',
  monthlyRent: 'اجاره ماهیانه',
  area: 'متراژ بنا',
  landArea: 'متراژ زمین',
  documentType: 'نوع سند',
  hasVilla: 'وضعیت ویلا',
  totalFloors: 'تعداد طبقات',
  bedrooms: 'تعداد خواب',
  bathrooms: 'تعداد سرویس بهداشتی',
  yearBuilt: 'سال ساخت',
  waterChannelsCount: 'تعداد راه آب',
  description: 'توضیحات عمومی ملک',
  images: 'تصاویر ملک',
  ownerPhone: 'شماره تماس مالک',
  seoTitle: 'عنوان سئو',
  slug: 'نامک (Slug)',
  seoDescription: 'توضیحات متا سئو',
  ogTitle: 'عنوان شبکه اجتماعی',
  ogImageUrl: 'تصویر اشتراک گذاری',
  ogDescription: 'توضیحات شبکه اجتماعی',
  canonicalUrl: 'آدرس کانونیکال',
};

const BACKEND_FIELD_MAP: Record<string, string> = {
  code: 'code',
  title: 'title',
  category: 'category',
  deal_type: 'dealType',
  dealType: 'dealType',
  status: 'status',
  deletion_countdown_days: 'deletionCountdownDays',
  deletionCountdownDays: 'deletionCountdownDays',
  province: 'province',
  city: 'city',
  district: 'district',
  public_location_label: 'publicLocationLabel',
  publicLocationLabel: 'publicLocationLabel',
  latitude: 'lat',
  lat: 'lat',
  longitude: 'lng',
  lng: 'lng',
  price: 'price',
  price_per_meter: 'pricePerMeter',
  pricePerMeter: 'pricePerMeter',
  deposit: 'deposit',
  monthly_rent: 'monthlyRent',
  monthlyRent: 'monthlyRent',
  area: 'area',
  land_area: 'landArea',
  landArea: 'landArea',
  document_type: 'documentType',
  documentType: 'documentType',
  has_villa: 'hasVilla',
  hasVilla: 'hasVilla',
  total_floors: 'totalFloors',
  totalFloors: 'totalFloors',
  bedrooms: 'bedrooms',
  bathrooms: 'bathrooms',
  year_built: 'yearBuilt',
  yearBuilt: 'yearBuilt',
  water_channels_count: 'waterChannelsCount',
  waterChannelsCount: 'waterChannelsCount',
  description: 'description',
  images: 'images',
  owner_phone: 'ownerPhone',
  ownerPhone: 'ownerPhone',
  slug: 'slug',
  seo_title: 'seoTitle',
  seoTitle: 'seoTitle',
  seo_description: 'seoDescription',
  seoDescription: 'seoDescription',
  og_title: 'ogTitle',
  ogTitle: 'ogTitle',
  og_image_url: 'ogImageUrl',
  ogImageUrl: 'ogImageUrl',
  og_description: 'ogDescription',
  ogDescription: 'ogDescription',
  canonical_url: 'canonicalUrl',
  canonicalUrl: 'canonicalUrl',
};

export function AdminPropertyFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const fromRequest = (location.state as { fromRequest?: CustomerAdRequest } | null)?.fromRequest;

  const { user } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [propertyVersion, setPropertyVersion] = useState<number | undefined>(undefined);
  const [prefixConfigs, setPrefixConfigs] = useState<PropertyTypePrefixConfig[]>([]);
  const [generatingCode, setGeneratingCode] = useState(false);

  const [category, setCategory] = useState<PropertyCategorySlug>(
    fromRequest?.category ?? 'apartment'
  );
  const [code, setCode] = useState(
    `${prefixFromCategory(fromRequest?.category ?? 'apartment')}-${Math.floor(1055 + Math.random() * 800)}`
  );
  const [title, setTitle] = useState(
    fromRequest
      ? `${ORDERED_CATEGORIES.find((c) => c.slug === fromRequest.category)?.label ?? 'ملک'} ${
          fromRequest.area ? `${fromRequest.area} متری` : ''
        } در ${fromRequest.district || fromRequest.city}`.trim()
      : ''
  );
  const [dealType, setDealType] = useState<DealType>(fromRequest?.dealType ?? 'sale');
  const [status, setStatus] = useState<PropertyStatus>('active');
  const [deletionCountdownDays, setDeletionCountdownDays] = useState('7');
  const [province, setProvince] = useState(fromRequest?.province ?? 'آذربایجان شرقی');
  const [city, setCity] = useState(fromRequest?.city ?? 'تبریز');
  const [district, setDistrict] = useState(fromRequest?.district ?? '');
  const [publicLocationLabel, setPublicLocationLabel] = useState(
    fromRequest?.district ? `محدوده ${fromRequest.district}، ${fromRequest.city}` : ''
  );
  const [locationSelected, setLocationSelected] = useState<boolean>(
    Boolean(fromRequest?.coordinates)
  );
  const [locationSaving, setLocationSaving] = useState(false);
  const [lat, setLat] = useState(
    fromRequest?.coordinates ? String(fromRequest.coordinates.lat) : '38.0792'
  );
  const [lng, setLng] = useState(
    fromRequest?.coordinates ? String(fromRequest.coordinates.lng) : '46.2887'
  );
  const [boundaryPolygon, setBoundaryPolygon] = useState<LatLngPoint[]>([]);
  const [publicLat, setPublicLat] = useState<number | null>(
    fromRequest?.coordinates ? coarsenLatLng(fromRequest.coordinates.lat, fromRequest.coordinates.lng).lat : null
  );
  const [publicLng, setPublicLng] = useState<number | null>(
    fromRequest?.coordinates ? coarsenLatLng(fromRequest.coordinates.lat, fromRequest.coordinates.lng).lng : null
  );
  const [publicZoneRadiusMeters, setPublicZoneRadiusMeters] = useState<number>(600);
  const [publicZonePolygon, setPublicZonePolygon] = useState<LatLngPoint[]>(() => {
    if (!fromRequest?.coordinates) return [];
    const c = coarsenLatLng(fromRequest.coordinates.lat, fromRequest.coordinates.lng);
    return createCircleGeoJsonPolygon(c.lat, c.lng, 600, 24).map(([lngVal, latVal]) => ({
      lat: Number(latVal.toFixed(5)),
      lng: Number(lngVal.toFixed(5)),
    }));
  });
  const [publicZoneCustomized, setPublicZoneCustomized] = useState<boolean>(false);
  const [pendingPublicSyncCoords, setPendingPublicSyncCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [area, setArea] = useState(fromRequest?.area ? String(fromRequest.area) : '140');
  const [landArea, setLandArea] = useState('');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('1');
  const [floor, setFloor] = useState('2');
  const [totalFloors, setTotalFloors] = useState('5');
  const [yearBuilt, setYearBuilt] = useState(
    fromRequest?.yearBuilt ? String(fromRequest.yearBuilt) : '1402'
  );
  const [direction, setDirection] = useState('جنوبی');
  const [documentType, setDocumentType] = useState(fromRequest?.documentType ?? 'تک برگ');
  const [habitable, setHabitable] = useState(true);
  const [carAccessibleAlley, setCarAccessibleAlley] = useState(true);
  const [hasVilla, setHasVilla] = useState(true);
  const [fruitGarden, setFruitGarden] = useState(false);
  const [plantableLand, setPlantableLand] = useState(false);
  const [waterChannelsCount, setWaterChannelsCount] = useState('');
  const [utilitiesText, setUtilitiesText] = useState('آب، برق، گاز');
  const [equipmentText, setEquipmentText] = useState('');

  const [price, setPrice] = useState(
    fromRequest?.proposedPrice ? String(fromRequest.proposedPrice) : '0'
  );
  const [pricePerMeter, setPricePerMeter] = useState(() => {
    if (fromRequest?.proposedPricePerMeter && fromRequest.proposedPricePerMeter > 0) {
      return String(fromRequest.proposedPricePerMeter);
    }
    if (fromRequest?.proposedPrice && fromRequest?.area && fromRequest.area > 0) {
      return String(Math.round(fromRequest.proposedPrice / fromRequest.area));
    }
    return '';
  });
  const [deposit, setDeposit] = useState(
    fromRequest?.deposit ? String(fromRequest.deposit) : '0'
  );
  const [monthlyRent, setMonthlyRent] = useState(
    fromRequest?.monthlyRent ? String(fromRequest.monthlyRent) : '0'
  );
  const [description, setDescription] = useState(fromRequest?.additionalDescription ?? '');
  const [featuresText, setFeaturesText] = useState(
    fromRequest?.features.length ? fromRequest.features.join('، ') : 'پارکینگ، آسانسور، انباری'
  );
  const [isFeatured, setIsFeatured] = useState(false);
  const [assigneeName, setAssigneeName] = useState(user?.fullName ?? 'دفتر املاک کاشانه');
  const [registrationDate, setRegistrationDate] = useState(() =>
    isEditing ? '' : new Date().toISOString().slice(0, 10)
  );
  const [iranProvinces, setIranProvinces] = useState<GeoDivisionItem[]>([
    { id: '3', name: 'آذربایجان شرقی' },
  ]);
  const [iranCities, setIranCities] = useState<GeoDivisionItem[]>([
    { id: '301', name: 'تبریز', parentId: '3' },
  ]);
  const [loadingCities, setLoadingCities] = useState(false);

  const [images, setImages] = useState<PropertyImage[]>(
    fromRequest?.images.length
      ? fromRequest.images.map((im, idx) => ({
          id: im.id,
          url: im.previewUrl,
          alt: im.name,
          isPrimary: idx === 0,
          order: idx + 1,
        }))
      : [
          {
            id: `img-${Date.now()}`,
            url: GENERATED_IMAGES.apartment,
            alt: 'تصویر اصلی ملک',
            isPrimary: true,
            order: 1,
          },
        ]
  );
  const [presetUrl, setPresetUrl] = useState(GENERATED_IMAGES.interior);
  const [customUrl, setCustomUrl] = useState('');
  const [customAlt, setCustomAlt] = useState('');
  const [videoUrl, setVideoUrl] = useState(fromRequest?.video?.previewUrl ?? '');
  const [videoTitle, setVideoTitle] = useState(fromRequest?.video?.name ?? '');
  const [imageUploadProgress, setImageUploadProgress] = useState<number | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number | null>(null);
  const [replacingImageId, setReplacingImageId] = useState<string | null>(null);

  // Confidential section
  const [ownerName, setOwnerName] = useState(fromRequest?.requesterName ?? '');
  const [ownerPhone, setOwnerPhone] = useState(fromRequest?.requesterPhone ?? '');
  const [exactAddress, setExactAddress] = useState(fromRequest?.exactAddress ?? '');
  const [pendingSuggestedAddress, setPendingSuggestedAddress] = useState<string | null>(null);
  const [geoMetadata, setGeoMetadata] = useState<GeoReverseResult | undefined>(undefined);
  const lastAutoAddressRef = useRef<string>('');
  const manualProvinceRef = useRef<boolean>(false);
  const manualCityRef = useRef<boolean>(false);
  const manualDistrictRef = useRef<boolean>(false);
  const publicZoneCustomizedRef = useRef<boolean>(false);
  publicZoneCustomizedRef.current = publicZoneCustomized;

  const generateAutoPublicZone = (
    exactLat: number,
    exactLng: number,
    radiusMeters = publicZoneRadiusMeters
  ) => {
    const approx = coarsenLatLng(exactLat, exactLng);
    const ring = createCircleGeoJsonPolygon(approx.lat, approx.lng, radiusMeters, 24).map(
      ([lngVal, latVal]) => ({
        lat: Number(latVal.toFixed(5)),
        lng: Number(lngVal.toFixed(5)),
      })
    );
    setPublicLat(approx.lat);
    setPublicLng(approx.lng);
    setPublicZonePolygon(ring);
    setPendingPublicSyncCoords(null);
  };

  const syncPublicZoneFromConfidential = (exactLat: number, exactLng: number) => {
    if (!publicZoneCustomizedRef.current) {
      generateAutoPublicZone(exactLat, exactLng, publicZoneRadiusMeters);
    } else {
      setPendingPublicSyncCoords(coarsenLatLng(exactLat, exactLng));
    }
  };
  const [internalNotes, setInternalNotes] = useState(
    fromRequest ? `ایجاد شده از درخواست مشتری ${fromRequest.trackingCode}` : ''
  );

  // Per-property SEO section (collapsible)
  const [seoCardOpen, setSeoCardOpen] = useState(false);
  const [seoValues, setSeoValues] = useState<PropertySeoFormValues>({
    slug: '',
    seoTitle: '',
    seoDescription: '',
    seoKeywords: [],
    ogTitle: '',
    ogDescription: '',
    ogImageUrl: '',
    canonicalUrl: '',
    schemaType: 'RealEstateListing',
    noIndex: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearFieldError = (fieldKey: string) => {
    setErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const copy = { ...prev };
      delete copy[fieldKey];
      return copy;
    });
  };

  const scrollToField = (fieldKey: string) => {
    if (SEO_FIELD_KEYS.has(fieldKey)) {
      setSeoCardOpen(true);
    }
    window.setTimeout(() => {
      const container = document.querySelector<HTMLElement>(`[data-field="${fieldKey}"]`);
      if (!container) return;
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => {
        const focusable = container.querySelector<HTMLElement>(
          'input:not([type="hidden"]), select, textarea, button, [tabindex]'
        );
        if (focusable && typeof focusable.focus === 'function') {
          focusable.focus({ preventScroll: true });
        }
      }, 180);
    }, 60);
  };

  const scrollToFirstError = (fieldErrors: Record<string, string>) => {
    const keys = Object.keys(fieldErrors);
    if (keys.length === 0) return;
    const orderedFirst = FIELD_ORDER.find((k) => Boolean(fieldErrors[k])) || keys[0];
    scrollToField(orderedFirst);
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [propResult, locResult] = await Promise.allSettled([
          kashanehApi.getAdminPropertyById(id).catch(() => kashanehApi.getPropertyById(id)),
          kashanehApi.getAdminPropertyLocation(id),
        ]);
        if (propResult.status !== 'fulfilled') {
          throw propResult.reason;
        }
        const prop = propResult.value;
        if (!active) return;
        setCode(prop.code);
        setPropertyVersion(prop.version);
        setTitle(prop.title);
        setDealType(prop.dealType);
        setCategory(prop.category);
        setStatus(prop.status);
        setDeletionCountdownDays(String(prop.deletionCountdownDays ?? 7));
        setProvince(prop.province ?? 'آذربایجان شرقی');
        setCity(prop.city);
        setDistrict(prop.district);
        manualProvinceRef.current = false;
        manualCityRef.current = false;
        manualDistrictRef.current = false;
        setPublicLocationLabel(prop.publicLocationLabel);

        const adminLoc = locResult.status === 'fulfilled' ? locResult.value : null;
        if (
          adminLoc &&
          adminLoc.locationSelected &&
          typeof adminLoc.latitude === 'number' &&
          typeof adminLoc.longitude === 'number'
        ) {
          setLocationSelected(true);
          setLat(String(adminLoc.latitude));
          setLng(String(adminLoc.longitude));
        } else if (adminLoc && adminLoc.updatedAt) {
          setLocationSelected(false);
          setLat('38.0792');
          setLng('46.2887');
        } else if (prop.locationSelected !== false && prop.coordinates) {
          setLocationSelected(true);
          setLat(String(prop.coordinates.lat));
          setLng(String(prop.coordinates.lng));
        } else {
          setLocationSelected(false);
          setLat('38.0792');
          setLng('46.2887');
        }
        setBoundaryPolygon(Array.isArray(prop.boundaryPolygon) ? prop.boundaryPolygon : []);
        const loadedPubLat =
          typeof adminLoc?.publicLatitude === 'number'
            ? adminLoc.publicLatitude
            : typeof prop.publicLatitude === 'number'
              ? prop.publicLatitude
              : null;
        const loadedPubLng =
          typeof adminLoc?.publicLongitude === 'number'
            ? adminLoc.publicLongitude
            : typeof prop.publicLongitude === 'number'
              ? prop.publicLongitude
              : null;
        const loadedRadius =
          typeof prop.publicZoneRadiusMeters === 'number' && prop.publicZoneRadiusMeters >= 150
            ? Math.min(5000, Math.round(prop.publicZoneRadiusMeters))
            : 600;
        setPublicLat(loadedPubLat);
        setPublicLng(loadedPubLng);
        setPublicZoneRadiusMeters(loadedRadius);
        if (Array.isArray(prop.publicZonePolygon) && prop.publicZonePolygon.length >= 3) {
          setPublicZonePolygon(prop.publicZonePolygon);
          setPublicZoneCustomized(true);
        } else if (loadedPubLat !== null && loadedPubLng !== null) {
          const ring = createCircleGeoJsonPolygon(loadedPubLat, loadedPubLng, loadedRadius, 24).map(
            ([lngVal, latVal]) => ({
              lat: Number(latVal.toFixed(5)),
              lng: Number(lngVal.toFixed(5)),
            })
          );
          setPublicZonePolygon(ring);
          setPublicZoneCustomized(false);
        } else {
          setPublicZonePolygon([]);
          setPublicZoneCustomized(false);
        }
        setPendingPublicSyncCoords(null);

        setArea(prop.area ? String(prop.area) : '');
        setLandArea(prop.landArea ? String(prop.landArea) : '');
        setBedrooms(typeof prop.bedrooms === 'number' ? String(prop.bedrooms) : '');
        setBathrooms(typeof prop.bathrooms === 'number' ? String(prop.bathrooms) : '');
        setFloor(typeof prop.floor === 'number' ? String(prop.floor) : '');
        setTotalFloors(typeof prop.totalFloors === 'number' ? String(prop.totalFloors) : '');
        setYearBuilt(prop.yearBuilt ? String(prop.yearBuilt) : '');
        setDirection(prop.direction ?? '');
        setDocumentType(prop.documentType ?? '');
        setHabitable(prop.habitable ?? true);
        setCarAccessibleAlley(prop.carAccessibleAlley ?? true);
        const inferredHasVilla =
          typeof prop.hasVilla === 'boolean'
            ? prop.hasVilla
            : prop.category === 'villa_garden'
            ? Boolean(
                (typeof prop.bedrooms === 'number' && prop.bedrooms > 0) ||
                  (typeof prop.bathrooms === 'number' && prop.bathrooms > 0) ||
                  (typeof prop.totalFloors === 'number' && prop.totalFloors > 0) ||
                  (typeof prop.yearBuilt === 'number' && prop.yearBuilt > 0) ||
                  (typeof prop.area === 'number' && prop.area > 0)
              ) || !(prop.fruitGarden === true || prop.plantableLand === true)
            : true;
        setHasVilla(inferredHasVilla);
        setFruitGarden(Boolean(prop.fruitGarden));
        setPlantableLand(Boolean(prop.plantableLand));
        setWaterChannelsCount(
          typeof prop.waterChannelsCount === 'number' ? String(prop.waterChannelsCount) : ''
        );
        setUtilitiesText((prop.utilities ?? []).join('، '));
        setEquipmentText((prop.equipment ?? []).join('، '));
        setPrice(String(prop.price));
        const loadedSize = prop.area ?? prop.landArea ?? 0;
        setPricePerMeter(
          prop.pricePerMeter && prop.pricePerMeter > 0
            ? String(prop.pricePerMeter)
            : loadedSize > 0 && prop.price > 0
            ? String(Math.round(prop.price / loadedSize))
            : ''
        );
        setDeposit(String(prop.deposit));
        setMonthlyRent(String(prop.monthlyRent));
        setDescription(prop.description);
        setFeaturesText(prop.features.join('، '));
        setImages(prop.images);
        setVideoUrl(prop.videoUrl ?? '');
        setVideoTitle(prop.videoTitle ?? '');
        setIsFeatured(prop.isFeatured);
        setAssigneeName(prop.assigneeName ?? prop.advisor.name);
        const loadedRegDate =
          prop.registrationDate ||
          prop.expiresAt ||
          (prop.createdAt ? prop.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
        setRegistrationDate(loadedRegDate.slice(0, 10));
        setOwnerName(prop.confidential.ownerName);
        setOwnerPhone(prop.confidential.ownerPhone);
        setExactAddress(prop.confidential.exactAddress);
        const loadedMeta = prop.confidential.geoMetadata as GeoReverseResult | undefined;
        setGeoMetadata(loadedMeta);
        if (
          loadedMeta?.formattedAddress &&
          loadedMeta.formattedAddress.trim() === prop.confidential.exactAddress.trim()
        ) {
          lastAutoAddressRef.current = loadedMeta.formattedAddress.trim();
        } else {
          lastAutoAddressRef.current = '';
        }
        setInternalNotes(prop.confidential.internalNotes);
        setSeoValues({
          slug: prop.slug ?? '',
          seoTitle: prop.seoTitle ?? '',
          seoDescription: prop.seoDescription ?? '',
          seoKeywords: prop.seoKeywords ?? [],
          ogTitle: prop.ogTitle ?? '',
          ogDescription: prop.ogDescription ?? '',
          ogImageUrl: prop.ogImageUrl ?? '',
          canonicalUrl: prop.canonicalUrl ?? '',
          schemaType: prop.schemaType ?? 'RealEstateListing',
          noIndex: Boolean(prop.noIndex),
        });
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'ملک یافت نشد.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let mounted = true;
    const loadCodingRules = async () => {
      try {
        const cfgs = await kashanehApi.listPrefixConfigs();
        if (!mounted) return;
        setPrefixConfigs(cfgs);
        if (!isEditing) {
          const matched =
            cfgs.find((c) => String(c.category) === String(category) && c.isActive) ||
            cfgs.find((c) => String(c.category) === String(category));
          try {
            const preview = await kashanehApi.getNextPropertyCodePreview({
              category: String(category),
              prefix: matched?.prefix,
            });
            if (mounted && preview.code) {
              setCode(preview.code);
            }
          } catch {
            if (mounted && matched) {
              setCode(
                matched.sampleCode ||
                  formatPropertyCodeSample({
                    prefix: matched.prefix,
                    sequenceNumber: matched.nextSequence,
                    digitsCount: matched.digitsCount,
                    separator: matched.separator,
                    pattern: matched.pattern,
                    suffix: matched.suffix,
                    includeYear: matched.includeYear,
                    categorySlug: String(matched.category),
                  })
              );
            }
          }
        }
      } catch {
        // Keep default fallback prefix formatting
      }
    };
    void loadCodingRules();
    return () => {
      mounted = false;
    };
  }, [isEditing]);

  useEffect(() => {
    let active = true;
    kashanehApi
      .listIranProvinces()
      .then((list) => {
        if (active && list.length > 0) setIranProvinces(list);
      })
      .catch(() => {
        // Keep fallback province list
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const cleanProv = province.trim();
    if (!cleanProv) return;
    let active = true;
    setLoadingCities(true);
    const matchedProv = iranProvinces.find((p) => p.name.trim() === cleanProv);
    kashanehApi
      .listIranCities(matchedProv?.id || cleanProv)
      .then((list) => {
        if (!active) return;
        if (list.length > 0) {
          setIranCities(list);
        }
      })
      .catch(() => {
        // Keep fallback city list
      })
      .finally(() => {
        if (active) setLoadingCities(false);
      });
    return () => {
      active = false;
    };
  }, [province, iranProvinces]);

  const handleGenerateNextCode = async (targetCategory = category) => {
    const matched =
      prefixConfigs.find((c) => String(c.category) === String(targetCategory) && c.isActive) ||
      prefixConfigs.find((c) => String(c.category) === String(targetCategory));
    setGeneratingCode(true);
    try {
      const preview = await kashanehApi.getNextPropertyCodePreview({
        category: String(targetCategory),
        prefix: matched?.prefix,
      });
      if (preview.code) {
        setCode(preview.code);
        clearFieldError('code');
      }
    } catch {
      if (matched) {
        setCode(
          formatPropertyCodeSample({
            prefix: matched.prefix,
            sequenceNumber: matched.nextSequence,
            digitsCount: matched.digitsCount,
            separator: matched.separator,
            pattern: matched.pattern,
            suffix: matched.suffix,
            includeYear: matched.includeYear,
            categorySlug: String(matched.category),
          })
        );
        clearFieldError('code');
      }
    } finally {
      setGeneratingCode(false);
    }
  };

  // Preserve entered fields when switching category, only update code prefix & valid deal type
  const handleCategoryChange = (nextCategory: PropertyCategorySlug) => {
    setCategory(nextCategory);
    clearFieldError('category');
    clearFieldError('dealType');
    const allowedDeals = allowedDealTypesForCategory(nextCategory);
    if (!allowedDeals.includes(dealType)) {
      setDealType(allowedDeals[0]);
    }
    if (!isEditing) {
      const matched =
        prefixConfigs.find((c) => String(c.category) === String(nextCategory) && c.isActive) ||
        prefixConfigs.find((c) => String(c.category) === String(nextCategory));
      if (matched) {
        setCode(
          matched.sampleCode ||
            formatPropertyCodeSample({
              prefix: matched.prefix,
              sequenceNumber: matched.nextSequence,
              digitsCount: matched.digitsCount,
              separator: matched.separator,
              pattern: matched.pattern,
              suffix: matched.suffix,
              includeYear: matched.includeYear,
              categorySlug: String(matched.category),
            })
        );
        void handleGenerateNextCode(nextCategory);
      } else {
        const prefix = prefixFromCategory(nextCategory);
        const numPart = code.split('-')[1] || String(Math.floor(1055 + Math.random() * 800));
        setCode(`${prefix}-${numPart}`);
      }
      clearFieldError('code');
    }
  };

  const addImageToList = (urlToAdd: string, altText?: string) => {
    if (images.length >= 30) {
      showToast('محدودیت تعداد تصاویر', 'حداکثر ۳۰ تصویر برای هر ملک مجاز است.', 'error');
      return;
    }
    if (!urlToAdd.trim()) return;
    clearFieldError('images');
    setImages((prev) => [
      ...prev,
      {
        id: `img-${Date.now()}-${prev.length}`,
        url: urlToAdd.trim(),
        alt: altText?.trim() || title.trim() || 'تصویر ملک کاشانه',
        isPrimary: prev.length === 0,
        order: prev.length + 1,
      },
    ]);
    setCustomUrl('');
    setCustomAlt('');
  };

  const setPrimaryImage = (imgId: string) => {
    setImages((prev) => prev.map((img) => ({ ...img, isPrimary: img.id === imgId })));
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    setImages(next.map((img, i) => ({ ...img, order: i + 1 })));
  };

  const removeImage = (imgId: string) => {
    if (images.length <= 1) {
      showToast('حداقل یک تصویر نیاز است', 'هر ملک باید حداقل یک تصویر شاخص داشته باشد.', 'error');
      return;
    }
    const filtered = images.filter((img) => img.id !== imgId);
    if (!filtered.some((img) => img.isPrimary) && filtered[0]) {
      filtered[0] = { ...filtered[0], isPrimary: true };
    }
    setImages(filtered);
  };

  const handleUploadImagesFromDisk = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (images.length + files.length > 30) {
      showToast('محدودیت تعداد تصاویر', 'مجموع تصاویر هر ملک نمی تواند بیش از ۳۰ عدد باشد.', 'error');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      if (!allowed.includes(file.type)) {
        showToast('فرمت نامعتبر', `فایل ${file.name} باید JPG، PNG یا WebP باشد.`, 'error');
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        showToast('حجم فایل زیاد است', `حجم تصویر ${file.name} نباید بیش از ۱۵ مگابایت باشد.`, 'error');
        continue;
      }
      try {
        setImageUploadProgress(0);
        const asset = await kashanehApi.uploadMediaFile(
          file,
          {
            scope: 'property',
            propertyCode: code.trim(),
            title: title.trim() || file.name,
            alt: title.trim() || file.name,
          },
          (pct) => {
            const overall = Math.round(((idx + pct / 100) / files.length) * 100);
            setImageUploadProgress(overall);
          }
        );
        clearFieldError('images');
        setImages((prev) => [
          ...prev,
          {
            id: asset.id,
            url: asset.url,
            alt: asset.alt || title.trim() || file.name,
            isPrimary: prev.length === 0,
            order: prev.length + 1,
          },
        ]);
      } catch (err) {
        showToast(
          'خطا در بارگذاری تصویر',
          err instanceof Error ? err.message : 'دوباره تلاش کنید.',
          'error'
        );
      }
    }
    setImageUploadProgress(null);
  };

  const handleReplaceImageFile = async (imgId: string, fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('فرمت نامعتبر', 'فقط فرمت های JPG، PNG یا WebP مجاز هستند.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('حجم زیاد است', 'حداکثر حجم مجاز ۱۵ مگابایت است.', 'error');
      return;
    }
    setReplacingImageId(imgId);
    try {
      const asset = await kashanehApi.uploadMediaFile(file, {
        scope: 'property',
        propertyCode: code.trim(),
        title: title.trim() || file.name,
        alt: title.trim() || file.name,
      });
      setImages((prev) =>
        prev.map((img) =>
          img.id === imgId ? { ...img, url: asset.url, alt: img.alt || asset.alt } : img
        )
      );
      showToast('تصویر جایگزین شد', file.name, 'success');
    } catch (err) {
      showToast('خطا در جایگزینی تصویر', err instanceof Error ? err.message : 'ناموفق بود.', 'error');
    } finally {
      setReplacingImageId(null);
    }
  };

  const handleUploadVideoFromDisk = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      showToast('فرمت ویدئو نامعتبر است', 'فقط فرمت های MP4 و WebM پشتیبانی می شوند.', 'error');
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      showToast('حجم ویدئو زیاد است', 'حداکثر حجم مجاز برای ویدئو ۸۰ مگابایت است.', 'error');
      return;
    }
    setVideoUploadProgress(0);
    try {
      const asset = await kashanehApi.uploadMediaFile(
        file,
        {
          scope: 'property',
          propertyCode: code.trim(),
          title: videoTitle.trim() || title.trim() || file.name,
        },
        (pct) => setVideoUploadProgress(pct)
      );
      setVideoUrl(asset.url);
      if (!videoTitle.trim()) {
        setVideoTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      showToast('ویدئو با موفقیت بارگذاری شد', file.name, 'success');
    } catch (err) {
      showToast(
        'خطا در بارگذاری ویدئو',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setVideoUploadProgress(null);
    }
  };

  const toggleSuggestedFeature = (feat: string) => {
    const current = featuresText
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.includes(feat);
    const next = exists ? current.filter((x) => x !== feat) : [...current, feat];
    setFeaturesText(next.join('، '));
  };

  const handleSaveLocationNow = async () => {
    if (!id) return;
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!locationSelected || !Number.isFinite(numLat) || !Number.isFinite(numLng)) {
      showToast('موقعیت انتخاب نشده است', 'ابتدا روی نقشه کلیک کنید.', 'error');
      return;
    }
    setLocationSaving(true);
    try {
      const savedLoc = await kashanehApi.saveAdminPropertyLocation(id, {
        latitude: numLat,
        longitude: numLng,
        code: code.trim(),
      });
      setLocationSelected(savedLoc.locationSelected);
      if (savedLoc.latitude !== null) setLat(String(savedLoc.latitude));
      if (savedLoc.longitude !== null) setLng(String(savedLoc.longitude));
      showToast('موقعیت ملک روی نقشه ذخیره شد', 'محدوده تقریبی به صورت خودکار برای صفحه عمومی محاسبه گردید.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره موقعیت',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setLocationSaving(false);
    }
  };

  const handleClearLocation = async () => {
    clearFieldError('lat');
    clearFieldError('lng');
    if (isEditing && id) {
      setLocationSaving(true);
      try {
        await kashanehApi.deleteAdminPropertyLocation(id);
        setLocationSelected(false);
        setLat('38.0792');
        setLng('46.2887');
        showToast('موقعیت ملک حذف شد', 'این ملک دیگر موقعیتی روی نقشه نمایش نخواهد داد.', 'info');
      } catch (err) {
        showToast(
          'خطا در حذف موقعیت',
          err instanceof Error ? err.message : 'دوباره تلاش کنید.',
          'error'
        );
      } finally {
        setLocationSaving(false);
      }
      return;
    }
    setLocationSelected(false);
    setLat('38.0792');
    setLng('46.2887');
  };

  const isPriceDeal =
    dealType === 'sale' ||
    dealType === 'sell' ||
    dealType === 'presale' ||
    dealType === 'pre_sell' ||
    dealType === 'partnership';

  const validate = () => {
    const next: Record<string, string> = {};

    if (!code.trim()) {
      next.code = 'کد اختصاصی ملک الزامی است.';
    }
    if (status === 'pending_deletion') {
      const days = Number(deletionCountdownDays);
      if (!Number.isFinite(days) || days < 1) {
        next.deletionCountdownDays = 'شمارش معکوس حذف باید حداقل ۱ روز باشد.';
      }
    }
    if (title.trim().length < 5) {
      next.title = 'عنوان عمومی ملک باید حداقل ۵ کاراکتر باشد.';
    }
    if (!province.trim()) {
      next.province = 'نام استان الزامی است.';
    }
    if (!city.trim()) {
      next.city = 'نام شهر الزامی است.';
    }
    if (!district.trim()) {
      next.district = 'نام محله الزامی است.';
    }
    if (!publicLocationLabel.trim()) {
      next.publicLocationLabel = 'محدوده عمومی ملک الزامی است.';
    }

    if (locationSelected) {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (!lat.trim() || !Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        next.lat = 'عرض جغرافیایی معتبر بین ۹۰- تا ۹۰ وارد کنید.';
      }
      if (!lng.trim() || !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        next.lng = 'طول جغرافیایی معتبر بین ۱۸۰- تا ۱۸۰ وارد کنید.';
      }
    }

    if (isPriceDeal) {
      const pNum = Number(price);
      const ppmNum = Number(pricePerMeter);
      if ((price !== '' && (!Number.isFinite(pNum) || pNum < 0)) || (Number(price) <= 0 && Number(pricePerMeter) <= 0)) {
        next.price = 'برای معاملات فروش، وارد کردن قیمت کل یا قیمت هر متر بیشتر از صفر الزامی است.';
      }
      if (pricePerMeter !== '' && (!Number.isFinite(ppmNum) || ppmNum < 0)) {
        next.pricePerMeter = 'قیمت هر متر مربع نمی تواند منفی باشد.';
      }
    } else if (dealType === 'mortgage') {
      const depNum = Number(deposit);
      if (!Number.isFinite(depNum) || depNum <= 0) {
        next.deposit = 'مبلغ رهن کامل باید بیشتر از صفر وارد شود.';
      }
    } else if (dealType === 'rent') {
      const depNum = Number(deposit);
      const rentNum = Number(monthlyRent);
      if (!Number.isFinite(depNum) || depNum < 0) {
        next.deposit = 'مبلغ ودیعه معتبر وارد کنید.';
      }
      if (!Number.isFinite(rentNum) || rentNum < 0) {
        next.monthlyRent = 'مبلغ اجاره ماهیانه معتبر وارد کنید.';
      }
      if (depNum <= 0 && rentNum <= 0) {
        next.deposit = 'حداقل یکی از مبالغ ودیعه یا اجاره ماهیانه باید بزرگتر از صفر باشد.';
      }
    }

    const areaNum = area.trim() ? Number(area) : 0;
    const landNum = landArea.trim() ? Number(landArea) : 0;
    if ((area.trim() && (!Number.isFinite(areaNum) || areaNum < 0)) || (areaNum <= 0 && landNum <= 0)) {
      next.area = 'حداقل متراژ بنا یا متراژ زمین باید بزرگتر از صفر وارد شود.';
    }
    if (landArea.trim() && (!Number.isFinite(landNum) || landNum < 0)) {
      next.landArea = 'متراژ زمین نمی تواند منفی باشد.';
    }

    const showVillaNumericSpecs = !categoryIsVillaGarden(category) || hasVilla;
    if (categoryHasBedrooms(category) && showVillaNumericSpecs) {
      if (
        bedrooms.trim() &&
        (!Number.isFinite(Number(bedrooms)) || Number(bedrooms) < 0 || !Number.isInteger(Number(bedrooms)))
      ) {
        next.bedrooms = 'تعداد اتاق خواب نمی تواند منفی یا اعشاری باشد.';
      }
      if (
        bathrooms.trim() &&
        (!Number.isFinite(Number(bathrooms)) ||
          Number(bathrooms) < 0 ||
          !Number.isInteger(Number(bathrooms)))
      ) {
        next.bathrooms = 'تعداد سرویس بهداشتی نمی تواند منفی یا اعشاری باشد.';
      }
    }
    if (categoryHasTotalFloors(category) && showVillaNumericSpecs) {
      if (
        totalFloors.trim() &&
        (!Number.isFinite(Number(totalFloors)) ||
          Number(totalFloors) < 0 ||
          !Number.isInteger(Number(totalFloors)))
      ) {
        next.totalFloors = 'تعداد طبقات باید یک عدد صحیح غیرمنفی باشد.';
      }
    }
    if (categoryHasYearBuilt(category) && showVillaNumericSpecs) {
      if (
        yearBuilt.trim() &&
        (!Number.isFinite(Number(yearBuilt)) || Number(yearBuilt) < 0 || !Number.isInteger(Number(yearBuilt)))
      ) {
        next.yearBuilt = 'سال ساخت معتبر وارد کنید.';
      }
    }
    if (categoryIsVillaGarden(category) && waterChannelsCount.trim()) {
      const wcNum = Number(waterChannelsCount);
      if (!Number.isFinite(wcNum) || wcNum < 0 || !Number.isInteger(wcNum)) {
        next.waterChannelsCount = 'تعداد راه آب باید یک عدد صحیح غیرمنفی باشد.';
      }
    }

    if (description.trim().length < 10) {
      next.description = 'توضیحات عمومی ملک باید حداقل ۱۰ کاراکتر باشد.';
    }

    if (!images || images.length === 0) {
      next.images = 'ثبت حداقل یک تصویر برای آگهی ملک الزامی است.';
    }

    const ownerPhoneErr = validatePhoneErrorFa(ownerPhone, {
      required: false,
      label: 'شماره تماس مالک',
    });
    if (ownerPhoneErr) next.ownerPhone = ownerPhoneErr;

    if (seoValues.slug.trim()) {
      if (/[/?#\\]/.test(seoValues.slug.trim()) || seoValues.slug.trim().length > 200) {
        next.slug = 'نامک صفحه نباید شامل کاراکترهای / ? # \\ یا بیش از ۲۰۰ کاراکتر باشد.';
      }
    }

    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError(next);
      showToast(
        'بررسی خطاهای فرم',
        `${formatNumberFa(Object.keys(next).length)} فیلد نیاز به اصلاح دارد.`,
        'error'
      );
      return false;
    }
    return true;
  };

  const handlePriceChange = (val: string) => {
    setPrice(val);
    clearFieldError('price');
    clearFieldError('pricePerMeter');
    const numPrice = Number(val);
    const size = Number(area) || Number(landArea) || 0;
    if (size > 0 && Number.isFinite(numPrice) && numPrice > 0) {
      setPricePerMeter(String(Math.round(numPrice / size)));
    } else if (!val || numPrice <= 0) {
      setPricePerMeter('');
    }
  };

  const handlePricePerMeterChange = (val: string) => {
    setPricePerMeter(val);
    clearFieldError('pricePerMeter');
    clearFieldError('price');
    const numPpm = Number(val);
    const size = Number(area) || Number(landArea) || 0;
    if (size > 0 && Number.isFinite(numPpm) && numPpm > 0) {
      setPrice(String(Math.round(numPpm * size)));
    }
  };

  const handleAreaOrLandChange = (nextAreaVal: string, nextLandVal: string) => {
    setArea(nextAreaVal);
    setLandArea(nextLandVal);
    clearFieldError('area');
    clearFieldError('landArea');
    const newSize = Number(nextAreaVal) || Number(nextLandVal) || 0;
    if (isPriceDeal && newSize > 0) {
      const numPrice = Number(price) || 0;
      const numPpm = Number(pricePerMeter) || 0;
      if (numPrice > 0) {
        setPricePerMeter(String(Math.round(numPrice / newSize)));
      } else if (numPpm > 0) {
        setPrice(String(Math.round(numPpm * newSize)));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const numericArea = area ? Number(area) : undefined;
      const numericLand = landArea ? Number(landArea) : undefined;
      const effectiveSize = numericArea ?? numericLand ?? 0;
      const numericPpmInput = isPriceDeal ? Number(pricePerMeter) || 0 : 0;
      let numericPrice = isPriceDeal ? Number(price) || 0 : 0;
      if (isPriceDeal && numericPrice <= 0 && numericPpmInput > 0 && effectiveSize > 0) {
        numericPrice = Math.round(numericPpmInput * effectiveSize);
      }
      const numericPricePerMeter = isPriceDeal
        ? numericPpmInput > 0
          ? Math.round(numericPpmInput)
          : effectiveSize > 0 && numericPrice > 0
          ? Math.round(numericPrice / effectiveSize)
          : 0
        : 0;
      const numericDeposit = isPriceDeal ? 0 : Number(deposit) || 0;
      const numericRent = dealType === 'rent' ? Number(monthlyRent) || 0 : 0;
      const matchedCfg = prefixConfigs.find((c) => String(c.category) === String(category));
      const prefix = matchedCfg?.prefix || prefixFromCategory(category);
      const actorName = user?.fullName ?? 'مدیر سیستم';

      const computedSlug =
        seoValues.slug.trim() || `${code.trim().toLowerCase()}-${title.trim().replace(/\s+/g, '-')}`.slice(0, 180);

      const saved = await kashanehApi.saveProperty(
        {
          id,
          version: propertyVersion,
          code: code.trim(),
          prefix,
          slug: computedSlug,
          seoTitle: seoValues.seoTitle.trim() || undefined,
          seoDescription: seoValues.seoDescription.trim() || undefined,
          seoKeywords: seoValues.seoKeywords,
          ogTitle: seoValues.ogTitle.trim() || undefined,
          ogDescription: seoValues.ogDescription.trim() || undefined,
          ogImageUrl: seoValues.ogImageUrl.trim() || undefined,
          canonicalUrl: seoValues.canonicalUrl.trim() || undefined,
          schemaType: seoValues.schemaType || 'RealEstateListing',
          noIndex: seoValues.noIndex,
          title: title.trim(),
          dealType,
          category,
          status,
          deletionCountdownDays:
            status === 'pending_deletion' ? Number(deletionCountdownDays) || 7 : undefined,
          price: numericPrice,
          deposit: numericDeposit,
          monthlyRent: numericRent,
          pricePerMeter: numericPricePerMeter,
          area: numericArea,
          landArea: numericLand,
          bedrooms:
            categoryHasBedrooms(category) && (!categoryIsVillaGarden(category) || hasVilla) && bedrooms !== ''
              ? Number(bedrooms)
              : undefined,
          bathrooms:
            categoryHasBedrooms(category) && (!categoryIsVillaGarden(category) || hasVilla) && bathrooms !== ''
              ? Number(bathrooms)
              : undefined,
          floor:
            !categoryIsVillaGarden(category) && categoryHasFloor(category) && floor !== ''
              ? Number(floor)
              : undefined,
          totalFloors:
            categoryHasTotalFloors(category) &&
            (!categoryIsVillaGarden(category) || hasVilla) &&
            totalFloors !== ''
              ? Number(totalFloors)
              : undefined,
          yearBuilt:
            categoryHasYearBuilt(category) && (!categoryIsVillaGarden(category) || hasVilla) && yearBuilt !== ''
              ? Number(yearBuilt)
              : undefined,
          direction: direction.trim() || undefined,
          documentType: documentType.trim() || undefined,
          habitable: category === 'courtyard' ? habitable : undefined,
          carAccessibleAlley: category === 'courtyard' ? carAccessibleAlley : undefined,
          hasVilla: categoryIsVillaGarden(category) ? hasVilla : undefined,
          fruitGarden: categoryIsVillaGarden(category) && !hasVilla ? fruitGarden : undefined,
          plantableLand: categoryIsVillaGarden(category) && !hasVilla ? plantableLand : undefined,
          waterChannelsCount:
            categoryIsVillaGarden(category) &&
            waterChannelsCount.trim() !== '' &&
            Number.isFinite(Number(waterChannelsCount))
              ? Math.max(0, Math.floor(Number(waterChannelsCount)))
              : undefined,
          utilities: utilitiesText
            .split(/[,،]/)
            .map((u) => u.trim())
            .filter(Boolean),
          equipment: equipmentText
            .split(/[,،]/)
            .map((eq) => eq.trim())
            .filter(Boolean),
          province: province.trim() || 'آذربایجان شرقی',
          city: city.trim() || 'تبریز',
          district: district.trim(),
          publicLocationLabel: publicLocationLabel.trim(),
          locationSelected,
          publicLatitude: publicLat !== null ? coarsenLatLng(publicLat, publicLng ?? 0).lat : null,
          publicLongitude: publicLng !== null ? coarsenLatLng(publicLat ?? 0, publicLng).lng : null,
          publicZoneRadiusMeters,
          publicZonePolygon,
          coordinates:
            locationSelected && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
              ? { lat: Number(lat), lng: Number(lng) }
              : undefined,
          boundaryPolygon,
          description: description.trim(),
          features: featuresText
            .split(/[,،]/)
            .map((f) => f.trim())
            .filter(Boolean),
          images,
          videoUrl: videoUrl.trim() || undefined,
          videoTitle: videoTitle.trim() || undefined,
          assigneeName: assigneeName.trim() || actorName,
          registrationDate: registrationDate || new Date().toISOString().slice(0, 10),
          expiresAt: registrationDate || new Date().toISOString().slice(0, 10),
          advisor: {
            id: user?.id ?? 'adv-1',
            name: assigneeName.trim() || actorName,
            title: 'کارشناس دفتر املاک کاشانه',
            phone: user?.phone ?? '0914-000-0000 (نمونه)',
            email: user?.email ?? 'office@kashaneh.example',
          },
          confidential: {
            ownerName: ownerName.trim(),
            ownerPhone: ownerPhone.trim(),
            exactAddress: exactAddress.trim(),
            ...(geoMetadata ? { geoMetadata } : {}),
            internalNotes: internalNotes.trim(),
            negotiationHistory: [],
          },
          isFeatured,
        },
        actorName
      );

      if (fromRequest?.id) {
        await kashanehApi.updateAdminCustomerRequest(
          fromRequest.id,
          {
            status: 'converted',
            convertedPropertyId: saved.id,
          },
          actorName
        );
      }

      showToast(isEditing ? 'ملک بروزرسانی شد' : 'ملک جدید ثبت شد', saved.title, 'success');
      navigate(`/admin/properties/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        showToast(
          'تغییر همزمان ملک',
          err.message || 'این پرونده همزمان توسط مدیر دیگری تغییر یافته است. لطفا صفحه را بروزرسانی کنید.',
          'error'
        );
        return;
      }
      if (err instanceof ApiRequestError && err.fieldErrors) {
        const mapped: Record<string, string> = {};
        for (const [rawKey, msg] of Object.entries(err.fieldErrors)) {
          const targetKey = BACKEND_FIELD_MAP[rawKey] || rawKey;
          if (msg) mapped[targetKey] = msg;
        }
        if (Object.keys(mapped).length > 0) {
          setErrors((prev) => ({ ...prev, ...mapped }));
          scrollToFirstError(mapped);
        }
      }
      showToast('خطا در ذخیره ملک', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const allowedDeals = allowedDealTypesForCategory(category);
  const suggestedFacilities = facilityOptionsForCategory(category);
  const activeFeatures = featuresText
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const effectiveSize = Number(area) || Number(landArea) || 0;
  const calculatedPricePerMeter =
    (dealType === 'sale' || dealType === 'sell' || dealType === 'presale' || dealType === 'pre_sell') && effectiveSize > 0 && Number(price) > 0
      ? Math.round(Number(price) / effectiveSize)
      : 0;

  const errorEntries = Object.entries(errors).filter(([, v]) => Boolean(v));

  return (
    <AdminLayout
      title={isEditing ? 'ویرایش پرونده ملک' : 'ثبت فایل ملکی جدید'}
      breadcrumb="مدیریت املاک"
      actions={
        <Link to="/admin/properties">
          <Button variant="outline" size="sm">
            <ArrowRight className="h-4 w-4" />
            بازگشت به فهرست
          </Button>
        </Link>
      }
    >
      <SeoHead
        title={`${isEditing ? 'ویرایش ملک' : 'ثبت ملک جدید'} | پنل کاشانه`}
        description="فرم جامع ثبت و ویرایش مشخصات فنی، رسانه تا ۳۰ تصویر، موقعیت و قیمت ملک."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && loadError && <ErrorState description={loadError} />}

      {!loading && !loadError && (
        <form onSubmit={handleSubmit} className="mx-auto max-w-5xl space-y-6" noValidate>
          {fromRequest && (
            <div className="rounded-xl border border-[#C59B27]/50 bg-[#C59B27]/10 px-4 py-3 text-xs text-[#0B1F3A] dark:text-[#D4AF37]">
              در حال ایجاد آگهی رسمی از درخواست مشتری <strong>{fromRequest.trackingCode}</strong> (
              {fromRequest.requesterName}). با ذخیره فرم، وضعیت درخواست به «تبدیل شده به آگهی»
              بروزرسانی می شود.
            </div>
          )}

          {errorEntries.length > 0 && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-200">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>
                  لطفاً خطاهای مشخص شده ({formatNumberFa(errorEntries.length)} مورد) را اصلاح کنید:
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {errorEntries.map(([fieldKey, message]) => (
                  <button
                    key={fieldKey}
                    type="button"
                    onClick={() => scrollToField(fieldKey)}
                    className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-right font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:bg-[#0B172A] dark:text-rose-300"
                  >
                    {FIELD_LABELS[fieldKey] || fieldKey}: {message}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Base & Category */}
          <AdminSection
            title="۱. اطلاعات پایه، نوع کاربری شش گانه و موقعیت"
            description="کد ملک، دسته بندی، نوع معامله، وضعیت و مختصات مکانی"
            icon={<Home className="h-4 w-4" />}
            variant="default"
            persistKey="prop_form_base"
            bodyClassName="space-y-5"
          >

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div data-field="category">
                <Select
                  label="نوع ملک و کدگذاری"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as PropertyCategorySlug)}
                  error={errors.category}
                >
                  {(() => {
                    const known = new Set<string>(ORDERED_CATEGORIES.map((c) => c.slug));
                    const dynamicExtras = prefixConfigs.filter(
                      (cfg) => cfg.isActive && !known.has(String(cfg.category))
                    );
                    return (
                      <>
                        {ORDERED_CATEGORIES.map((c) => {
                          const cfg = prefixConfigs.find((p) => String(p.category) === c.slug);
                          const displayLabel = cfg?.title || c.label;
                          const displayPrefix = cfg?.prefix || c.prefix;
                          return (
                            <option key={c.slug} value={c.slug}>
                              {displayLabel} ({displayPrefix})
                            </option>
                          );
                        })}
                        {dynamicExtras.map((cfg) => (
                          <option key={cfg.id} value={String(cfg.category)}>
                            {cfg.title} ({cfg.prefix})
                          </option>
                        ))}
                      </>
                    );
                  })()}
                </Select>
              </div>
              <div data-field="code">
                <Input
                  label="کد اختصاصی ملک"
                  dir="ltr"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    clearFieldError('code');
                  }}
                  error={errors.code}
                />
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    {(() => {
                      const matched = prefixConfigs.find((c) => String(c.category) === String(category));
                      return matched
                        ? `الگو: ${matched.pattern || '{PREFIX}{SEP}{SEQ}'}`
                        : 'الگوی استاندارد';
                    })()}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleGenerateNextCode(category)}
                    disabled={generatingCode}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#C59B27] hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${generatingCode ? 'animate-spin' : ''}`} />
                    تولید کد بعدی
                  </button>
                </div>
              </div>
              <div data-field="dealType">
                <Select
                  label="نوع معامله"
                  value={dealType}
                  onChange={(e) => {
                    setDealType(e.target.value as DealType);
                    clearFieldError('dealType');
                    clearFieldError('price');
                    clearFieldError('deposit');
                    clearFieldError('monthlyRent');
                  }}
                  error={errors.dealType}
                >
                  {ALL_DEAL_TYPES.filter((d) => allowedDeals.includes(d.value)).map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div data-field="status">
                <Select
                  label="وضعیت فایل"
                  value={status === 'archived' ? 'active' : status}
                  onChange={(e) => {
                    setStatus(e.target.value as PropertyStatus);
                    clearFieldError('status');
                  }}
                  error={errors.status}
                >
                  <option value="active">موجود و فعال (سبز)</option>
                  <option value="inactive">غیرفعال</option>
                  <option value="sold">فروخته شده (قرمز - بدون حذف خودکار)</option>
                  <option value="rented">اجاره رفته (قرمز - بدون حذف خودکار)</option>
                  <option value="pending_deletion">در انتظار حذف (نارنجی)</option>
                </Select>
                {status === 'archived' && (
                  <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                    وضعیت فعلی پرونده تاریخی است؛ با ذخیره فرم وضعیت انتخابی جایگزین می شود.
                  </p>
                )}
              </div>
            </div>

            {status === 'pending_deletion' && (
              <div className="max-w-xs" data-field="deletionCountdownDays">
                <Input
                  label="شمارش معکوس حذف (روز)"
                  type="number"
                  dir="ltr"
                  value={deletionCountdownDays}
                  onChange={(e) => {
                    setDeletionCountdownDays(e.target.value);
                    clearFieldError('deletionCountdownDays');
                  }}
                  error={errors.deletionCountdownDays}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2" data-field="title">
                <Input
                  label="عنوان عمومی ملک"
                  placeholder="مثال: آپارتمان ۱۶۵ متری نوساز در ولیعصر تبریز"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    clearFieldError('title');
                  }}
                  error={errors.title}
                />
              </div>
              <div data-field="assigneeName">
                <Input
                  label="مسئول پیگیری فایل"
                  value={assigneeName}
                  onChange={(e) => setAssigneeName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="sm:col-span-3" data-field="province">
                <LocationCascadeFields
                  province={province}
                  city={city}
                  district={district}
                  provinceError={errors.province}
                  cityError={errors.city}
                  districtError={errors.district}
                  onProvinceChange={(nextProv, isManual) => {
                    setProvince(nextProv);
                    if (isManual) manualProvinceRef.current = true;
                    clearFieldError('province');
                  }}
                  onCityChange={(nextCity, isManual) => {
                    setCity(nextCity);
                    if (isManual) manualCityRef.current = true;
                    clearFieldError('city');
                  }}
                  onDistrictChange={(nextDist, isManual) => {
                    setDistrict(nextDist);
                    if (isManual) manualDistrictRef.current = true;
                    clearFieldError('district');
                  }}
                />
              </div>
              <JalaliDatePicker
                label="تاریخ ثبت ملک (شمسی)"
                value={registrationDate}
                onChange={(iso) => setRegistrationDate(iso)}
              />
            </div>

            <div data-field="publicLocationLabel">
              <Input
                label="محدوده عمومی (نمایش در سایت بدون پلاک دقیق)"
                placeholder="مثال: محدوده خیابان شهریار ولیعصر، تبریز"
                value={publicLocationLabel}
                onChange={(e) => {
                  setPublicLocationLabel(e.target.value);
                  clearFieldError('publicLocationLabel');
                }}
                error={errors.publicLocationLabel}
              />
            </div>

            {/* Independent Public Approximate Map Zone */}
            <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A] dark:text-emerald-200">
                    <MapPin className="h-4 w-4 text-emerald-600" />
                    <span>محدوده عمومی نقشه (کاملا مجزا از موقعیت محرمانه)</span>
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    پس از انتخاب موقعیت دقیق ملک در بخش محرمانه، این محدوده تقریبی به صورت خودکار ساخته می شود و می توانید آن را مستقلا ویرایش یا جابه جا کنید.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={String(publicZoneRadiusMeters)}
                    onChange={(e) => {
                      const nextRadius = Number(e.target.value) || 600;
                      setPublicZoneRadiusMeters(nextRadius);
                      setPublicZoneCustomized(true);
                      if (publicLat !== null && publicLng !== null) {
                        const ring = createCircleGeoJsonPolygon(
                          publicLat,
                          publicLng,
                          nextRadius,
                          24
                        ).map(([lngVal, latVal]) => ({
                          lat: Number(latVal.toFixed(5)),
                          lng: Number(lngVal.toFixed(5)),
                        }));
                        setPublicZonePolygon(ring);
                      }
                    }}
                    className="h-9 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    aria-label="شعاع محدوده عمومی"
                  >
                    <option value="300">شعاع ۳۰۰ متر</option>
                    <option value="600">شعاع ۶۰۰ متر (پیش فرض)</option>
                    <option value="1000">شعاع ۱۰۰۰ متر</option>
                    <option value="1500">شعاع ۱۵۰۰ متر</option>
                  </select>
                  {locationSelected && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPublicZoneCustomized(false);
                        generateAutoPublicZone(Number(lat), Number(lng), publicZoneRadiusMeters);
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      بازتولید خودکار از روی موقعیت ملک
                    </Button>
                  )}
                </div>
              </div>

              {pendingPublicSyncCoords && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <span>
                    موقعیت محرمانه ملک تغییر کرد؛ محدوده عمومی سفارشی شما حفظ شده است. در صورت تمایل می توانید آن را با موقعیت جدید هماهنگ کنید.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPublicZoneCustomized(false);
                      generateAutoPublicZone(
                        pendingPublicSyncCoords.lat,
                        pendingPublicSyncCoords.lng,
                        publicZoneRadiusMeters
                      );
                    }}
                  >
                    همگام سازی با موقعیت جدید
                  </Button>
                </div>
              )}

              <InteractiveLocationMap
                province={province || 'آذربایجان شرقی'}
                city={city || 'تبریز'}
                district={district || 'محدوده عمومی'}
                address={publicLocationLabel || `${city || 'تبریز'}${district ? `، ${district}` : ''}`}
                coordinates={
                  publicLat !== null && publicLng !== null
                    ? { lat: publicLat, lng: publicLng }
                    : locationSelected
                      ? coarsenLatLng(Number(lat) || 38.0792, Number(lng) || 46.2887)
                      : null
                }
                locationSelected={publicLat !== null && publicLng !== null}
                approximateMode={true}
                pickerMode={true}
                searchable={false}
                autoReverseOnPick={false}
                enableShareAndGeocode={false}
                enableBoundaryOverlay={true}
                allowPolygonDraw={true}
                allowMeasurement={false}
                allowRouting={false}
                boundaryPolygon={publicZonePolygon}
                onBoundaryPolygonChange={(pts) => {
                  setPublicZonePolygon(pts);
                  setPublicZoneCustomized(true);
                }}
                radiusCircle={
                  publicLat !== null && publicLng !== null
                    ? {
                        lat: publicLat,
                        lng: publicLng,
                        radiusKm: publicZoneRadiusMeters / 1000,
                      }
                    : null
                }
                polygonLabel="محدوده عمومی"
                mapHeightClass="h-56 sm:h-64"
                onPickCoordinates={(coords) => {
                  const approx = coarsenLatLng(coords.lat, coords.lng);
                  setPublicLat(approx.lat);
                  setPublicLng(approx.lng);
                  setPublicZoneCustomized(true);
                  setPendingPublicSyncCoords(null);
                  const ring = createCircleGeoJsonPolygon(
                    approx.lat,
                    approx.lng,
                    publicZoneRadiusMeters,
                    24
                  ).map(([lngVal, latVal]) => ({
                    lat: Number(latVal.toFixed(5)),
                    lng: Number(lngVal.toFixed(5)),
                  }));
                  setPublicZonePolygon(ring);
                }}
                onClearLocation={() => {
                  setPublicLat(null);
                  setPublicLng(null);
                  setPublicZonePolygon([]);
                  setPublicZoneCustomized(false);
                }}
              />
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                ویرایش یا جابه جایی محدوده عمومی هیچ تغییری در مختصات دقیق و محرمانه ملک ایجاد نمی کند.
              </p>
            </div>
          </AdminSection>

          {/* Pricing & Technical Specs */}
          <AdminSection
            title="۲. شرایط مالی و مشخصات متناسب با نوع ملک"
            description="قیمت کل، ودیعه و اجاره، متراژ، امکانات و توضیحات عمومی"
            icon={<Wallet className="h-4 w-4" />}
            variant="jade"
            persistKey="prop_form_specs"
            bodyClassName="space-y-5"
          >

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {isPriceDeal ? (
                <>
                  <div data-field="price">
                    <FormattedPriceInput
                      label="قیمت کل پیشنهادی (تومان)"
                      value={price}
                      onValueChange={handlePriceChange}
                      error={errors.price}
                    />
                  </div>
                  <div data-field="pricePerMeter">
                    <FormattedPriceInput
                      label="قیمت هر متر مربع (تومان)"
                      placeholder="مثال: 45,000,000"
                      value={pricePerMeter}
                      onValueChange={handlePricePerMeterChange}
                      error={errors.pricePerMeter}
                    />
                  </div>
                </>
              ) : (
                <div data-field="deposit">
                  <FormattedPriceInput
                    label="مبلغ ودیعه / رهن (تومان)"
                    value={deposit}
                    onValueChange={(val) => {
                      setDeposit(val);
                      clearFieldError('deposit');
                    }}
                    error={errors.deposit}
                  />
                </div>
              )}

              {dealType === 'rent' && (
                <div data-field="monthlyRent">
                  <FormattedPriceInput
                    label="اجاره ماهیانه (تومان)"
                    value={monthlyRent}
                    onValueChange={(val) => {
                      setMonthlyRent(val);
                      clearFieldError('monthlyRent');
                      clearFieldError('deposit');
                    }}
                    error={errors.monthlyRent}
                  />
                </div>
              )}

              <div data-field="area">
                <Input
                  label="متراژ بنا (متر مربع)"
                  type="number"
                  dir="ltr"
                  value={area}
                  onChange={(e) => handleAreaOrLandChange(e.target.value, landArea)}
                  error={errors.area}
                />
              </div>

              <div data-field="landArea">
                <Input
                  label="متراژ زمین (اختیاری)"
                  type="number"
                  dir="ltr"
                  value={landArea}
                  onChange={(e) => handleAreaOrLandChange(area, e.target.value)}
                  error={errors.landArea}
                />
              </div>
            </div>

            {isPriceDeal && (Number(pricePerMeter) > 0 || calculatedPricePerMeter > 0) && (
              <p className="rounded-xl bg-[#0B1F3A]/5 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] dark:bg-[#11223D] dark:text-[#D4AF37]">
                قیمت هر متر مربع: {formatToman(Number(pricePerMeter) || calculatedPricePerMeter)}
              </p>
            )}

            {categoryIsVillaGarden(category) ? (
              <div className="space-y-4">
                {/* بخش مستقل اطلاعات سند ملک برای باغ و ویلا */}
                <div
                  data-field="documentType"
                  className="rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/5 p-4 dark:border-[#C59B27]/30 dark:bg-[#060F1D]"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                        بخش سند ملک
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        اطلاعات سند باغ و ویلا به صورت مستقل ثبت می شود.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Select
                      label="نوع سند"
                      value={documentType}
                      onChange={(e) => {
                        setDocumentType(e.target.value);
                        clearFieldError('documentType');
                      }}
                      error={errors.documentType}
                    >
                      <option value="">انتخاب نوع سند...</option>
                      {DOCUMENT_TYPE_OPTIONS.map((doc) => (
                        <option key={doc} value={doc}>
                          {doc}
                        </option>
                      ))}
                      {documentType && !DOCUMENT_TYPE_OPTIONS.includes(documentType) && (
                        <option value={documentType}>{documentType}</option>
                      )}
                    </Select>
                    <Input
                      label="جهت ملک"
                      value={direction}
                      onChange={(e) => setDirection(e.target.value)}
                    />
                  </div>
                </div>

                {/* بخش وضعیت ویلا و فیلدهای شرطی اختصاصی باغ و ویلا */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div data-field="hasVilla">
                      <Select
                        label="ویلا دارد؟"
                        value={hasVilla ? 'yes' : 'no'}
                        onChange={(e) => {
                          setHasVilla(e.target.value === 'yes');
                          clearFieldError('hasVilla');
                        }}
                        error={errors.hasVilla}
                      >
                        <option value="yes">بله</option>
                        <option value="no">خیر</option>
                      </Select>
                    </div>
                  </div>

                  {hasVilla ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div data-field="totalFloors">
                        <Input
                          label="تعداد طبقات"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={totalFloors}
                          onChange={(e) => {
                            setTotalFloors(e.target.value);
                            clearFieldError('totalFloors');
                          }}
                          error={errors.totalFloors}
                        />
                      </div>
                      <div data-field="bedrooms">
                        <Input
                          label="تعداد اتاق خواب"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={bedrooms}
                          onChange={(e) => {
                            setBedrooms(e.target.value);
                            clearFieldError('bedrooms');
                          }}
                          error={errors.bedrooms}
                        />
                      </div>
                      <div data-field="bathrooms">
                        <Input
                          label="تعداد سرویس بهداشتی"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={bathrooms}
                          onChange={(e) => {
                            setBathrooms(e.target.value);
                            clearFieldError('bathrooms');
                          }}
                          error={errors.bathrooms}
                        />
                      </div>
                      <div data-field="yearBuilt">
                        <Input
                          label="سال ساخت"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={yearBuilt}
                          onChange={(e) => {
                            setYearBuilt(e.target.value);
                            clearFieldError('yearBuilt');
                          }}
                          error={errors.yearBuilt}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div
                        data-field="fruitGarden"
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-[#0B172A]"
                      >
                        <Switch
                          checked={fruitGarden}
                          onChange={setFruitGarden}
                          label="باغ میوه"
                        />
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {fruitGarden ? 'بله' : 'خیر'}
                        </span>
                      </div>
                      <div
                        data-field="plantableLand"
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-[#0B172A]"
                      >
                        <Switch
                          checked={plantableLand}
                          onChange={setPlantableLand}
                          label="زمین خالی مناسب برای کاشت"
                        />
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {plantableLand ? 'بله' : 'خیر'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                  {categoryHasBedrooms(category) && (
                    <>
                      <div data-field="bedrooms">
                        <Input
                          label="تعداد خواب"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={bedrooms}
                          onChange={(e) => {
                            setBedrooms(e.target.value);
                            clearFieldError('bedrooms');
                          }}
                          error={errors.bedrooms}
                        />
                      </div>
                      <div data-field="bathrooms">
                        <Input
                          label="سرویس"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={bathrooms}
                          onChange={(e) => {
                            setBathrooms(e.target.value);
                            clearFieldError('bathrooms');
                          }}
                          error={errors.bathrooms}
                        />
                      </div>
                    </>
                  )}
                  {categoryHasFloor(category) && (
                    <>
                      <Input
                        label="طبقه"
                        type="number"
                        dir="ltr"
                        value={floor}
                        onChange={(e) => setFloor(e.target.value)}
                      />
                      <div data-field="totalFloors">
                        <Input
                          label="کل طبقات"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={totalFloors}
                          onChange={(e) => {
                            setTotalFloors(e.target.value);
                            clearFieldError('totalFloors');
                          }}
                          error={errors.totalFloors}
                        />
                      </div>
                    </>
                  )}
                  {categoryHasYearBuilt(category) && (
                    <div data-field="yearBuilt">
                      <Input
                        label="سال ساخت"
                        type="number"
                        min={0}
                        dir="ltr"
                        value={yearBuilt}
                        onChange={(e) => {
                          setYearBuilt(e.target.value);
                          clearFieldError('yearBuilt');
                        }}
                        error={errors.yearBuilt}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="جهت ملک"
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                  />
                  <div data-field="documentType">
                    <Select
                      label="نوع سند"
                      value={documentType}
                      onChange={(e) => {
                        setDocumentType(e.target.value);
                        clearFieldError('documentType');
                      }}
                      error={errors.documentType}
                    >
                      <option value="">انتخاب نوع سند...</option>
                      {DOCUMENT_TYPE_OPTIONS.map((doc) => (
                        <option key={doc} value={doc}>
                          {doc}
                        </option>
                      ))}
                      {documentType && !DOCUMENT_TYPE_OPTIONS.includes(documentType) && (
                        <option value={documentType}>{documentType}</option>
                      )}
                    </Select>
                  </div>
                </div>

                {category === 'courtyard' && (
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-[#060F1D]">
                    <Switch
                      checked={habitable}
                      onChange={setHabitable}
                      label="وضعیت سکونت حیاط: قابل سکونت (مستقل از نوع سند)"
                    />
                    <Switch
                      checked={carAccessibleAlley}
                      onChange={setCarAccessibleAlley}
                      label="دسترسی کوچه: کوچه ماشین رو"
                    />
                  </div>
                )}
              </>
            )}

            {/* فیلد اختصاصی باغ و ویلا: آب راه تازه (تعداد راه آب) */}
            {categoryIsVillaGarden(category) && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#C59B27]/30 bg-white/80 p-4 sm:grid-cols-2 dark:border-[#C59B27]/25 dark:bg-[#0B172A]/80">
                <div data-field="waterChannelsCount">
                  <Input
                    label="تعداد راه آب"
                    type="number"
                    min={0}
                    dir="ltr"
                    placeholder="آب راه تازه (مثال: 1)"
                    hint="فقط مختص دسته باغ و ویلا"
                    value={waterChannelsCount}
                    onChange={(e) => {
                      setWaterChannelsCount(e.target.value);
                      clearFieldError('waterChannelsCount');
                    }}
                    error={errors.waterChannelsCount}
                  />
                </div>
              </div>
            )}

            {/* فیلدهای عمومی قابل استفاده برای تمام انواع ملک */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="انشعابات (با ویرگول جدا کنید)"
                value={utilitiesText}
                onChange={(e) => setUtilitiesText(e.target.value)}
                placeholder="آب، برق، گاز"
              />
              <Input
                label="تجهیزات و امکانات اضافی (با ویرگول)"
                value={equipmentText}
                onChange={(e) => setEquipmentText(e.target.value)}
                placeholder="جرثقیل سقفی، پکیج، بالابر..."
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                انتخاب سریع امکانات شاخص این نوع ملک
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                {suggestedFacilities.map((fac) => {
                  const selected = activeFeatures.includes(fac);
                  return (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => toggleSuggestedFeature(fac)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        selected
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C59B27] dark:bg-[#C59B27] dark:text-[#060F1D]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-300'
                      }`}
                    >
                      {fac}
                    </button>
                  );
                })}
              </div>
              <Input
                label="فهرست نهایی امکانات (با ویرگول جدا کنید)"
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
              />
            </div>

            <div data-field="description">
              <Textarea
                label="توضیحات تکمیلی عمومی ملک"
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  clearFieldError('description');
                }}
                error={errors.description}
              />
            </div>

            <Switch
              checked={isFeatured}
              onChange={setIsFeatured}
              label="نمایش در بخش ملک های ویژه صفحه اصلی"
            />
          </AdminSection>

          {/* 30-image Media Manager & Video */}
          <div data-field="images">
          <AdminSection
            title={`۳. مدیریت گالری تصاویر (${formatNumberFa(images.length)} از ۳۰) و ویدیو ملک`}
            description="امکان تغییر ترتیب، انتخاب تصویر شاخص و پیوست تور ویدئویی"
            icon={<ImagePlus className="h-4 w-4" />}
            variant="sky"
            persistKey="prop_form_media"
            bodyClassName="space-y-5"
          >
            {errors.images && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {errors.images}
              </p>
            )}

            {/* Real PC Multi-Image Upload */}
            <div className="rounded-xl border border-dashed border-[#0B1F3A]/30 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#060F1D]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    بارگذاری تصاویر از کامپیوتر یا موبایل
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    فرمت های مجاز: JPG، PNG، WebP (حداکثر ۱۵ مگابایت برای هر فایل — انتخاب چندتایی مجاز است)
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D]">
                  <Upload className="h-4 w-4" />
                  <span>انتخاب تصاویر از سیستم</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      void handleUploadImagesFromDisk(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              {imageUploadProgress !== null && (
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                    <span>در حال بارگذاری تصویر روی سرور...</span>
                    <span className="tabular-nums">{formatNumberFa(imageUploadProgress)}٪</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-[#C59B27] transition-all"
                      style={{ width: `${imageUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="sm:col-span-4">
                <Select
                  label="یا افزودن از تصاویر آماده سیستم"
                  value={presetUrl}
                  onChange={(e) => setPresetUrl(e.target.value)}
                >
                  {PRESET_GALLERY_CHOICES.map((ch) => (
                    <option key={ch.url} value={ch.url}>
                      {ch.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => addImageToList(presetUrl)}
                >
                  <ImagePlus className="h-4 w-4" />
                  افزودن
                </Button>
              </div>
              <div className="sm:col-span-4">
                <Input
                  label="یا نشانی تصویر دلخواه"
                  dir="ltr"
                  placeholder="https://..."
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => addImageToList(customUrl, customAlt)}
                >
                  ثبت لینک
                </Button>
              </div>
            </div>

            <div className="max-h-[540px] overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-[#060F1D]/40">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((img, index) => (
                <div
                  key={img.id}
                  className={`overflow-hidden rounded-xl border bg-white dark:bg-[#060F1D] ${
                    img.isPrimary
                      ? 'border-[#C59B27] ring-1 ring-[#C59B27]/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="relative aspect-[4/3]">
                    <SafeImage src={img.url} alt={img.alt} />
                    {img.isPrimary && (
                      <span className="absolute top-2 right-2 rounded-lg bg-[#C59B27] px-2 py-0.5 text-[11px] font-bold text-[#060F1D]">
                        تصویر شاخص
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-2.5">
                    <input
                      type="text"
                      value={img.alt}
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((item) =>
                            item.id === img.id ? { ...item, alt: e.target.value } : item
                          )
                        )
                      }
                      placeholder="متن جایگزین تصویر (Alt)"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-700 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPrimaryImage(img.id)}
                          title="تنظیم به عنوان تصویر اصلی"
                          className="cursor-pointer rounded-lg p-1.5 text-xs text-[#C59B27] hover:bg-slate-100 dark:hover:bg-[#11223D]"
                        >
                          <Star className={`h-4 w-4 ${img.isPrimary ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, -1)}
                          disabled={index === 0}
                          aria-label="انتقال به جلو"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, 1)}
                          disabled={index === images.length - 1}
                          aria-label="انتقال به عقب"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-[#11223D]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <label
                          title="جایگزینی فایل تصویر"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${replacingImageId === img.id ? 'animate-spin' : ''}`}
                          />
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => {
                              void handleReplaceImageFile(img.id, e.target.files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeImage(img.id)}
                        aria-label="حذف تصویر"
                        className="cursor-pointer rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
            </div>

            {/* Real Video Upload + Preview */}
            <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#060F1D]">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    بارگذاری ویدئو ملک از سیستم (اختیاری)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    فرمت های مجاز: MP4 و WebM (حداکثر ۸۰ مگابایت)
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#0B1F3A]/30 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B172A] dark:text-[#E2C265]">
                  <Video className="h-4 w-4 text-[#C59B27]" />
                  <span>{videoUrl ? 'جایگزینی ویدئو' : 'انتخاب فایل ویدئو'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={(e) => {
                      void handleUploadVideoFromDisk(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {videoUploadProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                    <span>در حال بارگذاری ویدئو...</span>
                    <span className="tabular-nums">{formatNumberFa(videoUploadProgress)}٪</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-[#C59B27] transition-all"
                      style={{ width: `${videoUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="عنوان ویدئو ملک (اختیاری)"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="مثال: تور ویدئویی فضای داخلی"
                />
                <Input
                  label="نشانی ویدئو ملک (خودکار پس از آپلود یا لینک مستقیم)"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="/uploads/... یا https://..."
                />
              </div>

              {videoUrl && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                      <Video className="h-4 w-4 text-[#C59B27]" />
                      پیش نمایش ویدئو (تب ویدئو در صفحه عمومی ملک فعال می شود)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUrl('');
                        setVideoTitle('');
                      }}
                      className="cursor-pointer rounded-lg px-2 py-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                    >
                      حذف ویدئو
                    </button>
                  </div>
                  <video src={videoUrl} controls className="max-h-60 w-full rounded-lg bg-black" />
                </div>
              )}
            </div>
          </AdminSection>
          </div>

          {/* Confidential Info (Admin Only) — Exact Map, Coordinates & Confidential Address */}
          <AdminSection
            title="۴. اطلاعات محرمانه (عدم نمایش در صفحات عمومی)"
            description="نقشه تعاملی نشان، مختصات دقیق، شماره مالک و مکان ملک فقط در پنل مدیریت نمایش داده می شوند و در صفحات عمومی افشا نمی شوند."
            icon={<Lock className="h-4 w-4" />}
            variant="cream"
            persistKey="prop_form_confidential"
            bodyClassName="space-y-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="نام مالک"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="نام و نام خانوادگی مالک"
              />
              <div data-field="ownerPhone">
                <Input
                  label="شماره تماس محرمانه مالک"
                  dir="ltr"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  value={ownerPhone}
                  onChange={(e) => {
                    setOwnerPhone(sanitizePhoneInput(e.target.value));
                    clearFieldError('ownerPhone');
                  }}
                  placeholder={PHONE_PLACEHOLDER_FA}
                  error={errors.ownerPhone}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Input
                label="مکان ملک (نشانی دقیق و پلاک - محرمانه)"
                value={exactAddress}
                onChange={(e) => {
                  setExactAddress(e.target.value);
                  setPendingSuggestedAddress(null);
                }}
                placeholder="خیابان، کوچه، پلاک و واحد دقیق (تکمیل خودکار با نقشه یا ورود دستی)"
              />
              {pendingSuggestedAddress &&
                pendingSuggestedAddress.trim() !== exactAddress.trim() && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <span className="truncate">
                      نشانی پیشنهادی نقشه برای نقطه انتخابی: {pendingSuggestedAddress}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setExactAddress(pendingSuggestedAddress);
                        lastAutoAddressRef.current = pendingSuggestedAddress.trim();
                        setPendingSuggestedAddress(null);
                      }}
                      className="shrink-0 cursor-pointer rounded-lg bg-[#0B1F3A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D]"
                    >
                      اعمال در مکان ملک
                    </button>
                  </div>
                )}
            </div>

            <div className="space-y-3 rounded-2xl border border-[#C59B27]/35 bg-white/80 p-4 dark:bg-[#060F1D]/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#C59B27]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      نقشه تعاملی نشان و تعیین موقعیت دقیق ملک
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      مختصات دقیق فقط در بخش محرمانه مدیران ذخیره می شود و در صفحه عمومی صرفا محدوده تقریبی ترسیم می گردد.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isEditing && id && locationSelected && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={locationSaving}
                      onClick={handleSaveLocationNow}
                    >
                      <Save className="h-3.5 w-3.5" />
                      ذخیره موقعیت روی نقشه
                    </Button>
                  )}
                  {locationSelected && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      isLoading={locationSaving}
                      onClick={handleClearLocation}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف موقعیت
                    </Button>
                  )}
                </div>
              </div>

              <InteractiveLocationMap
                province={province || 'آذربایجان شرقی'}
                city={city || 'تبریز'}
                district={district || 'انتخاب موقعیت'}
                address={exactAddress}
                resolvedAddressLabel={exactAddress}
                coordinates={
                  locationSelected
                    ? { lat: Number(lat) || 38.0792, lng: Number(lng) || 46.2887 }
                    : null
                }
                locationSelected={locationSelected}
                approximateMode={false}
                pickerMode
                autoReverseOnPick
                enableShareAndGeocode
                enableBoundaryOverlay
                allowPolygonDraw
                allowMeasurement
                boundaryPolygon={boundaryPolygon}
                onBoundaryPolygonChange={setBoundaryPolygon}
                polygonLabel="محدوده ملک"
                onPickCoordinates={(coords) => {
                  setLat(String(coords.lat));
                  setLng(String(coords.lng));
                  setLocationSelected(true);
                  syncPublicZoneFromConfidential(coords.lat, coords.lng);
                  clearFieldError('lat');
                  clearFieldError('lng');
                }}
                onClearLocation={handleClearLocation}
                onReverseAddressResolved={(res) => {
                  setGeoMetadata(res);
                  const resolvedAddr = res.formattedAddress?.trim() || '';
                  if (
                    resolvedAddr &&
                    (!exactAddress.trim() || exactAddress.trim() === lastAutoAddressRef.current)
                  ) {
                    setExactAddress(resolvedAddr);
                    lastAutoAddressRef.current = resolvedAddr;
                    setPendingSuggestedAddress(null);
                  }
                  if (res.state?.trim() && (!province.trim() || !manualProvinceRef.current)) {
                    setProvince(res.state.trim());
                    clearFieldError('province');
                  }
                  if (res.city?.trim() && (!city.trim() || !manualCityRef.current)) {
                    setCity(res.city.trim());
                    clearFieldError('city');
                  }
                  if (res.neighbourhood?.trim() && (!district.trim() || !manualDistrictRef.current)) {
                    setDistrict(res.neighbourhood.trim());
                    clearFieldError('district');
                  }
                  if (!publicLocationLabel.trim()) {
                    const areaName = res.neighbourhood || res.routeName;
                    if (areaName) {
                      setPublicLocationLabel(`محدوده ${areaName}، ${res.city || city || 'تبریز'}`);
                      clearFieldError('publicLocationLabel');
                    }
                  }
                }}
              />

              <div data-field="lat">
                <Input
                  label="مختصات"
                  dir="ltr"
                  value={
                    locationSelected && lat.trim() && lng.trim()
                      ? formatCoordinatesPair(Number(lat), Number(lng), 6) || `${lat}, ${lng}`
                      : ''
                  }
                  placeholder="38.079200, 46.288700"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val.trim()) {
                      setLat('');
                      setLng('');
                      setLocationSelected(false);
                      clearFieldError('lat');
                      clearFieldError('lng');
                      return;
                    }
                    const parsed = parseCoordinatesInput(val);
                    if (parsed) {
                      setLat(String(parsed.lat));
                      setLng(String(parsed.lng));
                      setLocationSelected(true);
                      syncPublicZoneFromConfidential(parsed.lat, parsed.lng);
                      clearFieldError('lat');
                      clearFieldError('lng');
                    }
                  }}
                  error={errors.lat || errors.lng}
                />
              </div>
            </div>

            <Textarea
              label="یادداشت داخلی و سوابق مذاکره"
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
            />
          </AdminSection>

          {/* Collapsible 5. Per-Property SEO & Social Settings */}
          <PropertySeoEditorCard
            isOpen={seoCardOpen}
            onToggle={() => setSeoCardOpen((prev) => !prev)}
            propertyId={id}
            code={code}
            title={title}
            category={category}
            dealType={dealType}
            city={city}
            district={district}
            area={area}
            landArea={landArea}
            price={price}
            deposit={deposit}
            monthlyRent={monthlyRent}
            description={description}
            images={images}
            values={seoValues}
            errors={errors}
            onChange={(patch) => setSeoValues((prev) => ({ ...prev, ...patch }))}
            onClearError={clearFieldError}
          />

          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-xs dark:border-slate-800 dark:bg-[#0B172A]/95">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              تصاویر: <strong className="tabular-nums">{formatNumberFa(images.length)}</strong>
              {videoUrl ? ' · ویدئو پیوست شده' : ''}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/admin/properties">
                <Button type="button" variant="outline">
                  انصراف
                </Button>
              </Link>
              <Button type="submit" isLoading={saving}>
                <Save className="h-4 w-4" />
                {isEditing ? 'ذخیره تغییرات پرونده' : 'ثبت و انتشار ملک'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
