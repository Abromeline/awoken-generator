// LAW: No Awoken on the field shall bear a background or aura.
// This is the ONLY component for rendering Awoken on tiles.
// It stacks body → arms → head. Background and aura are NEVER included.
// (Auras are old uploads with baked-in grey backgrounds; they belong on cards only.)

import { useMemo } from "react";
import type { Awakened } from "./api";

interface Props {
  awoken: Awakened;
  assets: { sourceId: string; name: string; imageUrl: string; category: string }[];
  x: number;
  y: number;
  width: number;
  height: number;
  showFieldBornMarker?: boolean;
}

export default function FieldAwoken({ awoken, assets, x, y, width, height, showFieldBornMarker = true }: Props) {
  const assetMap = useMemo(() => {
    const m = new Map<string, string>();
    assets.forEach(a => {
      m.set(a.sourceId, a.imageUrl);
      // Legacy compositions name their piece by bare asset id;
      // parseLayers resolves those for reading, and the field must
      // resolve them too — a bare-id body or arms missed this lookup
      // and silently never drew (Nigel, 2026-10-18: an Awoken stood
      // on the main page with no body and no arms).
      const bare = /^db:(\d+)$/.exec(a.sourceId);
      if (bare?.[1] && !m.has(bare[1])) m.set(bare[1], a.imageUrl);
    });
    return m;
  }, [assets]);
  const assetCatMap = useMemo(() => {
    const m = new Map<string, string>();
    assets.forEach(a => {
      m.set(a.sourceId, (a.category || "").toLowerCase().trim());
      const bare = /^db:(\d+)$/.exec(a.sourceId);
      if (bare?.[1] && !m.has(bare[1])) m.set(bare[1], (a.category || "").toLowerCase().trim());
    });
    return m;
  }, [assets]);

  // LAW: filter out background AND aura. Always. No exceptions.
  // Backgrounds and auras are locked to card art ONLY. Never on the field.
  const layers = awoken.layers
    .filter(l => {
      const cat = (l.category || "").toLowerCase().trim();
      // Block background and aura by category
      if (cat === "background" || cat === "aura") return false;
      if (cat.includes("background") || cat.includes("aura")) return false;
      return true;
    })
    .sort((a, b) => {
      const order = ["aspect", "body", "arms", "head"];
      return order.indexOf(a.category) - order.indexOf(b.category);
    });

  return (
    <g>
      {layers.map((l) => {
        const url = assetMap.get(l.source_id);
        if (!url) return null;
        // Keyed by the piece itself, never its index: a layer
        // list that re-sorts or gains a piece must not remount
        // (and reload) every image under it (Nigel, 2026-12-18).
        return <image key={`${l.category}:${l.source_id}`} href={url} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid meet" />;
      })}
      {showFieldBornMarker && awoken.field_born === 1 && (
        <g transform={`translate(${x + width - 10}, ${y + 4})`}>
          <circle r="8" fill="#1a1a1a" stroke="#b89b5e" strokeWidth="1.5" />
          <text textAnchor="middle" dy="4" fontSize="10" fill="#b89b5e">🌳</text>
        </g>
      )}
    </g>
  );
}
