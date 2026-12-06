"""Pure-Python real estate commission tariff calculator (configurable rates from DB)."""
from __future__ import annotations

from dataclasses import dataclass

from apps.core.constants import DEAL_TYPE_LABELS_FA


@dataclass(frozen=True)
class CommissionResult:
    deal_type: str
    deal_type_label: str
    base_commission_toman: int
    tax_toman: int
    total_commission_toman: int
    per_party_toman: int
    parties_count: int
    applied_sale_percent_rate: float
    applied_rent_month_factor: float
    applied_tax_percent: float


def compute_commission_breakdown(
    *,
    deal_type: str,
    sale_percent_rate: float,
    rent_month_factor: float,
    tax_percent: float,
    price: int = 0,
    deposit: int = 0,
    monthly_rent: int = 0,
    parties_count: int = 2,
) -> CommissionResult:
    """Calculate transparent commission breakdown in Toman using configured tariff rates."""
    if deal_type not in DEAL_TYPE_LABELS_FA:
        raise ValueError(f"نوع معامله نامعتبر است: {deal_type}")
    if price < 0 or deposit < 0 or monthly_rent < 0:
        raise ValueError("مبالغ واردشده برای محاسبه کمیسیون نمی توانند منفی باشند.")
    if sale_percent_rate < 0 or rent_month_factor < 0 or tax_percent < 0:
        raise ValueError("نرخ های تعرفه کمیسیون نمی توانند منفی باشند.")
    if parties_count not in (1, 2):
        raise ValueError("تعداد طرفین معامله باید ۱ یا ۲ باشد.")

    if deal_type in {"sale", "presale", "partnership"}:
        if price <= 0:
            raise ValueError("برای محاسبه کمیسیون فروش/پیش خرید/مشارکت مبلغ کل باید مثبت باشد.")
        base = round(price * (float(sale_percent_rate) / 100.0))
    elif deal_type == "mortgage":
        if deposit <= 0:
            raise ValueError("برای محاسبه کمیسیون رهن کامل مبلغ ودیعه باید مثبت باشد.")
        # Standard equivalent monthly rent conversion (3% per million / month)
        equivalent_monthly = deposit * 0.03
        base = round(equivalent_monthly * float(rent_month_factor))
    else:  # rent
        if deposit == 0 and monthly_rent == 0:
            raise ValueError("برای محاسبه کمیسیون اجاره حداقل یکی از مبالغ ودیعه یا اجاره باید مثبت باشد.")
        equivalent_monthly = monthly_rent + (deposit * 0.03)
        base = round(equivalent_monthly * float(rent_month_factor))

    tax = round(base * (float(tax_percent) / 100.0))
    total = base + tax
    per_party = round(total / parties_count)

    return CommissionResult(
        deal_type=deal_type,
        deal_type_label=DEAL_TYPE_LABELS_FA[deal_type],
        base_commission_toman=base,
        tax_toman=tax,
        total_commission_toman=total,
        per_party_toman=per_party,
        parties_count=parties_count,
        applied_sale_percent_rate=float(sale_percent_rate),
        applied_rent_month_factor=float(rent_month_factor),
        applied_tax_percent=float(tax_percent),
    )
