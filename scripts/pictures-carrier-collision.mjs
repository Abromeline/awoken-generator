// pictures-carrier-collision — measured cross-section of the
// carrier-collision fix (Nigel, 2026-12-14 23:39), drawn from
// the drive fixture's own numbers: island crown 3, centre
// bottom face -6 (straight 2 + taper 7), old under road at
// crown-7 = -4 running through the taper mass, new under
// transit at -7.7 (deepest face crossed -1.7), figure body
// 4.2 world = 15.4 hexes hanging below the road point.
//   node scripts/pictures-carrier-collision.mjs
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");
const PROOF = join(process.env.HOME, "workspace/carrier-collision-proof-2026-12-14");
mkdirSync(PROOF, { recursive: true });
// cross-section: x = tiles from island centre, z = hexes
const W = 1400, H = 1300;
const X = (q) => 700 + q * 150;
const Z = (z) => 300 - z * 34;
// taper profile: bottom face by distance (crown 3)
const profile = [[-3.5, 1], [-2.6, 0], [-1.9, -1], [-1.3, -2], [-0.8, -3], [-0.45, -4], [-0.2, -5], [0, -6],
  [0.2, -5], [0.45, -4], [0.8, -3], [1.3, -2], [1.9, -1], [2.6, 0], [3.5, 1]];
const island = `M ${X(-3.5)} ${Z(3)} L ${X(3.5)} ${Z(3)} ` +
  profile.slice().reverse().map(([q, f]) => `L ${X(q)} ${Z(f)}`).join(" ") + " Z";
const fig = (cx, topZ, hang, label, colour) => {
  const hPx = 15.4 * 34; // 4.2 world in hexes, drawn to scale
  const y = hang ? Z(topZ) : Z(topZ) - hPx;
  return `<g>
    <rect x="${cx - 26}" y="${y}" width="52" height="${hPx}" rx="24" fill="${colour}" opacity="0.85"/>
    <circle cx="${cx}" cy="${y + 34}" r="17" fill="#f2e7d5"/>
    <text x="${hang ? cx : cx - 40}" y="${hang ? y + hPx + 26 : Z(topZ) - 60}" fill="#e8e2d4" font-size="21" text-anchor="${hang ? "middle" : "end"}">${label}</text>
  </g>`;
};
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#10131f"/>
  <text x="700" y="52" fill="#f2e7d5" font-size="30" text-anchor="middle">Carrier collision — the under road, measured</text>
  <text x="700" y="86" fill="#9aa3b8" font-size="20" text-anchor="middle">drive fixture: crown 3, centre bottom face -6, mountain top 9 off-section</text>
  <path d="${island}" fill="#4a5d3a" stroke="#7d9b5e" stroke-width="3"/>
  <text x="${X(0)}" y="${Z(3) - 16}" fill="#cfe3b8" font-size="20" text-anchor="middle">island surface, crown 3</text>
  <text x="${X(0)}" y="${Z(-6) + 30}" fill="#cfe3b8" font-size="20" text-anchor="middle">centre bottom face -6 (straight 2 + taper 7)</text>
  <!-- old road -->
  <line x1="${X(-4.2)}" y1="${Z(-4)}" x2="${X(0.47)}" y2="${Z(-4)}" stroke="#e05555" stroke-width="5" stroke-dasharray="12 8"/>
  <text x="${X(-3.1)}" y="${Z(-4) - 18}" fill="#e88" font-size="21">old under road crown-7 = -4: through the taper</text>
  ${fig(X(-1.1), -4, false, "old figure: body up through island", "#a03a3a")}
  <!-- new road -->
  <path d="M ${X(-4.2)} ${Z(5.2)} L ${X(-3.9)} ${Z(5.2)} L ${X(-3.9)} ${Z(-7.7)} L ${X(0.47)} ${Z(-7.7)} L ${X(0.47)} ${Z(-7.05)}"
    fill="none" stroke="#6fd3e7" stroke-width="5"/>
  <text x="${X(-2.2)}" y="${Z(-7.7) + 34}" fill="#aee6f2" font-size="21">new under transit -7.7 = deepest face crossed - 1.7</text>
  <text x="${X(-3.9)}" y="${Z(5.2) - 18}" fill="#aee6f2" font-size="21" text-anchor="middle">descent clear of all mass</text>
  ${fig(X(1.15), -7.7, true, "new figure: hangs below road point", "#2e7d8f")}
  <text x="700" y="${H - 28}" fill="#9aa3b8" font-size="19" text-anchor="middle">figure drawn to scale: 4.2 world = 15.4 hexes · drive: 112/1589 through-mass samples before, 0/1082 flight + 0/867 legs after</text>
</svg>`;
writeFileSync(join(PROOF, "carrier-collision-section.svg"), svg);
await sharp(Buffer.from(svg)).png().toFile(join(PROOF, "carrier-collision-section.png"));
console.log(`wrote ${join(PROOF, "carrier-collision-section.png")}`);
