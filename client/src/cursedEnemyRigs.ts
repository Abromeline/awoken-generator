/* ── THE FOUR CURSED-LAND ENEMIES: THE APPROVED RIGS ──────
 * Ported faithfully from Nigel's approved examples
 * (~/workspace/cursed-enemy-examples-2026-12-16/src/main.js
 * walker+mauler, src/worm-moth.js worm+moth v4): same
 * geometry construction, same pose mathematics, scaled.
 * No stand-ins, no remaking. The example scenes drove pose
 * from a 16 s timeline; here pose is driven by the server's
 * served state (species, size, mode, mode clock) plus the
 * figure's own travelled distance for gait — the rigs and
 * their motion language are the examples' own.
 *
 * Rig local space is the examples': x right, y up, z
 * forward, ground at y=0, facing +z. The seat orients the
 * group onto the land. */
import * as THREE from "three";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const ease = (k: number) => k * k * (3 - 2 * k);
const es = (t: number, a: number, b: number) => ease(seg(t, a, b));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* Soft round point sprite: untextured PointsMaterial
 * renders literal squares (Nigel's photo, 2026-12-26). */
let _softDot: THREE.Texture | null = null;
function softDotTexture(): THREE.Texture {
  if (_softDot) return _softDot;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  _softDot = new THREE.CanvasTexture(cv);
  return _softDot;
}
export type CursedSpeciesName = "walker" | "mauler" | "worm" | "moth" | "fray" | "creeper" | "ghost" | "dougie";
export interface CursedPose {
  /** seconds, free-running clock for idle/flap/wave */
  t: number;
  /** server mode: pooling|emerging|burrow|erupt|scrape|charge|stun|drink|webtell|slam|rush|'' */
  mode: string;
  /** 0..1 progress through the mode's clock (emerge, slam…) */
  modeK: number;
  /** distance travelled in rig units, for gait phase */
  dist: number;
  /** moving this frame (gait on) */
  moving: boolean;
  /** moth drinking: bastion crown in rig-local space, if known */
  drinkTarget?: THREE.Vector3 | null;
}

/* Procedural skin/shadow textures (worm-moth v3), painted
 * once and shared: mottled hide, pitted creases, cracks. */
function skinTexture(o: { base: string; dark: string; pale: string; vein: string; seed?: number; repeat?: number }) {
  const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  g.fillStyle = o.base; g.fillRect(0, 0, S, S);
  let s = (o.seed ?? 1) * 7919 + 13;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 54;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rnd() < 0.72 ? o.dark : o.pale); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = 0.05 + rnd() * 0.16; g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.6 ? o.dark : o.pale;
    g.globalAlpha = 0.08 + rnd() * 0.25;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.4, 1 + rnd() * 2.4);
  }
  g.globalAlpha = 1; g.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    let x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI * 2;
    g.strokeStyle = rnd() < 0.78 ? o.dark : o.vein;
    g.globalAlpha = 0.16 + rnd() * 0.3; g.lineWidth = 0.6 + rnd() * 1.7;
    g.beginPath(); g.moveTo(x, y);
    const steps = 4 + ((rnd() * 8) | 0);
    for (let j = 0; j < steps; j++) {
      a += (rnd() - 0.5) * 1.15;
      x += Math.cos(a) * (12 + rnd() * 30); y += Math.sin(a) * (12 + rnd() * 30);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(o.repeat ?? 2, o.repeat ?? 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let TEX: Record<string, THREE.Texture> | null = null;
function textures() {
  if (!TEX) TEX = {
    elk: skinTexture({ base: "#66513d", dark: "#140f0c", pale: "#8a7358", vein: "#1d3a34", seed: 3, repeat: 2 }),
    elkDark: skinTexture({ base: "#241b16", dark: "#060404", pale: "#5d4a38", vein: "#12302a", seed: 5, repeat: 2 }),
    chitin: skinTexture({ base: "#35423b", dark: "#050807", pale: "#5f7268", vein: "#0f4a3e", seed: 7, repeat: 3 }),
    chitin2: skinTexture({ base: "#313d36", dark: "#090d0b", pale: "#77877a", vein: "#14584a", seed: 11, repeat: 3 }),
    wing: skinTexture({ base: "#9db8b2", dark: "#10201e", pale: "#e8fff8", vein: "#315a66", seed: 17, repeat: 1 }),
  };
  return TEX;
}

type Mats = Record<string, THREE.MeshStandardMaterial>;
let MATS: Mats | null = null;
let GHOST_MATS: Mats | null = null;
function materials(ghost: boolean): Mats {
  if (ghost && GHOST_MATS) return GHOST_MATS;
  if (!ghost && MATS) return MATS;
  const T = textures();
  const m: Mats = {
    bark: new THREE.MeshStandardMaterial({ map: T.chitin, bumpMap: T.chitin, bumpScale: 0.55, roughness: 0.96, flatShading: true }),
    bark2: new THREE.MeshStandardMaterial({ map: T.chitin2, bumpMap: T.chitin2, bumpScale: 0.5, roughness: 0.96, flatShading: true }),
    glow: new THREE.MeshStandardMaterial({ color: 0x0a3d34, emissive: 0x17e6c4, emissiveIntensity: 1.9, roughness: 0.4 }),
    eye: new THREE.MeshStandardMaterial({ color: 0xd8fff4, emissive: 0x9ff5e2, emissiveIntensity: 2.4 }),
    shard: new THREE.MeshStandardMaterial({ color: 0x0d4a40, emissive: 0x0f8a72, emissiveIntensity: 0.8, roughness: 0.5, flatShading: true }),
    jaw: new THREE.MeshStandardMaterial({ color: 0x222b29, roughness: 0.95, flatShading: true }),
    bone: new THREE.MeshStandardMaterial({ color: 0xd9d2b6, roughness: 0.82, flatShading: true }),
    boneShadow: new THREE.MeshStandardMaterial({ color: 0xa79d83, roughness: 0.9, flatShading: true }),
    tooth: new THREE.MeshStandardMaterial({ color: 0xe8ead2, roughness: 0.62, flatShading: true }),
    socket: new THREE.MeshStandardMaterial({ color: 0x030807, roughness: 1 }),
    maw: new THREE.MeshStandardMaterial({ color: 0x10231f, emissive: 0x0a5c4c, emissiveIntensity: 0.55, roughness: 0.75, flatShading: true }),
    antler: new THREE.MeshStandardMaterial({ color: 0xf7fbff, emissive: 0xdff4ff, emissiveIntensity: 1.25, roughness: 0.42 }),
    elk: new THREE.MeshStandardMaterial({ map: T.elk, bumpMap: T.elk, bumpScale: 0.65, roughness: 0.97, flatShading: true }),
    elkDark: new THREE.MeshStandardMaterial({ map: T.elkDark, bumpMap: T.elkDark, bumpScale: 0.6, roughness: 0.98, flatShading: true }),
    web: new THREE.MeshStandardMaterial({ color: 0xeafff8, emissive: 0x9ff5e2, emissiveIntensity: 1.15, roughness: 0.35, transparent: true, opacity: 0.9 }),
    bastionCore: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xcfffe0, emissiveIntensity: 3.2, roughness: 0.3 }),
    mound: new THREE.MeshStandardMaterial({ color: 0x14504a, roughness: 1, flatShading: true, emissive: 0x06302a, emissiveIntensity: 0.7 }),
  };
  if (ghost) {
    // Translucent dark-green ectoplasm (Nigel, 2026-12-16):
    // the same walker model, every material ghosted.
    for (const k of Object.keys(m)) {
      const c = m[k].clone();
      c.transparent = true; c.opacity = k === "eye" || k === "glow" ? 0.85 : 0.42;
      c.color = new THREE.Color(0x0d4a34);
      c.emissive = new THREE.Color(0x12b981);
      c.emissiveIntensity = k === "eye" ? 2.2 : 0.85;
      c.map = null; c.bumpMap = null; c.depthWrite = false;
      m[k] = c;
    }
    GHOST_MATS = m;
  } else MATS = m;
  return m;
}

/* Rig primitives (examples' Bone/Ball/Box/Facet/Torus),
 * parented to the rig group instead of the scene. Shared
 * unit geometries, scaled per bone — caps keep counts low. */
const UP = V(0, 1, 0), _d = new THREE.Vector3();
class Bone {
  mesh: THREE.Mesh;
  constructor(parent: THREE.Group, r: number, mat: THREE.Material, r2: number | null = null, radial = 7) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r * 0.78, r, 1, radial), mat);
    this.mesh.castShadow = true; parent.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3) {
    _d.subVectors(b, a); const len = Math.max(_d.length(), 0.001);
    this.mesh.position.copy(a).addScaledVector(_d, 0.5);
    this.mesh.quaternion.setFromUnitVectors(UP, _d.normalize());
    this.mesh.scale.set(1, len, 1);
  }
}
class Ball {
  mesh: THREE.Mesh;
  constructor(parent: THREE.Group, r: number, mat: THREE.Material, w = 10, h = 8) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat);
    this.mesh.castShadow = true; parent.add(this.mesh);
  }
  set(p: THREE.Vector3, sx = 1, sy = 1, sz = 1, q: THREE.Quaternion | null = null) {
    this.mesh.position.copy(p); this.mesh.scale.set(sx, sy, sz);
    if (q) this.mesh.quaternion.copy(q);
  }
}
class Box {
  mesh: THREE.Mesh;
  constructor(parent: THREE.Group, w: number, h: number, d: number, mat: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    this.mesh.castShadow = true; parent.add(this.mesh);
  }
  set(p: THREE.Vector3, yaw = 0, pitch = 0, roll = 0) {
    this.mesh.position.copy(p); this.mesh.rotation.set(pitch, yaw, roll, "YXZ");
  }
}
class Facet {
  mesh: THREE.Mesh;
  constructor(parent: THREE.Group, w: number, h: number, d: number, mat: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    this.mesh.castShadow = true; parent.add(this.mesh);
  }
  set(p: THREE.Vector3, q: THREE.Quaternion, sx = 1, sy = 1, sz = 1) {
    this.mesh.position.copy(p); this.mesh.quaternion.copy(q); this.mesh.scale.set(sx, sy, sz);
  }
}
class Torus {
  mesh: THREE.Mesh;
  constructor(parent: THREE.Group, r: number, tube: number, mat: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 22), mat);
    this.mesh.castShadow = true; parent.add(this.mesh);
  }
  set(p: THREE.Vector3, q: THREE.Quaternion, s = 1) {
    this.mesh.position.copy(p); this.mesh.quaternion.copy(q); this.mesh.scale.setScalar(s);
  }
}
function ik(hip: THREE.Vector3, foot: THREE.Vector3, l1: number, l2: number, fwd: THREE.Vector3, bend = 1) {
  _d.subVectors(foot, hip); const dist = clamp(_d.length(), 0.1, (l1 + l2) * 0.999);
  const dir = _d.normalize().clone();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const perp = fwd.clone().addScaledVector(dir, -fwd.dot(dir)).normalize();
  return hip.clone().addScaledVector(dir, a).addScaledVector(perp, h * bend);
}
const frame = (yaw: number) => ({ f: V(Math.sin(yaw), 0, Math.cos(yaw)), r: V(Math.cos(yaw), 0, -Math.sin(yaw)) });
function basis(yaw: number, pitch: number, roll: number) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
  return { q, r: V(1, 0, 0).applyQuaternion(q), u: V(0, 1, 0).applyQuaternion(q), f: V(0, 0, 1).applyQuaternion(q) };
}
const local = (origin: THREE.Vector3, b: ReturnType<typeof basis>, x: number, y: number, z: number) =>
  origin.clone().addScaledVector(b.r, x).addScaledVector(b.u, y).addScaledVector(b.f, z);
