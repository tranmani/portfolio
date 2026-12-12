/**
 * Act 1 enemies: the swamp, the woods and the cellar. Each draws in r units,
 * feet at 0, facing left; f.k drives the attack and f.h the hit recoil.
 */
import { BONE, GOLD, INK, IRON, PEN, TOXIC, at, blob, brow, claw, contact, dots, eye, fangs, glow, grad, hatch, limb, line, maw, rope, seg, shape, spikes, type C, type F } from "./foekit";

function slime(c: C, f: F): void {
  const sq = Math.sin(f.t * 3) * 0.05;
  const lean = -0.34 * f.k + 0.18 * f.h;
  const top = -1.3 * (1 - sq + 0.1 * f.k - 0.18 * f.h);
  const L = -1.02 - 0.2 * f.k;
  const body = () => {
    c.beginPath();
    c.moveTo(L, 0);
    c.bezierCurveTo(L - 0.1, top * 0.6, -0.6 + lean, top, 0.05 + lean, top);
    c.bezierCurveTo(0.75 + lean, top, 1.12, top * 0.55, 1.02, 0);
    c.quadraticCurveTo(0.7, 0.07, 0.4, 0.02);
    c.quadraticCurveTo(0, 0.09, -0.4, 0.02);
    c.quadraticCurveTo(-0.75, 0.08, L, 0);
    c.closePath();
  };
  contact(c, 1.08);
  body();
  c.fillStyle = grad(c, f.col, top, 0.05);
  c.fill();
  c.stroke();
  c.save();
  body();
  c.clip();
  c.globalAlpha *= 0.55;
  blob(c, 0.2 + lean * 0.5, -0.42, 0.62, 0.36, f.dark, false);
  // A half-digested skull and bone drift inside.
  at(c, 0.42 + lean * 0.4, -0.42 + sq, 0.4, () => {
    blob(c, 0, 0, 0.17, 0.15, BONE, false);
    blob(c, -0.06, -0.01, 0.045, 0.05, "#2a3a20", false);
    blob(c, 0.06, -0.01, 0.045, 0.05, "#2a3a20", false);
    seg(c, [0.1, 0.22], [0.45, 0.12], 0.035, 0.035, BONE);
  });
  for (let i = 0; i < 6; i++) {
    const p = (f.t * 0.35 + i * 0.17) % 1;
    const x = -0.5 + ((i * 0.37) % 1) * 1.1 + lean * 0.5;
    c.beginPath();
    c.arc(x, -0.1 + top * 0.9 * p, 0.03 + (i % 3) * 0.015, 0, Math.PI * 2);
    c.strokeStyle = "rgba(240,255,220,0.8)";
    c.lineWidth = PEN.w * 0.5;
    c.stroke();
  }
  c.restore();
  c.fillStyle = "rgba(255,255,255,0.45)";
  c.beginPath();
  c.ellipse(-0.48 + lean, top * 0.66, 0.2, 0.08, -0.6, 0, Math.PI * 2);
  c.fill();
  // A mantle of moss with two sprouts.
  shape(c, [-0.58 + lean, top * 0.8, -0.32 + lean, top * 1.03, 0.1 + lean, top * 1.05, 0.48 + lean, top * 0.95, 0.74 + lean * 0.6, top * 0.72, 0.5 + lean * 0.6, top * 0.78, 0.2 + lean, top * 0.86, -0.15 + lean, top * 0.84, -0.35 + lean, top * 0.74], "#3f6a2c");
  hatch(c, -0.35 + lean, top * 1.0, 0.9, 0.18, 10, 0.06, -1.3, "rgba(160,210,110,0.7)", 2);
  at(c, 0.12 + lean, top * 1.02, -0.2, () => {
    shape(c, [0, 0, -0.16, -0.18, -0.02, -0.12], "#8fd16a");
    shape(c, [0, 0, 0.14, -0.22, 0.03, -0.15], "#6fb84e");
  });
  eye(c, -0.56 + lean, top * 0.58, 0.12, "#eaff6a", f, 0.35);
  eye(c, -0.16 + lean, top * 0.63, 0.1, "#eaff6a", f, 0.25);
  brow(c, -0.56 + lean, top * 0.58 - 0.08, 0.12, f.dark, f);
  const mo = 0.05 + 0.24 * f.k + 0.06 * f.h;
  const my = top * 0.33;
  maw(c, [-0.8 + lean * 1.2, my, -0.45 + lean, my - 0.04, -0.05 + lean, my + 0.02, -0.18 + lean, my + mo, -0.62 + lean, my + mo * 0.9]);
  fangs(c, -0.74 + lean * 1.2, my - 0.01, -0.1 + lean, my + 0.01, 6, 0.06 + 0.05 * f.k, 1);
  line(c, [-0.3 + lean, my + mo, -0.3 + lean, my + mo + 0.12 + Math.sin(f.t * 2) * 0.03], "rgba(200,255,160,0.8)", 1.2);
}

