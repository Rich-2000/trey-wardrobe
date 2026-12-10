"""Password hashing (Argon2id), JWT issuing/verification and admin dependency."""
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from bson import ObjectId
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import settings
from .db import db

_ph = PasswordHasher(time_cost=3, memory_cost=64 * 1024, parallelism=2)
_bearer = HTTPBearer(auto_error=False)

# A precomputed hash used to equalise timing when the email does not exist.
_DUMMY_HASH = _ph.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str | None) -> bool:
    try:
        return _ph.verify(hashed or _DUMMY_HASH, password) and hashed is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_policy_errors(password: str) -> list[str]:
    errs = []
    if len(password) < 10:
        errs.append("at least 10 characters")
    if not any(c.isupper() for c in password):
        errs.append("an uppercase letter")
    if not any(c.islower() for c in password):
        errs.append("a lowercase letter")
    if not any(c.isdigit() for c in password):
        errs.append("a number")
    return errs


def create_access_token(admin_id: str, email: str, token_version: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": admin_id,
        "email": email,
        "ver": token_version,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES),
        "jti": secrets.token_hex(8),
        "typ": "access",
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "sub", "iat"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    if payload.get("typ") != "access":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    return payload


async def admin_from_token(token: str) -> Dict[str, Any]:
    payload = decode_token(token)
    try:
        oid = ObjectId(payload["sub"])
    except Exception:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    admin = await db().admins.find_one({"_id": oid, "is_active": True})
    # token_version lets us revoke all tokens (logout everywhere / password change)
    if not admin or admin.get("token_version", 0) != payload.get("ver"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session revoked")
    return admin


async def require_admin(
    request: Request, creds: HTTPAuthorizationCredentials | None = Depends(_bearer)
) -> Dict[str, Any]:
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    admin = await admin_from_token(creds.credentials)
    request.state.admin = admin
    return admin


# ---------------- order live-tracking tokens ----------------
# Issued only after a customer proves ownership (reference + phone). Lets the browser
# subscribe to that one order's live updates without resending the phone number.
TRACK_TTL = 24 * 3600


def make_track_token(order_id: str, ttl: int = TRACK_TTL) -> str:
    exp = int(time.time()) + ttl
    msg = f"track:{order_id}:{exp}".encode()
    sig = hmac.new(settings.JWT_SECRET.encode(), msg, hashlib.sha256).hexdigest()[:40]
    return f"{order_id}.{exp}.{sig}"


def read_track_token(token: str) -> str | None:
    """Returns the order id if the token is genuine and unexpired, else None."""
    try:
        order_id, exp_s, sig = token.split(".")
        exp = int(exp_s)
    except (ValueError, AttributeError):
        return None
    if exp < time.time() or not ObjectId.is_valid(order_id):
        return None
    good = hmac.new(settings.JWT_SECRET.encode(), f"track:{order_id}:{exp}".encode(), hashlib.sha256).hexdigest()[:40]
    return order_id if hmac.compare_digest(good, sig) else None
