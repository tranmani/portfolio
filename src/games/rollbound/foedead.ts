/**
 * The restless dead and the ones who serve them: skeletons, spirits, cultists
 * and the Hollow King. Same frame as foewild: r units, feet at 0, facing left.
 */
import { BONE, GOLD, HEX, INK, IRON, PEN, STEEL, at, blob, claw, contact, dots, eye, fangs, glow, grad, hatch, limb, line, maw, rope, shape, spikes, type C, type F } from "./foekit";

/** A skull, about 0.5 wide, jaw dropping by o. */
function skull(c: C, f: F, o: number, col = BONE, glowCol = "#7af0ff"): void {
  shape(c, [-0.24, 0.02, -0.26, -0.2, -0.1, -0.33, 0.12, -0.32, 0.25, -0.18, 0.24, 0.04, 0.12, 0.1, -0.12, 0.1], col);
  hatch(c, 0.02, -0.3, 0.12, 0.2, 3, 0.07, 1.2, "rgba(60,40,20,0.5)", 4);
  shape(c, [-0.19, -0.12, -0.05, -0.15, -0.06, -0.03, -0.18, -0.03], "#1a1420");
  shape(c, [0.02, -0.14, 0.15, -0.12, 0.14, -0.02, 0.03, -0.02], "#1a1420");
  eye(c, -0.12, -0.08, 0.045, glowCol, f, 0.2);
  eye(c, 0.08, -0.08, 0.04, glowCol, f, -0.1);
  shape(c, [-0.24, 0.02, -0.2, 0.06, -0.24, 0.08], "#1a1420");
  shape(c, [-0.21, 0.08 + o, 0.12, 0.08 + o, 0.1, 0.2 + o, -0.18, 0.2 + o], col);
  for (let i = 0; i < 5; i++) line(c, [-0.17 + i * 0.065, 0.08, -0.17 + i * 0.065, 0.12], INK, 0.5);
  for (let i = 0; i < 5; i++) line(c, [-0.17 + i * 0.065, 0.08 + o, -0.17 + i * 0.065, 0.12 + o], INK, 0.5);
}

/** A tattered robe from the shoulders (sx,sy) flaring to the hem at y=0. */
function robe(c: C, f: F, sx: number, sy: number, w: number, hem: number, col: string, float = 0): void {
  const n = 9;
  c.beginPath();
  c.moveTo(sx - w, sy);
  c.quadraticCurveTo(sx - w * 1.4, sy * 0.5, -hem, -float);
  for (let i = 0; i < n; i++) {
    const x = -hem + ((i + 0.5) / n) * hem * 2;
    const sway = Math.sin(f.t * 3 + i * 1.7) * 0.05;
    c.lineTo(x + sway, -float + (float ? 0.18 + (i % 3) * 0.08 : 0.05 * (i % 2)));
    c.lineTo(-hem + ((i + 1) / n) * hem * 2, -float);
  }
  c.quadraticCurveTo(sx + w * 1.4, sy * 0.5, sx + w, sy);
  c.closePath();
  c.fillStyle = grad(c, col, sy, 0);
  c.fill();
  c.stroke();
}

