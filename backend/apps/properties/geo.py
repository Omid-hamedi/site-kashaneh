"""Coordinate validation and coarsening preventing inference of exact property location from public API."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


def validate_coordinates(
    lat: float | int | str | Decimal | None,
    lng: float | int | str | Decimal | None,
) -> tuple[Decimal, Decimal]:
    """
    Validate geographic coordinates (latitude in [-90, 90], longitude in [-180, 180])
    and normalize to 6 decimal places for exact admin storage.
    """
    if lat is None or lng is None or str(lat).strip() == "" or str(lng).strip() == "":
        raise ValueError("هر دو مقدار عرض جغرافیایی (latitude) و طول جغرافیایی (longitude) الزامی هستند.")

    try:
        lat_dec = Decimal(str(lat).strip())
        lng_dec = Decimal(str(lng).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("فرمت عددی مختصات جغرافیایی نامعتبر است.") from exc

    if not lat_dec.is_finite() or not lng_dec.is_finite():
        raise ValueError("مختصات جغرافیایی باید مقدار عددی معتبر باشد.")

    if lat_dec < Decimal("-90") or lat_dec > Decimal("90"):
        raise ValueError("عرض جغرافیایی (latitude) باید بین ۹۰- تا ۹۰+ درجه باشد.")

    if lng_dec < Decimal("-180") or lng_dec > Decimal("180"):
        raise ValueError("طول جغرافیایی (longitude) باید بین ۱۸۰- تا ۱۸۰+ درجه باشد.")

    return (
        lat_dec.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP),
        lng_dec.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP),
    )


def coarsen_coordinates(
    lat: float | Decimal | None, lng: float | Decimal | None
) -> tuple[Decimal | None, Decimal | None]:
    """
    Quantize exact coordinates to a ~1.1 km coarse grid (2 decimal places) so public API
    cannot pinpoint exact street, alley, or building plaque.
    """
    if lat is None or lng is None:
        return None, None
    lat_dec = Decimal(str(lat)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    lng_dec = Decimal(str(lng)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return lat_dec, lng_dec
