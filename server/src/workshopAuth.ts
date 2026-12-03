// Workshop lock: Nigel's friends could open the workshop, so when
// WORKSHOP_PASSWORD is set the workshop face shows a password prompt and
// every workshop API endpoint requires a token.
//
// Flow: POST /api/workshop/unlock { password } → { token, expiresAt }.
// The client keeps the token in localStorage and sends it as
// X-Workshop-Token. The Tender ritual, welcome, free wakes, lore, grove
// counter and Stripe endpoints stay public — only the workshop is gated.
//
// ALL SIGN-INS ALWAYS REMEMBER DEVICES (Nigel, 2026-12-03): tokens
// used to live in a server-memory Map and died at every restart, so
// every deploy asked the owner for the word again. They now live in
// the database (workshop_sessions) — only the sha256 of each token is
// stored, never the token itself — and a token lives TWELVE MONTHS
// FROM ITS LAST USE: validation renews it (throttled to one renewal
// write per token per day), so a device that keeps working is never
// asked again, and only a device idle a full year is forgotten.
// Locking the workshop (POST /api/workshop/lock) deletes the row:
// that device's token stops working at once, everywhere.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { WORKSHOP_PASSWORD } from "./config.js";
import { sqlite } from "./store.js";

const TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 12 months from last use
const TOKEN_RENEW_AFTER_MS = 24 * 60 * 60 * 1000; // renew at most daily

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function workshopLockEnabled(): boolean {
  return WORKSHOP_PASSWORD.length > 0;
}

function passwordsMatch(candidate: unknown): boolean {
  if (typeof candidate !== "string" || !candidate) return false;
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(candidate), digest(WORKSHOP_PASSWORD));
}

/** Trade the workshop password for a token. Wrong word → 401. */
export function unlockWorkshop(password: unknown): { token: string; expiresAt: string } {
  if (!workshopLockEnabled()) throw Object.assign(new Error("The workshop is not locked."), { status: 400 });
  if (!passwordsMatch(password)) {
    throw Object.assign(new Error("That word does not open the workshop."), { status: 401 });
  }
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  sqlite
    .prepare("INSERT INTO workshop_sessions (token_hash, created_at, last_seen_at) VALUES (?, ?, ?)")
    .run(tokenHash(token), now, now);
  sqlite.prepare("DELETE FROM workshop_sessions WHERE last_seen_at <= ?").run(now - TOKEN_TTL_MS);
  return { token, expiresAt: new Date(now + TOKEN_TTL_MS).toISOString() };
}

export function workshopTokenValid(value: unknown): boolean {
  if (!workshopLockEnabled()) return true;
  if (typeof value !== "string" || !value) return false;
  const hash = tokenHash(value);
  const row = sqlite
    .prepare("SELECT last_seen_at AS lastSeenAt FROM workshop_sessions WHERE token_hash = ?")
    .get(hash) as { lastSeenAt: number } | undefined;
  if (!row) return false;
  const now = Date.now();
  if (now - row.lastSeenAt > TOKEN_TTL_MS) {
    sqlite.prepare("DELETE FROM workshop_sessions WHERE token_hash = ?").run(hash);
    return false;
  }
  // The remembering: use renews the token, at most once a day.
  if (now - row.lastSeenAt > TOKEN_RENEW_AFTER_MS) {
    sqlite.prepare("UPDATE workshop_sessions SET last_seen_at = ? WHERE token_hash = ?").run(now, hash);
  }
  return true;
}

/** Lock this device out: revoke the presented token server-side. */
export function lockWorkshop(value: unknown): void {
  if (typeof value !== "string" || !value) return;
  sqlite.prepare("DELETE FROM workshop_sessions WHERE token_hash = ?").run(tokenHash(value));
}

/** Throw 401 unless the request carries a live workshop token. */
export function requireWorkshop(req: { headers: Record<string, string | string[] | undefined> }): void {
  if (!workshopLockEnabled()) return;
  if (!workshopTokenValid(req.headers["x-workshop-token"])) {
    throw Object.assign(new Error("The workshop is locked — speak the word to enter."), { status: 401 });
  }
}
