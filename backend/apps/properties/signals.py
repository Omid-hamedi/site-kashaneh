"""ORM signals keeping dynamic search range and location caches synchronized."""
from __future__ import annotations

from django.core.cache import cache
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from apps.locations.models import City, District

from .models import DynamicFieldDefinition, DynamicFieldOption, Property


def _invalidate_search_caches(**kwargs) -> None:
    try:
        cache.delete_many(["kashaneh:filter_ranges:v1", "kashaneh:locations_meta:v1"])
    except Exception:
        pass


@receiver(post_save, sender=Property)
@receiver(post_delete, sender=Property)
def invalidate_on_property_change(sender, **kwargs) -> None:
    _invalidate_search_caches()


@receiver(post_save, sender=DynamicFieldOption)
@receiver(post_delete, sender=DynamicFieldOption)
def invalidate_on_option_change(sender, **kwargs) -> None:
    _invalidate_search_caches()


@receiver(post_save, sender=DynamicFieldDefinition)
@receiver(post_delete, sender=DynamicFieldDefinition)
def invalidate_on_field_change(sender, **kwargs) -> None:
    _invalidate_search_caches()


@receiver(post_save, sender=City)
@receiver(post_delete, sender=City)
@receiver(post_save, sender=District)
@receiver(post_delete, sender=District)
def invalidate_on_location_change(sender, **kwargs) -> None:
    _invalidate_search_caches()
