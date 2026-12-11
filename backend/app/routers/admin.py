"""Admin dashboard API (every route requires a valid admin JWT)."""
import csv
import io
import math
from datetime import timedelta
from typing import Literal, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from pymongo.errors import DuplicateKeyError

from ..core.config import settings
from ..core.db import db, mongo
from ..core.ratelimit import rate_limit
from ..core.realtime import hub, publish_order_update
from ..core.sanitize import safe_regex, slugify
from ..core.security import require_admin
from ..core.serialize import from_minor, order_out, product_out, to_minor
from ..models.schemas import (
    ALLOWED_TRANSITIONS,
    OrderStatus,
    ProductCreate,
    ProductUpdate,
    CallUpdate,
    StatusUpdate,
    StoreBasics,
    StoreSettings,
    utcnow,
)
from ..services import notify, payments

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def _oid(value: str) -> ObjectId:
    if not ObjectId.is_valid(value):
        raise HTTPException(404, "Not found")
    return ObjectId(value)


async def _audit(admin: dict, action: str, target: str = "", meta: dict | None = None) -> None:
    await db().audit_log.insert_one(
        {"action": action, "email": admin["email"], "target": target, "meta": meta or {}, "created_at": utcnow()}
    )


# ---------------- overview ----------------
@router.get("/stats")
async def stats(days: int = Query(default=14, ge=1, le=90)):
    d = db()
    since = utcnow() - timedelta(days=days)
    by_status = {s.value: 0 for s in OrderStatus}
    async for row in d.orders.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        by_status[row["_id"]] = row["n"]

    paid = ["payment_confirmed", "processing", "shipped", "delivered"]
    revenue = 0
    pending_value = 0
    daily: dict[str, dict] = {}
    for i in range(days):
        day = (utcnow() - timedelta(days=days - 1 - i)).strftime("%Y-%m-%d")
        daily[day] = {"date": day, "revenue": 0.0, "orders": 0}
    top: dict[str, dict] = {}
    async for o in d.orders.find({"created_at": {"$gte": since}}, {"status": 1, "total_minor": 1, "created_at": 1, "items": 1}):
        day = o["created_at"].strftime("%Y-%m-%d")
        if day in daily:
            daily[day]["orders"] += 1
        if o["status"] in paid:
            revenue += o["total_minor"]
            if day in daily:
                daily[day]["revenue"] += o["total_minor"] / 100
            for it in o["items"]:
                t = top.setdefault(it["product_id"], {"name": it["name"], "units": 0, "revenue": 0.0})
                t["units"] += it["quantity"]
                t["revenue"] += it["price_minor"] * it["quantity"] / 100
        elif o["status"] == "pending_payment":
            pending_value += o["total_minor"]

    low_stock = []
    async for p in d.products.find({"is_active": True}, {"name": 1, "stock": 1, "slug": 1}):
        lows = {k: v for k, v in (p.get("stock") or {}).items() if v <= 3}
        if lows:
            low_stock.append({"id": str(p["_id"]), "name": p["name"], "sizes": lows})

    recent = [order_out(o, admin=True) async for o in d.orders.find().sort("created_at", -1).limit(6)]
    to_call = await d.orders.count_documents({"call.confirmed": {"$ne": True}, "status": {"$nin": ["cancelled", "delivered"]}})
    return {
        "orders_by_status": by_status,
        "total_orders": sum(by_status.values()),
        "revenue": from_minor(revenue),
        "pending_value": from_minor(pending_value),
        "products": await d.products.count_documents({}),
        "active_products": await d.products.count_documents({"is_active": True}),
        "fallback_products": await d.products.count_documents({"is_fallback": True}),
        "daily": list(daily.values()),
        "top_products": sorted(top.values(), key=lambda x: -x["units"])[:5],
        "low_stock": low_stock[:12],
        "recent_orders": recent,
        "to_call": to_call,
    }


