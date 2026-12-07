import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/* ------------------------------------------------------------------ */
/* Better Auth core tables                                             */
/* ------------------------------------------------------------------ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Login name (lowercase). Accounts are created by an admin, never by sign-up. */
  username: text("username").unique(),
  displayUsername: text("display_username"),
  /** "admin" can open /admin and manage every account and room. */
  role: text("role").notNull().default("user"),
  /** Set when an admin creates the account or resets its password. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  /** A deactivated account cannot sign in and has no sessions. */
  deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
  /** Short status the person sets, e.g. "Sedang rapat sampai 14.00". */
  statusText: text("status_text"),
  /** Do not disturb: no push notifications or sounds. */
  dnd: boolean("dnd").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Better Auth rate-limit counters, shared by every serverless instance. */
export const rateLimit = pgTable("rate_limit", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ------------------------------------------------------------------ */
/* App tables                                                          */
/* ------------------------------------------------------------------ */

export const memberRole = pgEnum("member_role", ["owner", "admin", "member"]);
/** Which messages in a room notify a member: every message, only mentions, or none. */
export const notifyLevel = pgEnum("notify_level", ["all", "mention", "none"]);
export const messageKind = pgEnum("message_kind", ["text", "file", "system", "sticker"]);

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    isPrivate: boolean("is_private").notNull().default(false),
    /** A direct-message room between exactly two people. */
    isDirect: boolean("is_direct").notNull().default(false),
    /** For DMs: the two user ids sorted and joined with ":" so a pair has one room. */
    directKey: text("direct_key"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("rooms_slug_idx").on(t.slug),
    uniqueIndex("rooms_direct_key_idx").on(t.directKey),
  ],
);

export const roomMembers = pgTable(
  "room_members",
  {
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("member"),
    joinedAt: createdAt(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    notify: notifyLevel("notify").notNull().default("mention"),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index("room_members_user_idx").on(t.userId),
  ],
);

/**
 * One row per uploaded blob. A file can appear in many rooms through many
 * messages (forwarding never re-uploads), so access is always checked through
 * the rooms where a message points at it.
 */
export const files = pgTable(
  "files",
  {
    id: id(),
    pathname: text("pathname").notNull(),
    url: text("url").notNull(),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    /** The blob is gone (deleted by a person or by retention); the row stays for history. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("files_pathname_idx").on(t.pathname),
    index("files_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    /** Strictly increasing order of messages: the cursor for paging and resync. */
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    senderId: text("sender_id")
      .notNull()
      .references(() => user.id),
    kind: messageKind("kind").notNull().default("text"),
    body: text("body").notNull().default(""),
    fileId: text("file_id").references(() => files.id),
    forwardedFromRoomId: text("forwarded_from_room_id").references(
      () => rooms.id,
      { onDelete: "set null" },
    ),
    /** The message this one answers (same room). */
    replyToId: text("reply_to_id").references((): AnyPgColumn => messages.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [
    index("messages_room_created_idx").on(t.roomId, t.createdAt),
    index("messages_room_seq_idx").on(t.roomId, t.seq),
    index("messages_file_idx").on(t.fileId),
    index("messages_search_idx").using(
      "gin",
      sql`to_tsvector('simple', ${t.body})`,
    ),
  ],
);

/** One row per person per emoji per message. */
export const messageReactions = pgTable(
  "message_reactions",
  {
    messageId: text("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.userId, t.emoji] })],
);

/** Web Push subscriptions: one per browser the person allowed notifications in. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/** Who did what: sign-in management, downloads, forwards, deletions. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    roomId: text("room_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_created_idx").on(t.createdAt),
    index("audit_log_target_idx").on(t.targetType, t.targetId),
  ],
);

/** Small key/value settings an admin changes at runtime (e.g. the connected Google Drive). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * An upload to Google Drive in progress. The browser sends the file in chunks
 * through /api/uploads/[id]; the resumable session URL never leaves the server.
 */
export const driveUploads = pgTable(
  "drive_uploads",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sessionUrl: text("session_url").notNull(),
    received: bigint("received", { mode: "number" }).notNull().default(0),
    /** Set when Drive confirms the last chunk. */
    driveFileId: text("drive_file_id"),
    createdAt: createdAt(),
  },
  (t) => [index("drive_uploads_created_idx").on(t.createdAt)],
);

export type Room = typeof rooms.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type MemberRole = (typeof memberRole.enumValues)[number];