function bones(c: C, f: F): void {
  const lean = -0.22 * f.k + 0.15 * f.h;
  const b = f.bob * 0.6;
  const rattle = Math.sin(f.t * 14) * 0.01 * (1 + f.h * 4);
  contact(c, 0.8);
  // Legs: femur, shin and a bony foot.
  for (const s of [1, -1]) {
    const x = s * 0.2;
    limb(c, [[x, -0.95], [x + s * 0.08, -0.5], [x - 0.02, -0.06]], 0.06, 0.05, BONE);
    blob(c, x + s * 0.08, -0.5, 0.06, 0.05, BONE);
    shape(c, [x - 0.22, 0, x + 0.06, 0, x + 0.04, -0.08, x - 0.15, -0.07], BONE);
  }
  // Pelvis and spine.
  shape(c, [-0.3, -1.0, 0.3, -1.0, 0.22, -0.85, 0.0, -0.92, -0.22, -0.85], BONE);
  for (let i = 0; i < 5; i++) blob(c, lean * (i / 5) + rattle, -1.05 - i * 0.1 + b, 0.05, 0.04, BONE);
  // Round shield on the back arm, hacked and rimmed with iron.
  at(c, 0.42 + lean * 0.5, -1.25 + b, 0.15 + f.h * 0.3, () => {
    blob(c, 0, 0, 0.36, 0.4, "#6a4a32");
    for (let i = -2; i <= 2; i++) line(c, [i * 0.13, -0.38, i * 0.13, 0.38], "rgba(30,15,5,0.5)", 0.5);
    c.beginPath();
    c.ellipse(0, 0, 0.36, 0.4, 0, 0, Math.PI * 2);
    c.lineWidth = PEN.w * 2.4;
    c.strokeStyle = IRON;
    c.stroke();
    c.lineWidth = PEN.w;
    c.strokeStyle = INK;
    blob(c, 0, 0, 0.1, 0.1, IRON);
    shape(c, [0.2, -0.32, 0.36, -0.2, 0.3, -0.12], "#3a2a20");
  });
  // Ribcage under a torn tabard.
  at(c, lean * 0.6 + rattle, -1.45 + b, -0.1 + lean * 0.4, () => {
    shape(c, [-0.24, -0.25, 0.24, -0.25, 0.22, 0.08, 0.0, 0.2, -0.22, 0.08], "#3a2430", false);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.ellipse(0, -0.17 + i * 0.09, 0.25 - i * 0.025, 0.05, 0, 0, Math.PI);
      c.lineWidth = PEN.w * 1.6;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = PEN.w * 0.9;
      c.strokeStyle = BONE;
      c.stroke();
    }
    c.lineWidth = PEN.w;
    c.strokeStyle = INK;
    line(c, [0, -0.28, 0, 0.18], BONE, 1.4);
    shape(c, [-0.32, -0.28, 0.32, -0.28, 0.28, -0.18, -0.28, -0.18], BONE);
    shape(c, [-0.12, 0.12, 0.14, 0.12, 0.18, 0.42, 0.05, 0.34, -0.04, 0.45, -0.14, 0.36], "#6a2a3a");
  });
  // Skull, jaw clacking.
  at(c, -0.1 + lean * 1.2 + rattle, -1.95 + b + f.h * 0.08, -0.1 + f.h * 0.3, () => {
    c.scale(1.15, 1.15);
    skull(c, f, 0.02 + 0.12 * f.k + Math.max(0, Math.sin(f.t * 5)) * 0.03);
    shape(c, [-0.3, -0.18, -0.24, -0.38, 0.05, -0.46, 0.28, -0.36, 0.3, -0.16, 0.2, -0.26, -0.2, -0.24], IRON);
    line(c, [-0.15, -0.36, 0.1, -0.42], "rgba(255,255,255,0.4)");
  });
  // Sword arm: a notched blade raised, chopping down on an attack.
  const sh: [number, number] = [-0.25 + lean, -1.68 + b];
  const hand: [number, number] = [-0.55 - 0.25 * f.k + lean, -1.55 + 0.45 * f.k];
  limb(c, [sh, [sh[0] - 0.12, sh[1] + 0.2], hand], 0.05, 0.045, BONE);
  at(c, hand[0], hand[1], -0.55 - 1.5 * f.k, () => {
    shape(c, [-0.045, -0.1, 0.045, -0.1, 0.06, -0.82, 0.02, -0.78, 0.0, -0.9, -0.05, -0.8], STEEL);
    shape(c, [0.03, -0.45, 0.065, -0.5, 0.055, -0.4], "#3a3a44", false);
    line(c, [0.0, -0.15, 0.0, -0.75], "rgba(255,255,255,0.6)", 0.4);
    shape(c, [-0.14, -0.1, 0.14, -0.1, 0.12, -0.05, -0.12, -0.05], "#7a5a3a");
    shape(c, [-0.03, -0.05, 0.03, -0.05, 0.03, 0.12, -0.03, 0.12], "#4a2e22");
  });
  dots(c, [hand[0], hand[1]], 0.05, BONE, true);
}