# ---------------- orders ----------------
@router.get("/orders")
async def list_orders(
    status: Optional[OrderStatus] = None,
    q: Optional[str] = Query(default=None, max_length=60),
    claimed: Optional[bool] = None,
    to_call: Optional[bool] = None,
    page: int = Query(default=1, ge=1, le=1000),
    limit: int = Query(default=20, ge=1, le=100),
):
    f: dict = {}
    if status:
        f["status"] = status.value
    if claimed is not None:
        f["payment.claimed"] = claimed
    if to_call:
        f["call.confirmed"] = {"$ne": True}
        f["status"] = {"$nin": ["cancelled", "delivered"]}
    if q:
        rx = {"$regex": safe_regex(q), "$options": "i"}
        f["$or"] = [{"reference": rx}, {"customer.full_name": rx}, {"customer.phone": rx}, {"customer.contact_phone": rx}, {"payment.transaction_id": rx}]
    total = await db().orders.count_documents(f)
    cur = db().orders.find(f).sort("created_at", -1).skip((page - 1) * limit).limit(limit)
    return {
        "items": [order_out(o, admin=True) async for o in cur],
        "total": total,
        "page": page,
        "pages": max(1, math.ceil(total / limit)),
    }


def pay_label(p: dict) -> str:
    if p.get("method") == "bank":
        return "Bank transfer"
    net = payments.NETWORKS.get(p.get("payer_network") or "", {}).get("label")
    return f"Mobile money ({net})" if net else "Mobile money"


@router.get("/orders/export.csv")
async def export_orders(status: Optional[OrderStatus] = None):
    f = {"status": status.value} if status else {}
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Reference", "Date", "Status", "Customer", "Phone", "Call number", "Call confirmed", "Email", "City", "Items", "Total (GHS)",
                "Payment method", "Paid from", "Payment ref"])
    async for o in db().orders.find(f).sort("created_at", -1):
        c = o.get("customer", {})
        items = "; ".join(f"{i['name']} ({i['size']}) x{i['quantity']}" for i in o["items"])

        def safe(v):  # neutralise CSV/Excel formula injection
            s = str(v or "")
            return "'" + s if s[:1] in ("=", "+", "-", "@") else s

        w.writerow([o["reference"], o["created_at"].isoformat(), o["status"], safe(c.get("full_name")), safe(c.get("phone")),
                    safe(c.get("contact_phone") or c.get("phone")), "yes" if o.get("call", {}).get("confirmed") else "no",
                    safe(c.get("email")), safe(c.get("city")), safe(items), from_minor(o["total_minor"]),
                    pay_label(o.get("payment") or {}), safe((o.get("payment") or {}).get("payer_number") or (o.get("payment") or {}).get("payer_name")),
                    safe((o.get("payment") or {}).get("transaction_id"))])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=trey-orders.csv"})


@router.get("/orders/{order_id}")
async def get_order(order_id: str):
    o = await db().orders.find_one({"_id": _oid(order_id)})
    if not o:
        raise HTTPException(404, "Order not found")
    return order_out(o, admin=True)


@router.patch("/orders/{order_id}/status")
async def update_status(order_id: str, body: StatusUpdate, admin=Depends(require_admin)):
    oid = _oid(order_id)
    o = await db().orders.find_one({"_id": oid})
    if not o:
        raise HTTPException(404, "Order not found")
    current, new = o["status"], body.status.value
    if new == current:
        return order_out(o, admin=True)
    if new not in ALLOWED_TRANSITIONS.get(current, set()):
        raise HTTPException(409, f"Cannot move an order from {current} to {new}")

    now = utcnow()
    # Optimistic concurrency: only update if nobody changed the status meanwhile.
    update: dict = {
        "$set": {"status": new, "updated_at": now},
        "$push": {"history": {"status": new, "at": now, "by": admin["email"], "note": body.note}},
    }
    if new == "payment_confirmed":
        update["$set"]["payment.confirmed_at"] = now
        update["$set"]["payment.confirmed_by"] = admin["email"]
    res = await db().orders.update_one({"_id": oid, "status": current}, update)
    if res.modified_count != 1:
        raise HTTPException(409, "Order was updated by someone else. Refresh and try again.")

    # Stock bookkeeping: release on cancel, re-reserve on reinstate.
    if new == "cancelled":
        for it in o["items"]:
            await db().products.update_one({"_id": ObjectId(it["product_id"])}, {"$inc": {f"stock.{it['size']}": it["quantity"]}})
    elif current == "cancelled":
        for it in o["items"]:
            await db().products.update_one({"_id": ObjectId(it["product_id"])}, {"$inc": {f"stock.{it['size']}": -it["quantity"]}})

    o = await db().orders.find_one({"_id": oid})
    await _audit(admin, "order_status", o["reference"], {"from": current, "to": new})
    await hub.publish("admin", "order.updated", order_out(o, admin=True))
    await publish_order_update(o)
    return order_out(o, admin=True)


