// CONTINUOUS MOVEMENT, client half (Nigel, 2026-12-18:
// "images disappear and reappear as things reload into new
// positions every ~3s" — prove the web ceiling MMO-style).
//
// The seat keeps a short interpolation buffer per figure,
// fed by the server's 10 Hz delta stream, and draws each
// remote figure ~120 ms in the past, lerped between the
// two samples that bracket that moment. A figure therefore
// moves every frame at the pace the server reckons, and a
// snapshot arrival never re-seats it. A true teleport
// (>3 tiles between samples — a recall, a spawn, the wake)
// seats at once, as it always has.
//
// The Tender's own body is NOT drawn from this buffer:
// WASD prediction is local and immediate (the stride
// engine), and the stream's tender sample is only the
// reconcile witness — small error is eased, never snapped.
//
// If the stream drops, buffers go stale within a second
// and the seat falls back to the snapshot roads whole —
// the old witness still stands underneath.
import { roomSeatToken, tenderToken, visitorId, workshopToken } from "./api";
import { orderPrediction } from "./orderPrediction";

/** Render this far behind the newest sample (Keeper
 *  measure: one 10 Hz beat + jitter room). */
export const INTERP_DELAY_MS = 120;
/** A sample older than this no longer drives a figure. */
export const STREAM_STALE_MS = 1000;
/** Beyond this, a move is a teleport, not a journey. */
export const TELEPORT_TILES = 3;

export interface MoveSample { t: number; q: number; r: number; z: number | null }

export class MovementBuffers {
  private tracks = new Map<string, MoveSample[]>();
  private clockOffset: number | null = null;
  /** stream health, for the drive and the console */
  stats = {
    connected: false, frames: 0, figures: 0, bytes: 0,
    lastFrameAt: 0, reconnects: 0, teleports: 0,
  };

  /** Fold one streamed frame. `atMs` is the client's clock
   *  at receipt (server and client clocks are never assumed
   *  to agree; the buffer is paced by arrival). */
  fold(frame: { t?: number; f: (string | number | null)[][] }, atMs: number): void {
    this.stats.frames++;
    this.stats.lastFrameAt = atMs;
    // Pace samples by the SERVER's frame clock (offset to
    // the client's once): frames queued behind a busy main
    // thread arrive in a burst, and arrival-timestamping
    // would compress a second of road into one instant —
    // the jump, again. Server spacing survives the burst.
    if (typeof frame.t === "number") {
      // Track the offset, don't freeze it at first frame:
      // a frozen offset drifts against the server clock and
      // the render moment slides into the newest sample,
      // where holding reads as stop-start stutter. Ease
      // toward the freshest (smallest) observed offset.
      const observed = atMs - frame.t;
      if (this.clockOffset === null) this.clockOffset = observed;
      else if (observed < this.clockOffset) this.clockOffset = observed;
      else this.clockOffset += Math.min(2, (observed - this.clockOffset) * 0.02);
      atMs = frame.t + this.clockOffset;
    }
    for (const row of frame.f) {
      const key = String(row[0]);
      if (row[1] == null || row[2] == null) { this.tracks.delete(key); continue; }
      const sample: MoveSample = {
        t: atMs, q: Number(row[1]), r: Number(row[2]),
        z: row[3] == null ? null : Number(row[3]),
      };
      let track = this.tracks.get(key);
      if (!track) { track = []; this.tracks.set(key, track); }
      const last = track[track.length - 1];
      if (last && Math.hypot(sample.q - last.q, sample.r - last.r) > TELEPORT_TILES) {
        // a true teleport: the old road is not a journey
        track.length = 0;
        this.stats.teleports++;
      }
      track.push(sample);
      // A predicted march retires the moment the streamed
      // place catches it (orderPrediction.ts) — the stream
      // is the authority, prediction only bridges the tap.
      if (key.startsWith("aw:")) orderPrediction.reconcileFigure(key, sample, atMs);
      // keep ~1 s of road; older samples can never bracket
      // the render moment again
      while (track.length > 2 && track[1].t < atMs - 1000) track.shift();
      if (track.length > 40) track.splice(0, track.length - 40);
    }
    this.stats.figures = this.tracks.size;
  }

  /** The figure's place at the render moment (now − delay),
   *  lerped between bracketing samples. Null when the
   *  stream has nothing fresh for this figure — the caller
   *  falls back to the snapshot road. */
  /** Does the stream carry this figure at all? Once it
   *  does, it is the ONLY movement authority for it
   *  (Nigel, 2026-12-18: new timing overlaying the first
   *  made movement worse) — the snapshot never drives a
   *  streamed figure again, not even when a frame is
   *  late: the figure holds its newest streamed place
   *  until the stream speaks again. Alternating
   *  authorities was the overlay. */
  has(key: string): boolean {
    if (orderPrediction.hasFigure(key)) return true;
    const track = this.tracks.get(key);
    return !!track && track.length > 0;
  }

