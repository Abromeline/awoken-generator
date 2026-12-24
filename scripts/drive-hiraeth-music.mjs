#!/usr/bin/env node
// DRIVE — HIRAETH (Nigel, 2026-12-24): Scott Buckley's "Hiraeth" is the
// enchanted-forest background for quiet skies — Calm mood only, never Storm.
// Run after `npm run build:server`.
import { readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

// The track file ships in the music library.
const sz = statSync(join(root, "server/public/music/hiraeth.mp3")).size;
check("hiraeth.mp3 present, full track", sz > 10_000_000, `${sz} bytes`);

// Seeded last in the library (so Storm's Calm pacifier stays an earlier track).
const store = read("server/src/store.ts");
const seedAt = store.indexOf('["Hiraeth", "/music/hiraeth.mp3"]');
const ruptureAt = store.indexOf('["The Rupture Suite, Part One"');
check("seeded in store.ts, after every earlier track", seedAt > ruptureAt && ruptureAt > 0);

// Specific CC BY credit on the public About surface.
const app = read("client/src/App.tsx");
check("in-app credit: 'Hiraeth' by Scott Buckley CC-BY 4.0",
  app.includes("“Hiraeth” by Scott Buckley") && app.includes("CC-BY 4.0"));

// Real playlist logic from the compiled server module.
const { MOOD_MAP, playlistForMood, WORLD_MOOD_TO_PLAYLIST } =
  await import(join(root, "server/dist/musicMoods.js"));
check("mood map: Hiraeth is Calm only",
  JSON.stringify(MOOD_MAP["Hiraeth"]) === JSON.stringify(["Calm"]));
check("quiet sky maps to Calm", WORLD_MOOD_TO_PLAYLIST["quiet"] === "Calm");
check("storm sky maps to Storm", WORLD_MOOD_TO_PLAYLIST["storm"] === "Storm");

// Library in seed order (Hymn to the Dawn early, Hiraeth last), all enabled.
const seedOrder = [...store.matchAll(/\["([^"]+)", "\/music\/[^"]+"\]/g)].map(m => m[1]);
const tracks = seedOrder.map((name, i) => ({
  id: i + 1, name, url: `/music/${name}.mp3`, enabled: true, pages: ["territory"],
}));
const calm = playlistForMood("Calm", tracks).map(t => t.name);
const storm = playlistForMood("Storm", tracks).map(t => t.name);
check("Calm playlist carries Hiraeth", calm.includes("Hiraeth"), calm.join(", "));
check("Storm playlist never carries Hiraeth", !storm.includes("Hiraeth"), storm.join(", "));
for (const mood of ["Rain", "Wind", "Mist", "Thickening"]) {
  const list = playlistForMood(mood, tracks).map(t => t.name);
  check(`${mood} playlist excludes Hiraeth`, !list.includes("Hiraeth"));
}

console.log(`\ndrive-hiraeth-music: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
