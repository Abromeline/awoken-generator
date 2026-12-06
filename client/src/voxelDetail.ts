// AWOKIN v0.8 3D — THE DETAIL DISTANCE (Nigel, 2026-12-06).
// A Tender in the 3D mode can adjust the graphics setting
// that moves the boundary where the land's fine grain gives
// way to the coarse tiers — and at the setting's top the
// tiers stand down entirely: full detail at every distance,
// for machines that can carry it. The choice applies live,
// in the session, with no reload, and it persists for the
// Tender on this device (a localStorage record under the
// Tender's own name), so it is not re-asked every visit.
//
// The three stops:
//   near — Push 115's own boundary (fine grain within 55
//          world units of the camera's eye-point);
//   far  — the re-deal this build ships as the default: with
//          the cursed tiles gone from the 3D view, the clean
//          island is a small fraction of the old column
//          count, so the fine grain honestly carries to 210
//          units — the whole island wears it at the seat's
//          default distance (~187 on a full-size land);
//   full — no boundary at all. Every chunk deals the fine
//          grain, however far it stands.

export type DetailLevel = "near" | "far" | "full";

export const DETAIL_LEVELS: { id: DetailLevel; label: string; dist: number }[] = [
  { id: "near", label: "Near", dist: 55 },
  { id: "far", label: "Far", dist: 210 },
  { id: "full", label: "Full", dist: Number.POSITIVE_INFINITY },
];

export const DEFAULT_DETAIL_LEVEL: DetailLevel = "far";

let owner = "";
let current: DetailLevel | null = null;
const listeners = new Set<(level: DetailLevel) => void>();

function storageKey(): string {
  return `awokin.v08.detail${owner ? `.${owner}` : ""}`;
}

function isLevel(v: string | null): v is DetailLevel {
  return v === "near" || v === "far" || v === "full";
}

/** The seat names its Tender here, so the saved choice is
 *  that Tender's own; a change of owner re-reads the record
 *  and tells the land, live. */
export function setDetailOwner(name: string | null): void {
  const next = (name ?? "").trim();
  if (next === owner) return;
  owner = next;
  current = null;
  const level = getDetailLevel();
  for (const fn of listeners) fn(level);
}

export function getDetailLevel(): DetailLevel {
  if (current) return current;
  try {
    const v = window.localStorage.getItem(storageKey());
    if (isLevel(v)) return (current = v);
  } catch { /* storage closed — the default stands */ }
  return (current = DEFAULT_DETAIL_LEVEL);
}

/** The detail distance in world units for a level (Full is
 *  unbounded: the tiers stand down). */
export function detailDistance(level: DetailLevel = getDetailLevel()): number {
  return DETAIL_LEVELS.find((d) => d.id === level)?.dist ?? DETAIL_LEVELS[1].dist;
}

/** Set the choice: saved for the Tender, and the land is
 *  told at once — the tiers re-deal in the living session,
 *  no reload anywhere in the road. */
export function setDetailLevel(level: DetailLevel): void {
  current = level;
  try { window.localStorage.setItem(storageKey(), level); } catch { /* the session still carries it */ }
  for (const fn of listeners) fn(level);
}

export function onDetailChange(fn: (level: DetailLevel) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
