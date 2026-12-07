import "server-only";
import Ably from "ably";
import type { RealtimeEvent } from "@/lib/types";
import { PRESENCE_CHANNEL, REALTIME_EVENT, roomChannel, userChannel } from "@/lib/realtime/channels";

/**
 * The only place that talks to the realtime provider. Swap Ably for Vercel
 * WebSockets + Redis by reimplementing these functions; nothing else changes.
 */

let rest: Ably.Rest | null = null;

export const realtimeEnabled = () => Boolean(process.env.ABLY_API_KEY);

if (!realtimeEnabled() && process.env.VERCEL_ENV === "production") {
  console.error("ABLY_API_KEY belum diatur di produksi: klien jatuh ke polling lambat.");
}

function client() {
  if (!realtimeEnabled()) return null;
  rest ??= new Ably.Rest({ key: process.env.ABLY_API_KEY! });
  return rest;
}

async function publish(channel: string, event: RealtimeEvent) {
  const c = client();
  if (!c) return; // polling fallback in development
  try {
    await c.channels.get(channel).publish(REALTIME_EVENT, event);
  } catch (err) {
    // A failed broadcast must never fail the write: clients resync on reconnect.
    console.error("realtime publish failed", channel, err);
  }
}

export const publishToRoom = (roomId: string, event: RealtimeEvent) =>
  publish(roomChannel(roomId), event);

export const publishToUser = (userId: string, event: RealtimeEvent) =>
  publish(userChannel(userId), event);

/** Token scoped to the user's own channel and the rooms they belong to. */
export async function createTokenRequest(userId: string, roomIds: string[]) {
  const c = client();
  if (!c) return null;
  const capability: Record<string, Ably.capabilityOp[]> = {
    [userChannel(userId)]: ["subscribe"],
    [PRESENCE_CHANNEL]: ["presence", "subscribe"],
  };
  for (const id of roomIds) capability[roomChannel(id)] = ["subscribe"];
  return c.auth.createTokenRequest({
    clientId: userId,
    capability: JSON.stringify(capability),
    // Short-lived: someone removed from a room (or deactivated) loses the
    // capability within minutes, since the client must ask for a new token.
    ttl: 10 * 60 * 1000,
  });
}
