// THE AWOKIN BETA (Nigel, ruled 2026-11-25): a Tender buys into the
// tournament for $5 from the link under the art shop button on their
// home screen. The buy-in hangs on the Tender's own account — one
// entitlement row, granted by the Stripe webhook — and once it
// stands, the same link plays the game instead of selling it.
//
// The play door: the Godot web build lives outside the repo
// (BETA_PLAY_DIR) and is served under /play/ only to a buyer. The
// buyer's own Tender session token rides in an httpOnly cookie
// scoped to /play/, and every file request re-reads the session
// and the entitlement from the database — a stepped-away Tender's
// door closes with their session, and no row means no game.
import { db, eq, schema, sqlite } from "./store.js";
import { tenderFromToken, tenderTokenFromHeader, type TenderRow } from "./tenders.js";

export const PLAY_COOKIE = "awokin_play";

export async function betaOwned(tenderId: number): Promise<boolean> {
  const rows = await db
    .select({ tenderId: schema.betaEntitlements.tenderId })
    .from(schema.betaEntitlements)
    .where(eq(schema.betaEntitlements.tenderId, tenderId))
    .limit(1);
  return rows.length > 0;
}

/** The webhook's grant. The session id is unique and the insert is
 *  conflict-quiet, so a redelivered webhook grants exactly once. */
export async function grantBeta(tenderId: number, stripeSessionId: string): Promise<void> {
  await db
    .insert(schema.betaEntitlements)
    .values({ tenderId, stripeSessionId })
    .onConflictDoNothing();
}

/** A typed code, forgiven its dress: case, dashes and spaces are
 *  presentation, so they are stripped before the lookup. */
export function normalizeBetaCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Redeem a one-time code (Nigel, ruled 2026-11-25 — a batch of
 *  one-time codes, one per person). The claim and the grant land
 *  in one transaction: the code flips to spent only while it is
 *  still unspent, and the entitlement it grants names its road
 *  ("code:…") in the session-id column. Returns false for an
 *  unknown or already-spent code alike — the door does not say
 *  which. The caller refuses owners first, so redeeming while
 *  already in never spends a code. */
