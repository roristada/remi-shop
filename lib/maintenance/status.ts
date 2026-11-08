/**
 * Maintenance mode: while Supabase cannot serve requests (e.g. a Fair Use restriction answers
 * 402), the storefront shows a "closed for maintenance" page instead of failing at login and
 * checkout, and reopens on its own once Supabase answers again.
 *
 * MAINTENANCE_MODE: "auto" (default) probes Supabase; "on" forces the page; "off" never shows it.
 * Runs in the proxy, so it must stay free of Prisma and server-only imports.
 */

export type MaintenanceMode = "auto" | "on" | "off";

/** How long one probe result is trusted; a probe is a tiny auth health check (~100 bytes). */
const PROBE_TTL_MS = 30_000;
const PROBE_TIMEOUT_MS = 3_000;

export function maintenanceMode(value: string | undefined): MaintenanceMode {
  return value === "on" || value === "off" ? value : "auto";
}

/**
 * Whether a health-check status means Supabase is out of service. 402 is the quota restriction,
 * 5xx an outage. Anything else (including 401 from a bad key) is not a reason to close the shop.
 */
export function isOutageStatus(status: number): boolean {
  return status === 402 || status >= 500;
}

type ProbeState = { down: boolean; checkedAt: number };

let state: ProbeState | null = null;
let inflight: Promise<boolean> | null = null;

async function probeSupabase(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return isOutageStatus(res.status);
  } catch (error) {
    // A network blip keeps the last known state rather than flapping the whole site.
    console.warn("[maintenance] supabase probe failed", { message: (error as Error).message });
    return state?.down ?? false;
  }
}

/** True while Supabase is out of service. Cached per server instance for PROBE_TTL_MS. */
async function supabaseIsDown(now: number): Promise<boolean> {
  if (state && now - state.checkedAt < PROBE_TTL_MS) return state.down;
  inflight ??= probeSupabase()
    .then((down) => {
      if (down !== state?.down) console.warn(down ? "[maintenance] supabase down, closing shop" : "[maintenance] supabase back, reopening shop");
      state = { down, checkedAt: Date.now() };
      return down;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function isUnderMaintenance(now: number = Date.now()): Promise<boolean> {
  const mode = maintenanceMode(process.env.MAINTENANCE_MODE);
  if (mode === "on") return true;
  if (mode === "off") return false;
  return supabaseIsDown(now);
}
