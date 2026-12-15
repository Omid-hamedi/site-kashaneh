"""Deterministic 13-point SEO analyzer, duplicate detector, auto-suggest, and alt-text auditor."""
from __future__ import annotations

import re
from typing import Any

from apps.core.constants import CATEGORY_BY_SLUG, DEAL_TYPE_LABELS_FA
from apps.media_files.models import PropertyMedia
from apps.properties.models import Property


def _format_toman_plain(val: int | float | None) -> str:
    if not val or val <= 0:
        return "توافقی"
    return f"{int(val):,} تومان"


def analyze_seo_payload(
    *,
    title: str,
    description: str,
    keywords: list[str] | None = None,
    slug: str = "",
    og_title: str = "",
    og_description: str = "",
    og_image_url: str = "",
    schema_type: str = "RealEstateListing",
    schema_enabled: bool = True,
    canonical_url: str = "",
    images: list[dict[str, Any]] | None = None,
    property_id: str | None = None,
    content_text: str = "",
    catalog_rows: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Compute real deterministic SEO score (0..100), checklist, keyword stats,
    image alt audit, and cross-site duplicate title/description/slug alerts.
    """
    clean_title = (title or "").strip()
    clean_desc = (description or "").strip()
    clean_slug = (slug or "").strip()
    clean_keywords = [str(k).strip() for k in (keywords or []) if str(k).strip()]
    clean_og_title = (og_title or "").strip()
    clean_og_desc = (og_description or "").strip()
    clean_og_img = (og_image_url or "").strip()
    img_list = images or []

    checks: list[dict[str, Any]] = []

    # 1. Meta Title length (30..65 chars optimal, >0 acceptable partially)
    t_len = len(clean_title)
    if 30 <= t_len <= 65:
        t_pts, t_ok, t_msg = 15, True, "طول عنوان سئو استاندارد (۳۰ تا ۶۵ کاراکتر) است."
    elif 15 <= t_len < 30 or 65 < t_len <= 80:
        t_pts, t_ok, t_msg = 9, False, f"طول عنوان ({t_len} کاراکتر) نزدیک به بازه استاندارد ۳۰ تا ۶۵ کاراکتر تنظیم شود."
    elif t_len > 0:
        t_pts, t_ok, t_msg = 4, False, f"طول عنوان ({t_len} کاراکتر) خیلی کوتاه یا بیش از حد طولانی است."
    else:
        t_pts, t_ok, t_msg = 0, False, "عنوان سئو وارد نشده است."
    checks.append(
        {"id": "title_length", "label": "طول استاندارد عنوان سئو", "passed": t_ok, "points": t_pts, "max_points": 15, "suggestion": t_msg}
    )

    # 2. Meta Description length (110..165 chars optimal)
    d_len = len(clean_desc)
    if 110 <= d_len <= 165:
        d_pts, d_ok, d_msg = 15, True, "توضیحات متا در بازه استاندارد ۱۱۰ تا ۱۶۵ کاراکتر است."
    elif 60 <= d_len < 110 or 165 < d_len <= 220:
        d_pts, d_ok, d_msg = 9, False, f"توضیحات متا ({d_len} کاراکتر) بهتر است بین ۱۱۰ تا ۱۶۵ کاراکتر باشد."
    elif d_len > 0:
        d_pts, d_ok, d_msg = 4, False, f"توضیحات متا ({d_len} کاراکتر) کوتاه است یا در نتایج گوگل بریده می شود."
    else:
        d_pts, d_ok, d_msg = 0, False, "توضیحات متا (Meta Description) ثبت نشده است."
    checks.append(
        {"id": "description_length", "label": "طول استاندارد توضیحات متا", "passed": d_ok, "points": d_pts, "max_points": 15, "suggestion": d_msg}
    )

    # 3. Keywords setup (>= 2 tags)
    if len(clean_keywords) >= 3:
        k_pts, k_ok, k_msg = 10, True, f"{len(clean_keywords)} کلیدواژه هدفمند تعریف شده است."
    elif len(clean_keywords) >= 1:
        k_pts, k_ok, k_msg = 6, False, "توصیه می شود حداقل ۳ کلیدواژه مرتبط تعریف کنید."
    else:
        k_pts, k_ok, k_msg = 0, False, "حداقل ۲ تا ۵ کلیدواژه سئو اضافه کنید."
    checks.append(
        {"id": "keywords_count", "label": "کلیدواژه های سئو", "passed": k_ok, "points": k_pts, "max_points": 10, "suggestion": k_msg}
    )

    # 4. Keyword placement in title/description/body
    haystack = f"{clean_title} {clean_desc} {content_text}".lower()
    matched_kws = [kw for kw in clean_keywords if kw.lower() in haystack]
    primary_kw = clean_keywords[0] if clean_keywords else ""
    in_title = bool(primary_kw and primary_kw.lower() in clean_title.lower())
    in_desc = bool(primary_kw and primary_kw.lower() in clean_desc.lower())
    if clean_keywords and in_title and in_desc:
        kp_pts, kp_ok, kp_msg = 10, True, "کلیدواژه اصلی هم در عنوان و هم در توضیحات متا حضور دارد."
    elif matched_kws:
        kp_pts, kp_ok, kp_msg = 6, False, "کلیدواژه اصلی را هم در عنوان سئو و هم در توضیحات متا بیاورید."
    elif clean_keywords:
        kp_pts, kp_ok, kp_msg = 2, False, "کلیدواژه های انتخابی در متن عنوان و توضیحات دیده نمی شوند."
    else:
        kp_pts, kp_ok, kp_msg = 0, False, "ابتدا کلیدواژه اصلی را مشخص کنید تا حضور آن سنجیده شود."
    checks.append(
        {"id": "keyword_presence", "label": "حضور کلیدواژه اصلی در متا", "passed": kp_ok, "points": kp_pts, "max_points": 10, "suggestion": kp_msg}
    )

    # 5. Slug quality
    slug_has_bad_chars = bool(clean_slug and re.search(r"[\s?#&/\\]", clean_slug))
    if clean_slug and not slug_has_bad_chars and len(clean_slug) >= 3:
        s_pts, s_ok, s_msg = 10, True, "نشانی یکتای URL (Slug) تمیز و خوانا است."
    elif clean_slug:
        s_pts, s_ok, s_msg = 4, False, "در Slug نباید فاصله یا کاراکترهای خاص وجود داشته باشد (فقط خط تیره و حروف)."
    else:
        s_pts, s_ok, s_msg = 0, False, "نشانی URL اختصاصی (Slug) ثبت نشده است."
    checks.append(
        {"id": "slug_quality", "label": "ساختار استاندارد Slug", "passed": s_ok, "points": s_pts, "max_points": 10, "suggestion": s_msg}
    )

    # 6. Open Graph readiness
    og_parts = sum([bool(clean_og_title or clean_title), bool(clean_og_desc or clean_desc), bool(clean_og_img)])
    if og_parts == 3:
        og_pts, og_ok, og_msg = 10, True, "عنوان، توضیح و تصویر Open Graph برای اشتراک گذاری کامل است."
    elif og_parts >= 2:
        og_pts, og_ok, og_msg = 6, False, "برای نمایش بهتر در تلگرام و شبکه های اجتماعی تصویر یا عنوان OG را تکمیل کنید."
    else:
        og_pts, og_ok, og_msg = 2, False, "تنظیمات Open Graph ناقص است."
    checks.append(
        {"id": "open_graph", "label": "کارت اشتراک گذاری Open Graph", "passed": og_ok, "points": og_pts, "max_points": 10, "suggestion": og_msg}
    )

    # 7. Schema.org & Canonical
    if schema_enabled and (schema_type or "").strip():
        sc_pts, sc_ok, sc_msg = 10, True, f"نشانه گذاری ساختاریافته Schema ({schema_type}) فعال است."
    else:
        sc_pts, sc_ok, sc_msg = 0, False, "Schema Markup برای نمایش غنی گوگل فعال شود."
    checks.append(
        {"id": "schema_markup", "label": "داده ساختاریافته Schema.org", "passed": sc_ok, "points": sc_pts, "max_points": 10, "suggestion": sc_msg}
    )

    # 8. Image Alt Text Audit
    total_imgs = len(img_list)
    with_alt = sum(
        1
        for img in img_list
        if str(img.get("alt") or img.get("alt_text") or "").strip()
        and str(img.get("alt") or img.get("alt_text") or "").strip() != "تصویر ملک"
    )
    if total_imgs == 0:
        alt_pts, alt_ok, alt_msg = 5, False, "تصویری برای ارزیابی متن جایگزین (Alt) وجود ندارد."
    elif with_alt == total_imgs:
        alt_pts, alt_ok, alt_msg = 10, True, f"هر {total_imgs} تصویر دارای متن Alt توصیفی هستند."
    else:
        missing_count = total_imgs - with_alt
        alt_pts = max(2, round((with_alt / total_imgs) * 10))
        alt_ok = False
        alt_msg = f"{missing_count} تصویر از {total_imgs} تصویر فاقد متن Alt توصیفی است."
    checks.append(
        {"id": "image_alt_coverage", "label": "پوشش متن Alt تصاویر", "passed": alt_ok, "points": alt_pts, "max_points": 10, "suggestion": alt_msg}
    )

    # 9. Cross-site Duplicate Title / Description / Slug check
    duplicates: list[dict[str, str]] = []
    if catalog_rows is None:
        qs = Property.objects.filter(is_deleted=False)
        if property_id:
            qs = qs.exclude(id=property_id)
        rows = [
            {
                "id": str(p.id),
                "code": p.code,
                "title": p.title,
                "seo_title": p.seo_title or p.title,
                "seo_description": p.seo_description or p.description,
                "slug": p.slug,
            }
            for p in qs.only("id", "code", "title", "seo_title", "seo_description", "description", "slug")[:500]
        ]
    else:
        rows = [r for r in catalog_rows if str(r.get("id") or "") != str(property_id or "")]

    title_norm = clean_title.lower()
    desc_norm = clean_desc.lower()
    slug_norm = clean_slug.lower()
    for row in rows:
        r_title = str(row.get("seo_title") or row.get("title") or "").strip().lower()
        r_desc = str(row.get("seo_description") or "").strip().lower()
        r_slug = str(row.get("slug") or "").strip().lower()
        code_str = str(row.get("code") or "")
        if title_norm and r_title == title_norm:
            duplicates.append({"field": "title", "code": code_str, "matchTitle": str(row.get("title") or ""), "message": f"عنوان تکراری با ملک {code_str}"})
        if desc_norm and len(desc_norm) >= 30 and r_desc == desc_norm:
            duplicates.append({"field": "description", "code": code_str, "matchTitle": str(row.get("title") or ""), "message": f"توضیحات متا تکراری با ملک {code_str}"})
        if slug_norm and r_slug == slug_norm:
            duplicates.append({"field": "slug", "code": code_str, "matchTitle": str(row.get("title") or ""), "message": f"نشانی Slug تکراری با ملک {code_str}"})

    if not duplicates:
        dup_pts, dup_ok, dup_msg = 10, True, "عنوان، توضیحات و Slug در مقایسه با سایر آگهی ها یکتا است."
    else:
        dup_pts, dup_ok, dup_msg = 0, False, f"{len(duplicates)} مورد تکراری در مقایسه با سایر فایل ها شناسایی شد."
    checks.append(
        {"id": "uniqueness", "label": "یکتا بودن عنوان، متا و Slug", "passed": dup_ok, "points": dup_pts, "max_points": 10, "suggestion": dup_msg}
    )

    total_score = max(0, min(100, sum(c["points"] for c in checks)))
    word_count = len(re.findall(r"\S+", f"{clean_desc} {content_text}"))
    kw_density = 0.0
    if primary_kw and word_count > 0:
        occurrences = f"{clean_desc} {content_text}".lower().count(primary_kw.lower())
        kw_density = round((occurrences / word_count) * 100, 2)

    return {
        "score": total_score,
        "grade": "excellent" if total_score >= 80 else "good" if total_score >= 55 else "needs_work",
        "title_length": t_len,
        "description_length": d_len,
        "word_count": word_count,
        "keyword_count": len(clean_keywords),
        "primary_keyword_density": kw_density,
        "images_total": total_imgs,
        "images_with_alt": with_alt,
        "duplicate_issues": duplicates[:20],
        "checks": checks,
        "canonical_effective": canonical_url.strip(),
    }


def suggest_property_seo(
    *,
    title: str = "",
    category: str = "apartment",
    deal_type: str = "sale",
    city: str = "تبریز",
    district: str = "",
    area: int | float | None = None,
    land_area: int | float | None = None,
    price: int | float | None = None,
    deposit: int | float | None = None,
    monthly_rent: int | float | None = None,
    code: str = "",
    title_pattern: str = "",
    description_pattern: str = "",
) -> dict[str, Any]:
    cat_def = CATEGORY_BY_SLUG.get(category)
    cat_label = cat_def.title_fa if cat_def else "ملک"
    deal_label = DEAL_TYPE_LABELS_FA.get(deal_type, "معامله")
    size_val = int(area or land_area or 0)
    size_part = f"{size_val} متری" if size_val > 0 else ""
    district_clean = district.strip()
    city_clean = (city or "تبریز").strip()

    if deal_type in {"rent", "mortgage"}:
        if deal_type == "mortgage":
            price_text = f"رهن کامل {_format_toman_plain(deposit)}"
        else:
            price_text = f"ودیعه {_format_toman_plain(deposit)} و اجاره {_format_toman_plain(monthly_rent)}"
    else:
        price_text = f"قیمت {_format_toman_plain(price)}"

    suggested_title = f"{deal_label} {cat_label} {size_part} {f'در {district_clean}' if district_clean else ''} {city_clean} | کاشانه"
    suggested_title = re.sub(r"\s+", " ", suggested_title).strip()
    if len(suggested_title) > 65 and title.strip():
        suggested_title = f"{title.strip()[:48]} | املاک کاشانه"

    suggested_desc = (
        f"{deal_label} {cat_label} {size_part} در محدوده {district_clean or city_clean} {city_clean}"
        f"{f' با کد {code}' if code else ''}. {price_text}. "
        f"مشاهده تصاویر واقعی، مشخصات فنی و هماهنگی بازدید در املاک کاشانه."
    )
    suggested_desc = re.sub(r"\s+", " ", suggested_desc).strip()[:160]

    raw_slug_parts = [deal_type, category, str(size_val) if size_val > 0 else "", code.lower() if code else ""]
    suggested_slug = "-".join([p for p in raw_slug_parts if p]) or "kashaneh-property"

    keywords = [
        f"{deal_label} {cat_label} {city_clean}",
        f"{cat_label} {district_clean}" if district_clean else f"{cat_label} {city_clean}",
        f"املاک کاشانه {city_clean}",
        f"{deal_label} ملک {district_clean or city_clean}",
    ]
    keywords = [re.sub(r"\s+", " ", k).strip() for k in keywords if k.strip()]

    return {
        "seo_title": suggested_title,
        "seo_description": suggested_desc,
        "seo_keywords": keywords,
        "slug": suggested_slug,
        "og_title": suggested_title,
        "og_description": suggested_desc,
        "schema_type": "RealEstateListing",
    }


def bulk_update_media_alts(*, updates: list[dict[str, Any]]) -> dict[str, Any]:
    updated = 0
    for item in updates[:200]:
        mid = item.get("id") or item.get("media_id")
        alt = str(item.get("alt") or item.get("alt_text") or "").strip()[:220]
        if not mid:
            continue
        count = PropertyMedia.objects.filter(id=mid).update(alt_text=alt)
        updated += count
    return {"updated_count": updated}