export function redeemBetaCode(tenderId: number, rawCode: string): boolean {
  const code = normalizeBetaCode(rawCode);
  if (code.length < 4) return false;
  const claim = sqlite.transaction((): boolean => {
    const now = Date.now();
    const upd = sqlite
      .prepare("UPDATE beta_codes SET redeemed_by = ?, redeemed_at = ? WHERE code = ? AND redeemed_by IS NULL")
      .run(tenderId, now, code);
    if (upd.changes !== 1) return false;
    sqlite
      .prepare("INSERT INTO beta_entitlements (tender_id, stripe_session_id, purchased_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .run(tenderId, `code:${code}`, now);
    return true;
  });
  return claim();
}

/* ── FREE ACCESS (Nigel, ruled 2026-12-02): a button in the
 * workshop opens a free-access event — the next 5 Tenders who
 * join the beta join FREE, no Stripe. The event state lives in
 * the settings table, so it survives restarts. Turning it on
 * opens exactly BETA_FREE_SEATS fresh seats; each claim takes
 * one seat in the same transaction that grants the entitlement
 * (its road named "free:<event>:<tender>"), and when the last
 * seat is taken the event ends itself — the payment wall is
 * back up. Turning it off early closes the remaining seats at
 * once; turning it on again opens a fresh 5. */
export const BETA_FREE_SEATS = 5;
const FREE_ACCESS_KEY = "beta_free_access";

export interface BetaFreeState {
  on: boolean;
  seatsLeft: number;
  seatsTotal: number;
  /** The opening's number (its start time) — names the road
   *  on every entitlement the event grants. 0 = never opened. */
  event: number;
}

const FREE_OFF: BetaFreeState = { on: false, seatsLeft: 0, seatsTotal: BETA_FREE_SEATS, event: 0 };

function readFreeRow(): { raw: string | null; state: BetaFreeState } {
  const row = sqlite
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(FREE_ACCESS_KEY) as { value: string } | undefined;
  if (!row) return { raw: null, state: { ...FREE_OFF } };
  try {
    const p = JSON.parse(row.value) as Partial<BetaFreeState>;
    return {
      raw: row.value,
      state: {
        on: p.on === true,
        seatsLeft: Math.max(0, Math.floor(Number(p.seatsLeft) || 0)),
        seatsTotal: BETA_FREE_SEATS,
        event: Math.floor(Number(p.event) || 0),
      },
    };
  } catch {
    return { raw: row.value, state: { ...FREE_OFF } };
  }
}

export function betaFreeState(): BetaFreeState {
  return readFreeRow().state;
}

/** The workshop button's hand. On → a fresh opening of
 *  BETA_FREE_SEATS seats under a new event number; off → the
 *  opening closes and its remaining seats are gone. The write
 *  is a compare-and-swap on the value read in the same
 *  transaction, in the redeem-code transaction's shape. */
export function setBetaFreeAccess(on: boolean): BetaFreeState {
  const apply = sqlite.transaction((): BetaFreeState => {
    const { raw, state } = readFreeRow();
    const next: BetaFreeState = on
      ? { on: true, seatsLeft: BETA_FREE_SEATS, seatsTotal: BETA_FREE_SEATS, event: Date.now() }
      : { on: false, seatsLeft: 0, seatsTotal: BETA_FREE_SEATS, event: state.event };
    const value = JSON.stringify(next);
    if (raw === null) {
      sqlite.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(FREE_ACCESS_KEY, value);
    } else {
      const upd = sqlite
        .prepare("UPDATE settings SET value = ? WHERE key = ? AND value = ?")
        .run(value, FREE_ACCESS_KEY, raw);
      if (upd.changes !== 1) throw new Error("The free-access state moved under the toggle — try again.");
    }
    return next;
  });
  return apply();
}

/** Claim one free seat. The seat decrement and the entitlement
 *  grant land in ONE transaction, and the decrement is a
 *  compare-and-swap on the state read inside it — two claims
 *  racing for the last seat grant exactly one. The caller
 *  refuses owners first, so a seat is never spent on a Tender
 *  who already has the door. Returns the seats left after the
 *  claim, or null when no seat could be taken (the event is
 *  closed, or the last seat just went to someone else). */
export function claimBetaFreeSeat(tenderId: number): { seatsLeft: number } | null {
  const claim = sqlite.transaction((): { seatsLeft: number } | null => {
    const { raw, state } = readFreeRow();
    if (raw === null || !state.on || state.seatsLeft <= 0) return null;
    // Belt to the caller's braces: an owner never spends a seat,
    // even if two of their claims race each other.
    const owned = sqlite
      .prepare("SELECT tender_id FROM beta_entitlements WHERE tender_id = ?")
      .get(tenderId);
    if (owned) return null;
    const left = state.seatsLeft - 1;
    const next: BetaFreeState = {
      on: left > 0,
      seatsLeft: left,
      seatsTotal: BETA_FREE_SEATS,
      event: state.event,
    };
    const upd = sqlite
      .prepare("UPDATE settings SET value = ? WHERE key = ? AND value = ?")
      .run(JSON.stringify(next), FREE_ACCESS_KEY, raw);
    if (upd.changes !== 1) return null;
    sqlite
      .prepare("INSERT INTO beta_entitlements (tender_id, stripe_session_id, purchased_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .run(tenderId, `free:${state.event}:${tenderId}`, Date.now());
    return { seatsLeft: left };
  });
  return claim();
}

function playCookieToken(cookieHeader: unknown): string | null {
  if (typeof cookieHeader !== "string") return null;
  for (const part of cookieHeader.split(";")) {
    const eqAt = part.indexOf("=");
    if (eqAt < 0) continue;
    if (part.slice(0, eqAt).trim() === PLAY_COOKIE) {
      return tenderTokenFromHeader(part.slice(eqAt + 1).trim());
    }
  }
  return null;
}

/** The buyer behind a /play/ request, or null: their session must
 *  be alive and their buy-in must stand. */
export async function tenderFromPlayCookie(cookieHeader: unknown): Promise<TenderRow | null> {
  const token = playCookieToken(cookieHeader);
  if (!token) return null;
  const tender = await tenderFromToken(token);
  if (!tender) return null;
  return (await betaOwned(tender.id)) ? tender : null;
}
