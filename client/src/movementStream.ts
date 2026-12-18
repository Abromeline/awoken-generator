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
      if (this.clockOffset === null) this.clockOffset = atMs - frame.t;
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
    const track = this.tracks.get(key);
    return !!track && track.length > 0;
  }

  at(key: string, nowMs: number): { q: number; r: number; z: number | null } | null {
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
    // render moment past the newest sample (a beat is late):
    // hold the newest place — never extrapolate a figure
    // into ground the server has not named.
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

/** Open the stream into `buffers`; returns a close word.
 *  Fetch-SSE so the auth headers are the snapshot reads'
 *  own. Reconnects with backoff while mounted; every drop
 *  simply lets the buffers go stale and the snapshot road
 *  carries the figures until the stream returns. */
export function openMovementStream(buffers: MovementBuffers): () => void {
  let closed = false;
  let abort: AbortController | null = null;
  let retryMs = 1000;
  const run = async () => {
    while (!closed) {
      try {
        abort = new AbortController();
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
        retryMs = 1000;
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
      } catch {
        if (closed) break;
      }
      buffers.stats.connected = false;
      if (closed) break;
      buffers.stats.reconnects++;
      await new Promise((r) => setTimeout(r, retryMs));
      retryMs = Math.min(15000, retryMs * 2);
    }
  };
  void run();
  return () => { closed = true; buffers.stats.connected = false; abort?.abort(); };
}
