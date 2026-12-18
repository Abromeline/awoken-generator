// CONTINUOUS MOVEMENT (Nigel, 2026-12-18: "images disappear
// and reappear as things reload into new positions every
// ~3s" — prove the web ceiling MMO-style before any native
// road is judged).
//
// The old road: figure places arrived only inside whole
// snapshots — the territory read every 2.8 s (500 ms while a
// battle stands) and the passive-lives tick every 1.2 s —
// and every arrival re-ran the figure pass over the whole
// company. Between arrivals the seat eased figures toward
// stale reckonings; at each arrival the reckoning jumped.
//
// This stream is the MMO shape, kept honest and small:
//   · 10 Hz, delta-only: a figure is sent only when its
//     reckoned place has actually moved (>0.002 tiles).
//   · READ-ONLY. Positions are reckoned in memory from the
//     roads the world already stores (passive_lives roads,
//     march roads, wanderer rows, the Tender's reported
//     fractional place). The stream writes NOTHING — write
//     load is a known pain and this must not worsen it.
//   · Same auth as the snapshot reads (the dispatcher in
//     index.ts resolves tender/visitor/room-seat exactly as
//     for getTerritory and hands this module the land key).
//   · SSE wire format over fetch, so the client can send
//     the same auth headers as every other read (EventSource
//     cannot). If the stream drops, the snapshot road still
//     stands whole underneath — this is a faster witness,
//     never the only one.
import type { Express, Request, Response } from "express";
import { sqlite } from "./store.js";

export const MOVEMENT_STREAM_MS = 100; // 10 Hz (Keeper measure)
const MOVE_EPS = 0.002; // tiles; below this a figure has not moved

type Pos = { q: number; r: number; z: number | null };

/** The stored passive road reckoned at a moment — the same
 *  piecewise law the client draws (waypoints, then via,
 *  then straight), so stream and road never disagree. */
function roadPosAt(row: any, atMs: number): Pos {
  const span = Math.max(1, Number(row.ends_at) - Number(row.started_at));
  const t = Math.min(1, Math.max(0, (atMs - Number(row.started_at)) / span));
  let pts: { q: number; r: number; z: number }[] | null = null;
  if (row.road_waypoints) {
    try {
      const v = JSON.parse(row.road_waypoints);
      if (Array.isArray(v) && v.length >= 2) pts = v;
    } catch { /* a torn road reads straight */ }
  }
  if (!pts && row.via_q != null && row.via_r != null && row.via_z != null) {
    pts = [
      { q: row.from_q, r: row.from_r, z: row.from_z },
      { q: row.via_q, r: row.via_r, z: row.via_z },
      { q: row.to_q, r: row.to_r, z: row.to_z },
    ];
  }
  if (!pts) {
    return {
      q: row.from_q + (row.to_q - row.from_q) * t,
      r: row.from_r + (row.to_r - row.from_r) * t,
      z: row.from_z + (row.to_z - row.from_z) * t,
    };
  }
  const seg = (a: any, b: any) => Math.hypot(b.q - a.q, b.r - a.r) + Math.abs(b.z - a.z) / 17;
  let total = 0; const lens: number[] = [];
  for (let k = 1; k < pts.length; k++) { const d = seg(pts[k - 1], pts[k]); lens.push(d); total += d; }
  let want = t * total;
  for (let k = 0; k < lens.length; k++) {
    if (want <= lens[k] || k === lens.length - 1) {
      const u = lens[k] > 0 ? Math.min(1, want / lens[k]) : 1;
      const a = pts[k], b = pts[k + 1];
      return { q: a.q + (b.q - a.q) * u, r: a.r + (b.r - a.r) * u, z: a.z + (b.z - a.z) * u };
    }
    want -= lens[k];
  }
  const last = pts[pts.length - 1];
  return { q: last.q, r: last.r, z: last.z };
}

/** Every moving figure on one land, reckoned now. Keys are
 *  the seat's own glide keys: aw:<awakenedId>, wd:<id>,
 *  tender. Read-only SELECTs; no settle, no write. */
