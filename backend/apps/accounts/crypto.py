"""Cryptographic primitives for phone normalization, OTP hashing, TOTP, and encryption."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re
import secrets
import struct
import time

PERSIAN_TO_LATIN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
IRAN_MOBILE_REGEX = re.compile(r"^09\d{9}$")


def normalize_iran_phone(raw_phone: str) -> str:
    """Normalize Iranian mobile phone numbers to 09xxxxxxxxx or raise ValueError."""
    cleaned = (raw_phone or "").translate(PERSIAN_TO_LATIN_DIGITS)
    cleaned = re.sub(r"[\s\-()]+", "", cleaned)
    if cleaned.startswith("+98"):
        cleaned = "0" + cleaned[3:]
    elif cleaned.startswith("0098"):
        cleaned = "0" + cleaned[4:]
    elif cleaned.startswith("98") and len(cleaned) == 12:
        cleaned = "0" + cleaned[2:]
    elif cleaned.startswith("9") and len(cleaned) == 10:
        cleaned = "0" + cleaned

    if not IRAN_MOBILE_REGEX.match(cleaned):
        raise ValueError("شماره تلفن همراه باید با ۰۹ شروع شود و ۱۱ رقم معتبر داشته باشد.")
    return cleaned


GENERAL_PHONE_REGEX = re.compile(r"^0\d{7,12}$")


def normalize_general_phone(raw_phone: str, *, allow_blank: bool = False) -> str:
    """Normalize digits-only phone numbers starting with 0 and up to 13 digits."""
    cleaned = (raw_phone or "").translate(PERSIAN_TO_LATIN_DIGITS)
    cleaned = re.sub(r"[\s\-()]+", "", cleaned)
    if not cleaned:
        if allow_blank:
            return ""
        raise ValueError("شماره تلفن نمی تواند خالی باشد.")
    if not cleaned.isdigit():
        raise ValueError("شماره تلفن فقط باید شامل ارقام عددی باشد.")
    if not cleaned.startswith("0"):
        raise ValueError("شماره تلفن باید با صفر (۰) شروع شود.")
    if len(cleaned) > 13 or len(cleaned) < 8:
        raise ValueError("شماره تلفن باید بین ۸ تا ۱۳ رقم داشته باشد.")
    return cleaned


def mask_phone_number(phone: str) -> str:
    if len(phone) < 7:
        return "****"
    return f"{phone[:4]}***{phone[-4:]}"


def mask_ip_address(ip: str | None) -> str:
    if not ip:
        return ""
    if "." in ip:
        parts = ip.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.*.*"
    if ":" in ip:
        parts = ip.split(":")
        return ":".join(parts[:3]) + ":*:*"
    return "***"


def generate_numeric_otp(length: int = 6) -> str:
    return "".join(str(secrets.randbelow(10)) for _ in range(length))


def hash_otp_code(phone: str, purpose: str, code: str, pepper: str) -> str:
    """Return salted HMAC-SHA256 digest of OTP so plaintext OTP is never stored."""
    salt = secrets.token_hex(16)
    msg = f"{salt}:{phone}:{purpose}:{code}".encode("utf-8")
    digest = hmac.new(pepper.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"{salt}${digest}"


def verify_otp_hash(phone: str, purpose: str, code: str, stored_hash: str, pepper: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected_digest = stored_hash.split("$", 1)
    msg = f"{salt}:{phone}:{purpose}:{code}".encode("utf-8")
    actual_digest = hmac.new(pepper.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(actual_digest, expected_digest)


def hash_recovery_code(raw_code: str, pepper: str) -> str:
    normalized = raw_code.strip().upper()
    salt = secrets.token_hex(12)
    digest = hmac.new(
        pepper.encode("utf-8"), f"{salt}:{normalized}".encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return f"{salt}${digest}"


def verify_recovery_code(raw_code: str, stored_hash: str, pepper: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    normalized = raw_code.strip().upper()
    actual = hmac.new(
        pepper.encode("utf-8"), f"{salt}:{normalized}".encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(actual, expected)


def generate_recovery_codes(count: int = 8) -> list[str]:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    codes: list[str] = []
    for _ in range(count):
        part1 = "".join(secrets.choice(alphabet) for _ in range(4))
        part2 = "".join(secrets.choice(alphabet) for _ in range(4))
        codes.append(f"{part1}-{part2}")
    return codes


def _derive_fernet_key_bytes(raw_key: str) -> bytes:
    """Normalize an arbitrary string key or valid 32-byte Fernet key into 32 bytes."""
    raw = (raw_key or "").encode("utf-8")
    try:
        decoded = base64.urlsafe_b64decode(raw)
        if len(decoded) == 32:
            return decoded
    except Exception:
        pass
    return hashlib.sha256(raw).digest()


def encrypt_totp_secret(secret_b32: str, key: str) -> str:
    """Encrypt TOTP secret using Fernet (or authenticated stream fallback if cryptography is absent)."""
    key_bytes = _derive_fernet_key_bytes(key)
    try:
        from cryptography.fernet import Fernet

        fernet = Fernet(base64.urlsafe_b64encode(key_bytes))
        return "fernet:" + fernet.encrypt(secret_b32.encode("utf-8")).decode("ascii")
    except ImportError:
        nonce = os.urandom(16)
        enc_key = hashlib.sha256(b"enc:" + key_bytes + nonce).digest()
        mac_key = hashlib.sha256(b"mac:" + key_bytes + nonce).digest()
        plain = secret_b32.encode("utf-8")
        keystream = hashlib.pbkdf2_hmac("sha256", enc_key, nonce, 1, dklen=len(plain))
        cipher = bytes(a ^ b for a, b in zip(plain, keystream, strict=True))
        tag = hmac.new(mac_key, nonce + cipher, hashlib.sha256).digest()
        blob = base64.urlsafe_b64encode(nonce + tag + cipher).decode("ascii")
        return "hmacbox:" + blob


def decrypt_totp_secret(token: str, key: str) -> str:
    key_bytes = _derive_fernet_key_bytes(key)
    if token.startswith("fernet:"):
        from cryptography.fernet import Fernet

        fernet = Fernet(base64.urlsafe_b64encode(key_bytes))
        return fernet.decrypt(token[7:].encode("ascii")).decode("utf-8")
    if token.startswith("hmacbox:"):
        raw = base64.urlsafe_b64decode(token[8:].encode("ascii"))
        nonce, tag, cipher = raw[:16], raw[16:48], raw[48:]
        enc_key = hashlib.sha256(b"enc:" + key_bytes + nonce).digest()
        mac_key = hashlib.sha256(b"mac:" + key_bytes + nonce).digest()
        expected_tag = hmac.new(mac_key, nonce + cipher, hashlib.sha256).digest()
        if not hmac.compare_digest(tag, expected_tag):
            raise ValueError("کلید رمزگشایی TOTP نامعتبر است.")
        keystream = hashlib.pbkdf2_hmac("sha256", enc_key, nonce, 1, dklen=len(cipher))
        plain = bytes(a ^ b for a, b in zip(cipher, keystream, strict=True))
        return plain.decode("utf-8")
    raise ValueError("فرمت رمزنگاری TOTP نامعتبر است.")


def generate_totp_base32_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def compute_totp_code(secret_b32: str, for_time: int | None = None, step: int = 30, digits: int = 6) -> str:
    padded = secret_b32.upper() + "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode(padded, casefold=True)
    counter = int((for_time if for_time is not None else time.time()) // step)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10**digits)).zfill(digits)


def verify_totp_code(
    secret_b32: str,
    code: str,
    window: int = 1,
    for_time: int | None = None,
    step: int = 30,
) -> bool:
    cleaned = (code or "").strip().translate(PERSIAN_TO_LATIN_DIGITS)
    if not cleaned.isdigit() or len(cleaned) != 6:
        return False
    now = int(for_time if for_time is not None else time.time())
    for delta in range(-window, window + 1):
        candidate = compute_totp_code(secret_b32, for_time=now + delta * step, step=step)
        if hmac.compare_digest(cleaned, candidate):
            return True
    return False


def build_totp_provisioning_uri(secret_b32: str, username: str, issuer: str = "Kashaneh") -> str:
    return (
        f"otpauth://totp/{issuer}:{username}"
        f"?secret={secret_b32}&issuer={issuer}&algorithm=SHA1&digits=6&period=30"
    )
