/**
 * The player's hero: a small rigged figure in the same ink-outline style as
 * the enemies. A hip, a leaning torso, two-bone arms and legs with planted
 * feet, a cape, the class's garb, head and weapon. Poses come from a few
 * keyframes (idle, wind-up, strike, follow-through, hurt, kneel) blended by
 * time, so every class anticipates, lunges, swings through and recovers.
 * drawHero draws at the origin, feet at y = 0, facing right, about 1.2r wide
 * and 2.3r tall.
 */
import { shade } from "./paint";
import { drawHead, type Mood } from "./herohead";
import { type C, type Look, type Pt, LOOKS, PEN, REACH, blob, glow, grad, ik, line, pen, seg, shape, shield, weapon } from "./herokit";

export interface Pose {
  /** Attack swing, 1 at the start down to 0. */
  atk: number;
  /** Hit recoil, 1 at the start down to 0. */
  hurt: number;
  /** Death fall, 0 alive up to 1 fallen. */
  die: number;
  blink: boolean;
}

/** One body keyframe: hip, lean, head nod, weapon hand and angle, feet. */
interface Key {
  hx: number;
  hy: number;
  lean: number;
  nod: number;
  ax: number;
  ay: number;
  w: number;
  fb: number;
  ff: number;
}

const SWING: Key[] = [
  { hx: 0, hy: -0.97, lean: 0.06, nod: 0, ax: 0.36, ay: -1.12, w: 0.55, fb: -0.3, ff: 0.3 },
  { hx: -0.14, hy: -0.9, lean: -0.2, nod: -0.08, ax: -0.1, ay: -2.1, w: -1.5, fb: -0.32, ff: 0.3 },
  { hx: 0.26, hy: -0.86, lean: 0.38, nod: 0.12, ax: 0.9, ay: -1.08, w: 2.05, fb: -0.26, ff: 0.62 },
  { hx: 0.26, hy: -0.84, lean: 0.42, nod: 0.14, ax: 0.66, ay: -0.74, w: 2.75, fb: -0.26, ff: 0.62 },
];

const THRUST: Key[] = [
  { hx: 0, hy: -0.97, lean: 0.04, nod: 0, ax: 0.4, ay: -1.24, w: 0.95, fb: -0.32, ff: 0.32 },
  { hx: -0.16, hy: -0.9, lean: -0.12, nod: -0.04, ax: 0.08, ay: -1.4, w: 1.45, fb: -0.34, ff: 0.32 },
  { hx: 0.38, hy: -0.8, lean: 0.3, nod: 0.08, ax: 1.02, ay: -1.34, w: 1.53, fb: -0.3, ff: 0.76 },
  { hx: 0.36, hy: -0.8, lean: 0.3, nod: 0.08, ax: 0.98, ay: -1.3, w: 1.56, fb: -0.3, ff: 0.76 },
];

/** Where the far hand goes at idle, wind-up, strike and follow-through. */
const OFF: Record<Exclude<Look["off"], "two">, Pt[]> = {
  guard: [[0.24, -1.3], [0.38, -1.45], [-0.36, -1.38], [-0.38, -1.3]],
  shield: [[0.3, -1.3], [0.42, -1.4], [0.22, -1.36], [0.2, -1.32]],
  cast: [[0.3, -1.38], [0.48, -1.52], [0.66, -1.5], [0.44, -1.42]],
  fence: [[-0.3, -1.7], [-0.36, -1.82], [-0.56, -1.62], [-0.52, -1.6]],
};

const HURT: Key = { hx: -0.14, hy: -0.94, lean: -0.3, nod: -0.32, ax: 0.2, ay: -1.42, w: 0.15, fb: -0.32, ff: 0.24 };
const KNEEL: Key = { hx: -0.04, hy: -0.5, lean: 0.5, nod: 0.55, ax: 0.5, ay: -0.42, w: 2.9, fb: -0.3, ff: 0.34 };
/** Collapsed face down towards the foe, legs slid out behind. */
const LIE: Key = { hx: -0.05, hy: -0.16, lean: 1.45, nod: 0.15, ax: 0.75, ay: -0.1, w: 1.57, fb: -1.0, ff: -0.86 };

