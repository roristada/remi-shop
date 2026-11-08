import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness probe for the host's health check (DigitalOcean polls every 10 s). Touches no database
 * or Supabase service: probing a real page ran a dozen queries per poll and used up the Supabase
 * egress quota.
 */
export function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
