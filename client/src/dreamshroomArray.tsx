/* Dreamshroom array — Nigel, 2026-12-25: replace the 2D
   dreamshrooms with an array of the Blender dreamshroom
   (your_files/dreamshroom-blender/dreamshroom.py, from his
   dream-shroom art). One law every face: wide tilted conical
   cap, pointed rim, white core to cyan/blue rim, exactly ONE
   stem per mushroom meeting the CENTRE of the cap underside,
   stem height varies per mushroom and grows over time, cap
   and stem radii grow in proportion to stem height. */
export interface DreamshroomSpec {
  dx: number; dy: number; heightFactor: number; yaw: number; lean: number;
  stemHeight: number; capRadius: number; capHeight: number;
  stemNeck: number; stemBase: number;
}
/** Measured cap profile (radius,height) rim->crown, Blender script. */
export const DREAMSHROOM_PROFILE: [number, number][] = [
  [0.02,0],[0.35,0.015],[0.68,0.045],[0.92,0.10],[1,0.16],[0.97,0.20],
  [0.82,0.27],[0.58,0.325],[0.32,0.355],[0.10,0.365],[0,0.37],
];
function hash(seed: number, i: number) {
  let h = (seed * 2654435761 + i * 40503) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
/** Array of mushrooms: one tall heart, ring of varied heights.
 *  growth 0..1 grows every stem; cap/radii proportional. */
export function dreamshroomArray(seed: number, growth: number, baseHeight = 1): DreamshroomSpec[] {
  const g = Math.max(0, Math.min(1, growth));
  const out: DreamshroomSpec[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ring = i === 0 ? 0 : 0.34 + hash(seed, i * 3) * 0.3;
    const a = i === 0 ? 0 : (i - 1) / (n - 1) * Math.PI * 2 + hash(seed, i) * 0.7;
    const heightFactor = i === 0 ? 1.12 : 0.42 + hash(seed, i * 7) * 0.62;
    const stemHeight = baseHeight * heightFactor * (0.22 + 0.78 * g);
    const capRadius = stemHeight * 0.62;
    out.push({
      dx: Math.cos(a) * ring, dy: Math.sin(a) * ring, heightFactor,
      yaw: hash(seed, i * 11) * Math.PI * 2, lean: (hash(seed, i * 13) - 0.5) * 0.14,
      stemHeight, capRadius, capHeight: capRadius * 0.62,
      stemNeck: capRadius * 0.075, stemBase: capRadius * 0.17,
    });
  }
  return out;
}
export function dreamshroomGrowth(building: any, now = Date.now()): number {
  if (!building || building.status === "building") return 0.08;
  const readyAt = building.readyAt ? new Date(building.readyAt).getTime() : now;
  const last = building.lastHarvestAt ? new Date(building.lastHarvestAt).getTime() : readyAt;
  const growMs = (building.growHours ?? 4) * 3600000;
  return Math.max(0.08, Math.min(1, (now - last) / growMs));
}
/** Flat/Table face: same array, profile projection. Stem top
 *  lands at cap underside centre (x=0 of cap), by construction. */
export function DreamshroomArraySvg({ seed, growth, size }: { seed: number; growth: number; size: number }) {
  const specs = dreamshroomArray(seed, growth, size * 0.62)
    .slice().sort((a, b) => a.dy - b.dy);
  const gid = `dsh-${seed}`;
  return (
    <g className="dreamshroom-array" data-dreamshroom-array={specs.length} pointerEvents="none">
      <defs>
        <radialGradient id={gid} cx="50%" cy="18%" r="85%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="38%" stopColor="#d9fafd" />
          <stop offset="72%" stopColor="#54dcec" />
          <stop offset="100%" stopColor="#0a7fd4" />
        </radialGradient>
      </defs>
      {specs.map((s, i) => {
        const bx = s.dx * size, by = s.dy * size * 0.42;
        const topY = by - s.stemHeight;
        const capCx = bx + s.lean * s.stemHeight;
        // profile silhouette: left drooping rim -> crown -> pointed right rim -> underside centre
        const left = DREAMSHROOM_PROFILE.slice(3).map(([r, h]) =>
          `${(capCx - r * s.capRadius).toFixed(2)},${(topY - h * s.capHeight * 2.4 + (1 - r) * 0).toFixed(2)}`).join(" ");
        const right = DREAMSHROOM_PROFILE.slice(3).reverse().map(([r, h]) =>
          `${(capCx + r * s.capRadius * 1.16).toFixed(2)},${(topY - h * s.capHeight * 2.4).toFixed(2)}`).join(" ");
        return (
          <g key={i} data-stem-height={s.stemHeight.toFixed(3)} data-cap-radius={s.capRadius.toFixed(3)}>
            <path d={`M ${bx - s.stemBase} ${by} Q ${bx - s.stemNeck} ${by - s.stemHeight * 0.55} ${capCx - s.stemNeck} ${topY}
                      L ${capCx + s.stemNeck} ${topY} Q ${bx + s.stemNeck} ${by - s.stemHeight * 0.55} ${bx + s.stemBase} ${by} Z`}
              fill="#c9f6ff" opacity={0.92} />
            <polygon points={`${left} ${right} ${capCx},${topY + s.capHeight * 0.12}`}
              fill={`url(#${gid})`} stroke="#9beaff" strokeWidth={Math.max(0.4, size * 0.008)} />
          </g>
        );
      })}
    </g>
  );
}