function rat(c: C, f: F): void {
  const lean = -0.28 * f.k + 0.2 * f.h;
  const b = f.bob;
  contact(c, 0.85);
  rope(c, [0.45, -0.3, 1.2, -0.15, 1.25, -0.6, 1.3, -1.0 + Math.sin(f.t * 2) * 0.1, 1.05, -1.1], 0.07, "#c89a8a");
  limb(c, [[0.35, -0.4], [0.12, -0.16], [0.32, -0.02]], 0.13, 0.06, f.dark);
  shape(c, [0.18, 0, 0.48, 0, 0.42, -0.07], "#c89a8a");
  at(c, 0.08 + lean * 0.3, -0.66 + b, -0.35 + lean * 0.5, () => {
    blob(c, 0, 0, 0.48, 0.6, f.col);
    blob(c, -0.12, 0.12, 0.28, 0.38, f.lite, false);
    hatch(c, -0.1, -0.5, 0.5, 0.9, 16, 0.08, 1.9, "rgba(40,25,20,0.45)", 3);
    // A cracked leather jerkin with a strap.
    shape(c, [-0.44, -0.15, 0.42, -0.25, 0.46, 0.2, -0.38, 0.32], "#5a3a26");
    line(c, [-0.3, -0.05, 0.3, 0.12], "rgba(255,220,180,0.25)");
    shape(c, [-0.3, -0.48, -0.18, -0.5, 0.4, 0.22, 0.28, 0.26], "#3a2418");
    dots(c, [0.05, -0.12], 0.04, GOLD, true);
  });
  limb(c, [[-0.1, -0.35], [-0.32, -0.15], [-0.18, -0.02]], 0.14, 0.07, f.col);
  shape(c, [-0.36, 0, -0.08, 0, -0.14, -0.08], "#c89a8a");
  claw(c, -0.36, -0.02, Math.PI, 0.08);
  const hx = -0.36 + lean * 1.3;
  const hy = -1.2 + b + 0.12 * f.h;
  at(c, hx, hy, -0.12 + 0.3 * f.h - 0.1 * f.k, () => {
    blob(c, 0.2, -0.28, 0.16, 0.2, f.col);
    blob(c, 0.2, -0.27, 0.09, 0.12, "#d88f8f", false);
    const jaw = 0.04 + 0.2 * f.k;
    shape(c, [-0.55, 0.06 + jaw, -0.3, 0.14 + jaw * 0.6, 0.05, 0.16, -0.15, 0.06], f.dark);
    shape(c, [0.3, 0.06, 0.22, -0.26, -0.05, -0.3, -0.36, -0.16, -0.66, -0.02, -0.62, 0.06, -0.3, 0.08, 0.05, 0.16], f.col);
    hatch(c, -0.1, -0.25, 0.35, 0.3, 8, 0.07, 2.4, "rgba(40,25,20,0.4)", 5);
    shape(c, [-0.5, 0.05, -0.43, 0.05, -0.44, 0.17, -0.5, 0.16], "#f2e2b0");
    shape(c, [-0.42, 0.05, -0.35, 0.05, -0.36, 0.16, -0.42, 0.15], "#f2e2b0");
    blob(c, -0.64, 0.0, 0.05, 0.045, "#5a2a30");
    eye(c, -0.24, -0.12, 0.075, "#ff5a3a", f, 0.3);
    line(c, [-0.32, -0.24, -0.14, -0.2], INK, 1.3);
    for (const d of [-0.05, 0.03, 0.1]) line(c, [-0.56, 0.02, -0.9, d - 0.06], "rgba(240,230,210,0.6)", 0.5);
    // A dented kettle helmet, too big for him.
    shape(c, [-0.32, -0.2, -0.28, -0.44, 0.0, -0.56, 0.26, -0.48, 0.32, -0.26], IRON);
    shape(c, [-0.44, -0.18, 0.42, -0.26, 0.44, -0.2, -0.42, -0.1], "#8a909c");
    line(c, [-0.18, -0.42, -0.08, -0.5, 0.06, -0.52], "rgba(255,255,255,0.45)");
    dots(c, [-0.2, -0.17, 0.0, -0.19, 0.2, -0.21], 0.018, "#c8ccd6");
    shape(c, [0.02, -0.52, 0.08, -0.6, 0.14, -0.5], "#b0303a");
  });
  // Dagger arm: the strike drives it forward and down.
  const sh: [number, number] = [-0.12 + lean, -0.92 + b];
  const hand: [number, number] = [-0.6 - 0.45 * f.k + lean, -0.72 - 0.12 * f.k + 0.1 * f.h];
  limb(c, [sh, [(sh[0] + hand[0]) / 2 + 0.06, (sh[1] + hand[1]) / 2 + 0.1], hand], 0.08, 0.06, f.col);
  at(c, hand[0], hand[1], -2.3 + 0.9 * f.k, () => {
    shape(c, [-0.03, 0, 0.03, 0, 0.025, -0.45, 0, -0.55, -0.025, -0.45], "#d6dce6");
    line(c, [0.01, -0.05, 0.01, -0.45], "rgba(255,255,255,0.8)", 0.4);
    shape(c, [-0.1, 0.0, 0.1, 0.0, 0.1, 0.04, -0.1, 0.04], "#7a5a3a");
  });
  blob(c, hand[0], hand[1], 0.06, 0.06, "#c89a8a");
}

