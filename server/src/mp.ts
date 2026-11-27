// MULTIPLAYER, BUILD 1 (Nigel, ruled 2026-11-27): all three
// matchmaking shapes are necessary for multiplayer; this build
// is the first of them and lays the server foundation the other
// two will stand on — "fight any tender's team anytime."
//
// A challenger picks a Tender from the list, the start deals
// that Tender's top twelve (by the game's own measure, power +
// toughness) in the very shape the roster door already serves,
// and the challenger's game drives the team with its own AI.
// When the bout ends the challenger reports the result back
// under the one-use token the start issued; the report closes
// the match and names the winner, and the standings on the
// tenders list are counted from the finished matches. Every
// match this build opens is kind 'ai' — the defender's team is
// driven by the game — so its record writes to the AI rank for
// both Tenders; kind 'live' waits for the live-bout builds and
// the player rank (Nigel's two-ranks ruling, 2026-11-27). The door
// is the beta door's own: a Tender session, and a buy-in —
// no row in beta_entitlements, no ranked.
import { randomBytes } from "node:crypto";
import { db, eq, schema, sqlite } from "./store.js";
import { betaOwned } from "./beta.js";
import { handlers } from "./actions.js";
import type { TenderRow } from "./tenders.js";

function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

async function needOwner(tenderId: number): Promise<void> {
  if (!(await betaOwned(tenderId))) {
    fail(403, "Ranked opens after the buy-in — the Awokin Beta is Tenders who bought in, playing.");
  }
}

/** The ranked list: every Tender who has bought in, with the
 *  records the finished matches give them, best first. Two
 *  ranks stand apart (Nigel, 2026-11-27): the AI rank, written
 *  by bouts against teams the game drives, and the player rank,
 *  written by live tender-against-tender bouts — both fields
 *  ride from the start so the shape never changes when the
 *  live builds land. The caller's own row is marked — it is
 *  the one row that cannot be challenged. */
export async function listMpTenders(callerId: number) {
  await needOwner(callerId);
  const entitled = await db
    .select({ tenderId: schema.betaEntitlements.tenderId })
    .from(schema.betaEntitlements);
  const tenderRows = await db
    .select({ id: schema.tenders.id, name: schema.tenders.tenderName })
    .from(schema.tenders);
  const nameById = new Map(tenderRows.map((r) => [r.id, r.name ?? "Unnamed Tender"]));
  const finished = sqlite
    .prepare("SELECT challenger_id AS c, defender_id AS d, winner_id AS w, kind AS k FROM mp_matches WHERE status = 'done'")
    .all() as { c: number; d: number; w: number; k: string }[];
  const tally = new Map<number, { ai_wins: number; ai_losses: number; live_wins: number; live_losses: number }>();
  const blank = () => ({ ai_wins: 0, ai_losses: 0, live_wins: 0, live_losses: 0 });
  for (const m of finished) {
    const wRow = tally.get(m.w) ?? blank();
    const loser = m.w === m.c ? m.d : m.c;
    const lRow = tally.get(loser) ?? blank();
    if (m.k === "live") { wRow.live_wins += 1; lRow.live_losses += 1; }
    else { wRow.ai_wins += 1; lRow.ai_losses += 1; }
    tally.set(m.w, wRow);
    tally.set(loser, lRow);
  }
  const tenders = entitled.map((r) => ({
    id: r.tenderId,
    name: nameById.get(r.tenderId) ?? "Unnamed Tender",
    ...(tally.get(r.tenderId) ?? blank()),
    you: r.tenderId === callerId,
  }));
  tenders.sort((a, b) =>
    (b.ai_wins + b.live_wins) - (a.ai_wins + a.live_wins) || a.name.localeCompare(b.name));
  return { tenders };
}

/** Open a match against a Tender's real team. The defender's
 *  roster rides in the studio payload's own shape — the same
 *  read the roster door serves, assembled for the defender —
 *  cut to their top twelve by power + toughness. */
export async function startMpMatch(caller: TenderRow, defenderId: number) {
  await needOwner(caller.id);
  if (!Number.isInteger(defenderId) || defenderId <= 0) {
    fail(400, "Name the Tender you would challenge.");
  }
  if (defenderId === caller.id) {
    fail(400, "Your own team is not a ranked bout.");
  }
  if (!(await betaOwned(defenderId))) {
    fail(403, "That Tender has not bought in — ranked is for Tenders in the beta.");
  }
  const defenderRows = await db
    .select()
    .from(schema.tenders)
    .where(eq(schema.tenders.id, defenderId))
    .limit(1);
  const defender = defenderRows[0];
  if (!defender) fail(404, "That Tender is gone.");
  const studio = (await handlers.getStudio({}, {
    visitorId: null,
    tender: defender,
    tenderToken: null,
  })) as { awakened?: Array<{ power: number; toughness: number }> };
  const awakened = studio.awakened ?? [];
  if (!awakened.length) {
    fail(409, "That Tender's roster is empty — there is no team to fight yet.");
  }
  const roster = [...awakened]
    .sort((a, b) => (b.power + b.toughness) - (a.power + a.toughness))
    .slice(0, 12);
  const token = randomBytes(32).toString("hex");
  const inserted = await db
    .insert(schema.mpMatches)
    .values({ challengerId: caller.id, defenderId, mode: "async", kind: "ai", token, status: "open" })
    .returning({ id: schema.mpMatches.id });
  return {
    match_id: inserted[0].id,
    token,
    defender: { id: defender.id, name: defender.tenderName ?? "Unnamed Tender" },
    roster,
  };
}

/** Close a match with the challenger's own result: 'win' names
 *  the challenger the winner, 'loss' names the defender. The
 *  token is the match's own and the close is guarded on the
 *  match still standing open, so a report lands exactly once —
 *  a second is refused, never double-counted. */
export async function reportMpMatch(
  caller: TenderRow,
  matchId: number,
  token: string,
  result: string,
) {
  if (result !== "win" && result !== "loss") {
    fail(400, "A report carries 'win' or 'loss' — nothing else closes a match.");
  }
  if (!Number.isInteger(matchId) || matchId <= 0) {
    fail(400, "Name the match you would close.");
  }
  const rows = await db
    .select()
    .from(schema.mpMatches)
    .where(eq(schema.mpMatches.id, matchId))
    .limit(1);
  const match = rows[0];
  if (!match) fail(404, "That match is gone.");
  if (match.challengerId !== caller.id) {
    fail(403, "Only the challenger reports the match they opened.");
  }
  if (typeof token !== "string" || token !== match.token) {
    fail(403, "That report does not carry the match's token.");
  }
  if (match.status !== "open") {
    fail(409, "That match is already decided — its result stands.");
  }
  const winnerId = result === "win" ? match.challengerId : match.defenderId;
  const upd = sqlite
    .prepare("UPDATE mp_matches SET status = 'done', winner_id = ?, finished_at = ? WHERE id = ? AND status = 'open'")
    .run(winnerId, Date.now(), matchId);
  if (upd.changes !== 1) {
    fail(409, "That match is already decided — its result stands.");
  }
  return { ok: true as const, winner_id: winnerId };
}