const at = (root: THREE.Vector3, fr: ReturnType<typeof frame>, right: number, up: number, fwd: number) =>
  root.clone().addScaledVector(fr.r, right).add(V(0, up, 0)).addScaledVector(fr.f, fwd);
function gait(dist: number, stepLen: number, lift: number, offset: number) {
  const p = (((dist / stepLen + offset) % 1) + 1) % 1, amp = stepLen / 4;
  if (p < 0.5) return { f: amp * (1 - 4 * p), u: 0 };
  const q = (p - 0.5) * 2;
  return { f: amp * (-1 + 2 * q), u: lift * Math.sin(Math.PI * q) };
}

export interface CursedRig {
  group: THREE.Group;
  species: CursedSpeciesName;
  pose: (p: CursedPose) => void;
  dispose: () => void;
}

/* ================= WALKER (skeleton, hinged jaw) ================= */
function buildWalker(ghost: boolean): CursedRig {
  const group = new THREE.Group();
  const MAT = materials(ghost);
  const W = {
    thigh: [new Bone(group, 0.085, MAT.bone), new Bone(group, 0.085, MAT.bone)],
    shin: [new Bone(group, 0.058, MAT.bone), new Bone(group, 0.058, MAT.bone)],
    shinGlow: [new Bone(group, 0.022, MAT.glow), new Bone(group, 0.022, MAT.glow)],
    foot: [new Box(group, 0.2, 0.09, 0.38, MAT.boneShadow), new Box(group, 0.2, 0.09, 0.38, MAT.boneShadow)],
    toes: [0, 1].map(() => [0, 1, 2].map(() => new Bone(group, 0.032, MAT.bone, 0.012))),
    knee: [new Ball(group, 0.11, MAT.bone), new Ball(group, 0.11, MAT.bone)],
    hipB: [new Ball(group, 0.13, MAT.bone), new Ball(group, 0.13, MAT.bone)],
    upperArm: [new Bone(group, 0.072, MAT.bone), new Bone(group, 0.072, MAT.bone)],
    foreArm: [new Bone(group, 0.052, MAT.bone), new Bone(group, 0.052, MAT.bone)],
    hand: [new Ball(group, 0.15, MAT.boneShadow), new Ball(group, 0.15, MAT.boneShadow)],
    fingers: [0, 1].map(() => [0, 1, 2].map(() => new Bone(group, 0.03, MAT.bone, 0.01))),
    pelvis: new Ball(group, 0.3, MAT.boneShadow), torso: new Bone(group, 0.085, MAT.boneShadow, 0.07),
    vertebrae: [0, 1, 2, 3, 4].map(() => new Ball(group, 0.105, MAT.bone)),
    ribs: [0, 1, 2, 3].map(() => [0, 1].map(() => [new Bone(group, 0.038, MAT.bone), new Bone(group, 0.034, MAT.bone)])),
    clavicle: [new Bone(group, 0.04, MAT.bone), new Bone(group, 0.04, MAT.bone)],
    shoulderBlade: [new Box(group, 0.3, 0.42, 0.07, MAT.boneShadow), new Box(group, 0.3, 0.42, 0.07, MAT.boneShadow)],
    chestGlow: new Ball(group, 0.15, MAT.glow),
    neck: [new Ball(group, 0.09, MAT.bone), new Ball(group, 0.085, MAT.bone)],
    cranium: new Ball(group, 0.31, MAT.bone), face: new Box(group, 0.37, 0.36, 0.36, MAT.bone),
    brow: new Box(group, 0.44, 0.11, 0.18, MAT.boneShadow),
    socket: [new Ball(group, 0.098, MAT.socket), new Ball(group, 0.098, MAT.socket)],
    eyeL: new Ball(group, 0.04, MAT.eye), eyeR: new Ball(group, 0.04, MAT.eye),
    nose: new Box(group, 0.1, 0.18, 0.07, MAT.socket),
    cheek: [new Box(group, 0.1, 0.22, 0.3, MAT.boneShadow), new Box(group, 0.1, 0.22, 0.3, MAT.boneShadow)],
    templeCrack: [new Bone(group, 0.018, MAT.glow), new Bone(group, 0.018, MAT.glow)],
    upperTeeth: [0, 1, 2, 3, 4, 5].map(() => new Box(group, 0.04, 0.13, 0.045, MAT.tooth)),
    jaw: new Box(group, 0.31, 0.11, 0.44, MAT.boneShadow),
    lowerTeeth: [0, 1, 2, 3, 4].map(() => new Box(group, 0.038, 0.1, 0.04, MAT.tooth)),
    shoulder: [new Ball(group, 0.14, MAT.bone), new Ball(group, 0.14, MAT.bone)],
  };
  const pose = (p: CursedPose) => {
    const t = p.t;
    const unfold = p.mode === "emerging" ? ease(p.modeK) : 1;
    const yaw = 0;
    let hipH = lerp(0.35, 2.32, unfold);
    const slamK = p.mode === "slam" ? p.modeK : -1;
    if (slamK >= 0) hipH -= 0.85 * Math.sin(Math.PI * clamp((slamK - 0.45) / 0.55, 0, 1));
    const listen = p.moving || slamK >= 0 ? 0 : Math.max(0, Math.sin(t * 0.55)) ** 3;
    hipH -= 0.18 * listen;
    const fr = frame(yaw), root = V(0, hipH, 0);
    const lean = lerp(1.15, 0.42, unfold);
    const shoulderC = at(root, fr, 0, Math.cos(lean) * 1.05, Math.sin(lean) * 1.05);
    const walking = p.moving && unfold >= 1 ? { d: p.dist, step: 1.05, lift: 0.85 } : null;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const hip = at(root, fr, side * 0.3, 0, 0);
      let foot: THREE.Vector3;
      if (unfold < 1) {
        foot = at(V(0, 0, 0), fr, side * 0.42, lerp(-0.5, 0.06, unfold), lerp(-0.3, 0.1, unfold));
      } else if (walking) {
        const g = gait(walking.d, walking.step, walking.lift, i * 0.5);
        foot = at(V(0, 0, 0), fr, side * 0.34, 0.06 + g.u, g.f);
      } else foot = at(V(0, 0, 0), fr, side * 0.36, 0.06, i ? 0.18 : -0.18);
      const bend = unfold < 1 ? lerp(-1, 1, unfold) : 1; // wrong-way knees while rising
      const knee = ik(hip, foot, 1.55, 1.65, fr.f, bend);
      W.thigh[i].set(hip, knee); W.shin[i].set(knee, foot);
      W.shinGlow[i].set(knee.clone().lerp(foot, 0.25), knee.clone().lerp(foot, 0.75));
      W.knee[i].set(knee); W.hipB[i].set(hip);
      W.foot[i].set(foot.clone().addScaledVector(fr.f, 0.12), yaw, 0, 0);
      W.toes[i].forEach((toe, j) => {
        const spread = (j - 1) * 0.13;
        toe.set(
          foot.clone().addScaledVector(fr.f, 0.24).addScaledVector(fr.r, spread),
          foot.clone().addScaledVector(fr.f, 0.52 - Math.abs(j - 1) * 0.07)
            .addScaledVector(fr.r, spread * 1.7).add(V(0, -0.025, 0)));
      });
    }
    const raise = slamK >= 0 ? es(slamK, 0, 0.45) * (1 - es(slamK, 0.55, 0.72)) : 0;
    const slammed = slamK >= 0 ? es(slamK, 0.55, 0.72) * (1 - es(slamK, 0.85, 1)) : 0;
    const swing = walking ? Math.sin(walking.d / walking.step * Math.PI * 2) * 0.35 : 0;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const sh = shoulderC.clone().addScaledVector(fr.r, side * 0.48);
      let hand = at(V(0, 0, 0), fr, side * 0.85, lerp(0.25, 0.5, unfold), (i ? swing : -swing) + 0.25);
      if (raise > 0) hand = hand.lerp(at(root, fr, side * 0.7, 2.6, -0.7), raise);
      if (slammed > 0) hand = hand.lerp(at(V(0, 0, 0), fr, side * 0.45, 0.12, 1.3), slammed);
      const elbow = ik(sh, hand, 1.35, 1.45, V(0, -1, 0).addScaledVector(fr.r, side * 0.7), 1);
      W.upperArm[i].set(sh, elbow); W.foreArm[i].set(elbow, hand);
      W.hand[i].set(hand, 1, 0.72, 1.35); W.shoulder[i].set(sh);
      W.fingers[i].forEach((finger, j) => {
        const spread = (j - 1) * 0.11;
        finger.set(
          hand.clone().addScaledVector(fr.f, 0.13).addScaledVector(fr.r, spread),
          hand.clone().addScaledVector(fr.f, 0.34 - Math.abs(j - 1) * 0.05)
            .addScaledVector(fr.r, spread * 1.8).add(V(0, raise > 0.4 ? 0.08 : -0.2, 0)));
      });
    }
    W.pelvis.set(root, 1.25, 0.72, 0.82);
    W.torso.set(root, shoulderC);
    W.vertebrae.forEach((v, i) => v.set(root.clone().lerp(shoulderC, 0.12 + i * 0.2), 1.15, 0.78, 1.15));
    W.ribs.forEach((pair, i) => {
      const spineP = root.clone().lerp(shoulderC, 0.48 + i * 0.15);
      const width = 0.47 - i * 0.035;
      pair.forEach((rib, sideIndex) => {
        const side = sideIndex === 0 ? -1 : 1;
        const outer = spineP.clone().addScaledVector(fr.r, side * width).addScaledVector(fr.f, 0.16).add(V(0, 0.01, 0));
        const sternum = spineP.clone().addScaledVector(fr.f, 0.36).addScaledVector(fr.r, side * 0.15).add(V(0, -0.07, 0));
        rib[0].set(spineP, outer); rib[1].set(outer, sternum);
      });
    });
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const sh = shoulderC.clone().addScaledVector(fr.r, side * 0.48);
      W.clavicle[i].set(shoulderC.clone().addScaledVector(fr.f, 0.2), sh);
      W.shoulderBlade[i].set(
        shoulderC.clone().addScaledVector(fr.r, side * 0.3).addScaledVector(fr.f, -0.24).add(V(0, -0.08, 0)),
        yaw, 0.25, side * 0.28);
    }
    W.chestGlow.set(root.clone().lerp(shoulderC, 0.62).addScaledVector(fr.f, 0.3), 0.72, 1.15, 0.4);
    const headP = shoulderC.clone().addScaledVector(fr.f, 0.44).add(V(0, 0.34, 0));
    W.neck[0].set(shoulderC.clone().lerp(headP, 0.38), 1, 0.8, 1);
    W.neck[1].set(shoulderC.clone().lerp(headP, 0.72), 1, 0.8, 1);
    const headYaw = yaw + listen * 0.5;
    const headPitch = 0.35 + raise * -0.3;
    const headRoll = listen * 0.55;
    const hb = basis(headYaw, headPitch, headRoll);
    W.cranium.set(local(headP, hb, 0, 0.1, -0.04), 0.84, 1.08, 1.18, hb.q);
    W.face.set(local(headP, hb, 0, -0.17, 0.17), headYaw, headPitch, headRoll);
    W.brow.set(local(headP, hb, 0, 0.1, 0.29), headYaw, headPitch, headRoll);
    W.socket[0].set(local(headP, hb, -0.14, -0.02, 0.32), 1, 1.28, 0.42, hb.q);
    W.socket[1].set(local(headP, hb, 0.14, -0.02, 0.32), 1, 1.28, 0.42, hb.q);
    W.eyeL.set(local(headP, hb, -0.14, -0.02, 0.375));
    W.eyeR.set(local(headP, hb, 0.14, -0.02, 0.375));
    W.nose.set(local(headP, hb, 0, -0.2, 0.36), headYaw, headPitch, headRoll);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      W.cheek[i].set(local(headP, hb, side * 0.22, -0.16, 0.2), headYaw, headPitch, headRoll + side * 0.3);
      W.templeCrack[i].set(local(headP, hb, side * 0.25, 0.28, 0.1), local(headP, hb, side * 0.19, -0.02, 0.28));
    }
    W.upperTeeth.forEach((tooth, i) => {
      const fang = i === 0 || i === 5;
      tooth.mesh.scale.set(1, fang ? 1.55 : 1, 1);
      tooth.set(local(headP, hb, -0.14 + i * 0.056, fang ? -0.42 : -0.38, 0.32), headYaw, headPitch, headRoll);
    });
    const jawOpen = 0.08 + slammed * 0.42 + listen * Math.max(0, Math.sin(t * 18)) * 0.08;
    const jawHinge = local(headP, hb, 0, -0.4, -0.08);
    const jb = basis(headYaw, headPitch + jawOpen, headRoll);
    W.jaw.set(local(jawHinge, jb, 0, -0.05, 0.18), headYaw, headPitch + jawOpen, headRoll);
    W.lowerTeeth.forEach((tooth, i) => {
      tooth.set(local(jawHinge, jb, -0.11 + i * 0.055, 0.04, 0.36), headYaw, headPitch + jawOpen, headRoll);
    });
  };
  return { group, species: ghost ? "ghost" : "walker", pose, dispose: () => disposeGroup(group) };
}