function bat(c: C, f: F): void {
  const one = (x: number, y: number, s: number, ph: number, front: boolean) => {
    const flap = Math.sin(f.t * 9 + ph);
    const dive = front ? f.k : 0;
    at(c, x - dive * 0.5, y + dive * 0.3 + Math.sin(f.t * 3 + ph) * 0.08 + f.h * 0.15, -dive * 0.5 + f.h * 0.3, () => {
      c.scale(s, s);
      for (const side of [1, -1]) {
        const lift = flap * (side === 1 ? 0.55 : 0.4);
        const wx = side * 1.25;
        const wy = -0.55 - lift;
        const pts = [side * 0.15, -0.05, side * 0.45, -0.35 - lift * 0.5, wx, wy, side * 1.1, 0.05 - lift * 0.3, side * 0.85, -0.05 - lift * 0.2, side * 0.7, 0.18 - lift * 0.2, side * 0.45, 0.05, side * 0.25, 0.25];
        shape(c, pts, side === 1 ? f.dark : f.col);
        for (const [fx, fy] of [[side * 1.1, 0.05 - lift * 0.3], [side * 0.7, 0.18 - lift * 0.2], [side * 0.45, 0.05]]) line(c, [side * 0.45, -0.35 - lift * 0.5, fx!, fy!], "rgba(20,10,30,0.6)", 0.6);
        claw(c, wx, wy, side === 1 ? -0.4 : Math.PI + 0.4, 0.12);
      }
      blob(c, 0, 0.0, 0.3, 0.36, f.dark);
      hatch(c, -0.22, -0.25, 0.44, 0.5, 10, 0.08, 1.6, "rgba(0,0,0,0.35)", 7);
      shape(c, [-0.24, -0.25, -0.3, -0.62, -0.06, -0.32], f.dark);
      shape(c, [0.24, -0.25, 0.3, -0.62, 0.06, -0.32], f.dark);
      shape(c, [-0.21, -0.3, -0.25, -0.52, -0.1, -0.33], "#c87a8a", false);
      shape(c, [-0.08, -0.02, 0.0, 0.1, 0.08, -0.02, 0.0, -0.06], "#3a1a2a");
      eye(c, -0.13, -0.12, 0.08, "#ff3a4a", f, 0.35);
      eye(c, 0.1, -0.12, 0.07, "#ff3a4a", f, -0.35);
      const o = 0.04 + 0.12 * dive;
      maw(c, [-0.12, 0.08, 0.12, 0.08, 0.06, 0.1 + o, -0.06, 0.1 + o]);
      fangs(c, -0.1, 0.08, 0.1, 0.08, 2, 0.07, 1);
    });
  };
  contact(c, 0.7);
  one(0.55, -1.75, 0.45, 2.1, false);
  one(-0.7, -1.95, 0.38, 4.2, false);
  one(0, -1.05, 0.75, 0, true);
}

function shroom(c: C, f: F): void {
  const lean = -0.22 * f.k + 0.15 * f.h;
  const b = f.bob;
  contact(c, 0.9);
  // Root legs.
  for (const [x0, x1] of [[-0.25, -0.62], [0.05, -0.05], [0.28, 0.6]] as const) rope(c, [x0, -0.35, (x0 + x1) / 2, -0.05, x1, 0], 0.08, "#b8a07a");
  const stem = () => {
    c.beginPath();
    c.moveTo(-0.42, -0.25);
    c.bezierCurveTo(-0.5 + lean * 0.5, -0.7, -0.38 + lean, -1.05, -0.3 + lean, -1.15 + b);
    c.lineTo(0.32 + lean, -1.15 + b);
    c.bezierCurveTo(0.4 + lean, -0.9, 0.5, -0.6, 0.42, -0.25);
    c.quadraticCurveTo(0, -0.16, -0.42, -0.25);
    c.closePath();
  };
  stem();
  c.fillStyle = grad(c, "#e6d2ac", -1.15, -0.2);
  c.fill();
  c.stroke();
  hatch(c, -0.3 + lean * 0.5, -1.0, 0.6, 0.7, 12, 0.12, 1.5, "rgba(120,90,60,0.4)", 4);
  // A face grown into the stalk.
  const fy = -0.72 + b * 0.5;
  eye(c, -0.2 + lean * 0.8, fy, 0.09, TOXIC, f, 0.35);
  eye(c, 0.1 + lean * 0.8, fy - 0.02, 0.08, TOXIC, f, -0.1);
  const mo = 0.05 + 0.18 * f.k;
  maw(c, [-0.28 + lean * 0.7, fy + 0.18, 0.12 + lean * 0.7, fy + 0.16, 0.05 + lean * 0.7, fy + 0.2 + mo, -0.2 + lean * 0.7, fy + 0.22 + mo]);
  fangs(c, -0.25 + lean * 0.7, fy + 0.18, 0.1 + lean * 0.7, fy + 0.16, 4, 0.05, 1, "#d8e0a0");
  // Mycelium arms, the front one lashing.
  rope(c, [0.38, -0.7, 0.7, -0.6, 0.72, -0.3], 0.07, "#cdb68a");
  const ax = -0.85 - 0.5 * f.k + lean;
  rope(c, [-0.38 + lean * 0.6, -0.75, -0.65 + lean, -0.95 + 0.2 * f.k, ax, -0.6 - 0.25 * f.k], 0.075, "#cdb68a");
  for (let i = 0; i < 3; i++) claw(c, ax, -0.6 - 0.25 * f.k, Math.PI * (0.6 + i * 0.25), 0.1, "#e6d2ac");
  // The cap: gills underneath, a ragged rim and pale warts.
  const cy = -1.15 + b;
  shape(c, [-1.05 + lean, cy + 0.02, 1.0 + lean, cy + 0.02, 0.8 + lean, cy + 0.14, -0.85 + lean, cy + 0.14], "#8a5a4a");
  for (let i = 0; i < 11; i++) line(c, [lean + (i - 5) * 0.17, cy + 0.04, lean + (i - 5) * 0.12, cy + 0.13], "rgba(30,10,20,0.5)", 0.5);
  glow(c, lean, cy + 0.1, 0.7, "rgba(190,255,120,0.5)", 0.6 + Math.sin(f.t * 3) * 0.2);
  c.beginPath();
  c.moveTo(-1.08 + lean, cy + 0.02);
  c.bezierCurveTo(-1.05 + lean, cy - 0.75, -0.4 + lean, cy - 0.95, 0.05 + lean, cy - 0.95);
  c.bezierCurveTo(0.6 + lean, cy - 0.95, 1.05 + lean, cy - 0.7, 1.04 + lean, cy + 0.02);
  for (let i = 0; i < 8; i++) {
    const x = 1.04 - (i + 1) * 0.265 + lean;
    c.lineTo(x + 0.13, cy + 0.1 + (i % 2) * 0.05);
    c.lineTo(x, cy + 0.02);
  }
  c.closePath();
  c.fillStyle = grad(c, f.col, cy - 0.95, cy + 0.1);
  c.fill();
  c.stroke();
  line(c, [-0.8 + lean, cy - 0.5, -0.45 + lean, cy - 0.8, -0.05 + lean, cy - 0.88], "rgba(255,240,220,0.5)", 1);
  for (const [x, y, s2] of [[-0.55, -0.45, 1], [-0.1, -0.72, 0.8], [0.35, -0.6, 1.2], [0.7, -0.3, 0.7], [0.1, -0.3, 0.6], [-0.75, -0.15, 0.6]] as const)
    shape(c, [x + lean - 0.08 * s2, cy + y + 0.03, x + lean, cy + y - 0.09 * s2, x + lean + 0.08 * s2, cy + y + 0.03], "#e8d8c0");
  hatch(c, -0.8 + lean, cy - 0.7, 1.6, 0.6, 14, 0.12, -1.2, "rgba(40,10,10,0.3)", 8);
  // Spores drifting up.
  for (let i = 0; i < 7; i++) {
    const p = (f.t * 0.25 + i * 0.143) % 1;
    glow(c, lean + Math.sin(i * 2.3 + f.t) * 0.9, cy - 0.9 - p * 0.9, 0.06, "rgba(200,255,140,1)", 0.8 * (1 - p));
  }
}