const ease = (k: number): number => k * k * (3 - 2 * k);
const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);
const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));

function mix(a: Key, b: Key, k: number): Key {
  const o = { ...a };
  for (const f of Object.keys(a) as (keyof Key)[]) o[f] = a[f] + (b[f] - a[f]) * k;
  return o;
}

const mixPt = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Swing progress (-1 for idle) as two keyframe indices and a blend. */
function phase(sw: number): [number, number, number] {
  if (sw < 0) return [0, 0, 0];
  if (sw < 0.3) return [0, 1, ease(sw / 0.3)];
  if (sw < 0.46) return [1, 2, easeOut((sw - 0.3) / 0.16)];
  if (sw < 0.62) return [2, 3, ease((sw - 0.46) / 0.16)];
  return [3, 0, ease((sw - 0.62) / 0.38)];
}

interface Rig {
  key: Key;
  hip: Pt;
  hand: Pt;
  off: Pt;
  lift: number;
}

function rigAt(k: Look, sw: number, p: Pose, t: number): Rig {
  const S = k.style === "thrust" ? THRUST : SWING;
  const [i0, i1, q] = phase(sw);
  let key = mix(S[i0]!, S[i1]!, q);
  let off: Pt = k.off === "two" ? [0, 0] : mixPt(OFF[k.off][i0]!, OFF[k.off][i1]!, q);
  // Idle life: breathing, a slow weight shift, the weapon bobbing.
  const still = sw < 0 ? 1 : 0;
  key.hx += Math.sin(t * 0.9) * 0.02;
  key.hy += Math.sin(t * 2.4) * 0.012;
  key.lean += Math.sin(t * 1.3) * 0.015 * still;
  key.ay += Math.sin(t * 2.4 + 0.6) * 0.025 * still;
  key.w += Math.sin(t * 1.7) * 0.05 * still;
  if (p.hurt > 0) {
    const h = Math.pow(clamp01(p.hurt), 0.7);
    key = mix(key, HURT, h);
    off = mixPt(off, [0.08, -1.48], h);
  }
  if (p.die > 0) {
    const d = ease(clamp01(p.die / 0.45));
    key = mix(key, KNEEL, d);
    off = mixPt(off, [0.3, -0.5], d);
    const f = ease(clamp01((p.die - 0.45) / 0.55));
    if (f > 0) {
      key = mix(key, LIE, f);
      off = mixPt(off, [0.45, -0.08], f);
    }
  }
  const lift = i0 === 1 && i1 === 2 ? Math.sin(q * Math.PI) * 0.1 : 0;
  return { key, hip: [key.hx, key.hy], hand: [key.ax, key.ay], off, lift };
}

function cape(c: C, k: Look, T: (x: number, y: number) => Pt, t: number, flare: number): void {
  const a = T(-0.15, -0.76);
  const b = T(0.06, -0.77);
  const bot = a[1] + k.cape;
  const w1 = Math.sin(t * 2.6) * 0.05;
  const w2 = Math.sin(t * 2.6 + 1.3) * 0.05;
  const back = a[0] - 0.42 - flare * 0.45 + w1;
  c.beginPath();
  c.moveTo(b[0], b[1]);
  c.quadraticCurveTo(b[0] + 0.02, (b[1] + bot) / 2, a[0] + 0.02 + w2 - flare * 0.15, bot - 0.02);
  c.quadraticCurveTo((a[0] + back) / 2, bot + 0.08 + w1, back, bot - 0.05 + flare * 0.2);
  c.quadraticCurveTo(a[0] - 0.36 - flare * 0.3 + w2, (a[1] + bot) / 2, a[0], a[1]);
  c.closePath();
  c.fillStyle = grad(c, shade(k.cloak, -0.08), a[1], bot);
  c.fill();
  c.stroke();
  for (const f of [0.3, 0.6]) line(c, [a[0] - 0.02 - f * 0.1, a[1] + 0.1, a[0] + (back - a[0]) * f + w2 * 0.5, bot - 0.04], "rgba(0,0,0,0.25)");
}

