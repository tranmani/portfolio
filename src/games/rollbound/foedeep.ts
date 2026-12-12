/**
 * Beasts of the deep places: spiders, hounds, drakes, mantises and wyrms.
 * r units, feet at 0, facing left.
 */
import { BONE, EMBER, INK, at, blob, brow, claw, contact, dots, eye, fangs, glow, grad, hatch, limb, line, maw, rope, shape, spikes, type C, type F, type Pt } from "./foekit";

function spider(c: C, f: F): void {
  const lean = -0.3 * f.k + 0.15 * f.h;
  const b = f.bob * 0.5;
  contact(c, 1.2);
  // Eight legs: the far four darker, each with a knee raised high.
  const leg = (i: number, far: boolean) => {
    const side = i < 2 ? -1 : 1;
    const k = i % 2;
    const ph = Math.sin(f.t * 6 + i * 1.7 + (far ? 1 : 0)) * 0.04;
    const hx = side * (0.15 + k * 0.12) + lean * 0.5;
    const kx = side * (0.55 + k * 0.35) + (far ? 0.05 : 0);
    const fx = side * (0.75 + k * 0.45) + (far ? 0.08 : 0) + (side < 0 && k === 0 ? -0.3 * f.k : 0);
    const fy = side < 0 && k === 0 ? -0.35 * f.k : 0;
    limb(c, [[hx, -0.55 + b], [kx, -1.05 - k * 0.1 + ph], [fx, fy - 0.02]], 0.07, 0.03, far ? f.dark : f.col);
    if (!far) dots(c, [kx, -1.05 - k * 0.1 + ph], 0.04, f.dark);
  };
  for (let i = 0; i < 4; i++) leg(i, true);
  // Abdomen with a bone-white skull marking.
  at(c, 0.5 + lean * 0.3, -0.85 + b, 0.25, () => {
    blob(c, 0, 0, 0.6, 0.5, f.col);
    blob(c, -0.08, -0.12, 0.35, 0.22, f.lite, false);
    hatch(c, -0.45, -0.35, 0.9, 0.7, 18, 0.06, 1.2, "rgba(0,0,0,0.4)", 5);
    blob(c, 0.05, -0.2, 0.2, 0.17, BONE, false);
    blob(c, -0.03, -0.22, 0.05, 0.05, INK, false);
    blob(c, 0.13, -0.22, 0.05, 0.05, INK, false);
    shape(c, [-0.04, -0.1, 0.14, -0.1, 0.12, -0.02, -0.02, -0.02], BONE, false);
    shape(c, [0.5, 0.05, 0.62, 0.0, 0.55, 0.15], f.dark);
  });
  // Silk thread trailing back up out of frame.
  line(c, [0.95, -0.8, 1.05, -2.4], "rgba(230,230,240,0.5)", 0.5);
  blob(c, -0.25 + lean, -0.62 + b, 0.32, 0.28, f.dark);
  for (let i = 0; i < 4; i++) leg(i, false);
  // Head in front of everything.
  at(c, -0.48 + lean * 1.3, -0.68 + b + f.h * 0.05, -0.1 + f.h * 0.25, () => {
    blob(c, 0, 0, 0.24, 0.22, f.col);
    // Eye cluster: two big, four small.
    eye(c, -0.12, -0.06, 0.06, "#ff3a3a", f, 0.1);
    eye(c, 0.02, -0.08, 0.055, "#ff3a3a", f, -0.1);
    for (const [x, y] of [[-0.18, -0.14], [-0.06, -0.16], [0.06, -0.15], [0.12, -0.05]] as const) blob(c, x, y, 0.025, 0.025, "#ff6a5a", false);
    // Chelicerae that open on a bite.
    const o = 0.05 + 0.12 * f.k;
    for (const s of [-1, 1]) {
      at(c, -0.12 + s * 0.06, 0.12, s * o * 2, () => {
        shape(c, [-0.06, 0, 0.06, 0, 0.03, 0.18, -0.02, 0.24, -0.04, 0.14], f.dark);
        claw(c, -0.01, 0.22, Math.PI / 2 - s * 0.6, 0.12, "#d8d0c0");
      });
    }
    line(c, [-0.12, 0.3, -0.12, 0.38 + 0.08 * f.k], "rgba(150,255,120,0.8)", 0.8);
  });
}

