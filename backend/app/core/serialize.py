"""Mongo document -> API JSON helpers (money stored as integer pesewas)."""
from typing import Any, Dict


def to_minor(amount: float | None) -> int | None:
    return None if amount is None else int(round(amount * 100))


def from_minor(minor: int | None) -> float | None:
    return None if minor is None else round(minor / 100, 2)


def product_out(doc: Dict[str, Any], admin: bool = False) -> Dict[str, Any]:
    stock = doc.get("stock", {}) or {}
    out = {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "slug": doc["slug"],
        "description": doc.get("description", ""),
        "price": from_minor(doc["price_minor"]),
        "compare_at_price": from_minor(doc.get("compare_at_minor")),
        "category": doc["category"],
        "gender": doc["gender"],
        "garment_type": doc["garment_type"],
        "fit": doc.get("fit", "regular"),
        "colors": doc.get("colors", []),
        "sizes": list(stock.keys()),
        "in_stock": {k: v > 0 for k, v in stock.items()},
        "images": doc.get("images", []),
        "tags": doc.get("tags", []),
        "is_featured": doc.get("is_featured", False),
        "is_new": doc.get("is_new", False),
        "is_fallback": doc.get("is_fallback", False),
        "total_stock": sum(stock.values()),
        "created_at": doc.get("created_at"),
    }
    if admin:
        out.update({"stock": stock, "is_active": doc.get("is_active", True), "updated_at": doc.get("updated_at")})
    else:
        # don't reveal exact inventory publicly, only low-stock hints
        out["low_stock"] = {k: 0 < v <= 3 for k, v in stock.items()}
    return out


def order_out(doc: Dict[str, Any], admin: bool = False) -> Dict[str, Any]:
    out = {
        "id": str(doc["_id"]),
        "reference": doc["reference"],
        "status": doc["status"],
        "items": [
            {**{k: v for k, v in i.items() if k != "price_minor"}, "price": from_minor(i["price_minor"])}
            for i in doc["items"]
        ],
        "subtotal": from_minor(doc["subtotal_minor"]),
        "delivery_fee": from_minor(doc["delivery_minor"]),
        "total": from_minor(doc["total_minor"]),
        "delivery_method": doc.get("delivery_method", "delivery"),
        "payment": doc.get("payment", {}),
        "created_at": doc.get("created_at"),
        "updated_at": doc.get("updated_at"),
        "history": doc.get("history", []),
        "call": doc.get("call", {"confirmed": False}),
    }
    c = doc.get("customer", {})
    if admin:
        out["customer"] = c
        out["body_profile"] = doc.get("body_profile")
        out["client_ip"] = doc.get("client_ip")
        out["flags"] = doc.get("flags", [])
        out["alerts"] = doc.get("alerts")
    else:
        out["customer"] = {"full_name": c.get("full_name", ""), "city": c.get("city", "")}
        out["history"] = public_history(doc.get("history", []))
        out["payment"] = {k: v for k, v in (doc.get("payment") or {}).items() if k not in {"confirmed_by", "note", "admin_note"}}
        call = doc.get("call") or {}
        out["call"] = {"confirmed": bool(call.get("confirmed")), "at": call.get("at") if call.get("confirmed") else None}
    return out


def public_history(history: list) -> list:
    """What a customer may see of an order's timeline: real status changes and their own
    payment report, with Trey's note (e.g. a rider's name). Never staff emails or the
    internal notes kept from confirmation calls."""
    out, last = [], None
    for h in history or []:
        st, by = h.get("status"), h.get("by")
        if by == "customer" or st != last:
            out.append({"status": st, "at": h.get("at"), "note": (h.get("note") or None), "by": "customer" if by == "customer" else "store"})
        last = st
    return out
