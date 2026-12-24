/** MATTER EFFECTS on the flat faces (Nigel, 2026-12-21):
 *  the same particle reckoning the 3D face draws instanced
 *  (matterFx.ts), drawn here as SVG hex shards — one game,
 *  one effects system, every face. Deterministic from the
 *  event seed and the face's own clock: no extra rAF, no
 *  state. `unit` is the face's land-unit scale for shard
 *  travel; y is screen-down, so height reads as -y. */
import { FX_BURST, FX_DISSOLVE, FX_METEOR, burstSpecs, dissolveSpecs, fxAt, orbitShardAt, ringAt, webNodeAt, webLinks } from "./matterFx";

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

/** THE NEW HEX BRICK (Nigel, 2026-12-21): the meteor /
 *  brick core is the hex brick itself — a hex prism,
 *  corners 30°+60k (hex law), top face and side faces
 *  shaded apart — never a flat brick painting enlarged.
 *  `r` is the prism radius S/√3 in face units; the top
 *  face is squashed by the flat faces' iso measure. */
export function HexBrick({ r, color, tumble = 0, opacity = 1 }: { r: number; color: string; tumble?: number; opacity?: number }) {
  const squash = 0.55, depth = r * 0.85;
  const top: [number, number][] = [], bot: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const th = (Math.PI / 180) * (30 + 60 * k) + tumble;
    const x = Math.cos(th) * r, y = Math.sin(th) * r * squash;
    top.push([x, y - depth / 2]); bot.push([x, y + depth / 2]);
  }
  const pts = (a: [number, number][]) => a.map(q => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");
  const shades = [0.55, 0.75, 0.95, 0.8, 0.6, 0.45];
  return (
    <g pointerEvents="none" data-fx-hex-brick="" opacity={opacity}>
      {[0, 1, 2, 3, 4, 5].map(k => {
        const k2 = (k + 1) % 6;
        if ((top[k][1] + top[k2][1]) / 2 <= -depth / 2) return null; // back faces hidden
        return <polygon key={k} points={pts([top[k], top[k2], bot[k2], bot[k]])} fill={color} opacity={shades[k]} stroke="rgba(0,0,0,0.35)" strokeWidth={1} />;
      })}
      <polygon points={pts(top)} fill={color} opacity={1} stroke="rgba(255,255,255,0.5)" strokeWidth={1.2} />
      <polygon points={pts(top.map(([x, y]) => [x * 0.55, y * 0.55 - depth * 0.22]))} fill="#ffffff" opacity={0.28} />
    </g>
  );
}

/** WEB IN FLIGHT (Nigel, 2026-12-21): glowing white lines
 *  connecting its particles like a web — no shard core,
 *  no meteor. Nodes are the particles; near pairs string. */
export function WebCluster({ tSec, radius, count = 9 }: { tSec: number; radius: number; count?: number }) {
  const n = Math.min(14, Math.max(5, Math.round(count)));
  const nodes = Array.from({ length: n }, (_, i) => { const o = webNodeAt(i, tSec, radius, n); return { x: o.x, y: o.y - o.z }; });
  const links = webLinks(nodes, radius * 1.15);
  return (
    <g pointerEvents="none" data-fx-web={links.length}>
      {links.map(([i, j], k) => (
        <g key={k}>
          <line x1={nodes[i].x} y1={nodes[i].y} x2={nodes[j].x} y2={nodes[j].y} stroke="#ffffff" strokeWidth={3.2} opacity={0.22} strokeLinecap="round" />
          <line x1={nodes[i].x} y1={nodes[i].y} x2={nodes[j].x} y2={nodes[j].y} stroke="#ffffff" strokeWidth={1.3} opacity={0.95} strokeLinecap="round" />
        </g>
      ))}
      {nodes.map((q, i) => (
        <g key={i} transform={`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`}>
          <circle r={4.6} fill="#ffffff" opacity={0.3} /><circle r={2} fill="#ffffff" opacity={1} />
        </g>
      ))}
    </g>
  );
}

/** Impact burst + ground ring, and the death dissolve when
 *  the blow felled its mark. `elapsedMs` counts from impact. */