  at(key: string, nowMs: number): { q: number; r: number; z: number | null } | null {
    const predicted = orderPrediction.figureAt(key, nowMs);
    if (predicted) {
      const track0 = this.tracks.get(key);
      const z = track0?.length ? track0[track0.length - 1].z : null;
      return { q: predicted.q, r: predicted.r, z };
    }
    const track = this.tracks.get(key);
    if (!track || !track.length) return null;
    const newest = track[track.length - 1];
    void STREAM_STALE_MS;
    const renderT = nowMs - INTERP_DELAY_MS;
    if (renderT <= track[0].t) {
      const s = track[0];
      return { q: s.q, r: s.r, z: s.z };
    }
    for (let i = 1; i < track.length; i++) {
      const b = track[i];
      if (renderT <= b.t) {
        const a = track[i - 1];
        const span = Math.max(1, b.t - a.t);
        const k = Math.min(1, Math.max(0, (renderT - a.t) / span));
        return {
          q: a.q + (b.q - a.q) * k,
          r: a.r + (b.r - a.r) * k,
          z: a.z != null && b.z != null ? a.z + (b.z - a.z) * k : (b.z ?? a.z),
        };
      }
    }
    // Render moment past the newest sample (a beat is
    // late): carry the figure on its last velocity for up
    // to 250 ms instead of holding it dead — holding was
    // the stop-start stutter Nigel sees (2026-12-27): move,
    // freeze a beat, lurch. Bounded, so a figure never
    // runs far into ground the server has not named; the
    // next sample reconciles inside the buffer.
    const prev = track[track.length - 2];
    if (prev && newest.t > prev.t) {
      const over = Math.min(250, renderT - newest.t);
      if (over > 0) {
        const vq = (newest.q - prev.q) / (newest.t - prev.t);
        const vr = (newest.r - prev.r) / (newest.t - prev.t);
        const speed = Math.hypot(vq, vr);
        const cap = 0.0012; // tiles/ms, above any true pace
        const k = speed > cap ? cap / speed : 1;
        return { q: newest.q + vq * k * over, r: newest.r + vr * k * over, z: newest.z };
      }
    }
    return { q: newest.q, r: newest.r, z: newest.z };
  }

  /** The newest raw sample (the Tender reconcile witness). */
  latest(key: string): MoveSample | null {
    const track = this.tracks.get(key);
    return track?.length ? track[track.length - 1] : null;
  }

  get size(): number { return this.tracks.size; }
}

/** Is the stream allowed? Default on; the drive (and a
 *  Tender in trouble) can still it with
 *  localStorage awoken-movement-stream=off, and the seat
 *  rides the snapshot roads exactly as before. */
export function movementStreamEnabled(): boolean {
  try { return window.localStorage.getItem("awoken-movement-stream") !== "off"; }
  catch { return true; }
}

/* ── SOCKET ORDERS, client half (command-delay fix 3) ────
 * The movement socket is one road carrying both ways:
 * 10 Hz places down, terraform/loot/company orders up,
 * an instant ack for each order the moment the land has
 * it in hand, then the receipt's true result. The HTTP
 * door + order receipts stand whole as fallback: api.ts
 * gives a socket-class order here first when the socket
 * stands, and on any doubt (no socket, no ack, no result)
 * gives the SAME marked order at the HTTP door, where the
 * receipt makes the second giving safe — it lands once
 * only, whichever road carried it first. */
export const SOCKET_ORDER_ACTIONS = new Set([
  // terraform
  "terraformMark", "terraformMoveHex", "terraformFound",
  "tenderTerraformLift", "tenderTerraformDrop", "tenderTerraformLine",
  "createWater", "beginBuild", "pourBuild", "attuneColumn",
  "raiseColumn", "bankColumnAttunement", "raiseHexFromBank",
  "placeBuildPiece", "removeBuildPiece", "stopBuildPiece", "strikeBuildPiece",
  // loot
  "claimPackDrop", "givePackDrop", "assignPackDrop",
  "convertRuneShards", "claimSpark", "harvestMoonShroom", "harvestWheat",
  // company
  "setMarch", "setPatrol", "recallMarch", "setPlacementFollow",
  "summonAwoken", "moveAwoken", "stageAwokin", "unstageAwokin",
  "setHandMember", "setStance", "orderIslandMarch", "recallIslandMarch",
  "callToArms", "callReinforcement",
]);

