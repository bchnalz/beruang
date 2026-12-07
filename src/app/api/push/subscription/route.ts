import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { pushEnabled } from "@/server/push";

/** The VAPID public key the browser needs to subscribe (null when push is off). */
export const GET = route(async () => {
  await requireUser();
  return NextResponse.json({ publicKey: pushEnabled() ? process.env.VAPID_PUBLIC_KEY : null });
});

const Sub = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Save this browser's subscription (replacing whoever had it before). */
export const POST = route(async (req: Request) => {
  const me = await requireUser();
  const sub = await readJson(req, Sub);
  await db
    .insert(pushSubscriptions)
    .values({
      userId: me.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
  return NextResponse.json({ ok: true }, { status: 201 });
});

const Del = z.object({ endpoint: z.string().max(2000) });

export const DELETE = route(async (req: Request) => {
  const me = await requireUser();
  const { endpoint } = await readJson(req, Del);
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, me.id)));
  return NextResponse.json({ ok: true });
});
