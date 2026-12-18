import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, toPersianDigits } from '../../lib/formatters';
import {
  formatCoordinatesPair,
  normalizeAddressForCopy,
  parseCoordinatesInput,
} from '../../lib/geoMath';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  ConfidentialAccessLog,
  ConfidentialMapAccessMode,
  ConfidentialMapData,
  ConfidentialMapShareLink,
  ConfidentialSecondaryMarker,
  GeoReverseResult,
  GeoSearchResult,
  LatLngPoint,
  Property,
} from '../../types/kashaneh';

export function AdminConfidentialPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canEditConfidential = hasPermission('confidential', 'edit');

  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [logs, setLogs] = useState<ConfidentialAccessLog[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable draft for selected property owner/negotiation fields
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [newNegSummary, setNewNegSummary] = useState('');

  // Per-dossier confidential map & registration state (strictly locked by default)
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [savedMapData, setSavedMapData] = useState<ConfidentialMapData | null>(null);
  const [isMapEditing, setIsMapEditing] = useState(false);
  const [savingMap, setSavingMap] = useState(false);

  const [draftCoords, setDraftCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [draftPlaqueNumber, setDraftPlaqueNumber] = useState('');
  const [draftRegistrySection, setDraftRegistrySection] = useState('');
  const [draftPostalCode, setDraftPostalCode] = useState('');
  const [draftMapAddress, setDraftMapAddress] = useState('');
  const [draftMapNotes, setDraftMapNotes] = useState('');
  const [draftParcelPolygon, setDraftParcelPolygon] = useState<LatLngPoint[]>([]);
  const [draftSecondaryMarkers, setDraftSecondaryMarkers] = useState<ConfidentialSecondaryMarker[]>([]);
  const [draftGeoMeta, setDraftGeoMeta] = useState<Record<string, unknown>>({});
  const [resolvedHintAddress, setResolvedHintAddress] = useState('');

  // Secure map share management state
  const [sharePanelOpen, setSharePanelOpen] = useState(false);
  const [shareAccessMode, setShareAccessMode] = useState<ConfidentialMapAccessMode>('authorized_admin');
  const [sharePasscode, setSharePasscode] = useState('');
  const [shareExpiresDays, setShareExpiresDays] = useState('7');
  const [shareLabel, setShareLabel] = useState('');
  const [creatingShare, setCreatingShare] = useState(false);
  const [shareFormError, setShareFormError] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  const mapFetchSeqRef = useRef(0);
  const mapAddressManuallyEditedRef = useRef(false);
  const shareSectionRef = useRef<HTMLDivElement | null>(null);

  const applySavedMapToDraft = useCallback((data: ConfidentialMapData | null) => {
    if (!data) {
      setDraftCoords(null);
      setDraftPlaqueNumber('');
      setDraftRegistrySection('');
      setDraftPostalCode('');
      setDraftMapAddress('');
      setDraftMapNotes('');
      setDraftParcelPolygon([]);
      setDraftSecondaryMarkers([]);
      setDraftGeoMeta({});
      setResolvedHintAddress('');
      mapAddressManuallyEditedRef.current = false;
      return;
    }
    setDraftCoords(
      data.locationSelected && data.latitude !== null && data.longitude !== null
        ? { lat: data.latitude, lng: data.longitude }
        : null
    );
    setDraftPlaqueNumber(data.plaqueNumber || '');
    setDraftRegistrySection(data.registrySection || '');
    setDraftPostalCode(data.postalCode || '');
    setDraftMapAddress(data.mapAddress || '');
    setDraftMapNotes(data.mapNotes || '');
    setDraftParcelPolygon(Array.isArray(data.parcelPolygon) ? data.parcelPolygon : []);
    setDraftSecondaryMarkers(Array.isArray(data.secondaryMarkers) ? data.secondaryMarkers : []);
    setDraftGeoMeta(
      data.geoMetadata && typeof data.geoMetadata === 'object'
        ? ({ ...data.geoMetadata } as Record<string, unknown>)
        : {}
    );
    setResolvedHintAddress('');
    mapAddressManuallyEditedRef.current = Boolean((data.mapAddress || '').trim());
  }, []);

  const loadDossierMap = useCallback(
    async (propertyId: string) => {
      const seq = ++mapFetchSeqRef.current;
      setMapLoading(true);
      setMapError(null);
      setIsMapEditing(false);
      setSavedMapData(null);
      applySavedMapToDraft(null);
      try {
        const data = await kashanehApi.getAdminConfidentialMap(propertyId);
        if (mapFetchSeqRef.current !== seq) return;
        setSavedMapData(data);
        applySavedMapToDraft(data);
      } catch (err) {
        if (mapFetchSeqRef.current !== seq) return;
        setMapError(err instanceof Error ? err.message : 'خطا در دریافت نقشه محرمانه پرونده');
      } finally {
        if (mapFetchSeqRef.current === seq) {
          setMapLoading(false);
        }
      }
    },
    [applySavedMapToDraft]
  );

  const selectProperty = useCallback(
    (prop: Property) => {
      setSelectedId(prop.id);
      setOwnerName(prop.confidential.ownerName);
      setOwnerPhone(prop.confidential.ownerPhone);
      setExactAddress(prop.confidential.exactAddress);
      setInternalNotes(prop.confidential.internalNotes);
      setNewNegSummary('');
      setSharePanelOpen(false);
      setShareFormError(null);
      void loadDossierMap(prop.id);
    },
    [loadDossierMap]
  );

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [propsRes, logsRes] = await Promise.all([
        kashanehApi.listProperties({ includeAllStatuses: true, pageSize: 100 }),
        kashanehApi.listConfidentialLogs(),
      ]);
      setProperties(propsRes.results);
      setLogs(logsRes);
      const targetProp = propsRes.results.find((p) => p.id === selectedId) || propsRes.results[0];
      if (targetProp) {
        selectProperty(targetProp);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات محرمانه');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedProperty = properties.find((p) => p.id === selectedId);

  const filteredProps = properties.filter(
    (p) =>
      !q.trim() ||
      p.code.toLowerCase().includes(q.trim().toLowerCase()) ||
      p.title.includes(q.trim()) ||
      p.confidential.ownerName.includes(q.trim())
  );

  const handleSaveConfidential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty || !canEditConfidential) return;
    setSaving(true);
    try {
      const nextNegHistory = newNegSummary.trim()
        ? [
            {
              id: `neg-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              summary: newNegSummary.trim(),
              by: user?.fullName ?? 'مدیر سیستم',
            },
            ...selectedProperty.confidential.negotiationHistory,
          ]
        : selectedProperty.confidential.negotiationHistory;

      const updated = await kashanehApi.updateConfidentialInfo(
        selectedProperty.id,
        {
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim(),
          exactAddress: exactAddress.trim(),
          internalNotes: internalNotes.trim(),
          negotiationHistory: nextNegHistory,
        },
        user?.fullName ?? 'مدیر سیستم'
      );

      setProperties((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNewNegSummary('');
      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast('اطلاعات محرمانه ذخیره شد', `پرونده ${updated.code} بروزرسانی گردید.`, 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره اطلاعات',
        err instanceof Error ? err.message : 'بروزرسانی اطلاعات محرمانه انجام نشد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartMapEdit = () => {
    if (!canEditConfidential || !selectedProperty) return;
    applySavedMapToDraft(savedMapData);
    setMapError(null);
    setIsMapEditing(true);
  };

  const handleCancelMapEdit = () => {
    applySavedMapToDraft(savedMapData);
    setMapError(null);
    setIsMapEditing(false);
  };

  const handleSaveMapChanges = async () => {
    if (!selectedProperty || !canEditConfidential) return;
    setSavingMap(true);
    setMapError(null);
    try {
      const updatedMap = await kashanehApi.saveAdminConfidentialMap(selectedProperty.id, {
        latitude: draftCoords ? draftCoords.lat : null,
        longitude: draftCoords ? draftCoords.lng : null,
        clearLocation: !draftCoords,
        plaqueNumber: draftPlaqueNumber.trim(),
        registrySection: draftRegistrySection.trim(),
        postalCode: draftPostalCode.trim(),
        mapAddress: draftMapAddress.trim(),
        mapNotes: draftMapNotes.trim(),
        parcelPolygon: draftParcelPolygon,
        secondaryMarkers: draftSecondaryMarkers,
        geoMetadata: draftGeoMeta,
      });
      setSavedMapData(updatedMap);
      applySavedMapToDraft(updatedMap);
      setIsMapEditing(false);

      // Sync approximate coordinates & confidential metadata in the property list
      setProperties((prev) =>
        prev.map((p) =>
          p.id === selectedProperty.id
            ? {
                ...p,
                locationSelected: updatedMap.locationSelected,
                confidential: {
                  ...p.confidential,
                  latitude: updatedMap.latitude,
                  longitude: updatedMap.longitude,
                  plaqueNumber: updatedMap.plaqueNumber,
                  registrySection: updatedMap.registrySection,
                  postalCode: updatedMap.postalCode,
                  mapAddress: updatedMap.mapAddress,
                  mapNotes: updatedMap.mapNotes,
                  parcelPolygon: updatedMap.parcelPolygon,
                  secondaryMarkers: updatedMap.secondaryMarkers,
                  geoMetadata: updatedMap.geoMetadata,
                  mapUpdatedAt: updatedMap.mapUpdatedAt,
                },
              }
            : p
        )
      );

      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast(
        'نقشه و اطلاعات ثبتی ذخیره و قفل شد',
        `موقعیت نقشه پرونده ${toPersianDigits(selectedProperty.code)} با موفقیت ثبت و قفل گردید.`,
        'success'
      );
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'خطا در ذخیره تغییرات نقشه محرمانه');
    } finally {
      setSavingMap(false);
    }
  };

  const handleMapSearchSelect = (item: GeoSearchResult) => {
    const label = [item.title, item.address].filter(Boolean).join(' - ');
    if (label && (!mapAddressManuallyEditedRef.current || !draftMapAddress.trim())) {
      setDraftMapAddress(label);
    }
    if (label) {
      setResolvedHintAddress(label);
    }
  };

  const handleMapReverseResolved = (res: GeoReverseResult) => {
    const nextAddr = res.formattedAddress?.trim() || '';
    if (nextAddr) {
      setResolvedHintAddress(nextAddr);
      if (!mapAddressManuallyEditedRef.current || !draftMapAddress.trim()) {
        setDraftMapAddress(nextAddr);
      }
    }
    setDraftGeoMeta({
      formattedAddress: res.formattedAddress,
      routeName: res.routeName,
      routeType: res.routeType,
      neighbourhood: res.neighbourhood,
      municipalityZone: res.municipalityZone,
      city: res.city,
      county: res.county,
      state: res.state,
      district: res.district,
      village: res.village,
      place: res.place,
    });
  };

  const handleOpenSharePanel = () => {
    setSharePanelOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          shareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 60);
      }
      return next;
    });
  };

  const handleGenerateRandomPasscode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes, (b) => chars[b % chars.length]).join('');
    setSharePasscode(code);
  };

  const handleCreateShareLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty || !canEditConfidential) return;
    setShareFormError(null);
    if (shareAccessMode === 'passcode_protected' && sharePasscode.trim().length < 4) {
      setShareFormError('برای لینک رمزدار حداقل ۴ کاراکتر کد دسترسی وارد کنید.');
      return;
    }

    setCreatingShare(true);
    try {
      const expDays = shareExpiresDays === 'never' ? null : Number(shareExpiresDays) || 7;
      const created = await kashanehApi.createConfidentialMapShare(selectedProperty.id, {
        accessMode: shareAccessMode,
        passcode: shareAccessMode === 'passcode_protected' ? sharePasscode.trim() : undefined,
        expiresInDays: expDays,
        label: shareLabel.trim(),
      });
      setSavedMapData((prev) =>
        prev
          ? {
              ...prev,
              shareLinks: [created, ...prev.shareLinks],
            }
          : prev
      );
      setSharePasscode('');
      setShareLabel('');
      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast(
        'لینک اشتراک نقشه ایجاد شد',
        shareAccessMode === 'passcode_protected'
          ? 'لینک رمزدار ایجاد شد. کد دسترسی را به صورت امن به گیرنده بدهید.'
          : 'لینک اختصاصی ویژه مدیران مجاز ایجاد گردید.',
        'success'
      );
    } catch (err) {
      setShareFormError(err instanceof Error ? err.message : 'خطا در ایجاد لینک اشتراک گذاری');
    } finally {
      setCreatingShare(false);
    }
  };

  const handleCopyShareUrl = async (share: ConfidentialMapShareLink) => {
    if (!share.sharePath) return;
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${share.sharePath}` : share.sharePath;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareId(share.id);
      window.setTimeout(() => setCopiedShareId((cur) => (cur === share.id ? null : cur)), 2000);
    } catch {
      showToast('خطای کلیپ بورد', 'اجازه کپی خودکار در مرورگر فعال نیست.', 'error');
    }
  };

  const handleToggleShareStatus = async (share: ConfidentialMapShareLink) => {
    if (!canEditConfidential) return;
    setBusyShareId(share.id);
    try {
      const updated = await kashanehApi.toggleConfidentialMapShare(share.id, {
        isActive: !share.isActive,
      });
      setSavedMapData((prev) =>
        prev
          ? {
              ...prev,
              shareLinks: prev.shareLinks.map((s) => (s.id === updated.id ? updated : s)),
            }
          : prev
      );
      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast(
        updated.isActive ? 'لینک فعال شد' : 'دسترسی لینک لغو شد',
        updated.isActive
          ? 'لینک اشتراک دوباره قابل مشاهده است.'
          : 'دسترسی به این لینک بلافاصله مسدود گردید.',
        'success'
      );
    } catch (err) {
      showToast('خطا در تغییر وضعیت لینک', err instanceof Error ? err.message : 'عملیات انجام نشد.', 'error');
    } finally {
      setBusyShareId(null);
    }
  };

  const handleDeleteShareLink = async (share: ConfidentialMapShareLink) => {
    if (!canEditConfidential) return;
    setBusyShareId(share.id);
    try {
      await kashanehApi.deleteConfidentialMapShare(share.id);
      setSavedMapData((prev) =>
        prev
          ? {
              ...prev,
              shareLinks: prev.shareLinks.filter((s) => s.id !== share.id),
            }
          : prev
      );
      const refreshedLogs = await kashanehApi.listConfidentialLogs();
      setLogs(refreshedLogs);
      showToast('لینک اشتراک حذف شد', 'این لینک برای همیشه از سامانه حذف گردید.', 'success');
    } catch (err) {
      showToast('خطا در حذف لینک', err instanceof Error ? err.message : 'حذف انجام نشد.', 'error');
    } finally {
      setBusyShareId(null);
    }
  };

  const activeMapCoords = isMapEditing
    ? draftCoords
    : savedMapData?.locationSelected &&
        savedMapData.latitude !== null &&
        savedMapData.longitude !== null
      ? { lat: savedMapData.latitude, lng: savedMapData.longitude }
      : null;

  return (
    <AdminLayout title="مدیریت اطلاعات محرمانه مالکان" breadcrumb="اطلاعات محرمانه">
      <SeoHead
        title="اطلاعات محرمانه | پنل کاشانه"
        description="مشاهده و ویرایش شماره مالک، نقشه محرمانه پرونده، مشخصات ثبتی، یادداشت های داخلی و سوابق دسترسی."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadData} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 p-4 text-xs leading-6 text-[#0B1F3A] dark:text-[#E2C265]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
            <span>
              تمامی اطلاعات این بخش شامل شماره تماس مالک، آدرس دقیق، مختصات نقشه محرمانه، مشخصات ثبتی و
              یادداشت های مذاکره صرفا در پنل مدیریت نگهداری شده و به هیچ عنوان در صفحات عمومی نمایش داده
              نمی شوند. هرگونه تغییر یا اشتراک گذاری در گزارش دسترسی ثبت می شود.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Property selector */}
            <AdminSection
              title="انتخاب پرونده ملک"
              icon={<Search className="h-4 w-4" />}
              variant="slate"
              persistKey="confidential_selector"
              className="lg:col-span-4"
            >
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="جستجوی کد ملک یا نام مالک..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
                />
              </div>

              <div className="max-h-[460px] space-y-2 overflow-y-auto">
                {filteredProps.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => selectProperty(prop)}
                    className={`w-full cursor-pointer rounded-xl border p-3 text-right transition-colors ${
                      prop.id === selectedId
                        ? 'border-[#C59B27] bg-[#0B1F3A] text-white'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#060F1D] dark:hover:bg-[#11223D]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="tabular-nums">{toPersianDigits(prop.code)}</span>
                      <div className="flex items-center gap-1.5">
                        {prop.locationSelected && (
                          <MapPin
                            className={`h-3.5 w-3.5 ${
                              prop.id === selectedId ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          />
                        )}
                        <Lock className="h-3.5 w-3.5 text-[#C59B27]" />
                      </div>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium">{prop.title}</p>
                    <p
                      className={`mt-1 text-[11px] ${
                        prop.id === selectedId ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      مالک: {prop.confidential.ownerName || 'ثبت نشده'}
                    </p>
                  </button>
                ))}
              </div>
            </AdminSection>

            {/* Confidential Detail Form */}
            <AdminSection
              title={selectedProperty ? `پرونده محرمانه: ${toPersianDigits(selectedProperty.code)}` : 'مشخصات محرمانه مالک'}
              icon={<Lock className="h-4 w-4" />}
              variant="gold"
              persistKey="confidential_form"
              className="lg:col-span-8"
            >
              {selectedProperty ? (
                <form onSubmit={handleSaveConfidential} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div>
                      <span className="text-xs font-bold text-[#C59B27] tabular-nums">
                        {toPersianDigits(selectedProperty.code)}
                      </span>
                      <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                        {selectedProperty.title}
                      </h2>
                    </div>
                    <span className="text-xs text-slate-500">
                      محدوده عمومی: {selectedProperty.district || selectedProperty.city}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="نام و نام خانوادگی مالک"
                      value={ownerName}
                      disabled={!canEditConfidential}
                      onChange={(e) => setOwnerName(e.target.value)}
                    />
                    <Input
                      label="شماره تماس محرمانه مالک"
                      dir="ltr"
                      value={ownerPhone}
                      disabled={!canEditConfidential}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                    />
                  </div>

                  <Input
                    label="آدرس دقیق پلاک و واحد (محرمانه)"
                    value={exactAddress}
                    disabled={!canEditConfidential}
                    onChange={(e) => setExactAddress(e.target.value)}
                  />

                  <Textarea
                    label="یادداشت های داخلی کارشناسان"
                    rows={3}
                    value={internalNotes}
                    disabled={!canEditConfidential}
                    onChange={(e) => setInternalNotes(e.target.value)}
                  />

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                    <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                      ثبت سابقه مذاکره جدید
                    </h3>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={newNegSummary}
                        disabled={!canEditConfidential}
                        onChange={(e) => setNewNegSummary(e.target.value)}
                        placeholder="مثال: توافق اولیه روی قیمت متری ۳۲۰ میلیون تومان..."
                        className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B172A]"
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Plus className="h-3.5 w-3.5" />
                        با ذخیره ثبت می شود
                      </span>
                    </div>

                    {selectedProperty.confidential.negotiationHistory.length > 0 && (
                      <div className="mt-4 space-y-2">
                        {selectedProperty.confidential.negotiationHistory.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-lg bg-white p-2.5 text-xs dark:bg-[#0B172A]"
                          >
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>{item.by}</span>
                              <span dir="ltr" className="tabular-nums">{item.date}</span>
                            </div>
                            <p className="mt-1 text-slate-700 dark:text-slate-200">{item.summary}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {canEditConfidential && (
                    <div className="flex justify-end">
                      <Button type="submit" isLoading={saving}>
                        <Save className="h-4 w-4" />
                        ذخیره اطلاعات محرمانه
                      </Button>
                    </div>
                  )}
                </form>
              ) : (
                <p className="text-sm text-slate-500">یک ملک را از لیست انتخاب کنید.</p>
              )}
            </AdminSection>
          </div>

          {/* Dedicated Per-Dossier Confidential Map & Registration Data Section */}
          {selectedProperty && (
            <AdminSection
              title={`نقشه محرمانه و اطلاعات ثبتی پرونده ${toPersianDigits(selectedProperty.code)}`}
              description="مختصات دقیق، پلاک ثبتی و نشانی مکانی اختصاصی این پرونده در حالت پیش فرض قفل بوده و تنها با کلیک روی «ویرایش نقشه» قابل تغییر است."
              icon={<MapPin className="h-4 w-4" />}
              variant="gold"
              persistKey="confidential_dossier_map"
              headerActions={
                <div className="flex flex-wrap items-center gap-2">
                  {!isMapEditing ? (
                    <>
                      {canEditConfidential && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={mapLoading}
                          onClick={handleStartMapEdit}
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#C59B27]" />
                          ویرایش نقشه
                        </Button>
                      )}
                      {canEditConfidential && (
                        <Button
                          size="sm"
                          variant="gold"
                          disabled={mapLoading}
                          onClick={handleOpenSharePanel}
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          اشتراک گذاری نقشه
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={savingMap}
                        onClick={handleCancelMapEdit}
                      >
                        <X className="h-3.5 w-3.5" />
                        لغو
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        isLoading={savingMap}
                        onClick={() => void handleSaveMapChanges()}
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره تغییرات
                      </Button>
                    </>
                  )}
                </div>
              }
            >
              <div className="space-y-5">
                {/* Explicit Lock/Edit Banner */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
                    isMapEditing
                      ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {isMapEditing ? (
                      <Unlock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Lock className="h-4 w-4 text-[#C59B27]" />
                    )}
                    <span>
                      {isMapEditing
                        ? 'حالت ویرایش فعال است: روی نقشه کلیک کنید، نشانگر را بکشید یا اطلاعات ثبتی را ویرایش نمایید.'
                        : 'نقشه در حالت ثابت و قفل شده قرار دارد و هیچ تغییری ناخواسته روی موقعیت پرونده اعمال نمی شود.'}
                    </span>
                  </div>
                  {savedMapData?.mapUpdatedAt && (
                    <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      آخرین ثبت: {formatDateTimeFa(savedMapData.mapUpdatedAt)}
                    </span>
                  )}
                </div>

                {mapError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{mapError}</span>
                  </div>
                )}

                <InteractiveLocationMap
                  province={savedMapData?.province || selectedProperty.province || 'آذربایجان شرقی'}
                  city={savedMapData?.city || selectedProperty.city || 'تبریز'}
                  district={savedMapData?.district || selectedProperty.district || ''}
                  address={
                    isMapEditing
                      ? draftMapAddress
                      : savedMapData?.mapAddress || `${selectedProperty.city}، ${selectedProperty.district}`
                  }
                  resolvedAddressLabel={resolvedHintAddress}
                  coordinates={activeMapCoords}
                  locationSelected={Boolean(activeMapCoords)}
                  approximateMode={false}
                  pickerMode={isMapEditing}
                  locked={!isMapEditing}
                  searchable={isMapEditing}
                  autoReverseOnPick={isMapEditing}
                  enableBoundaryOverlay={true}
                  boundaryPolygon={isMapEditing ? draftParcelPolygon : savedMapData?.parcelPolygon ?? []}
                  onBoundaryPolygonChange={isMapEditing ? setDraftParcelPolygon : undefined}
                  polygonLabel="محدوده ثبتی پلاک"
                  allowPolygonDraw={isMapEditing}
                  secondaryMarkers={isMapEditing ? draftSecondaryMarkers : savedMapData?.secondaryMarkers ?? []}
                  onSecondaryMarkersChange={isMapEditing ? setDraftSecondaryMarkers : undefined}
                  allowSecondaryMarkers={isMapEditing}
                  allowMeasurement={true}
                  allowRouting={true}
                  loadingLocation={mapLoading}
                  focusLabel={`نقشه اختصاصی پرونده ${toPersianDigits(selectedProperty.code)}`}
                  mapHeightClass="h-72 sm:h-80 md:h-96"
                  onPickCoordinates={(coords) => setDraftCoords(coords)}
                  onClearLocation={() => setDraftCoords(null)}
                  onSelectSearchResult={handleMapSearchSelect}
                  onReverseAddressResolved={handleMapReverseResolved}
                />

                {isMapEditing ? (
                  <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#060F1D]/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                        ویرایش نشانی و مشخصات ثبتی پرونده
                      </h3>
                      {resolvedHintAddress && resolvedHintAddress !== draftMapAddress && (
                        <button
                          type="button"
                          onClick={() => {
                            mapAddressManuallyEditedRef.current = false;
                            setDraftMapAddress(resolvedHintAddress);
                          }}
                          className="cursor-pointer rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#C59B27]/20 dark:text-[#E2C265]"
                        >
                          جایگزینی نشانی پیشنهادی نقشه
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Input
                        label="پلاک ثبتی / فرعی"
                        value={draftPlaqueNumber}
                        onChange={(e) => setDraftPlaqueNumber(e.target.value)}
                        placeholder="مثال: فرعی ۱۲۴ از اصلی ۱۸"
                      />
                      <Input
                        label="بخش / حوزه ثبتی"
                        value={draftRegistrySection}
                        onChange={(e) => setDraftRegistrySection(e.target.value)}
                        placeholder="مثال: بخش ۴ ثبتی تبریز"
                      />
                      <Input
                        label="کد پستی"
                        dir="ltr"
                        value={draftPostalCode}
                        onChange={(e) => setDraftPostalCode(e.target.value)}
                        placeholder="5157912345"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label="مختصات"
                        dir="ltr"
                        value={
                          draftCoords ? formatCoordinatesPair(draftCoords.lat, draftCoords.lng, 6) : ''
                        }
                        placeholder="38.096200, 46.273800"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            setDraftCoords(null);
                            return;
                          }
                          const parsed = parseCoordinatesInput(raw);
                          if (parsed) {
                            setDraftCoords(parsed);
                          }
                        }}
                      />
                      <Input
                        label="نشانی مکانی نقشه (اختصاصی پرونده)"
                        value={draftMapAddress}
                        onChange={(e) => {
                          mapAddressManuallyEditedRef.current = true;
                          setDraftMapAddress(e.target.value);
                        }}
                        placeholder="نشانی دقیق یا شناسایی شده از نقشه..."
                      />
                    </div>

                    <Textarea
                      label="توضیحات محرمانه نقشه و نحوه دسترسی به ملک"
                      rows={2}
                      value={draftMapNotes}
                      onChange={(e) => setDraftMapNotes(e.target.value)}
                      placeholder="توضیحات بازدید، دسترسی کوچه، کد ورودی یا نکات کارشناسی..."
                    />

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" disabled={savingMap} onClick={handleCancelMapEdit}>
                        <X className="h-3.5 w-3.5" />
                        لغو و بازگردانی
                      </Button>
                      <Button variant="gold" size="sm" isLoading={savingMap} onClick={() => void handleSaveMapChanges()}>
                        <Save className="h-3.5 w-3.5" />
                        ذخیره تغییرات و قفل نقشه
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <p className="text-[11px] text-slate-500">پلاک ثبتی / فرعی</p>
                      <p className="mt-1 font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                        {savedMapData?.plaqueNumber ? toPersianDigits(savedMapData.plaqueNumber) : 'ثبت نشده'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <p className="text-[11px] text-slate-500">بخش / حوزه ثبتی</p>
                      <p className="mt-1 font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                        {savedMapData?.registrySection ? toPersianDigits(savedMapData.registrySection) : 'ثبت نشده'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500">کد پستی</p>
                        {savedMapData?.postalCode && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(savedMapData.postalCode);
                              showToast('کپی شد', 'کد پستی در حافظه کپی شد.', 'success');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                          >
                            <Copy className="h-3 w-3" />
                            کپی
                          </button>
                        )}
                      </div>
                      <p dir="ltr" className="mt-1 text-right font-mono font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                        {savedMapData?.postalCode || 'ثبت نشده'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500">مختصات</p>
                        {savedMapData?.locationSelected &&
                          savedMapData.latitude !== null &&
                          savedMapData.longitude !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                const pair = formatCoordinatesPair(
                                  savedMapData.latitude,
                                  savedMapData.longitude,
                                  6
                                );
                                void navigator.clipboard.writeText(pair);
                                showToast('کپی شد', 'مختصات در حافظه کپی شد.', 'success');
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                            >
                              <Copy className="h-3 w-3" />
                              کپی
                            </button>
                          )}
                      </div>
                      <p dir="ltr" className="mt-1 text-right font-mono font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                        {savedMapData?.locationSelected &&
                        savedMapData.latitude !== null &&
                        savedMapData.longitude !== null
                          ? formatCoordinatesPair(savedMapData.latitude, savedMapData.longitude, 6)
                          : 'ثبت نشده'}
                      </p>
                    </div>
                    {(savedMapData?.mapAddress || savedMapData?.mapNotes) && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2 lg:col-span-4 dark:border-slate-800 dark:bg-[#060F1D]">
                        {savedMapData.mapAddress && (
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-slate-500">نشانی مکانی نقشه: </span>
                              <span className="font-medium text-slate-800 dark:text-slate-100">
                                {savedMapData.mapAddress}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(
                                  normalizeAddressForCopy(savedMapData.mapAddress)
                                );
                                showToast('کپی شد', 'نشانی با ترتیب صحیح اعداد کپی شد.', 'success');
                              }}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0B1F3A] hover:underline dark:text-[#E2C265]"
                            >
                              <Copy className="h-3 w-3" />
                              کپی آدرس
                            </button>
                          </div>
                        )}
                        {savedMapData.mapNotes && (
                          <div className={savedMapData.mapAddress ? 'mt-1.5' : ''}>
                            <span className="text-[11px] text-slate-500">توضیحات نقشه: </span>
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {savedMapData.mapNotes}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Secure Map Sharing Management Panel */}
                {(sharePanelOpen || (savedMapData?.shareLinks?.length ?? 0) > 0) && (
                  <div
                    ref={shareSectionRef}
                    className="space-y-4 rounded-2xl border border-[#C59B27]/40 bg-slate-50/70 p-4 dark:border-[#C59B27]/30 dark:bg-[#060F1D]/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Share2 className="h-4 w-4 text-[#C59B27]" />
                        <div>
                          <h3 className="text-xs font-extrabold text-[#0B1F3A] dark:text-[#E2C265]">
                            لینک های اشتراک گذاری امن نقشه پرونده
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            در لینک های اشتراکی تنها موقعیت نقشه و مشخصات ثبتی نمایش داده می شود و نام و شماره مالک مخفی می ماند.
                          </p>
                        </div>
                      </div>
                      {canEditConfidential && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSharePanelOpen((p) => !p)}
                        >
                          {sharePanelOpen ? 'بستن فرم ساخت لینک' : 'ساخت لینک جدید'}
                        </Button>
                      )}
                    </div>

                    {sharePanelOpen && canEditConfidential && (
                      <form
                        onSubmit={handleCreateShareLink}
                        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]"
                      >
                        {shareFormError && (
                          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{shareFormError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <Select
                            label="نحوه کنترل دسترسی"
                            value={shareAccessMode}
                            onChange={(e) =>
                              setShareAccessMode(
                                e.target.value === 'passcode_protected'
                                  ? 'passcode_protected'
                                  : 'authorized_admin'
                              )
                            }
                          >
                            <option value="authorized_admin">فقط مدیران و کارشناسان مجاز (ورود مدیریتی)</option>
                            <option value="passcode_protected">لینک رمزدار با کد دسترسی اختصاصی</option>
                          </Select>

                          <Select
                            label="مدت اعتبار لینک"
                            value={shareExpiresDays}
                            onChange={(e) => setShareExpiresDays(e.target.value)}
                          >
                            <option value="1">۱ روز</option>
                            <option value="7">۷ روز</option>
                            <option value="30">۳۰ روز</option>
                            <option value="90">۹۰ روز</option>
                            <option value="never">بدون انقضای خودکار</option>
                          </Select>

                          <Input
                            label="عنوان یادآوری لینک (اختیاری)"
                            value={shareLabel}
                            onChange={(e) => setShareLabel(e.target.value)}
                            placeholder="مثال: ارسال برای کارشناس ارزیاب"
                          />
                        </div>

                        {shareAccessMode === 'passcode_protected' && (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                            <div className="flex-1">
                              <Input
                                label="کد دسترسی لینک (حداقل ۴ کاراکتر)"
                                dir="ltr"
                                value={sharePasscode}
                                onChange={(e) => setSharePasscode(e.target.value)}
                                placeholder="مثال: KSH-4829"
                              />
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleGenerateRandomPasscode}
                              className="h-11 shrink-0"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-[#C59B27]" />
                              تولید کد تصادفی
                            </Button>
                          </div>
                        )}

                        <div className="flex justify-end">
                          <Button type="submit" variant="gold" size="sm" isLoading={creatingShare}>
                            <Link2 className="h-3.5 w-3.5" />
                            ایجاد لینک امن اشتراک گذاری
                          </Button>
                        </div>
                      </form>
                    )}

                    {(savedMapData?.shareLinks?.length ?? 0) === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        هنوز لینک اشتراک گذاری فعالی برای نقشه این پرونده ساخته نشده است.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {savedMapData?.shareLinks.map((share) => {
                          const unavailable = !share.isActive || share.isExpired;
                          return (
                            <div
                              key={share.id}
                              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#0B172A]"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-[#0B1F3A] dark:text-white">
                                    {share.label || (share.accessMode === 'passcode_protected' ? 'لینک رمزدار نقشه' : 'لینک مدیریتی نقشه')}
                                  </span>
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {share.accessMode === 'passcode_protected' ? 'رمزدار' : 'ویژه مدیران مجاز'}
                                  </span>
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                      !share.isActive
                                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                        : share.isExpired
                                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    }`}
                                  >
                                    {!share.isActive ? 'لغو شده' : share.isExpired ? 'منقضی شده' : 'فعال'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                  <span>بازدید: {toPersianDigits(share.viewCount)}</span>
                                  {share.createdByName && <span>ایجادکننده: {share.createdByName}</span>}
                                  {share.expiresAt && <span>انقضا: {formatDateTimeFa(share.expiresAt)}</span>}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={unavailable || !share.sharePath}
                                  onClick={() => void handleCopyShareUrl(share)}
                                >
                                  {copiedShareId === share.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 text-[#C59B27]" />
                                  )}
                                  {copiedShareId === share.id ? 'کپی شد' : 'کپی لینک'}
                                </Button>

                                {canEditConfidential && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busyShareId === share.id}
                                      onClick={() => void handleToggleShareStatus(share)}
                                    >
                                      {busyShareId === share.id ? (
                                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                      ) : share.isActive ? (
                                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                                      ) : (
                                        <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                                      )}
                                      {share.isActive ? 'لغو دسترسی' : 'فعال سازی'}
                                    </Button>

                                    <button
                                      type="button"
                                      disabled={busyShareId === share.id}
                                      onClick={() => void handleDeleteShareLink(share)}
                                      aria-label="حذف دائم لینک"
                                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      حذف
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </AdminSection>
          )}

          {/* Confidential Access Logs */}
          <AdminSection
            title="گزارش دسترسی و تغییرات اطلاعات محرمانه"
            icon={<ShieldCheck className="h-4 w-4" />}
            variant="default"
            persistKey="confidential_logs"
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">زمان</th>
                    <th className="px-4 py-3">کاربر</th>
                    <th className="px-4 py-3">کد ملک</th>
                    <th className="px-4 py-3">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 tabular-nums text-slate-500">
                        {formatDateTimeFa(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                        {log.actor}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#C59B27] tabular-nums">
                        {toPersianDigits(log.propertyCode)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{log.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSection>
        </div>
      )}
    </AdminLayout>
  );
}
