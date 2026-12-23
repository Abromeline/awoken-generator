// CLIENT PREDICTION FOR TAPPED ORDERS (command-delay fix 3).
//
// A tapped terraform mark and a tapped march used to wait
// on the land's answer — and then on the next snapshot —
// before the eye saw anything happen. Now the tap itself
// stands the prediction: marks ring their columns at once,
// the ordered figure starts walking toward the tapped
// ground at once, and the server remains the only
// authority — its ack/result and its streamed places
// RECONCILE the prediction (a confirmed mark is dropped
// from prediction because the served mark now draws it; a
// figure whose streamed place has caught up walks by the
// stream again), and a refusal ROLLS the prediction back
// whole. Nothing here writes, prices, or decides: it is
// the eye arriving at the speed of the hand, corrected by
// the land the moment the land speaks.
//
// Pure and dependency-free so the drive can prove the
// reconcile/rollback law without a browser.

export interface PredictedMark {
  key: string; // "tileId:i:j", the seat's own column key
  kind: string; // raise | mine | purify | sprig
  element?: string;
  orderId: string;
  at: number;
}

interface PredictedFigure {
  key: string; // "aw:<awakenedId>", the stream's own key
  fromQ: number; fromR: number;
  toQ: number; toR: number;
  at: number;
  orderId: string;
}

/** Predicted march pace, tiles/s (Keeper measure: near the
 *  sky pace the stream's clamp already trusts, so the
 *  handoff to streamed places does not lurch). */
export const PREDICTED_FIGURE_PACE = 0.55;
/** A prediction older than this with no server word is
 *  stale paint, not an order — it lapses on its own. */
export const PREDICTION_LAPSE_MS = 20_000;

export class OrderPrediction {
  private markMap = new Map<string, PredictedMark>();
  private figureMap = new Map<string, PredictedFigure>();
  /** Bumped on every change; renderers key their caches on
   *  it so a predicted ring appears the frame it is tapped. */
  version = 0;
  stats = { marksPredicted: 0, marksReconciled: 0, figuresPredicted: 0, figuresReconciled: 0, rollbacks: 0 };

  predictMark(key: string, kind: string, element: string | undefined, orderId: string, now = Date.now()): void {
    this.markMap.set(key, { key, kind, element, orderId, at: now });
    this.stats.marksPredicted++;
    this.version++;
  }

  /** Clear-mark prediction: the tapped columns' rings lift
   *  at once (kind "clear" draws nothing; reconcile drops
   *  it when the served mark is gone). */
  predictClear(key: string, orderId: string, now = Date.now()): void {
    this.markMap.set(key, { key, kind: "clear", orderId, at: now });
    this.stats.marksPredicted++;
    this.version++;
  }

  marks(now = Date.now()): PredictedMark[] {
    this.lapse(now);
    return [...this.markMap.values()];
  }

  /** The server has spoken for these columns: where the
   *  served mark matches the prediction, the prediction
   *  retires (the served ring draws it now); where the
   *  server stands a different mark, the server wins at
   *  once. Unspoken columns keep their prediction until
   *  their own result or the lapse. */
  reconcileMarks(served: { key: string; kind: string; element?: string }[], now = Date.now()): void {
    this.lapse(now);
    let changed = false;
    for (const s of served) {
      const p = this.markMap.get(s.key);
      if (!p) continue;
      this.markMap.delete(s.key);
      this.stats.marksReconciled++;
      changed = true;
    }
    if (changed) this.version++;
  }

  /** A clear prediction reconciles when the column stands
   *  unmarked in the served land. */
  reconcileCleared(keys: string[]): void {
    let changed = false;
    for (const key of keys) {
      const p = this.markMap.get(key);
      if (p?.kind === "clear") { this.markMap.delete(key); this.stats.marksReconciled++; changed = true; }
    }
    if (changed) this.version++;
  }

  predictFigure(key: string, from: { q: number; r: number }, to: { q: number; r: number },
    now = Date.now(), orderId = ""): void {
    this.figureMap.set(key, { key, fromQ: from.q, fromR: from.r, toQ: to.q, toR: to.r, at: now, orderId });
    this.stats.figuresPredicted++;
    this.version++;
  }

  /** The predicted place now, walking from tap-place to
   *  tapped ground; null when no prediction stands. */
  figureAt(key: string, now = Date.now()): { q: number; r: number } | null {
    this.lapse(now);
    const p = this.figureMap.get(key);
    if (!p) return null;
    const dist = Math.hypot(p.toQ - p.fromQ, p.toR - p.fromR);
    if (dist < 0.001) return { q: p.toQ, r: p.toR };
    const walked = Math.min(dist, PREDICTED_FIGURE_PACE * ((now - p.at) / 1000));
    const k = walked / dist;
    return { q: p.fromQ + (p.toQ - p.fromQ) * k, r: p.fromR + (p.toR - p.fromR) * k };
  }

  hasFigure(key: string): boolean { return this.figureMap.has(key); }

  /** The stream has caught the figure: once the streamed
   *  place stands within a stride of the predicted place
   *  (or past it toward the goal), the stream is the
   *  authority again and the prediction retires. */
  reconcileFigure(key: string, streamed: { q: number; r: number }, now = Date.now()): boolean {
    const p = this.figureMap.get(key);
    if (!p) return false;
    const predicted = this.figureAt(key, now);
    if (!predicted) return false;
    const gap = Math.hypot(streamed.q - predicted.q, streamed.r - predicted.r);
    const streamedLeft = Math.hypot(p.toQ - streamed.q, p.toR - streamed.r);
    const predictedLeft = Math.hypot(p.toQ - predicted.q, p.toR - predicted.r);
    if (gap <= 0.35 || streamedLeft <= predictedLeft - 0.05) {
      this.figureMap.delete(key);
      this.stats.figuresReconciled++;
      this.version++;
      return true;
    }
    return false;
  }

  /** The land refused (or the giving never landed): every
   *  prediction that order painted comes down whole. */
  rollbackOrder(orderId: string): void {
    let changed = false;
    for (const [key, m] of this.markMap)
      if (m.orderId === orderId) { this.markMap.delete(key); changed = true; }
    for (const [key, f] of this.figureMap)
      if (f.orderId === orderId && orderId) { this.figureMap.delete(key); changed = true; }
    if (changed) { this.stats.rollbacks++; this.version++; }
  }

  rollbackFigure(key: string): void {
    if (this.figureMap.delete(key)) { this.stats.rollbacks++; this.version++; }
  }

  /** The order landed: marks stay painted until the served
   *  land reconciles them (no blink between prediction and
   *  snapshot); figures keep walking until the stream
   *  catches them. Confirmation only stops the lapse from
   *  treating them as unspoken — the reconcile roads and
   *  the lapse still bound their life. */
  confirmOrder(orderId: string, now = Date.now()): void {
    for (const m of this.markMap.values()) if (m.orderId === orderId) m.at = now;
    for (const f of this.figureMap.values()) if (f.orderId === orderId) f.at = Math.min(f.at, now);
  }

  private lapse(now: number): void {
    let changed = false;
    for (const [key, m] of this.markMap)
      if (now - m.at > PREDICTION_LAPSE_MS) { this.markMap.delete(key); changed = true; }
    for (const [key, f] of this.figureMap)
      if (now - f.at > PREDICTION_LAPSE_MS) { this.figureMap.delete(key); changed = true; }
    if (changed) this.version++;
  }
}

/** The one registry the seat paints from (api.ts predicts,
 *  VoxelLand3D draws marks, MovementBuffers walks figures). */
export const orderPrediction = new OrderPrediction();
