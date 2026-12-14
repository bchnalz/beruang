import "server-only";
import { after } from "next/server";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import webpush from "web-push";
import { db } from "@/db";
import { pushSubscriptions, roomMembers, rooms, user } from "@/db/schema";
import type { MessageDTO } from "@/lib/types";
import { mentions, mentionsEveryone } from "@/lib/mentions";

export const pushEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function configure() {
  if (configured || !pushEnabled()) return pushEnabled();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  roomId: string;
  messageId: string;
  tag: string;
}

/**
 * What the lock screen shows. Never the message text or file name: phones lie
 * on desks in wards, and the content may be about a patient. Open the app to read.
 */
function previewOf(m: MessageDTO) {
  if (m.file) return m.forwardedFrom ? "Meneruskan file" : "Mengirim file";
  if (m.kind === "sticker") return "Mengirim stiker";
  return "Pesan baru";
}

/**
 * Who gets a push for a message: in a DM the other person; in a room, members
 * set to "all", plus those mentioned (by @username or @semua) unless they muted
 * the room. Nobody in "do not disturb", nobody deactivated, never the sender.
 */
async function recipients(m: MessageDTO) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, m.roomId));
  if (!room) return { room: null, userIds: [] as string[] };
  const members = await db
    .select({ id: user.id, username: user.username, notify: roomMembers.notify })
    .from(roomMembers)
    .innerJoin(user, eq(user.id, roomMembers.userId))
    .where(
      and(
        eq(roomMembers.roomId, m.roomId),
        ne(user.id, m.sender.id),
        eq(user.dnd, false),
        isNull(user.deactivatedAt),
      ),
    );
  const everyone = m.kind === "text" && mentionsEveryone(m.body);
  const userIds = members
    .filter((u) => {
      if (u.notify === "none") return false;
      if (room.isDirect || u.notify === "all") return true;
      return m.kind === "text" && (everyone || mentions(m.body, u.username));
    })
    .map((u) => u.id);
  return { room, userIds };
}

async function sendFor(m: MessageDTO) {
  if (m.kind === "system") return;
  const { room, userIds } = await recipients(m);
  if (!room || !userIds.length) return;
  const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds));
  if (!subs.length) return;
  const payload: PushPayload = {
    title: room.isDirect ? m.sender.name : `${m.sender.name} · ${room.name}`,
    body: previewOf(m),
    roomId: m.roomId,
    messageId: m.id,
    tag: `room-${m.roomId}`,
  };
  const gone: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 12, urgency: room.isDirect ? "high" : "normal" },
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410: the browser dropped this subscription.
        if (status === 404 || status === 410) gone.push(s.id);
        else console.error("push failed", status, err);
      }
    }),
  );
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
}

/** Send pushes after the response is out, so posting a message stays fast. */
export function notifyNewMessages(list: MessageDTO[]) {
  if (!configure() || !list.length) return;
  const run = async () => {
    for (const m of list) {
      try {
        await sendFor(m);
      } catch (err) {
        console.error("push dispatch failed", err);
      }
    }
  };
  try {
    after(run);
  } catch {
    // Outside a request (scripts): just run it.
    void run();
  }
}

