"""View deduplication and admin property/sales/views analytics and export services."""
from __future__ import annotations

import csv
import io
from datetime import date
from typing import Any

from django.conf import settings
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Q, Sum
from django.utils import timezone

from django.db.models.functions import TruncDate

from apps.accounts.models import CustomerUser
from apps.core.jalali import format_jalali_date
from apps.requests_flow.models import CustomerAdRequest
from apps.favorites_compare.models import Favorite
from apps.properties.models import Property

from .fingerprint import compute_viewer_fingerprint_hash, sanitize_csv_cell
from .models import PropertyViewEvent


def extract_client_ip(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return str(request.META.get("REMOTE_ADDR") or "unknown")


def record_property_view(
    *, prop: Property, ip_address: str, user_agent: str
) -> bool:
    """
    Record at most one view per visitor fingerprint per 24h calendar day (Asia/Tehran),
    with a short Redis burst guard before touching PostgreSQL.
    Returns True only when a new unique daily view incremented Property.views_count.
    """
    fp_hash = compute_viewer_fingerprint_hash(
        ip_address=ip_address,
        user_agent=user_agent,
        pepper=getattr(settings, "SECRET_KEY", "kashaneh"),
    )
    view_day = timezone.localdate()
    burst_key = f"kashaneh:view_dedup:{prop.id}:{view_day.isoformat()}:{fp_hash[:24]}"
    try:
        if cache.get(burst_key):
            return False
    except Exception:
        pass

    try:
        with transaction.atomic():
            _, created = PropertyViewEvent.objects.get_or_create(
                property=prop,
                viewer_fingerprint_hash=fp_hash,
                view_date=view_day,
            )
            if created:
                Property.objects.filter(id=prop.id).update(views_count=F("views_count") + 1)
    except IntegrityError:
        created = False

    try:
        cache.set(burst_key, 1, timeout=3600)
    except Exception:
        pass
    return created


def build_analytics_overview(*, start_date: date, end_date: date) -> dict[str, Any]:
    all_props = Property.objects.filter(is_deleted=False)
    status_rows = dict(
        all_props.values_list("status").annotate(c=Count("id")).values_list("status", "c")
    )
    status_counts = {
        choice: status_rows.get(choice, 0) for choice in Property.Status.values
    }

    total_views_all_time = all_props.aggregate(total=Sum("views_count"))["total"] or 0
    period_events = PropertyViewEvent.objects.filter(
        view_date__gte=start_date, view_date__lte=end_date
    )
    period_unique_views = period_events.count()

    period_props = all_props.filter(
        created_at__date__gte=start_date, created_at__date__lte=end_date
    )

    category_breakdown = list(
        all_props.values("category__slug", "category__title_fa")
        .annotate(count=Count("id"), views=Sum("views_count"))
        .order_by("-count")
    )
    deal_breakdown = list(
        all_props.values("deal_type")
        .annotate(count=Count("id"), total_price_sum=Sum("price"))
        .order_by("-count")
    )

    sold_qs = all_props.filter(status=Property.Status.SOLD)
    rented_qs = all_props.filter(status=Property.Status.RENTED)
    sales_and_rent_summary = {
        "sold_count_total": sold_qs.count(),
        "sold_value_toman_total": sold_qs.aggregate(total=Sum("price"))["total"] or 0,
        "rented_count_total": rented_qs.count(),
        "period_new_listings": period_props.count(),
        "period_sold_count": sold_qs.filter(
            updated_at__date__gte=start_date, updated_at__date__lte=end_date
        ).count(),
        "period_rented_count": rented_qs.filter(
            updated_at__date__gte=start_date, updated_at__date__lte=end_date
        ).count(),
    }

    top_properties = list(
        all_props.select_related("category", "city")
        .annotate(
            period_views=Count(
                "view_events",
                filter=Q(
                    view_events__view_date__gte=start_date,
                    view_events__view_date__lte=end_date,
                ),
            )
        )
        .order_by("-views_count", "-period_views")[:10]
    )

    top_list = [
        {
            "id": str(p.id),
            "code": p.code,
            "title": p.title,
            "category": p.category.title_fa,
            "deal_type": p.deal_type,
            "status": p.status,
            "is_featured": p.is_featured,
            "views_count": p.views_count,
            "period_views": p.period_views,
        }
        for p in top_properties
    ]

    registered_users_count = CustomerUser.objects.count()
    all_requests = CustomerAdRequest.objects.filter(is_deleted=False)
    total_requests_count = all_requests.count()
    pending_requests_count = all_requests.filter(
        status=CustomerAdRequest.Status.PENDING_REVIEW
    ).count()

    listings_by_day = {
        row["day"]: row["count"]
        for row in period_props.annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(count=Count("id"))
    }
    views_by_day = {
        row["view_date"]: row["count"]
        for row in period_events.values("view_date").annotate(count=Count("id"))
    }
    all_days = sorted(set(listings_by_day.keys()) | set(views_by_day.keys()))
    time_series = [
        {
            "date": d.isoformat(),
            "jalali_label": format_jalali_date(d, numeric=True),
            "listings": listings_by_day.get(d, 0),
            "views": views_by_day.get(d, 0),
        }
        for d in all_days
    ]

    return {
        "range": {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "start_jalali": format_jalali_date(start_date, numeric=True),
            "end_jalali": format_jalali_date(end_date, numeric=True),
        },
        "totals": {
            "total_properties": all_props.count(),
            "active_properties": status_counts.get(Property.Status.ACTIVE, 0),
            "inactive_properties": status_counts.get(Property.Status.INACTIVE, 0),
            "registered_users_count": registered_users_count,
            "total_requests_count": total_requests_count,
            "pending_requests_count": pending_requests_count,
            "featured_properties": all_props.filter(is_featured=True).count(),
            "sold_properties": status_counts.get(Property.Status.SOLD, 0),
            "rented_properties": status_counts.get(Property.Status.RENTED, 0),
            "archived_properties": status_counts.get(Property.Status.ARCHIVED, 0),
            "pending_deletion_properties": status_counts.get(Property.Status.PENDING_DELETION, 0),
            "total_views": total_views_all_time,
            "period_unique_views": period_unique_views,
            "total_favorites": Favorite.objects.count(),
        },
        "status_counts": status_counts,
        "sales_and_rent_summary": sales_and_rent_summary,
        "category_breakdown": category_breakdown,
        "deal_breakdown": deal_breakdown,
        "time_series": time_series,
        "top_viewed_properties": top_list,
    }


def build_property_analytics_detail(
    *, prop: Property, start_date: date, end_date: date
) -> dict[str, Any]:
    daily_rows = list(
        PropertyViewEvent.objects.filter(
            property=prop, view_date__gte=start_date, view_date__lte=end_date
        )
        .values("view_date")
        .annotate(unique_views=Count("id"))
        .order_by("view_date")
    )
    daily_series = [
        {"date": r["view_date"].isoformat(), "unique_views": r["unique_views"]}
        for r in daily_rows
    ]
    return {
        "property_id": str(prop.id),
        "code": prop.code,
        "title": prop.title,
        "status": prop.status,
        "total_views": prop.views_count,
        "period_unique_views": sum(item["unique_views"] for item in daily_series),
        "favorites_count": Favorite.objects.filter(property=prop).count(),
        "range": {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
        },
        "daily_series": daily_series,
    }


def export_analytics_rows(*, start_date: date, end_date: date) -> list[dict[str, Any]]:
    """Return exportable analytics rows (strictly excluding confidential owner/location fields)."""
    props = (
        Property.objects.filter(is_deleted=False).select_related("category", "city", "district")
        .annotate(
            period_views=Count(
                "view_events",
                filter=Q(
                    view_events__view_date__gte=start_date,
                    view_events__view_date__lte=end_date,
                ),
            )
        )
        .order_by("-views_count", "-created_at")
    )
    return [
        {
            "code": p.code,
            "title": p.title,
            "category": p.category.title_fa,
            "deal_type": p.deal_type,
            "status": p.status,
            "is_featured": p.is_featured,
            "city": p.city.name,
            "district": p.district.name if p.district else "",
            "area": p.area or p.land_area or 0,
            "price": p.price,
            "deposit": p.deposit,
            "monthly_rent": p.monthly_rent,
            "views_count": p.views_count,
            "period_views": p.period_views,
            "created_at": p.created_at.isoformat(),
        }
        for p in props
    ]


def render_analytics_csv(*, rows: list[dict[str, Any]]) -> bytes:
    buf = io.StringIO()
    headers = [
        "code",
        "title",
        "category",
        "deal_type",
        "status",
        "is_featured",
        "city",
        "district",
        "area",
        "price",
        "deposit",
        "monthly_rent",
        "views_count",
        "period_views",
        "created_at",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([sanitize_csv_cell(row.get(h, "")) for h in headers])
    return ("\ufeff" + buf.getvalue()).encode("utf-8")
