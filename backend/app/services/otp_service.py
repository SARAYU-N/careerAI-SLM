"""
One-time password (OTP) helpers for email-verified password changes.

OTPs are stored hashed in MongoDB (`password_otps` collection).
"""

from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import datetime, timedelta
from typing import Optional

from app.core.database import get_db
from app.core.security import hash_password, verify_password

logger = logging.getLogger(__name__)

OTP_LENGTH = 6
OTP_TTL_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_REQUEST_COOLDOWN_SECONDS = 60
OTP_MAX_REQUESTS_PER_HOUR = 5


def generate_otp(length: int = OTP_LENGTH) -> str:
    """Numeric OTP with leading zeros preserved."""
    upper = 10**length
    return str(secrets.randbelow(upper)).zfill(length)


def generate_temp_password(length: int = 12) -> str:
    """URL-safe temporary password for first-time login."""
    # Exclude ambiguous characters
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _hash_otp(otp: str) -> str:
    # bcrypt via existing helper (expects password-like strings)
    return hash_password(otp)


def _sha_email(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()


async def _rate_limit_ok(db, email: str) -> Optional[str]:
    """Return an error message if rate-limited, else None."""
    now = datetime.utcnow()
    record = await db["password_otps"].find_one({"email": email.strip().lower()})
    if not record:
        return None

    last_sent = record.get("sent_at")
    if last_sent and (now - last_sent).total_seconds() < OTP_REQUEST_COOLDOWN_SECONDS:
        wait = int(OTP_REQUEST_COOLDOWN_SECONDS - (now - last_sent).total_seconds())
        return f"Please wait {max(1, wait)} second(s) before requesting another code."

    # Count recent sends stored on the document
    window_start = now - timedelta(hours=1)
    recent = record.get("request_timestamps") or []
    recent = [t for t in recent if isinstance(t, datetime) and t >= window_start]
    if len(recent) >= OTP_MAX_REQUESTS_PER_HOUR:
        return "Too many verification codes requested. Try again in an hour."
    return None


async def create_and_store_otp(email: str, purpose: str) -> str:
    """
    Create a fresh OTP for `email` + `purpose`, persist hash, return plaintext OTP.
    Raises ValueError on rate limit.
    """
    db = get_db()
    email = email.strip().lower()
    err = await _rate_limit_ok(db, email)
    if err:
        raise ValueError(err)

    otp = generate_otp()
    now = datetime.utcnow()
    existing = await db["password_otps"].find_one({"email": email})
    recent = []
    if existing:
        window_start = now - timedelta(hours=1)
        recent = [
            t for t in (existing.get("request_timestamps") or [])
            if isinstance(t, datetime) and t >= window_start
        ]
    recent.append(now)

    doc = {
        "email": email,
        "purpose": purpose,
        "otp_hash": _hash_otp(otp),
        "expires_at": now + timedelta(minutes=OTP_TTL_MINUTES),
        "attempts": 0,
        "used": False,
        "sent_at": now,
        "request_timestamps": recent,
        "updated_at": now,
        "created_at": existing.get("created_at", now) if existing else now,
    }
    await db["password_otps"].update_one({"email": email}, {"$set": doc}, upsert=True)
    logger.info("OTP created for %s purpose=%s", email, purpose)
    return otp


async def verify_otp(email: str, otp: str, purpose: str, *, consume: bool = True) -> bool:
    """
    Verify OTP. On success (and consume=True), mark used so it cannot be reused.
    Raises ValueError with a safe user-facing message on failure.
    """
    db = get_db()
    email = email.strip().lower()
    otp = (otp or "").strip()

    record = await db["password_otps"].find_one({"email": email})
    if not record or record.get("used"):
        raise ValueError("Invalid or expired verification code.")

    if record.get("purpose") != purpose:
        raise ValueError("Invalid or expired verification code.")

    if record.get("expires_at") and record["expires_at"] < datetime.utcnow():
        raise ValueError("Verification code has expired. Request a new one.")

    attempts = int(record.get("attempts") or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        raise ValueError("Too many incorrect attempts. Request a new code.")

    if not verify_password(otp, record["otp_hash"]):
        await db["password_otps"].update_one(
            {"_id": record["_id"]},
            {"$inc": {"attempts": 1}, "$set": {"updated_at": datetime.utcnow()}},
        )
        remaining = OTP_MAX_ATTEMPTS - attempts - 1
        if remaining <= 0:
            raise ValueError("Too many incorrect attempts. Request a new code.")
        raise ValueError(f"Incorrect verification code. {remaining} attempt(s) left.")

    if consume:
        await db["password_otps"].update_one(
            {"_id": record["_id"]},
            {"$set": {"used": True, "updated_at": datetime.utcnow()}},
        )
    return True