function leg(c: C, k: Look, hip: Pt, ankle: Pt, dark: number): void {
  const knee = ik(hip, ankle, 0.5, 0.5, -1);
  const pants = shade(k.pants, dark);
  const boot = shade(k.boots, dark);
  seg(c, hip, knee, 0.105, 0.085, pants);
  seg(c, knee, ankle, 0.08, 0.065, pants);
  const top = mixPt(knee, ankle, 0.38);
  seg(c, top, ankle, 0.088, 0.075, boot);
  line(c, [top[0] - 0.08, top[1] + 0.02, top[0] + 0.08, top[1] - 0.01], "rgba(0,0,0,0.35)");
  const [x, y] = ankle;
  shape(c, [x - 0.08, y - 0.04, x + 0.06, y - 0.07, x + 0.21, y + 0.02, x + 0.22, y + 0.08, x - 0.09, y + 0.08], boot);
  line(c, [x - 0.09, y + 0.06, x + 0.22, y + 0.06], "rgba(0,0,0,0.45)", 0.7);
  if (k.garb === "plate") blob(c, knee[0] + 0.02, knee[1], 0.075, 0.07, shade(k.body, dark));
}

/** Skirt below the belt: a tunic hem, coat tails, robe or tabard, swaying. */
function skirt(c: C, k: Look, t: number, flare: number): void {
  const sw = Math.sin(t * 2.3) * 0.025;
  const S: Partial<Record<Look["garb"], [number, number, number, string]>> = {
    tunic: [0.34, 0.27, -0.3, k.body],
    plate: [0.2, 0.24, -0.25, k.body],
    robe: [0.92, 0.42, -0.46, k.body],
    coat: [0.42, 0.24, -0.3, k.sleeve],
    apron: [0.14, 0.22, -0.22, k.sleeve],
    leather: [0.26, 0.24, -0.26, k.body],
    vestment: [0.66, 0.34, -0.38, k.body],
    fur: [0.32, 0.25, -0.27, "#4a3426"],
  };
  const s = S[k.garb];
  if (!s) return;
  const [len, fx, bx, col] = s;
  if (k.garb === "coat") {
    // Long tails that stream back on a lunge.
    shape(c, [-0.18, -0.1, -0.02, 0.1, -0.2 - flare * 0.3 + sw, 0.82, -0.44 - flare * 0.4 + sw, 0.72], shade(col, -0.1));
  }
  c.beginPath();
  c.moveTo(-0.19, -0.14);
  c.lineTo(0.19, -0.14);
  c.quadraticCurveTo(fx + 0.02, len * 0.5, fx + sw, len);
  c.quadraticCurveTo(0, len + 0.06, bx + sw - flare * 0.12, len + 0.02);
  c.quadraticCurveTo(bx * 0.8, len * 0.4, -0.19, -0.14);
  c.closePath();
  c.fillStyle = grad(c, col, -0.14, len);
  c.fill();
  c.stroke();
  if (k.garb !== "apron" && k.garb !== "fur") {
    line(c, [fx + sw - 0.02, len - 0.03, 0, len + 0.03, bx + sw + 0.02, len - 0.01], k.trim, 1);
    line(c, [0.04, 0, 0.06 + sw, len - 0.02], "rgba(0,0,0,0.3)");
  }
  if (k.garb === "fur") for (const x of [-0.12, 0.08]) line(c, [x, -0.05, x + sw, len], "rgba(0,0,0,0.45)", 0.7);
  if (k.garb === "plate") {
    line(c, [-0.22, 0.04, 0.22, 0.03], "rgba(40,40,60,0.5)");
    shape(c, [-0.08, -0.12, 0.12, -0.12, 0.14 + sw, 0.46, -0.08 + sw, 0.48], k.cloak);
    line(c, [-0.06, 0.4, 0.13, 0.39], k.trim, 1);
  }
}

