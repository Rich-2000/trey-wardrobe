"""First-boot seeding: fallback catalogue, default settings and initial admin."""
import json
import logging
from pathlib import Path

from ..core.config import settings
from ..core.db import db
from ..core.security import hash_password, password_policy_errors
from ..core.serialize import to_minor
from ..models.schemas import utcnow

log = logging.getLogger("trey.seed")

# Typical signs of UTF-8 text that was decoded as Windows-1252 / Latin-1 ("Ã©" for "é", "â‚µ" for "₵")
_MOJIBAKE = ("Ã", "Â", "â€", "â‚", "Ä", "Å")


def fix_mojibake(s: str) -> str:
    """Repairs text that was saved double-encoded. Text that is already correct is returned unchanged:
    the repair only applies when it decodes cleanly, so a genuine "â" or "Ã" is never altered."""
    if not isinstance(s, str) or not any(m in s for m in _MOJIBAKE):
        return s
    for codec in ("cp1252", "latin-1"):
        try:
            fixed = s.encode(codec).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            continue
        if fixed != s:
            return fixed
    return s


def _fix_value(v):
    if isinstance(v, str):
        return fix_mojibake(v)
    if isinstance(v, list):
        return [_fix_value(x) for x in v]
    if isinstance(v, dict):
        return {k: _fix_value(x) for k, x in v.items()}
    return v


async def repair_text_encoding() -> int:
    """One pass over products whose text looks garbled; safe to run on every start (no match, no writes)."""
    d = db()
    pattern = "|".join(_MOJIBAKE)
    query = {"$or": [{f: {"$regex": pattern}} for f in ("name", "description", "colors.name", "details", "care")]}
    fixed = 0
    async for doc in d.products.find(query):
        patch = {}
        for k, v in doc.items():
            if k in ("_id", "slug", "images", "created_at", "updated_at"):
                continue
            nv = _fix_value(v)
            if nv != v:
                patch[k] = nv
        if patch:
            await d.products.update_one({"_id": doc["_id"]}, {"$set": patch})
            fixed += 1
    if fixed:
        log.info("Repaired garbled text in %d product(s)", fixed)
    return fixed
CATALOGUE = Path(__file__).with_name("fallback-catalogue.json")
FALLBACK_VERSION = 8  # bump when the bundled demo catalogue changes


def default_store_settings() -> dict:
    return {
        "_id": "store",
        "store_name": "Trey Wardrobe",
        "momo_number": settings.MOMO_NUMBER,
        "momo_name": settings.MOMO_NAME,
        "momo_network": "MTN",
        "momo_accounts": [{"network": "MTN", "number": settings.MOMO_NUMBER, "name": settings.MOMO_NAME, "enabled": True}],
        "bank": {"enabled": False, "bank_name": "", "account_name": "", "account_number": "", "branch": ""},
        "whatsapp": "",
        "delivery_fee": 30.0,
        "free_delivery_threshold": 1000.0,
        "pickup_address": "Accra, Ghana",
        "announcement": "Free delivery in Accra on orders above GH₵1,000",
        "instagram": "",
        "fallback_seeded": False,
    }


async def seed() -> None:
    d = db()
    store = await d.settings.find_one({"_id": "store"})
    if not store:
        store = default_store_settings()
        await d.settings.insert_one(store)

    # Upgrade old demo items to the current demo catalogue (only untouched demo items;
    # anything Trey edited is no longer flagged is_fallback and is never touched).
    if (store.get("fallback_seeded") and not store.get("fallback_removed")
            and store.get("fallback_version", 1) < FALLBACK_VERSION):
        await d.products.delete_many({"is_fallback": True})
        await d.settings.update_one({"_id": "store"}, {"$set": {"fallback_seeded": False}})
        store["fallback_seeded"] = False
        log.info("Replacing demo catalogue with version %s", FALLBACK_VERSION)

    # Seed demo items ONCE. If Trey deletes them they never come back.
    if settings.SEED_FALLBACK_PRODUCTS and not store.get("fallback_seeded") and not store.get("fallback_removed"):
        now = utcnow()
        docs = []
        # encoding must be explicit: on Windows Python defaults to cp1252 and "Ombré" became "OmbrÃ©"
        for p in json.loads(CATALOGUE.read_text(encoding="utf-8")):
            docs.append(
                {
                    **{k: v for k, v in p.items() if k not in ("price", "compare_at_price")},
                    "price_minor": to_minor(p["price"]),
                    "compare_at_minor": to_minor(p.get("compare_at_price")),
                    "is_fallback": True,
                    "created_at": now,
                    "updated_at": now,
                }
            )
        for doc in docs:
            await d.products.update_one({"slug": doc["slug"]}, {"$setOnInsert": doc}, upsert=True)
        await d.settings.update_one({"_id": "store"}, {"$set": {"fallback_seeded": True, "fallback_version": FALLBACK_VERSION}})
        log.info("Seeded %d fallback products", len(docs))

    try:
        await repair_text_encoding()
    except Exception:  # never block start-up over a cosmetic repair
        log.exception("Text repair skipped")

    owner = settings.ADMIN_EMAIL.strip().lower()
    if settings.ADMIN_PASSWORD and not await d.admins.find_one({"email": owner}):
        errs = password_policy_errors(settings.ADMIN_PASSWORD)
        if errs:
            log.error("ADMIN_PASSWORD rejected; it needs %s", ", ".join(errs))
            return
        await d.admins.insert_one(
            {
                "email": owner,
                "name": settings.ADMIN_NAME,
                "password_hash": hash_password(settings.ADMIN_PASSWORD),
                "is_active": True,
                "token_version": 0,
                "created_at": utcnow(),
            }
        )
        log.info("Admin login created: %s", owner)

    # Keep only the owner's login. Runs only once the owner's account exists,
    # so a misconfigured .env can never lock everyone out.
    if settings.ADMIN_SINGLE and await d.admins.find_one({"email": owner}):
        res = await d.admins.delete_many({"email": {"$ne": owner}})
        if res.deleted_count:
            log.info("Removed %d other admin account(s); only %s can sign in", res.deleted_count, owner)
