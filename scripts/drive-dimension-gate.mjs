// Dimension gate RETIRED drive (Nigel, 2026-12-26): XP math stands, gate gone, 3D open from the beginning.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${n}`); };
const wake = (i) => i < 40 ? 4 : i < 80 ? 2 : 1;
const sum = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += wake(i); return t; };
const level = (xp) => xp >= 150 ? 3 : xp >= 50 ? 2 : 1;
ok("free 20 wakes = 80 XP level 2", sum(0, 20) === 80 && level(80) === 2);
ok("pack 20 more = 160 XP level 3", sum(0, 40) === 160 && level(160) === 3);
ok("pack crosses on 18th wake", sum(0, 37) < 150 && sum(0, 38) >= 150);
ok("time road: 70 gap = 7 purifies or 14 fields or 35 fellings", 80 + 7 * 10 === 150 && 80 + 14 * 5 === 150 && 80 + 35 * 2 === 150);
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
ok("gate retired: dimensionUnlocked always true, no gate level", src("server/src/tenderExp.ts").includes("dimensionUnlocked: true") && !src("server/src/tenderExp.ts").includes("DIMENSION_GATE_LEVEL"));
ok("legacy seed grandfathered old rate", src("server/src/tenderExp.ts").includes("legacyWakeExpFor(i)"));
ok("purify pays tender XP", src("server/src/actions.ts").includes("awardTenderExp(ownerKey, 10)"));
ok("seat carries no gate at all", !src("client/src/VoxelSeat.tsx").includes("dimensionOpen") && !src("client/src/VoxelSeat.tsx").includes("gains its depth"));
ok("2D mist stages", src("client/src/Territory.tsx").includes("float-mist-stage-") && src("client/src/theme.css").includes("float-mist-breathe"));
console.log(`drive-dimension-gate ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
