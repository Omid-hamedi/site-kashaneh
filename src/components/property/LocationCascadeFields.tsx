import React, { useEffect, useId, useMemo, useState } from 'react';
import { Input } from '../ui/FormControls';
import { kashanehApi } from '../../services/kashanehApi';
import type { GeoDivisionItem } from '../../types/kashaneh';

const TABRIZ_COMMON_DISTRICTS = [
  'ولیعصر',
  'رشدیه',
  'ایل گلی',
  'شاهگلی',
  'زعفرانیه',
  'آبرسان',
  'باغمیشه',
  'نصر',
  'مرزداران',
  'منظریه',
  'فرشته',
  'میرداماد',
  'گلشهر',
  'سردرود',
  'باسمنج',
  'لاله',
  'ابوریحان',
  'شهناز',
  'چایکنار',
  'پاستور',
  'ارتش',
  'گلکار',
];

interface LocationCascadeFieldsProps {
  province: string;
  city: string;
  district: string;
  onProvinceChange: (value: string, isManual?: boolean) => void;
  onCityChange: (value: string, isManual?: boolean) => void;
  onDistrictChange: (value: string, isManual?: boolean) => void;
  provinceError?: string;
  cityError?: string;
  districtError?: string;
  provinceLabel?: string;
  cityLabel?: string;
  districtLabel?: string;
  showDistrict?: boolean;
  knownDistricts?: string[];
  className?: string;
}

export function LocationCascadeFields({
  province,
  city,
  district,
  onProvinceChange,
  onCityChange,
  onDistrictChange,
  provinceError,
  cityError,
  districtError,
  provinceLabel = 'استان',
  cityLabel = 'شهر',
  districtLabel = 'محله',
  showDistrict = true,
  knownDistricts = [],
  className = 'grid gap-4 sm:grid-cols-3',
}: LocationCascadeFieldsProps) {
  const uid = useId();
  const provinceListId = `kashaneh-prov-${uid}`;
  const cityListId = `kashaneh-city-${uid}`;
  const districtListId = `kashaneh-dist-${uid}`;

  const [provinces, setProvinces] = useState<GeoDivisionItem[]>([]);
  const [cities, setCities] = useState<GeoDivisionItem[]>([]);
  const [apiDistricts, setApiDistricts] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    kashanehApi
      .listIranProvinces()
      .then((rows) => {
        if (active && Array.isArray(rows)) setProvinces(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const matchedProvince = provinces.find(
      (p) => p.name.trim() === province.trim()
    );
    const provinceKey = (matchedProvince?.id || province || '').trim();
    if (!provinceKey) {
      setCities([]);
      return () => {
        active = false;
      };
    }
    kashanehApi
      .listIranCities(provinceKey)
      .then((rows) => {
        if (active && Array.isArray(rows)) setCities(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [province, provinces]);

  useEffect(() => {
    if (!showDistrict) return;
    let active = true;
    kashanehApi
      .listLocations()
      .then((locs) => {
        if (!active || !Array.isArray(locs)) return;
        const normCity = city.trim();
        const collected: string[] = [];
        for (const loc of locs) {
          if (normCity && loc.city && loc.city.trim() !== normCity) continue;
          if (loc.name) collected.push(loc.name.trim());
          if (Array.isArray(loc.districts)) {
            for (const d of loc.districts) {
              if (d && d.trim()) collected.push(d.trim());
            }
          }
        }
        setApiDistricts(collected);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [city, showDistrict]);

  const districtOptions = useMemo(() => {
    const merged = new Set<string>();
    for (const d of knownDistricts) {
      if (d?.trim()) merged.add(d.trim());
    }
    for (const d of apiDistricts) {
      if (d?.trim()) merged.add(d.trim());
    }
    if (!city.trim() || city.trim() === 'تبریز') {
      for (const d of TABRIZ_COMMON_DISTRICTS) {
        merged.add(d);
      }
    }
    return Array.from(merged);
  }, [knownDistricts, apiDistricts, city]);

  return (
    <div className={className}>
      <div>
        <Input
          label={provinceLabel}
          list={provinceListId}
          value={province}
          error={provinceError}
          onChange={(e) => {
            const next = e.target.value;
            onProvinceChange(next, true);
          }}
          placeholder="انتخاب یا تایپ استان..."
        />
        <datalist id={provinceListId}>
          {provinces.map((p) => (
            <option key={p.id || p.name} value={p.name} />
          ))}
        </datalist>
      </div>

      <div>
        <Input
          label={cityLabel}
          list={cityListId}
          value={city}
          error={cityError}
          onChange={(e) => {
            const next = e.target.value;
            onCityChange(next, true);
          }}
          placeholder="انتخاب یا تایپ شهر..."
        />
        <datalist id={cityListId}>
          {cities.map((c) => (
            <option key={c.id || c.name} value={c.name} />
          ))}
        </datalist>
      </div>

      {showDistrict && (
        <div>
          <Input
            label={districtLabel}
            list={districtListId}
            value={district}
            error={districtError}
            onChange={(e) => {
              const next = e.target.value;
              onDistrictChange(next, true);
            }}
            placeholder="انتخاب یا تایپ محله جدید..."
          />
          <datalist id={districtListId}>
            {districtOptions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  );
}