@router.patch("/orders/{order_id}/call")
async def mark_called(order_id: str, body: CallUpdate, admin=Depends(require_admin)):
    """Trey phoned the customer and confirmed (or un-confirmed) the order details."""
    oid = _oid(order_id)
    o = await db().orders.find_one({"_id": oid}, {"status": 1})
    if not o:
        raise HTTPException(404, "Order not found")
    now = utcnow()
    note = body.note or ("Order confirmed by phone" if body.confirmed else "Phone confirmation reset")
    await db().orders.update_one(
        {"_id": oid},
        {
            "$set": {"call": {"confirmed": body.confirmed, "at": now, "by": admin["email"], "note": body.note}, "updated_at": now},
            "$push": {"history": {"status": o["status"], "at": now, "by": admin["email"], "note": note}},
        },
    )
    o = await db().orders.find_one({"_id": oid})
    await _audit(admin, "order_call", o["reference"], {"confirmed": body.confirmed})
    await hub.publish("admin", "order.updated", order_out(o, admin=True))
    await publish_order_update(o)
    return order_out(o, admin=True)


@router.delete("/orders/{order_id}")
async def delete_order(order_id: str, admin=Depends(require_admin)):
    o = await db().orders.find_one({"_id": _oid(order_id)})
    if not o:
        raise HTTPException(404, "Order not found")
    if o["status"] not in ("cancelled", "delivered"):
        raise HTTPException(409, "Only cancelled or delivered orders can be deleted")
    await db().orders.delete_one({"_id": o["_id"]})
    await _audit(admin, "order_delete", o["reference"])
    await hub.publish("admin", "order.deleted", {"id": order_id})
    await hub.publish(f"order:{order_id}", "order.removed", {})
    return {"ok": True}


@router.get("/customers")
async def customers(q: Optional[str] = Query(default=None, max_length=60)):
    pipeline: list = []
    if q:
        rx = {"$regex": safe_regex(q), "$options": "i"}
        pipeline.append({"$match": {"$or": [{"customer.full_name": rx}, {"customer.phone": rx}]}})
    pipeline += [
        {"$sort": {"created_at": -1}},
        {"$group": {
            "_id": "$customer.phone",
            "name": {"$first": "$customer.full_name"},
            "email": {"$first": "$customer.email"},
            "city": {"$first": "$customer.city"},
            "orders": {"$sum": 1},
            "spent_minor": {"$sum": {"$cond": [{"$in": ["$status", ["payment_confirmed", "processing", "shipped", "delivered"]]}, "$total_minor", 0]}},
            "last_order": {"$first": "$created_at"},
        }},
        {"$sort": {"last_order": -1}},
        {"$limit": 200},
    ]
    out = []
    async for c in db().orders.aggregate(pipeline):
        out.append({"phone": c["_id"], "name": c["name"], "email": c.get("email"), "city": c.get("city"),
                    "orders": c["orders"], "spent": from_minor(c["spent_minor"]), "last_order": c["last_order"]})
    return {"items": out}


# ---------------- products ----------------
@router.get("/products")
async def admin_products(
    q: Optional[str] = Query(default=None, max_length=60),
    filter: Literal["all", "active", "hidden", "fallback", "low"] = "all",
    page: int = Query(default=1, ge=1, le=500),
    limit: int = Query(default=50, ge=1, le=100),
):
    f: dict = {}
    if filter == "active":
        f["is_active"] = True
    elif filter == "hidden":
        f["is_active"] = False
    elif filter == "fallback":
        f["is_fallback"] = True
    if q:
        f["name"] = {"$regex": safe_regex(q), "$options": "i"}
    items = [product_out(p, admin=True) async for p in db().products.find(f).sort("created_at", -1).skip((page - 1) * limit).limit(limit)]
    if filter == "low":
        items = [p for p in items if any(v <= 3 for v in p["stock"].values())]
    total = await db().products.count_documents(f)
    return {"items": items, "total": total, "page": page, "pages": max(1, math.ceil(total / limit))}


