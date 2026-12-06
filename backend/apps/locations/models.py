"""Location models restricted to East Azerbaijan with Tabriz as default city."""
from __future__ import annotations

from django.db import models

from apps.core.models import UUIDTimeStampedModel


class Province(UUIDTimeStampedModel):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=80, unique=True, allow_unicode=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_provinces"
        verbose_name = "استان"
        verbose_name_plural = "استان ها"

    def __str__(self) -> str:
        return self.name


class City(UUIDTimeStampedModel):
    province = models.ForeignKey(Province, on_delete=models.PROTECT, related_name="cities")
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=80, allow_unicode=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_cities"
        verbose_name = "شهر"
        verbose_name_plural = "شهرها"
        constraints = [
            models.UniqueConstraint(fields=("province", "name"), name="uniq_city_in_province"),
            models.UniqueConstraint(fields=("province", "slug"), name="uniq_city_slug_in_province"),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.province.name})"


class District(UUIDTimeStampedModel):
    city = models.ForeignKey(City, on_delete=models.PROTECT, related_name="districts")
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=120, allow_unicode=True)
    description = models.TextField(blank=True)
    center_approx_lat = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    center_approx_lng = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    is_featured = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "kashaneh_districts"
        verbose_name = "محله"
        verbose_name_plural = "محله ها"
        constraints = [
            models.UniqueConstraint(fields=("city", "name"), name="uniq_district_in_city"),
            models.UniqueConstraint(fields=("city", "slug"), name="uniq_district_slug_in_city"),
        ]

    def __str__(self) -> str:
        return f"{self.name} - {self.city.name}"
