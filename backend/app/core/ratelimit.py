"""Sliding-window rate limiter + persistent brute-force lockout.

* The request limiter is in-process (fast, lock-protected). For several API
  instances behind a load balancer, also enable rate limiting at the edge
  (Cloudflare / Nginx `limit_req`), or swap `_store` for Redis.
* Login lockouts are stored in MongoDB with a TTL index, so they are shared by
  every worker and survive restarts.
"""
import asyncio
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Deque, Dict

from fastapi import HTTPException, Request, status

from .config import settings
from .db import db


def client_ip(request: Request) -> str:
    """Resolve the real client IP, trusting only N proxies (prevents XFF spoofing)."""
    xff = request.headers.get("x-forwarded-for")
    if xff and settings.TRUSTED_PROXY_COUNT > 0:
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        if len(parts) >= settings.TRUSTED_PROXY_COUNT:
            return parts[-settings.TRUSTED_PROXY_COUNT]
    return request.client.host if request.client else "unknown"


def _parse(rule: str) -> tuple[int, int]:
    n, w = rule.split("/")
    return int(n), int(w)


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._store: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()
        self._last_sweep = time.monotonic()

    async def hit(self, key: str, rule: str) -> tuple[bool, int, int]:
        limit, window = _parse(rule)
        now = time.monotonic()
        async with self._lock:
            q = self._store[key]
            while q and q[0] <= now - window:
                q.popleft()
            allowed = len(q) < limit
            if allowed:
                q.append(now)
            retry = int(window - (now - q[0])) + 1 if q and not allowed else 0
            if now - self._last_sweep > 300:  # memory hygiene
                for k in [k for k, v in self._store.items() if not v]:
                    del self._store[k]
                self._last_sweep = now
            return allowed, max(limit - len(q), 0), retry


limiter = SlidingWindowLimiter()


def rate_limit(rule: str, scope: str):
    """FastAPI dependency factory: `Depends(rate_limit(settings.RATE_LIMIT_AUTH, "auth"))`."""

    async def _dep(request: Request) -> None:
        ok, _, retry = await limiter.hit(f"{scope}:{client_ip(request)}", rule)
        if not ok:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Too many requests. Please slow down.",
                headers={"Retry-After": str(retry)},
            )

    return _dep


# ---------------- brute-force protection ----------------
async def check_lockout(key: str) -> None:
    doc = await db().login_attempts.find_one({"key": key})
    if doc and doc.get("locked_until"):
        locked_until = doc["locked_until"]
        if locked_until.tzinfo is None:
            locked_until = locked_until.replace(tzinfo=timezone.utc)
        if locked_until > datetime.now(timezone.utc):
            mins = max(1, int((locked_until - datetime.now(timezone.utc)).total_seconds() // 60))
            raise HTTPException(
                status.HTTP_423_LOCKED,
                f"Too many failed attempts. Try again in {mins} minute(s).",
            )


async def register_failure(key: str) -> None:
    now = datetime.now(timezone.utc)
    lock = timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
    doc = await db().login_attempts.find_one_and_update(
        {"key": key},
        {"$inc": {"count": 1}, "$set": {"expires_at": now + lock * 2}},
        upsert=True,
        return_document=True,
    )
    count = (doc or {}).get("count", 1)
    if count >= settings.LOGIN_MAX_ATTEMPTS:
        # exponential back-off on repeated lockouts
        factor = 2 ** max(0, (count - settings.LOGIN_MAX_ATTEMPTS) // settings.LOGIN_MAX_ATTEMPTS)
        await db().login_attempts.update_one(
            {"key": key}, {"$set": {"locked_until": now + lock * factor, "expires_at": now + lock * factor * 2}}
        )


async def clear_failures(key: str) -> None:
    await db().login_attempts.delete_one({"key": key})
