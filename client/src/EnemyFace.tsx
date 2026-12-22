/**
 * The Fray's animated face (Nigel's "Fray 1" walking cycle, 2026-10-22).
 *
 * Two renderers, two rules (the Token Strip, Nigel 2026-10-23:
 * "I have never seen the true face of the Fray since I added
 * the animated one anywhere. Is that going to come in now?"):
 *
 *  - HTML surfaces (FrayFaceImg — the battleground, the
 *    tutorial's parade): the workshop's upload-wins law stands
 *    as for every enemy — a live upload is the face and stands
 *    still; while the bundled face is live, the Fray walks.
 *  - The homeland map (FrayFaceSvgImage): the walking cycle IS
 *    the Fray's standing face, always — a resolver rule for
 *    the Fray alone, because its bundled face is an animation
 *    its author uploaded FOR that purpose, and a still upload
 *    standing in its place is exactly the stuck face Nigel
 *    named. His live Fray upload is NOT erased: it still
 *    rules the Fray on the HTML surfaces above and in the
 *    workshop's Enemies section; it simply no longer stands
 *    where the walk should be on his own map.
 */
import { useEffect, useState, type ImgHTMLAttributes } from "react";
import type { EnemyArtMap } from "./api";
import { FRAY_WALK_FRAMES, FRAY_WALK_FRAME_MS, enemyImgFor, frayWalkFrameAt } from "./enemyArt";

let preloaded = false;
/** Warm the browser's cache with the whole cycle once, so the first
 *  loop doesn't flicker through empty frames. */
function preloadFrayWalk() {
  if (preloaded || typeof window === "undefined") return;
  preloaded = true;
  for (const src of FRAY_WALK_FRAMES) {
    const im = new Image();
    im.src = src;
  }
}

/** A small heartbeat that re-renders only its owner at the cycle's
 *  cadence. `animate` is true exactly while the bundled face is the
 *  live one — a live upload stands still, so no heartbeat runs. */
function useFrayWalkTick(animate: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!animate) return;
    preloadFrayWalk();
    const t = window.setInterval(() => setTick(x => x + 1), FRAY_WALK_FRAME_MS);
    return () => window.clearInterval(t);
  }, [animate]);
}

/** The Fray's face for HTML surfaces (the battleground, the tutorial's
 *  enemy parade): an <img> that walks. All ordinary img props — class,
 *  style, alt — pass through untouched. */
export function FrayFaceImg({ art, ...props }: { art?: EnemyArtMap | null } & ImgHTMLAttributes<HTMLImageElement>) {
  const liveUrl = art?.fray?.url ?? null;
  useFrayWalkTick(!liveUrl);
  return <img src={liveUrl ?? FRAY_WALK_FRAMES[frayWalkFrameAt(Date.now())]} {...props} />;
}

/** The Fray's face for SVG surfaces (the homeland map): an <image>
 *  that walks, with its own heartbeat — a wanderer stands on the map
 *  even while the map's own clock sleeps, and its face stays alive.
 *  The homeland rule (above): the cycle is the standing face here,
 *  whatever the workshop holds — the `art` prop is accepted so
 *  callers keep one shape, and deliberately not consulted. */
export function FrayFaceSvgImage({ art: _art, x, y, width, height, opacity }: {
  art?: EnemyArtMap | null;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
}) {
  useFrayWalkTick(true);
  return (
    <image href={FRAY_WALK_FRAMES[frayWalkFrameAt(Date.now())]} x={x} y={y} width={width} height={height}
      preserveAspectRatio="xMidYMax meet" opacity={opacity} />
  );
}

/** Dougie on the flat face: his body is the 3D manta rig, so
 *  here he wears a dark manta silhouette whose wings wave on
 *  its own heartbeat (before this he fell through to an empty
 *  image — no face, no wave, Nigel 2026-12-22). Drawn at half
 *  his former span, matching the halved 3D rig. */
function DougieFaceSvgImage({ x, y, width, height, opacity }: {
  x: number; y: number; width: number; height: number; opacity?: number;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick(v => v + 1), 100);
    return () => window.clearInterval(t);
  }, []);
  const cx = x + width / 2, cy = y + height * 0.42;
  const span = width * 0.5, wave = Math.sin(Date.now() / 900) * height * 0.16;
  const bob = Math.sin(Date.now() / 900 + 0.6) * height * 0.03;
  return (
    <g opacity={opacity} pointerEvents="none">
      <ellipse cx={cx} cy={y + height * 0.92} rx={span * 0.8} ry={height * 0.07} fill="rgba(0,0,0,0.45)" />
      <path d={`M ${cx - span} ${cy + bob + wave}
        Q ${cx - span * 0.45} ${cy + bob - height * 0.20} ${cx} ${cy + bob - height * 0.10}
        Q ${cx + span * 0.45} ${cy + bob - height * 0.20} ${cx + span} ${cy + bob + wave}
        Q ${cx + span * 0.4} ${cy + bob + height * 0.16} ${cx + width * 0.03} ${cy + bob + height * 0.14}
        L ${cx} ${cy + bob + height * 0.42} L ${cx - width * 0.03} ${cy + bob + height * 0.14}
        Q ${cx - span * 0.4} ${cy + bob + height * 0.16} ${cx - span} ${cy + bob + wave} Z`}
        fill="rgba(4,14,20,0.94)" stroke="#9fe8ff" strokeOpacity={0.4} strokeWidth={Math.max(0.6, width * 0.012)} />
      <circle cx={cx - width * 0.05} cy={cy + bob - height * 0.04} r={Math.max(1, width * 0.02)} fill="#9fe8ff" />
      <circle cx={cx + width * 0.05} cy={cy + bob - height * 0.04} r={Math.max(1, width * 0.02)} fill="#9fe8ff" />
    </g>
  );
}

