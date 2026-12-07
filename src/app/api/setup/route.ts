import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/server/http";
import { createFirstAdmin } from "@/server/setup";
import { rateLimit } from "@/server/rate-limit";

const Body = z.object({
  username: z.string().max(64),
  name: z.string().max(100),
  password: z.string().max(200),
});

/** One-time: create the first admin while the database has no accounts. */
export const POST = route(async (req: Request) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  await rateLimit(`setup:${ip}`, 10, 60);
  const input = Body.parse(await req.json());
  const { username } = await createFirstAdmin(input);
  return NextResponse.json({ username }, { status: 201 });
});
