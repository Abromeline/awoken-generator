/* THE BEACON SHADOW (Nigel, 2026-12-24): "the darkness
   should be thickest at the edge of the screen and only
   fade at the border of the purified land. it is the
   shadow that the beacon light fights back."
   One law, every face: inside the purified land's border
   the light holds and the darkness is nothing; past that
   border it thickens steadily outward — over cursed
   ground, over empty space, over the sky itself — until
   the screen's edge, where it is thickest. Never complete
   black: the background is significantly darkened, not
   erased (his earlier word the same day). The clear zone
   is measured from the purified tiles themselves as they
   stand on screen, never a fixed vignette — purify more
   land and the light's clearing grows with it; zoom into
   purified ground and the shadow leaves the screen. */
export const BEACON_SHADOW_MAX = 0.86; // thickest, at the screen edge — not black
// Stops in units of the purified border's own radius:
// clear to the border (1), then thickening outward.
export const BEACON_SHADOW_STOPS: readonly (readonly [number, number])[] = [
  [0, 0], [1, 0], [1.35, 0.22], [1.9, 0.5], [2.8, 0.74], [4, BEACON_SHADOW_MAX],
] as const;
const SHADOW_RGB = "3,5,12";

export interface ShadowBounds { cx: number; cy: number; rx: number; ry: number; count: number }

/** The purified border as an ellipse on screen: centre and
 *  radii of the purified tiles' own extent, grown by one
 *  tile's margin so the fade begins at the border itself,
 *  not at the last purified centre. */
export function purifiedShadowBounds(
  points: readonly { x: number; y: number }[],
  marginX: number, marginY: number,
): ShadowBounds | null {
  if (!points.length) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  return {
    cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
    rx: Math.max(1, (maxX - minX) / 2 + marginX),
    ry: Math.max(1, (maxY - minY) / 2 + marginY),
    count: points.length,
  };
}

/** CSS form for the 3D seat's screen overlay. Percentages
 *  of the host: centre, and the purified radii. */
export function beaconShadowCss(cxPct: number, cyPct: number, rxPct: number, ryPct: number): string {
  const stops = BEACON_SHADOW_STOPS
    .map(([at, alpha]) => `rgba(${SHADOW_RGB},${alpha}) ${(at / 4) * 100}%`).join(", ");
  return `radial-gradient(ellipse ${Math.max(1, rxPct * 4)}% ${Math.max(1, ryPct * 4)}% at ${cxPct}% ${cyPct}%, ${stops})`;
}

/** SVG form for the flat face and the Table: the same law
 *  in the stage's own coordinates. The rect covers the
 *  whole stage; the gradient's clear ellipse is the
 *  purified border, thickening to the stage's edges. */
export function BeaconShadowSvg(props: {
  id: string; bounds: ShadowBounds;
  x: number; y: number; width: number; height: number;
}) {
  const { id, bounds: b } = props;
  return (
    <g data-beacon-shadow={b.count} data-shadow-max={BEACON_SHADOW_MAX}
      data-shadow-clear-rx={Math.round(b.rx)} data-shadow-clear-ry={Math.round(b.ry)}
      pointerEvents="none">
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse"
          cx={0} cy={0} r={4}
          gradientTransform={`translate(${b.cx} ${b.cy}) scale(${b.rx} ${b.ry})`}>
          {BEACON_SHADOW_STOPS.map(([at, alpha]) => (
            <stop key={at} offset={at / 4} stopColor={`rgb(${SHADOW_RGB})`} stopOpacity={alpha} />
          ))}
        </radialGradient>
      </defs>
      <rect x={props.x} y={props.y} width={props.width} height={props.height}
        fill={`url(#${id})`} />
    </g>
  );
}
