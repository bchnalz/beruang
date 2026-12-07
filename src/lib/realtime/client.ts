"use client";

import { useEffect, useRef, useState } from "react";
import type * as AblyTypes from "ably";
import type { PresenceData, RealtimeEvent } from "@/lib/types";
import { PRESENCE_CHANNEL, REALTIME_EVENT, roomChannel, userChannel } from "./channels";

export type PresenceMap = Record<string, "online" | "idle">;

/** Idle after this long with the tab hidden or no keyboard/mouse input. */
const IDLE_MS = 5 * 60 * 1000;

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
  const [presence, setPresence] = useState<PresenceMap>({});
  const myPresence = useRef<PresenceData>({ state: "online" });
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

      // Presence: one entry per open tab; a person is online if any tab is.
      const channel = client.channels.get(PRESENCE_CHANNEL);
      const refresh = async () => {
        const members = await channel.presence.get();
        const next: PresenceMap = {};
        for (const m of members) {
          const st = (m.data as PresenceData | undefined)?.state === "idle" ? "idle" : "online";
          if (next[m.clientId] !== "online") next[m.clientId] = st;
        }
        if (!cancelled) setPresence(next);
      };
      await channel.presence.subscribe(() => void refresh().catch(() => {}));
      await channel.presence.enter(myPresence.current);
      await refresh();
    })().catch(() => setState((s) => (s === "polling" ? s : "offline")));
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

  // Idle detection: hidden tab or no input for IDLE_MS.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const set = (st: PresenceData["state"]) => {
      if (myPresence.current.state === st) return;
      myPresence.current = { state: st };
      const c = clientRef.current;
      if (c?.connection.state === "connected") void c.channels.get(PRESENCE_CHANNEL).presence.update(myPresence.current).catch(() => {});
    };
    const active = () => {
      set("online");
      clearTimeout(timer);
      timer = setTimeout(() => set("idle"), IDLE_MS);
    };
    const onVis = () => (document.visibilityState === "visible" ? active() : undefined);
    const events = ["pointerdown", "keydown", "mousemove", "wheel"] as const;
    let last = 0;
    const throttled = () => {
      const now = Date.now();
      if (now - last > 15_000) {
        last = now;
        active();
      }
    };
    events.forEach((e) => window.addEventListener(e, throttled, { passive: true }));
    document.addEventListener("visibilitychange", onVis);
    active();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, throttled));
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return { state, presence, client: clientRef };
}
