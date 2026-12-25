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
import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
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
          // The march sets out from where the figure truly
          // stood at the order (pos_q/pos_r), not the origin
          // hex's centre — a re-order mid-road turns from
          // its current place, no snap back (2026-12-25).
          if (p.posQ != null && p.posR != null) centres[0] = { q: p.posQ, r: p.posR, cursed: centres[0].cursed };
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

/** One connection's delta feed: reckoned places, velocity
 *  clamp, delta-only frames. Shared word for word by the
 *  SSE road and the socket road so the two witnesses can
 *  never disagree about where a figure stands. */
export class MovementFeed {
  private sent = new Map<string, Pos>();
  beats = 0;
  constructor(private ownerKey: string) {}
  /** The next frame, or null for a still beat / torn read. */
  next(first: boolean): { t: number; f: (string | number | null)[][] } | null {
    let nowPos: Map<string, Pos>;
    try {
      nowPos = movementPositions(this.ownerKey);
    } catch {
      return null; // a torn read skips one beat; the next asks again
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
        const prev = this.sent.get(key);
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
      const prev = this.sent.get(key);
      if (first || !prev
        || Math.hypot(pos.q - prev.q, pos.r - prev.r) > MOVE_EPS
        || (pos.z != null && prev.z != null && Math.abs(pos.z - prev.z) > MOVE_EPS)
        || (pos.z == null) !== (prev.z == null)) {
        f.push([key, r3(pos.q), r3(pos.r), pos.z == null ? null : r3(pos.z)]);
      }
    }
    for (const key of this.sent.keys()) {
      if (!nowPos.has(key)) f.push([key, null, null, null]); // gone from the field
    }
    this.sent = nowPos;
    this.beats++;
    return f.length || first ? { t: Date.now(), f } : null;
  }
}

/** Mount GET /api/movement-stream. `resolveLandKey` is the
 *  dispatcher's own auth (index.ts): tender token header or
 *  remembered cookie, visitor mark, room seat — the same
 *  resolution getTerritory stands under, watchers included
 *  (a watcher may read the land). This SSE road stands as
 *  the fallback witness under the socket road below. */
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
    const feed = new MovementFeed(ownerKey);
    let closed = false;
    const send = (first: boolean) => {
      if (closed) return;
      const frame = feed.next(first);
      if (frame) res.write(`event: pos\ndata: ${JSON.stringify(frame)}\n\n`);
      else if (feed.beats % 150 === 0) res.write(`: heartbeat\n\n`); // ~15 s of stillness
    };
    send(true);
    const iv = setInterval(() => send(false), MOVEMENT_STREAM_MS);
    iv.unref?.();
    req.on("close", () => { closed = true; clearInterval(iv); });
  });
}

/* ── SOCKET ORDERS (command-delay fix 3) ─────────────────
 * The 10 Hz movement stream gains an order channel: the
 * same socket that carries figure places at 10 Hz carries
 * terraform / loot / company orders up, and answers each
 * with an INSTANT ack (sent the moment the frame lands,
 * before any land work) and then the true result. Orders
 * run through the dispatcher's own road (index.ts) under
 * the standing order-receipt semantics: the client mints
 * one order id per giving, the receipt claims it, a retry
 * — on this socket or on the HTTP door — is answered from
 * the receipt and never re-run, and /api/order-status
 * still answers for any mark. The HTTP door stands whole
 * as fallback; nothing that rode it is removed, and only
 * the three named classes ride the socket — every other
 * action keeps its HTTP road exactly as before.
 *
 * Wire: client -> {type:"auth", tenderToken, visitorId,
 * roomSeat, workshopToken} first (a browser socket cannot
 * set headers; the tokens ride the first frame over the
 * same TLS road the headers rode, never the URL).
 * server -> {type:"hello"} then {type:"pos", t, f} at
 * 10 Hz. client -> {type:"order", orderId, action, args};
 * server -> {type:"ack", orderId, state:"received"} at
 * once, then {type:"result", orderId, status, body,
 * replay}. A watcher seat may read places; the dispatcher
 * refuses its orders exactly as on HTTP. */
export const SOCKET_ORDER_CLASSES: Record<string, readonly string[]> = {
  terraform: [
    "terraformMark", "terraformMoveHex", "terraformFound",
    "tenderTerraformLift", "tenderTerraformDrop", "tenderTerraformLine",
    "createWater", "beginBuild", "pourBuild", "attuneColumn",
    "raiseColumn", "bankColumnAttunement", "raiseHexFromBank",
    "placeBuildPiece", "removeBuildPiece", "stopBuildPiece", "strikeBuildPiece",
  ],
  loot: [
    "claimPackDrop", "givePackDrop", "assignPackDrop",
    "convertRuneShards", "claimSpark", "harvestMoonShroom", "harvestWheat",
  ],
  company: [
    "setMarch", "setPatrol", "recallMarch", "setPlacementFollow",
    "summonAwoken", "moveAwoken", "stageAwokin", "unstageAwokin",
    "setHandMember", "setStance", "orderIslandMarch", "recallIslandMarch",
    "callToArms", "callReinforcement",
  ],
};
export const SOCKET_ORDER_ACTIONS = new Set(Object.values(SOCKET_ORDER_CLASSES).flat());
const socketStats = { connections: 0, orders: 0, acks: 0, results: 0, refused: 0, replays: 0 };
export function socketOrderStats(): typeof socketStats {
  return { ...socketStats };
}