function toad(c: C, f: F): void {
  const b = f.bob * 0.6;
  const puff = 0.5 + Math.sin(f.t * 4) * 0.5;
  const lean = -0.12 * f.k + 0.12 * f.h;
  contact(c, 1.05);
  // Back leg folded under the haunch.
  blob(c, 0.6, -0.38, 0.38, 0.32, f.dark);
  shape(c, [0.4, -0.05, 0.95, -0.05, 0.9, 0.0, 0.35, 0.0], f.dark);
  const body = () => {
    c.beginPath();
    c.moveTo(-1.0 + lean, -0.45);
    c.bezierCurveTo(-1.0 + lean, -1.0 + b, -0.2 + lean, -1.12 + b, 0.35, -0.95 + b);
    c.bezierCurveTo(0.95, -0.8, 1.05, -0.3, 0.75, -0.1);
    c.quadraticCurveTo(0, 0.0, -0.75 + lean, -0.12);
    c.closePath();
  };
  body();
  c.fillStyle = grad(c, f.col, -1.1, 0);
  c.fill();
  c.stroke();
  c.save();
  body();
  c.clip();
  blob(c, -0.35 + lean, -0.18, 0.55, 0.28, "#e8d8a0", false);
  hatch(c, -0.7 + lean, -0.3, 0.8, 0.2, 9, 0.1, 0.1, "rgba(120,100,60,0.5)", 3);
  c.restore();
  dots(c, [0.0, -0.85, 0.3, -0.7, 0.55, -0.55, 0.15, -0.5, -0.3, -0.92, 0.7, -0.75, 0.45, -0.88], 0.055, f.dark, true);
  dots(c, [0.02, -0.87, 0.32, -0.72, 0.57, -0.57], 0.02, f.lite);
  // Throat sac swells and shrinks.
  blob(c, -0.6 + lean, -0.32, 0.22 + puff * 0.08, 0.16 + puff * 0.06, "#f0d8a8");
  // The wide mouth; the tongue lashes out on an attack.
  const my = -0.52 + b;
  const o = 0.03 + 0.2 * f.k;
  maw(c, [-1.0 + lean, my - 0.02, 0.05 + lean, my - 0.06, -0.15 + lean, my + o, -0.95 + lean, my + o * 0.8]);
  line(c, [-1.0 + lean, my - 0.02, -0.4 + lean, my - 0.03, 0.05 + lean, my - 0.06], INK, 1.4);
  if (f.k > 0.05) {
    const tx = -1.0 - 1.4 * f.k + lean;
    rope(c, [-0.6 + lean, my + o * 0.5, (tx - 0.8) / 2, my - 0.25 * f.k, tx, my - 0.05], 0.12, "#e05a7a");
    blob(c, tx, my - 0.05, 0.11, 0.09, "#f07a9a");
  }
  // Bulging eyes on top.
  for (const [x, s] of [[-0.62, 1], [-0.22, 0.85]] as const) {
    blob(c, x + lean, -1.0 + b, 0.17 * s, 0.15 * s, f.col);
    eye(c, x + lean - 0.02, -1.02 + b, 0.1 * s, "#ffd23a", f, 0.15);
    line(c, [x + lean - 0.02, -1.08 + b, x + lean - 0.02, -0.96 + b], INK, 1);
  }
  // Front leg with webbed toes.
  limb(c, [[-0.5 + lean, -0.35], [-0.68 + lean, -0.15], [-0.72 + lean, -0.02]], 0.09, 0.06, f.col);
  shape(c, [-0.95 + lean, 0, -0.5 + lean, 0, -0.68 + lean, -0.08], f.dark);
  // Slime drips from the jaw.
  line(c, [-0.55 + lean, my + o, -0.55 + lean, my + o + 0.1 + Math.sin(f.t * 2.5) * 0.04], "rgba(220,255,200,0.7)", 1);
}

