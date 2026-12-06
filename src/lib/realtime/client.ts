"use client";

import { useEffect, useRef, useState } from "react";
import type * as AblyTypes from "ably";
import type { RealtimeEvent } from "@/lib/types";
import { REALTIME_EVENT, roomChannel, userChannel } from "./channels";

export type ConnectionState = "connecting" | "online" | "offline" | "polling";

/**
 * Subscribes to the user's channel and every room channel. When the server has
 * no realtime key (local development) it reports "polling" and the caller
 * refreshes on an interval instead.
 */
export function useRealtime(opts: {
  userId: string;
  roomIds: string[];
  onEvent: (e: RealtimeEvent) => void;
  onReconnect: () => void;
}) {
  const [state, setState] = useState<ConnectionState>("connecting");
  const clientRef = useRef<AblyTypes.Realtime | null>(null);
  const onEvent = useRef(opts.onEvent);
  const onReconnect = useRef(opts.onReconnect);
  useEffect(() => {
    onEvent.current = opts.onEvent;
    onReconnect.current = opts.onReconnect;
  });

  // Connect once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const probe = await fetch("/api/realtime/token");
      if (cancelled) return;
      const probeBody = await probe.json().catch(() => ({}));
      if (cancelled) return;
      if (probeBody?.disabled) {
        setState("polling");
        return;
      }
      const Ably = await import("ably");
      if (cancelled) return;
      const client = new Ably.Realtime({
        authUrl: "/api/realtime/token",
        clientId: opts.userId,
        echoMessages: false,
      });
      clientRef.current = client;
      let wasDisconnected = false;
      client.connection.on((change) => {
        if (change.current === "connected") {
          setState("online");
          if (wasDisconnected) onReconnect.current();
          wasDisconnected = false;
        } else if (["disconnected", "suspended", "failed"].includes(change.current)) {
          setState("offline");
          wasDisconnected = true;
        }
      });
      const handler = (msg: AblyTypes.InboundMessage) => onEvent.current(msg.data as RealtimeEvent);
      client.channels.get(userChannel(opts.userId)).subscribe(REALTIME_EVENT, handler);
    })().catch(() => setState("offline"));
    return () => {
      cancelled = true;
      clientRef.current?.close();
      clientRef.current = null;
    };
  }, [opts.userId]);

  // Follow room membership. New rooms need a fresh token for their capability.
  const key = [...opts.roomIds].sort().join(",");
  const subscribed = useRef(new Set<string>());
  useEffect(() => {
    const client = clientRef.current;
    if (!client) return;
    const wanted = new Set(key ? key.split(",") : []);
    const added = [...wanted].filter((id) => !subscribed.current.has(id));
    const removed = [...subscribed.current].filter((id) => !wanted.has(id));
    (async () => {
      if (added.length && subscribed.current.size) await client.auth.authorize();
      const handler = (msg: AblyTypes.InboundMessage) => onEvent.current(msg.data as RealtimeEvent);
      for (const id of added) {
        client.channels.get(roomChannel(id)).subscribe(REALTIME_EVENT, handler);
        subscribed.current.add(id);
      }
      for (const id of removed) {
        client.channels.get(roomChannel(id)).detach();
        subscribed.current.delete(id);
      }
    })().catch(console.error);
  }, [key, state]);

  return { state, client: clientRef };
}
