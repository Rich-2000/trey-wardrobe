"""Public store settings, media delivery and WebSocket endpoints."""
import asyncio

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from ..core.config import settings
from ..core.db import db, mongo
from ..core.realtime import hub
from ..core.security import admin_from_token, read_track_token
from ..services import payments

router = APIRouter(tags=["public"])

PUBLIC_SETTINGS = ("store_name", "momo_number", "momo_name", "momo_network", "whatsapp", "delivery_fee",
                   "free_delivery_threshold", "pickup_address", "announcement", "instagram")


@router.get("/api/settings")
async def public_settings(response: Response):
    s = await db().settings.find_one({"_id": "store"}) or {}
    # no browser caching, so a new announcement replaces the old one straight away
    response.headers["Cache-Control"] = "no-store"
    out = {k: s.get(k) for k in PUBLIC_SETTINGS}
    out["payment_options"] = payments.public_options(s)
    return out


@router.get("/api/media/{file_id}")
async def media(file_id: str, format: str = Query(default="webp", pattern="^(webp|jpg)$")):
    if not ObjectId.is_valid(file_id) or mongo.fs is None:
        raise HTTPException(404, "Not found")
    try:
        stream = await mongo.fs.open_download_stream(ObjectId(file_id))
    except Exception:
        raise HTTPException(404, "Not found")
    data = await stream.read()
    media_type = "image/webp"
    if format == "jpg":
        # social apps (WhatsApp, Facebook, X) render JPEG link previews most reliably
        import io

        from PIL import Image

        out = io.BytesIO()
        Image.open(io.BytesIO(data)).convert("RGB").save(out, "JPEG", quality=86, optimize=True)
        data, media_type = out.getvalue(), "image/jpeg"
    return Response(
        content=data,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/api/health")
async def health():
    try:
        await db().command("ping")
        ok = True
    except Exception:
        ok = False
    return {"status": "ok" if ok else "degraded", "db": ok, "realtime": "change_streams" if hub.change_streams else "local"}


async def _pump(ws: WebSocket, channel: str):
    await hub.join(channel, ws)
    try:
        while True:
            # client pings keep the socket alive through proxies; ignore content
            msg = await asyncio.wait_for(ws.receive_text(), timeout=75)
            if len(msg) > 64:
                break
            if msg == "ping":
                await ws.send_text('{"event":"pong"}')
    except (WebSocketDisconnect, asyncio.TimeoutError, RuntimeError):
        pass
    finally:
        await hub.leave(channel, ws)


def _origin_ok(ws: WebSocket) -> bool:
    origin = ws.headers.get("origin")
    return origin is None or origin in settings.CORS_ORIGINS or not settings.is_production


@router.websocket("/ws/public")
async def ws_public(ws: WebSocket):
    if not _origin_ok(ws):
        await ws.close(code=1008)
        return
    await ws.accept()
    await _pump(ws, "public")


@router.websocket("/ws/order")
async def ws_order(ws: WebSocket):
    """Live updates for one order. Auth via first message: the signed token the tracking
    endpoint issued after checking reference + phone (keeps it out of URLs and logs)."""
    if not _origin_ok(ws):
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        token = await asyncio.wait_for(ws.receive_text(), timeout=10)
        order_id = read_track_token(token[:200])
        if not order_id:
            raise ValueError
    except Exception:
        await ws.close(code=4401)
        return
    await ws.send_text('{"event":"ready"}')
    await _pump(ws, f"order:{order_id}")


@router.websocket("/ws/admin")
async def ws_admin(ws: WebSocket):
    """Auth via first message (keeps the JWT out of URLs and access logs)."""
    if not _origin_ok(ws):
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        token = await asyncio.wait_for(ws.receive_text(), timeout=10)
        await admin_from_token(token[:2048])
    except Exception:
        await ws.close(code=4401)
        return
    await ws.send_text('{"event":"ready"}')
    await _pump(ws, "admin")