/* ================= MAULER (four pointed spider legs) ================= */
const MAULER_LEG_UPPER = 0.95 * 5 / 3, MAULER_LEG_LOWER = 1.60 * 5 / 3;
function buildMauler(): CursedRig {
  const group = new THREE.Group();
  const MAT = materials(false);
  const M = {
    upper: [0, 1, 2, 3].map(() => new Bone(group, 0.09, MAT.bark)),
    lower: [0, 1, 2, 3].map(() => new Bone(group, 0.055, MAT.bark)),
    joint: [0, 1, 2, 3].map(() => new Ball(group, 0.11, MAT.bark2)),
    body: new Bone(group, 0.42, MAT.bark2, 0.34), shoulders: new Ball(group, 0.52, MAT.bark2), hips: new Ball(group, 0.4, MAT.bark2),
    cranium: new Ball(group, 0.44, MAT.bark),
    browPlate: [new Box(group, 0.3, 0.13, 0.5, MAT.jaw), new Box(group, 0.3, 0.13, 0.5, MAT.jaw)],
    snout: new Box(group, 0.36, 0.27, 0.78, MAT.jaw), noseSpike: new Bone(group, 0.075, MAT.boneShadow, 0.008),
    nostril: [new Box(group, 0.045, 0.03, 0.13, MAT.maw), new Box(group, 0.045, 0.03, 0.13, MAT.maw)],
    jaw: new Box(group, 0.34, 0.12, 0.86, MAT.jaw), tongue: new Ball(group, 0.16, MAT.maw),
    sockets: [0, 1].map(() => [0, 1, 2].map(() => new Ball(group, 0.085, MAT.socket))),
    eyes: [0, 1].map(() => [0, 1, 2].map(() => new Ball(group, 0.045, MAT.eye))),
    horns: [0, 1].map(() => [new Bone(group, 0.085, MAT.boneShadow, 0.045), new Bone(group, 0.045, MAT.bone, 0.006)]),
    cheekSpikes: [new Bone(group, 0.065, MAT.boneShadow, 0.006), new Bone(group, 0.065, MAT.boneShadow, 0.006)],
    upperTeeth: [0, 1].map(() => [0, 1, 2, 3].map(() => new Bone(group, 0.035, MAT.tooth, 0.004))),
    lowerTeeth: [0, 1].map(() => [0, 1, 2, 3].map(() => new Bone(group, 0.032, MAT.tooth, 0.004))),
    mandibles: [0, 1].map(() => [new Bone(group, 0.055, MAT.jaw, 0.035), new Bone(group, 0.035, MAT.boneShadow, 0.005)]),
    tendrils: [0, 1, 2, 3].map(() => [new Bone(group, 0.032, MAT.jaw, 0.02), new Bone(group, 0.018, MAT.maw, 0.004)]),
    neckSpikes: [0, 1, 2].map(() => new Bone(group, 0.07, MAT.shard, 0.006)),
    shoulderSpikes: [new Bone(group, 0.09, MAT.shard, 0.006), new Bone(group, 0.09, MAT.shard, 0.006)],
    ribs: [0, 1, 2].map(() => [0, 1].map(() => [new Bone(group, 0.036, MAT.bark2), new Bone(group, 0.03, MAT.bark2)])),
    tail: [new Bone(group, 0.09, MAT.bark), new Bone(group, 0.06, MAT.bark)],
    tailStinger: new Bone(group, 0.075, MAT.shard, 0.005),
    shards: [0, 1, 2, 3, 4].map(() => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.145, 0.44, 6), MAT.shard);
      s.castShadow = true; group.add(s); return s;
    }),
  };
  const pose = (p: CursedPose) => {
    const t = p.t, yaw = 0;
    const rise = p.mode === "emerging" ? ease(p.modeK) : 1;
    const scrape = p.mode === "scrape" ? Math.sin(Math.PI * p.modeK) : 0;
    const stun = p.mode === "stun" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const charging = p.mode === "charge";
    const headLow = charging || scrape > 0 ? 1 : stun > 0 ? 0.4 : 0.35;
    const jawOpen = 0.12 + (charging ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) * 0.75 : 0);
    const gaitMode = p.moving && rise >= 1
      ? (charging ? { step: 3.33, lift: 1.50, diag: false } : { step: 2.25, lift: 1.30, diag: true })
      : null;
    const dist = p.dist;
    const fr = frame(yaw);
    const bodyY = lerp(-1.15, 2.47, rise)
      + (gaitMode ? Math.abs(Math.sin(dist / gaitMode.step * Math.PI * 2)) * 0.18 : Math.sin(t * 2.2) * 0.02);
    const root = V(0, bodyY, 0);
    const pitch = (1 - rise) * -0.55
      + (gaitMode && !gaitMode.diag ? Math.sin(dist / gaitMode.step * Math.PI * 2) * 0.1 : 0) + stun * 0.12;
    const shC = at(root, fr, 0, 0.08 + Math.sin(pitch) * 0.4, 0.72);
    const hipC = at(root, fr, 0, 0.02 - Math.sin(pitch) * 0.4, -0.78);
    M.body.set(hipC, shC); M.shoulders.set(shC, 1.05, 0.95, 1.1); M.hips.set(hipC, 0.95, 0.9, 1);
    const legDef: [number, number, number][] = [[-0.34, 0.62, 0], [0.34, 0.62, 0.5], [-0.31, -0.68, 0.5], [0.31, -0.68, 0]];
    legDef.forEach(([side, fwdOff, off], i) => {
      const hip = at(root, fr, side, -0.12, fwdOff);
      let foot: THREE.Vector3;
      if (gaitMode) {
        const o = gaitMode.diag ? off : (fwdOff > 0 ? 0 : 0.5);
        const g = gait(dist, gaitMode.step, gaitMode.lift, o);
        foot = at(V(0, 0, 0), fr, Math.sign(side) * 1.48, 0.02 + g.u, fwdOff * 1.5 + g.f);
      } else if (scrape > 0 && i === 1) {
        const s = Math.sin(p.modeK * Math.PI * 4);
        foot = at(V(0, 0, 0), fr, Math.sign(side) * 1.48, 0.02 + Math.max(0, s) * 0.83, fwdOff * 1.5 + 0.67 - Math.max(0, -s) * 1.17);
      } else {
        const brace = stun * (fwdOff > 0 ? 0.92 : -0.83);
        foot = at(V(0, 0, 0), fr, Math.sign(side) * (1.48 + stun * 0.58), 0.02, fwdOff * 1.5 + brace + (i % 2 ? 0.2 : -0.2));
      }
      if (rise < 1) foot.y = lerp(-0.9, foot.y, rise);
      const bendDir = V(0, 1, 0).addScaledVector(fr.r, Math.sign(side) * 1.15);
      const knee = ik(hip, foot, MAULER_LEG_UPPER, MAULER_LEG_LOWER, bendDir, 1);
      M.upper[i].set(hip, knee); M.lower[i].set(knee, foot); M.joint[i].set(knee);
    });
    const shake = stun * Math.sin(t * 26) * 0.16;
    const headP = at(root, fr, shake * 0.4, 0.32 - headLow * 0.38, 1.45);
    const headYaw = yaw + shake, headPitch = headLow * 0.35, headRoll = shake * 0.6;
    const hb = basis(headYaw, headPitch, headRoll);
    const mouthOpen = jawOpen + scrape * 0.16 + Math.max(0, Math.sin(t * 6.5)) * 0.035;
    M.cranium.set(local(headP, hb, 0, 0.03, -0.08), 0.78, 0.84, 1.28, hb.q);
    M.snout.set(local(headP, hb, 0, -0.1, 0.58), headYaw, headPitch, headRoll);
    M.noseSpike.set(local(headP, hb, 0, 0.08, 0.78), local(headP, hb, 0, 0.3, 1.08));
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      M.browPlate[i].set(local(headP, hb, side * 0.24, 0.27, 0.18), headYaw, headPitch - 0.18, headRoll + side * 0.42);
      M.nostril[i].set(local(headP, hb, side * 0.11, 0.06, 0.9), headYaw, headPitch, headRoll);
      const eyeAt: [number, number, number, number][] = [[0.3, 0.13, 0.42, 1], [0.34, 0.2, 0.12, 0.72], [0.32, 0.3, -0.16, 0.5]];
      eyeAt.forEach(([ex, ey, ez, es2], j) => {
        M.sockets[i][j].set(local(headP, hb, side * ex, ey, ez), 0.55 * es2, es2, es2, hb.q);
        M.eyes[i][j].set(local(headP, hb, side * (ex + 0.045 * es2), ey, ez + 0.035), es2, es2, es2);
      });
      M.horns[i][0].set(local(headP, hb, side * 0.27, 0.34, -0.02), local(headP, hb, side * 0.58, 0.48, -0.48));
      M.horns[i][1].set(local(headP, hb, side * 0.58, 0.48, -0.48), local(headP, hb, side * 0.72, 0.78, -0.78));
      M.cheekSpikes[i].set(local(headP, hb, side * 0.34, -0.08, -0.12), local(headP, hb, side * 0.68, -0.2, -0.5));
      M.upperTeeth[i].forEach((tooth, j) => {
        const z = 0.94 - j * 0.2, len = j === 0 ? 0.34 : 0.22 - j * 0.025;
        tooth.set(local(headP, hb, side * 0.16, -0.22, z), local(headP, hb, side * 0.19, -0.22 - len, z + 0.035));
      });
      const mandBase = local(headP, hb, side * 0.3, -0.3, 0.02);
      const mandMid = local(headP, hb, side * (0.48 + mouthOpen * 0.22), -0.42 - mouthOpen * 0.1, 0.48);
      const mandTip = local(headP, hb, side * (0.3 + mouthOpen * 0.3), -0.34 - mouthOpen * 0.18, 0.98);
      M.mandibles[i][0].set(mandBase, mandMid); M.mandibles[i][1].set(mandMid, mandTip);
    }
    const jawHinge = local(headP, hb, 0, -0.3, -0.05);
    const jb = basis(headYaw, headPitch + mouthOpen, headRoll);
    M.jaw.set(local(jawHinge, jb, 0, -0.04, 0.42), headYaw, headPitch + mouthOpen, headRoll);
    M.tongue.set(local(jawHinge, jb, 0, 0.05, 0.48 + mouthOpen * 0.18), 0.72, 0.3, 1.65 + mouthOpen * 0.9, jb.q);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      M.lowerTeeth[i].forEach((tooth, j) => {
        const z = 0.82 - j * 0.2, len = j === 0 ? 0.27 : 0.18 - j * 0.02;
        tooth.set(local(jawHinge, jb, side * 0.14, 0.02, z), local(jawHinge, jb, side * 0.17, 0.02 + len, z - 0.025));
      });
    }
    M.tendrils.forEach((tendril, i) => {
      const side = i % 2 ? 1 : -1, back = Math.floor(i / 2) * 0.24;
      const sway = Math.sin(t * 3.7 + i * 1.7) * 0.09;
      const base = local(headP, hb, side * 0.24, -0.38, 0.22 - back);
      const mid = base.clone().add(V(sway, -0.27, 0)).addScaledVector(fr.r, side * 0.08);
      const tip = mid.clone().add(V(-sway * 1.6, -0.25, 0)).addScaledVector(fr.f, 0.08);
      tendril[0].set(base, mid); tendril[1].set(mid, tip);
    });
    M.neckSpikes.forEach((spike, i) => {
      const base = at(root, fr, 0, 0.48, 1.02 - i * 0.24);
      spike.set(base, base.clone().add(V(0, 0.42 - i * 0.06, 0)).addScaledVector(fr.f, -0.24));
    });
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const base = shC.clone().addScaledVector(fr.r, side * 0.42).add(V(0, 0.3, 0));
      M.shoulderSpikes[i].set(base, base.clone().addScaledVector(fr.r, side * 0.34).add(V(0, 0.48, 0)).addScaledVector(fr.f, -0.18));
    }
    M.ribs.forEach((pair, i) => {
      const spineP = hipC.clone().lerp(shC, 0.42 + i * 0.22);
      pair.forEach((rib, sideIndex) => {
        const side = sideIndex === 0 ? -1 : 1;
        const outer = spineP.clone().addScaledVector(fr.r, side * 0.52).add(V(0, -0.18, 0));
        const under = spineP.clone().addScaledVector(fr.r, side * 0.2).add(V(0, -0.52, 0));
        rib[0].set(spineP.clone().add(V(0, 0.3, 0)), outer); rib[1].set(outer, under);
      });
    });
    const tailBase = at(root, fr, 0, 0.16, -1.15);
    const tailMid = at(root, fr, Math.sin(t * 3) * 0.08, 0.3, -1.85);
    const tailTip = at(root, fr, Math.sin(t * 3 - 0.7) * 0.16, 0.42, -2.45);
    M.tail[0].set(tailBase, tailMid); M.tail[1].set(tailMid, tailTip);
    M.tailStinger.set(tailTip, tailTip.clone().addScaledVector(fr.f, -0.42).add(V(Math.sin(t * 3 - 1.2) * 0.08, 0.22, 0)));
    M.shards.forEach((s, i) => {
      const k = i / 4, pp = hipC.clone().lerp(shC, k);
      s.position.set(pp.x, pp.y + 0.54 - Math.abs(k - 0.5) * 0.15, pp.z);
      s.rotation.set(0.5, yaw, 0);
    });
  };
  return { group, species: "mauler", pose, dispose: () => disposeGroup(group) };
}

