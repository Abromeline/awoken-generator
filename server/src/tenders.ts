// Self-serve Tender accounts: a secret code + password. No email, no OAuth.
//
// A Tender claims a code on first visit (given one, or their own), sets a
// password, and that's their identity — same browser, new device, anywhere.
// Sessions are DB-backed so logins survive restarts. The 20 welcome wakes
// are granted once per tender account, keyed to the tender — not to the
// soft browser visitor — which closes the clear-storage farming loop.

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mailLive, sendPasswordResetMail } from "./mail.js";
import { eq, and, desc, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema, sqlite } from "./store.js";
import { adoptVisitorState } from "./adopt.js";
import { suggestTenderName } from "./naming.js";
import { grantCredits } from "./credits.js";
import { CREDITS_PER_PACK } from "./config.js";
import { markEntranceClaim } from "./entrance.js";

export type TenderRow = typeof schema.tenders.$inferSelect;

/** Owner key used for credits, welcome state, and deck ownership. */
export function tenderOwnerKey(tenderId: number): string {
  return `tender:${tenderId}`;
}

// ---------------------------------------------------------------------------
// Passwords (scrypt, stdlib only)
// ---------------------------------------------------------------------------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expected] = parts;
  const actual = scryptSync(password, salt, 32);
  const expectedBuf = Buffer.from(expected, "hex");
  if (actual.length !== expectedBuf.length) return false;
  return timingSafeEqual(actual, expectedBuf);
}

// ---------------------------------------------------------------------------
// Secret codes
// ---------------------------------------------------------------------------

const codeWords = [
  "EMBER", "MOSS", "RAIN", "INK", "POND", "MOON", "FERN", "STONE",
  "BELL", "WREN", "THORN", "REED", "FROST", "LOAM", "DRIFT", "HUSH",
];

const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no lookalikes

function codeSegment(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (const b of bytes) out += codeAlphabet[b % codeAlphabet.length];
  return out;
}

/** An in-voice secret code, e.g. EMBER-4X7K-2P9Q. Unique-checked by caller. */
export function generateTenderCode(): string {
  const word = codeWords[Math.floor(Math.random() * codeWords.length)];
  return `${word}-${codeSegment(4)}-${codeSegment(4)}`;
}

export const codeSchema = z
  .string()
  .trim()
  .min(4)
  .max(32)
  .regex(/^[A-Za-z0-9-]+$/, "Letters, numbers, and dashes only.")
  .transform((s) => s.toUpperCase());

async function codeTaken(code: string): Promise<boolean> {
  const rows = await db.select({ id: schema.tenders.id }).from(schema.tenders).where(eq(schema.tenders.code, code)).limit(1);
  return rows.length > 0;
}

/** A fresh, unused code for the claim screen (with re-roll). */
export async function suggestTenderCode(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = generateTenderCode();
    if (!(await codeTaken(code))) return code;
  }
  // Vanishingly unlikely; fall back to a longer random code.
  return `TENDER-${codeSegment(6)}-${codeSegment(6)}`;
}

// ---------------------------------------------------------------------------
// Sessions & identity
// ---------------------------------------------------------------------------

// ALL SIGN-INS ALWAYS REMEMBER DEVICES (Nigel, 2026-12-03): a session
// lives TWELVE MONTHS FROM ITS LAST USE, not from the day it was
// minted — every successful resolution renews it (throttled to one
// renewal write per session per day), so a device that keeps playing
// is never asked to sign in again, and only a device left idle a full
// year is forgotten. The created_at column therefore reads as the
// session's last renewal; the expiry check below is its only reader.
// The token itself is NEVER stored: the row holds `h1:` + sha256 of
// the token, so a leaked database hands out no live sign-ins. Rows
// minted before this law hold the raw token; the migration under
// this section converts them in place on boot, so no signed-in
// device is logged out by the change.
const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 12 months from last use
const SESSION_RENEW_AFTER_MS = 24 * 60 * 60 * 1000; // renew at most daily

function storedSessionToken(token: string): string {
  return `h1:${createHash("sha256").update(token, "utf8").digest("hex")}`;
}

// One-time, idempotent: hash the raw tokens older rows still hold.
try {
  const legacy = sqlite
    .prepare("SELECT token FROM tender_sessions WHERE token NOT LIKE 'h1:%'")
    .all() as { token: string }[];
  const convert = sqlite.prepare("UPDATE tender_sessions SET token = ? WHERE token = ?");
  for (const row of legacy) convert.run(storedSessionToken(row.token), row.token);
} catch { /* no table yet in an odd boot order — new rows are born hashed regardless */ }

