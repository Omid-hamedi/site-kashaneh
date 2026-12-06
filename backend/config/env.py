"""Environment parsing and validation helpers for Kashaneh central config."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Iterable


def load_dotenv_file(env_path: Path) -> None:
    """Load key=value pairs from a .env file into os.environ without overwriting existing vars."""
    if not env_path.exists() or not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def env_str(key: str, default: str = "") -> str:
    return os.environ.get(key, default).strip()


def env_bool(key: str, default: bool = False) -> bool:
    raw = os.environ.get(key)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def env_int(key: str, default: int) -> int:
    raw = os.environ.get(key)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError as exc:
        raise ValueError(f"Environment variable {key} must be an integer, got: {raw!r}") from exc


def env_float(key: str, default: float) -> float:
    raw = os.environ.get(key)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw.strip())
    except ValueError as exc:
        raise ValueError(f"Environment variable {key} must be a float, got: {raw!r}") from exc


def env_list(key: str, default: Iterable[str] = ()) -> list[str]:
    raw = os.environ.get(key)
    if raw is None:
        return list(default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def is_placeholder_value(value: str) -> bool:
    upper = value.strip().upper()
    return (
        not upper
        or upper.startswith("CHANGE_ME")
        or upper.startswith("MY_")
        or ".EXAMPLE.INVALID" in upper
        or upper.endswith("@EXAMPLE.INVALID")
    )


def mask_secret(value: str, visible_tail: int = 4) -> str:
    """Mask sensitive secrets before showing them in admin settings or diagnostics."""
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    if is_placeholder_value(cleaned):
        return "PLACEHOLDER_NOT_CONFIGURED"
    if len(cleaned) <= visible_tail + 2:
        return "*" * len(cleaned)
    return f"{'*' * (len(cleaned) - visible_tail)}{cleaned[-visible_tail:]}"