/** An enemy's face for SVG surfaces (the homeland map) —
 *  the one kind-true binding (Bind Them All, Nigel's tap
 *  2026-10-24 23:40). The Fray walks: its cycle is its
 *  standing face on this map, by the Token Strip law above.
 *  Every other kind stands in its OWN face, resolved by
 *  enemyImgFor — the same resolver the Table and the
 *  Battleground read: Nigel's live workshop upload when one
 *  is live, else the bundled still (the Hollow, the
 *  Unraveler, the Tangle — stills, drawn true; no motion
 *  is faked for them). Before this binding the map asked
 *  only for the Fray's face and wore it on every wanderer,
 *  whatever its kind. */
export function EnemyFaceSvgImage({ kind, art, x, y, width, height, opacity }: {
  kind: string;
  art?: EnemyArtMap | null;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
}) {
  if (kind === "fray") {
    return <FrayFaceSvgImage art={art} x={x} y={y} width={width} height={height} opacity={opacity} />;
  }
  if (kind === "dougie") return <DougieFaceSvgImage x={x} y={y} width={width} height={height} opacity={opacity} />;
  // THE CURSED SPECIES ON THE 2D FACE (3D enemies only,
  // Nigel 2026-12-16): walker/mauler/worm/moth/ghost have no
  // 2D drawing — their bodies are the 3D rigs — so this face
  // wears an honest dark marker, not a borrowed enemy's art
  // and not an empty image: a pooled shadow body with the
  // species' eye-glow (ghost: translucent ectoplasm green,
  // as its rig). Sized by size class in the kind word.
  // PARITY GAP, flagged: the true body lives in 3D; this
  // marker is the 2D face's reading until Nigel rules art
  // for it.
  const species = kind === "ghostwalker" ? "ghost"
    : ["walker", "mauler", "worm", "moth", "fray", "creeper"].find(sp => kind === sp || kind === `${sp}_m` || kind === `${sp}_l`);
  if (species) {
    const sizeK = kind.endsWith("_l") ? 1.35 : kind.endsWith("_m") ? 1.15 : 1;
    const cx = x + width / 2, baseY = y + height * 0.92;
    const bw = width * 0.62 * sizeK, bh = height * (species === "worm" ? 0.34 : species === "moth" ? 0.72 : 0.85) * sizeK;
    const eye = species === "ghost" ? "#7dffb0" : species === "moth" ? "#e8d27a" : species === "worm" ? "#ff9a5c" : species === "creeper" ? "#ffa51f" : "#9fe8ff";
    const body = species === "ghost" ? "rgba(46,120,80,0.45)" : "rgba(10,16,22,0.92)";
    const eyes = species === "fray" ? [] : species === "moth" ? [-0.16, -0.05, 0.05, 0.16] : [-0.11, 0.11]; // true Fray has no eyes
    return (
      <g opacity={opacity} pointerEvents="none">
        <ellipse cx={cx} cy={baseY} rx={bw * 0.62} ry={height * 0.09} fill="rgba(0,0,0,0.5)" />
        <path d={`M ${cx - bw / 2} ${baseY} Q ${cx - bw / 2} ${baseY - bh} ${cx} ${baseY - bh} Q ${cx + bw / 2} ${baseY - bh} ${cx + bw / 2} ${baseY} Q ${cx} ${baseY - bh * 0.18} ${cx - bw / 2} ${baseY} Z`}
          fill={body} stroke={eye} strokeOpacity={0.35} strokeWidth={Math.max(0.6, width * 0.012)} />
        {eyes.map((o, i) => (
          <circle key={i} cx={cx + o * width} cy={baseY - bh * 0.72} r={Math.max(1, width * 0.028)} fill={eye} />
        ))}
      </g>
    );
  }
  return (
    <image href={enemyImgFor(kind, art)} x={x} y={y} width={width} height={height}
      preserveAspectRatio="xMidYMax meet" opacity={opacity} />
  );
}