export async function createSession(tenderId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.tenderSessions).values({ token: storedSessionToken(token), tenderId, createdAt: new Date() });
  return token;
}

export async function tenderFromToken(token: unknown): Promise<TenderRow | null> {
  if (typeof token !== "string" || !token) return null;
  const stored = storedSessionToken(token);
  const rows = await db.select().from(schema.tenderSessions).where(eq(schema.tenderSessions.token, stored)).limit(1);
  const session = rows[0];
  if (!session) return null;
  const now = Date.now();
  if (now - session.createdAt.getTime() > SESSION_TTL_MS) {
    await db.delete(schema.tenderSessions).where(eq(schema.tenderSessions.token, stored));
    return null;
  }
  // The remembering: use renews the session, at most once a day.
  if (now - session.createdAt.getTime() > SESSION_RENEW_AFTER_MS) {
    await db.update(schema.tenderSessions).set({ createdAt: new Date(now) }).where(eq(schema.tenderSessions.token, stored));
  }
  const tenderRows = await db.select().from(schema.tenders).where(eq(schema.tenders.id, session.tenderId)).limit(1);
  const tender = tenderRows[0] ?? null;
  if (tender) stampTenderPresence(tender.id);
  return tender;
}

/** PRESENCE (THE MASTER CLOCK, Nigel, 2026-10-28): the house
 *  already keeps one presence record — tender_resources'
 *  last_seen_at, the stamp getEnergy reads for its own online
 *  detection ("if last seen within 5 min, Tender is online").
 *  Every resolved session refreshes it here, throttled to a
 *  minute, so presence means what it says: the Tender has
 *  been seen, lately, doing anything at all under their own
 *  name. The master clock READS this stamp and never writes
 *  it — a clock that stamped presence would make absence
 *  impossible. A fault here never breaks a sign-in. */
const presenceStampAt = new Map<number, number>();
function stampTenderPresence(tenderId: number): void {
  const now = Date.now();
  if (now - (presenceStampAt.get(tenderId) ?? 0) < 60_000) return;
  presenceStampAt.set(tenderId, now);
  try {
    sqlite.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?")
      .run(now, tenderOwnerKey(tenderId));
  } catch { /* presence is a courtesy record */ }
}

export async function destroySession(token: unknown): Promise<void> {
  if (typeof token !== "string" || !token) return;
  await db.delete(schema.tenderSessions).where(eq(schema.tenderSessions.token, storedSessionToken(token)));
}

/**
 * Revoke a Tender's sessions — every one, or every one but `exceptToken`
 * (the session performing a self-service password change keeps its seat;
 * all other devices/browsers must log in with the new password).
 */
export async function destroyTenderSessions(tenderId: number, exceptToken?: string | null): Promise<void> {
  if (exceptToken) {
    await db.delete(schema.tenderSessions).where(
      and(eq(schema.tenderSessions.tenderId, tenderId), ne(schema.tenderSessions.token, storedSessionToken(exceptToken)))
    );
  } else {
    await db.delete(schema.tenderSessions).where(eq(schema.tenderSessions.tenderId, tenderId));
  }
}

