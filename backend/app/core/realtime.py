"""Real-time event bus over WebSockets.

Events are written to the `events` collection. On MongoDB Atlas (a replica set)
every API worker watches that collection with a change stream, so an order
placed on worker A instantly reaches an admin connected to worker B. When
change streams are unavailable (local standalone Mongo, tests) the bus falls
back to in-process broadcasting.
"""
import asyncio
import json
import logging
from typing import Any, Dict, Set

from fastapi import WebSocket

from .db import db
from ..models.schemas import utcnow

log = logging.getLogger("trey.realtime")


class Hub:
    def __init__(self) -> None:
        self.channels: Dict[str, Set[WebSocket]] = {"admin": set(), "public": set()}
        self._lock = asyncio.Lock()
        self._stream_task: asyncio.Task | None = None
        self.change_streams = False

    async def join(self, channel: str, ws: WebSocket) -> None:
        async with self._lock:
            self.channels.setdefault(channel, set()).add(ws)

    async def leave(self, channel: str, ws: WebSocket) -> None:
        async with self._lock:
            subs = self.channels.get(channel)
            if subs is not None:
                subs.discard(ws)
                if not subs and channel.startswith("order:"):
                    del self.channels[channel]

    async def _broadcast_local(self, channel: str, message: Dict[str, Any]) -> None:
        data = json.dumps(message, default=str)
        dead = []
        for ws in list(self.channels.get(channel, ())):
            try:
                await asyncio.wait_for(ws.send_text(data), timeout=5)
            except Exception:
                dead.append(ws)
        for ws in dead:
            await self.leave(channel, ws)

    async def publish(self, channel: str, event: str, payload: Dict[str, Any]) -> None:
        message = {"event": event, "data": payload, "at": utcnow().isoformat()}
        if self.change_streams:
            try:
                await db().events.insert_one({"channel": channel, "message": message, "created_at": utcnow()})
                return
            except Exception as exc:
                log.warning("event insert failed, broadcasting locally: %s", exc)
        await self._broadcast_local(channel, message)

    async def start(self) -> None:
        try:
            # capped-size safety: keep only a day of events
            await db().events.create_index("created_at", expireAfterSeconds=86_400)
            stream = db().events.watch(full_document="updateLookup", max_await_time_ms=1000)
            await stream.close()
            self.change_streams = True
            self._stream_task = asyncio.create_task(self._watch())
            log.info("Realtime: MongoDB change streams enabled (multi-worker)")
        except Exception:
            self.change_streams = False
            log.info("Realtime: change streams unavailable, using in-process broadcast")

    async def _watch(self) -> None:
        backoff = 1
        while True:
            try:
                async with db().events.watch([{"$match": {"operationType": "insert"}}]) as stream:
                    backoff = 1
                    async for change in stream:
                        doc = change.get("fullDocument") or {}
                        await self._broadcast_local(doc.get("channel", "admin"), doc.get("message", {}))
            except asyncio.CancelledError:
                return
            except Exception as exc:
                log.warning("change stream dropped (%s); reconnecting in %ss", exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 30)

    async def stop(self) -> None:
        if self._stream_task:
            self._stream_task.cancel()


hub = Hub()


async def publish_order_update(order: Dict[str, Any], event: str = "order.updated") -> None:
    """Tell the customer watching this order that something changed. Only the bare status
    goes over the socket; the page then refetches the details through the owned endpoint."""
    await hub.publish(f"order:{order['_id']}", event, {"status": order.get("status"), "reference": order.get("reference")})