/* ================= WORM (Tremors wave, ring mouth) ================= */
const WORM_SEGS = 9;
function buildWorm(): CursedRig {
  const group = new THREE.Group();
  const MAT = materials(false);
  const WR = {
    segs: Array.from({ length: WORM_SEGS }, (_, i) => new Ball(group, 0.46 - i * 0.032, i % 2 ? MAT.bark : MAT.bark2)),
    // No belly seam: the glowing line under the segments
    // read as a blue stripe and is hidden (Nigel, 2026-12-16).
    spines: Array.from({ length: WORM_SEGS }, () => new Bone(group, 0.07, MAT.shard, 0.006)),
    gills: Array.from({ length: WORM_SEGS }, () => [new Bone(group, 0.028, MAT.glow), new Bone(group, 0.028, MAT.glow)]),
    head: new Ball(group, 0.52, MAT.bark),
    brow: [new Box(group, 0.34, 0.12, 0.42, MAT.jaw), new Box(group, 0.34, 0.12, 0.42, MAT.jaw)],
    mouthRing: new Torus(group, 0.34, 0.1, MAT.maw),
    mawDisc: new Ball(group, 0.3, MAT.socket),
    throatGlow: new Ball(group, 0.17, MAT.glow),
    petalJaws: [0, 1, 2, 3].map(() => [new Bone(group, 0.09, MAT.jaw, 0.05), new Bone(group, 0.05, MAT.boneShadow, 0.006)]),
    ringTeeth: Array.from({ length: 12 }, () => new Bone(group, 0.035, MAT.tooth, 0.004)),
    pits: [0, 1, 2].map(() => [new Ball(group, 0.055, MAT.eye), new Ball(group, 0.055, MAT.eye)]),
    cheekSpines: [0, 1].map(() => [new Bone(group, 0.06, MAT.boneShadow, 0.006), new Bone(group, 0.05, MAT.boneShadow, 0.006)]),
    mound: new Ball(group, 0.7, MAT.mound),
    rippleMounds: [0, 1, 2, 3, 4].map(() => new Ball(group, 0.62, MAT.mound)),
  };
  const pose = (p: CursedPose) => {
    const t = p.t, yaw = 0;
    const emerge = p.mode === "emerging" ? ease(p.modeK) : 1;
    const buried = p.mode === "burrow" ? 1 : 0;
    const erupt = p.mode === "erupt";
    const arch = p.mode === "emerging" ? Math.sin(emerge * Math.PI * 0.85) * 1.5
      : erupt ? 1.15 + Math.sin(t * 2.4) * 0.18
      : buried ? 0 : 0.55 + Math.sin(t * 3.2) * 0.3;
    const mouth = erupt ? 0.55 + Math.sin(t * 5) * 0.2 : p.mode === "emerging" ? 0.3 + emerge * 0.5 : 0.35;
    const sway = Math.sin(t * 5) * 0.35;
    const fr = frame(yaw);
    const headP = V(0, 0.42 + arch - buried * 1.5, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < WORM_SEGS; i++) {
      // Segments pulled closer and the wave phase stretched
      // (Nigel, 2026-12-16): neighbours stay overlapped as
      // one body instead of separating into loose balls.
      const back = i * 0.4;
      const emergeI = clamp(emerge * WORM_SEGS - i, 0, 1);
      const wavePhase = t * 6.4 - i * 0.72;
      const waveAmp = (1 - buried * 0.55) * (0.44 + Math.min(arch, 1) * 0.12);
      const wave = Math.sin(wavePhase) * waveAmp + sway * Math.sin(i * 0.6) * 0.3;
      const lift = arch * Math.max(0, 1 - i * 0.22) * (i === 0 ? 1 : 0.82);
      const pp = headP.clone().addScaledVector(fr.f, -back).addScaledVector(fr.r, wave);
      const waveLift = Math.max(0, Math.sin(wavePhase + 0.7)) * 0.52 * (1 - buried)
        + Math.sin(wavePhase) * 0.1 * (1 - buried);
      pp.y = 0.4 + lift + waveLift - buried * 1.5 - (1 - emergeI) * 1.6;
      if (i === 0) { pp.copy(headP); pp.y -= (1 - emergeI) * 1.6; }
      pts.push(pp);
    }
    pts.forEach((pp, i) => {
      const squash = 1 - buried * 0.2;
      const surge = 1 + Math.sin(t * 6.4 - i * 0.72) * 0.13 * (1 - buried);
      WR.segs[i].set(pp, surge, 0.88 * squash / surge, 1.42);
      const spineBase = pp.clone().add(V(0, 0.34 - i * 0.02, 0));
      WR.spines[i].set(spineBase, spineBase.clone().add(V(0, 0.34 - i * 0.025, 0)).addScaledVector(fr.f, -0.2));
      for (let s = 0; s < 2; s++) {
        const side = s ? 1 : -1, r = 0.42 - i * 0.03;
        WR.gills[i][s].set(
          pp.clone().addScaledVector(fr.r, side * r).add(V(0, 0.1, 0)).addScaledVector(fr.f, 0.12),
          pp.clone().addScaledVector(fr.r, side * r).add(V(0, -0.14, 0)).addScaledVector(fr.f, -0.1));
      }
    });
    const hp = pts[0];
    const headPitch = clamp(-arch * 0.34 + buried * 0.5, -0.85, 0.6);
    const hb = basis(yaw, headPitch, sway * 0.25);
    WR.head.set(local(hp, hb, 0, 0.02, 0.05), 0.95, 0.9, 1.25, hb.q);
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      WR.brow[s].set(local(hp, hb, side * 0.26, 0.34, 0.28), yaw, headPitch - 0.25, side * 0.4);
      WR.pits.forEach((pair, j) => {
        pair[s].set(local(hp, hb, side * (0.4 - j * 0.05), 0.2 - j * 0.13, 0.42 - j * 0.24));
      });
      WR.cheekSpines[s][0].set(local(hp, hb, side * 0.44, -0.05, 0.1), local(hp, hb, side * 0.85, -0.22, -0.35));
      WR.cheekSpines[s][1].set(local(hp, hb, side * 0.42, -0.24, -0.05), local(hp, hb, side * 0.78, -0.5, -0.42));
    }
    const mouthC = local(hp, hb, 0, -0.04, 0.62);
    WR.mouthRing.set(mouthC, hb.q, 0.8 + mouth * 0.45);
    WR.mawDisc.set(local(hp, hb, 0, -0.04, 0.52), 0.85 + mouth * 0.3, 0.85 + mouth * 0.3, 0.35, hb.q);
    WR.throatGlow.set(local(hp, hb, 0, -0.04, 0.58), 0.7 + mouth * 0.5, 0.7 + mouth * 0.5, 0.4, hb.q);
    WR.petalJaws.forEach((jaw, j) => {
      const a = j * Math.PI / 2 + Math.PI / 4;
      const rx = Math.cos(a), ry = Math.sin(a), open = 0.35 + mouth * 0.75;
      jaw[0].set(
        local(hp, hb, rx * 0.3, -0.04 + ry * 0.3, 0.55),
        local(hp, hb, rx * (0.3 + open * 0.34), -0.04 + ry * (0.3 + open * 0.34), 0.82));
      jaw[1].set(
        local(hp, hb, rx * (0.3 + open * 0.34), -0.04 + ry * (0.3 + open * 0.34), 0.82),
        local(hp, hb, rx * (0.3 + open * 0.5), -0.04 + ry * (0.3 + open * 0.5), 1.12 - mouth * 0.18));
    });
    WR.ringTeeth.forEach((tooth, j) => {
      const a = j / 12 * Math.PI * 2, rx = Math.cos(a), ry = Math.sin(a), rr = 0.3 + mouth * 0.14;
      tooth.set(local(hp, hb, rx * rr, -0.04 + ry * rr, 0.72),
        local(hp, hb, rx * rr * 0.45, -0.04 + ry * rr * 0.45, 0.95));
    });
    // Burrow ripple: a train of humps rolls along its path.
    const moundK = buried;
    WR.mound.set(V(0, 0.02 - (1 - moundK) * 0.9, 0), 1.3, 0.55 * moundK + 0.001, 1.0);
    WR.rippleMounds.forEach((m, i) => {
      const back = (i + 1) * 0.78;
      const px = Math.sin(t * 6.4 - i * 1.05) * 0.3, pz = -back;
      const hump = moundK * (0.35 + 0.65 * Math.max(0, Math.sin(t * 6.4 - i * 1.05 + 0.7)));
      m.set(V(px, 0.02 - (1 - hump) * 0.85, pz), 0.98 - i * 0.08, 0.85 * hump + 0.001, 0.8 - i * 0.06);
    });
  };
  return { group, species: "worm", pose, dispose: () => disposeGroup(group) };
}