function hound(c: C, f: F): void {
  const lean = -0.35 * f.k + 0.15 * f.h;
  const b = f.bob * 0.6;
  const run = Math.sin(f.t * 5) * 0.06;
  contact(c, 1.1);
  // Ragged tail.
  rope(c, [0.75, -0.95 + b, 1.1, -1.0 + run, 1.2, -1.3 + run], 0.08, f.dark);
  spikes(c, [0.8, -0.98, 1.1, -1.0 + run, 1.2, -1.3 + run], 0.06, f.dark, 1);
  // Far legs.
  limb(c, [[0.6, -0.8 + b], [0.78, -0.45], [0.62, -0.25], [0.68, -0.02]], 0.1, 0.05, f.dark);
  limb(c, [[-0.35 + lean, -0.85 + b], [-0.5 + lean * 1.2, -0.4], [-0.45 + lean * 1.5, -0.02]], 0.09, 0.05, f.dark);
  // Gaunt body: sunken flank with ribs showing through torn hide.
  const body = () => {
    c.beginPath();
    c.moveTo(-0.55 + lean, -1.25 + b);
    c.bezierCurveTo(-0.1 + lean, -1.35 + b, 0.5, -1.2 + b, 0.8, -1.0 + b);
    c.bezierCurveTo(0.9, -0.8 + b, 0.7, -0.65 + b, 0.5, -0.7 + b);
    c.quadraticCurveTo(0.1, -0.55 + b, -0.3 + lean, -0.68 + b);
    c.bezierCurveTo(-0.6 + lean, -0.7 + b, -0.7 + lean, -1.0 + b, -0.55 + lean, -1.25 + b);
    c.closePath();
  };
  body();
  c.fillStyle = grad(c, f.col, -1.35, -0.6);
  c.fill();
  c.stroke();
  c.save();
  body();
  c.clip();
  hatch(c, -0.6 + lean, -1.3 + b, 1.4, 0.6, 26, 0.09, 2.4, "rgba(10,10,20,0.45)", 4);
  shape(c, [-0.05, -1.05 + b, 0.45, -1.1 + b, 0.5, -0.75 + b, 0.0, -0.72 + b], "#3a1a20", false);
  for (let i = 0; i < 4; i++) line(c, [0.0 + i * 0.13, -1.05 + b, 0.05 + i * 0.13, -0.74 + b], BONE, 1.4);
  c.restore();
  spikes(c, [-0.5 + lean, -1.25 + b, -0.1 + lean, -1.32 + b, 0.3, -1.25 + b, 0.7, -1.05 + b], 0.1, f.dark, 1);
  // Near legs.
  limb(c, [[0.5, -0.85 + b], [0.66, -0.45 + run], [0.5, -0.25], [0.56, -0.02]], 0.12, 0.06, f.col);
  limb(c, [[-0.3 + lean, -0.9 + b], [-0.38 + lean * 1.3, -0.45], [-0.32 + lean * 1.6, -0.02]], 0.12, 0.06, f.col);
  for (const x of [0.56, -0.32 + lean * 1.6]) for (let i = 0; i < 3; i++) claw(c, x, -0.02, Math.PI - 0.1 + i * 0.12, 0.09);
  // Head: a long wolf skull with half its hide gone, jaw snapping on attack.
  at(c, -0.62 + lean * 1.2, -1.28 + b + f.h * 0.06, 0.1 + 0.25 * f.k - 0.2 * f.h, () => {
    shape(c, [0.15, -0.15, 0.25, -0.42, 0.05, -0.22], f.dark);
    shape(c, [0.25, -0.1, 0.38, -0.36, 0.18, -0.2], f.col);
    const o = 0.04 + 0.22 * f.k;
    // Lower jaw.
    at(c, 0.1, 0.05, -o * 1.6, () => {
      shape(c, [0.05, 0.0, -0.55, 0.04, -0.55, 0.1, 0.0, 0.12], BONE);
      fangs(c, -0.52, 0.04, -0.05, 0.02, 6, 0.06, -1);
    });
    maw(c, [-0.5, 0.05, 0.05, 0.02, 0.1, 0.1, -0.4, 0.05 + o * 0.6]);
    shape(c, [0.22, 0.08, 0.2, -0.18, -0.05, -0.2, -0.45, -0.1, -0.62, 0.0, -0.58, 0.06, 0.05, 0.06], f.col);
    shape(c, [-0.35, -0.12, -0.62, 0.0, -0.58, 0.06, -0.25, 0.06], BONE);
    hatch(c, -0.1, -0.18, 0.3, 0.2, 7, 0.06, 2.6, "rgba(10,10,20,0.5)", 9);
    fangs(c, -0.58, 0.06, -0.05, 0.06, 6, 0.07, 1);
    blob(c, -0.6, 0.0, 0.035, 0.03, INK, false);
    eye(c, -0.18, -0.08, 0.06, "#7af0ff", f, 0.3);
    brow(c, -0.18, -0.14, 0.07, f.dark, f);
  });
  // Green grave-fire trailing from its eyes and spine.
  for (let i = 0; i < 4; i++) {
    const p = (f.t * 0.7 + i / 4) % 1;
    glow(c, -0.3 + lean + i * 0.3 + p * 0.3, -1.35 + b - p * 0.4, 0.08 * (1 - p), "rgba(120,240,255,1)", 0.8 * (1 - p));
  }
}

