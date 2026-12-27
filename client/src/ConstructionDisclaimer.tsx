import { useEffect, useRef, useState } from "react";
import { api } from "./api";

/** ON ENTERING THE WORLD (Nigel, 2026-12-22): the disclaimer,
 *  in his substance — the world is still heavy under
 *  construction, things may change or break, there is
 *  currently only a one-man team; please enjoy, but bear
 *  with me as we build these worlds together. Shown once
 *  per sitting, on entry, and put down with one tap.
 *
 *  Beside it, his donate link: a gift to the gamemaker
 *  through the Awokin Stripe, any amount — even $0.00.
 *  (It once granted dimension access; since 2026-12-26 the
 *  3D terrain stands open to every Tender from the
 *  beginning, so the gift is simply a gift.) The link stands on
 *  the home screen under the Beta door after the disclaimer
 *  is put down, so it can be found again. */
const SEEN_KEY = "awokin-construction-disclaimer-seen";

export function ConstructionDisclaimer() {
  const [show, setShow] = useState<boolean>(() => {
    try { return sessionStorage.getItem(SEEN_KEY) !== "1"; } catch { return true; }
  });
  const [panel, setPanel] = useState(false);
  const [amount, setAmount] = useState("5.00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [granted, setGranted] = useState<boolean | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const back = params.get("donate");
    if (back) {
      params.delete("donate");
      const rest = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    let tries = 0;
    const fetchStatus = (): void => {
      api.donateStatus()
        .then((s) => {
          setGranted(s.granted);
          if (back === "welcome" && !s.granted && tries < 6) {
            tries += 1;
            setNote("Your gift is being recorded…");
            window.setTimeout(fetchStatus, 1500);
          } else if (back === "welcome") {
            setNote(s.granted
              ? "Thank you — truly. Every gift helps build these worlds."
              : "Your gift is in. Thank you — truly.");
          }
        })
        .catch(() => setGranted(null));
    };
    if (back === "cancelled") setNote("The gift was set aside — the link is here whenever you're ready.");
    fetchStatus();
  }, []);

  const dismiss = (): void => {
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode */ }
    setShow(false);
  };

  const donate = (): void => {
    const dollars = Number(amount);
    if (!Number.isFinite(dollars) || dollars < 0) {
      setError("Name an amount — $0.00 is welcome too.");
      return;
    }
    const cents = Math.round(dollars * 100);
    if (cents > 0 && cents < 50) {
      setError("Give $0.00, or $0.50 and up — Stripe cannot carry a charge smaller than that.");
      return;
    }
    setBusy(true);
    setError("");
    api.createDonationCheckout(cents)
      .then((r) => { window.location.href = r.url; })
      .catch((e) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : "Checkout could not begin.");
      });
  };

  return (
    <>
      <button type="button" className="donate-door-link" onClick={() => setPanel(true)}>
        {granted ? "Donate to the gamemaker ♥" : "Donate to the gamemaker"}
      </button>
      {note && (
        <div className="beta-note donate-note" role="status">
          <span>{note}</span>
          <button type="button" onClick={() => setNote("")} aria-label="Dismiss">✕</button>
        </div>
      )}
      {show && (
        <div className="aspect-picker" role="dialog" aria-label="A word before you enter">
          <div className="aspect-picker-card beta-card">
            <h3>A word before you enter</h3>
            <p>
              This world is still heavy under construction. Things may change,
              and things may break — there is currently only a one-man team
              building it.
            </p>
            <p>
              So please, enjoy — but bear with me as we build these worlds
              together.
            </p>
            <div className="beta-actions">
              <button type="button" className="abtn" onClick={dismiss}>
                Enter the world
              </button>
              <button type="button" className="quiet-link" onClick={() => { dismiss(); setPanel(true); }}>
                Donate to the gamemaker
              </button>
            </div>
          </div>
        </div>
      )}
      {panel && (
        <div className="aspect-picker" role="dialog" aria-label="Donate to the gamemaker">
          <div className="aspect-picker-card beta-card">
            <h3>Donate to the gamemaker</h3>
            <p>
              Awokin is built by one man, and every gift goes toward building
              these worlds further. Give any amount you like — even $0.00.
              The terrain itself stands open to every Tender either way.
            </p>
            {granted && <p>You have given before — thank you. A further gift is welcome all the same.</p>}
            <div className="beta-redeem">
              <label htmlFor="donate-amount">Your gift (USD)</label>
              <div className="beta-redeem-row">
                <input
                  id="donate-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") donate(); }}
                  disabled={busy}
                />
                <button type="button" className="abtn" onClick={donate} disabled={busy}>
                  {busy ? "Opening…" : "Donate"}
                </button>
              </div>
            </div>
            {error && <p className="beta-error" role="alert">{error}</p>}
            <div className="beta-actions">
              <button type="button" className="quiet-link" onClick={() => setPanel(false)}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