/* ================= MOTH (cosmic elk, v4 snoutless) ================= */
function tatteredWingGeometry() {
  const pts: [number, number][] = [
    [0, 0.25], [0.7, 0.95], [1.6, 1.35], [2.6, 1.45], [3.55, 1.05],
    [3.15, 0.55], [3.7, 0.18], [3.0, -0.05], [3.35, -0.62], [2.55, -0.5],
    [2.75, -1.15], [1.95, -0.82], [1.9, -1.5], [1.25, -1.02],
    [1.05, -1.62], [0.55, -0.95], [0.28, -1.35], [0, -0.55],
  ];
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  for (const [hx, hy, hr] of [[1.5, 0.45, 0.22], [2.45, -0.15, 0.3], [1.15, -0.55, 0.16], [2.9, 0.55, 0.15]] as const) {
    const hole = new THREE.Path();
    hole.absarc(hx, hy, hr, 0, Math.PI * 2, true);
    sh.holes.push(hole);
  }
  return new THREE.ShapeGeometry(sh, 6);
}
function buildMoth(): CursedRig {
  const group = new THREE.Group();
  const MAT = materials(false);
  const T = textures();
  const wingMats = [0, 1].map(() => new THREE.MeshStandardMaterial({
    map: T.wing, bumpMap: T.wing, bumpScale: 0.28,
    color: 0x1d7a72, emissive: 0x0e6a72, emissiveIntensity: 0.95, roughness: 0.38,
    metalness: 0.42, side: THREE.DoubleSide, transparent: true, opacity: 0.96, flatShading: true,
  }));
  const MT = {
    abdomen: [0, 1, 2, 3, 4].map(i => new Ball(group, 0.30 - i * 0.035, i % 2 ? MAT.bark2 : MAT.bark)),
    thorax: new Ball(group, 0.42, MAT.bark2), chestGlow: new Ball(group, 0.15, MAT.glow),
    neck: new Bone(group, 0.105, MAT.elk, 0.082),
    head: new Ball(group, 0.225, MAT.elk), jaw: new Ball(group, 0.115, MAT.elkDark),
    browPlates: [new Facet(group, 0.17, 0.055, 0.3, MAT.elkDark), new Facet(group, 0.17, 0.055, 0.3, MAT.elkDark)],
    cheekPlates: [new Facet(group, 0.055, 0.24, 0.42, MAT.elkDark), new Facet(group, 0.055, 0.24, 0.42, MAT.elkDark)],
    foreheadRidge: new Facet(group, 0.09, 0.16, 0.3, MAT.elkDark),
    chinSpike: new Bone(group, 0.035, MAT.elkDark, 0.006),
    eyes: [new Ball(group, 0.055, MAT.eye), new Ball(group, 0.055, MAT.eye)],
    extraEyes: Array.from({ length: 12 }, () => new Ball(group, 0.038, MAT.eye)),
    wingEyes: [0, 1].map(() => [0, 1, 2].map(() => new Ball(group, 0.11, MAT.eye))),
    sockets: [new Ball(group, 0.09, MAT.socket), new Ball(group, 0.09, MAT.socket)],
    ears: [new Ball(group, 0.115, MAT.elkDark), new Ball(group, 0.115, MAT.elkDark)],
    antlers: [0, 1].map(() => Array.from({ length: 11 }, () => new Bone(group, 0.043, MAT.antler, 0.037, 14))),
    antlerJoints: [0, 1].map(() => Array.from({ length: 12 }, () => new Ball(group, 0.043, MAT.antler))),
    tongue: [0, 1, 2].map(() => new Bone(group, 0.028, MAT.maw, 0.014)),
    wings: [0, 1].map(i => {
      const m = new THREE.Mesh(tatteredWingGeometry(), wingMats[i]);
      m.castShadow = true; group.add(m); return m;
    }),
    veins: [0, 1].map(() => [0, 1, 2, 3, 4].map(() => new Bone(group, 0.017, MAT.glow))),
    tendrils: [0, 1, 2, 3, 4, 5].map(() => [new Bone(group, 0.03, MAT.jaw, 0.018), new Bone(group, 0.017, MAT.maw, 0.004)]),
    lightMotes: Array.from({ length: 26 }, () => new Ball(group, 0.045, MAT.bastionCore)),
  };
  const pose = (p: CursedPose) => {
    const t = p.t, yaw = 0;
    const rise = p.mode === "emerging" ? ease(p.modeK) : 1;
    const drink = p.mode === "drink" ? 1 : 0;
    const webTell = p.mode === "webtell" ? ease(p.modeK) : 0;
    const fold = p.mode === "emerging" ? 1 - es(p.modeK, 0.15, 0.85)
      : drink * 0.35 + webTell * 0.85;
    // Hover height is the seat's (group z); rig root = thorax.
    const root = V(0, lerp(-1.9, 0, rise) + Math.sin(t * 2.4) * 0.2 - webTell * 0.55, 0);
    const fr = frame(yaw);
    const FLAP_RATE = 0.25; // v4: quarter-speed flap
    const beat = Math.sin(t * 9.5 * FLAP_RATE) * (0.3 + 0.5 * Math.max(0, Math.sin(t * 1.5))) * (1 - drink * 0.65);
    const flap = beat * (1 - fold * 0.75) + fold * -0.45 + drink * 0.25;
    MT.thorax.set(root, 0.55, 1.45, 0.7);
    MT.chestGlow.set(root.clone().addScaledVector(fr.f, 0.3).add(V(0, 0.08, 0)), 0.75, 1.5, 0.45);
    MT.abdomen.forEach((segm, i) => {
      const pp = root.clone().addScaledVector(fr.f, -(0.18 + i * 0.17))
        .add(V(0, -0.52 - i * 0.34 + Math.sin(t * 3.1 - i * 0.9) * 0.05, 0));
      segm.set(pp, 0.68, 1.08, 0.74);
    });
    const headP = root.clone().addScaledVector(fr.f, 0.58).add(V(0, 1.02 - drink * 0.16, 0));
    MT.neck.set(root.clone().add(V(0, 0.42, 0)), headP.clone().addScaledVector(fr.f, -0.12).add(V(0, -0.12, 0)));
    const headPitch = 0.32 + drink * 0.42 + webTell * -0.3;
    const hb = basis(yaw, headPitch, Math.sin(t * 2.0) * 0.06);
    MT.head.set(local(headP, hb, 0, 0.04, -0.03), 0.78, 1.08, 1.22, hb.q);
    MT.jaw.set(local(headP, hb, 0, -0.23 - webTell * 0.09, 0.06), 0.52, 0.42, 0.95, hb.q);
    MT.foreheadRidge.set(local(headP, hb, 0, 0.2, 0.02), hb.q);
    MT.chinSpike.set(local(headP, hb, 0, -0.27 - webTell * 0.09, 0.16),
      local(headP, hb, 0, -0.46 - webTell * 0.12, 0.06));
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      MT.browPlates[s].set(local(headP, hb, side * 0.13, 0.17, 0.1), hb.q);
      MT.cheekPlates[s].set(local(headP, hb, side * 0.16, -0.06, 0.0), hb.q);
      MT.sockets[s].set(local(headP, hb, side * 0.155, 0.1, 0.13), 0.66, 1.0, 0.9, hb.q);
      MT.eyes[s].set(local(headP, hb, side * 0.19, 0.1, 0.18), 0.85, 0.85, 0.85);
      MT.ears[s].set(local(headP, hb, side * 0.27, 0.12, -0.1), 1.45, 0.48, 0.72, hb.q);
      const beam = ([
        [0.12, 0.23, -0.05], [0.3, 0.45, -0.12], [0.5, 0.7, -0.22],
        [0.68, 0.96, -0.36], [0.82, 1.2, -0.53], [0.92, 1.42, -0.72],
        [0.97, 1.61, -0.92],
      ] as const).map(([bx, by, bz]) => local(headP, hb, side * bx, by, bz));
      for (let j = 0; j < 6; j++) MT.antlers[s][j].set(beam[j], beam[j + 1]);
      const tineTips = ([
        [0.34, 0.72, 0.14], [0.55, 0.98, 0.04], [0.74, 1.24, -0.1],
        [0.88, 1.48, -0.28], [1.0, 1.74, -0.62],
      ] as const).map(([tx, ty, tz]) => local(headP, hb, side * tx, ty, tz));
      const tineBases = [beam[1], beam[2], beam[3], beam[4], beam[5]];
      for (let j = 0; j < 5; j++) {
        MT.antlers[s][6 + j].set(tineBases[j], tineTips[j]);
        MT.antlers[s][6 + j].mesh.scale.x = MT.antlers[s][6 + j].mesh.scale.z = 0.76;
      }
      [...beam, ...tineTips].forEach((pp, j) => {
        const js = j < 7 ? 1 : 0.76;
        MT.antlerJoints[s][j].set(pp, js, js, js);
      });
    }
    const eyeSpots: [number, number, number, number][] = [
      [0, 0.29, 0.19, 1.15], [-0.115, 0.26, 0.2, 0.85], [0.115, 0.26, 0.2, 0.85],
      [-0.225, 0.21, 0.08, 0.8], [0.225, 0.21, 0.08, 0.8],
      [-0.25, 0.01, 0.2, 0.95], [0.25, 0.01, 0.2, 0.95],
      [-0.2, -0.16, 0.16, 0.7], [0.2, -0.16, 0.16, 0.7],
      [-0.095, 0.35, 0.01, 0.75], [0.095, 0.35, 0.01, 0.75], [0, 0.39, -0.12, 0.9],
    ];
    MT.extraEyes.forEach((eye, i) => {
      const [ex, ey, ez, es2] = eyeSpots[i];
      const blink = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.7 + i * 1.31));
      eye.set(local(headP, hb, ex, ey, ez), es2, es2 * blink, es2);
    });
    const mouthP = local(headP, hb, 0, -0.22, 0.22);
    const crown = p.drinkTarget ?? mouthP.clone().addScaledVector(fr.f, 2.2).add(V(0, 0.4, 0));
    let tp = mouthP.clone();
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) / 3;
      const curled = mouthP.clone().addScaledVector(fr.f, 0.22 * k).add(V(0, -0.3 * k + Math.sin(k * 4) * 0.06, 0));
      const reaching = mouthP.clone().lerp(crown, k * 0.82)
        .add(V(0, Math.sin(k * Math.PI) * -0.35, Math.sin(t * 7 + k * 5) * 0.05));
      const next = curled.lerp(reaching, drink);
      MT.tongue[j].set(tp, next); tp = next;
    }
    MT.lightMotes.forEach((mote, i) => {
      if (drink <= 0.02) { mote.set(V(0, -50, 0)); return; }
      const k = ((t * 0.55 + i / MT.lightMotes.length) % 1);
      const pp = crown.clone().lerp(mouthP, k);
      pp.y += Math.sin(k * Math.PI) * -0.3 + Math.sin(t * 9 + i * 2.4) * 0.07;
      pp.z += Math.cos(t * 7 + i * 1.7) * 0.09 * Math.sin(k * Math.PI);
      const sc = drink * (0.5 + k * 0.9);
      mote.set(pp, sc, sc, sc);
    });
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      const shoulder = root.clone().addScaledVector(fr.r, side * 0.22).add(V(0, 0.38, 0)).addScaledVector(fr.f, -0.34);
      const flapA = clamp(flap, -0.8, 1.0) * 0.85 + 0.12;
      const spanDir = fr.r.clone().multiplyScalar(side * Math.cos(flapA))
        .add(V(0, Math.sin(flapA), 0)).addScaledVector(fr.f, -fold * 0.55).normalize();
      const chordDir = fr.f.clone().add(V(0, 0.18 - fold * 0.2, 0)).normalize();
      const normal = new THREE.Vector3().crossVectors(spanDir, chordDir).normalize();
      const chord2 = new THREE.Vector3().crossVectors(normal, spanDir).normalize();
      const m = new THREE.Matrix4().makeBasis(spanDir, chord2, normal);
      MT.wings[s].position.copy(shoulder);
      MT.wings[s].quaternion.setFromRotationMatrix(m);
      MT.wings[s].scale.setScalar(1.08);
      const hue = 0.48 + 0.13 * Math.sin(t * 1.9 + s * 0.35 + flap * 1.6);
      wingMats[s].color.setHSL(hue, 0.52, 0.21);
      wingMats[s].emissive.setHSL((hue + 0.12) % 1, 0.8, 0.17);
      wingMats[s].emissiveIntensity = 0.62 + drink * 0.85 + Math.max(0, flap) * 0.35;
      ([[1.35, 0.55, 0.8], [2.25, -0.05, 1.05], [1.7, -0.72, 0.65]] as const).forEach(([sp, ch, sc], j) => {
        const blink = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.1 + j * 1.7 + s * 2.2));
        MT.wingEyes[s][j].set(
          shoulder.clone().addScaledVector(spanDir, sp * 1.08)
            .addScaledVector(chord2, ch * 1.08).addScaledVector(normal, 0.045),
          sc, sc * blink, 0.35);
      });
      for (let j = 0; j < 5; j++) {
        const spread = 0.75 - j * 0.42;
        const tip = shoulder.clone().addScaledVector(spanDir, (2.5 + (j % 2) * 0.75) * 1.18)
          .addScaledVector(chord2, spread * 1.18).addScaledVector(normal, 0.03);
        MT.veins[s][j].set(shoulder.clone().addScaledVector(normal, 0.03), tip);
      }
    }
    MT.tendrils.forEach((tendril, i) => {
      const side = (i % 3 - 1) * 0.2, drop = Math.floor(i / 3) * 0.5;
      const base = root.clone().addScaledVector(fr.r, side).addScaledVector(fr.f, -0.25)
        .add(V(0, -0.85 - drop, 0));
      const swayT = Math.sin(t * 3.3 + i * 1.4) * 0.1;
      const mid = base.clone().add(V(swayT, -0.55, 0));
      const tip = mid.clone().add(V(-swayT * 1.5, -0.52, 0)).addScaledVector(fr.f, 0.1);
      tendril[0].set(base, mid); tendril[1].set(mid, tip);
    });
  };
  return { group, species: "moth", pose, dispose: () => disposeGroup(group) };
}