function sprout(c: C, f: F): void {
  const lean = -0.25 * f.k + 0.15 * f.h;
  const b = f.bob;
  const bark = "#5a4030";
  contact(c, 0.75);
  // Twisted root legs.
  rope(c, [0.1, -0.85, 0.36, -0.4, 0.32, 0], 0.2, shadeBark());
  rope(c, [-0.1, -0.85, -0.38, -0.42, -0.42, 0], 0.22, bark);
  for (const x of [-0.42, 0.32]) for (let i = 0; i < 3; i++) rope(c, [x, -0.04, x + (i - 1) * 0.12, 0.0, x + (i - 1) * 0.22, 0.02], 0.05, bark);
  // The trunk: braided vines around a mossy core.
  blob(c, 0.02 + lean * 0.5, -1.15 + b * 0.5, 0.36, 0.45, "#4a3426");
  for (const [dx, col] of [[0.16, "#3a2a20"], [-0.14, bark], [0.0, "#6a4a36"]] as const)
    rope(c, [dx, -0.75, dx + 0.14 + lean * 0.5, -1.15, dx + lean, -1.55 + b], 0.2, col);
  for (const [x, y, a] of [[0.3, -1.4, -0.5], [-0.28, -1.0, 2.6], [0.32, -0.95, 0.2]] as const)
    at(c, x + lean * 0.5, y + b, a + Math.sin(f.t * 2 + x) * 0.1, () => shape(c, [0, 0, 0.12, -0.1, 0.3, -0.02, 0.12, 0.08], "#5a8a3a"));
  spikes(c, [0.18, -0.9, 0.28 + lean * 0.5, -1.2, 0.15 + lean, -1.5 + b], 0.1, "#d8c8a0", -1);
  spikes(c, [-0.15, -0.9, -0.12 + lean * 0.5, -1.25, -0.2 + lean, -1.45 + b], 0.09, "#d8c8a0", 1);
  // Back whip arm.
  rope(c, [0.15 + lean, -1.35 + b, 0.6, -1.3, 0.68, -0.9], 0.1, f.col);
  // Head: a knot of bark with a glowing hollow.
  const hx = -0.05 + lean * 1.2;
  const hy = -1.78 + b + f.h * 0.08;
  at(c, hx, hy, -0.15 + f.h * 0.25, () => {
    c.scale(1.35, 1.35);
    shape(c, [-0.32, 0.18, -0.38, -0.12, -0.2, -0.34, 0.08, -0.38, 0.3, -0.2, 0.32, 0.12, 0.1, 0.26, -0.15, 0.26], bark);
    hatch(c, -0.25, -0.3, 0.5, 0.5, 9, 0.14, 1.6, "rgba(20,10,5,0.45)", 6);
    shape(c, [-0.3, 0.0, -0.05, -0.08, 0.05, 0.06, -0.12, 0.14], "#1a0e0a");
    eye(c, -0.2, 0.0, 0.07, "#ffb03a", f, 0.3);
    eye(c, -0.02, -0.02, 0.06, "#ffb03a", f, -0.1);
    spikes(c, [0.25, -0.25, 0.05, -0.38, -0.2, -0.34], 0.12, "#d8c8a0", 1);
    // A blood-red bloom on the crown.
    for (let i = 0; i < 5; i++) at(c, 0.12, -0.36, i * 1.25 + f.t * 0.3, () => shape(c, [0, 0, 0.12, -0.05, 0.14, 0.04], "#c0303a"));
    blob(c, 0.12, -0.36, 0.05, 0.05, "#ffd05a");
  });
  // Front whip arm: thorns along it, cracks forward on an attack.
  const tip: [number, number] = [-0.95 - 0.6 * f.k + lean, -1.05 - 0.15 * f.k + Math.sin(f.t * 2) * 0.05];
  const mid: [number, number] = [-0.45 + lean, -1.45 + b + 0.3 * f.k];
  rope(c, [-0.05 + lean, -1.4 + b, mid[0], mid[1], tip[0], tip[1]], 0.11, f.col);
  spikes(c, [-0.1 + lean, -1.42 + b, (mid[0] + tip[0]) / 2, (mid[1] + tip[1]) / 2 - 0.05, tip[0], tip[1]], 0.08, "#d8c8a0", 1);
  for (let i = 0; i < 3; i++) claw(c, tip[0], tip[1], Math.PI * (0.7 + i * 0.22), 0.12, "#d8c8a0");
}