export function tenderTokenFromHeader(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const token = value.trim();
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function publicTender(tender: TenderRow): { code: string; tenderName: string | null; email: string | null } {
  return { code: tender.code, tenderName: tender.tenderName, email: (tender as any).email ?? null };
}

// ---------------------------------------------------------------------------
// Claim / login
// ---------------------------------------------------------------------------

function badRequest(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}

/**
 * Claim a secret code as a new Tender account. Adopts the current soft
 * visitor's whole state (Awoken, territory, decks, attunement, credits,
 * welcome progress) onto the new account so nothing is stranded — and so
 * an already-welcomed browser does not grant itself a second 20.
 */
export async function claimTender(args: unknown, softVisitorId: string | null): Promise<{ token: string; tender: { code: string; tenderName: string | null }; twinBirthed?: boolean; entrance?: boolean }> {
  const parsed = z
    .object({ password: z.string().min(8).max(128), refCode: z.string().max(20).optional(), tenderName: z.string().trim().min(2).max(40).optional(), email: z.string().trim().email().max(200).optional(), entrance: z.boolean().optional(), entranceDoor: z.literal("discord").optional() })
    .safeParse(args);
  if (!parsed.success) badRequest("A name and password of at least 8 characters.");
  // The key is given, never chosen — it is the account's immutable lock.
  const code = await suggestTenderCode();
  const tenderName = parsed.data.tenderName || null;
  // Check name uniqueness if provided
  if (tenderName) {
    const taken = await db.select({ id: schema.tenders.id }).from(schema.tenders).where(eq(schema.tenders.tenderName, tenderName)).limit(1);
    if (taken[0]) badRequest("That name is already held by another Tender — choose another.");
  }
  const tenderRows = await db
    .insert(schema.tenders)
    .values({ code, passwordHash: hashPassword(parsed.data.password), tenderName, email: parsed.data.email ?? null, createdAt: new Date() })
    .returning();
  const tender = tenderRows[0];
  if (!tender) badRequest("The Tender could not be gathered.");

  const ownerKey = tenderOwnerKey(tender.id);
  // Migrate the soft visitor's state, if any. A browser that already
  // received its welcome keeps it — no second 20. Claiming ADOPTS the
  // visitor's whole state (Awoken, land, decks, attunement, credits —
  // see adoptVisitorState). When the visitor held no Awoken or land,
  // adoption declines and the original minimal migration below still
  // carries the credits and waiting welcome across, exactly as before.
  let granted = false;
  let adoptedState = false;
  if (softVisitorId) {
    const softRows = await db.select().from(schema.visitors).where(eq(schema.visitors.visitorId, softVisitorId)).limit(1);
    const soft = softRows[0];
    if (soft) granted = soft.welcomeWakesGranted === 1;
    const adopted = await adoptVisitorState(softVisitorId, ownerKey);
    adoptedState = adopted;
    if (!adopted && soft) {
      await db.update(schema.creditLedger).set({ userId: ownerKey }).where(eq(schema.creditLedger.userId, softVisitorId));
      await db.update(schema.pendingWelcomes).set({ visitorId: ownerKey }).where(eq(schema.pendingWelcomes.visitorId, softVisitorId));
      await db.insert(schema.visitors).values({
        visitorId: ownerKey,
        createdAt: new Date(),
        welcomeWakesGranted: soft.welcomeWakesGranted,
        welcomeClaimed: soft.welcomeClaimed,
        lastFreeWakeAt: soft.lastFreeWakeAt,
      });
      // Do NOT delete the soft row: it stays dormant so logging out later
      // cannot re-trigger a fresh welcome for the same browser.
    }
  }
  // THE DOOR (ENTRANCE BUILD 1, 2026-11-01): a claim that asks
  // for the entrance — and only a claim with no welcomed past
  // behind it (nothing granted, nothing adopted: a browser that
  // already received its welcome, or whose state was adopted,
  // already walks the old road and keeps it whole) — is marked
  // as an entrance account. Its welcome is NOT 20 spendable
  // credits: the 20 are recorded as its award pool, 0 spendable
  // until Build 2's tutorial sections pay them out.
  const isEntranceClaim = parsed.data.entrance === true && !granted && !adoptedState;
  if (!granted) {
    const existing = await db.select().from(schema.visitors).where(eq(schema.visitors.visitorId, ownerKey)).limit(1);
    if (!existing[0]) {
      await db.insert(schema.visitors).values({
        visitorId: ownerKey, createdAt: new Date(), welcomeWakesGranted: 1, welcomeClaimed: 0, lastFreeWakeAt: new Date(),
      });
    } else if (existing[0].welcomeWakesGranted !== 1) {
      await db.update(schema.visitors).set({ welcomeWakesGranted: 1 }).where(eq(schema.visitors.visitorId, ownerKey));
    }
    if (isEntranceClaim) {
      // THE DISCORD DOOR AMENDMENT (2026-11-08): a claim made
      // through the Discord door names it, and the mark
      // remembers which door laid it — the record the Table
      // reads to show that Tender the way to the tutorial at
      // home. The homeland door's claim names nothing.
      markEntranceClaim(ownerKey, parsed.data.entranceDoor);
    } else {
      await grantCredits(ownerKey, CREDITS_PER_PACK, "welcome");
    }
  }

  const fresh = await db.select().from(schema.tenders).where(eq(schema.tenders.id, tender.id)).limit(1);
  // Referral: if a refCode was provided, birth a twin of the inviter's champion (or random Awoken)
  let twinBirthed = false;
  // An entrance claim births no referral twin: the door's three
  // must be the account's first three, in hatch order, the first
  // carrying the greeter mark (ENTRANCE BUILD 1).
  if (parsed.data.refCode && !isEntranceClaim) {
    const refRows = await db.select().from(schema.referralCodes)
      .where(eq(schema.referralCodes.code, parsed.data.refCode.toUpperCase())).limit(1);
    if (refRows.length) {
      const inviterKey = refRows[0].inviterKey;
      // Prefer the inviter's champion, else a random Awoken
      let source = null;
      const champRows = await db.select().from(schema.tenderChampions)
        .where(eq(schema.tenderChampions.ownerKey, inviterKey)).limit(1);
      if (champRows.length) {
        const a = await db.select().from(schema.awakened)
          .where(eq(schema.awakened.id, champRows[0].awakenedId)).limit(1);
        if (a.length) source = a[0];
      }
      if (!source) {
        const owned = await db.select().from(schema.awakened)
          .where(and(eq(schema.awakened.ownerKey, inviterKey), eq(schema.awakened.collection, "tender")))
          .limit(1);
        if (owned.length) source = owned[0];
      }
      if (source) {
        // Twin: same identityKey → duplicate empowerment bonus applies to both
        await db.insert(schema.awakened).values({
          name: "Twin of " + source.name,
          mintedName: "Twin of " + source.name,
          imageBlobKey: source.imageBlobKey,
          compositionJson: source.compositionJson,
          collection: "tender",
          ownerName: publicTender(fresh[0] ?? tender).tenderName ?? "Tender",
          ownerKey,
          identityKey: source.identityKey,
          iteration: source.iteration,
          flavorText: "Born of fellowship — a twin woken when a friend arrived.",
        });
        twinBirthed = true;
      }
    }
  }

  const token = await createSession(tender.id);
  return { token, tender: publicTender(fresh[0] ?? tender), twinBirthed, entrance: isEntranceClaim };
}

/** Log in with Tender name + password, or secret key + password as fallback. */
export async function loginTender(args: unknown): Promise<{ token: string; tender: { code: string; tenderName: string | null } }> {
  const parsed = z.object({ identity: z.string().trim().min(1).max(64), password: z.string().min(1).max(128) }).safeParse(args);
  if (!parsed.success) badRequest("A Tender name (or secret key) and password are needed.");
  const identity = parsed.data.identity;
  // Try the name first (case-insensitive), then the immutable key.
  // Names were meant to be unique, but the earliest bonds left a
  // duplicate or two behind; a name sign-in tries the password
  // against EVERY Tender carrying that name and lets in the one
  // it matches, so a rightful owner is never locked out by an
  // old duplicate (Nigel's own two "Tender of the Quiet Moss"
  // bonds, found 2026-11-25). The key road stays exact: one
  // key, one Tender.
  let rows = await db.select().from(schema.tenders).where(sql`lower(${schema.tenders.tenderName}) = lower(${identity})`);
  if (!rows[0]) {
    rows = await db.select().from(schema.tenders).where(eq(schema.tenders.code, identity)).limit(1);
  }
  const tender = rows.find((r) => verifyPassword(parsed.data.password, r.passwordHash)
    || verifyPassword(parsed.data.password.trim(), r.passwordHash));
  if (!tender) {
    throw Object.assign(new Error("That name (or key) and password do not match any Tender."), { status: 401 });
  }
  const token = await createSession(tender.id);
  return { token, tender: publicTender(tender) };
}

const RESET_TTL_MS = 60 * 60 * 1000;
const RESET_COOLDOWN_MS = 2 * 60 * 1000;
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** Ask for a password-reset letter (Nigel, 2026-10-19 — email reset
 *  links). Unauthenticated by nature. The answer NEVER says whether
 *  the Tender exists or holds an email — it carries only whether the
 *  post itself is awake, so the gate can be honest when the mailer is
 *  still dormant. A letter is written only when the Tender holds an
 *  email, and at most one per two minutes per Tender; asking again
 *  retires the earlier seal. */
export async function requestPasswordReset(args: unknown): Promise<{ ok: true; mailLive: boolean }> {
  const parsed = z.object({ identity: z.string().trim().min(1).max(200) }).safeParse(args);
  const live = mailLive();
  if (!parsed.success) return { ok: true, mailLive: live };
  const identity = parsed.data.identity;
  let rows = await db.select().from(schema.tenders).where(sql`lower(${schema.tenders.tenderName}) = lower(${identity})`).limit(1);
  if (!rows[0]) rows = await db.select().from(schema.tenders).where(sql`lower(${schema.tenders.email}) = lower(${identity})`).limit(1);
  if (!rows[0]) rows = await db.select().from(schema.tenders).where(eq(schema.tenders.code, identity)).limit(1);
  const tender = rows[0];
  if (tender?.email) {
    const now = Date.now();
    const recent = await db.select({ createdAt: schema.tenderPasswordResets.createdAt })
      .from(schema.tenderPasswordResets)
      .where(eq(schema.tenderPasswordResets.tenderId, tender.id))
      .orderBy(desc(schema.tenderPasswordResets.id))
      .limit(1);
    if (!recent[0] || now - recent[0].createdAt >= RESET_COOLDOWN_MS) {
      await db.update(schema.tenderPasswordResets)
        .set({ usedAt: now })
        .where(and(eq(schema.tenderPasswordResets.tenderId, tender.id), isNull(schema.tenderPasswordResets.usedAt)));
      const token = randomBytes(32).toString("hex");
      await db.insert(schema.tenderPasswordResets).values({
        tenderId: tender.id, tokenHash: sha256(token), expiresAt: now + RESET_TTL_MS, usedAt: null, createdAt: now,
      });
      const base = process.env.PUBLIC_BASE_URL ?? "https://awokin.gg";
      await sendPasswordResetMail(tender.email, `${base}/reset?token=${token}`);
    }
  }
  return { ok: true, mailLive: live };
}

/** Spend a reset seal: set the new password, retire the seal, kill
 *  every session the old password ever made, and hand back a fresh
 *  session so the Tender lands signed in. */
export async function resetPasswordWithToken(args: unknown): Promise<{ token: string; tender: { code: string; tenderName: string | null } }> {
  const parsed = z.object({ token: z.string().trim().min(32).max(128), newPassword: z.string().min(8).max(128) }).safeParse(args);
  if (!parsed.success) badRequest("A reset link and a new password (8+ chars) are needed.");
  const now = Date.now();
  const rows = await db.select().from(schema.tenderPasswordResets)
    .where(and(eq(schema.tenderPasswordResets.tokenHash, sha256(parsed.data.token)), isNull(schema.tenderPasswordResets.usedAt)))
    .limit(1);
  const seal = rows[0];
  if (!seal || seal.expiresAt <= now) badRequest("That reset link has faded — ask for a fresh one.");
  await db.update(schema.tenders).set({ passwordHash: hashPassword(parsed.data.newPassword) }).where(eq(schema.tenders.id, seal.tenderId));
  await db.update(schema.tenderPasswordResets).set({ usedAt: now }).where(eq(schema.tenderPasswordResets.id, seal.id));
  await destroyTenderSessions(seal.tenderId);
  const token = await createSession(seal.tenderId);
  const fresh = await db.select().from(schema.tenders).where(eq(schema.tenders.id, seal.tenderId)).limit(1);
  return { token, tender: publicTender(fresh[0]) };
}

/** Set (or change) the Tender's name — the naming ritual and later renames.
 *  Names are unique: they are the login identity. */
export async function setTenderName(tenderId: number, args: unknown): Promise<{ tenderName: string }> {
  const parsed = z.object({ name: z.string().trim().min(2).max(40) }).safeParse(args);
  if (!parsed.success) badRequest("A Tender name is 2–40 characters.");
  const name = parsed.data.name;
  const taken = await db.select({ id: schema.tenders.id }).from(schema.tenders).where(eq(schema.tenders.tenderName, name)).limit(1);
  if (taken[0] && taken[0].id !== tenderId) {
    throw Object.assign(new Error("That name is already held by another Tender — choose another."), { status: 409 });
  }
  await db.update(schema.tenders).set({ tenderName: name }).where(eq(schema.tenders.id, tenderId));
  // Keep already-woken creatures' attribution in step.
  await db
    .update(schema.awakened)
    .set({ ownerName: name })
    .where(eq(schema.awakened.ownerKey, tenderOwnerKey(tenderId)));
  return { tenderName: name };
}

export function newTenderNameSuggestion(): string {
  return suggestTenderName();
}
