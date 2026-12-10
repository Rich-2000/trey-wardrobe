"""Public order flow: place order (pending payment) -> payment instructions (mobile money or bank) -> payment claim -> tracking."""
import re
import secrets
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pymongo.errors import DuplicateKeyError

from ..core.config import settings
from ..core.db import db
from ..core.ratelimit import client_ip, rate_limit
from ..core.realtime import hub, publish_order_update
from ..core.security import make_track_token
from ..core.sanitize import normalise_gh_phone
from ..core.serialize import from_minor, order_out, to_minor
from ..models.schemas import OrderCreate, PaymentClaim, PaymentMethodChange, utcnow
from ..services import notify, payments

router = APIRouter(prefix="/api/orders", tags=["orders"])
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I confusion
REF_RE = re.compile(r"^TW-\d{6}-[A-Z2-9]{5}$")
IDEM_RE = re.compile(r"^[A-Za-z0-9\-]{8,64}$")


def _new_reference() -> str:
    return f"TW-{utcnow():%y%m%d}-" + "".join(secrets.choice(_ALPHABET) for _ in range(5))


async def _release(reserved: list[tuple[ObjectId, str, int]]) -> None:
    for pid, size, qty in reserved:
        await db().products.update_one({"_id": pid}, {"$inc": {f"stock.{size}": qty}})


