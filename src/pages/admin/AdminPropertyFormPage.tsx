import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ImagePlus,
  MapPin,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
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
  categoryHasYearBuilt,
  facilityOptionsForCategory,
  formatNumberFa,
  formatToman,
  prefixFromCategory,
} from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import { GENERATED_IMAGES } from '../../services/seedData';
import type {
  CustomerAdRequest,
  DealType,
  PropertyCategorySlug,
  PropertyImage,
  PropertyStatus,
} from '../../types/kashaneh';

const PRESET_GALLERY_CHOICES = [
  { label: 'آپارتمان مدرن', url: GENERATED_IMAGES.apartment },
  { label: 'پنت هاوس و تراس', url: GENERATED_IMAGES.hero },
  { label: 'باغ و ویلا', url: GENERATED_IMAGES.villa },
  { label: 'مغازه و واحد تجاری', url: GENERATED_IMAGES.commercial },
  { label: 'فضای داخلی', url: GENERATED_IMAGES.interior },
  { label: 'فضای دفتر', url: GENERATED_IMAGES.studio },
];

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
  const [expiresAt, setExpiresAt] = useState('');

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
  const [internalNotes, setInternalNotes] = useState(
    fromRequest ? `ایجاد شده از درخواست مشتری ${fromRequest.trackingCode}` : ''
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [propResult, locResult] = await Promise.allSettled([
          kashanehApi.getPropertyById(id),
          kashanehApi.getAdminPropertyLocation(id),
        ]);
        if (propResult.status !== 'fulfilled') {
          throw propResult.reason;
        }
        const prop = propResult.value;
        if (!active) return;
        setCode(prop.code);
        setTitle(prop.title);
        setDealType(prop.dealType);
        setCategory(prop.category);
        setStatus(prop.status);
        setDeletionCountdownDays(String(prop.deletionCountdownDays ?? 7));
        setProvince(prop.province ?? 'آذربایجان شرقی');
        setCity(prop.city);
        setDistrict(prop.district);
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
        setExpiresAt(prop.expiresAt ? prop.expiresAt.slice(0, 10) : '');
        setOwnerName(prop.confidential.ownerName);
        setOwnerPhone(prop.confidential.ownerPhone);
        setExactAddress(prop.confidential.exactAddress);
        setInternalNotes(prop.confidential.internalNotes);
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

  // Preserve entered fields when switching category, only update code prefix & valid deal type
  const handleCategoryChange = (nextCategory: PropertyCategorySlug) => {
    setCategory(nextCategory);
    const allowedDeals = allowedDealTypesForCategory(nextCategory);
    if (!allowedDeals.includes(dealType)) {
      setDealType(allowedDeals[0]);
    }
    if (!isEditing) {
      const prefix = prefixFromCategory(nextCategory);
      const numPart = code.split('-')[1] || String(Math.floor(1055 + Math.random() * 800));
      setCode(`${prefix}-${numPart}`);
    }
  };

  const addImageToList = (urlToAdd: string, altText?: string) => {
    if (images.length >= 30) {
      showToast('محدودیت تعداد تصاویر', 'حداکثر ۳۰ تصویر برای هر ملک مجاز است.', 'error');
      return;
    }
    if (!urlToAdd.trim()) return;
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
      showToast('موقعیت انتخاب نشده است', 'ابتدا روی نقشه نشان کلیک کنید.', 'error');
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

  const validate = () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = 'عنوان ملک باید حداقل ۵ کاراکتر باشد.';
    if (!district.trim()) next.district = 'نام محله الزامی است.';
    if (!publicLocationLabel.trim()) next.publicLocationLabel = 'محدوده عمومی ملک الزامی است.';
    if (description.trim().length < 10) next.description = 'توضیحات باید حداقل ۱۰ کاراکتر باشد.';
    const ownerPhoneErr = validatePhoneErrorFa(ownerPhone, {
      required: false,
      label: 'شماره تماس مالک',
    });
    if (ownerPhoneErr) next.ownerPhone = ownerPhoneErr;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const isPriceDeal = dealType === 'sale' || dealType === 'presale' || dealType === 'partnership';

  const handlePriceChange = (val: string) => {
    setPrice(val);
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
    const numPpm = Number(val);
    const size = Number(area) || Number(landArea) || 0;
    if (size > 0 && Number.isFinite(numPpm) && numPpm > 0) {
      setPrice(String(Math.round(numPpm * size)));
    }
  };

  const handleAreaOrLandChange = (nextAreaVal: string, nextLandVal: string) => {
    setArea(nextAreaVal);
    setLandArea(nextLandVal);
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
      const prefix = prefixFromCategory(category);
      const actorName = user?.fullName ?? 'مدیر سیستم';

      const saved = await kashanehApi.saveProperty(
        {
          id,
          code: code.trim(),
          prefix,
          slug: title.trim().replace(/\s+/g, '-'),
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
          bedrooms: categoryHasBedrooms(category) && bedrooms ? Number(bedrooms) : undefined,
          bathrooms: categoryHasBedrooms(category) && bathrooms ? Number(bathrooms) : undefined,
          floor: categoryHasFloor(category) && floor !== '' ? Number(floor) : undefined,
          totalFloors:
            categoryHasFloor(category) && totalFloors ? Number(totalFloors) : undefined,
          yearBuilt:
            categoryHasYearBuilt(category) && yearBuilt ? Number(yearBuilt) : undefined,
          direction: direction.trim() || undefined,
          documentType: documentType.trim() || undefined,
          habitable: category === 'courtyard' ? habitable : undefined,
          carAccessibleAlley: category === 'courtyard' ? carAccessibleAlley : undefined,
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
          coordinates:
            locationSelected && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
              ? { lat: Number(lat), lng: Number(lng) }
              : undefined,
          description: description.trim(),
          features: featuresText
            .split(/[,،]/)
            .map((f) => f.trim())
            .filter(Boolean),
          images,
          videoUrl: videoUrl.trim() || undefined,
          videoTitle: videoTitle.trim() || undefined,
          assigneeName: assigneeName.trim() || actorName,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
          advisor: {
            id: user?.id ?? 'adv-1',
            name: assigneeName.trim() || actorName,
            title: 'کارشناس دفتر املاک کاشانه',
            phone: user?.phone ?? '0914-000-0000 (نمونه)',
            email: user?.email ?? 'office@kashaneh.example',
          },
          confidential: {
            ownerName: ownerName.trim() || 'ثبت نشده',
            ownerPhone: ownerPhone.trim() || 'ثبت نشده',
            exactAddress: exactAddress.trim() || 'ثبت نشده',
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
    (dealType === 'sale' || dealType === 'presale') && effectiveSize > 0 && Number(price) > 0
      ? Math.round(Number(price) / effectiveSize)
      : 0;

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

          {/* Base & Category */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              ۱. اطلاعات پایه، نوع کاربری شش گانه و وضعیت
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <Select
                label="نوع ملک (۶ کاربری)"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as PropertyCategorySlug)}
              >
                {ORDERED_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label} ({c.prefix})
                  </option>
                ))}
              </Select>
              <Input
                label="کد اختصاصی ملک"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Select
                label="نوع معامله"
                value={dealType}
                onChange={(e) => setDealType(e.target.value as DealType)}
              >
                {ALL_DEAL_TYPES.filter((d) => allowedDeals.includes(d.value)).map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
              <div>
                <Select
                  label="وضعیت فایل"
                  value={status === 'archived' ? 'active' : status}
                  onChange={(e) => setStatus(e.target.value as PropertyStatus)}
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
              <div className="max-w-xs">
                <Input
                  label="شمارش معکوس حذف (روز)"
                  type="number"
                  dir="ltr"
                  value={deletionCountdownDays}
                  onChange={(e) => setDeletionCountdownDays(e.target.value)}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label="عنوان عمومی ملک"
                  placeholder="مثال: آپارتمان ۱۶۵ متری نوساز در ولیعصر تبریز"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  error={errors.title}
                />
              </div>
              <Input
                label="مسئول پیگیری فایل"
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <Input label="استان" value={province} onChange={(e) => setProvince(e.target.value)} />
              <Input label="شهر" value={city} onChange={(e) => setCity(e.target.value)} />
              <Input
                label="محله"
                placeholder="مثال: ولیعصر"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                error={errors.district}
              />
              <JalaliDatePicker
                label="تاریخ انقضا (شمسی - اختیاری)"
                value={expiresAt}
                onChange={(iso) => setExpiresAt(iso)}
              />
            </div>

            <Input
              label="محدوده عمومی (نمایش در سایت بدون پلاک دقیق)"
              placeholder="مثال: محدوده خیابان شهریار ولیعصر، تبریز"
              value={publicLocationLabel}
              onChange={(e) => setPublicLocationLabel(e.target.value)}
              error={errors.publicLocationLabel}
            />

            <div className="space-y-3 rounded-2xl border border-[#C59B27]/35 bg-slate-50/60 p-4 dark:bg-[#060F1D]/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#C59B27]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      تعیین موقعیت ملک روی نقشه
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      مختصات دقیق فقط برای مدیران نمایش داده می شود و در صفحه عمومی صرفا محدوده تقریبی ترسیم می گردد.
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
                city={city || 'تبریز'}
                district={district || 'انتخاب موقعیت'}
                coordinates={
                  locationSelected
                    ? { lat: Number(lat) || 38.0792, lng: Number(lng) || 46.2887 }
                    : null
                }
                locationSelected={locationSelected}
                approximateMode={false}
                pickerMode
                onPickCoordinates={(coords) => {
                  setLat(String(coords.lat));
                  setLng(String(coords.lng));
                  setLocationSelected(true);
                }}
                onClearLocation={handleClearLocation}
                onReverseAddressResolved={(res) => {
                  if (res.formattedAddress) {
                    setExactAddress(res.formattedAddress);
                  }
                  if (!district.trim() && res.neighbourhood) {
                    setDistrict(res.neighbourhood);
                  }
                  if (!publicLocationLabel.trim()) {
                    const areaName = res.neighbourhood || res.routeName;
                    if (areaName) {
                      setPublicLocationLabel(`محدوده ${areaName}، ${res.city || city || 'تبریز'}`);
                    }
                  }
                  showToast(
                    'نشانی از نقشه نشان دریافت شد',
                    res.formattedAddress || res.neighbourhood || 'مختصات به نشانی متنی تبدیل شد.',
                    'success'
                  );
                }}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="عرض جغرافیایی انتخاب شده (Latitude)"
                  type="number"
                  step="0.000001"
                  dir="ltr"
                  value={locationSelected ? lat : ''}
                  placeholder="38.079200"
                  onChange={(e) => {
                    const val = e.target.value;
                    setLat(val);
                    if (val.trim() && lng.trim()) setLocationSelected(true);
                  }}
                />
                <Input
                  label="طول جغرافیایی انتخاب شده (Longitude)"
                  type="number"
                  step="0.000001"
                  dir="ltr"
                  value={locationSelected ? lng : ''}
                  placeholder="46.288700"
                  onChange={(e) => {
                    const val = e.target.value;
                    setLng(val);
                    if (val.trim() && lat.trim()) setLocationSelected(true);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Pricing & Technical Specs */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              ۲. شرایط مالی و مشخصات متناسب با نوع ملک
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {isPriceDeal ? (
                <>
                  <Input
                    label="قیمت کل پیشنهادی (تومان)"
                    type="number"
                    dir="ltr"
                    value={price}
                    onChange={(e) => handlePriceChange(e.target.value)}
                  />
                  <Input
                    label="قیمت هر متر مربع (تومان)"
                    type="number"
                    dir="ltr"
                    placeholder="مثال: 45000000"
                    value={pricePerMeter}
                    onChange={(e) => handlePricePerMeterChange(e.target.value)}
                  />
                </>
              ) : (
                <Input
                  label="مبلغ ودیعه / رهن (تومان)"
                  type="number"
                  dir="ltr"
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                />
              )}

              {dealType === 'rent' && (
                <Input
                  label="اجاره ماهیانه (تومان)"
                  type="number"
                  dir="ltr"
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(e.target.value)}
                />
              )}

              <Input
                label="متراژ بنا (متر مربع - اختیاری)"
                type="number"
                dir="ltr"
                value={area}
                onChange={(e) => handleAreaOrLandChange(e.target.value, landArea)}
              />

              <Input
                label="متراژ زمین (اختیاری)"
                type="number"
                dir="ltr"
                value={landArea}
                onChange={(e) => handleAreaOrLandChange(area, e.target.value)}
              />
            </div>

            {isPriceDeal && (Number(pricePerMeter) > 0 || calculatedPricePerMeter > 0) && (
              <p className="rounded-xl bg-[#0B1F3A]/5 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] dark:bg-[#11223D] dark:text-[#D4AF37]">
                قیمت هر متر مربع: {formatToman(Number(pricePerMeter) || calculatedPricePerMeter)}
              </p>
            )}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              {categoryHasBedrooms(category) && (
                <>
                  <Input
                    label="تعداد خواب"
                    type="number"
                    dir="ltr"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                  />
                  <Input
                    label="سرویس"
                    type="number"
                    dir="ltr"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                  />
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
                  <Input
                    label="کل طبقات"
                    type="number"
                    dir="ltr"
                    value={totalFloors}
                    onChange={(e) => setTotalFloors(e.target.value)}
                  />
                </>
              )}
              {categoryHasYearBuilt(category) && (
                <Input
                  label="سال ساخت"
                  type="number"
                  dir="ltr"
                  value={yearBuilt}
                  onChange={(e) => setYearBuilt(e.target.value)}
                />
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="جهت ملک" value={direction} onChange={(e) => setDirection(e.target.value)} />
              <Select
                label="نوع سند (فیلد مستقل)"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
              >
                <option value="">مشخص نشده</option>
                {DOCUMENT_TYPE_OPTIONS.map((doc) => (
                  <option key={doc} value={doc}>
                    {doc}
                  </option>
                ))}
              </Select>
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

            <Textarea
              label="توضیحات تکمیلی عمومی ملک"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              error={errors.description}
            />

            <Switch
              checked={isFeatured}
              onChange={setIsFeatured}
              label="نمایش در بخش ملک های ویژه صفحه اصلی"
            />
          </div>

          {/* 30-image Media Manager & Video */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                ۳. مدیریت گالری تصاویر (تا ۳۰ تصویر) و ویدیو ملک
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                تعداد فعلی: {formatNumberFa(images.length)} از ۳۰ تصویر مجاز — امکان تغییر ترتیب و
                انتخاب تصویر شاخص
              </p>
            </div>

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
          </div>

          {/* Confidential Info (Admin Only) */}
          <div className="space-y-5 rounded-2xl border border-[#C59B27]/40 bg-white p-6 dark:bg-[#0B172A]">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                ۴. اطلاعات محرمانه (عدم نمایش در صفحات عمومی)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                شماره مالک و نشانی دقیق فقط در بخش «اطلاعات محرمانه» پنل مدیریت نمایش داده می شوند.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="نام مالک"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="نام و نام خانوادگی مالک"
              />
              <Input
                label="شماره تماس محرمانه مالک"
                dir="ltr"
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(sanitizePhoneInput(e.target.value))}
                placeholder={PHONE_PLACEHOLDER_FA}
                error={errors.ownerPhone}
              />
            </div>
            <Input
              label="نشانی دقیق و پلاک (محرمانه)"
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="خیابان، کوچه، پلاک و واحد دقیق"
            />
            <Textarea
              label="یادداشت داخلی و سوابق مذاکره"
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3">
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
        </form>
      )}
    </AdminLayout>
  );
}