/* ================= CREEPER (ink mass, chaotic spider legs) =================
 * The kept beetle (Nigel, 2026-12-16: "we need to call it
 * the creeper") — built by mistake from the old AI-generated
 * fray image (quarantined), kept on its own merits. NOT the
 * Fray; the true Fray is buildFray below, from his flipbook.
 * Ported faithfully from the approved example
 * (src/creeper.js): overlapping ink lobes with gold-fleck wash,
 * raked back spikes, dripping belly, amber eyes in sockets,
 * splatter motes, eight three-segment pointed legs each on
 * its own freq/phase with foot jitter, knees high. Modes:
 * emerging = rises out of the ink; coil = twitching gather;
 * lunge = front legs stab forward; recoil = shakes ink off. */
const hashN = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
let INK_TEX: THREE.Texture | null = null;
function inkTexture() {
  if (INK_TEX) return INK_TEX;
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#17191c"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = hashN(i, 1) * 256, y = hashN(i, 2) * 256, r = 4 + hashN(i, 3) * 42;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = hashN(i, 4) > 0.5 ? "58,62,68" : "8,9,11";
    gr.addColorStop(0, `rgba(${tone},${0.16 + hashN(i, 5) * 0.2})`);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(212,175,55,${0.25 + hashN(i, 9) * 0.6})`;
    g.fillRect(hashN(i, 6) * 256, hashN(i, 7) * 256, 1.6, 1.6);
  }
  const tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.colorSpace = THREE.SRGBColorSpace;
  INK_TEX = tx; return tx;
}
let CREEPER_MATS: Mats | null = null;
function creeperMaterials(): Mats {
  if (CREEPER_MATS) return CREEPER_MATS;
  const inkTex = inkTexture();
  CREEPER_MATS = {
    ink: new THREE.MeshStandardMaterial({ map: inkTex, color: 0x9aa0a6, roughness: 0.88, metalness: 0.02 }),
    inkDark: new THREE.MeshStandardMaterial({ map: inkTex, color: 0x6d7278, roughness: 0.7 }),
    leg: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5, metalness: 0.15 }),
    gold: new THREE.MeshStandardMaterial({ color: 0x8a6a1c, emissive: 0xd4af37, emissiveIntensity: 0.85, roughness: 0.35, metalness: 0.7 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x2a1a05, emissive: 0xffa51f, emissiveIntensity: 2.6, roughness: 0.3 }),
    socket: new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 1 }),
  };
  return CREEPER_MATS;
}
const CREEPER_LOBES: [number, number, number, number][] = [
  [1.55, 0.02, 0.42, 0.9], [1.05, 0.14, 0.58, 1.0], [0.4, 0.24, 0.72, 1.05],
  [-0.35, 0.28, 0.78, 1.0], [-1.05, 0.22, 0.7, 0.95], [-1.6, 0.3, 0.52, 0.9],
  [-1.95, 0.42, 0.36, 0.85], [-1.35, -0.28, 0.5, 0.8], [-0.5, -0.36, 0.58, 0.78],
  [0.45, -0.3, 0.52, 0.8], [1.15, -0.18, 0.42, 0.85],
];
function buildCreeper(): CursedRig {
  const group = new THREE.Group();
  const MAT = creeperMaterials();
  const F = {
    lobes: CREEPER_LOBES.map(() => new Ball(group, 1, MAT.ink, 22, 16)),
    spikes: Array.from({ length: 11 }, () => new Bone(group, 0.075, MAT.leg, 0.004)),
    drips: Array.from({ length: 9 }, () => new Bone(group, 0.045, MAT.inkDark, 0.006)),
    splats: Array.from({ length: 26 }, (_, i) =>
      new Ball(group, 0.02 + hashN(i, 3) * 0.035, i % 3 ? MAT.inkDark : MAT.gold, 6, 5)),
    eyeL: new Ball(group, 0.075, MAT.eye), eyeR: new Ball(group, 0.075, MAT.eye),
    sockL: new Ball(group, 0.115, MAT.socket), sockR: new Ball(group, 0.115, MAT.socket),
    browL: new Bone(group, 0.035, MAT.inkDark, 0.01), browR: new Bone(group, 0.035, MAT.inkDark, 0.01),
    legs: Array.from({ length: 8 }, (_, i) => ({
      side: i % 2 ? 1 : -1, row: Math.floor(i / 2),
      segs: [new Bone(group, 0.062, MAT.leg), new Bone(group, 0.045, MAT.leg), new Bone(group, 0.03, MAT.leg, 0.003)],
      joint: new Ball(group, 0.085, MAT.leg, 8, 6), joint2: new Ball(group, 0.06, MAT.leg, 8, 6),
      freq: 2.6 + hashN(i, 11) * 2.4, phase: hashN(i, 12) * Math.PI * 2, jitter: hashN(i, 13) * 10,
    })),
  };
  const pose = (p: CursedPose) => {
    const t = p.t;
    const bodyK = p.mode === "emerging" ? ease(p.modeK) : 1;
    const lunge = p.mode === "lunge" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const recoil = p.mode === "recoil" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const coil = p.mode === "coil" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const twitch = coil > 0 ? Math.sin(t * 34) * 0.05 * coil : 0;
    const scuttle = p.moving ? 1.6 : 0.25;
    const bob = Math.sin(t * 9.3) * 0.05 * (0.4 + scuttle) + Math.sin(t * 23.7) * 0.02;
    const root = V(0, lerp(0.15, 1.28, bodyK) + bob - recoil * 0.18 - coil * 0.12, 0);
    const yaw = Math.sin(t * 2.1) * 0.06 + twitch;
    const pitch = Math.sin(t * 7.7) * 0.045 * (0.5 + scuttle) - lunge * 0.38 + recoil * 0.3 + coil * 0.14;
    const roll = Math.sin(t * 8.9 + 1.3) * 0.07 * (0.5 + scuttle) + recoil * Math.sin(t * 26) * 0.06;
    const b = basis(yaw, pitch, roll);
    const atF = (r: number, u: number, f: number) => local(root, b, r, u, f);
    const squash = 1 + Math.sin(t * 11.3) * 0.05 + lunge * 0.22 - recoil * 0.12 - coil * 0.08;
    F.lobes.forEach((lobe, i) => {
      const [along, u, r, sq] = CREEPER_LOBES[i];
      const wob = Math.sin(t * 6.1 + i * 1.7) * 0.035;
      lobe.set(atF(wob, u + Math.sin(t * 8.3 + i) * 0.03, along),
        r * bodyK * (2 - squash) * 1.02, r * bodyK * sq * 0.88, r * bodyK * squash * 1.3, b.q);
    });
    F.spikes.forEach((spike, i) => {
      const along = 1.35 - i * 0.33, h = (0.34 + Math.sin(i / 10 * Math.PI) * 0.5) * bodyK * (1 + coil * 0.25);
      const base = atF(Math.sin(i * 2.4) * 0.16, 0.62 - Math.abs(along) * 0.1, along);
      spike.set(base, base.clone().addScaledVector(b.u, h).addScaledVector(b.f, -h * 0.55)
        .addScaledVector(b.r, Math.sin(t * 13 + i * 2.1) * 0.05));
    });
    F.drips.forEach((drip, i) => {
      const along = 1.1 - i * 0.3;
      const base = atF(Math.sin(i * 3.1) * 0.3, -0.62, along);
      const len = (0.3 + hashN(i, 5) * 0.45 + Math.sin(t * 5.7 + i * 2.3) * 0.12) * bodyK;
      drip.set(base, base.clone().add(V(Math.sin(t * 4 + i) * 0.05, -len, 0)));
    });
    for (const side of [-1, 1]) {
      const sock = side < 0 ? F.sockL : F.sockR, eye = side < 0 ? F.eyeL : F.eyeR;
      const brow = side < 0 ? F.browL : F.browR;
      sock.set(atF(side * 0.34, 0.18, 1.78), bodyK, bodyK * 0.85, bodyK * 0.6, b.q);
      eye.set(atF(side * 0.36, 0.16, 1.86), bodyK, bodyK, bodyK, b.q);
      brow.set(atF(side * 0.14, 0.38, 1.72), atF(side * 0.52, 0.3, 1.66));
    }
    F.splats.forEach((s, i) => {
      const cyc = (t * (0.24 + hashN(i, 8) * 0.2) + hashN(i, 9)) % 1;
      const back = -1.6 - cyc * 2.2;
      const k = bodyK * (1 - cyc * 0.6);
      s.set(atF(Math.sin(i * 4.7 + t) * (0.3 + cyc), 0.3 - cyc * 0.9 + Math.sin(cyc * 9 + i) * 0.14, back), k, k, k);
    });
    const legAmp = bodyK * (0.35 + scuttle * 0.75) + lunge * 0.5;
    F.legs.forEach((leg) => {
      const hipAlong = 1.15 - leg.row * 0.72;
      const hip = atF(leg.side * 0.52, -0.42, hipAlong);
      const ph = t * leg.freq * (1.6 + scuttle * 1.5) + leg.phase;
      const step = Math.sin(ph), lift = Math.max(Math.sin(ph + 0.9), 0);
      const reach = 1.32 + leg.row * 0.18;
      const foot = atF(
        leg.side * (reach + Math.sin(t * 3.1 + leg.jitter) * 0.22), 0,
        hipAlong + step * 0.62 * legAmp + Math.sin(t * 4.3 + leg.jitter * 2) * 0.18);
      foot.y = 0.04 + lift * lift * 0.85 * legAmp + (1 - bodyK) * -0.4;
      if (lunge > 0.1 && leg.row === 0) {
        foot.addScaledVector(b.f, lunge * 1.15); foot.y += lunge * 0.55;
      }
      const pole = b.u.clone().multiplyScalar(1.4).addScaledVector(b.r, leg.side * 0.9)
        .addScaledVector(b.f, leg.row < 2 ? 0.35 : -0.35);
      const knee = ik(hip, foot, 1.8, 2.1, pole, 1);
      const mid = ik(knee, foot, 1.05, 1.0, pole.clone().add(V(0, 0.4, 0)), 1);
      leg.segs[0].set(hip, knee); leg.segs[1].set(knee, mid); leg.segs[2].set(mid, foot);
      leg.joint.set(knee, bodyK, bodyK, bodyK);
      leg.joint2.set(mid, bodyK, bodyK, bodyK);
    });
  };
  return { group, species: "creeper", pose, dispose: () => disposeGroup(group) };
}


/* ================= FRAY (true, from Nigel's flipbook) =================
 * Ported from the approved fray-3d-v3 example
 * (src/fray-v3.js, Nigel 2026-12-16): one tall spike as wide
 * at its base as the body knot, tapering up and branching at
 * the top like a bastion crown; small ink-splatter knot; six
 * twig legs, FOUR segments bending at THREE clear joints
 * (knee high up/out, second joint dipping down/in, third
 * kicking up/out, pointed foot), alternating tripod spider
 * gait. No beetle body, no eyes. Modes: emerging rises,
 * coil crouches the spike, lunge throws it forward, recoil
 * shakes it back. */
function buildFray(): CursedRig {
  const group = new THREE.Group();
  const ink = new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.82 });
  const inkSoft = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95 });
  const trunk = [new Bone(group, 0.315, ink, 0.205), new Bone(group, 0.205, ink, 0.125), new Bone(group, 0.125, ink, 0.062)];
  const branches = Array.from({ length: 5 }, () => new Bone(group, 0.052, ink, 0.004));
  const twiglets = Array.from({ length: 8 }, () => new Bone(group, 0.026, ink, 0.002));
  const knot = new Ball(group, 0.30, inkSoft, 14, 10);
  const splats = Array.from({ length: 9 }, (_, i) => new Ball(group, 0.05 + hashN(i, 7) * 0.07, inkSoft, 10, 8));
  const legs = Array.from({ length: 6 }, () => ({
    segs: [new Bone(group, 0.038, ink), new Bone(group, 0.030, ink), new Bone(group, 0.023, ink), new Bone(group, 0.016, ink, 0.002)],
    j1: new Ball(group, 0.048, ink, 8, 6), j2: new Ball(group, 0.040, ink, 8, 6), j3: new Ball(group, 0.032, ink, 8, 6),
  }));
  const LEGZ = [-0.42, -0.05, 0.34, 0.34, -0.05, -0.42];
  const FOOTX = [1.56, 0.98, 0.64, 0.64, 0.98, 1.56];
  const PHASE = [0, 0.5, 0, 0.5, 0, 0.5].map((v, i) => v + i * 0.045);
  const STEP = 1.35;
  const pose = (p: CursedPose) => {
    const t = p.t;
    const emerge = p.mode === "emerging" ? ease(p.modeK) : 1;
    const lunge = p.mode === "lunge" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const recoil = p.mode === "recoil" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    const coil = p.mode === "coil" ? Math.sin(Math.PI * clamp(p.modeK, 0, 1)) : 0;
    // gait clock: travelled distance when moving (tripods carry
    // it), slow idle prowl otherwise
    const clock = p.moving ? p.dist * 0.85 : t * 0.32;
    const bob = Math.sin(clock / STEP * Math.PI * 4) * 0.04;
    const sway = Math.sin((clock / 1.64) * Math.PI * 2 + 1.2) * 0.05
      + coil * Math.sin(t * 30) * 0.03 + recoil * Math.sin(t * 24) * 0.05;
    const rootY = lerp(0.25, 1.18, emerge) + bob - coil * 0.22 - recoil * 0.1;
    const rootZ = lunge * 0.85 - recoil * 0.3;
    const pitch = lunge * 0.5 - recoil * 0.25 + coil * 0.18;
    const b = basis(0, pitch, sway * 0.6);
    const root = V(0, rootY, rootZ);
    const atF = (x: number, y: number, z: number) => local(root, b, x, y, z);
    knot.set(atF(0, -0.05, 0), 1.15 * emerge, 0.8 * emerge, emerge, b.q);
    splats.forEach((sp, i) => {
      const a = i / 9 * Math.PI * 2;
      sp.set(atF(Math.cos(a) * 0.30, -0.16 + hashN(i, 3) * 0.14, Math.sin(a) * 0.26),
        1.4 * emerge, 0.55 * emerge, 1.4 * emerge, b.q);
    });
    const tp = [[0, -0.02, 0], [sway * 0.5, 0.78, 0], [sway * 1.15, 1.48, -0.02], [sway * 1.7, 2.02, -0.03]]
      .map(([x, y, z]) => atF(x, y * emerge, z));
    trunk.forEach((bone, i) => bone.set(tp[i], tp[i + 1]));
    const crown = tp[3];
    const limbTips = [[sway * 2.3, 2.95, -0.04], [-0.62 + sway * 1.8, 2.72, 0.10], [0.58 + sway * 1.8, 2.78, -0.12],
      [-0.30 + sway * 1.8, 2.62, -0.42], [0.34 + sway * 1.8, 2.58, 0.40]]
      .map(([x, y, z]) => atF(x * emerge, y * emerge, z));
    branches.forEach((bone, i) => bone.set(crown, limbTips[i]));
    twiglets.forEach((bone, i) => {
      const tip = limbTips[1 + (i >> 1)], k = 0.45 + (i % 2) * 0.3;
      const from = crown.clone().lerp(tip, k);
      const dir = tip.clone().sub(crown).normalize();
      const to = from.clone().addScaledVector(dir, 0.34)
        .add(V((i % 2 ? 1 : -1) * 0.20, 0.22, (i % 3 - 1) * 0.14));
      bone.set(from, to);
    });
    legs.forEach((leg, li) => {
      const side = li < 3 ? -1 : 1;
      const ph = (((clock / STEP) + PHASE[li]) % 1 + 1) % 1;
      const swing = ph >= 0.62;
      const swingK = clamp((ph - 0.62) / 0.38, 0, 1);
      const lift = swing ? Math.sin(swingK * Math.PI) : 0;
      const stanceK = clamp(ph / 0.62, 0, 1);
      const fz = swing ? lerp(0.34, -0.34, swingK * swingK * (3 - 2 * swingK)) : lerp(-0.34, 0.34, stanceK);
      const fx = side * (FOOTX[li] - lift * 0.34);
      const fy = -1.04 + lift * 0.52;
      const z = LEGZ[li];
      const hip = atF(side * 0.15, -0.10, z);
      const foot = atF(fx, fy, z * 1.55 + fz);
      foot.y = Math.max(foot.y, 0.02 + lift * 0.3) * emerge;
      const fold = swing ? Math.sin(Math.min(swingK * 1.15, 1) * Math.PI) : 0;
      const P = (k: number, dy: number, dx: number, dz: number) => atF(
        lerp(side * 0.15, fx, k) + side * dx,
        lerp(-0.10, fy, k) + dy,
        lerp(z, z * 1.55 + fz, k) + dz);
      const j1 = P(0.26, 0.62 + lift * 0.22, 0.20, -0.04);
      const j2 = P(0.52, -0.16 - fold * 0.10, -0.16, 0.05);
      const j3 = P(0.78, 0.34 + lift * 0.18, 0.13, -0.03);
      leg.segs[0].set(hip, j1); leg.segs[1].set(j1, j2);
      leg.segs[2].set(j2, j3); leg.segs[3].set(j3, foot);
      leg.j1.set(j1, emerge, emerge, emerge);
      leg.j2.set(j2, emerge, emerge, emerge);
      leg.j3.set(j3, emerge, emerge, emerge);
    });
  };
  return { group, species: "fray", pose, dispose: () => disposeGroup(group) };
}

function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
  group.clear();
}


/* ── DOUGIE (Nigel, 2026-12-16) ─────────────────────────
 * His gargantuan sky manta: his actual OBJ (already served
 * at tiles3d/props/dougie.obj for the campaign board),
 * much-darker deep-sea manta skin (position-based shader,
 * mesh has no UVs), movement slowed 90% — flap period
 * ~54.6 s, wave rolling centre -> wingtips, second
 * harmonic ripple, tail wave; appendages are gargantuan
 * wings displacing massive air (mist motes + pressure
 * rings under him on the downstroke). Ported from the
 * approved example ~/workspace/dougie-manta-dark-2026-12-16.
 * Geometry loads once, shared; the group is empty (never a
 * stand-in) until his mesh arrives. */
let DOUGIE_GEO: THREE.BufferGeometry | null = null;
let DOUGIE_LOADING = false;
const DOUGIE_WAITERS: ((g: THREE.BufferGeometry) => void)[] = [];
function loadDougieGeo(cb: (g: THREE.BufferGeometry) => void) {
  if (DOUGIE_GEO) { cb(DOUGIE_GEO); return; }
  DOUGIE_WAITERS.push(cb);
  if (DOUGIE_LOADING) return;
  DOUGIE_LOADING = true;
  fetch("/tiles3d/props/dougie.obj").then(r => r.text()).then(text => {
    const verts: number[] = []; const pos: number[] = [];
    for (const line of text.split("\n")) {
      if (line.startsWith("v ")) { const a = line.split(/\s+/); verts.push(+a[1], +a[2], +a[3]); }
      else if (line.startsWith("f ")) {
        const idx = line.split(/\s+/).slice(1).map(t => parseInt(t.split("/")[0], 10) - 1);
        for (let i = 1; i + 1 < idx.length; i++)
          for (const vi of [idx[0], idx[i], idx[i + 1]]) pos.push(verts[vi * 3], verts[vi * 3 + 1], verts[vi * 3 + 2]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const c = new THREE.Vector3(); bb.getCenter(c);
    geo.translate(-c.x, -c.y, -c.z);
    const size = new THREE.Vector3(); bb.getSize(size);
    const k = 7.2 / Math.max(size.x, 0.001); // gargantuan wingspan in rig units
    geo.scale(k, k, k);
    DOUGIE_GEO = geo;
    for (const w of DOUGIE_WAITERS.splice(0)) w(geo);
  }).catch(() => { DOUGIE_LOADING = false; });
}
function buildDougie(): CursedRig {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = (mat.userData.uTime = { value: 0 });
    sh.vertexShader = "uniform float uTime; varying vec3 vPos; varying vec3 vNorm;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vPos = position; vNorm = normal;
       float span = clamp(abs(position.x) / 3.6, 0., 1.);
       float back = clamp((2.5 - position.z) / 7.5, 0., 1.);
       float flap = sin(uTime * 0.115 - span * 5.4 - back * 1.6);
       transformed.y += flap * pow(span, 1.35) * 1.60;
       transformed.y += sin(uTime * 0.23 - span * 9.0 - back * 2.4) * pow(span, 2.0) * 0.28;
       transformed.y += sin(uTime * 0.115 - back * 4.4) * back * back * 0.50;
       transformed.x += sin(uTime * 0.057 - position.z * 0.66) * back * 0.20;`);
    sh.fragmentShader = ("varying vec3 vPos; varying vec3 vNorm;\n" +
      "float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}\n" +
      "float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);" +
      "return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y)," +
      "mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}\n" +
      "float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p*=2.03;a*=.5;}return v;}\n")
      + sh.fragmentShader.replace("#include <color_fragment>",
        `#include <color_fragment>
         { vec3 p = vPos * 0.6;
           float m = fbm(p * 2.6); float spots = smoothstep(.84, .97, fbm(p * 9.0));
           vec3 top = mix(vec3(.001,.006,.013), vec3(.006,.028,.046), m);
           vec3 belly = mix(vec3(.025,.040,.046), vec3(.070,.096,.098), m);
           vec3 col = mix(belly, top, smoothstep(-.35, .45, vNorm.y));
           col = mix(col, vec3(.30,.40,.40), spots * smoothstep(0., .5, vNorm.y) * .32);
           col = mix(col, vec3(.0,.075,.085), smoothstep(.68, .96, fbm(p * 5.0 + 11.0)) * .28);
           diffuseColor.rgb = col; }`)
        .replace("#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.02;");
  };
  // Air displacement: mist motes shoved down/outward and a
  // pressure ring spreading under him on the downstroke.
  const MOTES = 220, motePos = new Float32Array(MOTES * 3), seeds: { x: number; y: number; z: number; ph: number; sp: number }[] = [];
  for (let i = 0; i < MOTES; i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 6;
    seeds.push({ x: Math.cos(a) * r * 1.25, y: -1.5 - Math.random() * 4.5, z: Math.sin(a) * r, ph: Math.random() * 6.28, sp: 0.5 + Math.random() });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    color: 0xd8f2e6, size: 0.55, map: softDotTexture(), transparent: true, opacity: 0.16, depthWrite: false,
  }));
  group.add(motes);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 72),
    new THREE.MeshBasicMaterial({ color: 0xbfe8d8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -5.4;
  group.add(ring);
  loadDougieGeo((geo) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    group.add(mesh);
  });
  const downstroke = (t: number, lag = 0) => Math.pow(Math.max(0, -Math.cos(0.115 * (t - lag) - 5.4)), 1.5);
  const pose = (p: CursedPose) => {
    const t = p.t;
    // uTime is a float32 shader uniform: p.t is epoch seconds
    // (~1.8e9), where float32 spacing is ~128 — sin(uTime*0.115)
    // froze solid and the wing wave never played (Nigel,
    // 2026-12-22). Feed the shader time within one flap period.
    if (mat.userData.uTime) mat.userData.uTime.value = t % (Math.PI * 2 / 0.115);
    group.position.y += Math.sin(t * 0.115 + 0.6) * 0.35; // hover bob (seat sets base each frame)
    for (let i = 0; i < MOTES; i++) {
      const m = seeds[i], d = Math.hypot(m.x, m.z);
      const push = downstroke(t, d * 1.4) * Math.max(0, 1 - d / 10) * m.sp;
      motePos[i * 3] = m.x + Math.sign(m.x) * push * 3.2 + Math.sin(t * 0.05 + m.ph) * 0.3;
      motePos[i * 3 + 1] = m.y - push * 3.4 + Math.sin(t * 0.04 + m.ph * 2) * 0.25;
      motePos[i * 3 + 2] = m.z + Math.sign(m.z) * push * 2.2;
    }
    moteGeo.attributes.position.needsUpdate = true;
    const ph = (t / 54.6) % 1, sc = 3 + ph * 13;
    ring.scale.set(sc, sc, 1);
    (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(ph * Math.PI) * 0.26 * downstroke(t, 4);
  };
  return { group, species: "dougie", pose, dispose: () => { group.clear(); } };
}

export function buildCursedRig(species: CursedSpeciesName): CursedRig {
  switch (species) {
    case "walker": return buildWalker(false);
    case "ghost": return buildWalker(true);
    case "mauler": return buildMauler();
    case "worm": return buildWorm();
    case "moth": return buildMoth();
    case "fray": return buildFray();
    case "creeper": return buildCreeper();
    case "dougie": return buildDougie();
  }
}

/** Model scale per species/size (mirror of server CURSED_STATS
 *  scale; ghost fixed). Keeper measures. Halved 2026-12-22 (Nigel), Dougie once to 0.5. */
export const CURSED_MODEL_SCALE: Record<string, [number, number, number]> = {
  walker: [0.475, 0.65, 0.875],
  mauler: [0.45, 0.6, 0.8],
  worm: [0.425, 0.6, 0.825],
  moth: [0.425, 0.575, 0.775],
  fray: [0.275, 0.375, 0.5],
  creeper: [0.31, 0.425, 0.575],
  ghost: [0.31, 0.31, 0.31],
  dougie: [0.5, 0.5, 0.5],
};

/** Shadow pool disc (spawn warning) in land space: caller
 *  positions/scales/fades it. */
export function makeShadowPool(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40),
    new THREE.MeshBasicMaterial({ color: 0x02120e, transparent: true, opacity: 0, depthWrite: false }));
  return m;
}

/** Web net patch (moth shot): radial strands + rings lying
 *  in rig/land local XY plane, radius 1 — caller scales. */
export function makeWebPatch(): THREE.Group {
  const group = new THREE.Group();
  const MAT = materials(false);
  const strands: Bone[] = Array.from({ length: 18 }, () => new Bone(group, 0.018, MAT.web));
  strands.forEach((strand, j) => {
    if (j < 9) {
      const a = j / 9 * Math.PI * 2;
      strand.set(V(0, 0, 0), V(Math.cos(a), Math.sin(a), 0.03));
    } else {
      const a0 = (j - 9) / 9 * Math.PI * 2, a1 = ((j - 9) + 1) / 9 * Math.PI * 2;
      const rr = 0.5 + ((j - 9) % 2) * 0.5;
      strand.set(V(Math.cos(a0) * rr, Math.sin(a0) * rr, 0.04), V(Math.cos(a1) * rr, Math.sin(a1) * rr, 0.04));
    }
  });
  return group;
}