function torsoPath(c: C): void {
  c.beginPath();
  c.moveTo(-0.17, 0.02);
  c.quadraticCurveTo(-0.21, -0.28, -0.22, -0.5);
  c.quadraticCurveTo(-0.21, -0.7, -0.08, -0.77);
  c.lineTo(0.09, -0.78);
  c.quadraticCurveTo(0.27, -0.71, 0.27, -0.52);
  c.quadraticCurveTo(0.26, -0.3, 0.17, -0.14);
  c.lineTo(0.18, 0.02);
  c.quadraticCurveTo(0, 0.07, -0.17, 0.02);
  c.closePath();
}

/** Torso in hip-local space, with the class's straps, plates or emblem. */
function torso(c: C, k: Look): void {
  const base = k.garb === "apron" || k.garb === "coat" ? k.sleeve : k.body;
  torsoPath(c);
  c.fillStyle = grad(c, base, -0.78, 0.04);
  c.fill();
  c.save();
  torsoPath(c);
  c.clip();
  // Side shading for volume.
  c.fillStyle = "rgba(20,10,30,0.18)";
  c.fillRect(-0.3, -0.9, 0.12, 1);
  const g = k.garb;
  if (g === "tunic" || g === "leather") {
    shape(c, [0.12, -0.8, 0.24, -0.74, -0.14, -0.04, -0.26, -0.1], k.trim);
    line(c, [0.0, -0.78, 0.08, -0.6, 0.16, -0.78], "rgba(0,0,0,0.4)", 0.7);
    if (g === "leather") for (const [x, y, col] of [[0.1, -0.56, "#8af06a"], [0.0, -0.4, "#e0604a"], [-0.1, -0.24, "#6ab0f0"]] as const) blob(c, x, y, 0.04, 0.05, col);
  } else if (g === "plate") {
    line(c, [0.14, -0.76, 0.18, -0.48, 0.1, -0.18], "rgba(255,255,255,0.6)", 0.8);
    line(c, [-0.25, -0.3, 0.28, -0.32], "rgba(40,40,60,0.45)");
    for (const [x, y] of [[-0.12, -0.66], [0.22, -0.62], [-0.15, -0.26], [0.2, -0.26]] as const) blob(c, x, y, 0.018, 0.018, "#e8eef6", false);
  } else if (g === "robe" || g === "vestment") {
    shape(c, [0.0, -0.8, 0.14, -0.8, 0.1, 0.1, 0.02, 0.1], k.trim, false);
    line(c, [-0.06, -0.78, 0.06, -0.56, 0.2, -0.78], k.trim, 1.2);
    if (g === "vestment") {
      blob(c, 0.06, -0.48, 0.09, 0.09, k.trim);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        line(c, [0.06 + Math.cos(a) * 0.1, -0.48 + Math.sin(a) * 0.1, 0.06 + Math.cos(a) * 0.15, -0.48 + Math.sin(a) * 0.15], k.trim, 0.8);
      }
    }
  } else if (g === "coat") {
    shape(c, [0.02, -0.78, 0.2, -0.4, 0.14, 0.04, 0.02, 0.04], k.body);
    line(c, [0.02, -0.78, 0.2, -0.4], k.trim, 0.9);
    for (const y of [-0.44, -0.3, -0.16]) blob(c, 0.11, y, 0.022, 0.022, k.trim, false);
    shape(c, [0.0, -0.8, 0.1, -0.8, 0.06, -0.6], "#f0e8d8");
  } else if (g === "apron") {
    shape(c, [-0.02, -0.6, 0.28, -0.6, 0.3, 0.1, -0.06, 0.1], k.body);
    line(c, [0.0, -0.6, -0.1, -0.78], k.trim, 1.1);
    line(c, [0.26, -0.6, 0.2, -0.78], k.trim, 1.1);
    for (const [x, y] of [[0.0, -0.58], [0.26, -0.58]] as const) blob(c, x, y, 0.022, 0.022, "#b88a2e", false);
  } else if (g === "fur") {
    shape(c, [0.18, -0.8, 0.26, -0.74, -0.16, -0.04, -0.24, -0.1], "#2a1e1a");
    shape(c, [-0.18, -0.8, -0.08, -0.8, 0.26, -0.1, 0.16, -0.04], "#2a1e1a");
    blob(c, 0.04, -0.44, 0.045, 0.045, "#9aa2b4");
  }
  c.restore();
  pen(c);
  torsoPath(c);
  c.stroke();
  if (k.garb === "apron") {
    // The apron hangs down over the thighs.
    shape(c, [-0.06, -0.16, 0.3, -0.16, 0.36, 0.56, -0.02, 0.6], k.body);
    blob(c, 0.16, 0.18, 0.08, 0.06, shade(k.body, -0.15));
    line(c, [0.12, 0.12, 0.08, -0.04], "#9aa2b4", 1.2);
  }
  // Belt with a buckle, and a pouch on the back hip.
  shape(c, [-0.2, -0.18, 0.2, -0.2, 0.2, -0.1, -0.19, -0.08], k.garb === "vestment" ? k.trim : "#3a2a1e");
  shape(c, [0.08, -0.21, 0.16, -0.21, 0.16, -0.08, 0.08, -0.08], "#c89a34");
  if (k.garb !== "robe" && k.garb !== "vestment") shape(c, [-0.3, -0.12, -0.16, -0.12, -0.15, 0.06, -0.3, 0.07], shade(k.body, -0.2));
}

