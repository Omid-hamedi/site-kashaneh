"""Pricing normalization, validation per deal type, and public output shaping (Toman)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from apps.core.constants import CURRENCY_CODE, CURRENCY_UNIT


@dataclass(frozen=True)
class ValidatedPricing:
    price: int
    deposit: int
    monthly_rent: int
    price_per_meter: int
    partnership_terms: dict[str, Any]


def validate_and_normalize_pricing(
    *,
    deal_type: str,
    price: int | None = 0,
    deposit: int | None = 0,
    monthly_rent: int | None = 0,
    price_per_meter: int | None = None,
    area: int | None = None,
    land_area: int | None = None,
    partnership_terms: dict[str, Any] | None = None,
) -> ValidatedPricing:
    """
    Validate deal-specific pricing without fabricating fake default prices.
    All monetary values are stored uniformly in Toman (IRT).
    """
    p_val = int(price or 0)
    d_val = int(deposit or 0)
    r_val = int(monthly_rent or 0)
    explicit_ppm = int(price_per_meter) if price_per_meter is not None else None
    terms = dict(partnership_terms or {})

    if p_val < 0 or d_val < 0 or r_val < 0 or (explicit_ppm is not None and explicit_ppm < 0):
        raise ValueError("مبالغ مالی نمی توانند منفی باشند.")

    effective_area = area or land_area or 0

    if deal_type in {"sale", "presale"}:
        if p_val <= 0 and explicit_ppm and explicit_ppm > 0 and effective_area > 0:
            p_val = explicit_ppm * effective_area
        if p_val <= 0:
            raise ValueError("در معاملات خرید و پیش خرید، مبلغ پیشنهادی باید بزرگ تر از صفر باشد.")
        if d_val > 0 or r_val > 0:
            raise ValueError("در معاملات خرید و پیش خرید نباید ودیعه یا اجاره ماهانه ثبت شود.")
        ppm = (
            explicit_ppm
            if explicit_ppm is not None and explicit_ppm > 0
            else (round(p_val / effective_area) if effective_area > 0 else 0)
        )
        return ValidatedPricing(
            price=p_val, deposit=0, monthly_rent=0, price_per_meter=ppm, partnership_terms={}
        )

    if deal_type == "mortgage":
        if d_val <= 0:
            raise ValueError("در رهن کامل، مبلغ ودیعه باید بزرگ تر از صفر باشد.")
        if r_val > 0 or p_val > 0:
            raise ValueError("در رهن کامل فقط مبلغ رهن کامل مجاز است (اجاره و قیمت خرید باید صفر باشند).")
        return ValidatedPricing(
            price=0, deposit=d_val, monthly_rent=0, price_per_meter=0, partnership_terms={}
        )

    if deal_type == "rent":
        if r_val <= 0 and d_val <= 0:
            raise ValueError("در رهن و اجاره حداقل یکی از مبالغ ودیعه یا اجاره ماهانه باید بزرگ تر از صفر باشد.")
        if p_val > 0:
            raise ValueError("در معامله رهن و اجاره نباید قیمت فروش ثبت شود.")
        return ValidatedPricing(
            price=0, deposit=d_val, monthly_rent=r_val, price_per_meter=0, partnership_terms={}
        )

    if deal_type == "partnership":
        owner_share = terms.get("owner_share_percent")
        builder_share = terms.get("builder_share_percent")
        if owner_share is not None and (float(owner_share) < 0 or float(owner_share) > 100):
            raise ValueError("درصد سهم مالک در مشارکت باید بین ۰ تا ۱۰۰ باشد.")
        if builder_share is not None and (float(builder_share) < 0 or float(builder_share) > 100):
            raise ValueError("درصد سهم سازنده در مشارکت باید بین ۰ تا ۱۰۰ باشد.")
        if p_val <= 0 and explicit_ppm and explicit_ppm > 0 and effective_area > 0:
            p_val = explicit_ppm * effective_area
        ppm = (
            explicit_ppm
            if explicit_ppm is not None and explicit_ppm > 0
            else (round(p_val / effective_area) if (p_val > 0 and effective_area > 0) else 0)
        )
        return ValidatedPricing(
            price=p_val, deposit=0, monthly_rent=0, price_per_meter=ppm, partnership_terms=terms
        )

    raise ValueError(f"نوع معامله نامعتبر است: {deal_type}")


def format_public_pricing_payload(
    *,
    deal_type: str,
    price: int,
    deposit: int,
    monthly_rent: int,
    price_per_meter: int,
    partnership_terms: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return deal-specific pricing structure for public API consumers."""
    base: dict[str, Any] = {
        "currency": CURRENCY_CODE,
        "currency_unit": CURRENCY_UNIT,
        "deal_type": deal_type,
    }
    if deal_type in {"sale", "presale"}:
        base.update({"price": price, "price_per_meter": price_per_meter})
    elif deal_type == "mortgage":
        base.update({"deposit": deposit})
    elif deal_type == "rent":
        base.update({"deposit": deposit, "monthly_rent": monthly_rent})
    elif deal_type == "partnership":
        base.update(
            {
                "price": price,
                "price_per_meter": price_per_meter,
                "partnership_terms": partnership_terms or {},
            }
        )
    return base