function shadeBark(): string {
  return "#4a3426";
}

function goblin(c: C, f: F): void {
  const lean = -0.3 * f.k + 0.18 * f.h;
  const b = f.bob;
  const skin = f.col;
  contact(c, 0.8);
  // Loot sack slung on the back.
  at(c, 0.42, -0.95 + b, 0.2, () => {
    blob(c, 0, 0, 0.32, 0.36, "#8a6a44");
    hatch(c, -0.2, -0.2, 0.4, 0.4, 7, 0.1, 1.2, "rgba(40,25,10,0.4)", 2);
    shape(c, [-0.08, -0.36, 0.08, -0.36, 0.05, -0.28, -0.05, -0.28], "#5a3a26");
    dots(c, [-0.08, -0.42, 0.06, -0.46], 0.05, GOLD, true);
  });
  // Crouched legs.
  limb(c, [[0.18, -0.55], [0.38, -0.28], [0.25, -0.02]], 0.1, 0.07, skin);
  shape(c, [0.08, 0, 0.42, 0, 0.36, -0.08], "#3a2a20");
  limb(c, [[-0.05, -0.55], [-0.3, -0.32], [-0.36, -0.02]], 0.11, 0.07, skin);
  shape(c, [-0.6, 0, -0.26, 0, -0.32, -0.09], "#3a2a20");
  // Body in a ragged hooded vest.
  at(c, lean * 0.6, -0.85 + b, -0.25 + lean * 0.5, () => {
    shape(c, [-0.3, 0.35, -0.36, -0.15, -0.1, -0.38, 0.24, -0.32, 0.32, 0.1, 0.25, 0.38, 0.1, 0.3, -0.05, 0.4, -0.18, 0.32], "#4a4a30");
    hatch(c, -0.25, -0.25, 0.5, 0.5, 8, 0.12, 1.4, "rgba(0,0,0,0.35)", 3);
    shape(c, [-0.32, 0.12, 0.3, 0.04, 0.31, 0.11, -0.32, 0.2], "#3a2418");
    dots(c, [0.0, 0.11], 0.04, GOLD, true);
  });
  // Head: hood, huge ears, hooked nose and a nasty grin.
  const hx = -0.18 + lean * 1.3;
  const hy = -1.42 + b + f.h * 0.1;
  at(c, hx, hy, -0.1 + f.h * 0.3, () => {
    shape(c, [0.12, -0.05, 0.75, -0.25, 0.62, -0.12, 0.7, -0.08, 0.15, 0.1], skin);
    line(c, [0.25, -0.03, 0.6, -0.14], "rgba(60,30,30,0.4)");
    shape(c, [-0.12, -0.05, -0.7, -0.3, -0.55, -0.12, -0.62, -0.05, -0.12, 0.08], skin);
    blob(c, 0, 0, 0.26, 0.26, skin);
    hatch(c, -0.15, -0.2, 0.3, 0.3, 5, 0.05, 0.3, "rgba(30,40,10,0.4)", 9);
    shape(c, [-0.18, -0.02, -0.42, 0.12, -0.38, 0.2, -0.2, 0.1], shadeSkin(skin));
    eye(c, -0.13, -0.06, 0.07, "#ffe23a", f, 0.35);
    eye(c, 0.07, -0.07, 0.06, "#ffe23a", f, -0.05);
    brow(c, -0.12, -0.13, 0.07, shadeSkin(skin), f);
    const o = 0.03 + 0.1 * f.k;
    maw(c, [-0.2, 0.13, 0.12, 0.12, 0.08, 0.17 + o, -0.15, 0.18 + o]);
    fangs(c, -0.18, 0.13, 0.1, 0.12, 5, 0.04, 1);
    // Hood draped over the skull.
    shape(c, [-0.28, -0.05, -0.22, -0.28, 0.05, -0.36, 0.3, -0.22, 0.42, 0.05, 0.3, 0.25, 0.22, 0.0, 0.08, -0.22, -0.15, -0.2], "#3a3a26");
  });
  // Curved knife hand.
  const hand: [number, number] = [-0.62 - 0.4 * f.k + lean, -0.95 + 0.25 * f.k];
  limb(c, [[-0.12 + lean, -1.08 + b], [-0.38 + lean, -0.85], hand], 0.07, 0.05, skin);
  at(c, hand[0], hand[1], -1.2 - 0.9 * f.k, () => {
    c.beginPath();
    c.moveTo(-0.03, 0);
    c.quadraticCurveTo(-0.12, -0.3, 0.1, -0.52);
    c.quadraticCurveTo(0.04, -0.28, 0.04, 0);
    c.closePath();
    c.fillStyle = "#cfd6e0";
    c.fill();
    c.stroke();
    shape(c, [-0.06, 0, 0.07, 0, 0.06, 0.12, -0.05, 0.12], "#4a2e22");
  });
  blob(c, hand[0], hand[1], 0.055, 0.055, skin);
}

function shadeSkin(col: string): string {
  return col === "#6a9a4a" ? "#4a7a32" : "#557a3a";
}