/** The near shoulder's guard, drawn over the arm. */
function pauldron(c: C, k: Look, s: Pt): void {
  const [x, y] = s;
  if (k.garb === "plate") {
    shape(c, [x - 0.16, y + 0.06, x - 0.12, y - 0.1, x + 0.06, y - 0.13, x + 0.18, y - 0.02, x + 0.16, y + 0.1], k.body);
    shape(c, [x - 0.12, y + 0.12, x + 0.16, y + 0.12, x + 0.13, y + 0.2, x - 0.1, y + 0.2], k.body);
    line(c, [x - 0.08, y - 0.06, x + 0.1, y - 0.08], "rgba(255,255,255,0.6)");
  } else if (k.garb === "fur") {
    shape(c, [x - 0.2, y + 0.06, x - 0.14, y - 0.12, x - 0.04, y - 0.06, x + 0.04, y - 0.15, x + 0.1, y - 0.04, x + 0.2, y - 0.08, x + 0.16, y + 0.1, x + 0.04, y + 0.06, x - 0.06, y + 0.12], "#6a5446");
  } else if (k.garb === "coat") {
    shape(c, [x - 0.12, y - 0.06, x + 0.14, y - 0.08, x + 0.14, y + 0.02, x - 0.12, y + 0.04], k.trim);
    for (let i = 0; i < 4; i++) line(c, [x - 0.08 + i * 0.07, y + 0.03, x - 0.09 + i * 0.07, y + 0.1], k.trim, 0.7);
  } else if (k.garb === "leather" || k.garb === "tunic") {
    shape(c, [x - 0.13, y + 0.06, x - 0.08, y - 0.09, x + 0.08, y - 0.1, x + 0.14, y + 0.04], shade(k.trim, 0.12));
  }
}

