"use client";

import { createContext, useContext } from "react";
import type { MessageDTO, NotifyLevel, ReadMarker, RoomSummary, UserLite } from "@/lib/types";
import type { PresenceState } from "@/components/ui/avatar";
import type { PushStatus } from "@/lib/push-client";
import type { UploadItem } from "./use-uploads";

export interface Flight {
  id: string;
  name: string;
  from: DOMRect;
  toRoomId: string;
}

export interface ChatCtx {
  me: UserLite;
  /** False until the first room list arrives: show placeholders, not "no rooms". */
  roomsLoaded: boolean;
  isAdmin: boolean;
  appName: string;
  rooms: RoomSummary[];
  activeRoomId: string | null;
  activeRoom: RoomSummary | null;
  messages: Record<string, MessageDTO[]>;
  hasMore: Record<string, boolean>;
  /** Per room: how far each other member has read. Missing until loaded. */
  reads: Record<string, ReadMarker[]>;
  uploads: UploadItem[];
  filePanelOpen: boolean;
  pulseRoomId: string | null;
  selectRoom: (id: string) => void;
  sendText: (roomId: string, body: string, replyToId?: string | null) => Promise<void>;
  sendSticker: (roomId: string, stickerId: string, replyToId?: string | null) => Promise<void>;
  toggleReaction: (message: MessageDTO, emoji: string) => Promise<void>;
  /** The message being answered in each room's composer. */
  replyingTo: Record<string, MessageDTO | null>;
  setReplyingTo: (roomId: string, m: MessageDTO | null) => void;
  setNotify: (roomId: string, notify: NotifyLevel) => Promise<void>;
  /** null when presence is unavailable (no realtime). */
  presenceOf: (userId: string) => PresenceState | null;
  statusOf: (u: Pick<UserLite, "id" | "statusText">) => string | null;
  myStatus: { statusText: string | null; dnd: boolean };
  setMyStatus: (patch: { statusText?: string | null; dnd?: boolean }) => Promise<void>;
  pushState: PushStatus;
  togglePush: () => Promise<PushStatus>;
  editMessage: (messageId: string, body: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  leaveRoom: (roomId: string) => Promise<void>;
  sendFiles: (roomId: string, files: File[], caption?: string) => void;
  dismissUpload: (key: string) => void;
  retryUpload: (key: string) => void;
  loadOlder: (roomId: string) => Promise<void>;
  openForward: (file: MessageDTO["file"] & {}, fromRoomId: string, origin: DOMRect | null) => void;
  toggleFilePanel: () => void;
  closeFilePanel: () => void;
  /** Phone: leave the open room for the room list. */
  closeRoom: () => void;
  openNewRoom: () => void;
  openPalette: () => void;
  openDirect: () => void;
  reloadRooms: () => Promise<void>;
  launchFlights: (f: Omit<Flight, "id">[]) => void;
}

export const Chat = createContext<ChatCtx | null>(null);

export function useChat() {
  const c = useContext(Chat);
  if (!c) throw new Error("useChat outside ChatApp");
  return c;
}
