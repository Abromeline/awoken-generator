// DOUGIE WAVE + HALVED SIZE — DRIVE (Nigel, 2026-12-22).
// Root cause: uTime shader uniform fed epoch seconds; float32
// spacing at 1.8e9 froze sin() and the wing wave never played.
// Flat face fell through to an empty image. Proves the fixes
// in source + float32 arithmetic, and Dougie halved per face.
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) { pass++; console.log("  ok -", n); } else { fail++; console.log("  FAIL -", n, e); } };

// float32 freeze reproduced: epoch-fed sin is constant over seconds
const epoch = 1797960000;
const frozen = Array.from({ length: 60 }, (_, s) => Math.fround(epoch + s));
ok("epoch-fed float32 uTime froze the wave (root cause)",
  new Set(frozen).size <= 2, `distinct uTime values in 60s: ${new Set(frozen).size}`);
const period = Math.PI * 2 / 0.115;
const live = [0, 5, 10, 20].map(s => Math.sin(Math.fround((epoch + s) % period) * 0.115));
ok("period-wrapped uTime waves", Math.max(...live) - Math.min(...live) > 0.5, JSON.stringify(live));

const rigs = read("client/src/cursedEnemyRigs.ts");
ok("rig feeds period-wrapped uTime", rigs.includes("t % (Math.PI * 2 / 0.115)"));
ok("3D Dougie halved", rigs.includes("dougie: [0.5, 0.5, 0.5]"));
const vox = read("client/src/VoxelLand3D.tsx");
ok("3D hover lowered with halved body", vox.includes('wd.species === "dougie" ? 5.5'));
const face = read("client/src/EnemyFace.tsx");
ok("flat face has animated Dougie manta", face.includes("DougieFaceSvgImage") && face.includes('kind === "dougie"'));
ok("flat Dougie half span + wing wave", face.includes("width * 0.5") && face.includes("Math.sin(Date.now() / 900)"));
const camp = read("client/src/CampaignBoard3D.tsx");
ok("campaign Dougie prop halved 3.6 -> 1.8", camp.includes('key === "dougie" ? 1.8'));
console.log(`drive-dougie-wave: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
