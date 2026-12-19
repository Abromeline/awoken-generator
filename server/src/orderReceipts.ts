import { createHash } from "node:crypto";
import { sqlite } from "./store.js";

/* ── ORDER RECEIPTS (Nigel, 2026-12-19) ───────────────────
 * His screenshot: "The order did not reach the land in
 * time — it may or may not have landed; look before giving
 * it again." — and his word on it: it "doesn't give
 * confidence game running smoothly". He is right twice:
 * the order queued behind a busy land (live that hour:
 * event-loop lag worst 1501 ms, ~1250 writes/min, the
 * snapshot read the biggest writer), and when the client
 * gave up at ten seconds nobody could say whether the
 * order had landed, so giving it again might double it.
 *
 * The receipt ends the guessing. Every order carries an
 * id the client mints once for that giving. The server
 * writes the receipt BEFORE the order runs, runs it once,
 * and stores the outcome — the answer, or the refusal —
 * under that id. A retry with the same id is answered
 * from the receipt, never re-run; a status ask reads the
 * receipt alone (one indexed row, no settle, no land
 * work), so even while the land is busy the client can
 * learn definitively: done, refused, still running, or
 * never received (safe to give). The client asks again
 * safely instead of abandoning the order to uncertainty.
 *
 * Honest edges, kept plain:
 * - The same id given for a DIFFERENT order is refused
 *   (409) — an id names one giving, never two.
 * - A receipt left "running" by a process that died
 *   mid-order (a deploy swap) reads "interrupted": the
 *   order may have part-landed and no receipt can swear
 *   otherwise. That is the one road where the old
 *   look-before-giving word still stands, and it now
 *   takes a server death mid-order to reach it.
 * - Receipts are kept a day, then pruned on the next
 *   order's claim. An answer too large to store whole
 *   (>4 MB of JSON; no land order answers so today) is
 *   stored as a landed-marker instead of its body. */

sqlite.exec(`CREATE TABLE IF NOT EXISTS order_receipts (
  order_key TEXT PRIMARY KEY NOT NULL,
  action TEXT NOT NULL,
  body_hash TEXT NOT NULL,
  state TEXT NOT NULL,
  status INTEGER,
  response_json TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`);
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_order_receipts_updated ON order_receipts (updated_at)`);

const RECEIPT_KEEP_MS = 24 * 60 * 60 * 1000;
const RESPONSE_STORE_CAP = 4_000_000;
export const ORDER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{7,79}$/;

export interface OrderOutcome {
  status: number;
  body: unknown;
  /** True when answered from the receipt, not re-run. */
  replay: boolean;
}

interface ReceiptRow {
  action: string;
  body_hash: string;
  state: string;
  status: number | null;
  response_json: string | null;
}

const inFlight = new Map<string, Promise<OrderOutcome>>();
let replayedCount = 0;

export function orderReceiptStats(): { inFlight: number; replayed: number } {
  return { inFlight: inFlight.size, replayed: replayedCount };
}

export function orderBodyHash(action: string, body: unknown): string {
  return createHash("sha256").update(action).update("\n").update(JSON.stringify(body ?? {})).digest("hex");
}

function readReceipt(orderKey: string): ReceiptRow | null {
  return (sqlite.prepare(
    "SELECT action, body_hash, state, status, response_json FROM order_receipts WHERE order_key = ?",
  ).get(orderKey) as ReceiptRow | undefined) ?? null;
}

function outcomeOf(row: ReceiptRow): OrderOutcome {
  let body: unknown = { ok: true };
  if (row.response_json) {
    try { body = JSON.parse(row.response_json); } catch { body = { ok: true }; }
  }
  return { status: row.status ?? 200, body, replay: true };
}

const mismatch = (): OrderOutcome => ({
  status: 409,
  body: { error: "That order mark already names a different order — give this one afresh." },
  replay: true,
});

const interrupted = (): OrderOutcome => ({
  status: 409,
  body: { error: "The land was interrupted while carrying that order — look before giving it again." },
  replay: true,
});

/** Run an order once under its receipt. A second giving of
 *  the same id — while the first still runs, or long after
 *  — is answered with the first's outcome, never re-run. */
export async function runOrderOnce(
  orderKey: string,
  action: string,
  bodyHash: string,
  run: () => Promise<unknown>,
): Promise<OrderOutcome> {
  const standing = readReceipt(orderKey);
  if (standing) {
    if (standing.action !== action || standing.body_hash !== bodyHash) return mismatch();
    if (standing.state === "done" || standing.state === "failed") {
      replayedCount++;
      return outcomeOf(standing);
    }
    // Still running: if this process is carrying it, wait
    // for its true outcome; if not, a dead process left it.
    const carried = inFlight.get(orderKey);
    if (!carried) return interrupted();
    replayedCount++;
    const outcome = await carried;
    return { ...outcome, replay: true };
  }

  const now = Date.now();
  // Prune yesterday's receipts on the claim road — one
  // indexed delete, only ever as old rows stand.
  sqlite.prepare("DELETE FROM order_receipts WHERE updated_at < ?").run(now - RECEIPT_KEEP_MS);
  try {
    sqlite.prepare(
      "INSERT INTO order_receipts (order_key, action, body_hash, state, created_at, updated_at) VALUES (?, ?, ?, 'running', ?, ?)",
    ).run(orderKey, action, bodyHash, now, now);
  } catch {
    // A twin giving claimed the receipt between our read
    // and our insert (same tick, another socket): answer
    // from theirs exactly as a standing receipt.
    return runOrderOnce(orderKey, action, bodyHash, run);
  }

  const carried = (async (): Promise<OrderOutcome> => {
    try {
      const result = await run();
      let json = JSON.stringify(result ?? { ok: true });
      if (json.length > RESPONSE_STORE_CAP) json = JSON.stringify({ ok: true, receiptTooLarge: true });
      sqlite.prepare(
        "UPDATE order_receipts SET state = 'done', status = 200, response_json = ?, updated_at = ? WHERE order_key = ?",
      ).run(json, Date.now(), orderKey);
      return { status: 200, body: result ?? { ok: true }, replay: false };
    } catch (error) {
      const status = typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status : 500;
      const body = { error: error instanceof Error ? error.message : "Something interrupted the ritual." };
      try {
        sqlite.prepare(
          "UPDATE order_receipts SET state = 'failed', status = ?, response_json = ?, updated_at = ? WHERE order_key = ?",
        ).run(status, JSON.stringify(body), Date.now(), orderKey);
      } catch { /* the refusal still answers, receipt or no */ }
      return { status, body, replay: false };
    }
  })();
  inFlight.set(orderKey, carried);
  try {
    return await carried;
  } finally {
    if (inFlight.get(orderKey) === carried) inFlight.delete(orderKey);
  }
}

/** The status ask: the receipt alone, no land work. */
export function orderStatus(orderKey: string): { state: string; status?: number; body?: unknown } {
  const row = readReceipt(orderKey);
  if (!row) return { state: "unknown" };
  if (row.state === "running") {
    return { state: inFlight.has(orderKey) ? "running" : "interrupted" };
  }
  const outcome = outcomeOf(row);
  return { state: row.state, status: outcome.status, body: outcome.body };
}