def _to_doc(data: dict) -> dict:
    if "price" in data:
        data["price_minor"] = to_minor(data.pop("price"))
    if "compare_at_price" in data:
        cap = data.pop("compare_at_price")
        data["compare_at_minor"] = to_minor(cap) if cap else None
    if "colors" in data and data["colors"] is not None:
        data["colors"] = [dict(c) for c in data["colors"]]
    for k in ("category", "gender", "garment_type", "fit"):
        if k in data and hasattr(data[k], "value"):
            data[k] = data[k].value
    return data


async def _unique_slug(name: str, exclude: ObjectId | None = None) -> str:
    base = slugify(name)
    slug, n = base, 2
    while await db().products.find_one({"slug": slug, **({"_id": {"$ne": exclude}} if exclude else {})}):
        slug, n = f"{base}-{n}", n + 1
    return slug


@router.post("/products", status_code=201)
async def create_product(body: ProductCreate, admin=Depends(require_admin)):
    now = utcnow()
    doc = _to_doc(body.model_dump())
    doc.update({"slug": await _unique_slug(body.name), "is_fallback": False, "created_at": now, "updated_at": now})
    try:
        res = await db().products.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "A product with this name already exists")
    doc["_id"] = res.inserted_id
    await _audit(admin, "product_create", doc["slug"])
    await hub.publish("public", "catalogue.changed", {"id": str(res.inserted_id)})
    return product_out(doc, admin=True)


@router.patch("/products/{product_id}")
async def update_product(product_id: str, body: ProductUpdate, admin=Depends(require_admin)):
    oid = _oid(product_id)
    existing = await db().products.find_one({"_id": oid})
    if not existing:
        raise HTTPException(404, "Product not found")
    data = _to_doc(body.model_dump(exclude_unset=True))
    if not data:
        return product_out(existing, admin=True)
    if "name" in data and data["name"] != existing["name"]:
        data["slug"] = await _unique_slug(data["name"], exclude=oid)
    # editing a demo item makes it a real item that Trey owns
    data.update({"updated_at": utcnow(), "is_fallback": False})
    await db().products.update_one({"_id": oid}, {"$set": data})
    p = await db().products.find_one({"_id": oid})
    await _audit(admin, "product_update", p["slug"], {"fields": list(data.keys())})
    await hub.publish("public", "catalogue.changed", {"id": product_id})
    return product_out(p, admin=True)


@router.delete("/products/{product_id}")
async def delete_product(product_id: str, admin=Depends(require_admin)):
    p = await db().products.find_one_and_delete({"_id": _oid(product_id)})
    if not p:
        raise HTTPException(404, "Product not found")
    await _audit(admin, "product_delete", p["slug"])
    await hub.publish("public", "catalogue.changed", {"id": product_id})
    return {"ok": True}


@router.post("/products/bulk-delete")
async def bulk_delete(ids: list[str], admin=Depends(require_admin)):
    if not ids or len(ids) > 200:
        raise HTTPException(422, "Provide between 1 and 200 product ids")
    res = await db().products.delete_many({"_id": {"$in": [_oid(i) for i in ids]}})
    await _audit(admin, "product_bulk_delete", "", {"count": res.deleted_count})
    await hub.publish("public", "catalogue.changed", {})
    return {"deleted": res.deleted_count}


@router.delete("/fallback-products")
async def delete_fallback(admin=Depends(require_admin)):
    """Remove every demo item in one go once Trey's real stock is live."""
    res = await db().products.delete_many({"is_fallback": True})
    await db().settings.update_one({"_id": "store"}, {"$set": {"fallback_seeded": True, "fallback_removed": True}})
    await _audit(admin, "fallback_delete", "", {"count": res.deleted_count})
    await hub.publish("public", "catalogue.changed", {"fallback_removed": True})
    return {"deleted": res.deleted_count}


