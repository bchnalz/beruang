// Shapes shared by the API and the client. Dates travel as ISO strings.

export type Role = "owner" | "admin" | "member";

export interface UserLite {
  id: string;
  name: string;
  username: string | null;
  image: string | null;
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
  /** Client-only: id used for optimistic rendering before the server answers. */
  clientId?: string;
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

export type RealtimeEvent =
  | { type: "message.created"; message: MessageDTO }
  | { type: "message.updated"; message: MessageDTO }
  | { type: "message.deleted"; roomId: string; messageId: string }
  | { type: "room.added"; roomId: string }
  | { type: "room.updated"; roomId: string }
  | { type: "room.removed"; roomId: string }
  | { type: "session.ended" };
