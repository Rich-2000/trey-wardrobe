"""MongoDB (Atlas) connection with pooling, indexes and GridFS."""
import logging
from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase, AsyncIOMotorGridFSBucket
from pymongo import ASCENDING, DESCENDING, IndexModel, TEXT
from pymongo.errors import ConfigurationError, OperationFailure, ServerSelectionTimeoutError

from .config import settings

log = logging.getLogger("trey.db")


class Mongo:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None
    fs: Optional[AsyncIOMotorGridFSBucket] = None


mongo = Mongo()


async def connect(client: Optional[AsyncIOMotorClient] = None) -> None:
    """Create a single pooled client for the whole process (never per-request)."""
    mongo.client = client or AsyncIOMotorClient(
        settings.MONGODB_URI,
        maxPoolSize=settings.MONGO_MAX_POOL_SIZE,
        minPoolSize=settings.MONGO_MIN_POOL_SIZE,
        maxIdleTimeMS=settings.MONGO_MAX_IDLE_MS,
        serverSelectionTimeoutMS=settings.MONGO_SERVER_SELECTION_TIMEOUT_MS,
        retryWrites=True,
        retryReads=True,
        appname="trey-wardrobe-api",
        tz_aware=True,
    )
    if client is None:
        await _check_reachable()
    mongo.db = mongo.client[settings.MONGODB_DB]
    try:
        mongo.fs = AsyncIOMotorGridFSBucket(mongo.db, bucket_name="media")
    except Exception:  # mock clients in tests may not support GridFS
        mongo.fs = None
    await ensure_indexes()
    log.info("MongoDB connected: db=%s pool=%s", settings.MONGODB_DB, settings.MONGO_MAX_POOL_SIZE)


async def _check_reachable() -> None:
    """Fail fast at startup with a readable reason instead of a long driver traceback."""
    try:
        await mongo.client.admin.command("ping")
    except ConfigurationError as exc:
        raise RuntimeError(
            "Cannot reach MongoDB: the DNS lookup for the mongodb+srv:// address failed "
            f"({str(exc)[:120]}...). Some networks block the DNS TXT records Atlas needs. "
            "Use the non-SRV mongodb://host1,host2,host3/?tls=true&authSource=admin&replicaSet=... "
            "string instead (see README, 'Troubleshooting')."
        ) from None
    except ServerSelectionTimeoutError as exc:
        raise RuntimeError(
            "Cannot reach MongoDB: no server answered in time. Check that your IP is allowed "
            "under Atlas > Network Access, and that the username and password in MONGODB_URI are right. "
            f"Driver said: {str(exc)[:200]}"
        ) from None
    except OperationFailure as exc:
        raise RuntimeError(f"MongoDB rejected the login: {exc}. Check the user and password in MONGODB_URI.") from None


async def close() -> None:
    if mongo.client:
        mongo.client.close()


def db() -> AsyncIOMotorDatabase:
    assert mongo.db is not None, "Database not initialised"
    return mongo.db


async def ensure_indexes() -> None:
    d = db()
    try:
        await d.products.create_indexes(
            [
                IndexModel([("slug", ASCENDING)], unique=True),
                IndexModel([("category", ASCENDING), ("gender", ASCENDING)]),
                IndexModel([("is_active", ASCENDING), ("created_at", DESCENDING)]),
                IndexModel([("is_fallback", ASCENDING)]),
                IndexModel([("name", TEXT), ("description", TEXT), ("tags", TEXT)]),
            ]
        )
        await d.orders.create_indexes(
            [
                IndexModel([("reference", ASCENDING)], unique=True),
                IndexModel([("status", ASCENDING), ("created_at", DESCENDING)]),
                IndexModel([("customer.phone", ASCENDING)]),
                IndexModel([("idempotency_key", ASCENDING)], unique=True, sparse=True),
            ]
        )
        await d.admins.create_index("email", unique=True)
        # Login attempts expire automatically (TTL); shared across all workers.
        await d.login_attempts.create_index("expires_at", expireAfterSeconds=0)
        await d.login_attempts.create_index("key", unique=True)
        await d.audit_log.create_index([("created_at", DESCENDING)])
    except Exception as exc:  # pragma: no cover - mock DBs
        log.warning("Index creation skipped: %s", exc)