export interface SocketOrderDeps {
  /** The dispatcher's own land resolution, from headers. */
  resolveLandKey: (headers: Record<string, string | string[] | undefined>) => Promise<string>;
  /** The dispatcher's own order road (receipts included). */
  dispatchOrder: (
    headers: Record<string, string | string[] | undefined>,
    action: string, args: unknown, orderId: string,
  ) => Promise<{ status: number; body: unknown; replay: boolean }>;
}

const ORDER_ID_SHAPE = /^[A-Za-z0-9][A-Za-z0-9-]{7,79}$/;

export function registerMovementSocket(server: Server, deps: SocketOrderDeps): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1_048_576 });
  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    try { pathname = new URL(req.url ?? "/", "http://localhost").pathname; } catch { /* torn */ }
    if (pathname !== "/api/movement-socket") return; // the Table's socket owns its own road
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });
  wss.on("connection", (ws: WebSocket, req: { headers: Record<string, string | string[] | undefined> }) => {
    socketStats.connections++;
    let headers: Record<string, string | string[] | undefined> | null = null;
    let feed: MovementFeed | null = null;
    let iv: ReturnType<typeof setInterval> | null = null;
    let inFlight = 0;
    let alive = true;
    const send = (frame: unknown) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
    };
    const authClock = setTimeout(() => { if (!headers) ws.close(4403, "auth"); }, 5000);
    authClock.unref?.();
    const beginFeed = async (hdrs: Record<string, string | string[] | undefined>) => {
      const ownerKey = await deps.resolveLandKey(hdrs);
      headers = hdrs;
      feed = new MovementFeed(ownerKey);
      send({ type: "hello", classes: Object.keys(SOCKET_ORDER_CLASSES) });
      const first = feed.next(true);
      if (first) send({ type: "pos", ...first });
      iv = setInterval(() => {
        const frame = feed?.next(false);
        if (frame) send({ type: "pos", ...frame });
      }, MOVEMENT_STREAM_MS);
      iv.unref?.();
    };
    // A socket that already carries header auth (non-browser
    // seats) begins at once; a browser seat's first frame
    // carries its tokens instead.
    if (req.headers["x-tender-token"] || req.headers["x-room-seat"] || req.headers.cookie) {
      void beginFeed(req.headers).catch(() => ws.close(4403, "auth"));
    }
    ws.on("pong", () => { alive = true; });
    const ping = setInterval(() => {
      if (!alive) { ws.terminate(); return; }
      alive = false;
      try { ws.ping(); } catch { /* closing */ }
    }, 25_000);
    ping.unref?.();
    ws.on("message", (raw) => {
      let frame: any;
      try { frame = JSON.parse(String(raw)); } catch { return; }
      if (frame?.type === "auth") {
        if (headers) return;
        const hdrs: Record<string, string> = {
          "x-visitor-id": String(frame.visitorId ?? ""),
          "x-tender-token": String(frame.tenderToken ?? ""),
          "x-room-seat": String(frame.roomSeat ?? ""),
          "x-workshop-token": String(frame.workshopToken ?? ""),
        };
        void beginFeed(hdrs).catch(() => ws.close(4403, "auth"));
        return;
      }
      if (frame?.type !== "order") return;
      const orderId = typeof frame.orderId === "string" ? frame.orderId : "";
      const action = typeof frame.action === "string" ? frame.action : "";
      // THE INSTANT ACK: spoken the moment the order frame
      // lands, before auth checks, land work, or the
      // receipt claim — the giver knows at once that the
      // land has the order in hand. The result frame that
      // follows carries the receipt's true outcome.
      send({ type: "ack", orderId, action, state: "received", at: Date.now() });
      socketStats.acks++;
      const refuse = (status: number, error: string) => {
        socketStats.refused++;
        socketStats.results++;
        send({ type: "result", orderId, action, status, body: { error }, replay: false });
      };
      if (!headers) { refuse(403, "The socket does not know this seat yet."); return; }
      if (!ORDER_ID_SHAPE.test(orderId)) { refuse(400, "Name the order mark."); return; }
      if (!SOCKET_ORDER_ACTIONS.has(action)) {
        refuse(403, "That order does not ride the socket — give it at the land's door.");
        return;
      }
      if (inFlight >= 32) { refuse(429, "Too many orders in hand — let the land answer first."); return; }
      socketStats.orders++;
      inFlight++;
      void deps.dispatchOrder(headers, action, frame.args ?? {}, orderId)
        .then((outcome) => {
          if (outcome.replay) socketStats.replays++;
          socketStats.results++;
          send({ type: "result", orderId, action, status: outcome.status, body: outcome.body, replay: outcome.replay });
        })
        .catch((error) => {
          const status = typeof (error as { status?: unknown })?.status === "number"
            ? (error as { status: number }).status : 500;
          socketStats.results++;
          send({ type: "result", orderId, action, status,
            body: { error: error instanceof Error ? error.message : "Something interrupted the ritual." },
            replay: false });
        })
        .finally(() => { inFlight--; });
    });
    ws.on("close", () => {
      clearTimeout(authClock);
      clearInterval(ping);
      if (iv) clearInterval(iv);
    });
  });
}