export function ImpactFx({ seed, elapsedMs, color, unit, felled, meteor, burst, kind }: {
  seed: number; elapsedMs: number; color: string; unit: number; felled?: boolean; meteor?: boolean; burst?: number; kind?: string;
}) {
  const t = elapsedMs / 1000;
  if (t < 0 || t > 1.9) return null;
  const count = burst == null ? (meteor ? FX_METEOR : FX_BURST) : Math.min(60, Math.max(0, Math.round(burst)));
  const specs = burstSpecs(seed, count, meteor ? 1.7 : 1);
  const ring = ringAt(t, unit * (meteor ? 2.6 : 1.3), meteor ? 0.8 : 0.55);
  const webPts = kind === "web" ? specs.map(spec => { const at = fxAt(spec, Math.min(t, spec.life), unit, -unit * 0.32); return { x: at.x, y: -at.z }; }) : null;
  const webStrands = webPts ? webLinks(webPts, unit * 1.5) : [];
  return (
    <g pointerEvents="none" data-fx-impact={count} data-fx-web-impact={kind === "web" ? webStrands.length : undefined}>
      {webPts && webStrands.map(([i, j], k) => (
        <g key={`w${k}`}>
          <line x1={webPts[i].x} y1={webPts[i].y} x2={webPts[j].x} y2={webPts[j].y} stroke="#ffffff" strokeWidth={3} opacity={0.2} strokeLinecap="round" />
          <line x1={webPts[i].x} y1={webPts[i].y} x2={webPts[j].x} y2={webPts[j].y} stroke="#ffffff" strokeWidth={1.2} opacity={0.9} strokeLinecap="round" />
        </g>
      ))}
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

import starfallMeteorSheet from "./assets/effects/starfall-meteor-sheet.png";
export const BURST_COLOURS: Record<string, string> = { gold: "#ffd75e", ember: "#ff8a3c", violet: "#b07aff", white: "#ffffff" };
/** WORLD EVENTS on the flat faces (Nigel, 2026-12-22):
 *  starfall falls as HIS meteor artwork (the falling-star
 *  sheet, 22 frames), territory completion bursts gold
 *  embers, the glowing hex stands while a star hex
 *  purifies its territory column by column. */
export function WorldEventFx({ kind, elapsedMs, unit, burst, colour, seed }: {
  kind: string; elapsedMs: number; unit: number; burst?: number; colour?: string; seed: number;
}) {
  if (kind === "star_falls") {
    const fallMs = 1400;
    if (elapsedMs < 0 || elapsedMs > fallMs + 1900) return null;
    const t = Math.min(1, elapsedMs / fallMs);
    const frame = Math.min(21, Math.floor(t * 22));
    const w = unit * 1.1, h = w * (570 / 180);
    const y = -unit * 7 * (1 - t * t);
    return (
      <g pointerEvents="none" data-world-event="star_falls">
        {elapsedMs < fallMs && (
          <svg x={-w / 2} y={y - h} width={w} height={h} viewBox={`${frame * 180} 0 180 570`}>
            <image href={starfallMeteorSheet} width={22 * 180} height={570} />
          </svg>)}
        {elapsedMs >= fallMs && <ImpactFx seed={seed} elapsedMs={elapsedMs - fallMs} color="#b8ffb0" unit={unit} burst={34} meteor />}
      </g>);
  }
  if (kind === "water_meets_fire") {
    // Steam burst: white embers billowing up, obscuring.
    return (<g pointerEvents="none" data-world-event={kind}>
      <ImpactFx seed={seed} elapsedMs={elapsedMs} color="#ffffff" unit={unit * 1.3} burst={40} meteor />
    </g>);
  }
  if (kind === "basin_forms" || kind === "dam_breaks" || kind === "water_overflows") {
    return (<g pointerEvents="none" data-world-event={kind}>
      <ImpactFx seed={seed} elapsedMs={elapsedMs} color="#54c8ec" unit={unit} burst={30} />
    </g>);
  }
  if (kind === "burst" || kind === "tile_purified") {
    const count = Math.min(120, Math.max(1, Math.round(burst ?? 60)));
    return (
      <g pointerEvents="none" data-world-event={kind} data-burst-colour={colour ?? "gold"}>
        <ImpactFx seed={seed} elapsedMs={elapsedMs} color={BURST_COLOURS[colour ?? "gold"] ?? BURST_COLOURS.gold}
          unit={unit} burst={Math.min(60, count)} meteor={count > 40} />
      </g>);
  }
  return null;
}
/** The glowing hex a starfall leaves on cursed ground. */
export function GlowingHex({ r, tSec }: { r: number; tSec: number }) {
  const pulse = 0.65 + 0.35 * Math.sin(tSec * 2.4);
  return (
    <g pointerEvents="none" data-star-hex="">
      <polygon points={hexPoints(r, 0)} fill="#b8ffb0" opacity={0.14 * pulse} />
      <polygon points={hexPoints(r, 0)} fill="none" stroke="#d8ffd0" strokeWidth={Math.max(1.5, r * 0.05)} opacity={0.9 * pulse} />
      <polygon points={hexPoints(r * 0.72, 0)} fill="none" stroke="#8fe87a" strokeWidth={Math.max(1, r * 0.03)} opacity={0.7 * pulse} />
    </g>);
}

/** LAYERED-DEPTH RAIN (Nigel's pick, 2026-12-22, example
 *  03): far fine faint sheet, mid sheet, near long bright
 *  soft streaks, concentric ripples where drops land.
 *  Deterministic from seed + face clock; unit = tile size. */
export function LayeredRain({ tSec, unit, seed = 1, sparse = false }: { tSec: number; unit: number; seed?: number; sparse?: boolean }) {
  const sheets = sparse ? [
    { n: 14, len: 0.34, w: 0.7, alpha: 0.28, speed: 2.6, spread: 1.5 },
    { n: 10, len: 0.52, w: 1.1, alpha: 0.45, speed: 3.6, spread: 1.35 },
    { n: 6, len: 0.85, w: 2.0, alpha: 0.7, speed: 5.2, spread: 1.2 },
  ] : [
    { n: 46, len: 0.34, w: 0.7, alpha: 0.28, speed: 2.6, spread: 1.5 },
    { n: 34, len: 0.52, w: 1.1, alpha: 0.45, speed: 3.6, spread: 1.35 },
    { n: 18, len: 0.85, w: 2.0, alpha: 0.7, speed: 5.2, spread: 1.2 },
  ];
  const rnd = (k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  return (
    <g pointerEvents="none" data-layered-rain="">
      {sheets.map((sh, si) => Array.from({ length: sh.n }, (_, i) => {
        const k = si * 100 + i;
        const x0 = (rnd(k) * 2 - 1) * unit * sh.spread;
        const cycle = (tSec * sh.speed + rnd(k + 500) * 4) % 4;
        const y = -unit * 3.4 + cycle * unit * 1.05;
        const slant = unit * 0.08;
        return <line key={`${si}-${i}`} x1={x0} y1={y} x2={x0 + slant} y2={y + unit * sh.len}
          stroke="#cfe8f4" strokeWidth={sh.w} strokeLinecap="round" opacity={sh.alpha} />;
      }))}
      {Array.from({ length: 12 }, (_, i) => {
        const phase = (tSec * 1.4 + rnd(i + 900)) % 1;
        const x = (rnd(i + 950) * 2 - 1) * unit * 1.25;
        const y = unit * (0.15 + rnd(i + 980) * 0.55);
        return <ellipse key={`rip-${i}`} cx={x} cy={y} rx={unit * 0.22 * phase} ry={unit * 0.09 * phase}
          fill="none" stroke="#bfe2f2" strokeWidth={1} opacity={0.55 * (1 - phase)} />;
      })}
    </g>);
}

/** RIPPLES ON STANDING WATER (Nigel, 2026-12-22;
 *  freed 2026-12-23): expanding concentric rings on a
 *  water surface. Each ring is born at a free random
 *  point and reborn at a new random point every cycle —
 *  never locked to the column it was dealt on. Callers
 *  sample spots across the whole joined body and stand
 *  them always, rain or not. unit = on-screen radius. */
export function RainRipples({ tSec, unit, seed = 1 }: { tSec: number; unit: number; seed?: number }) {
  const rnd = (k: number) => { const x = Math.sin(seed * 269.5 + k * 183.3) * 28001.8384; return x - Math.floor(x); };
  return (
    <g pointerEvents="none" data-rain-ripples="" data-free-ripples="">
      {Array.from({ length: 3 }, (_, i) => {
        const speed = 0.7 + rnd(i + 40) * 0.6;
        const cycle = Math.floor(tSec * speed + rnd(i + 41) * 7);
        const phase = (tSec * speed + rnd(i + 41) * 7) % 1;
        const x = (rnd(i * 977 + cycle * 131 + 50) * 2 - 1) * unit * 1.5;
        const y = (rnd(i * 977 + cycle * 131 + 60) * 2 - 1) * unit * 0.85;
        return (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={unit * 0.85 * phase} ry={unit * 0.47 * phase}
              fill="none" stroke="#dff2fb" strokeWidth={Math.max(0.7, unit * 0.09)} opacity={0.75 * (1 - phase)} />
            <ellipse cx={x} cy={y} rx={unit * 0.5 * phase} ry={unit * 0.28 * phase}
              fill="none" stroke="#bfe2f2" strokeWidth={Math.max(0.5, unit * 0.06)} opacity={0.55 * (1 - phase)} />
          </g>);
      })}
    </g>);
}
