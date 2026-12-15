// Shapes shared by the API and the client. Dates travel as ISO strings.

export type Role = "owner" | "admin" | "member";

export interface UserLite {
  id: string;
  name: string;
  username: string | null;
  image: string | null;
  /** The status line they set ("Sedang rapat"). */
  statusText?: string | null;
}

export interface RoomSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isPrivate: boolean;
  isDirect: boolean;
  role: Role;
  unread: number;
  notify: NotifyLevel;
  lastMessageAt: string;
  /** For DMs: the other person. */
  peer: UserLite | null;
}

export interface FileDTO {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
  /** The blob was deleted; only the name remains. */
  deleted: boolean;
}

export interface MessageDTO {
  id: string;
  /** Strictly increasing per database: order and paging cursor. */
  seq: number;
  roomId: string;
  /** For "sticker", body holds the sticker id ("<pack>/<name>"). */
  kind: "text" | "file" | "system" | "sticker";
  body: string;
  createdAt: string;
  editedAt: string | null;
  sender: UserLite;
  file: FileDTO | null;
  forwardedFrom: { id: string; name: string } | null;
  /** The message this one answers, as a short preview. */
  replyTo: ReplyPreview | null;
  reactions: Reaction[];
  /** Client-only: id used for optimistic rendering before the server answers. */
  clientId?: string;
}

export interface ReplyPreview {
  id: string;
  sender: { id: string; name: string };
  kind: MessageDTO["kind"];
  /** First ~160 characters of the text, or the sticker id. */
  body: string;
  fileName: string | null;
}

export interface Reaction {
  emoji: string;
  users: { id: string; name: string }[];
}

export type NotifyLevel = "all" | "mention" | "none";

/** Presence data each open tab publishes. */
export interface PresenceData {
  state: "online" | "idle";
}

export interface RoomFileDTO extends FileDTO {
  messageId: string;
  sharedAt: string;
  sharedBy: UserLite;
}

export interface SearchHit {
  message: MessageDTO;
  roomName: string;
}

/** Where another member of a room has read up to (read receipts). */
export interface ReadMarker {
  userId: string;
  name: string;
  /** Every message created at or before this moment counts as read by them. */
  lastReadAt: string;
  /** Messages from before they joined do not wait for them. */
  joinedAt: string;
}

export type RealtimeEvent =
  | { type: "message.created"; message: MessageDTO }
  | { type: "message.updated"; message: MessageDTO }
  | { type: "message.deleted"; roomId: string; messageId: string }
  | { type: "message.reactions"; roomId: string; messageId: string; reactions: Reaction[] }
  | { type: "room.read"; roomId: string; userId: string; at: string }
  | { type: "user.status"; userId: string; statusText: string | null }
  | { type: "room.added"; roomId: string }
  | { type: "room.updated"; roomId: string }
  | { type: "room.removed"; roomId: string }
  | { type: "session.ended" };
