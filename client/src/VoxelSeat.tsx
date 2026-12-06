// AWOKIN v0.8 3D — THE SEAT (Piece 1, Nigel 2026-12-05).
// The 3D build stands as its own version beside the living
// 2D game: this seat is its door. It is gated to the owner —
// the workshop's own key is the flag, so Nigel's eyes see
// the voxel land first and no other Tender does until he
// says. Inside, it mounts the ordinary Territory with its
// face turned to the voxel land: the same land record, the
// same taps, the same outcomes — only the face differs.
// The 2D homeland is not touched by anything here.

import { useState } from "react";
import { api, workshopToken, storeWorkshopToken, type BattleStateView } from "./api";
import Territory from "./Territory";
import Zodiac from "./Zodiac";

export interface VoxelSeatProps {
  tenderItems: Parameters<typeof Territory>[0]["tenderItems"];
  assets: Parameters<typeof Territory>[0]["assets"];
  tenderName: string | null;
  hasTender: boolean;
  onUpdate: () => void;
}

// THE WAY OUT (Nigel, 2026-12-06, from live play: "there is
// also no button to return to the tender page and there
// should be."). One real button, standing in the seat's
// header in every state of the seat — gate, no-Tender, and
// the land itself — never inside a menu and never covered
// by the land. One tap goes straight to the Tender page
// (the flat game's root face, same session); no
// confirmation, no intermediate screen. Leaving the seat
// leaves a view of the same world: nothing is saved or
// lost by the exit itself.
function ReturnToTenderPageButton() {
  return (
    <button
      type="button"
      className="voxel-seat-return"
      onClick={() => { window.location.href = "/"; }}
    >
      Return to the Tender page
    </button>
  );
}

export default function VoxelSeat({ tenderItems, assets, tenderName, hasTender, onUpdate }: VoxelSeatProps) {
  const [showZodiac, setShowZodiac] = useState(false);
  const [unlocked, setUnlocked] = useState<boolean>(() => !!workshopToken());
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // THE BEACON SWITCH (Nigel, 2026-12-06 — missing from the
  // 3D seat, button and light both): on the flat face the
  // switch stands in App's header beside the Terrain/Return
  // button, reading the patrol territory read's battle view
  // and firing the standing setLighthouse act. The seat
  // never reaches App's header — App returns this seat
  // before that header is built — so the switch stands
  // HERE, in the seat's own header furniture, on the same
  // terms: it appears the moment a battle view stands
  // (Territory hands each snapshot's view up through
  // onBeaconBattle, so the seat's switch and the land's
  // beacon light read the one record, and a light the
  // server's settle burns out flips this switch on the next
  // snapshot, exactly as the flat face's refetch flips its
  // own), it wears the flat switch's own classes and labels,
  // and one tap fires the same act — same bank and upkeep
  // rules, a refusal back in the server's own words beside
  // the button. Its screen seat is the flat switch's own:
  // the .beacon-switch classes are fixed-positioned, so the
  // pill stands over the land at the very place it stands
  // at home, above the corner's standing furniture.
  const [beaconBattle, setBeaconBattle] = useState<BattleStateView | null>(null);
  const [beaconSwitchBusy, setBeaconSwitchBusy] = useState(false);
  const [beaconSwitchNote, setBeaconSwitchNote] = useState("");

  // The flat face's own handler (App's toggleBeaconLight),
  // carried whole: one tap fires the standing setLighthouse
  // act with the light's opposite state; the answer's battle
  // view stands on the switch at once, and Territory's next
  // snapshot confirms it through the wire above.
  async function toggleBeaconLight() {
    if (!beaconBattle || beaconSwitchBusy) return;
    setBeaconSwitchBusy(true);
    setBeaconSwitchNote("");
    try {
      const r = await api.setLighthouse({ lit: !beaconBattle.lighthouseLit });
      setBeaconBattle(r.battle);
    } catch (e) {
      const msg = (e as { message?: string })?.message;
      setBeaconSwitchNote(msg && msg !== "Failed to fetch" ? msg : "The beacon refused.");
      window.setTimeout(() => setBeaconSwitchNote(""), 7000);
    } finally {
      setBeaconSwitchBusy(false);
    }
  }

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
          <ReturnToTenderPageButton />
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
          <ReturnToTenderPageButton />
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
        <ReturnToTenderPageButton />
      </header>
      {beaconBattle && <button type="button" className={`beacon-switch${beaconBattle.lighthouseLit ? " lit" : ""}`} disabled={beaconSwitchBusy} onClick={() => void toggleBeaconLight()}>{beaconBattle.lighthouseLit ? "🔆 Douse the beacon" : "🗼 Light the beacon"}</button>}
      {beaconSwitchNote && <div className="beacon-switch-note" role="status">{beaconSwitchNote}</div>}
      <div className="voxel-seat-body">
        <Territory face3d tenderItems={tenderItems} assets={assets} onUpdate={onUpdate} onOpenZodiac={() => setShowZodiac(true)} onBeaconBattle={(b) => setBeaconBattle(b)} />
      </div>
      {showZodiac && <Zodiac onClose={() => setShowZodiac(false)} onChooseClass={() => setShowZodiac(false)} />}
    </div>
  );
}