function drake(c: C, f: F): void {
  const lean = -0.25 * f.k + 0.12 * f.h;
  const b = f.bob * 0.6;
  const flap = Math.sin(f.t * 2.4) * 0.15 + 0.3 * f.k;
  contact(c, 1.15);
  // Far wing.
  shape(c, [0.15, -1.45 + b, 0.45, -2.15 - flap, 0.95, -2.35 - flap * 1.2, 1.25, -1.75, 1.0, -1.7, 0.85, -1.4, 0.6, -1.45, 0.4, -1.15], f.dark);
  // Tail sweeping behind with a spiked tip.
  rope(c, [0.55, -0.7, 1.0, -0.45, 1.25, -0.7 + Math.sin(f.t * 1.8) * 0.1], 0.18, f.col);
  shape(c, [1.2, -0.62, 1.42, -0.9 + Math.sin(f.t * 1.8) * 0.1, 1.28, -0.66], f.dark);
  spikes(c, [0.55, -0.8, 0.9, -0.6, 1.2, -0.78], 0.1, f.dark, 1);
  // Back legs.
  limb(c, [[0.45, -0.75], [0.72, -0.4], [0.5, -0.2], [0.55, -0.02]], 0.2, 0.08, f.dark);
  // Body: a deep chest with a pale belly of plates.
  const body = () => {
    c.beginPath();
    c.moveTo(-0.55 + lean, -1.5 + b);
    c.bezierCurveTo(-0.1 + lean, -1.6 + b, 0.55, -1.35 + b, 0.7, -0.95);
    c.bezierCurveTo(0.75, -0.55, 0.3, -0.45, -0.05, -0.5);
    c.bezierCurveTo(-0.45 + lean, -0.55, -0.7 + lean, -1.0, -0.55 + lean, -1.5 + b);
    c.closePath();
  };
  body();
  c.fillStyle = grad(c, f.col, -1.6, -0.45);
  c.fill();
  c.stroke();
  c.save();
  body();
  c.clip();
  hatch(c, -0.5 + lean, -1.55 + b, 1.2, 0.6, 24, 0.07, 0.5, "rgba(40,0,0,0.4)", 6);
  for (let i = 0; i < 6; i++) {
    const y = -1.2 + i * 0.12;
    shape(c, [-0.62 + lean * (1 - i / 6) + i * 0.03, y, -0.1 + lean * 0.5, y - 0.02, -0.12 + lean * 0.5, y + 0.1, -0.6 + lean * (1 - i / 6) + i * 0.03, y + 0.1], "#f0c070");
  }
  glow(c, -0.35 + lean, -1.0, 0.4, EMBER, 0.3 + 0.5 * f.k);
  c.restore();
  spikes(c, [-0.5 + lean, -1.52 + b, -0.1 + lean, -1.58 + b, 0.35, -1.42 + b, 0.68, -1.05], 0.12, "#f0d0a0", 1);
  // Near wing on top.
  shape(c, [0.05, -1.5 + b, 0.25, -2.25 - flap, 0.75, -2.55 - flap * 1.2, 1.1, -1.95 - flap * 0.3, 0.85, -1.85, 0.72, -1.5, 0.48, -1.6, 0.32, -1.25], f.col);
  for (const [x, y] of [[1.1, -1.95 - flap * 0.3], [0.72, -1.5], [0.32, -1.25]]) line(c, [0.25, -2.25 - flap, x!, y!], "rgba(40,0,0,0.6)", 0.7);
  claw(c, 0.25, -2.25 - flap, -2.0, 0.15);
  c.save();
  c.globalAlpha *= 0.35;
  shape(c, [0.3, -1.3, 0.3, -2.15 - flap, 0.7, -1.55], "#ffb070", false);
  c.restore();
  // Front leg with talons.
  limb(c, [[-0.35 + lean, -0.85], [-0.45 + lean * 1.3, -0.45], [-0.42 + lean * 1.5, -0.04]], 0.16, 0.08, f.col);
  for (let i = 0; i < 3; i++) claw(c, -0.42 + lean * 1.5, -0.04, Math.PI - 0.15 + i * 0.15, 0.12);
  // Neck and horned head; the jaw opens and fire pours out on an attack.
  const neck: Pt = [-0.75 + lean * 1.4, -1.85 + b + 0.15 * f.k];
  rope(c, [-0.4 + lean, -1.4 + b, -0.65 + lean, -1.6 + b, neck[0], neck[1]], 0.3, f.col);
  for (let i = 0; i < 3; i++) shape(c, [-0.45 + lean - i * 0.1, -1.38 - i * 0.12 + b, -0.38 + lean - i * 0.1, -1.38 - i * 0.12 + b, -0.42 + lean - i * 0.1, -1.3 - i * 0.12 + b], "#f0c070");
  at(c, neck[0], neck[1], 0.15 * f.k - 0.15 * f.h, () => {
    rope(c, [0.1, -0.15, 0.35, -0.3, 0.45, -0.15], 0.07, "#f0d0a0");
    rope(c, [0.0, -0.18, 0.15, -0.4, 0.35, -0.48], 0.08, "#f0d0a0");
    const o = 0.05 + 0.22 * f.k;
    at(c, 0.08, 0.06, -o * 1.2, () => {
      shape(c, [0.05, 0.0, -0.48, 0.02, -0.5, 0.1, 0.0, 0.12], f.dark);
      fangs(c, -0.45, 0.02, -0.05, 0.0, 4, 0.05, -1);
    });
    maw(c, [-0.45, 0.06, 0.05, 0.02, 0.08, 0.1, -0.35, 0.06 + o * 0.5]);
    glow(c, -0.2, 0.08, 0.25, EMBER, 0.4 + f.k * 0.6);
    shape(c, [0.18, 0.08, 0.15, -0.2, -0.1, -0.22, -0.5, -0.06, -0.58, 0.04, -0.5, 0.08], f.col);
    hatch(c, -0.3, -0.18, 0.4, 0.2, 7, 0.06, 0.4, "rgba(40,0,0,0.4)", 2);
    fangs(c, -0.52, 0.08, -0.05, 0.08, 5, 0.06, 1);
    dots(c, [-0.52, -0.01], 0.025, INK);
    eye(c, -0.15, -0.1, 0.065, "#ffe23a", f, 0.35);
    brow(c, -0.15, -0.17, 0.08, f.dark, f);
    // Fire breath.
    if (f.k > 0.15) {
      c.save();
      c.globalAlpha *= Math.min(1, f.k * 1.4);
      const L = 1.6 * f.k;
      const w = (k: number) => Math.sin(f.t * 18 + k) * 0.05;
      for (const [sc, col] of [[1, EMBER], [0.65, "#ffb03a"], [0.35, "#fff0a0"]] as const) {
        c.beginPath();
        c.moveTo(-0.45, 0.06);
        c.quadraticCurveTo(-0.45 - L * 0.5, 0.06 - 0.35 * sc + w(1), -0.45 - L, 0.0 - 0.3 * sc + w(2));
        c.quadraticCurveTo(-0.45 - L * 1.08, 0.12 + w(3), -0.45 - L, 0.24 + 0.3 * sc + w(4));
        c.quadraticCurveTo(-0.45 - L * 0.5, 0.18 + 0.3 * sc + w(5), -0.45, 0.12);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      }
      for (let i = 0; i < 4; i++) glow(c, -0.6 - L * (0.25 + i * 0.22), 0.12 + w(i), 0.18 + i * 0.06, "#ffd060", 0.6);
      c.restore();
    }
  });
  // Smoke curls from the nostrils at rest.
  const st = (f.t * 0.6) % 1;
  c.fillStyle = `rgba(120,110,110,${0.35 * (1 - st)})`;
  c.beginPath();
  c.arc(neck[0] - 0.55 - st * 0.1, neck[1] - 0.05 - st * 0.4, 0.05 + st * 0.1, 0, Math.PI * 2);
  c.fill();
}

