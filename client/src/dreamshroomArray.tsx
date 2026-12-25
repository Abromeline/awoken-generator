/* Dreamshroom array — Nigel, 2026-12-25: replace the 2D
   dreamshrooms with an array of the Blender dreamshroom
   (your_files/dreamshroom-blender/dreamshroom.py, from his
   dream-shroom art). One law every face: wide tilted conical
   cap, pointed rim, white core to cyan/blue rim, exactly ONE
   stem per mushroom meeting the CENTRE of the cap underside,
   stem height varies per mushroom and grows over time ONE AT
   A TIME (Nigel, 2026-12-25), cap and stem radii grow in
   proportion to stem height, stem CURVED with a BULB at its
   bottom, top still meeting the cap underside centre.
   Bioluminescent cyan GILLS under every cap, ambient-occlusion
   shading (dark under cap / at bulb / ground contact), textured
   cap+stem, layered cyan light, taller stem variation
   (Nigel, 2026-12-25). */
export interface DreamshroomSpec {
  dx: number; dy: number; heightFactor: number; yaw: number; lean: number;
  stemHeight: number; capRadius: number; capHeight: number;
  stemNeck: number; stemBase: number;
  order: number; localGrowth: number; curve: number; curveDir: number; bulbRadius: number; gillGlow: number;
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
/** Stem centreline offset at f (0 cap centre -> 1 bulb base):
 *  zero at the cap, bowing out through the middle, settling
 *  over the bulb. Radius: slim neck/middle, BULB near bottom. */
export function dreamshroomStemOffset(s: DreamshroomSpec, f: number): number {
  return s.curve * Math.sin(Math.min(1, f) * Math.PI * 0.82);
}
export function dreamshroomStemRadius(s: DreamshroomSpec, f: number): number {
  const bulb = s.bulbRadius * Math.exp(-Math.pow((f - 0.87) / 0.14, 2));
  const taper = f > 0.96 ? Math.max(0.25, 1 - (f - 0.96) * 14) : 1;
  return (s.stemNeck + (s.stemBase - s.stemNeck) * Math.pow(f, 1.7) + bulb) * taper;
}
/** Array of mushrooms: one tall heart, ring of varied heights.
 *  growth 0..1 grows them ONE AT A TIME in order (heart first,
 *  then round the ring): each finishes before the next starts.
 *  Cap/radii/curve/bulb all proportional to current stem. */
export function dreamshroomArray(seed: number, growth: number, baseHeight = 1): DreamshroomSpec[] {
  const g = Math.max(0, Math.min(1, growth));
  const out: DreamshroomSpec[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ring = i === 0 ? 0 : 0.34 + hash(seed, i * 3) * 0.3;
    const a = i === 0 ? 0 : (i - 1) / (n - 1) * Math.PI * 2 + hash(seed, i) * 0.7;
    const heightFactor = i === 0 ? 1.5 : 0.38 + Math.pow(hash(seed, i * 7), 1.35) * 1.08; // taller variation
    const local = Math.max(0, Math.min(1, g * n - i));
    const eased = local * local * (3 - 2 * local);
    const stemHeight = baseHeight * heightFactor * (0.03 + 0.97 * eased);
    const capRadius = baseHeight * Math.pow(heightFactor, 0.6) * 0.62 * (0.03 + 0.97 * eased); // cap grows with stem, tall stems not giant-capped
    out.push({
      dx: Math.cos(a) * ring, dy: Math.sin(a) * ring, heightFactor,
      yaw: hash(seed, i * 11) * Math.PI * 2, lean: (hash(seed, i * 13) - 0.5) * 0.14,
      stemHeight, capRadius, capHeight: capRadius * 0.62,
      stemNeck: capRadius * 0.07, stemBase: capRadius * 0.13,
      order: i, localGrowth: local,
      curve: stemHeight * (0.13 + hash(seed, i * 17) * 0.11),
      curveDir: hash(seed, i * 19) * Math.PI * 2,
      bulbRadius: capRadius * 0.10, gillGlow: 0.65 + hash(seed, i * 23) * 0.35,
    });
  }
  return out;
}
export function dreamshroomGrowth(building: any, now = Date.now()): number {
  if (!building || building.status === "building") return 0;
  const readyAt = building.readyAt ? new Date(building.readyAt).getTime() : now;
  const last = building.lastHarvestAt ? new Date(building.lastHarvestAt).getTime() : readyAt;
  const growMs = (building.growHours ?? 4) * 3600000;
  return Math.max(0, Math.min(1, (now - last) / growMs));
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
        <radialGradient id={`${gid}-gill`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#eaffff" /><stop offset="45%" stopColor="#54f2ff" />
          <stop offset="100%" stopColor="#0077b6" />
        </radialGradient>
        <linearGradient id={`${gid}-stem`} x1="0" x2="1">
          <stop offset="0%" stopColor="#7fc9d8" /><stop offset="42%" stopColor="#eaffff" />
          <stop offset="100%" stopColor="#5fa8bd" />
        </linearGradient>
        <filter id={`${gid}-glow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation={Math.max(1.5, size * 0.05)} />
        </filter>
      </defs>
      {specs.map((s, i) => {
        const capCx = s.dx * size, by = s.dy * size * 0.42;
        const topY = by - s.stemHeight;
        const bx = capCx + Math.cos(s.curveDir) * dreamshroomStemOffset(s, 1);
        // profile silhouette: left drooping rim -> crown -> pointed right rim -> underside centre
        const left = DREAMSHROOM_PROFILE.slice(3).map(([r, h]) =>
          `${(capCx - r * s.capRadius).toFixed(2)},${(topY - h * s.capHeight * 2.4 + (1 - r) * 0).toFixed(2)}`).join(" ");
        const right = DREAMSHROOM_PROFILE.slice(3).reverse().map(([r, h]) =>
          `${(capCx + r * s.capRadius * 1.16).toFixed(2)},${(topY - h * s.capHeight * 2.4).toFixed(2)}`).join(" ");
        return (
          <g key={i} data-stem-height={s.stemHeight.toFixed(3)} data-cap-radius={s.capRadius.toFixed(3)} data-order={s.order} data-local-growth={s.localGrowth.toFixed(3)} data-bulb={s.bulbRadius.toFixed(3)} data-gill-glow={s.gillGlow.toFixed(3)}>
            <ellipse cx={bx} cy={by + size * 0.012} rx={s.bulbRadius * 2.1} ry={Math.max(1, s.bulbRadius * 0.55)} fill="#02141c" opacity={0.42} />
            <ellipse cx={capCx} cy={topY + s.capHeight * 0.35} rx={s.capRadius * 1.25} ry={s.capRadius * 0.62} fill="#19d8f2" opacity={0.20 * s.gillGlow} filter={`url(#${gid}-glow)`} />
            <ellipse cx={capCx} cy={by - s.stemHeight * 0.25} rx={s.capRadius * 1.7} ry={s.stemHeight * 0.42} fill="#0e9fc4" opacity={0.10 * s.gillGlow} filter={`url(#${gid}-glow)`} />
            <path d={(() => { const L: string[] = [], R: string[] = [];
                for (let k = 0; k <= 12; k++) { const f = k / 12;
                  const cx = capCx + Math.cos(s.curveDir) * dreamshroomStemOffset(s, f);
                  const cy = topY + f * s.stemHeight, r = dreamshroomStemRadius(s, f);
                  L.push(`${k ? "L" : "M"} ${(cx - r).toFixed(2)} ${cy.toFixed(2)}`);
                  R.unshift(`L ${(cx + r).toFixed(2)} ${cy.toFixed(2)}`); }
                return `${L.join(" ")} ${R.join(" ")} Z`; })()}
              fill={`url(#${gid}-stem)`} opacity={0.96} />
            <g className="dreamshroom-gills" opacity={0.95}>
              <ellipse cx={capCx} cy={topY + s.capHeight * 0.16} rx={s.capRadius * 0.98} ry={s.capRadius * 0.30} fill={`url(#${gid}-gill)`} />
              {Array.from({ length: 17 }, (_, k) => { const a = Math.PI * (0.06 + 0.88 * k / 16);
                return <line key={k} x1={capCx} y1={topY + s.capHeight * 0.16}
                  x2={capCx + Math.cos(a) * s.capRadius * 0.96} y2={topY + s.capHeight * 0.16 + Math.sin(a) * s.capRadius * 0.29}
                  stroke={k % 2 ? "#bffcff" : "#0096c7"} strokeWidth={Math.max(0.35, size * 0.006)} opacity={0.85} />; })}
            </g>
            <polygon points={`${left} ${right} ${capCx},${topY + s.capHeight * 0.12}`}
              fill={`url(#${gid})`} stroke="#9beaff" strokeWidth={Math.max(0.4, size * 0.008)} />
            {Array.from({ length: 9 }, (_, k) => { const a = (k * 2.399 + s.yaw) % (Math.PI * 2), rr = s.capRadius * (0.25 + (k % 4) * 0.18);
              return <circle key={k} cx={capCx + Math.cos(a) * rr} cy={topY - s.capHeight * (0.55 + (k % 3) * 0.35)} r={Math.max(0.4, s.capRadius * 0.035)} fill="#ffffff" opacity={0.35} />; })}
          </g>
        );
      })}
    </g>
  );
}

/** Menu/panel thumb: the 3D array's own projection, full-grown.
 *  No 2D shroom sprite anywhere (Nigel, 2026-12-25). */
export function DreamshroomThumb({ seed = 7, growth = 1, className }: { seed?: number; growth?: number; className?: string }) {
  return (
    <svg viewBox="-52 -118 104 126" className={className} role="img" aria-label="Dream Shroom" data-dreamshroom-thumb="1">
      <DreamshroomArraySvg seed={seed} growth={growth} size={62} />
    </svg>
  );
}
