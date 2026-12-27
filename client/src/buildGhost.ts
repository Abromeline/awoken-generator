// THE BUILD GHOST (Nigel, 2026-12-26 22:18): select a piece in
// the build menu and a ghost of it becomes the cursor in the
// 3D world. Mouse wheel moves it up/down a floor, wheel+Shift
// rotates it, click places, right-click/Esc cancels. The ghost
// wears its structural colour: green high coverage, yellow
// medium, red low (placeable, but no wall stands on red);
// grey = truly unplaceable, with one short reason line.
//
// One seat, one ghost: this module is the shared hand between
// the build menu (which owns selection, quoting and placing)
// and the 3D land (which owns the camera, the ray and the
// drawing). Build mode owns its inputs only while active;
// outside it the land's ordinary law is untouched.
export type GhostColour = "green" | "yellow" | "red" | "blocked";
export interface BuildGhost {
  active: boolean;          // a piece is in hand, ghost is cursor
  menuOpen: boolean;        // build menu open (clicks name buildings/shrines/trees)
  kind: string;             // piece kind or tool (plant-tree / cut-tree / quarry-stone)
  skin: string;
  gx: number; gy: number;   // build cell under the cursor
  level: number; rot: number;
  manualRot: boolean;       // shift+wheel turned it; stop auto-facing walls
  colour: GhostColour;
  datumEighths: number;     // plane the ghost draws on (from the quote)
  reason: string;           // one short line, or ""
  costLine: string;         // e.g. "8🪨 2🪵"
  brush: { gx0: number; gy0: number; gx1: number; gy1: number } | null; // flatten brush area
  brushing: boolean;        // flatten drag in progress
}
export const buildGhost: BuildGhost = {
  active: false, menuOpen: false, kind: "", skin: "dark-gothic",
  gx: 0, gy: 0, level: 1, rot: 0, manualRot: false,
  colour: "blocked", datumEighths: 8, reason: "", costLine: "", brush: null, brushing: false,
};
type Listener = () => void;
const listeners = new Set<Listener>();
export function onBuildGhost(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function pokeBuildGhost() { for (const fn of listeners) fn(); }
/** The menu registers its hands here; the land calls them. */
export const buildHands: {
  place: (() => void) | null;
  cancel: (() => void) | null;
  worldClick: ((gx: number, gy: number) => void) | null;
  changed: (() => void) | null; // cell/level/rot moved: re-quote
} = { place: null, cancel: null, worldClick: null, changed: null };
