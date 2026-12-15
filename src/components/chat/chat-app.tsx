"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import type { FileDTO, MessageDTO, NotifyLevel, Reaction, ReadMarker, RealtimeEvent, RoomSummary, UserLite } from "@/lib/types";
import type { PresenceState } from "@/components/ui/avatar";
import { mentions, mentionsEveryone } from "@/lib/mentions";
import { disablePush, enablePush, syncPush, type PushStatus } from "@/lib/push-client";
import { backgroundInterval, chime, showLocalNotification, unlockAudioOnGesture } from "@/lib/notify-client";
import { useRealtime } from "@/lib/realtime/client";
import { ToastProvider, useToast } from "@/components/ui/toasts";
import { Chat, type ChatCtx, type Flight } from "./context";
import { useUploads } from "./use-uploads";
import { Sidebar } from "./sidebar";
import { MobileHome } from "./mobile-home";
import { UpdateBanner } from "./update-banner";
import { MobileSkeleton } from "./app-skeleton";
import { RoomView } from "./room-view";
import { FilePanel } from "./file-panel";
import { ForwardDialog } from "./forward-dialog";
import { DriveDialog, type TooLargeState } from "./drive-dialog";
import { NewRoomDialog } from "./new-room-dialog";
import { DirectDialog } from "./direct-dialog";
import { CommandPalette } from "./command-palette";
import { FlightLayer } from "./flight-layer";
import { EmptyState } from "./empty-state";
import { isMobileNow, useIsMobile } from "@/lib/use-media";
import { useAppHeight } from "./use-app-height";

const LAST_ROOM_KEY = "beruang:last-room";
const POLL_MS = 4000;
/** Polling with the tab hidden: slower, but still in time for a notification. */
const POLL_HIDDEN_MS = 10000;

export function ChatApp(props: { me: UserLite; appName: string; isAdmin: boolean }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <ChatShell {...props} />
      </ToastProvider>
    </MotionConfig>
  );
}

