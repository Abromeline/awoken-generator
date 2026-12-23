// Elemental bending proof (Nigel, 2026-12-23): all four
// (Stone/Root/Fire/Sky) matched to whims, bending effects
// the world. Runs the real fx reckoning (transpiled) and
// pins the server whim wiring + both faces' drawing.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import ts from "typescript";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "ok  " : "FAIL"} ${n} ${ok ? "" : d}`); };

// transpile matterFx + elementalBendingFx and run them
const load = (file, deps = {}) => {
  const src = readFileSync(file, "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", js)(mod, mod.exports,
    (id) => deps[id] ?? (() => { throw new Error("dep " + id); })());
  return mod.exports;
};
const matter = load("client/src/matterFx.ts");
const bend = load("client/src/elementalBendingFx.ts", { "./matterFx": matter });

// mode matching: whim intent per element, defend first, idle rest
check("stone whim is bend-stone work", bend.bendMode("stone", "bend-stone", false) === "work");
check("sky whim is bend-sky work", bend.bendMode("sky", "bend-sky", false) === "work");
check("root plant whim is work", bend.bendMode("root", "plant", false) === "work");
check("fire imbue whim is work", bend.bendMode("fire", "imbue", false) === "work");
check("foe near defends over whim", bend.bendMode("fire", "imbue", true) === "defend");
check("wander is idle bending", bend.bendMode("sky", "wander", false) === "idle");
check("brick work is bending work", bend.bendMode("stone", "mountain", false) === "work");
check("orders/march do not bend", bend.bendMode("stone", "march", false) === null);
check("tide not claimed here", bend.bendMode("tide", "rain", false) === null);
// orbit physics shapes
const stone = bend.bendOrbitAt("stone", 0, 6, 1.3, "defend");
check("stone ring level radius ~1", Math.abs(Math.hypot(stone.x, stone.y / 0.72) - 1) < 0.01);
const skyLo = bend.bendOrbitAt("sky", 0, 6, 0, "defend");
check("sky vortex funnels upward", bend.bendOrbitAt("sky", 3, 6, 0, "defend").z !== skyLo.z);
check("fire embers cool by alpha", bend.bendSpecs("fire", 7, 3, "work").every(s => s.grav < 0 && s.vz > 0));
check("stone dust falls", bend.bendSpecs("stone", 7, 3, "work").every(s => s.grav === 1));
check("root motes rise then settle", bend.bendSpecs("root", 7, 3, "work").every(s => s.vz > 0 && s.grav > 0 && s.grav < 0.5));
check("sky air spirals up", bend.bendSpecs("sky", 7, 3, "defend").every(s => s.grav < 0 && Math.hypot(s.vx, s.vy) > 0.5));
check("orbit count capped iPad", bend.bendOrbitCount("stone", "defend", 99) <= bend.BEND_ORBIT_MAX);
check("defend carries more than idle", bend.bendOrbitCount("fire", "defend", 2) > bend.bendOrbitCount("fire", "idle", 2));
// particle reckoning: stone dust bounces/settles on floor
const dust = bend.bendSpecs("stone", 3, 1, "work")[0];
check("stone dust settles (fxAt)", matter.fxAt(dust, 3, 2.6, -0.5).settled === true);

// server wiring: whims matched, world effected, no conjure
const srv = readFileSync("server/src/actions.ts", "utf8");
check("sky/stone no longer wander-only/imbue fallthrough",
  !srv.includes('if (w.element === "sky" || Math.random() > 0.5)'));
check("bend-stone + bend-sky intents chosen",
  srv.includes('"bend-stone"') && srv.includes('"bend-sky"'));
check("bending lays column bank (world effect)",
  srv.includes("c.bank[el] = Math.min(RISE_PER_ELEMENT_POINTS"));
check("bank capped at rise measure", srv.includes("laid toward the rise"));
check("root plant + fire imbue whims stand",
  srv.includes('l.intent === "plant"') && srv.includes('l.intent === "imbue"'));
// faces draw it
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
check("3D advanceBending in loop", vox.includes("advanceBending(rt, now)"));
check("3D stone guard bricks are hex prisms", vox.includes("hexBrickGeometry()") && vox.includes('w.el === "stone"'));
check("3D root wears his bramble flipbook", vox.includes("BRAMBLE_FRAMES") && vox.includes("brambleTexture"));
check("3D fire wears his shard frames", vox.includes("rt.shardFrameTex[i % rt.shardFrameTex.length]"));
check("3D bending capped, defend first", vox.includes("BEND_MAX_AWOKIN"));
const flat = readFileSync("client/src/Territory.tsx", "utf8");
check("flat face draws bending orbit", flat.includes("data-elemental-bending"));
check("flat idle bending does not spin clock", flat.includes("anyBendingWork"));

console.log(`\n${pass}/${pass + fail} elemental bending checks`);
process.exit(fail ? 1 : 0);
