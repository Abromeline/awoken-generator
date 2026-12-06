// AWOKIN v0.8 3D — THE SEAT (Piece 1, Nigel 2026-12-05).
// The 3D build stands as its own version beside the living
// 2D game: this seat is its door. It is gated to the owner —
// the workshop's own key is the flag, so Nigel's eyes see
// the voxel land first and no other Tender does until he
// says. Inside, it mounts the ordinary Territory with its
// face turned to the voxel land: the same land record, the
// same taps, the same outcomes — only the face differs.
// The 2D homeland is not touched by anything here.

import { useEffect, useState } from "react";
import { api, workshopToken, storeWorkshopToken } from "./api";
import Territory from "./Territory";
import Zodiac from "./Zodiac";
import { DETAIL_LEVELS, getDetailLevel, setDetailLevel, setDetailOwner, type DetailLevel } from "./voxelDetail";

export interface VoxelSeatProps {
  tenderItems: Parameters<typeof Territory>[0]["tenderItems"];
  assets: Parameters<typeof Territory>[0]["assets"];
  tenderName: string | null;
  hasTender: boolean;
  onUpdate: () => void;
}

export default function VoxelSeat({ tenderItems, assets, tenderName, hasTender, onUpdate }: VoxelSeatProps) {
  const [showZodiac, setShowZodiac] = useState(false);
  const [unlocked, setUnlocked] = useState<boolean>(() => !!workshopToken());
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // The detail-distance setting (Nigel, 2026-12-06): the
  // seat's header carries it for now — three stops, Near /
  // Far / Full — applying live to the land below and saved
  // under this Tender's name on this device. (Placement
  // named as a gap in the build report: it sits in the
  // seat's own furniture because the seat carries no other
  // settings surface of the game's.)
  const [detail, setDetail] = useState<DetailLevel>(() => getDetailLevel());
  useEffect(() => {
    setDetailOwner(tenderName);
    setDetail(getDetailLevel());
  }, [tenderName]);
  const chooseDetail = (level: DetailLevel) => {
    setDetailLevel(level);
    setDetail(level);
  };

  const unlock = async () => {
    if (!password.trim() || busy) return;
    setBusy(true); setNote("");
    try {
      const r = await api.unlockWorkshop({ password });
      storeWorkshopToken(r.token);
      setUnlocked(true);
    } catch {
      setNote("That password did not open the workshop.");
    } finally {
      setBusy(false);
    }
  };

  if (!unlocked) {
    return (
      <div className="voxel-seat voxel-seat-gate">
        <header className="voxel-seat-head">
          <span className="voxel-seat-title">Awokin v0.8 3D</span>
          <a className="voxel-seat-back" href="/">← The 2D homeland</a>
        </header>
        <div className="voxel-seat-gatebox">
          <p>This is the workshop's own ground for now — the 3D land is being built, and it opens to the workshop key first.</p>
          <label>
            Workshop password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void unlock(); }}
              autoComplete="current-password"
            />
          </label>
          <button type="button" onClick={() => void unlock()} disabled={busy || !password.trim()}>
            {busy ? "Opening…" : "Open the 3D land"}
          </button>
          {note ? <p className="voxel-seat-note">{note}</p> : null}
        </div>
      </div>
    );
  }

  if (!hasTender) {
    return (
      <div className="voxel-seat voxel-seat-gate">
        <header className="voxel-seat-head">
          <span className="voxel-seat-title">Awokin v0.8 3D</span>
          <a className="voxel-seat-back" href="/">← The 2D homeland</a>
        </header>
        <div className="voxel-seat-gatebox">
          <p>The workshop key opened — but this device carries no Tender sign-in, and the 3D land is the signed-in Tender's own land. Sign in on the homeland first, then come back.</p>
          <a className="voxel-seat-back" href="/">Go to the homeland</a>
        </div>
      </div>
    );
  }

  return (
    <div className="voxel-seat">
      <header className="voxel-seat-head">
        <span className="voxel-seat-title">Awokin v0.8 3D{tenderName ? ` — ${tenderName}'s land` : ""}</span>
        <span className="voxel-seat-detail" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, opacity: 0.95 }}>
          <span style={{ marginRight: 2 }}>Detail distance</span>
          {DETAIL_LEVELS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => chooseDetail(d.id)}
              aria-pressed={detail === d.id}
              title={d.id === "full" ? "Full detail at every distance — no tiers" : `Fine grain drawn out to ${d.dist} world units`}
              style={{
                font: "inherit", fontSize: 12, padding: "2px 8px", borderRadius: 999, cursor: "pointer",
                border: "1px solid rgba(217,164,65,0.65)",
                background: detail === d.id ? "rgba(217,164,65,0.28)" : "transparent",
                color: "inherit", fontWeight: detail === d.id ? 700 : 400,
              }}
            >
              {d.label}
            </button>
          ))}
        </span>
        <a className="voxel-seat-back" href="/">← The 2D homeland</a>
      </header>
      <div className="voxel-seat-body">
        <Territory face3d tenderItems={tenderItems} assets={assets} onUpdate={onUpdate} onOpenZodiac={() => setShowZodiac(true)} />
      </div>
      {showZodiac && <Zodiac onClose={() => setShowZodiac(false)} onChooseClass={() => setShowZodiac(false)} />}
    </div>
  );
}