export interface SocketOrderOutcome {
  status: number; body: unknown; replay: boolean; ackMs: number;
}

class MovementSocket {
  private ws: WebSocket | null = null;
  private buffers: MovementBuffers | null = null;
  private pending = new Map<string, {
    resolve: (o: SocketOrderOutcome) => void;
    reject: (e: Error) => void;
    sentAt: number; ackMs: number | null;
    ackClock: number; resultClock: number;
  }>();
  private connecting: Promise<boolean> | null = null;
  private wantOpen = false;
  private authSig = "";
  stats = { connected: false, orders: 0, acks: 0, results: 0, fallbacks: 0, lastAckMs: -1 };

  attach(buffers: MovementBuffers): void { this.buffers = buffers; }
  get connected(): boolean { return this.ws?.readyState === WebSocket.OPEN && this.stats.connected; }

  /** Open (or join the opening of) the socket. Resolves
   *  true when the hello has landed and orders may ride. */
  ensure(timeoutMs = 2500): Promise<boolean> {
    // A seat that signed in (or took a room seat) after the
    // socket opened must not order under the old name: the
    // auth signature is re-read on every ensure, and a
    // changed signature reopens the socket under the new one.
    const sig = [visitorId(), tenderToken() ?? "", roomSeatToken() ?? "", workshopToken() ?? ""].join("|");
    if (this.connected && sig !== this.authSig) this.close();
    if (this.connected) return Promise.resolve(true);
    if (!this.connecting) this.connecting = this.connect();
    return Promise.race([
      this.connecting,
      new Promise<boolean>((r) => window.setTimeout(() => r(this.connected), timeoutMs)),
    ]);
  }

  private connect(): Promise<boolean> {
    this.wantOpen = true;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => { if (!settled) { settled = true; resolve(ok); } };
      try {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(`${proto}//${window.location.host}/api/movement-socket`);
        this.ws = ws;
        const clock = window.setTimeout(() => { try { ws.close(); } catch { /* torn */ } done(false); }, 4000);
        ws.onopen = () => {
          const auth = {
            visitorId: visitorId(),
            tenderToken: tenderToken() ?? "",
            roomSeat: roomSeatToken() ?? "",
            workshopToken: workshopToken() ?? "",
          };
          this.authSig = [auth.visitorId, auth.tenderToken, auth.roomSeat, auth.workshopToken].join("|");
          ws.send(JSON.stringify({ type: "auth", ...auth }));
        };
        ws.onmessage = (ev) => {
          let frame: any;
          try { frame = JSON.parse(String(ev.data)); } catch { return; }
          if (frame?.type === "hello") {
            window.clearTimeout(clock);
            this.stats.connected = true;
            if (this.buffers) this.buffers.stats.connected = true;
            done(true);
            return;
          }
          if (frame?.type === "pos") {
            if (this.buffers) {
              this.buffers.stats.bytes += String(ev.data).length;
              this.buffers.fold(frame, Date.now());
            }
            return;
          }
          if (frame?.type === "ack") {
            this.stats.acks++;
            const p = this.pending.get(frame.orderId);
            if (p) {
              p.ackMs = Date.now() - p.sentAt;
              this.stats.lastAckMs = p.ackMs;
              window.clearTimeout(p.ackClock);
            }
            return;
          }
          if (frame?.type === "result") {
            this.stats.results++;
            const p = this.pending.get(frame.orderId);
            if (p) {
              this.pending.delete(frame.orderId);
              window.clearTimeout(p.ackClock);
              window.clearTimeout(p.resultClock);
              p.resolve({
                status: Number(frame.status) || 500,
                body: frame.body, replay: !!frame.replay,
                ackMs: p.ackMs ?? (Date.now() - p.sentAt),
              });
            }
          }
        };
        ws.onclose = () => {
          window.clearTimeout(clock);
          this.stats.connected = false;
          if (this.buffers) this.buffers.stats.connected = false;
          if (this.ws === ws) this.ws = null;
          this.connecting = null;
          // Orders still in hand fall back to the HTTP door
          // under the same mark — the receipt decides.
          for (const [orderId, p] of this.pending) {
            this.pending.delete(orderId);
            window.clearTimeout(p.ackClock);
            window.clearTimeout(p.resultClock);
            p.reject(Object.assign(new Error("The socket dropped mid-order."), { retryable: true }));
          }
          done(false);
        };
        ws.onerror = () => { try { ws.close(); } catch { /* torn */ } };
      } catch {
        this.connecting = null;
        done(false);
      }
    });
  }

  /** Give one marked order on the socket. Rejects (retryable)
   *  when no ack lands promptly or no result lands in time —
   *  the caller then gives the same mark at the HTTP door. */
  sendOrder(action: string, args: unknown, orderId: string): Promise<SocketOrderOutcome> {
    if (!this.connected || !this.ws) {
      return Promise.reject(Object.assign(new Error("No socket stands."), { retryable: true }));
    }
    this.stats.orders++;
    return new Promise<SocketOrderOutcome>((resolve, reject) => {
      const entry = {
        resolve, reject, sentAt: Date.now(), ackMs: null as number | null,
        ackClock: 0, resultClock: 0,
      };
      entry.ackClock = window.setTimeout(() => {
        if (this.pending.delete(orderId)) {
          this.stats.fallbacks++;
          reject(Object.assign(new Error("No ack from the socket."), { retryable: true }));
        }
      }, 1500);
      entry.resultClock = window.setTimeout(() => {
        if (this.pending.delete(orderId)) {
          this.stats.fallbacks++;
          reject(Object.assign(new Error("No result from the socket in time."), { retryable: true }));
        }
      }, 10000);
      this.pending.set(orderId, entry);
      try {
        this.ws!.send(JSON.stringify({ type: "order", orderId, action, args }));
      } catch (e) {
        this.pending.delete(orderId);
        window.clearTimeout(entry.ackClock);
        window.clearTimeout(entry.resultClock);
        reject(Object.assign(e instanceof Error ? e : new Error("Socket send failed."), { retryable: true }));
      }
    });
  }

  close(): void {
    this.wantOpen = false;
    try { this.ws?.close(); } catch { /* torn */ }
    this.ws = null;
    this.stats.connected = false;
  }
  get wanted(): boolean { return this.wantOpen; }
}

