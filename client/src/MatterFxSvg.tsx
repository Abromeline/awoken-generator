/** MATTER EFFECTS on the flat faces (Nigel, 2026-12-21):
 *  the same particle reckoning the 3D face draws instanced
 *  (matterFx.ts), drawn here as SVG hex shards — one game,
 *  one effects system, every face. Deterministic from the
 *  event seed and the face's own clock: no extra rAF, no
 *  state. `unit` is the face's land-unit scale for shard
 *  travel; y is screen-down, so height reads as -y. */
import { FX_BURST, FX_DISSOLVE, FX_METEOR, burstSpecs, dissolveSpecs, fxAt, orbitShardAt, ringAt } from "./matterFx";

function hexPoints(r: number, rot: number): string {
  const pts: string[] = [];
  for (let k = 0; k < 6; k++) {
    const th = rot + (Math.PI / 180) * (30 + 60 * k);
    pts.push(`${(Math.cos(th) * r).toFixed(1)},${(Math.sin(th) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Ember bits around a projectile core in flight (Nigel:
 *  small glowing bits like embers, not hex shards). Web
 *  trails pale strands, stone heavy chunks, fire/dark
 *  glowing embers. */
export function OrbitShards({ tSec, radius, color, size, count = 3, kind }: { tSec: number; radius: number; color: string; size: number; count?: number; kind?: string }) {
  const n = Math.min(12, Math.max(0, Math.round(count)));
  if (!n) return null;
  return (
    <g pointerEvents="none" data-fx-orbit={n} data-fx-kind={kind ?? ""}>
      {kind === "web" && Array.from({ length: n }, (_, i) => {
        const o = orbitShardAt(i, tSec, radius, n);
        return <line key={`s${i}`} x1={0} y1={0} x2={(-radius * (1.6 + (i % 3) * 0.5)).toFixed(1)}
          y2={(o.y - o.z).toFixed(1)} stroke={color} strokeWidth={1.6} opacity={0.55} />;
      })}
      {Array.from({ length: n }, (_, i) => {
        const o = orbitShardAt(i, tSec, radius, n);
        const x = o.x.toFixed(1), y = (o.y - o.z).toFixed(1);
        if (kind === "stone") return (
          <polygon key={i} points={hexPoints(size * 1.5, o.rot)} fill={color} opacity={0.95}
            transform={`translate(${x} ${y})`} />);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r={size * 0.85} fill={color} opacity={0.28} />
            <circle r={size * 0.42} fill={color} opacity={0.95} />
          </g>);
      })}
    </g>
  );
}

/** Impact burst + ground ring, and the death dissolve when
 *  the blow felled its mark. `elapsedMs` counts from impact. */
export function ImpactFx({ seed, elapsedMs, color, unit, felled, meteor, burst }: {
  seed: number; elapsedMs: number; color: string; unit: number; felled?: boolean; meteor?: boolean; burst?: number;
}) {
  const t = elapsedMs / 1000;
  if (t < 0 || t > 1.9) return null;
  const count = burst == null ? (meteor ? FX_METEOR : FX_BURST) : Math.min(60, Math.max(0, Math.round(burst)));
  const specs = burstSpecs(seed, count, meteor ? 1.7 : 1);
  const ring = ringAt(t, unit * (meteor ? 2.6 : 1.3), meteor ? 0.8 : 0.55);
  return (
    <g pointerEvents="none" data-fx-impact={count}>
      {ring.alpha > 0.02 && (
        <ellipse cx={0} cy={unit * 0.32} rx={ring.r} ry={ring.r * 0.42} fill="none"
          stroke={color} strokeWidth={Math.max(1.5, unit * 0.09)} opacity={ring.alpha} />
      )}
      {specs.map((spec, i) => {
        if (t > spec.life) return null;
        const at = fxAt(spec, t, unit, -unit * 0.32);
        return (
          <g key={i} transform={`translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`}>
            <circle r={unit * 0.15 * spec.size} fill={color} opacity={at.alpha * 0.3} />
            <circle r={unit * 0.07 * spec.size} fill={color} opacity={at.alpha * 0.95} />
          </g>
        );
      })}
      {felled && dissolveSpecs(seed).map((spec, i) => {
        if (t > spec.life) return null;
        const at = fxAt(spec, t, unit * 0.85, -unit * 0.32);
        return (
          <g key={`d${i}`} transform={`translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`}>
            <circle r={unit * 0.14 * spec.size} fill={color} opacity={at.alpha * 0.3} />
            <circle r={unit * 0.065 * spec.size} fill={color} opacity={at.alpha * 0.9} />
          </g>
        );
      })}
    </g>
  );
}