function witch(c: C, f: F): void {
  const lean = -0.2 * f.k + 0.15 * f.h;
  const b = f.bob;
  const robe = f.col;
  contact(c, 0.95);
  // Crooked staff with a skull lantern, behind her.
  at(c, 0.55, -0.1, 0.12, () => {
    shape(c, [-0.04, 0.1, 0.04, 0.1, 0.06, -1.9, -0.06, -1.95], "#4a3426");
    blob(c, 0.0, -2.0, 0.14, 0.12, BONE);
    blob(c, -0.04, -2.0, 0.035, 0.04, "#2a1a20", false);
    blob(c, 0.05, -2.0, 0.035, 0.04, "#2a1a20", false);
    glow(c, 0, -2.0, 0.45, "rgba(150,255,110,1)", 0.55 + Math.sin(f.t * 5) * 0.15);
  });
  // A ragged robe, hunched over.
  c.beginPath();
  c.moveTo(-0.85 + lean * 0.3, 0);
  c.lineTo(-0.55 + lean, -1.15 + b);
  c.quadraticCurveTo(-0.1 + lean, -1.45 + b, 0.35 + lean * 0.5, -1.2 + b);
  c.lineTo(0.8, 0);
  for (let i = 0; i < 7; i++) c.lineTo(0.8 - (i + 0.5) * 0.235, 0.06 * (i % 2 ? -1 : 1) - 0.02);
  c.closePath();
  c.fillStyle = grad(c, robe, -1.4, 0);
  c.fill();
  c.stroke();
  hatch(c, -0.6, -1.0, 1.2, 1.0, 14, 0.2, 1.5, "rgba(0,0,0,0.3)", 4);
  dots(c, [-0.2, -0.5, 0.3, -0.3, -0.45, -0.2], 0.05, "#5a7a3a", true);
  // A belt of little bottles.
  shape(c, [-0.5 + lean * 0.8, -0.72, 0.5, -0.72, 0.5, -0.64, -0.52 + lean * 0.8, -0.64], "#3a2418");
  for (const [x, col] of [[-0.25, "#7af06a"], [0.0, "#f05a7a"], [0.25, "#7ab0f0"]] as const) {
    shape(c, [x - 0.05, -0.68, x + 0.05, -0.68, x + 0.06, -0.5, x - 0.06, -0.5], col);
    glow(c, x, -0.56, 0.1, col, 0.4);
  }
  // Head: green warty skin, hooked nose, wild hair under a bent hat.
  const hx = -0.38 + lean * 1.2;
  const hy = -1.42 + b + f.h * 0.08;
  at(c, hx, hy, -0.25 + f.h * 0.3, () => {
    for (let i = 0; i < 6; i++) rope(c, [0.15, -0.1, 0.35 + i * 0.05, 0.1, 0.25 + i * 0.07, 0.45 + (i % 2) * 0.1 + Math.sin(f.t * 2 + i) * 0.03], 0.04, "#8a8a9a");
    blob(c, 0, 0, 0.24, 0.27, "#8aa060");
    shape(c, [-0.18, -0.02, -0.48, 0.18, -0.44, 0.22, -0.16, 0.12], "#7a9050");
    dots(c, [-0.38, 0.16, 0.1, 0.12], 0.03, "#5a7a3a", true);
    eye(c, -0.12, -0.06, 0.065, "#c8ff3a", f, 0.3);
    eye(c, 0.08, -0.07, 0.055, "#c8ff3a", f, -0.1);
    brow(c, -0.12, -0.12, 0.07, "#5a7038", f);
    const o = 0.02 + 0.1 * f.k;
    maw(c, [-0.18, 0.16, 0.08, 0.15, 0.04, 0.19 + o, -0.14, 0.2 + o]);
    fangs(c, -0.16, 0.16, 0.06, 0.15, 3, 0.04, 1, "#d8d0a0");
    // The hat: a wide brim and a crooked cone.
    shape(c, [-0.5, -0.16, 0.48, -0.24, 0.5, -0.18, -0.48, -0.08], "#2a2030");
    shape(c, [-0.24, -0.16, 0.26, -0.22, 0.2, -0.5, 0.35, -0.78, 0.55, -0.82, 0.12, -0.6, 0.0, -0.38], "#2a2030");
    shape(c, [-0.23, -0.2, 0.25, -0.26, 0.24, -0.2, -0.23, -0.14], "#6a4a8a");
    dots(c, [0.0, -0.2], 0.035, GOLD, true);
  });
  // A clawed casting hand, raised to hex the hero on an attack.
  const hand: [number, number] = [-0.75 - 0.25 * f.k + lean, -1.0 - 0.35 * f.k];
  limb(c, [[-0.3 + lean, -1.1 + b], [-0.55 + lean, -0.85], hand], 0.08, 0.06, robe);
  for (let i = 0; i < 4; i++) claw(c, hand[0], hand[1], Math.PI * (0.75 + i * 0.15), 0.12, "#8aa060");
  glow(c, hand[0] - 0.1, hand[1] - 0.05, 0.35 + 0.35 * f.k, "rgba(160,255,110,1)", 0.4 + 0.5 * f.k);
}