function wisp(c: C, f: F): void {
  const fl = 0.5 + Math.sin(f.t * 1.6) * 0.12;
  const lean = -0.3 * f.k + 0.2 * f.h;
  const cy = -1.3 - fl * 0.4;
  contact(c, 0.55);
  glow(c, lean, cy, 1.3, f.col, 0.45 + 0.3 * f.k);
  // Three flame layers that flicker and lean back as it drifts.
  const flame = (s: number, col: string, ph: number) => {
    const w = (k: number) => Math.sin(f.t * 7 + ph + k) * 0.08 * s;
    const x = lean;
    const y = cy + 0.15 * s;
    c.beginPath();
    c.moveTo(x - 0.5 * s, y);
    c.bezierCurveTo(x - 0.55 * s, y + 0.5 * s, x + 0.55 * s, y + 0.5 * s, x + 0.5 * s, y);
    c.quadraticCurveTo(x + 0.55 * s, y - 0.4 * s, x + 0.5 * s + w(1) + 0.15 * s, y - 0.85 * s);
    c.quadraticCurveTo(x + 0.3 * s, y - 0.5 * s, x + 0.2 * s, y - 0.6 * s);
    c.quadraticCurveTo(x + 0.25 * s, y - 1.0 * s, x + 0.15 * s + w(2) + 0.2 * s, y - 1.45 * s);
    c.quadraticCurveTo(x - 0.15 * s, y - 1.0 * s, x - 0.15 * s, y - 0.7 * s);
    c.quadraticCurveTo(x - 0.3 * s, y - 0.8 * s, x - 0.3 * s + w(3) + 0.1 * s, y - 1.0 * s);
    c.quadraticCurveTo(x - 0.6 * s, y - 0.5 * s, x - 0.5 * s, y);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  c.globalAlpha *= 0.95;
  flame(1.05, f.dark, 0);
  c.stroke();
  flame(0.8, f.col, 1.3);
  flame(0.5, "#e8fbff", 2.6);
  // A trailing tail of embers below it.
  for (let i = 0; i < 6; i++) {
    const p = (f.t * 0.8 + i / 6) % 1;
    glow(c, lean + Math.sin(i * 1.9 + f.t * 2) * 0.25 + p * 0.3, cy + 0.5 + p * 0.9, 0.08 * (1 - p), "rgba(200,240,255,1)", 1 - p);
  }
  // The face in the fire: hollow eyes and a screaming mouth.
  shape(c, [lean - 0.32, cy - 0.12, lean - 0.12, cy - 0.2, lean - 0.12, cy - 0.04, lean - 0.3, cy - 0.02], "#123050", false);
  shape(c, [lean + 0.02, cy - 0.2, lean + 0.22, cy - 0.12, lean + 0.2, cy - 0.02, lean + 0.02, cy - 0.04], "#123050", false);
  eye(c, lean - 0.21, cy - 0.1, 0.05, "#ffffff", f, 0.2);
  eye(c, lean + 0.11, cy - 0.1, 0.045, "#ffffff", f, -0.2);
  const o = 0.06 + 0.16 * f.k + 0.08 * f.h;
  shape(c, [lean - 0.18, cy + 0.08, lean + 0.06, cy + 0.08, lean + 0.02, cy + 0.12 + o, lean - 0.14, cy + 0.12 + o], "#123050", false);
  // Hex dice orbit it.
  for (let i = 0; i < 3; i++) {
    const a = f.t * 1.4 + (i * Math.PI * 2) / 3;
    const x = lean + Math.cos(a) * 0.85;
    const y = cy + Math.sin(a) * 0.3;
    at(c, x, y, a * 0.7, () => {
      shape(c, [-0.1, -0.1, 0.1, -0.1, 0.1, 0.1, -0.1, 0.1], "#2a3a6a");
      dots(c, [0, 0], 0.025, HEX);
    });
    glow(c, x, y, 0.2, HEX, 0.5);
  }
}

function wraith(c: C, f: F): void {
  const fl = 0.25 + Math.sin(f.t * 1.5) * 0.08;
  const lean = -0.3 * f.k + 0.2 * f.h;
  contact(c, 0.7);
  glow(c, lean, -1.4, 1.2, f.col, 0.25);
  // Chains dangle from the wrists.
  rope(c, [0.35, -1.2 - fl, 0.5, -0.7, 0.42, -0.35 - fl], 0.04, IRON);
  // The shroud, rippling into tatters.
  robe(c, f, lean * 0.8, -1.85 - fl, 0.32, 0.65, f.col, fl);
  c.save();
  c.globalAlpha *= 0.35;
  hatch(c, -0.5 + lean * 0.5, -1.6 - fl, 1.0, 1.3, 16, 0.25, 1.4, "#ffffff", 3);
  c.restore();
  // Back arm.
  limb(c, [[0.2 + lean, -1.65 - fl], [0.45, -1.35 - fl], [0.38, -1.15 - fl]], 0.12, 0.08, f.dark);
  for (let i = 0; i < 4; i++) claw(c, 0.38, -1.15 - fl, Math.PI * (0.35 + i * 0.12), 0.18, "#d8e0f0");
  // The hood: deep shadow with two cold eyes and a hint of a skull.
  at(c, -0.12 + lean * 1.2, -2.05 - fl + f.h * 0.08, -0.2 + f.h * 0.3, () => {
    shape(c, [-0.36, 0.25, -0.38, -0.1, -0.15, -0.42, 0.18, -0.4, 0.36, -0.1, 0.4, 0.3, 0.2, 0.15, 0.1, 0.32], f.col);
    shape(c, [-0.26, 0.2, -0.26, -0.08, -0.08, -0.26, 0.15, -0.22, 0.24, 0.0, 0.2, 0.24], "#0e0a18");
    c.save();
    c.globalAlpha *= 0.3;
    skull(c, f, 0.05 + 0.12 * f.k, "#9aa8c8");
    c.restore();
    eye(c, -0.12, -0.04, 0.06, "#9af0ff", f, 0.25);
    eye(c, 0.07, -0.05, 0.05, "#9af0ff", f, -0.1);
    line(c, [-0.3, -0.05, -0.12, -0.35], "rgba(255,255,255,0.4)");
  });
  // Front arm reaching out, long fingers raking on an attack.
  const hand: [number, number] = [-0.72 - 0.5 * f.k + lean, -1.45 - fl + 0.2 * f.k];
  limb(c, [[-0.2 + lean, -1.7 - fl], [-0.45 + lean, -1.5 - fl], hand], 0.13, 0.07, f.col);
  rope(c, [hand[0] + 0.1, hand[1], hand[0] + 0.1, hand[1] + 0.35, hand[0] + 0.2, hand[1] + 0.6], 0.04, IRON);
  for (let i = 0; i < 4; i++) claw(c, hand[0], hand[1], Math.PI * (0.8 + i * 0.13) - 0.5 * f.k, 0.24, "#d8e0f0");
  if (f.k > 0.2) for (let i = 0; i < 3; i++) line(c, [hand[0] - 0.1, hand[1] - 0.1 + i * 0.12, hand[0] - 0.55, hand[1] + 0.05 + i * 0.12], `rgba(180,240,255,${f.k * 0.7})`, 1);
}

function cultist(c: C, f: F): void {
  const lean = -0.22 * f.k + 0.15 * f.h;
  const b = f.bob * 0.5;
  contact(c, 0.8);
  robe(c, f, lean * 0.8, -1.55 + b, 0.3, 0.72, f.col);
  // Stitched sash with dangling dice charms.
  shape(c, [-0.42 + lean * 0.6, -1.0, 0.42, -0.98, 0.4, -0.88, -0.44 + lean * 0.6, -0.9], "#2a1420");
  for (const [x, l] of [[-0.25, 0.25], [0.0, 0.35], [0.22, 0.2]] as const) {
    line(c, [x, -0.9, x + Math.sin(f.t * 2 + x * 9) * 0.03, -0.9 + l], GOLD, 0.6);
    at(c, x + Math.sin(f.t * 2 + x * 9) * 0.03, -0.9 + l, f.t + x * 5, () => {
      shape(c, [-0.05, -0.05, 0.05, -0.05, 0.05, 0.05, -0.05, 0.05], BONE);
      dots(c, [0, 0], 0.012, INK);
    });
  }
  hatch(c, -0.45, -0.8, 0.9, 0.7, 10, 0.2, 1.5, "rgba(0,0,0,0.3)", 6);
  // Back hand clutching a curved ritual knife.
  limb(c, [[0.18 + lean, -1.45 + b], [0.42, -1.2], [0.36, -1.0]], 0.1, 0.07, f.dark);
  at(c, 0.36, -1.0, 0.6, () => {
    c.beginPath();
    c.moveTo(-0.03, 0);
    c.quadraticCurveTo(0.12, -0.3, -0.05, -0.5);
    c.quadraticCurveTo(0.04, -0.25, 0.03, 0);
    c.closePath();
    c.fillStyle = STEEL;
    c.fill();
    c.stroke();
  });
  // Hood with a bone mask carved into a grin.
  at(c, -0.1 + lean * 1.2, -1.78 + b + f.h * 0.08, -0.15 + f.h * 0.3, () => {
    shape(c, [-0.32, 0.22, -0.36, -0.12, -0.12, -0.4, 0.05, -0.5, 0.25, -0.3, 0.36, 0.0, 0.34, 0.28], f.dark);
    shape(c, [-0.24, 0.18, -0.24, -0.12, -0.04, -0.24, 0.16, -0.16, 0.22, 0.04, 0.16, 0.2], "#120a14");
    shape(c, [-0.2, 0.12, -0.21, -0.12, -0.02, -0.2, 0.14, -0.12, 0.15, 0.1, -0.03, 0.18], BONE);
    eye(c, -0.12, -0.06, 0.045, "#ff4a7a", f, 0.25);
    eye(c, 0.05, -0.07, 0.04, "#ff4a7a", f, -0.1);
    line(c, [-0.14, 0.06, -0.04, 0.1, 0.08, 0.05], INK, 0.8);
    for (let i = 0; i < 4; i++) line(c, [-0.12 + i * 0.05, 0.05, -0.12 + i * 0.05, 0.1], INK, 0.4);
    line(c, [-0.02, -0.2, -0.02, 0.17], "rgba(140,40,60,0.6)", 0.6);
  });
  // Front hand thrusts a glowing die forward.
  const hand: [number, number] = [-0.62 - 0.3 * f.k + lean, -1.25 - 0.15 * f.k];
  limb(c, [[-0.22 + lean, -1.5 + b], [-0.45 + lean, -1.3], hand], 0.11, 0.08, f.col);
  glow(c, hand[0] - 0.08, hand[1] - 0.15, 0.5 + 0.3 * f.k, "#ff4a7a", 0.5 + 0.4 * f.k);
  at(c, hand[0] - 0.08, hand[1] - 0.15, f.t * 1.5, () => {
    shape(c, [-0.13, -0.13, 0.13, -0.13, 0.13, 0.13, -0.13, 0.13], "#2a0e18");
    dots(c, [-0.06, -0.06, 0.06, 0.06, 0, 0], 0.025, "#ff7a9a");
  });
  blob(c, hand[0], hand[1], 0.06, 0.06, "#c8a8a0");
}

function acolyte(c: C, f: F): void {
  const lean = -0.18 * f.k + 0.15 * f.h;
  const b = f.bob * 0.5;
  const sw = Math.sin(f.t * 2.2) * 0.25 + 0.6 * f.k;
  contact(c, 0.85);
  // Staff topped with a bell and a hanging skull lamp.
  at(c, 0.48, -0.05, 0.08, () => {
    shape(c, [-0.04, 0.05, 0.04, 0.05, 0.05, -2.2, -0.05, -2.2], "#3a2a20");
    shape(c, [-0.2, -2.2, 0.2, -2.2, 0.14, -2.3, 0.0, -2.42, -0.14, -2.3], GOLD);
    shape(c, [-0.1, -2.12, 0.1, -2.12, 0.14, -1.98, -0.14, -1.98], GOLD);
  });
  robe(c, f, lean * 0.6, -1.6 + b, 0.34, 0.8, f.col);
  // Bone beads and a stole with grave runes.
  shape(c, [-0.18 + lean * 0.6, -1.5, -0.05 + lean * 0.5, -1.5, -0.12, 0.0, -0.3, 0.0], "#d8cfae");
  for (let i = 0; i < 4; i++) line(c, [-0.24 + lean * 0.4 * (1 - i / 4), -1.2 + i * 0.3, -0.12 + lean * 0.4 * (1 - i / 4), -1.12 + i * 0.3], "#4a3a2a", 1);
  for (let i = 0; i < 7; i++) blob(c, -0.25 + lean * 0.5 + i * 0.08, -1.35 + Math.abs(i - 3) * -0.03 + 0.1, 0.035, 0.035, BONE);
  // The skull-masked head under a tall mitre.
  at(c, -0.1 + lean * 1.2, -1.85 + b + f.h * 0.08, -0.12 + f.h * 0.3, () => {
    blob(c, 0, 0.0, 0.26, 0.28, f.dark);
    c.scale(0.9, 0.9);
    skull(c, f, 0.02 + 0.08 * f.k, "#e8e0c8", "#a6f06a");
    shape(c, [-0.28, -0.24, -0.2, -0.75, 0.0, -0.95, 0.2, -0.75, 0.28, -0.24], f.col);
    shape(c, [-0.06, -0.3, 0.06, -0.3, 0.06, -0.8, -0.06, -0.8], GOLD);
    shape(c, [-0.18, -0.55, 0.18, -0.55, 0.18, -0.47, -0.18, -0.47], GOLD);
  });
  // A smoking censer swinging on a chain from the front hand.
  const hand: [number, number] = [-0.55 - 0.15 * f.k + lean, -1.3 - 0.1 * f.k];
  limb(c, [[-0.25 + lean, -1.5 + b], [-0.48 + lean, -1.45], hand], 0.1, 0.07, f.col);
  const cx = hand[0] - Math.sin(sw) * 0.55;
  const cy = hand[1] + Math.cos(sw) * 0.55;
  line(c, [hand[0], hand[1], cx, cy - 0.1], IRON, 0.8);
  blob(c, cx, cy, 0.14, 0.12, GOLD);
  shape(c, [cx - 0.14, cy - 0.02, cx + 0.14, cy - 0.02, cx + 0.1, cy - 0.12, cx - 0.1, cy - 0.12], "#a07a2a");
  glow(c, cx, cy, 0.3, "#a6f06a", 0.6);
  for (let i = 0; i < 5; i++) {
    const p = (f.t * 0.5 + i / 5) % 1;
    c.fillStyle = `rgba(170,240,120,${0.35 * (1 - p)})`;
    c.beginPath();
    c.arc(cx + Math.sin(p * 6 + i) * 0.1 + p * 0.2, cy - 0.15 - p * 0.9, 0.06 + p * 0.12, 0, Math.PI * 2);
    c.fill();
  }
  blob(c, hand[0], hand[1], 0.055, 0.055, "#c8c0a0");
}

function watcher(c: C, f: F): void {
  const fl = 0.15 + Math.sin(f.t * 1.3) * 0.1;
  const lean = -0.15 * f.k + 0.15 * f.h;
  const cy = -1.4 - fl;
  contact(c, 0.6);
  // Tentacles below, curling.
  for (let i = 0; i < 6; i++) {
    const x0 = -0.45 + i * 0.18 + lean;
    const sw = Math.sin(f.t * 2 + i * 1.3) * 0.2;
    rope(c, [x0, cy + 0.5, x0 + sw, cy + 0.95, x0 - sw * 0.5 + (i - 2.5) * 0.06, cy + 1.3 + (i % 2) * 0.1], 0.09 - i * 0.004, i % 2 ? f.dark : f.col);
  }
  // Small eyes on stalks around the main body.
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI * (0.15 + i * 0.23) + Math.sin(f.t * 1.5 + i) * 0.1;
    const x = lean + Math.cos(a) * 1.05;
    const y = cy + Math.sin(a) * 0.95;
    rope(c, [lean + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5, x * 0.8 + lean * 0.2, y + 0.1, x, y], 0.05, f.dark);
    blob(c, x, y, 0.11, 0.11, "#f0e6d8");
    blob(c, x - 0.03, y, 0.05, 0.05, "#c03a5a", false);
    blob(c, x - 0.035, y, 0.022, 0.022, INK, false);
  }
  // The body: a fleshy orb with plates and veins.
  blob(c, lean, cy, 0.68, 0.62, f.col);
  c.save();
  c.beginPath();
  c.ellipse(lean, cy, 0.68, 0.62, 0, 0, Math.PI * 2);
  c.clip();
  hatch(c, lean - 0.5, cy - 0.5, 1.0, 1.0, 16, 0.12, 0.6, "rgba(40,10,30,0.4)", 8);
  shape(c, [lean - 0.5, cy - 0.45, lean + 0.2, cy - 0.65, lean + 0.6, cy - 0.3, lean + 0.4, cy - 0.38, lean - 0.1, cy - 0.5], f.dark);
  c.restore();
  // The great eye: lids, veined white, slit pupil that narrows on attack.
  const ex = lean - 0.12;
  const open = Math.max(0.1, (1 - f.b) * (1 - 0.6 * f.h));
  shape(c, [ex - 0.48, cy + 0.02, ex, cy - 0.42 * open - 0.04, ex + 0.44, cy, ex, cy + 0.36 * open + 0.04], f.dark);
  c.save();
  c.beginPath();
  c.ellipse(ex, cy, 0.4, 0.35 * open, 0, 0, Math.PI * 2);
  c.fillStyle = "#f4ece0";
  c.fill();
  c.stroke();
  c.clip();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    line(c, [ex + Math.cos(a) * 0.4, cy + Math.sin(a) * 0.35, ex + Math.cos(a + 0.3) * 0.25, cy + Math.sin(a + 0.4) * 0.22], "rgba(190,40,60,0.7)", 0.5);
  }
  const px = ex - 0.08 - 0.06 * f.k;
  blob(c, px, cy, 0.2, 0.2, "#7a3ad0");
  blob(c, px, cy, 0.13, 0.13, "#c58cf0", false);
  shape(c, [px - 0.03 + 0.015 * f.k, cy - 0.18, px + 0.03 - 0.015 * f.k, cy - 0.18, px + 0.03 - 0.015 * f.k, cy + 0.18, px - 0.03 + 0.015 * f.k, cy + 0.18], INK, false);
  blob(c, px - 0.08, cy - 0.08, 0.04, 0.04, "#ffffff", false);
  c.restore();
  glow(c, px, cy, 0.5, HEX, 0.3 + 0.6 * f.k);
  // On attack, a beam of void light.
  if (f.k > 0.15) {
    c.save();
    c.globalAlpha *= f.k;
    c.fillStyle = "rgba(200,140,255,0.55)";
    c.beginPath();
    c.moveTo(px, cy - 0.1);
    c.lineTo(px - 1.6, cy - 0.25);
    c.lineTo(px - 1.6, cy + 0.25);
    c.lineTo(px, cy + 0.1);
    c.fill();
    c.restore();
  }
}

