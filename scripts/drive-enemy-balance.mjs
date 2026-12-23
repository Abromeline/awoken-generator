// DRIVE — ENEMY BALANCE (Nigel, 2026-12-22): enemies 50%
// smaller once (Dougie 1 -> 0.5, never 0.25); range values
// unchanged but read as COLUMNS, not territories (17 columns
// across a territory), in actions/table/blueprints.
// Run after build: node scripts/drive-enemy-balance.mjs
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { c ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
const B = await import("../server/dist/blueprints.js");
const A = await import("../server/dist/actions.js");
const T = await import("../server/dist/table.js");
const C = await import("../server/dist/cursedEnemies.js");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const actions = src("server/src/actions.ts"), table = src("server/src/table.ts"), rigs = src("client/src/cursedEnemyRigs.ts"), terr = src("client/src/Territory.tsx");

ok("17 columns across a territory; sky 8 columns = 8/17 territory, not 8 territories",
  B.COLUMNS_PER_TERRITORY === 17 && Math.abs(B.columnRangeInTerritories(8) - 8 / 17) < 1e-9);
ok("range values unchanged: element sky 8 / tide 6 / root·fire 4 / stone 1, arrow 8, cast ring 12",
  JSON.stringify(A.HOMELAND_ELEMENT_REACH) === JSON.stringify({ stone: 3.19, root: 12.75, fire: 12.75, tide: 19.13, sky: 25.5 })
  && A.HOMELAND_WEAPON_RANGE_HEX.arrow === 8 && A.HOMELAND_CAST_RING === 12
  && JSON.stringify(T.ELEMENT_REACH) === JSON.stringify(A.HOMELAND_ELEMENT_REACH));
ok("enemy scales halved once: walker 0.475/0.65/0.875, ghost 0.31, Dougie exactly 0.5",
  C.CURSED_STATS.walker.map(s => s.scale).join() === "0.475,0.65,0.875"
  && C.GHOST_STATS.scale === 0.31 && C.DOUGIE_STATS.scale === 0.5);
ok("client 3D mirror halved, Dougie 0.5; flat face wh halved",
  rigs.includes("dougie: [0.5, 0.5, 0.5]") && rigs.includes("walker: [0.475, 0.65, 0.875]")
  && terr.includes("const wh = size * 0.475"));
ok("homeland comparisons convert: fighter/weapon/cast/blueprint launch+attack/bite/brick",
  ["columnRangeInTerritories((HOMELAND_ELEMENT_REACH[f.dominant] ?? 1) + 0.35)",
   "columnRangeInTerritories(range)", "columnRangeInTerritories(ln.range)",
   "columnRangeInTerritories(atk.reach)", "columnRangeInTerritories(bpAttack.reach)",
   "columnRangeInTerritories(BRICK_RANGE", "ENEMY_BITE_REACH_COLUMNS = 1.35"].every(x => actions.includes(x))
  && !actions.includes("axialDist(d, f) <= ln.range") && !actions.includes("vd <= atk.reach"));
ok("Table comparisons convert via columnPx; no territory-pixel reach left",
  ["columnPx(ln.range)", "columnPx(atk.reach)", "columnPx(ELEMENT_REACH", "columnPx(weaponRangeHexOf(p))",
   "columnPx(reachHexes)", "columnPx(healRange)"].every(x => table.includes(x))
  && !/ln\.range \* HEX_PX|atk\.reach \* HEX_PX|ELEMENT_REACH\[.*\] \* 69/.test(table));
ok("blueprint if-near converts; labels say columns",
  src("server/src/blueprints.ts").includes("ctx.nearDist <= columnRangeInTerritories")
  && src("server/src/blueprints.ts").includes("reach in columns"));
console.log(`drive-enemy-balance: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