function ogre(c: C, f: F): void {
  const lean = -0.18 * f.k + 0.12 * f.h;
  const b = f.bob;
  const skin = f.col;
  // The club swings from high behind to a slam on an attack.
  const clubA = -0.5 - 2.0 * f.k * 0.85 + 0.3 * f.h;
  contact(c, 1.15);
  // Back arm holding the club.
  const sh: [number, number] = [0.45 + lean, -1.55 + b];
  const hand: [number, number] = [sh[0] + Math.sin(clubA) * 0.55, sh[1] - Math.cos(clubA) * 0.55 + 0.2];
  // Legs: thick, bowed, wrapped in rags.
  limb(c, [[0.35, -0.6], [0.5, -0.32], [0.42, -0.02]], 0.2, 0.15, skin);
  limb(c, [[-0.3, -0.6], [-0.48, -0.32], [-0.42, -0.02]], 0.22, 0.16, skin);
  shape(c, [-0.72, 0.02, -0.22, 0.02, -0.28, -0.12, -0.62, -0.12], "#4a3426");
  shape(c, [0.18, 0.02, 0.68, 0.02, 0.62, -0.12, 0.28, -0.12], "#4a3426");
  // Belly and torso.
  const torso = () => {
    c.beginPath();
    c.moveTo(-0.7 + lean, -0.55);
    c.bezierCurveTo(-1.05 + lean, -1.1, -0.65 + lean, -1.85 + b, 0.05 + lean, -1.9 + b);
    c.bezierCurveTo(0.75 + lean, -1.85 + b, 0.95, -1.1, 0.7, -0.55);
    c.quadraticCurveTo(0, -0.38, -0.7 + lean, -0.55);
    c.closePath();
  };
  torso();
  c.fillStyle = grad(c, skin, -1.9, -0.4);
  c.fill();
  c.stroke();
  c.save();
  torso();
  c.clip();
  blob(c, -0.1 + lean, -0.85, 0.55, 0.42, f.lite, false);
  hatch(c, -0.6 + lean, -1.7, 1.2, 1.1, 22, 0.08, 1.8, "rgba(30,40,10,0.35)", 5);
  line(c, [-0.3 + lean, -1.2, -0.05 + lean, -1.05, 0.25 + lean, -1.25], "rgba(80,30,20,0.5)", 0.8);
  c.restore();
  // Loincloth and a chain belt with a skull.
  shape(c, [-0.68 + lean, -0.62, 0.7, -0.62, 0.55, -0.2, 0.2, -0.32, -0.1, -0.18, -0.5, -0.3], "#6a4a2a");
  for (let i = 0; i < 7; i++) blob(c, -0.6 + lean + i * 0.2, -0.62, 0.06, 0.04, IRON);
  blob(c, -0.05 + lean, -0.6, 0.1, 0.09, BONE);
  // Tiny head sunk into the shoulders.
  const hx = -0.25 + lean * 1.3;
  const hy = -1.95 + b + f.h * 0.1;
  at(c, hx, hy, -0.1 + f.h * 0.25, () => {
    blob(c, 0, 0, 0.3, 0.28, skin);
    brow(c, -0.08, -0.08, 0.16, shadeSkin("#557a3a"), f);
    eye(c, -0.14, -0.02, 0.06, "#ff4a2a", f, 0.3);
    eye(c, 0.08, -0.04, 0.05, "#ff4a2a", f, -0.1);
    blob(c, -0.2, 0.08, 0.08, 0.06, f.dark);
    const o = 0.04 + 0.1 * f.k;
    maw(c, [-0.24, 0.15, 0.14, 0.14, 0.1, 0.2 + o, -0.2, 0.21 + o]);
    shape(c, [-0.2, 0.2 + o, -0.17, 0.0, -0.13, 0.19 + o], "#f2e2c0");
    shape(c, [0.06, 0.19 + o, 0.1, 0.0, 0.13, 0.18 + o], "#f2e2c0");
    hatch(c, -0.1, -0.28, 0.25, 0.1, 5, 0.06, -1.4, "rgba(30,20,10,0.8)", 7);
  });
  // The club: a log studded with nails.
  limb(c, [sh, [(sh[0] + hand[0]) / 2 + 0.12, (sh[1] + hand[1]) / 2 + 0.05], hand], 0.16, 0.12, skin);
  at(c, hand[0], hand[1], clubA, () => {
    shape(c, [-0.06, 0.15, 0.06, 0.15, 0.16, -0.9, 0.0, -1.05, -0.16, -0.9], "#7a5236");
    hatch(c, -0.1, -0.9, 0.2, 0.9, 8, 0.15, -1.5, "rgba(30,15,5,0.5)", 8);
    for (const [x, y] of [[-0.14, -0.7], [0.15, -0.55], [-0.12, -0.4], [0.13, -0.85]] as const) shape(c, [x, y - 0.03, x + Math.sign(x) * 0.12, y, x, y + 0.03], "#c8ccd6");
  });
  blob(c, hand[0], hand[1], 0.12, 0.11, skin);
  // Front arm hangs heavy with a fist.
  limb(c, [[-0.55 + lean, -1.6 + b], [-0.85 + lean, -1.1], [-0.8 + lean - 0.15 * f.k, -0.7]], 0.15, 0.12, skin);
  blob(c, -0.8 + lean - 0.15 * f.k, -0.66, 0.15, 0.14, skin);
  dots(c, [-0.75 + lean, -1.3, -0.88 + lean, -1.05], 0.035, IRON);
}

export const WILD = { blob: slime, rat, bat, shroom, toad, sprout, goblin, witch, ogre };
