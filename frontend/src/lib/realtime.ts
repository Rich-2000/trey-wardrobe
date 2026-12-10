"use client";
import { useEffect, useRef, useState } from "react";
import { WS_URL } from "./api";

export type RtEvent = { event: string; data: any; at?: string };

/**
 * Resilient WebSocket hook: exponential back-off reconnect, heartbeat pings,
 * pauses while the tab is hidden, optional auth via the first message.
 */
/** `public`: catalogue/settings changes. `admin`: needs the JWT. `order`: one order's live
 *  updates, needs the signed token the tracking endpoint issues after checking ref + phone. */
export function useRealtime(channel: "public" | "admin" | "order", onEvent: (e: RtEvent) => void, token?: string | null) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting");

  useEffect(() => {
    if (channel !== "public" && !token) return;
    let ws: WebSocket | null = null;
    let retry = 0;
    let closed = false;
    let ping: ReturnType<typeof setInterval> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (closed) return;
      setStatus("connecting");
      try {
        ws = new WebSocket(`${WS_URL}/ws/${channel}`);
      } catch {
        schedule();
        return;
      }
      ws.onopen = () => {
        if (channel !== "public" && token) ws?.send(token);
        else setStatus("live");
        retry = 0;
        ping = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 25_000);
      };
      ws.onmessage = (m) => {
        try {
          const e = JSON.parse(m.data) as RtEvent;
          if (e.event === "ready") setStatus("live");
          else if (e.event !== "pong") handler.current(e);
        } catch {}
      };
      ws.onclose = (ev) => {
        clearInterval(ping);
        setStatus("offline");
        if (ev.code === 4401) return; // auth rejected: don't hammer the server
        schedule();
      };
      ws.onerror = () => ws?.close();
    };
    const schedule = () => {
      if (closed) return;
      const delay = Math.min(30_000, 1000 * 2 ** retry++) + Math.random() * 500;
      timer = setTimeout(connect, delay);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && (!ws || ws.readyState > 1)) {
        clearTimeout(timer);
        retry = 0;
        connect();
      }
    };
    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      clearInterval(ping);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      ws?.close();
    };
  }, [channel, token]);

  return status;
}
