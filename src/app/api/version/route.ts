import { NextResponse } from "next/server";

/**
 * The build that is live now. Static per deployment, so a new deployment
 * answers with its own id. Open pages compare it with the id they were built
 * with (see useUpdateCheck).
 */
export function GET() {
  return NextResponse.json(
    { buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? "" },
    { headers: { "cache-control": "no-store" } },
  );
}
