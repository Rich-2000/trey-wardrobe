"""Public catalogue endpoints."""
import math
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Query, Response

from ..core.db import db
from ..core.sanitize import safe_regex
from ..core.serialize import product_out, to_minor
from ..models.schemas import Category, Gender

router = APIRouter(prefix="/api/products", tags=["products"])

SORTS = {
    "newest": [("created_at", -1)],
    "price_asc": [("price_minor", 1)],
    "price_desc": [("price_minor", -1)],
    "name": [("name", 1)],
}


@router.get("")
async def list_products(
    response: Response,
    category: Optional[Category] = None,
    gender: Optional[Gender] = None,
    q: Optional[str] = Query(default=None, max_length=60),
    featured: Optional[bool] = None,
    sale: Optional[bool] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    sort: Literal["newest", "price_asc", "price_desc", "name"] = "newest",
    page: int = Query(default=1, ge=1, le=500),
    limit: int = Query(default=24, ge=1, le=60),
):
    f: dict = {"is_active": True}
    if category:
        f["category"] = category.value
    if gender:
        # unisex pieces show up for both men and women
        f["gender"] = {"$in": [gender.value, "unisex"]} if gender != Gender.unisex else "unisex"
    if featured is not None:
        f["is_featured"] = featured
    if sale:
        f["compare_at_minor"] = {"$gt": 0}
    if q:
        rx = {"$regex": safe_regex(q), "$options": "i"}
        f["$or"] = [{"name": rx}, {"tags": rx}, {"category": rx}]
    price: dict = {}
    if min_price is not None:
        price["$gte"] = to_minor(min_price)
    if max_price is not None:
        price["$lte"] = to_minor(max_price)
    if price:
        f["price_minor"] = price

    total = await db().products.count_documents(f)
    cursor = db().products.find(f).sort(SORTS[sort]).skip((page - 1) * limit).limit(limit)
    items = [product_out(p) async for p in cursor]
    response.headers["Cache-Control"] = "public, max-age=15, stale-while-revalidate=60"
    return {"items": items, "total": total, "page": page, "pages": max(1, math.ceil(total / limit))}


@router.get("/batch/by-slug")
async def batch(response: Response, slugs: str = Query(max_length=2000)):
    """Live cart sync: current price, stock and availability for the slugs in a bag."""
    wanted = [s for s in slugs.split(",") if s and len(s) <= 90 and all(c.isalnum() or c == "-" for c in s)][:60]
    items = [product_out(p) async for p in db().products.find({"slug": {"$in": wanted}, "is_active": True})]
    response.headers["Cache-Control"] = "no-store"
    return {"items": items}


@router.get("/{slug}")
async def get_product(slug: str, response: Response):
    if len(slug) > 90 or not all(c.isalnum() or c == "-" for c in slug):
        raise HTTPException(404, "Product not found")
    p = await db().products.find_one({"slug": slug, "is_active": True})
    if not p:
        raise HTTPException(404, "Product not found")
    related = db().products.find(
        {"is_active": True, "category": p["category"], "_id": {"$ne": p["_id"]}}
    ).limit(4)
    response.headers["Cache-Control"] = "public, max-age=15, stale-while-revalidate=60"
    return {"product": product_out(p), "related": [product_out(r) async for r in related]}
