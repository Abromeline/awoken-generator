import { useState, useEffect } from "react";
import { api } from "./api";
import { DreamshroomThumb } from "./dreamshroomArray";
import { ChampionsHallThumb } from "./championsHall";
import watchtowerImg from "./assets/buildings/watchtower.png";
import attunementShrineImg from "./assets/buildings/attunement-shrine.png";
import dreamWeedImg from "./assets/buildings/dream-weed.png";
import dreamWeedHalfImg from "./assets/buildings/dream-weed-half.png";
import dreamWeedPlantedImg from "./assets/buildings/dream-weed-planted.png";
import skyBloomImg from "./assets/buildings/sky-bloom.png";
import awakeningWellImg from "./assets/buildings/awakening-well.png";
// Wheat stage overrides from UI workspace uploads (set at runtime)
const dreamWeedStageOverrides: Record<string, string> = {};
export function setDreamWeedStageOverride(stage: string, url: string) {
  dreamWeedStageOverrides[stage] = url;
}

// Enemy art resolves through ./enemyArt (server-resolved UI Workspace
// uploads/selection) — there is no per-session override registry anymore.
import treeImg from "./assets/buildings/tree.png";
import thornWallImg from "./assets/buildings/thorn-wall.png";
import bindingCircleImg from "./assets/buildings/binding-circle.png";
import hallOfChampionsImg from "./assets/buildings/hall-of-champions.png";

const BUILDING_IMGS: Record<string, string> = {
  "watchtower": watchtowerImg,
  "awakening-well": awakeningWellImg,
  "tree": treeImg,
  "thorn-wall": thornWallImg,
  "binding-circle": bindingCircleImg,
  "attunement-shrine": attunementShrineImg,
  "dream-weed": dreamWeedImg,
  "sky-bloom": skyBloomImg,
  "hall-of-champions": hallOfChampionsImg,
};

export function buildingImage(type: string): string {
  return BUILDING_IMGS[type] || "";
}

// Dream Shroom menu face is DreamshroomThumb (3D array), no 2D sprite.
export function buildingMenuImage(type: string): string {
  if (type === "dream-wheat" || type === "hall-of-champions") return ""; // GN mesh thumb, no sprite
  return buildingImage(type);
}

// Wheat growth stages: 0=planted, 1=half, 2=full, 3=harvest-ready
export function dreamWeedStageImage(building: any): string {
  if (building.status === "building") {
    return dreamWeedStageOverrides["dream-weed-planted"] || dreamWeedPlantedImg;
  }
  const readyAt = building.readyAt ? new Date(building.readyAt).getTime() : Date.now();
  const now = Date.now();
  const growMs = (building.growHours ?? 1) * 60 * 60 * 1000;
  const lastHarvest = building.lastHarvestAt ? new Date(building.lastHarvestAt).getTime() : readyAt;
  const elapsed = now - lastHarvest;
  const progress = Math.min(1, elapsed / growMs);
  if (progress >= 1) return dreamWeedStageOverrides["dream-weed"] || dreamWeedImg;
  if (progress >= 0.5) return dreamWeedStageOverrides["dream-weed-half"] || dreamWeedHalfImg;
  return dreamWeedStageOverrides["dream-weed-planted"] || dreamWeedPlantedImg;
}


interface BuildingDef {
  type: string;
  name: string;
  cost: number;
  buildMinutes: number;
  desc: string;
  icon: string;
}

interface Props {
  onSelect: (def: BuildingDef | null) => void;
  selected: BuildingDef | null;
  energy: number;
  alwaysOpen?: boolean;
}

export default function BuildingMenu({ onSelect, selected, energy, alwaysOpen = false }: Props) {
  const [defs, setDefs] = useState<BuildingDef[]>([]);
  const [open, setOpen] = useState(false);

  const load = async () => {
    if (!defs.length) {
      const r = await api.getBuildingDefs();
      setDefs(r.defs);
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (alwaysOpen && defs.length === 0) load();
  }, []);

  const showPicker = alwaysOpen || open;
  return <div className="building-menu">
    {alwaysOpen && <h2>🏰 Buildings</h2>}
    {!alwaysOpen && (
      <button className="abtn" onClick={load}>
        🏗️ {open ? "Close" : "Build"}
      </button>
    )}
    {showPicker && <div className="building-picker">
      {defs.map(d => <button
        key={d.type}
        className={`building-option ${selected?.type === d.type ? "selected" : ""} ${energy < d.cost ? "cant-afford" : ""}`}
        onClick={() => onSelect(selected?.type === d.type ? null : d)}
        disabled={energy < d.cost}
      >
        {d.type === "dream-wheat" ? <DreamshroomThumb className="building-thumb" /> : d.type === "hall-of-champions" ? <ChampionsHallThumb className="building-thumb" /> : <img src={buildingMenuImage(d.type)} alt={d.name} className="building-thumb" />}
        <div className="building-info">
          <strong>{d.icon} {d.name}</strong>
          <small>{d.desc}</small>
          <span className="building-cost"><span className="spark-glow">✦</span>{d.cost} · ⏱{d.buildMinutes >= 60 ? `${d.buildMinutes/60}h` : `${d.buildMinutes}m`}</span>
        </div>
      </button>)}
      {selected && <p className="building-hint">Tap a purified tile to place {selected.name}. Tap again to cancel.</p>}
    </div>}
  </div>;
}
