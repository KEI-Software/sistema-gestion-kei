import { verifyApiToken } from "@/server/services/tokens";
import type { Actor } from "@/server/result";

const WINDOW_MS = 10 * 60_000;
const MAX_FAILURES = 20;
const failures = new Map<string, { count: number; since: number }>();

/** Rate limit de intentos fallidos por IP. En memoria: sirve por instancia (la seguridad real es la entropía del token). */
function blocked(ip: string) {
  const f = failures.get(ip);
  if (!f) return false;
  if (Date.now() - f.since > WINDOW_MS) {
    failures.delete(ip);
    return false;
  }
  return f.count >= MAX_FAILURES;
}
function recordFailure(ip: string) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.since > WINDOW_MS) failures.set(ip, { count: 1, since: Date.now() });
  else f.count++;
  if (failures.size > 5000) failures.clear();
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

export type AuthResult = { ok: true; actor: Actor; tokenId: number } | { ok: false; status: 401 | 429 };

export async function authenticate(req: Request): Promise<AuthResult> {
  const ip = clientIp(req);
  if (blocked(ip)) return { ok: false, status: 429 };
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const found = match ? await verifyApiToken(match[1]) : null;
  if (!found) {
    recordFailure(ip);
    return { ok: false, status: 401 };
  }
  return { ok: true, actor: found.actor, tokenId: found.tokenId };
}
