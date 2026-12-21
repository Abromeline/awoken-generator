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

/** Orbiting shards around a projectile core in flight. */
export function OrbitShards({ tSec, radius, color, size }: { tSec: number; radius: number; color: string; size: number }) {
  return (
    <g pointerEvents="none" data-fx-orbit="">
      {[0, 1, 2].map((i) => {
        const o = orbitShardAt(i, tSec, radius);
        return (
          <polygon key={i} points={hexPoints(size, o.rot)} fill={color} opacity={0.9}
            transform={`translate(${o.x.toFixed(1)} ${(o.y - o.z).toFixed(1)})`} />
        );
      })}
    </g>
  );
}

/** Impact burst + ground ring, and the death dissolve when
 *  the blow felled its mark. `elapsedMs` counts from impact. */
export function ImpactFx({ seed, elapsedMs, color, unit, felled, meteor }: {
  seed: number; elapsedMs: number; color: string; unit: number; felled?: boolean; meteor?: boolean;
}) {
  const t = elapsedMs / 1000;
  if (t < 0 || t > 1.9) return null;
  const specs = burstSpecs(seed, meteor ? FX_METEOR : FX_BURST, meteor ? 1.7 : 1);
  const ring = ringAt(t, unit * (meteor ? 2.6 : 1.3), meteor ? 0.8 : 0.55);
  return (
    <g pointerEvents="none" data-fx-impact="">
      {ring.alpha > 0.02 && (
        <ellipse cx={0} cy={unit * 0.32} rx={ring.r} ry={ring.r * 0.42} fill="none"
          stroke={color} strokeWidth={Math.max(1.5, unit * 0.09)} opacity={ring.alpha} />
      )}
      {specs.map((spec, i) => {
        if (t > spec.life) return null;
        const at = fxAt(spec, t, unit, -unit * 0.32);
        return (
          <polygon key={i} points={hexPoints(unit * 0.16 * spec.size, at.rot)} fill={color}
            opacity={at.alpha * 0.95} transform={`translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`} />
        );
      })}
      {felled && dissolveSpecs(seed).map((spec, i) => {
        if (t > spec.life) return null;
        const at = fxAt(spec, t, unit * 0.85, -unit * 0.32);
        return (
          <polygon key={`d${i}`} points={hexPoints(unit * 0.15 * spec.size, at.rot)} fill={color}
            opacity={at.alpha * 0.9} transform={`translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`} />
        );
      })}
    </g>
  );
}