function mantis(c: C, f: F): void {
  const lean = -0.25 * f.k + 0.15 * f.h;
  const b = f.bob * 0.4;
  const sway = Math.sin(f.t * 1.6) * 0.04;
  contact(c, 0.95);
  // Abdomen, curled behind and banded.
  at(c, 0.45, -0.75 + b, 0.5, () => {
    blob(c, 0, 0, 0.5, 0.26, f.dark);
    for (let i = 0; i < 5; i++) line(c, [-0.35 + i * 0.17, -0.22, -0.32 + i * 0.17, 0.22], "rgba(0,0,0,0.4)", 0.7);
    blob(c, -0.05, -0.08, 0.3, 0.1, f.lite, false);
  });
  // Ragged ash wings, half open.
  c.save();
  c.globalAlpha *= 0.7;
  shape(c, [0.1, -1.05 + b, 0.85, -1.55 - sway, 1.1, -1.1, 0.95, -0.9, 0.65, -0.95, 0.4, -0.8], "#b0a8a0");
  c.restore();
  // Four walking legs.
  for (const [hx, kx, fx] of [[0.25, 0.55, 0.75], [0.15, 0.35, 0.5], [-0.05, -0.25, -0.3], [0.05, 0.0, -0.05]] as const)
    limb(c, [[hx, -0.75 + b], [kx, -0.45], [fx, -0.02]], 0.06, 0.03, f.dark);
  // Thorax: a long upright stalk.
  rope(c, [0.1, -0.8 + b, -0.05 + lean * 0.5, -1.2 + b, -0.15 + lean, -1.6 + b + sway], 0.2, f.col);
  hatch(c, -0.15 + lean * 0.5, -1.55, 0.25, 0.7, 8, 0.07, 0.3, "rgba(0,0,0,0.35)", 3);
  // Triangular head with huge compound eyes and mandibles.
  at(c, -0.2 + lean * 1.2, -1.82 + b + sway + f.h * 0.06, -0.15 + f.h * 0.3, () => {
    rope(c, [0.0, -0.15, -0.15, -0.5, -0.4, -0.6], 0.02, f.dark);
    rope(c, [0.05, -0.15, 0.1, -0.5, 0.0, -0.7], 0.02, f.dark);
    shape(c, [-0.32, -0.12, 0.28, -0.14, 0.0, 0.25], f.col);
    for (const [x, s] of [[-0.24, 1], [0.2, -1]] as const) {
      blob(c, x, -0.1, 0.11, 0.13, "#2a1a10");
      blob(c, x + 0.02 * s, -0.12, 0.08, 0.09, "#ff7a2a", false);
      hatch(c, x - 0.08, -0.2, 0.16, 0.16, 6, 0.03, 0.8, "rgba(0,0,0,0.5)", 8 + s);
      glow(c, x, -0.12, 0.18, "#ff7a2a", 0.3 * (1 - f.b));
    }
    const o = 0.04 + 0.1 * f.k;
    for (const s of [-1, 1]) at(c, s * 0.05, 0.2, s * o * 3, () => shape(c, [0, 0, s * 0.06, 0.12, 0.0, 0.1], "#2a1a10"));
  });
  // Two scythe arms: folded in prayer, they snap out on an attack.
  const scythe = (dx: number, col: string, ph: number) => {
    const sh: Pt = [-0.1 + lean + dx, -1.45 + b];
    const reach = f.k;
    const el: Pt = [sh[0] - 0.3 - 0.45 * reach, sh[1] - 0.25 + 0.15 * reach + ph];
    const wr: Pt = [el[0] + 0.15 - 0.55 * reach, el[1] + 0.35 - 0.25 * reach];
    limb(c, [sh, el], 0.09, 0.08, col);
    spikes(c, [sh[0], sh[1], el[0], el[1]], 0.05, "#f0e0c0", -1);
    at(c, el[0], el[1], Math.atan2(wr[1] - el[1], wr[0] - el[0]), () => {
      const l = Math.hypot(wr[0] - el[0], wr[1] - el[1]);
      shape(c, [0, -0.06, l, -0.03, l + 0.25, 0.12, l, 0.04, 0, 0.06], col);
      line(c, [0.05, 0.05, l, 0.03, l + 0.22, 0.1], "rgba(255,255,255,0.5)", 0.5);
      for (let i = 0; i < 4; i++) shape(c, [0.1 + i * 0.1, 0.05, 0.14 + i * 0.1, 0.12, 0.18 + i * 0.1, 0.05], "#f0e0c0");
    });
  };
  scythe(0.08, f.dark, 0.05);
  scythe(0, f.col, 0);
  if (f.k > 0.3) {
    c.save();
    c.globalAlpha *= f.k;
    line(c, [-0.6 + lean, -2.0, -1.2 + lean, -1.3, -1.25 + lean, -0.8], "rgba(255,240,220,0.7)", 1.6);
    c.restore();
  }
}

