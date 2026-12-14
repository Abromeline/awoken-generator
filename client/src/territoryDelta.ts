// DELTA SYNC FOR THE TILES (smooth-running Build 3,
// Nigel 2026-12-11): the merge half of the versioned
// changed-tiles-only territory read. The server stamps
// every snapshot's tile set (tilesVersion); a reader
// that sends its stamp back receives only the tiles
// whose served record changed, the ids that left the
// land, and — when membership or order moved — the
// full tile order. Merging that answer onto the exact
// base it was computed from yields the full snapshot's
// tiles, tile for tile, in the same order.
//
// Unchanged tiles keep their very objects, and when
// nothing at all changed the held array itself is
// returned, so the voxel seat's signatures and marker
// cache see the same land and do no work for a read
// that moved nothing.
//
// Returns null when the delta cannot account for the
// land it names (a tile in the order that neither the
// delta nor the base holds): the caller then asks for
// the whole land rather than drawing one with a hole.
import type { TerritoryTile } from "./api";

export interface TilesDelta {
  tiles: TerritoryTile[];
  removedTileIds?: number[];
  tileOrder?: number[];
}

export function mergeTilesDelta(base: TerritoryTile[], delta: TilesDelta): TerritoryTile[] | null {
  const removed = new Set(delta.removedTileIds ?? []);
  const changedById = new Map(delta.tiles.map((tile) => [tile.id, tile]));
  if (delta.tileOrder) {
    const heldById = new Map(base.map((tile) => [tile.id, tile]));
    const merged: TerritoryTile[] = [];
    for (const id of delta.tileOrder) {
      const tile = changedById.get(id) ?? heldById.get(id);
      if (!tile || removed.has(id)) return null;
      merged.push(tile);
    }
    return merged;
  }
  if (changedById.size === 0 && removed.size === 0) return base;
  const merged = base
    .filter((tile) => !removed.has(tile.id))
    .map((tile) => changedById.get(tile.id) ?? tile);
  const heldIds = new Set(base.map((tile) => tile.id));
  for (const tile of delta.tiles) if (!heldIds.has(tile.id)) merged.push(tile);
  return merged;
}