# ---------------- media ----------------
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


@router.post("/upload", dependencies=[Depends(rate_limit(settings.RATE_LIMIT_UPLOAD, "upload"))])
async def upload_image(file: UploadFile = File(...), kind: str = Query(default="product", pattern="^(product|avatar)$"), admin=Depends(require_admin)):
    from PIL import Image, ImageOps

    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    raw = await file.read(max_bytes + 1)
    if len(raw) > max_bytes:
        raise HTTPException(413, f"Image must be under {settings.MAX_UPLOAD_MB} MB")
    Image.MAX_IMAGE_PIXELS = 40_000_000  # decompression-bomb guard
    try:
        img = Image.open(io.BytesIO(raw))
        if img.format not in ALLOWED_FORMATS:
            raise ValueError
        img.verify()
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img)
    except Exception:
        raise HTTPException(415, "Upload a JPEG, PNG or WebP image")
    # Re-encode: strips EXIF/GPS metadata and any embedded payloads; normalises size.
    img = img.convert("RGB")
    if kind == "avatar":  # centred square, small: it's only ever shown as a round photo
        img = ImageOps.fit(img, (512, 512), method=Image.LANCZOS, centering=(0.5, 0.4))
    else:
        img.thumbnail((1600, 1600))
    out = io.BytesIO()
    img.save(out, format="WEBP", quality=84, method=5)
    if mongo.fs is None:
        raise HTTPException(503, "Media storage unavailable")
    file_id = await mongo.fs.upload_from_stream(
        f"{kind}.webp", out.getvalue(), metadata={"contentType": "image/webp", "by": admin["email"], "at": utcnow()}
    )
    return {"url": f"/api/media/{file_id}", "width": img.width, "height": img.height}


# ---------------- settings / audit ----------------
@router.get("/settings")
async def get_settings():
    s = await db().settings.find_one({"_id": "store"}) or {}
    s.pop("_id", None)
    # older stores kept one MoMo number; show it as an account so it can be edited
    if s.get("momo_accounts") is None:
        s["momo_accounts"] = [dict(a) for a in payments.momo_accounts(s)]
    s.setdefault("bank", {"enabled": False, "bank_name": "", "account_name": "", "account_number": "", "branch": ""})
    return s


@router.put("/settings")
async def put_settings(body: StoreSettings, admin=Depends(require_admin)):
    # only the fields that were sent are saved, so a partial save never resets the rest to defaults
    sent = body.model_fields_set | {"momo_number", "momo_name", "momo_network"}
    data = {k: v for k, v in body.model_dump().items() if k in sent}
    await db().settings.update_one({"_id": "store"}, {"$set": data}, upsert=True)
    await _audit(admin, "settings_update")
    await hub.publish("public", "settings.changed", {})
    return await get_settings()


@router.put("/settings/store")
async def put_store_basics(body: StoreBasics, admin=Depends(require_admin)):
    """The Store card: only what was filled in is saved; nothing else is touched or required."""
    await db().settings.update_one({"_id": "store"}, {"$set": body.model_dump(exclude_none=True)}, upsert=True)
    await _audit(admin, "settings_update")
    await hub.publish("public", "settings.changed", {})
    return await get_settings()


# ---------------- order alerts ----------------
@router.get("/alerts")
async def alerts_status():
    return notify.status()


@router.post("/alerts/test/{channel}", dependencies=[Depends(rate_limit("6/60", "alert-test"))])
async def alerts_test(channel: Literal["email", "sms"], admin=Depends(require_admin)):
    res = await notify.send_test(channel)
    await _audit(admin, "alert_test", channel, {"ok": res["ok"]})
    return res


@router.get("/audit")
async def audit(limit: int = Query(default=50, ge=1, le=200)):
    out = []
    async for a in db().audit_log.find().sort("created_at", -1).limit(limit):
        a["id"] = str(a.pop("_id"))
        out.append(a)
    return {"items": out}