function wyrm(c: C, f: F): void {
  const lean = -0.35 * f.k + 0.15 * f.h;
  const sw = Math.sin(f.t * 1.5) * 0.1;
  contact(c, 1.2);
  // Broken earth it bursts out of.
  shape(c, [-0.8, 0, -0.6, -0.18, -0.3, -0.1, 0.0, -0.22, 0.35, -0.12, 0.7, -0.2, 0.95, 0], "#3a2a22");
  hatch(c, -0.7, -0.15, 1.5, 0.12, 8, 0.08, -0.4, "rgba(0,0,0,0.5)", 3);
  // A back coil breaking the ground.
  rope(c, [0.65, -0.1, 0.95, -0.75, 1.15, -0.1], 0.28, f.dark);
  spikes(c, [0.75, -0.45, 0.95, -0.74, 1.12, -0.45], 0.1, "#f0b070", 1);
  // The body: a fat S-curve rising to the head.
  const p0: Pt = [0.15, -0.1];
  const p1: Pt = [0.55 + sw, -0.9];
  const p2: Pt = [-0.1 + lean * 0.6, -1.4];
  const p3: Pt = [-0.45 + lean, -2.0 - 0.1 * f.k];
  const pts: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const u = 1 - t;
    pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  limb(c, pts, 0.42, 0.26, f.col);
  // Belly plates and dorsal fins along the curve.
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    const a = Math.atan2(ny - y, nx - x);
    const w = 0.21 - i * 0.006;
    at(c, x, y, a, () => {
      shape(c, [-0.06, w * 0.2, 0.06, w * 0.2, 0.05, w * 0.95, -0.05, w * 0.95], "#e8c890");
      if (i % 2) shape(c, [-0.05, -w, 0.08, -w - 0.18, 0.06, -w], "#f0b070");
    });
  }
  hatch(c, -0.2, -1.8, 0.8, 1.6, 22, 0.07, 0.6, "rgba(40,0,10,0.35)", 7);
  // Head: a blunt armoured snout, rows of teeth, a split frill.
  const [hx, hy] = pts[12]!;
  at(c, hx, hy, -0.25 + 0.4 * f.k - 0.2 * f.h, () => {
    shape(c, [0.15, -0.05, 0.35, -0.4, 0.45, -0.1, 0.55, -0.35, 0.5, 0.1, 0.2, 0.15], "#f0b070");
    for (let i = 0; i < 3; i++) line(c, [0.2, 0.0, 0.35 + i * 0.07, -0.35 + i * 0.12], "rgba(80,30,10,0.6)", 0.5);
    const o = 0.08 + 0.28 * f.k;
    at(c, 0.12, 0.08, -o, () => {
      shape(c, [0.08, 0.0, -0.55, 0.02, -0.52, 0.12, 0.05, 0.14], f.dark);
      fangs(c, -0.5, 0.02, 0.0, 0.0, 7, 0.06, -1);
    });
    maw(c, [-0.5, 0.06, 0.1, 0.02, 0.15, 0.12, -0.4, 0.06 + o * 0.6]);
    glow(c, -0.15, 0.1, 0.3, "#ff6a3a", 0.3 + 0.6 * f.k);
    shape(c, [0.25, 0.08, 0.2, -0.22, -0.1, -0.26, -0.55, -0.08, -0.6, 0.06, 0.05, 0.06], f.col);
    shape(c, [-0.3, -0.2, 0.15, -0.24, 0.1, -0.16, -0.32, -0.12], "#5a2a20");
    fangs(c, -0.56, 0.06, 0.0, 0.06, 8, 0.07, 1);
    eye(c, -0.12, -0.1, 0.06, "#ffe23a", f, 0.3);
    eye(c, 0.06, -0.12, 0.05, "#ffe23a", f, 0.1);
    brow(c, -0.12, -0.17, 0.07, "#5a2a20", f);
    dots(c, [-0.5, -0.02], 0.02, INK);
  });
  // Pebbles and dust kicked up.
  for (let i = 0; i < 5; i++) {
    const p = (f.t * 0.5 + i / 5) % 1;
    dots(c, [-0.6 + i * 0.35, -0.15 - Math.sin(p * Math.PI) * 0.4], 0.035 * (1 - p * 0.5), "#5a4436");
  }
}

export const DEEP = { spider, hound, drake, mantis, wyrm };