function reaper(c: C, f: F): void {
  const lean = -0.2 * f.k + 0.15 * f.h;
  const fl = 0.15 + Math.sin(f.t * 1.4) * 0.06;
  // The scythe sweeps from up behind to low in front.
  const sa = 0.4 - 2.3 * f.k + 0.2 * f.h;
  contact(c, 0.85);
  glow(c, 0, -1.3, 1.4, "#3a1a4a", 0.5);
  const hand: [number, number] = [-0.35 + lean, -1.35 - fl];
  at(c, hand[0], hand[1], sa, () => {
    shape(c, [-0.04, 0.9, 0.04, 0.9, 0.05, -1.3, -0.05, -1.3], "#2a1e18");
    for (let i = 0; i < 4; i++) line(c, [-0.05, 0.6 - i * 0.5, 0.05, 0.55 - i * 0.5], "#6a5a3a", 1);
    c.beginPath();
    c.moveTo(0.0, -1.28);
    c.quadraticCurveTo(-0.6, -1.55, -1.2, -1.05);
    c.quadraticCurveTo(-0.7, -1.32, -0.02, -1.12);
    c.closePath();
    c.fillStyle = STEEL;
    c.fill();
    c.stroke();
    line(c, [-0.1, -1.27, -0.6, -1.4, -1.1, -1.1], "rgba(255,255,255,0.7)", 0.5);
    shape(c, [-0.06, -1.35, 0.08, -1.35, 0.08, -1.18, -0.06, -1.18], IRON);
  });
  if (f.k > 0.3) {
    c.save();
    c.globalAlpha *= (f.k - 0.3) * 1.2;
    c.strokeStyle = "rgba(220,200,255,0.6)";
    c.lineWidth = 0.12;
    c.beginPath();
    c.arc(hand[0], hand[1], 1.45, -2.4, -0.1, true);
    c.stroke();
    c.restore();
  }
  robe(c, f, lean * 0.8, -2.0 - fl, 0.36, 0.78, f.col, fl);
  c.save();
  c.globalAlpha *= 0.4;
  hatch(c, -0.6, -1.8, 1.2, 1.6, 20, 0.3, 1.45, "#000000", 9);
  c.restore();
  // Skeletal hands on the haft.
  dots(c, [hand[0], hand[1], hand[0] + Math.sin(sa) * 0.45, hand[1] - Math.cos(sa) * 0.45], 0.08, BONE, true);
  limb(c, [[-0.1 + lean, -1.85 - fl], [-0.25 + lean, -1.55 - fl], hand], 0.14, 0.09, f.dark);
  // The hood: a skull deep inside, a ring of candle smoke.
  at(c, -0.05 + lean * 1.2, -2.25 - fl + f.h * 0.08, -0.15 + f.h * 0.3, () => {
    shape(c, [-0.4, 0.3, -0.42, -0.1, -0.2, -0.45, 0.15, -0.5, 0.4, -0.2, 0.45, 0.3, 0.25, 0.2, 0.05, 0.35], f.col);
    shape(c, [-0.3, 0.24, -0.3, -0.08, -0.1, -0.3, 0.16, -0.28, 0.28, -0.02, 0.24, 0.24], "#0a0610");
    c.scale(0.85, 0.85);
    skull(c, f, 0.03 + 0.12 * f.k, "#d8d0bc", "#ff5a3a");
  });
}

