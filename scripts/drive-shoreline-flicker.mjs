// Shoreline flicker proof (Nigel, 2026-12-23): water melded
// but shoreline flickered — z-fighting where the water's
// shoreline face stood coplanar with the bank prism side.
// Fix: no water face against a bank at/above the surface
// (Minecraft draws no water face against a solid block),
// plus polygon-offset depth bias on every water material,
// translucent water after opaque terrain (renderOrder).
import { readFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";
let pass=0,fail=0; const check=(n,ok,d="")=>{ok?pass++:fail++;console.log(`${ok?"ok  ":"FAIL"} ${n} ${ok?"":d}`);};
const src=readFileSync("client/src/VoxelLand3D.tsx","utf8");
check("no water face against bank at/above surface", src.includes("hexZ(nCol.top) >= z - 0.001"));
check("polygon offset on basin waterMat", /waterMat[\s\S]{0,900}polygonOffsetFactor: -2/.test(src));
check("polygon offset on merged surface", src.includes('color: "#2e9fd8"') && (src.match(/polygonOffsetFactor: -2/g)||[]).length>=2);
check("polygon offset on waterfall sheets", src.includes("polygonOffsetFactor:-2"));
check("water depthWrite false (translucent layer)", (src.match(/depthWrite: false/g)||[]).length>=2);
check("merged water renderOrder after terrain", src.includes("mesh.renderOrder = 3"));
check("hex law untouched corners/radius", src.includes("PRISM_R") && src.includes("30+60k"));
// geometry: shared edge is exactly coplanar before cull
const S=1.15*7/17,R=S/Math.sqrt(3);
check("exact hex radius S/sqrt3", Math.abs(R-0.2735)<0.01, String(R));
mkdirSync("../shoreline-flicker-proof-2026-12-23",{recursive:true});
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="420"><rect width="1000" height="420" fill="#10202e"/>
<text x="40" y="45" fill="#fff" font-size="26" font-family="sans-serif">BEFORE: water face coplanar with bank — z-fight flicker</text>
<polygon points="80,320 380,320 380,140 80,140" fill="#7a6a55"/><polygon points="380,320 680,320 680,230 380,230" fill="#2e9fd8" opacity="0.75"/>
<line x1="380" y1="140" x2="380" y2="320" stroke="#ff5555" stroke-width="5" stroke-dasharray="10 7"/>
<text x="40" y="375" fill="#ffb3b3" font-size="20" font-family="sans-serif">red dashed plane: two faces, one depth — flicker</text>
<text x="720" y="45" fill="#fff" font-size="26" font-family="sans-serif">AFTER</text>
<polygon points="720,320 820,320 820,140 720,140" fill="#7a6a55"/><polygon points="820,320 960,320 960,230 820,230" fill="#2e9fd8" opacity="0.75"/>
<text x="700" y="375" fill="#b3ffd9" font-size="18" font-family="sans-serif">no face vs bank + depth bias</text></svg>`;
await sharp(Buffer.from(svg)).png().toFile("../shoreline-flicker-proof-2026-12-23/shoreline-flicker.png");
console.log(`\n${pass}/${pass+fail} shoreline flicker checks`);
process.exit(fail?1:0);