/** The one socket the seat orders through (api.ts) and
 *  watches figures on (openMovementStream). */
export const movementSocket = new MovementSocket();

/** Open the stream into `buffers`; returns a close word.
 *  The socket road first (places + orders); while it is
 *  down the SSE road carries places exactly as before and
 *  orders ride HTTP — one transport at a time, so figures
 *  never hear two authorities. Reconnects with backoff
 *  while mounted. */
export function openMovementStream(buffers: MovementBuffers): () => void {
  let closed = false;
  let abort: AbortController | null = null;
  let retryMs = 1000;
  movementSocket.attach(buffers);
  const runSseOnce = async (spanMs: number): Promise<void> => {
    abort = new AbortController();
    const clock = window.setTimeout(() => abort?.abort(), spanMs);
    try {
      const res = await fetch("/api/movement-stream", {
        headers: {
          "X-Visitor-Id": visitorId(),
          "X-Workshop-Token": workshopToken() ?? "",
          "X-Tender-Token": tenderToken() ?? "",
          "X-Room-Seat": roomSeatToken() ?? "",
        },
        signal: abort.signal,
      });
      if (!res.ok || !res.body) throw new Error(`movement stream ${res.status}`);
      buffers.stats.connected = true;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done || closed) break;
        buffers.stats.bytes += value.byteLength;
        buf += decoder.decode(value, { stream: true });
        let cut: number;
        while ((cut = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          for (const line of block.split("\n")) {
            if (!line.startsWith("data:")) continue;
            try {
              buffers.fold(JSON.parse(line.slice(5).trim()), Date.now());
            } catch { /* a torn frame is skipped, never fatal */ }
          }
        }
      }
    } finally {
      window.clearTimeout(clock);
      buffers.stats.connected = movementSocket.connected;
    }
  };
  const run = async () => {
    while (!closed) {
      const socketUp = await movementSocket.ensure(4000);
      if (closed) break;
      if (socketUp) {
        retryMs = 1000;
        while (!closed && movementSocket.connected)
          await new Promise((r) => setTimeout(r, 500));
        if (closed) break;
        buffers.stats.reconnects++;
      } else {
        // Socket down: SSE carries places while we wait to
        // try the socket again; orders ride HTTP meanwhile.
        try { await runSseOnce(retryMs + 4000); } catch { /* next loop */ }
        if (closed) break;
        buffers.stats.reconnects++;
        retryMs = Math.min(15000, retryMs * 2);
      }
    }
  };
  void run();
  return () => {
    closed = true;
    buffers.stats.connected = false;
    abort?.abort();
    movementSocket.close();
  };
}