function king(c: C, f: F): void {
  const lean = -0.15 * f.k + 0.12 * f.h;
  const b = f.bob * 0.5;
  // Rests tipped forward so the blade stays under the arena's height allowance.
  const sa = -0.6 - 1.6 * f.k + 0.2 * f.h;
  contact(c, 1.1);
  glow(c, 0, -1.6, 1.8, f.col, 0.35);
  // The cape: a torn royal mantle that swirls behind.
  c.beginPath();
  c.moveTo(-0.35 + lean, -2.0 + b);
  c.quadraticCurveTo(0.6, -1.9, 1.05 + Math.sin(f.t * 1.5) * 0.06, -0.05);
  for (let i = 0; i < 6; i++) c.lineTo(1.05 - (i + 0.5) * 0.25, 0.1 * (i % 2) - 0.12 + Math.sin(f.t * 2 + i) * 0.03), c.lineTo(1.05 - (i + 1) * 0.25, -0.02);
  c.quadraticCurveTo(0.0, -1.0, -0.35 + lean, -2.0 + b);
  c.closePath();
  c.fillStyle = grad(c, "#4a2a6a", -2, 0);
  c.fill();
  c.stroke();
  hatch(c, 0.1, -1.6, 0.8, 1.4, 14, 0.25, 1.4, "rgba(0,0,0,0.35)", 3);
  // Legs in black plate.
  for (const s of [1, -1]) {
    limb(c, [[s * 0.22, -1.05], [s * 0.28, -0.55], [s * 0.24, -0.08]], 0.17, 0.13, "#3a3448");
    shape(c, [s * 0.24 - 0.22, 0, s * 0.24 + 0.14, 0, s * 0.24 + 0.1, -0.14, s * 0.24 - 0.16, -0.14], "#2a2438");
    blob(c, s * 0.28, -0.55, 0.12, 0.1, GOLD);
  }
  // Breastplate split open on a glowing hollow.
  const torso = () => {
    c.beginPath();
    c.moveTo(-0.52 + lean, -2.05 + b);
    c.lineTo(0.55 + lean * 0.5, -2.05 + b);
    c.lineTo(0.42, -1.05);
    c.lineTo(-0.42, -1.05);
    c.closePath();
  };
  torso();
  c.fillStyle = grad(c, "#4a4060", -2.1, -1.0);
  c.fill();
  c.stroke();
  const pulse = 0.6 + Math.sin(f.t * 3) * 0.2 + 0.3 * f.k;
  shape(c, [lean * 0.7 - 0.08, -1.85 + b, lean * 0.7 + 0.14, -1.7 + b, lean * 0.7 + 0.06, -1.45, lean * 0.7 + 0.16, -1.25, lean * 0.7 - 0.1, -1.35, lean * 0.7 - 0.02, -1.6], "#120818");
  glow(c, lean * 0.7 + 0.03, -1.55, 0.6, f.col, pulse);
  blob(c, lean * 0.7 + 0.03, -1.55, 0.06, 0.08, "#ffffff", false);
  line(c, [-0.45 + lean, -1.95 + b, 0.45 + lean * 0.5, -1.95 + b], GOLD, 1.4);
  shape(c, [-0.48, -1.12, 0.48, -1.12, 0.45, -0.98, -0.45, -0.98], GOLD);
  // Spiked pauldrons.
  for (const [x, s] of [[0.5, 1], [-0.52, -1]] as const) {
    blob(c, x + lean, -1.98 + b, 0.26, 0.18, "#3a3448");
    spikes(c, [x + lean - 0.22 * s, -2.05 + b, x + lean, -2.16 + b, x + lean + 0.22 * s, -2.05 + b], 0.18, "#d8d0e8", s);
  }
  // Head: an empty helm under a broken crown, eyes of violet fire.
  at(c, -0.05 + lean * 1.2, -2.38 + b + f.h * 0.06, -0.08 + f.h * 0.2, () => {
    shape(c, [-0.28, 0.2, -0.3, -0.18, -0.15, -0.3, 0.18, -0.3, 0.3, -0.16, 0.28, 0.22, 0.0, 0.28], "#4a4060");
    shape(c, [-0.24, -0.04, 0.24, -0.06, 0.22, 0.02, -0.22, 0.04], "#0a0610");
    eye(c, -0.12, -0.02, 0.06, "#e0b0ff", f, 0.15);
    eye(c, 0.08, -0.03, 0.055, "#e0b0ff", f, -0.1);
    for (let i = 0; i < 4; i++) line(c, [-0.12 + i * 0.08, 0.08, -0.12 + i * 0.08, 0.2], "#0a0610", 0.8);
    // Crown with one snapped tine.
    shape(c, [-0.3, -0.28, -0.32, -0.62, -0.18, -0.42, -0.08, -0.7, 0.04, -0.44, 0.14, -0.52, 0.18, -0.4, 0.32, -0.6, 0.3, -0.28], GOLD);
    dots(c, [-0.08, -0.36, 0.16, -0.36], 0.04, "#c03a5a", true);
    line(c, [-0.25, -0.33, 0.25, -0.33], "rgba(255,240,180,0.6)");
  });
  // The greatsword in both hands.
  const hand: [number, number] = [-0.5 + lean - 0.2 * f.k, -1.45 + b + 0.2 * f.k];
  limb(c, [[0.35 + lean, -1.92 + b], [0.0 + lean, -1.55], hand], 0.13, 0.1, "#3a3448");
  at(c, hand[0], hand[1], sa, () => {
    shape(c, [-0.09, -0.18, 0.09, -0.18, 0.1, -1.66, 0.0, -1.85, -0.1, -1.66], "#cfc4e8");
    shape(c, [-0.02, -0.25, 0.02, -0.25, 0.02, -1.6, -0.02, -1.6], "#7a5ab0", false);
    glow(c, 0, -0.92, 0.4, f.col, 0.4 + 0.4 * f.k);
    shape(c, [-0.32, -0.18, 0.32, -0.18, 0.26, -0.08, -0.26, -0.08], GOLD);
    shape(c, [-0.04, -0.08, 0.04, -0.08, 0.04, 0.22, -0.04, 0.22], "#2a1a30");
    blob(c, 0, 0.26, 0.06, 0.06, GOLD);
  });
  limb(c, [[-0.45 + lean, -1.92 + b], [-0.62 + lean, -1.6], hand], 0.14, 0.1, "#3a3448");
  blob(c, hand[0], hand[1], 0.11, 0.1, "#2a2438");
  if (f.k > 0.25) {
    c.save();
    c.globalAlpha *= (f.k - 0.25) * 1.3;
    c.strokeStyle = "rgba(200,160,255,0.7)";
    c.lineWidth = 0.14;
    c.beginPath();
    c.arc(hand[0], hand[1], 1.8, -2.0, -0.5, false);
    c.stroke();
    c.restore();
  }
}

export const DEAD = { bones, wisp, wraith, cultist, acolyte, eye: watcher, reaper, king };