function arm(c: C, k: Look, s: Pt, target: Pt, dark: number): [Pt, Pt] {
  const elbow = ik(s, target, 0.36, 0.34, 1);
  const dx = target[0] - elbow[0];
  const dy = target[1] - elbow[1];
  const d = Math.hypot(dx, dy) || 1;
  const hand: Pt = [elbow[0] + (dx / d) * 0.34, elbow[1] + (dy / d) * 0.34];
  seg(c, s, elbow, 0.078, 0.066, shade(k.sleeve, dark));
  seg(c, elbow, hand, 0.068, 0.056, shade(k.fore, dark));
  return [elbow, hand];
}

function fist(c: C, k: Look, h: Pt, dark: number): void {
  blob(c, h[0], h[1], 0.066, 0.062, shade(k.glove, dark));
  line(c, [h[0] + 0.02, h[1] - 0.05, h[0] + 0.03, h[1] + 0.05], "rgba(0,0,0,0.35)");
}

/** A fading smear of light along the path the weapon tip just took. */
function smear(c: C, k: Look, sw: number, p: Pose, t: number): void {
  if (k.style === "thrust" || sw < 0.3 || sw > 0.72) return;
  const a = Math.max(0.3, sw - 0.1);
  const b = Math.min(sw, 0.6);
  if (b - a < 0.02) return;
  const len = REACH[k.weapon];
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i <= 8; i++) {
    const r = rigAt(k, a + ((b - a) * i) / 8, p, t);
    const sx = Math.sin(r.key.w);
    const cy = -Math.cos(r.key.w);
    outer.push([r.hand[0] + sx * len, r.hand[1] + cy * len]);
    inner.push([r.hand[0] + sx * len * 0.5, r.hand[1] + cy * len * 0.5]);
  }
  const fade = sw < 0.46 ? 1 : 1 - (sw - 0.46) / 0.26;
  const col = k.glow && k.weapon === "mace" ? "255,226,138" : "232,244,255";
  c.save();
  c.globalCompositeOperation = "lighter";
  // Thin at the old end, full at the blade: each slice brighter than the last.
  for (let i = 0; i < 8; i++) {
    c.fillStyle = `rgba(${col},${(0.05 + (i / 8) * 0.4) * fade})`;
    c.beginPath();
    c.moveTo(outer[i]![0], outer[i]![1]);
    c.lineTo(outer[i + 1]![0], outer[i + 1]![1]);
    c.lineTo(inner[i + 1]![0], inner[i + 1]![1]);
    c.lineTo(inner[i]![0], inner[i]![1]);
    c.closePath();
    c.fill();
  }
  c.strokeStyle = `rgba(255,255,255,${0.7 * fade})`;
  c.lineWidth = PEN.w * 0.8;
  c.beginPath();
  c.moveTo(outer[3]![0], outer[3]![1]);
  for (let i = 4; i < outer.length; i++) c.lineTo(outer[i]![0], outer[i]![1]);
  c.stroke();
  c.restore();
}

function heldShield(c: C, k: Look, hand: Pt, lean: number): void {
  c.save();
  c.translate(hand[0] + 0.04, hand[1] + 0.04);
  c.rotate(lean * 0.5 + 0.08);
  shield(c, k);
  c.restore();
}