export function movementPositions(ownerKey: string, now = Date.now()): Map<string, Pos> {
  const out = new Map<string, Pos>();
  // Standing / marching Awokin (the placement record).
  const placements = sqlite.prepare(
    `SELECT p.id, p.awakened_id AS awakenedId, p.pos_q AS posQ, p.pos_r AS posR,
            p.march_path AS marchPath, p.march_since AS marchSince, p.march_ends AS marchEnds,
            p.march_pos_q AS marchPosQ, p.march_pos_r AS marchPosR,
            p.march_path AS marchPathRaw, p.patrol_path AS patrolPath, p.follow AS follow, p.stance AS stance,
            t.q AS tileQ, t.r AS tileR
       FROM field_placements p
       LEFT JOIN territory_tiles t ON t.id = p.tile_id
      WHERE p.owner_key = ?`).all(ownerKey) as any[];
  const marching = new Set<number>();
  const ordered = new Set<number>();
  for (const p of placements) {
    // Ordered hands keep their orders (the passive tick's
    // own free filter): a stale life row from before the
    // order must never overrule where the march settled.
    if (p.marchPathRaw || p.patrolPath || p.follow || p.stance === "binding") ordered.add(p.awakenedId);
    let pos: Pos | null = null;
    if (p.marchPath && p.marchSince && p.marchEnds && p.marchEnds > p.marchSince && now < p.marchEnds) {
      // The march road reckoned as the flat face reckons it:
      // tile centres, cursed segments double-weighted, the
      // final approach re-aimed at the free standing point.
      let road: number[] = [];
      try { const v = JSON.parse(p.marchPath); if (Array.isArray(v)) road = v; } catch { /* torn */ }
      if (road.length >= 2) {
        const tiles = sqlite.prepare(
          `SELECT id, q, r, cursed FROM territory_tiles WHERE owner_key = ? AND id IN (${road.map(() => "?").join(",")})`
        ).all(ownerKey, ...road) as any[];
        const byId = new Map(tiles.map((t) => [t.id, t]));
        const pts = road.map((id) => byId.get(id)).filter(Boolean);
        if (pts.length >= 2) {
          const centres = pts.map((t: any) => ({ q: t.q, r: t.r, cursed: !!t.cursed }));
          if (p.marchPosQ != null && p.marchPosR != null) {
            centres[centres.length - 1] = { q: p.marchPosQ, r: p.marchPosR, cursed: centres[centres.length - 1].cursed };
          }
          let totalW = 0; const segs: { a: any; b: any; w: number }[] = [];
          for (let i = 0; i < centres.length - 1; i++) {
            const len = Math.hypot(centres[i + 1].q - centres[i].q, centres[i + 1].r - centres[i].r);
            const w = len * (centres[i + 1].cursed ? 2 : 1);
            segs.push({ a: centres[i], b: centres[i + 1], w }); totalW += w;
          }
          if (totalW > 0) {
            let d = Math.min(1, Math.max(0, (now - p.marchSince) / (p.marchEnds - p.marchSince))) * totalW;
            for (const s of segs) {
              if (d <= s.w) {
                const k = s.w ? d / s.w : 0;
                pos = { q: s.a.q + (s.b.q - s.a.q) * k, r: s.a.r + (s.b.r - s.a.r) * k, z: null };
                break;
              }
              d -= s.w;
            }
            if (!pos) { const last = centres[centres.length - 1]; pos = { q: last.q, r: last.r, z: null }; }
            marching.add(p.awakenedId);
          }
        }
      }
    }
    if (!pos && p.posQ != null && p.posR != null) pos = { q: p.posQ, r: p.posR, z: null };
    if (!pos && p.tileQ != null) pos = { q: p.tileQ, r: p.tileR, z: null };
    if (pos) out.set(`aw:${p.awakenedId}`, pos);
  }
  // Passive lives: the whim roads, reckoned on the server's
  // own clock. An ordered (marching) hand's stale life row
  // never overrules its march.
  const lives = sqlite.prepare(
    `SELECT l.* FROM passive_lives l
       JOIN field_placements p ON p.id = l.placement_id AND p.owner_key = l.owner_key
      WHERE l.owner_key = ?`).all(ownerKey) as any[];
  for (const life of lives) {
    if (marching.has(life.awakened_id) || ordered.has(life.awakened_id)) continue;
    // A road long ended is history, not a place: the
    // placement record stands where the figure settled.
    // (Drive-found: stale roads teleported figures back
    // across the land, 19 in one sample.)
    if (Number(life.ends_at) < now - 1500) continue;
    out.set(`aw:${life.awakened_id}`, roadPosAt(life, now));
  }
  // The dark: wanderer rows as the battle settle last wrote
  // them (the settle still rides the snapshot read; the
  // stream carries each new place the moment it lands and
  // the client interpolates between, instead of gliding at
  // a guessed pace toward a 2.8 s-old target).
  try {
    const foes = sqlite.prepare(
      `SELECT w.id, w.pos_q AS posQ, w.pos_r AS posR, t.q AS tileQ, t.r AS tileR
         FROM homeland_wanderers w
         LEFT JOIN territory_tiles t ON t.id = w.tile_id
        WHERE w.owner_key = ? AND w.mode NOT IN ('pooling','queued')`).all(ownerKey) as any[];
    for (const w of foes) {
      const q = w.posQ ?? w.tileQ, r = w.posR ?? w.tileR;
      if (q != null && r != null) out.set(`wd:${w.id}`, { q, r, z: null });
    }
  } catch { /* a land with no wanderer table streams its company alone */ }
  // The Tender's reported fractional place (the client's own
  // prediction stands ahead of this; it is the reconcile
  // witness, and the true place for any other seat).
  try {
    const tp = sqlite.prepare(
      `SELECT tp.tender_pos_q AS posQ, tp.tender_pos_r AS posR, t.q AS tileQ, t.r AS tileR
         FROM tender_progress tp
         LEFT JOIN territory_tiles t ON t.id = tp.tender_tile_id
        WHERE tp.owner_key = ?`).get(ownerKey) as any;
    if (tp) {
      const q = tp.posQ ?? tp.tileQ, r = tp.posR ?? tp.tileR;
      if (q != null && r != null) out.set("tender", { q, r, z: null });
    }
  } catch { /* no progress row, no tender figure to stream */ }
  return out;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Mount GET /api/movement-stream. `resolveLandKey` is the
 *  dispatcher's own auth (index.ts): tender token header or
 *  remembered cookie, visitor mark, room seat — the same
 *  resolution getTerritory stands under, watchers included
 *  (a watcher may read the land). */
export function registerMovementStream(
  app: Express,
  resolveLandKey: (req: Request) => Promise<string>,
): void {
  app.get("/api/movement-stream", async (req: Request, res: Response) => {
    let ownerKey: string;
    try {
      ownerKey = await resolveLandKey(req);
    } catch {
      res.status(403).json({ error: "The stream does not know this seat." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();
    let sent = new Map<string, Pos>();
    let closed = false;
    let beats = 0;
    const send = (first: boolean) => {
      if (closed) return;
      let nowPos: Map<string, Pos>;
      try {
        nowPos = movementPositions(ownerKey);
      } catch {
        return; // a torn read skips one beat; the next asks again
      }
      // VELOCITY CLAMP (drive-found): the march<->life
      // handoff teleports on the server — a march settles
      // at its destination, then the passive life resumes
      // at its pre-march point, tiles away. The snapshot
      // seat's ease masked it; a raw stream would show the
      // jump Nigel named. So the stream itself never
      // teleports a figure: the sent place glides toward
      // the reckoned place at a capped pace (0.9 tiles/s,
      // Keeper measure — far above any true pace, far
      // below a jump), in memory, per connection.
      if (!first) {
        for (const [key, pos] of nowPos) {
          const prev = sent.get(key);
          if (!prev || key === "tender") continue;
          const dq = pos.q - prev.q, dr = pos.r - prev.r;
          const d = Math.hypot(dq, dr);
          const maxStep = 0.9 * (MOVEMENT_STREAM_MS / 1000); // halved pace 2026-12-18: still above any true pace (~0.64 tiles/s sky), far below a jump
          if (d > maxStep) {
            nowPos.set(key, { q: prev.q + (dq / d) * maxStep, r: prev.r + (dr / d) * maxStep, z: pos.z });
          }
        }
      }
      const f: (string | number | null)[][] = [];
      for (const [key, pos] of nowPos) {
        const prev = sent.get(key);
        if (first || !prev
          || Math.hypot(pos.q - prev.q, pos.r - prev.r) > MOVE_EPS
          || (pos.z != null && prev.z != null && Math.abs(pos.z - prev.z) > MOVE_EPS)
          || (pos.z == null) !== (prev.z == null)) {
          f.push([key, r3(pos.q), r3(pos.r), pos.z == null ? null : r3(pos.z)]);
        }
      }
      for (const key of sent.keys()) {
        if (!nowPos.has(key)) f.push([key, null, null, null]); // gone from the field
      }
      sent = nowPos;
      beats++;
      if (f.length || first) {
        res.write(`event: pos\ndata: ${JSON.stringify({ t: Date.now(), f })}\n\n`);
      } else if (beats % 150 === 0) {
        res.write(`: heartbeat\n\n`); // ~15 s of stillness
      }
    };
    send(true);
    const iv = setInterval(() => send(false), MOVEMENT_STREAM_MS);
    iv.unref?.();
    req.on("close", () => { closed = true; clearInterval(iv); });
  });
}