@router.post("", status_code=201, dependencies=[Depends(rate_limit(settings.RATE_LIMIT_ORDERS, "orders"))])
async def create_order(
    body: OrderCreate,
    request: Request,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    if idempotency_key is not None and not IDEM_RE.match(idempotency_key):
        raise HTTPException(400, "Invalid Idempotency-Key")
    # Double-click / network retry protection: same key returns the same order.
    if idempotency_key:
        existing = await db().orders.find_one({"idempotency_key": idempotency_key})
        if existing:
            store = await db().settings.find_one({"_id": "store"}) or {}
            return {
                "order": order_out(existing),
                "payment": payments.instructions(store, existing),
            }

    # merge duplicate lines
    merged: dict[tuple[str, str, Optional[str]], int] = {}
    for it in body.items:
        key = (it.product_id, it.size, it.color)
        merged[key] = merged.get(key, 0) + it.quantity

    # check the chosen way to pay before reserving any stock
    store = await db().settings.find_one({"_id": "store"}) or {}
    method = body.payment_method
    if method not in payments.available_methods(store):
        other = payments.resolve_method(store, None)
        if not other:
            raise HTTPException(503, "Payments are paused right now. Please try again shortly.")
        label = {"momo": "mobile money", "bank": "bank transfer"}
        raise HTTPException(422, f"{label[method].capitalize()} isn't available right now. Please choose {label[other]}.")

    ids = list({ObjectId(pid) for pid, _, _ in merged})
    products = {p["_id"]: p async for p in db().products.find({"_id": {"$in": ids}, "is_active": True})}

    lines, reserved, subtotal = [], [], 0
    try:
        for (pid, size, color), qty in merged.items():
            p = products.get(ObjectId(pid))
            if not p:
                raise HTTPException(409, "An item in your bag is no longer available")
            if size not in (p.get("stock") or {}):
                raise HTTPException(422, f"Size {size} is not offered for {p['name']}")
            if color and color not in [c["name"] for c in p.get("colors", [])]:
                color = None
            # Atomic, race-safe reservation: only decrements if enough stock remains.
            res = await db().products.update_one(
                {"_id": p["_id"], f"stock.{size}": {"$gte": qty}},
                {"$inc": {f"stock.{size}": -qty}},
            )
            if res.modified_count != 1:
                raise HTTPException(409, f"Only limited stock left for {p['name']} ({size}). Please reduce the quantity.")
            reserved.append((p["_id"], size, qty))
            subtotal += p["price_minor"] * qty
            lines.append(
                {
                    "product_id": str(p["_id"]),
                    "name": p["name"],
                    "slug": p["slug"],
                    "size": size,
                    "color": color,
                    "quantity": qty,
                    "price_minor": p["price_minor"],
                    "image": (p.get("images") or [None])[0],
                    "garment_type": p["garment_type"],
                    "color_hex": next((c["hex"] for c in p.get("colors", []) if c["name"] == color), None),
                }
            )

        delivery = 0
        if body.delivery_method.value == "delivery":
            threshold = to_minor(store.get("free_delivery_threshold", 0)) or 0
            delivery = 0 if threshold and subtotal >= threshold else to_minor(store.get("delivery_fee", 0)) or 0
        total = subtotal + delivery
        now = utcnow()
        doc = {
            "items": lines,
            "subtotal_minor": subtotal,
            "delivery_minor": delivery,
            "total_minor": total,
            "customer": body.customer.model_dump(),
            "delivery_method": body.delivery_method.value,
            "body_profile": body.body_profile.model_dump() if body.body_profile else None,
            "status": "pending_payment",
            "call": {"confirmed": False},
            "payment": {"method": method, "payer_network": body.momo_network if method == "momo" else None, "claimed": False},
            "history": [{"status": "pending_payment", "at": now, "by": "customer", "note": "Order placed"}],
            "client_ip": client_ip(request),
            "user_agent": (request.headers.get("user-agent") or "")[:200],
            "flags": ["possible_bot"] if body.website.strip() else [],
            "created_at": now,
            "updated_at": now,
        }
        if idempotency_key:
            doc["idempotency_key"] = idempotency_key
        for _ in range(5):
            doc["reference"] = _new_reference()
            try:
                result = await db().orders.insert_one(doc)
                doc["_id"] = result.inserted_id
                break
            except DuplicateKeyError as e:
                if "idempotency_key" in str(e):
                    await _release(reserved)
                    existing = await db().orders.find_one({"idempotency_key": idempotency_key})
                    return {
                        "order": order_out(existing),
                        "payment": payments.instructions(store, existing),
                    }
                continue
        else:
            raise HTTPException(503, "Could not create order, please retry")
    except Exception:
        await _release(reserved)
        raise

    # Trey is notified instantly; before any payment is made.
    await hub.publish("admin", "order.created", order_out(doc, admin=True))
    pay = payments.instructions(store, doc)
    await notify.order_placed(doc, pay, store)  # alert to Trey and confirmation to the customer, in the background
    for pid, _, _ in reserved:
        await hub.publish("public", "stock.changed", {"product_id": str(pid)})
    return {"order": order_out(doc), "payment": pay}


async def _find_owned(reference: str, phone: str) -> dict:
    if not REF_RE.match(reference):
        raise HTTPException(404, "Order not found")
    try:
        phone = normalise_gh_phone(phone)
    except ValueError:
        raise HTTPException(404, "Order not found")
    order = await db().orders.find_one({"reference": reference, "customer.phone": phone})
    if not order:  # identical error for wrong ref / wrong phone: no enumeration
        raise HTTPException(404, "Order not found")
    return order


@router.get("/track/{reference}", dependencies=[Depends(rate_limit("30/60", "track"))])
async def track(reference: str, phone: str = Query(min_length=9, max_length=16)):
    order = await _find_owned(reference, phone)
    store = await db().settings.find_one({"_id": "store"}) or {}
    return {
        "order": order_out(order),
        "payment": payments.instructions(store, order),
        "live_token": make_track_token(str(order["_id"])),
    }


@router.post("/{reference}/payment-method", dependencies=[Depends(rate_limit("10/60", "paymethod"))])
async def change_payment_method(reference: str, body: PaymentMethodChange):
    """Let the customer switch between mobile money and bank transfer before paying."""
    order = await _find_owned(reference, body.phone)
    if order["status"] != "pending_payment" or (order.get("payment") or {}).get("claimed"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Payment has already been reported for this order")
    store = await db().settings.find_one({"_id": "store"}) or {}
    if body.payment_method not in payments.available_methods(store):
        raise HTTPException(422, "That way to pay isn't available right now")
    now = utcnow()
    await db().orders.update_one(
        {"_id": order["_id"]},
        {"$set": {"payment.method": body.payment_method,
                  "payment.payer_network": body.momo_network if body.payment_method == "momo" else None,
                  "updated_at": now}},
    )
    order = await db().orders.find_one({"_id": order["_id"]})
    await hub.publish("admin", "order.updated", order_out(order, admin=True))
    return {"order": order_out(order), "payment": payments.instructions(store, order)}


@router.post("/{reference}/payment-claim", dependencies=[Depends(rate_limit("10/60", "claim"))])
async def payment_claim(reference: str, body: PaymentClaim):
    order = await _find_owned(reference, body.phone)
    if order["status"] != "pending_payment":
        raise HTTPException(status.HTTP_409_CONFLICT, "This order is no longer awaiting payment")
    is_bank = (order.get("payment") or {}).get("method") == "bank"
    if is_bank and not (body.payer_name or body.transaction_id):
        raise HTTPException(422, "Enter the name on the account you paid from, or the transfer reference")
    if not is_bank and not body.payer_number:
        raise HTTPException(422, "Enter the number you paid from")
    now = utcnow()
    await db().orders.update_one(
        {"_id": order["_id"]},
        {
            "$set": {
                "payment.claimed": True,
                "payment.payer_number": body.payer_number,
                "payment.payer_name": body.payer_name,
                "payment.transaction_id": body.transaction_id,
                "payment.claimed_at": now,
                "updated_at": now,
            },
            "$push": {"history": {"status": "pending_payment", "at": now, "by": "customer", "note": "Customer reports payment sent"}},
        },
    )
    order = await db().orders.find_one({"_id": order["_id"]})
    await hub.publish("admin", "order.payment_claimed", order_out(order, admin=True))
    await publish_order_update(order)
    return {"order": order_out(order)}