export function drawHero(c: C, kit: string, r: number, t: number, p: Pose): void {
  const k = LOOKS[kit] ?? LOOKS.wanderer!;
  c.save();
  c.scale(r, r);
  PEN.w = Math.max(1.6, r * 0.05) / r;
  pen(c);
  c.lineJoin = "round";
  c.lineCap = "round";
  const sw = p.atk > 0 ? 1 - p.atk : -1;
  const rig = rigAt(k, sw, p, t);
  const { key } = rig;
  const cos = Math.cos(key.lean);
  const sin = Math.sin(key.lean);
  const T = (x: number, y: number): Pt => [rig.hip[0] + x * cos - y * sin, rig.hip[1] + x * sin + y * cos];
  const flare = sw >= 0.3 && sw < 0.9 ? Math.sin(((sw - 0.3) / 0.6) * Math.PI) : 0;
  const power = sw >= 0.36 && sw < 0.62 ? Math.sin(((sw - 0.36) / 0.26) * Math.PI) : 0;
  const near = T(0.07, -0.68);
  const far = T(-0.08, -0.7);
  const offTarget: Pt = k.off === "two" ? [rig.hand[0] - Math.sin(key.w) * 0.26, rig.hand[1] + Math.cos(key.w) * 0.26] : rig.off;

  if (k.cape > 0) cape(c, k, T, t, flare);
  leg(c, k, T(-0.06, 0), [key.fb, -0.08], -0.2);
  const farFront = offTarget[0] > far[0];
  let farHand: Pt = offTarget;
  if (!farFront) {
    farHand = arm(c, k, far, offTarget, -0.2)[1];
    // The shield stays on the arm behind the body; the torso covers what it should.
    if (k.off === "shield") heldShield(c, k, farHand, key.lean);
    else fist(c, k, farHand, -0.2);
  }
  leg(c, k, T(0.07, 0), [key.ff, -0.08 - rig.lift], 0);

  c.save();
  c.translate(rig.hip[0], rig.hip[1]);
  c.rotate(key.lean);
  skirt(c, k, t, flare);
  torso(c, k);
  if (k.garb === "fur") {
    // A fur mantle round the shoulders.
    shape(c, [-0.3, -0.62, -0.2, -0.86, -0.06, -0.8, 0.04, -0.92, 0.14, -0.82, 0.26, -0.84, 0.3, -0.66, 0.16, -0.7, 0.04, -0.62, -0.12, -0.68], "#6a5446");
  } else if (k.cape > 0) {
    shape(c, [-0.2, -0.82, 0.16, -0.84, 0.2, -0.72, -0.18, -0.7], shade(k.cloak, -0.1));
    blob(c, 0.1, -0.76, 0.04, 0.04, "#c89a34");
  }
  c.restore();

  if (farFront) {
    farHand = arm(c, k, far, offTarget, -0.12)[1];
    if (k.off === "shield") heldShield(c, k, farHand, key.lean);
    else fist(c, k, farHand, -0.12);
  }

  // Neck and head.
  const neck = T(0.03, -0.76);
  const hc = T(0.08, -0.97);
  seg(c, neck, hc, 0.06, 0.06, k.skin);
  c.save();
  c.translate(hc[0], hc[1]);
  c.rotate(key.lean * 0.6 + key.nod);
  const mood: Mood = p.die > 0.3 || p.blink ? "dead" : p.hurt > 0.3 ? "hurt" : sw >= 0.25 && sw < 0.75 ? "fierce" : "calm";
  drawHead(c, k, t, mood);
  c.restore();
  pen(c);

  // Weapon arm, weapon, fist over the grip, shoulder guard.
  const [, hand] = arm(c, k, near, rig.hand, 0);
  c.save();
  c.translate(hand[0], hand[1]);
  c.rotate(key.w);
  weapon(c, k, t, power);
  c.restore();
  pen(c);
  fist(c, k, hand, 0);
  if (k.off === "two") fist(c, k, farHand, -0.12);
  pauldron(c, k, near);
  smear(c, k, sw, p, t);
  if (k.off === "cast" && p.die < 0.5) {
    const g = k.glow ?? "#ffe28a";
    const a = 0.45 + Math.sin(t * 3) * 0.1 + power * 0.5;
    glow(c, farHand[0] + 0.06, farHand[1] - 0.08, 0.22 + power * 0.3, g, a);
    for (let i = 0; i < 3; i++) {
      const q = t * 1.6 + (i * Math.PI * 2) / 3;
      blob(c, farHand[0] + 0.06 + Math.cos(q) * 0.12, farHand[1] - 0.1 + Math.sin(q) * 0.05, 0.016, 0.016, g, false);
    }
  }
  c.restore();
}
