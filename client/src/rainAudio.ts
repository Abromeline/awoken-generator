/**
 * RAIN SOUNDS (Nigel, 2026-12-24: "i just added to rain
 * sounds to the file library that i want you to play in
 * the game when it is raining").
 *
 * Two real recordings he uploaded, never synthesized:
 *  - MAIN LOOP — "Rain without thunder" by lebaston100,
 *    CC BY 4.0 (credit in About + assets/sounds/CREDITS.md
 *    + ~/workspace/artist-credits/CREDITS.md).
 *  - STORM LAYER — "Rain and Thunder 4" by FlatHill, CC0,
 *    lower under the main loop when the sky storms.
 * Compressed crossfade-loop excerpts (~200 KB total) cut
 * from his uploaded WAVs; the 50 MB raw file never ships.
 *
 * One shared module for every face (flat, 3D seat inside
 * Territory, and the Table): setRainAudio({ rainingTiles,
 * storm }) is called from the served water view — the same
 * rain the player sees drawn. Volume scales with how much
 * land is raining, fades in/out, stops when rain ends,
 * respects first-pointer/key autoplay priming and page
 * visibility. Audio failure can only silence, never break.
 *
 * Probe: window.__awokenRainAudio = { rainingTiles, storm,
 * mainGain, stormGain, playing, ready } for drives.
 */
import mainUrl from "./assets/sounds/rain-main-lebaston100.mp3";
import stormUrl from "./assets/sounds/rain-storm-flathill.mp3";

const DIALS = {
  mainGain: 0.32,
  stormGain: 0.16,
  fadeSeconds: 2.5,
  /** Raining tiles at which volume reaches full. */
  fullTiles: 6,
} as const;

let ctx: AudioContext | null = null;
let mainGain: GainNode | null = null;
let stormGain: GainNode | null = null;
let started = false;
let loading = false;
const ready: string[] = [];
let state = { rainingTiles: 0, storm: false };

function publish(): void {
  try {
    (window as any).__awokenRainAudio = {
      rainingTiles: state.rainingTiles,
      storm: state.storm,
      get mainGain() { return mainGain?.gain.value ?? 0; },
      get stormGain() { return stormGain?.gain.value ?? 0; },
      playing: started,
      ready: [...ready],
      set: setRainAudio,
    };
  } catch { /* probe is a courtesy */ }
}

function ensureContext(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      mainGain = ctx.createGain(); mainGain.gain.value = 0; mainGain.connect(ctx.destination);
      stormGain = ctx.createGain(); stormGain.gain.value = 0; stormGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function loadAndStart(ac: AudioContext): void {
  if (loading || started) return;
  loading = true;
  const layers: [string, string, GainNode | null][] = [
    ["main", mainUrl, mainGain],
    ["storm", stormUrl, stormGain],
  ];
  for (const [name, url, gain] of layers) {
    void (async () => {
      try {
        const raw = await (await fetch(url)).arrayBuffer();
        const buf = await ac.decodeAudioData(raw);
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        if (gain) src.connect(gain);
        src.start();
        ready.push(name);
        started = true;
        applyGains();
        publish();
      } catch { /* a layer that will not decode simply never sounds */ }
    })();
  }
}

function applyGains(): void {
  if (!ctx || !mainGain || !stormGain) return;
  const hidden = typeof document !== "undefined" && document.hidden;
  const extent = Math.min(1, state.rainingTiles / DIALS.fullTiles);
  const raining = state.rainingTiles > 0 || state.storm;
  const main = !hidden && raining ? DIALS.mainGain * (0.35 + 0.65 * Math.max(extent, state.storm ? 0.6 : 0)) : 0;
  const storm = !hidden && state.storm ? DIALS.stormGain : 0;
  const t = ctx.currentTime;
  for (const [gain, target] of [[mainGain, main], [stormGain, storm]] as const) {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(target, t + DIALS.fadeSeconds);
  }
  publish();
}

/** Called from the served water view on every face. */
export function setRainAudio(next: { rainingTiles: number; storm: boolean }): void {
  try {
    state = { rainingTiles: Math.max(0, next.rainingTiles | 0), storm: !!next.storm };
    if (state.rainingTiles > 0 || state.storm) {
      const ac = ensureContext();
      if (ac) loadAndStart(ac);
    }
    applyGains();
    publish();
  } catch { /* silence only */ }
}

publish();

try {
  const prime = () => {
    const ac = ensureContext();
    if (ac && (state.rainingTiles > 0 || state.storm)) loadAndStart(ac);
    applyGains();
    window.removeEventListener("pointerdown", prime);
    window.removeEventListener("keydown", prime);
  };
  window.addEventListener("pointerdown", prime);
  window.addEventListener("keydown", prime);
  document.addEventListener("visibilitychange", () => applyGains());
} catch { /* priming is a courtesy */ }