function mergeMessages(list: MessageDTO[] = [], incoming: MessageDTO[]) {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

/** Move one member's read marker forward (never back). */
function bumpRead(list: ReadMarker[] | undefined, userId: string, at: string) {
  if (!list?.some((r) => r.userId === userId && r.lastReadAt < at)) return list;
  return list.map((r) => (r.userId === userId && r.lastReadAt < at ? { ...r, lastReadAt: at } : r));
}

function ChatShell({ me, appName, isAdmin }: { me: UserLite; appName: string; isAdmin: boolean }) {
  const toast = useToast();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, MessageDTO[]>>({});
  const [hasMore, setHasMore] = useState<Record<string, boolean>>({});
  /** Per room: how far the other members have read (the ticks on my messages). */
  const [reads, setReads] = useState<Record<string, ReadMarker[]>>({});
  const [filePanelOpen, setFilePanelOpen] = useState(true);
  const [tooLarge, setTooLarge] = useState<TooLargeState | null>(null);
  const [forward, setForward] = useState<{ file: FileDTO; fromRoomId: string; origin: DOMRect | null } | null>(null);
  const [dialog, setDialog] = useState<"new-room" | "direct" | "palette" | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [pulseRoomId, setPulseRoomId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<Record<string, MessageDTO | null>>({});
  const [statusOverrides, setStatusOverrides] = useState<Record<string, string | null>>({});
  const [myStatus, setMyStatusState] = useState<{ statusText: string | null; dnd: boolean }>({ statusText: null, dnd: false });
  const [pushState, setPushState] = useState<PushStatus>("off");
  const myStatusRef = useRef(myStatus);
  const pushRef = useRef(pushState);
  useEffect(() => {
    myStatusRef.current = myStatus;
    pushRef.current = pushState;
  });
  const roomsRef = useRef(rooms);
  useEffect(() => {
    roomsRef.current = rooms;
  });
  const activeRef = useRef(activeRoomId);
  const messagesRef = useRef(messages);
  useEffect(() => {
    activeRef.current = activeRoomId;
    messagesRef.current = messages;
  });
  const selectRef = useRef<(id: string) => void>(() => {});
  /** Opened from a push notification: on a phone, go straight into that room. */
  const pushRoomRef = useRef<string | null>(null);

  /** Where each room stood at the last poll (polling mode only), to spot new messages. */
  const lastSeen = useRef<Map<string, string> | null>(null);
  const reloadRooms = useCallback(async () => {
    const { rooms } = await api<{ rooms: RoomSummary[] }>("/api/rooms");
    setRooms(rooms);
    setRoomsLoaded(true);
    return rooms;
  }, []);

  // First load: rooms, then the last room the user had open.
  useEffect(() => {
    // Initial data fetch; state is set after the network round-trip.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reloadRooms()
      .then((list) => {
        lastSeen.current ??= new Map(list.map((r) => [r.id, r.lastMessageAt]));
        // On a phone the room list is the home screen; only a notification opens a room directly.
        if (isMobileNow() && !pushRoomRef.current) return;
        const last = localStorage.getItem(LAST_ROOM_KEY);
        const pick = list.find((r) => r.id === last) ?? list[0];
        if (pick) selectRef.current(pick.id);
      })
      .catch(() => toast("error", "Gagal memuat ruangan."));
  }, [reloadRooms, toast]);

  /** Up to the last message this screen holds for the room (or up to now when none is loaded yet). */
  const markRead = useCallback((roomId: string) => {
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, unread: 0 } : r)));
    const seq = messagesRef.current[roomId]?.at(-1)?.seq;
    void api(`/api/rooms/${roomId}/read`, { method: "POST", json: seq ? { seq } : {} }).catch(() => {});
  }, []);

  const loadReads = useCallback(async (roomId: string) => {
    const { reads: list } = await api<{ reads: ReadMarker[] }>(`/api/rooms/${roomId}/read`);
    setReads((r) => ({ ...r, [roomId]: list }));
  }, []);

  const bumpReadOf = useCallback((roomId: string, userId: string, at: string) => {
    setReads((r) => {
      const next = bumpRead(r[roomId], userId, at);
      return next === r[roomId] ? r : { ...r, [roomId]: next! };
    });
  }, []);

  const loadMessages = useCallback(async (roomId: string) => {
    const { messages: list } = await api<{ messages: MessageDTO[] }>(`/api/rooms/${roomId}/messages`);
    setMessages((m) => ({ ...m, [roomId]: mergeMessages(m[roomId], list) }));
    setHasMore((h) => ({ ...h, [roomId]: list.length >= 50 }));
  }, []);

  const selectRoom = useCallback(
    (roomId: string) => {
      // Phone: opening a room is a history entry, so the system back gesture returns to the list.
      if (isMobileNow()) {
        const state = { beruangRoom: roomId };
        if (window.history.state?.beruangRoom) window.history.replaceState(state, "");
        else window.history.pushState(state, "");
      }
      setActiveRoomId(roomId);
      activeRef.current = roomId;
      localStorage.setItem(LAST_ROOM_KEY, roomId);
      if (!messagesRef.current[roomId]) {
        loadMessages(roomId).catch(() => toast("error", "Gagal memuat pesan."));
      }
      markRead(roomId);
      void loadReads(roomId).catch(() => {});
    },
    [loadMessages, loadReads, markRead, toast],
  );
  useEffect(() => {
    selectRef.current = selectRoom;
  });

  /** Phone: back from a room to the room list. */
  const closeRoom = useCallback(() => {
    if (window.history.state?.beruangRoom) {
      window.history.back(); // popstate below does the rest
      return;
    }
    setActiveRoomId(null);
    activeRef.current = null;
    setFilePanelOpen(false);
  }, []);
  useEffect(() => {
    const onPop = () => {
      if (!isMobileNow() || !activeRef.current || window.history.state?.beruangRoom) return;
      setActiveRoomId(null);
      activeRef.current = null;
      setFilePanelOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const loadOlder = useCallback(async (roomId: string) => {
    const first = messages[roomId]?.[0];
    if (!first) return;
    const { messages: list } = await api<{ messages: MessageDTO[] }>(
      `/api/rooms/${roomId}/messages?before=${first.seq}`,
    );
    setMessages((m) => ({ ...m, [roomId]: mergeMessages(m[roomId], list) }));
    setHasMore((h) => ({ ...h, [roomId]: list.length >= 50 }));
  }, [messages]);

  const notify = useCallback(
    (msg: MessageDTO) => {
      if (msg.sender.id === me.id || msg.kind === "system" || myStatusRef.current.dnd) return;
      const room = roomsRef.current.find((r) => r.id === msg.roomId);
      if (!room || room.notify === "none") return;
      const mentioned = msg.kind === "text" && (mentions(msg.body, me.username) || mentionsEveryone(msg.body));
      const visible = document.visibilityState === "visible" && activeRef.current === msg.roomId;
      if (visible || !(room.isDirect || mentioned || room.notify === "all")) return;
      chime();
      // With push on, the service worker shows the notification (also when this tab is closed).
      if (pushRef.current === "on") return;
      {
        // Same rule as push: no message text or file name on screen.
        const body = msg.file ? "Mengirim file" : msg.kind === "sticker" ? "Mengirim stiker" : "Pesan baru";
        void showLocalNotification({
          title: room.isDirect ? msg.sender.name : `${msg.sender.name} di ${room.name ?? appName}`,
          body,
          roomId: msg.roomId,
          onClick: () => selectRef.current(msg.roomId),
        });
      }
    },
    [me.id, me.username, appName],
  );

  const receive = useCallback(
    (msg: MessageDTO) => {
      setMessages((m) => (m[msg.roomId] ? { ...m, [msg.roomId]: mergeMessages(m[msg.roomId], [msg]) } : m));
      setRooms((rs) => {
        const isActive = activeRef.current === msg.roomId && document.visibilityState === "visible";
        const next = rs.map((r) =>
          r.id === msg.roomId
            ? {
                ...r,
                lastMessageAt: msg.createdAt,
                unread: isActive || msg.sender.id === me.id ? r.unread : r.unread + 1,
              }
            : r,
        );
        return next.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
      });
      if (msg.sender.id !== me.id) {
        // Whoever writes has read what came before (as in WhatsApp).
        bumpReadOf(msg.roomId, msg.sender.id, msg.createdAt);
        if (activeRef.current === msg.roomId && document.visibilityState === "visible") {
          void api(`/api/rooms/${msg.roomId}/read`, { method: "POST", json: { seq: msg.seq } }).catch(() => {});
        }
      }
    },
    [me.id, bumpReadOf],
  );

  const removeMessage = useCallback((roomId: string, messageId: string) => {
    setMessages((m) => (m[roomId] ? { ...m, [roomId]: m[roomId].filter((x) => x.id !== messageId) } : m));
  }, []);

  const replaceMessage = useCallback((msg: MessageDTO) => {
    setMessages((m) =>
      m[msg.roomId] ? { ...m, [msg.roomId]: m[msg.roomId].map((x) => (x.id === msg.id ? msg : x)) } : m,
    );
  }, []);

  const setReactions = useCallback((roomId: string, messageId: string, reactions: Reaction[]) => {
    setMessages((m) =>
      m[roomId]
        ? { ...m, [roomId]: m[roomId].map((x) => (x.id === messageId ? { ...x, reactions } : x)) }
        : m,
    );
  }, []);

  /** Leave the view of a room we are no longer in. */
  const dropRoom = useCallback(
    async (roomId: string) => {
      setMessages((m) => {
        const next = { ...m };
        delete next[roomId];
        return next;
      });
      const list = await reloadRooms();
      if (activeRef.current === roomId) {
        if (isMobileNow()) {
          setActiveRoomId(null);
          activeRef.current = null;
          return;
        }
        const next = list[0];
        if (next) selectRef.current(next.id);
        else setActiveRoomId(null);
      }
    },
    [reloadRooms],
  );

  const onEvent = useCallback(
    (e: RealtimeEvent) => {
      if (e.type === "message.created") {
        receive(e.message);
        notify(e.message);
      } else if (e.type === "message.updated") {
        replaceMessage(e.message);
      } else if (e.type === "message.deleted") {
        removeMessage(e.roomId, e.messageId);
      } else if (e.type === "message.reactions") {
        setReactions(e.roomId, e.messageId, e.reactions);
      } else if (e.type === "room.read") {
        if (e.userId !== me.id) bumpReadOf(e.roomId, e.userId, e.at);
      } else if (e.type === "user.status") {
        setStatusOverrides((m) => ({ ...m, [e.userId]: e.statusText }));
      } else if (e.type === "room.removed") {
        void dropRoom(e.roomId);
      } else if (e.type === "session.ended") {
        window.location.href = "/masuk";
      } else {
        void reloadRooms();
        // Someone joined or left: who the ticks wait for changes.
        if (e.type === "room.updated" && e.roomId === activeRef.current) void loadReads(e.roomId).catch(() => {});
      }
    },
    [loadReads, receive, notify, reloadRooms, replaceMessage, removeMessage, dropRoom, setReactions, bumpReadOf, me.id],
  );

  /**
   * After a dropped connection, fetch what every cached room missed (not just
   * the open one), so no conversation silently has holes.
   */
  const resync = useCallback(() => {
    void reloadRooms();
    if (activeRef.current) void loadReads(activeRef.current).catch(() => {});
    for (const [roomId, list] of Object.entries(messagesRef.current)) {
      const last = list.at(-1);
      if (!last) {
        void loadMessages(roomId);
        continue;
      }
      api<{ messages: MessageDTO[] }>(`/api/rooms/${roomId}/messages?after=${last.seq}&limit=200`)
        .then(({ messages: missed }) => {
          if (missed.length >= 200) {
            // Too far behind: start this room fresh.
            setMessages((m) => ({ ...m, [roomId]: [] }));
            void loadMessages(roomId);
          } else if (missed.length) {
            setMessages((m) => ({ ...m, [roomId]: mergeMessages(m[roomId], missed) }));
          }
        })
        .catch(() => {});
    }
  }, [reloadRooms, loadMessages, loadReads]);

  const { state: connection, presence: presenceMap } = useRealtime({
    userId: me.id,
    roomIds: rooms.map((r) => r.id),
    onEvent,
    onReconnect: resync,
  });

  /*
   * Without a realtime key (local server, development) the page polls. It keeps
   * polling with the tab hidden, from a worker timer the browser does not slow
   * down, so new messages in any room still chime and show a notification.
   */
  const pollBusy = useRef(false);
  const poll = useCallback(async () => {
    if (pollBusy.current) return;
    pollBusy.current = true;
    try {
      const list = await reloadRooms();
      roomsRef.current = list;
      // No realtime: the read ticks of the open room come with each round too.
      if (activeRef.current && document.visibilityState === "visible") void loadReads(activeRef.current).catch(() => {});
      const before = lastSeen.current;
      lastSeen.current = new Map(list.map((r) => [r.id, r.lastMessageAt]));
      if (!before) return;
      const changed = list.filter((r) => before.has(r.id) && r.lastMessageAt > before.get(r.id)!);
      for (const room of changed) {
        const loaded = messagesRef.current[room.id];
        const last = loaded?.at(-1);
        const { messages: fresh } = await api<{ messages: MessageDTO[] }>(
          last ? `/api/rooms/${room.id}/messages?after=${last.seq}` : `/api/rooms/${room.id}/messages`,
        );
        const since = before.get(room.id)!;
        const incoming = last ? fresh : fresh.filter((m) => m.createdAt > since);
        if (!incoming.length) continue;
        if (loaded) setMessages((m) => (m[room.id] ? { ...m, [room.id]: mergeMessages(m[room.id], incoming) } : m));
        if (activeRef.current === room.id && document.visibilityState === "visible") markRead(room.id);
        incoming.forEach(notify);
      }
    } catch {
      // Offline for a moment: the next round catches up.
    } finally {
      pollBusy.current = false;
    }
  }, [reloadRooms, markRead, notify, loadReads]);
  const pollRef = useRef(poll);
  useEffect(() => {
    pollRef.current = poll;
  });

  useEffect(() => {
    if (connection !== "polling") return;
    let stop = () => {};
    const start = () => {
      stop();
      const ms = document.visibilityState === "visible" ? POLL_MS : POLL_HIDDEN_MS;
      stop = backgroundInterval(() => void pollRef.current(), ms);
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", start);
    };
  }, [connection]);

  // Small laptop screens (or a zoomed browser): start with the file panel closed.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.innerWidth < 1100) setFilePanelOpen(false);
  }, []);

  // Mark read when the tab becomes visible again.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && activeRef.current) markRead(activeRef.current);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [markRead]);

  const uploads = useUploads({
    meId: me.id,
    onSent: receive,
    onError: (t) => toast("error", t),
    onTooLarge: (roomId, files) =>
      setTooLarge({
        roomId,
        roomName: rooms.find((r) => r.id === roomId)?.name ?? "ruangan ini",
        files: files.map((f) => ({ name: f.name, size: f.size })),
      }),
  });

  const sendText = useCallback(
    async (roomId: string, body: string, replyToId?: string | null) => {
      const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
        method: "POST",
        json: { kind: "text", body, replyToId: replyToId ?? null },
      });
      receive(message);
    },
    [receive],
  );

  const toggleReaction = useCallback(
    async (message: MessageDTO, emoji: string) => {
      const { reactions } = await api<{ reactions: Reaction[] }>(`/api/messages/${message.id}/reactions`, {
        method: "POST",
        json: { emoji },
      });
      setReactions(message.roomId, message.id, reactions);
    },
    [setReactions],
  );

  const setNotify = useCallback(async (roomId: string, notify: NotifyLevel) => {
    await api(`/api/rooms/${roomId}/notify`, { method: "PUT", json: { notify } });
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, notify } : r)));
  }, []);

  const setMyStatus = useCallback(
    async (patch: { statusText?: string | null; dnd?: boolean }) => {
      await api("/api/me/status", { method: "PATCH", json: patch });
      setMyStatusState((s) => ({ ...s, ...patch }));
      if (patch.statusText !== undefined) setStatusOverrides((m) => ({ ...m, [me.id]: patch.statusText ?? null }));
    },
    [me.id],
  );

  const togglePush = useCallback(async () => {
    const next = pushRef.current === "on" ? await disablePush() : await enablePush();
    setPushState(next);
    return next;
  }, []);

  // Load my status and the push state once.
  useEffect(() => {
    api<{ statusText: string | null; dnd: boolean }>("/api/me/status")
      .then(setMyStatusState)
      .catch(() => {});
    syncPush()
      .then(setPushState)
      .catch(() => setPushState("unsupported"));
  }, []);

  // Clicking a push notification opens its room (from the worker, or via ?room= on a fresh window).
  useEffect(() => {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    if (room) {
      url.searchParams.delete("room");
      window.history.replaceState(null, "", url.pathname + url.search);
      localStorage.setItem(LAST_ROOM_KEY, room);
      pushRoomRef.current = room;
    }
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "open-room" && e.data.roomId) selectRef.current(e.data.roomId);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, []);

  const presenceOf = useCallback(
    (userId: string): PresenceState | null =>
      connection === "polling" ? null : (presenceMap[userId] ?? "offline"),
    [presenceMap, connection],
  );

  const statusOf = useCallback(
    (u: Pick<UserLite, "id" | "statusText">) => (u.id in statusOverrides ? statusOverrides[u.id] : (u.statusText ?? null)),
    [statusOverrides],
  );

  const sendSticker = useCallback(
    async (roomId: string, stickerId: string, replyToId?: string | null) => {
      const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
        method: "POST",
        json: { kind: "sticker", stickerId, replyToId: replyToId ?? null },
      });
      receive(message);
    },
    [receive],
  );

  const editMessage = useCallback(
    async (messageId: string, body: string) => {
      const { message } = await api<{ message: MessageDTO }>(`/api/messages/${messageId}`, {
        method: "PATCH",
        json: { body },
      });
      replaceMessage(message);
    },
    [replaceMessage],
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      const roomId = Object.entries(messagesRef.current).find(([, l]) => l.some((m) => m.id === messageId))?.[0];
      await api(`/api/messages/${messageId}`, { method: "DELETE" });
      if (roomId) removeMessage(roomId, messageId);
    },
    [removeMessage],
  );

  const leaveRoom = useCallback(
    async (roomId: string) => {
      await api(`/api/rooms/${roomId}/members/${me.id}`, { method: "DELETE" });
      await dropRoom(roomId);
    },
    [me.id, dropRoom],
  );

  // Unread count in the tab title, so a background tab still shows activity.
  const totalUnread = rooms.reduce((n, r) => n + r.unread, 0);
  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread > 99 ? "99+" : totalUnread}) ${appName}` : appName;
  }, [totalUnread, appName]);

  // Warn before closing the tab while files are still uploading.
  const uploading = uploads.items.some((u) => u.status !== "error");
  useEffect(() => {
    if (!uploading) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [uploading]);

  const launchFlights = useCallback((list: Omit<Flight, "id">[]) => {
    setFlights((f) => [...f, ...list.map((x) => ({ ...x, id: crypto.randomUUID() }))]);
  }, []);

  // Global keyboard shortcuts (desktop first).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog((d) => (d === "palette" ? null : "palette"));
      } else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const i = rooms.findIndex((r) => r.id === activeRef.current);
        const next = rooms[(i + (e.key === "ArrowDown" ? 1 : -1) + rooms.length) % rooms.length];
        if (next) selectRoom(next.id);
      } else if (mod && e.key === ".") {
        e.preventDefault();
        setFilePanelOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rooms, selectRoom]);

  // Chimes need audio unlocked by a click or key press first.
  useEffect(() => unlockAudioOnGesture(), []);

  /*
   * Ask once for notification permission, after the first interaction. When
   * it is granted and the server has push keys, switch push on right away, so
   * notifications also arrive with the tab closed without a trip to settings.
   */
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "default") return;
    const ask = () => {
      void Notification.requestPermission().then(async (perm) => {
        if (perm !== "granted" || pushRef.current !== "off") return;
        setPushState(await enablePush().catch((): PushStatus => "off"));
      });
    };
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, []);

  // Register the worker on load too (not only when push is turned on), so the app can be installed.
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  useAppHeight();
  const isMobile = useIsMobile();

  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? null;

  const ctx: ChatCtx = useMemo(
    () => ({
      me,
      roomsLoaded,
      isAdmin,
      appName,
      rooms,
      activeRoomId,
      activeRoom,
      messages,
      hasMore,
      reads,
      uploads: uploads.items,
      filePanelOpen,
      pulseRoomId,
      selectRoom,
      sendText,
      sendSticker,
      editMessage,
      deleteMessage,
      leaveRoom,
      toggleReaction,
      replyingTo,
      setReplyingTo: (roomId: string, m: MessageDTO | null) => setReplyingTo((r) => ({ ...r, [roomId]: m })),
      setNotify,
      presenceOf,
      statusOf,
      myStatus,
      setMyStatus,
      pushState,
      togglePush,
      sendFiles: uploads.start,
      dismissUpload: uploads.dismiss,
      retryUpload: uploads.retry,
      loadOlder,
      openForward: (file, fromRoomId, origin) => {
        // Phone: the file sheet steps aside for the forward dialog.
        if (isMobileNow()) setFilePanelOpen(false);
        setForward({ file, fromRoomId, origin });
      },
      toggleFilePanel: () => setFilePanelOpen((o) => !o),
      closeFilePanel: () => setFilePanelOpen(false),
      closeRoom,
      openNewRoom: () => setDialog("new-room"),
      openPalette: () => setDialog("palette"),
      openDirect: () => setDialog("direct"),
      reloadRooms: async () => void (await reloadRooms()),
      launchFlights,
    }),
    [me, roomsLoaded, isAdmin, appName, rooms, activeRoomId, activeRoom, selectRoom, messages, hasMore, reads, uploads.items, uploads.start, uploads.dismiss, uploads.retry, filePanelOpen, pulseRoomId, sendText, sendSticker, editMessage, deleteMessage, leaveRoom, toggleReaction, replyingTo, setNotify, presenceOf, statusOf, myStatus, setMyStatus, pushState, togglePush, loadOlder, reloadRooms, launchFlights, closeRoom],
  );

  return (
    <Chat.Provider value={ctx}>
      {/* Desktop: three columns. Phone: the room list, or one room, full screen. */}
      <div className="app-frame flex overflow-hidden bg-cream md:min-w-[840px]">
        <Sidebar connection={connection} />
        {/* Before the first client render the width is unknown: the phone skeleton holds the place (hidden on desktop). */}
        {isMobile ? <MobileHome connection={connection} hidden={!!activeRoom} /> : !activeRoom && <MobileSkeleton />}
        <main className={`min-w-0 flex-1 ${activeRoom ? "flex max-md:page-dissolve" : "hidden md:flex"}`}>
          {activeRoom ? (
            <>
              <RoomView key={activeRoom.id} room={activeRoom} />
              <FilePanel />
            </>
          ) : (
            <EmptyState loaded={roomsLoaded} />
          )}
        </main>
      </div>

      <ForwardDialog state={forward} onClose={() => setForward(null)} />
      <DriveDialog state={tooLarge} onClose={() => setTooLarge(null)} onSend={(roomId, body) => sendText(roomId, body)} />
      <NewRoomDialog
        open={dialog === "new-room"}
        onClose={() => setDialog(null)}
        onCreated={async (id) => {
          await reloadRooms();
          selectRoom(id);
        }}
      />
      <DirectDialog
        open={dialog === "direct"}
        onClose={() => setDialog(null)}
        onOpened={async (id) => {
          await reloadRooms();
          selectRoom(id);
        }}
      />
      <CommandPalette open={dialog === "palette"} onClose={() => setDialog(null)} />
      <UpdateBanner />
      <FlightLayer
        flights={flights}
        onLanded={(f) => {
          setFlights((list) => list.filter((x) => x.id !== f.id));
          setPulseRoomId(f.toRoomId);
          setTimeout(() => setPulseRoomId((p) => (p === f.toRoomId ? null : p)), 700);
        }}
      />
    </Chat.Provider>
  );
}
