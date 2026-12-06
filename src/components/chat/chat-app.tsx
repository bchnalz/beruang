"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import type { FileDTO, MessageDTO, RealtimeEvent, RoomSummary, UserLite } from "@/lib/types";
import { useRealtime } from "@/lib/realtime/client";
import { ToastProvider, useToast } from "@/components/ui/toasts";
import { Chat, type ChatCtx, type Flight } from "./context";
import { useUploads } from "./use-uploads";
import { Sidebar } from "./sidebar";
import { RoomView } from "./room-view";
import { FilePanel } from "./file-panel";
import { ForwardDialog } from "./forward-dialog";
import { NewRoomDialog } from "./new-room-dialog";
import { DirectDialog } from "./direct-dialog";
import { CommandPalette } from "./command-palette";
import { FlightLayer } from "./flight-layer";
import { EmptyState } from "./empty-state";

const LAST_ROOM_KEY = "beruang:last-room";
const POLL_MS = 4000;

export function ChatApp(props: { me: UserLite; appName: string }) {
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
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function ChatShell({ me, appName }: { me: UserLite; appName: string }) {
  const toast = useToast();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, MessageDTO[]>>({});
  const [hasMore, setHasMore] = useState<Record<string, boolean>>({});
  const [filePanelOpen, setFilePanelOpen] = useState(true);
  const [forward, setForward] = useState<{ file: FileDTO; fromRoomId: string; origin: DOMRect | null } | null>(null);
  const [dialog, setDialog] = useState<"new-room" | "direct" | "palette" | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [pulseRoomId, setPulseRoomId] = useState<string | null>(null);
  const activeRef = useRef(activeRoomId);
  const messagesRef = useRef(messages);
  useEffect(() => {
    activeRef.current = activeRoomId;
    messagesRef.current = messages;
  });
  const selectRef = useRef<(id: string) => void>(() => {});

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
        const last = localStorage.getItem(LAST_ROOM_KEY);
        const pick = list.find((r) => r.id === last) ?? list[0];
        if (pick) selectRef.current(pick.id);
      })
      .catch(() => toast("error", "Gagal memuat ruangan."));
  }, [reloadRooms, toast]);

  const markRead = useCallback((roomId: string) => {
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, unread: 0 } : r)));
    void api(`/api/rooms/${roomId}/read`, { method: "POST" }).catch(() => {});
  }, []);

  const loadMessages = useCallback(async (roomId: string) => {
    const { messages: list } = await api<{ messages: MessageDTO[] }>(`/api/rooms/${roomId}/messages`);
    setMessages((m) => ({ ...m, [roomId]: mergeMessages(m[roomId], list) }));
    setHasMore((h) => ({ ...h, [roomId]: list.length >= 50 }));
  }, []);

  const selectRoom = useCallback(
    (roomId: string) => {
      setActiveRoomId(roomId);
      activeRef.current = roomId;
      localStorage.setItem(LAST_ROOM_KEY, roomId);
      if (!messagesRef.current[roomId]) {
        loadMessages(roomId).catch(() => toast("error", "Gagal memuat pesan."));
      }
      markRead(roomId);
    },
    [loadMessages, markRead, toast],
  );
  useEffect(() => {
    selectRef.current = selectRoom;
  });

  const loadOlder = useCallback(async (roomId: string) => {
    const first = messages[roomId]?.[0];
    if (!first) return;
    const { messages: list } = await api<{ messages: MessageDTO[] }>(
      `/api/rooms/${roomId}/messages?before=${encodeURIComponent(first.createdAt)}`,
    );
    setMessages((m) => ({ ...m, [roomId]: mergeMessages(m[roomId], list) }));
    setHasMore((h) => ({ ...h, [roomId]: list.length >= 50 }));
  }, [messages]);

  const notify = useCallback(
    (msg: MessageDTO) => {
      if (msg.sender.id === me.id || msg.kind === "system") return;
      const room = rooms.find((r) => r.id === msg.roomId);
      const mentioned = msg.body.toLowerCase().includes(`@${me.name.toLowerCase().split(" ")[0]}`);
      const visible = document.visibilityState === "visible" && activeRef.current === msg.roomId;
      if (visible || !(room?.isDirect || mentioned)) return;
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification(room?.isDirect ? msg.sender.name : `${msg.sender.name} di ${room?.name ?? appName}`, {
          body: msg.file ? `Mengirim file: ${msg.file.name}` : msg.body.slice(0, 140),
          tag: msg.roomId,
        });
        n.onclick = () => {
          window.focus();
          selectRef.current(msg.roomId);
        };
      }
    },
    [me.id, me.name, rooms, appName],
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
      if (activeRef.current === msg.roomId && document.visibilityState === "visible" && msg.sender.id !== me.id) {
        void api(`/api/rooms/${msg.roomId}/read`, { method: "POST" }).catch(() => {});
      }
    },
    [me.id],
  );

  const onEvent = useCallback(
    (e: RealtimeEvent) => {
      if (e.type === "message.created") {
        receive(e.message);
        notify(e.message);
      } else {
        void reloadRooms();
      }
    },
    [receive, notify, reloadRooms],
  );

  const resync = useCallback(() => {
    void reloadRooms();
    const id = activeRef.current;
    if (id) void loadMessages(id);
  }, [reloadRooms, loadMessages]);

  const { state: connection } = useRealtime({
    userId: me.id,
    roomIds: rooms.map((r) => r.id),
    onEvent,
    onReconnect: resync,
  });

  // Development fallback when no realtime key is configured.
  useEffect(() => {
    if (connection !== "polling") return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void reloadRooms();
      const id = activeRef.current;
      const last = id ? messages[id]?.at(-1) : null;
      if (id && last) {
        api<{ messages: MessageDTO[] }>(`/api/rooms/${id}/messages?after=${encodeURIComponent(last.createdAt)}`)
          .then(({ messages: list }) => list.forEach(receive))
          .catch(() => {});
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [connection, messages, receive, reloadRooms]);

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
  });

  const sendText = useCallback(
    async (roomId: string, body: string) => {
      const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
        method: "POST",
        json: { kind: "text", body },
      });
      receive(message);
    },
    [receive],
  );

  const sendSticker = useCallback(
    async (roomId: string, stickerId: string) => {
      const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
        method: "POST",
        json: { kind: "sticker", stickerId },
      });
      receive(message);
    },
    [receive],
  );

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

  // Ask once for notification permission, after the first interaction.
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "default") return;
    const ask = () => void Notification.requestPermission();
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, []);

  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? null;

  const ctx: ChatCtx = useMemo(
    () => ({
      me,
      appName,
      rooms,
      activeRoomId,
      activeRoom,
      messages,
      hasMore,
      uploads: uploads.items,
      filePanelOpen,
      pulseRoomId,
      selectRoom,
      sendText,
      sendSticker,
      sendFiles: uploads.start,
      dismissUpload: uploads.dismiss,
      loadOlder,
      openForward: (file, fromRoomId, origin) => setForward({ file, fromRoomId, origin }),
      toggleFilePanel: () => setFilePanelOpen((o) => !o),
      openNewRoom: () => setDialog("new-room"),
      openPalette: () => setDialog("palette"),
      openDirect: () => setDialog("direct"),
      reloadRooms: async () => void (await reloadRooms()),
      launchFlights,
    }),
    [me, appName, rooms, activeRoomId, activeRoom, selectRoom, messages, hasMore, uploads.items, uploads.start, uploads.dismiss, filePanelOpen, pulseRoomId, sendText, sendSticker, loadOlder, reloadRooms, launchFlights],
  );

  return (
    <Chat.Provider value={ctx}>
      <div className="flex h-dvh min-w-[960px] overflow-hidden bg-cream">
        <Sidebar connection={connection} />
        <main className="flex min-w-0 flex-1">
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
