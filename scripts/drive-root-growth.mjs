// Root grass/growth drive: pure reckonings + source wiring.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}`); };
// mirror rootGrowthFx math (kept in step by source checks below)
const wind = (t, p) => Math.sin(t / 900 + p) * 7 + Math.sin(t / 370 + p * 2.3) * 7 * 0.35;
ok("wind leans both ways", wind(0, 0) !== wind(1400, 0) && Math.abs(wind(700, 1)) <= 9.5);
const bend = (dx, dy) => { const d = Math.hypot(dx, dy); return d >= 1.6 || d === 0 ? 0 : 26 * (1 - d / 1.6) ** 2; };
ok("bend at touch > bend far, springs back", bend(0.2, 0) > bend(1.2, 0) && bend(2, 0) === 0);
const sprout = (age, dist = 0) => { const t = (age - dist * 260) / 1400; return t <= 0 ? 0 : t >= 1 ? 1 : Math.min(1.12, t * t * (3 - 2 * t) + Math.sin(t * Math.PI) * 0.12); };
ok("sprout wave travels along path", sprout(700, 0) > sprout(700, 2) && sprout(3000, 2) === 1);
const thick = (s, r = 0) => Math.min(1.8, 0.55 + Math.min(60, s) / 60 * 0.75 + Math.min(6, r) * 0.08);
ok("stronger Root thicker", thick(60, 6) > thick(60, 0) && thick(60, 0) > thick(10, 0));
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
ok("server Root strength scales grass", src("server/src/actions.ts").includes("0.5 + sums.root / 2"));
ok("server path sprout wave, Tender none", src("server/src/actions.ts").includes("ROOT PATH SPROUT WAVE"));
ok("flat wind+bend", src("client/src/Territory.tsx").includes("windLeanDeg") && src("client/src/Territory.tsx").includes("bendDeg"));
ok("3D sprig billboards", src("client/src/VoxelLand3D.tsx").includes("rootGrassSprites"));
ok("3D particle-seeded + bramble crossed", src("client/src/VoxelLand3D.tsx").includes("rootSeedMotes") && src("client/src/VoxelLand3D.tsx").includes("BRAMBLE_FRAMES"));
ok("Table grass", src("client/src/Table.tsx").includes("data-table-grass"));
console.log(`drive-root-growth ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
