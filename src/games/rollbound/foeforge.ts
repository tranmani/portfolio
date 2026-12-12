/**
 * Things of stone, steel and spellcraft: golems, gargoyles, knights, the
 * Warden, the Mirror Mage, mimics and the minotaur. r units, feet at 0, facing left.
 */
import { GOLD, INK, IRON, PEN, STEEL, at, blob, brow, claw, contact, dots, eye, fangs, glow, grad, hatch, limb, line, maw, rope, shape, spikes, type C, type F } from "./foekit";

/** Crack lines across a stone surface. */
function cracks(c: C, pts: number[][], col = "rgba(20,10,5,0.6)"): void {
  for (const p of pts) line(c, p, col, 0.7);
}

function golem(c: C, f: F): void {
  const lean = -0.15 * f.k + 0.12 * f.h;
  const b = f.bob * 0.4;
  const rune = 0.55 + Math.sin(f.t * 2.5) * 0.2 + 0.3 * f.k;
  contact(c, 1.05);
  // Stubby legs like stacked bricks.
  for (const s of [1, -1]) {
    shape(c, [s * 0.15 - 0.22, 0, s * 0.15 + 0.24, 0, s * 0.15 + 0.2, -0.6, s * 0.15 - 0.2, -0.62], f.dark);
    line(c, [s * 0.15 - 0.2, -0.3, s * 0.15 + 0.2, -0.3], "rgba(20,10,5,0.5)");
  }
  // Back arm resting heavy.
  limb(c, [[0.55 + lean, -1.6 + b], [0.78, -1.15], [0.72, -0.7]], 0.2, 0.18, f.dark);
  blob(c, 0.72, -0.62, 0.24, 0.2, f.dark);
  // Torso: a rough block with moss and a glowing rune.
  const torso = () => {
    c.beginPath();
    c.moveTo(-0.62 + lean, -0.55);
    c.lineTo(-0.78 + lean, -1.45 + b);
    c.lineTo(-0.4 + lean, -1.88 + b);
    c.lineTo(0.5 + lean, -1.85 + b);
    c.lineTo(0.72 + lean * 0.5, -1.35 + b);
    c.lineTo(0.6, -0.55);
    c.closePath();
  };
  torso();
  c.fillStyle = grad(c, f.col, -1.9, -0.5);
  c.fill();
  c.stroke();
  cracks(c, [[-0.5 + lean, -1.5, -0.3 + lean, -1.3, -0.35 + lean, -1.05], [0.3 + lean, -1.7, 0.4, -1.4, 0.55, -1.3], [-0.2, -0.8, 0.0, -0.7, 0.2, -0.85]]);
  hatch(c, -0.6 + lean, -1.8, 1.2, 1.2, 18, 0.06, 0.4, "rgba(255,230,200,0.25)", 7);
  shape(c, [-0.42 + lean, -1.86 + b, 0.48 + lean, -1.84 + b, 0.6 + lean * 0.5, -1.6 + b, 0.3 + lean, -1.7 + b, 0.0 + lean, -1.62 + b, -0.3 + lean, -1.72 + b, -0.6 + lean, -1.6 + b], "#4a7a3a");
  hatch(c, -0.5 + lean, -1.85 + b, 1.0, 0.15, 10, 0.06, -1.4, "rgba(150,210,110,0.7)", 2);
  glow(c, -0.05 + lean, -1.2, 0.55, "#ffb04a", rune);
  shape(c, [-0.05 + lean, -1.42, 0.12 + lean, -1.2, -0.05 + lean, -0.98, -0.22 + lean, -1.2], "#2a1408");
  shape(c, [-0.05 + lean, -1.34, 0.06 + lean, -1.2, -0.05 + lean, -1.06, -0.16 + lean, -1.2], "#ffc06a", false);
  // Head: a small boulder sunk in the shoulders with a burning slit.
  at(c, -0.3 + lean * 1.2, -1.98 + b + f.h * 0.06, -0.05 + f.h * 0.2, () => {
    shape(c, [-0.26, 0.1, -0.3, -0.16, -0.12, -0.3, 0.16, -0.28, 0.28, -0.08, 0.24, 0.12], f.col);
    shape(c, [-0.24, -0.08, 0.14, -0.1, 0.12, -0.02, -0.22, 0.0], "#2a1408");
    eye(c, -0.12, -0.05, 0.07, "#ffb04a", f, 0.05);
    eye(c, 0.05, -0.06, 0.06, "#ffb04a", f, -0.05);
    brow(c, -0.08, -0.14, 0.14, f.dark, f);
  });
  // Front arm: a huge fist that punches forward on an attack.
  const fist: [number, number] = [-0.9 - 0.6 * f.k + lean, -0.85 - 0.35 * f.k];
  limb(c, [[-0.55 + lean, -1.65 + b], [-0.92 + lean - 0.2 * f.k, -1.3 - 0.1 * f.k], fist], 0.22, 0.2, f.col);
  shape(c, [fist[0] - 0.32, fist[1] - 0.22, fist[0] + 0.22, fist[1] - 0.26, fist[0] + 0.26, fist[1] + 0.2, fist[0] - 0.28, fist[1] + 0.22], f.col);
  for (let i = 0; i < 3; i++) line(c, [fist[0] - 0.3, fist[1] - 0.1 + i * 0.12, fist[0] - 0.12, fist[1] - 0.1 + i * 0.12], "rgba(20,10,5,0.6)");
  cracks(c, [[fist[0], fist[1] - 0.2, fist[0] + 0.08, fist[1]]]);
  if (f.k > 0.4) for (let i = 0; i < 4; i++) line(c, [fist[0] - 0.4, fist[1] - 0.3 + i * 0.2, fist[0] - 0.65, fist[1] - 0.4 + i * 0.27], `rgba(255,220,180,${f.k * 0.8})`, 1);
}

function gargoyle(c: C, f: F): void {
  const lean = -0.35 * f.k + 0.15 * f.h;
  const b = f.bob * 0.5;
  const flap = Math.sin(f.t * 2) * 0.12 + 0.35 * f.k;
  contact(c, 1.0);
  // Wings spread wide behind it.
  for (const s of [1, 0.75]) {
    const wy = -2.1 - flap * s;
    shape(c, [0.15, -1.5 + b, 0.5, -1.9, 0.95 * s + 0.2, wy, 1.2 * s + 0.1, -1.45, 1.05 * s, -1.6, 0.92 * s, -1.25, 0.78 * s, -1.38, 0.6 * s, -1.05, 0.35, -1.15], s === 1 ? f.dark : f.col);
    for (const [x, y] of [[1.2 * s + 0.1, -1.45], [0.92 * s, -1.25], [0.6 * s, -1.05]]) line(c, [0.5, -1.9, x!, y!], "rgba(10,10,20,0.5)", 0.6);
    claw(c, 0.95 * s + 0.2, wy, -1.2, 0.14);
  }
  // Tail with a spade tip.
  rope(c, [0.4, -0.35, 1.0, -0.2, 1.05, -0.65 + Math.sin(f.t * 1.5) * 0.08], 0.07, f.dark);
  shape(c, [1.05, -0.62, 1.15, -0.78, 1.18, -0.6, 1.08, -0.55], f.dark);
  // Crouched haunches.
  limb(c, [[0.3, -0.75], [0.55, -0.4], [0.32, -0.04]], 0.2, 0.08, f.col);
  for (let i = 0; i < 3; i++) claw(c, 0.32, -0.04, Math.PI - 0.2 + i * 0.25, 0.12);
  // Body: a hunched stone torso with chipped plates.
  at(c, 0.0 + lean * 0.6, -1.05 + b, -0.45 + lean * 0.6, () => {
    blob(c, 0, 0, 0.5, 0.58, f.col);
    blob(c, -0.12, 0.12, 0.28, 0.35, f.lite, false);
    hatch(c, -0.4, -0.45, 0.8, 0.9, 16, 0.07, 0.3, "rgba(255,255,255,0.18)", 2);
    cracks(c, [[-0.2, -0.4, -0.05, -0.2, -0.15, 0.0], [0.2, 0.1, 0.32, 0.3]]);
    spikes(c, [0.35, -0.45, 0.5, -0.1, 0.45, 0.25], 0.12, f.dark, -1);
  });
  // Front leg.
  limb(c, [[-0.25 + lean * 0.5, -0.65], [-0.4 + lean * 0.5, -0.3], [-0.32 + lean * 0.3, -0.04]], 0.16, 0.08, f.col);
  for (let i = 0; i < 3; i++) claw(c, -0.32 + lean * 0.3, -0.04, Math.PI - 0.2 + i * 0.25, 0.12);
  // Head: horned, with a snarling stone muzzle.
  at(c, -0.42 + lean * 1.4, -1.62 + b + f.h * 0.08, -0.1 + f.h * 0.3 - 0.15 * f.k, () => {
    shape(c, [0.02, -0.2, 0.2, -0.24, 0.42, -0.42, 0.5, -0.72, 0.36, -0.5, 0.14, -0.36], "#4a4a58");
    blob(c, 0, 0, 0.28, 0.26, f.col);
    shape(c, [-0.1, -0.05, -0.48, 0.04, -0.46, 0.18, -0.12, 0.18], f.col);
    const o = 0.03 + 0.14 * f.k;
    maw(c, [-0.46, 0.12, -0.12, 0.12, -0.15, 0.18 + o, -0.42, 0.16 + o]);
    fangs(c, -0.44, 0.12, -0.14, 0.12, 4, 0.06, 1);
    fangs(c, -0.42, 0.16 + o, -0.15, 0.18 + o, 3, 0.05, -1);
    eye(c, -0.16, -0.05, 0.07, "#ff6a2a", f, 0.3);
    brow(c, -0.16, -0.12, 0.09, f.dark, f);
    shape(c, [-0.14, -0.2, 0.04, -0.24, 0.0, -0.44, 0.18, -0.66, -0.12, -0.5], "#5a5a68");
    for (let i = 0; i < 3; i++) line(c, [0.0 - i * 0.02, -0.3 - i * 0.1, 0.07 - i * 0.02, -0.33 - i * 0.1], "rgba(0,0,0,0.5)", 0.5);
    cracks(c, [[0.05, -0.2, 0.12, 0.0]]);
  });
  // Raking arm.
  const hand: [number, number] = [-0.8 - 0.4 * f.k + lean, -1.15 + 0.2 * f.k];
  limb(c, [[-0.25 + lean, -1.35 + b], [-0.6 + lean, -1.4 + b], hand], 0.12, 0.08, f.col);
  for (let i = 0; i < 4; i++) claw(c, hand[0], hand[1], Math.PI * (0.7 + i * 0.12), 0.18);
}

function blades(c: C, f: F): void {
  const lean = -0.25 * f.k + 0.15 * f.h;
  const b = f.bob * 0.6;
  const scarf = Math.sin(f.t * 4) * 0.08;
  contact(c, 0.8);
  // Wide fencing stance.
  limb(c, [[0.15, -0.95], [0.42, -0.5], [0.5, -0.05]], 0.1, 0.07, "#2a2a3a");
  shape(c, [0.38, 0, 0.66, 0, 0.6, -0.1, 0.42, -0.1], "#1a1a24");
  limb(c, [[-0.1, -0.95], [-0.42 + lean * 0.4, -0.58], [-0.5 + lean * 0.4, -0.05]], 0.11, 0.07, "#2a2a3a");
  shape(c, [-0.75 + lean * 0.4, 0, -0.42 + lean * 0.4, 0, -0.46 + lean * 0.4, -0.1, -0.68 + lean * 0.4, -0.1], "#1a1a24");
  // Long scarf streaming behind.
  rope(c, [0.0 + lean, -1.72 + b, 0.55, -1.75 + scarf, 1.0, -1.55 - scarf], 0.12, "#a02a3a");
  rope(c, [0.0 + lean, -1.7 + b, 0.45, -1.55 - scarf, 0.85, -1.3 + scarf], 0.1, "#7a1a2a");
  // Back blade, held reversed.
  const bh: [number, number] = [0.42 + lean * 0.5, -1.15 + b - 0.25 * f.k];
  limb(c, [[0.15 + lean, -1.6 + b], [0.38 + lean * 0.5, -1.4], bh], 0.08, 0.06, "#3a3a4a");
  at(c, bh[0], bh[1], 2.6 - 2.2 * f.k, () => {
    shape(c, [-0.04, 0.0, 0.04, 0.0, 0.03, -0.85, 0.0, -0.95, -0.03, -0.85], f.col);
    line(c, [0.0, -0.05, 0.0, -0.85], "rgba(255,255,255,0.7)", 0.4);
    shape(c, [-0.12, 0, 0.12, 0, 0.1, 0.04, -0.1, 0.04], GOLD);
  });
  // Lean torso in a dark leather coat with buckles.
  at(c, lean * 0.6, -1.3 + b, -0.15 + lean * 0.4, () => {
    shape(c, [-0.25, -0.45, 0.25, -0.45, 0.28, 0.35, 0.1, 0.45, -0.1, 0.4, -0.3, 0.35], "#2e2a3e");
    line(c, [-0.02, -0.45, 0.02, 0.4], "rgba(0,0,0,0.6)", 0.8);
    for (let i = 0; i < 3; i++) shape(c, [-0.28, -0.2 + i * 0.18, 0.26, -0.26 + i * 0.18, 0.26, -0.22 + i * 0.18, -0.28, -0.16 + i * 0.18], "#4a2a20");
    dots(c, [-0.05, -0.2, -0.05, -0.02, -0.05, 0.16], 0.03, STEEL);
  });
  // Head: hooded, a half mask with a red visor slit.
  at(c, -0.06 + lean * 1.2, -1.88 + b + f.h * 0.08, -0.1 + f.h * 0.3, () => {
    blob(c, 0, 0, 0.22, 0.24, "#2e2a3e");
    shape(c, [-0.22, 0.04, -0.22, -0.08, 0.12, -0.1, 0.16, 0.18, -0.15, 0.2], f.col);
    shape(c, [-0.22, -0.05, 0.1, -0.07, 0.1, -0.01, -0.22, 0.01], "#1a0a10");
    eye(c, -0.12, -0.03, 0.05, "#ff3a4a", f, 0.1);
    eye(c, 0.02, -0.04, 0.045, "#ff3a4a", f, -0.05);
    line(c, [-0.18, 0.08, 0.1, 0.06], "rgba(0,0,0,0.4)", 0.5);
    shape(c, [-0.2, -0.12, 0.0, -0.32, 0.22, -0.2, 0.18, 0.0, 0.0, -0.18], "#2e2a3e");
  });
  // Front blade thrusts out, both blades cross on a hit.
  const fh: [number, number] = [-0.5 - 0.4 * f.k + lean, -1.35 + 0.1 * f.k];
  limb(c, [[-0.15 + lean, -1.6 + b], [-0.35 + lean, -1.38], fh], 0.08, 0.06, "#3a3a4a");
  at(c, fh[0], fh[1], -1.2 - 0.4 * f.k, () => {
    shape(c, [-0.04, 0.0, 0.04, 0.0, 0.03, -0.95, 0.0, -1.05, -0.03, -0.95], f.col);
    line(c, [0.0, -0.05, 0.0, -0.95], "rgba(255,255,255,0.8)", 0.4);
    shape(c, [-0.12, 0, 0.12, 0, 0.1, 0.04, -0.1, 0.04], GOLD);
  });
  if (f.k > 0.3) {
    c.save();
    c.globalAlpha *= f.k;
    for (const d of [0, 0.18]) line(c, [fh[0] - 0.4, fh[1] - 0.6 + d, fh[0] - 1.0, fh[1] + 0.1 + d], "rgba(230,240,255,0.7)", 1.4);
    c.restore();
  }
}

function knight(c: C, f: F): void {
  const lean = -0.15 * f.k + 0.12 * f.h;
  const b = f.bob * 0.4;
  const armor = "#5a6058";
  contact(c, 0.95);
  // Armoured legs.
  for (const s of [1, -1]) {
    limb(c, [[s * 0.2, -1.0], [s * 0.26, -0.5], [s * 0.22, -0.06]], 0.16, 0.12, armor);
    blob(c, s * 0.26, -0.5, 0.1, 0.09, STEEL);
    shape(c, [s * 0.22 - 0.2, 0, s * 0.22 + 0.14, 0, s * 0.22 + 0.1, -0.12, s * 0.22 - 0.16, -0.12], "#3a3e38");
  }
  // Thorn vines wrapped round the legs.
  rope(c, [-0.35, -0.2, -0.1, -0.45, -0.2, -0.75], 0.04, "#3a5a2a");
  spikes(c, [-0.35, -0.2, -0.1, -0.45, -0.2, -0.75], 0.06, "#c8c0a0", 1);
  // Torso: plate with a green tabard and a thorn crest.
  shape(c, [-0.48 + lean, -1.9 + b, 0.48 + lean * 0.5, -1.9 + b, 0.4, -0.95, -0.4, -0.95], armor);
  shape(c, [-0.25 + lean, -1.75 + b, 0.25 + lean * 0.6, -1.75 + b, 0.3, -0.6, 0.0, -0.5, -0.3, -0.6], f.col);
  hatch(c, -0.25, -1.6, 0.5, 1.0, 10, 0.18, 1.5, "rgba(0,0,0,0.25)", 4);
  rope(c, [-0.12 + lean, -1.4, 0.0 + lean, -1.55, 0.12 + lean, -1.4], 0.04, "#2a4a1a");
  rope(c, [0.0 + lean, -1.55, 0.0 + lean, -1.25, 0.0, -1.0], 0.04, "#2a4a1a");
  shape(c, [-0.44, -1.02, 0.44, -1.02, 0.42, -0.92, -0.42, -0.92], "#3a2418");
  blob(c, 0, -0.97, 0.06, 0.05, GOLD);
  // Shoulder plates.
  for (const [x, s] of [[0.45, 1], [-0.48, -1]] as const) {
    shape(c, [x + lean - 0.24 * s, -1.82 + b, x + lean, -2.02 + b, x + lean + 0.26 * s, -1.86 + b, x + lean + 0.2 * s, -1.62 + b, x + lean - 0.2 * s, -1.66 + b], "#6a7068");
    line(c, [x + lean - 0.18 * s, -1.75 + b, x + lean + 0.18 * s, -1.78 + b], "rgba(255,255,255,0.35)");
  }
  // Tower shield on the back arm, overgrown with thorns.
  at(c, 0.58 + lean * 0.5, -1.25 + b, 0.08 + f.h * 0.15, () => {
    shape(c, [-0.3, -0.55, 0.3, -0.55, 0.3, 0.2, 0.0, 0.5, -0.3, 0.2], "#4a5a3a");
    shape(c, [-0.22, -0.47, 0.22, -0.47, 0.22, 0.16, 0.0, 0.4, -0.22, 0.16], f.col, false);
    rope(c, [-0.2, 0.1, 0.0, -0.2, 0.2, -0.35], 0.04, "#2a4a1a");
    spikes(c, [-0.2, 0.1, 0.0, -0.2, 0.2, -0.35], 0.06, "#c8c0a0", 1);
    blob(c, 0.12, 0.05, 0.06, 0.05, "#c03a3a");
  });
  // Great helm with a thorn crown and a narrow visor.
  at(c, -0.05 + lean * 1.2, -2.2 + b + f.h * 0.06, -0.05 + f.h * 0.2, () => {
    shape(c, [-0.24, 0.22, -0.26, -0.18, -0.1, -0.3, 0.14, -0.3, 0.26, -0.16, 0.24, 0.22], "#6a7068");
    line(c, [-0.2, -0.2, 0.0, -0.26], "rgba(255,255,255,0.4)");
    shape(c, [-0.26, -0.04, 0.12, -0.06, 0.12, 0.0, -0.26, 0.02], "#0a0a0a");
    eye(c, -0.14, -0.02, 0.05, "#c0ff6a", f, 0.05);
    for (let i = 0; i < 3; i++) dots(c, [-0.18 + i * 0.08, 0.1], 0.015, "#0a0a0a");
    rope(c, [-0.28, -0.22, 0.0, -0.34, 0.28, -0.22], 0.05, "#2a4a1a");
    spikes(c, [-0.28, -0.22, -0.1, -0.32, 0.1, -0.32, 0.28, -0.22], 0.12, "#c8c0a0", 1);
    blob(c, 0.18, -0.3, 0.06, 0.05, "#c03a3a");
  });
  // A flanged mace that rises and crashes down.
  const hand: [number, number] = [-0.6 + lean - 0.2 * f.k, -1.45 + 0.3 * f.k];
  limb(c, [[-0.42 + lean, -1.75 + b], [-0.6 + lean, -1.55], hand], 0.12, 0.09, armor);
  at(c, hand[0], hand[1], -0.4 - 1.8 * f.k, () => {
    shape(c, [-0.03, 0.15, 0.03, 0.15, 0.03, -0.75, -0.03, -0.75], "#3a2a20");
    blob(c, 0, -0.85, 0.15, 0.17, STEEL);
    for (let i = 0; i < 6; i++) at(c, 0, -0.85, (i * Math.PI) / 3, () => shape(c, [-0.04, -0.12, 0.04, -0.12, 0.0, -0.28], STEEL));
    rope(c, [-0.03, -0.1, 0.05, -0.35, -0.03, -0.6], 0.025, "#2a4a1a");
  });
  blob(c, hand[0], hand[1], 0.09, 0.08, "#3a3e38");
}

function warden(c: C, f: F): void {
  const lean = -0.15 * f.k + 0.1 * f.h;
  const b = f.bob * 0.5;
  const sw = Math.sin(f.t * 1.8) * 0.12;
  contact(c, 1.05);
  // A ring of iron keys on a chain round the waist, and a lantern behind.
  at(c, 0.7, -1.1 + b, sw, () => {
    line(c, [0, 0, 0, 0.3], IRON, 0.8);
    shape(c, [-0.14, 0.3, 0.14, 0.3, 0.12, 0.65, -0.12, 0.65], "#3a2e22");
    glow(c, 0, 0.48, 0.35, "#ffb04a", 0.7);
    shape(c, [-0.09, 0.35, 0.09, 0.35, 0.08, 0.6, -0.08, 0.6], "#ffd07a", false);
    shape(c, [-0.18, 0.28, 0.18, 0.28, 0.0, 0.18], "#3a2e22");
  });
  // Stout legs in boots.
  for (const s of [1, -1]) {
    limb(c, [[s * 0.25, -0.85], [s * 0.3, -0.42], [s * 0.26, -0.06]], 0.18, 0.14, "#4a3a2e");
    shape(c, [s * 0.26 - 0.22, 0, s * 0.26 + 0.18, 0, s * 0.26 + 0.14, -0.2, s * 0.26 - 0.18, -0.2], "#2a2018");
  }
  // A barrel body: leather apron over bronze scale.
  const body = () => {
    c.beginPath();
    c.moveTo(-0.6 + lean, -0.75);
    c.bezierCurveTo(-0.85 + lean, -1.3, -0.6 + lean, -1.95 + b, 0.0 + lean, -1.95 + b);
    c.bezierCurveTo(0.6 + lean, -1.95 + b, 0.85, -1.3, 0.6, -0.75);
    c.closePath();
  };
  body();
  c.fillStyle = grad(c, f.col, -2, -0.7);
  c.fill();
  c.stroke();
  c.save();
  body();
  c.clip();
  for (let r = 0; r < 7; r++) for (let i = 0; i < 8; i++) {
    const x = -0.7 + i * 0.2 + (r % 2) * 0.1 + lean * 0.5;
    const y = -1.85 + r * 0.16 + b;
    c.beginPath();
    c.arc(x, y, 0.1, 0, Math.PI);
    c.strokeStyle = "rgba(60,30,10,0.55)";
    c.lineWidth = PEN.w * 0.6;
    c.stroke();
  }
  c.restore();
  shape(c, [-0.35 + lean, -1.6 + b, 0.35 + lean * 0.6, -1.6 + b, 0.45, -0.7, -0.45, -0.7], "#5a3a26");
  hatch(c, -0.3, -1.5, 0.6, 0.7, 10, 0.12, 1.5, "rgba(0,0,0,0.3)", 5);
  shape(c, [-0.62, -0.85, 0.62, -0.85, 0.6, -0.72, -0.6, -0.72], "#2a1a12");
  shape(c, [-0.1, -0.88, 0.1, -0.88, 0.1, -0.7, -0.1, -0.7], GOLD);
  for (let i = 0; i < 4; i++) at(c, -0.4 + i * 0.12, -0.7, 0.3 * Math.sin(f.t * 3 + i), () => {
    line(c, [0, 0, 0, 0.18], GOLD, 0.6);
    blob(c, 0, 0.2, 0.035, 0.035, GOLD);
  });
  // Head: an iron jailer's mask with bars and a big chin.
  at(c, -0.15 + lean * 1.2, -2.1 + b + f.h * 0.06, -0.08 + f.h * 0.25, () => {
    blob(c, 0.02, 0.06, 0.28, 0.24, "#c89a7a");
    shape(c, [-0.28, 0.0, -0.28, -0.28, 0.0, -0.36, 0.26, -0.28, 0.28, 0.0, 0.0, 0.06], IRON);
    for (let i = 0; i < 4; i++) line(c, [-0.2 + i * 0.12, -0.25, -0.2 + i * 0.12, 0.0], "#2a2a30", 1.2);
    eye(c, -0.12, -0.12, 0.05, "#ffb04a", f, 0.1);
    eye(c, 0.08, -0.12, 0.045, "#ffb04a", f, -0.05);
    const o = 0.02 + 0.08 * f.k;
    maw(c, [-0.18, 0.12, 0.14, 0.12, 0.12, 0.15 + o, -0.16, 0.16 + o]);
    hatch(c, -0.2, 0.15, 0.4, 0.15, 10, 0.05, 1.5, "rgba(60,30,20,0.7)", 3);
    shape(c, [-0.06, -0.36, 0.06, -0.36, 0.04, -0.46, -0.04, -0.46], IRON);
  });
  // Chain flail: the arm whirls it and lashes on an attack.
  const hand: [number, number] = [-0.6 + lean - 0.15 * f.k, -1.35];
  limb(c, [[-0.45 + lean, -1.8 + b], [-0.7 + lean, -1.55], hand], 0.15, 0.12, "#c89a7a");
  const a = f.k > 0 ? Math.PI * (1.15 - 0.55 * f.k) : -Math.PI / 2 + f.t * 2.5;
  const len = f.k > 0 ? 1.2 : 0.5;
  const bx = hand[0] + Math.cos(a) * len;
  const by = hand[1] + Math.sin(a) * len * 0.8;
  for (let i = 1; i <= 6; i++) {
    const p = i / 7;
    c.beginPath();
    c.ellipse(hand[0] + (bx - hand[0]) * p, hand[1] + (by - hand[1]) * p + Math.sin(p * Math.PI) * 0.08, 0.05, 0.035, a, 0, Math.PI * 2);
    c.strokeStyle = INK;
    c.lineWidth = PEN.w * 1.4;
    c.stroke();
    c.strokeStyle = IRON;
    c.lineWidth = PEN.w * 0.7;
    c.stroke();
  }
  c.lineWidth = PEN.w;
  c.strokeStyle = INK;
  blob(c, bx, by, 0.17, 0.17, "#4a4a52");
  for (let i = 0; i < 6; i++) at(c, bx, by, (i * Math.PI) / 3 + f.t, () => shape(c, [-0.05, -0.14, 0.05, -0.14, 0.0, -0.28], STEEL));
  blob(c, hand[0], hand[1], 0.1, 0.09, "#c89a7a");
}

function mirror(c: C, f: F): void {
  const fl = 0.25 + Math.sin(f.t * 1.4) * 0.08;
  const lean = -0.15 * f.k + 0.15 * f.h;
  contact(c, 0.75);
  glow(c, 0, -1.5, 1.4, f.col, 0.3);
  // Shards orbit, flashing; on attack they fly forward.
  const shard = (i: number, front: boolean) => {
    const a = f.t * 0.9 + (i * Math.PI * 2) / 6;
    const z = Math.sin(a);
    if (front !== z < 0) return;
    let x = Math.cos(a) * 0.95;
    let y = -1.55 - fl + z * 0.25;
    if (f.k > 0 && i % 2 === 0) x -= 1.2 * f.k, y += 0.3 * f.k;
    at(c, x, y, a, () => {
      shape(c, [0, -0.2, 0.09, 0.0, 0.0, 0.16, -0.07, -0.02], "#cfeefa");
      line(c, [0.0, -0.15, 0.03, 0.05], "rgba(255,255,255,0.9)", 0.5);
    });
    glow(c, x, y, 0.15, f.col, 0.6);
  };
  for (let i = 0; i < 6; i++) shard(i, false);
  // Flowing robe with silver trim.
  c.beginPath();
  c.moveTo(-0.3 + lean, -2.0 - fl);
  c.quadraticCurveTo(-0.65, -1.2, -0.7, -0.3 - fl);
  for (let i = 0; i < 6; i++) c.lineTo(-0.7 + (i + 0.5) * 0.24, -0.15 - fl + Math.sin(f.t * 3 + i) * 0.05), c.lineTo(-0.7 + (i + 1) * 0.24, -0.3 - fl);
  c.quadraticCurveTo(0.65, -1.2, 0.3 + lean, -2.0 - fl);
  c.closePath();
  c.fillStyle = grad(c, "#3a4a7a", -2, 0);
  c.fill();
  c.stroke();
  line(c, [-0.68, -0.32 - fl, -0.3 + lean, -1.95 - fl], STEEL, 1.4);
  line(c, [0.68, -0.32 - fl, 0.3 + lean, -1.95 - fl], STEEL, 1.4);
  hatch(c, -0.4, -1.7 - fl, 0.8, 1.2, 12, 0.25, 1.5, "rgba(0,0,0,0.3)", 6);
  // A big hand mirror held up as a shield.
  at(c, 0.45, -1.4 - fl, 0.15, () => {
    shape(c, [-0.03, 0.2, 0.03, 0.2, 0.03, 0.55, -0.03, 0.55], GOLD);
    blob(c, 0, 0, 0.3, 0.38, GOLD);
    blob(c, 0, 0, 0.24, 0.31, "#bfe6f6", false);
    line(c, [-0.12, -0.2, 0.08, -0.05], "rgba(255,255,255,0.9)", 0.8);
    line(c, [-0.14, 0.05, 0.12, -0.1, 0.04, 0.2], "rgba(80,120,160,0.6)", 0.5);
  });
  // Masked face: a cracked porcelain mask, one half dark.
  at(c, -0.02 + lean * 1.2, -2.18 - fl + f.h * 0.06, -0.08 + f.h * 0.25, () => {
    shape(c, [-0.32, 0.2, -0.3, -0.25, -0.05, -0.45, 0.25, -0.35, 0.35, 0.0, 0.25, 0.3], "#2a3a6a");
    blob(c, -0.04, 0.0, 0.2, 0.26, "#eef2f8");
    shape(c, [-0.04, -0.26, 0.16, -0.12, 0.16, 0.14, -0.04, 0.26], "#1a1a2a", false);
    eye(c, -0.12, -0.04, 0.05, "#8ff0ff", f, 0.15);
    eye(c, 0.07, -0.04, 0.045, "#ff6aa0", f, -0.15);
    line(c, [-0.04, -0.26, 0.0, -0.1, -0.06, 0.05, 0.0, 0.26], INK, 0.6);
    line(c, [-0.14, 0.14, -0.06, 0.16], INK, 0.6);
    shape(c, [-0.2, -0.3, -0.12, -0.55, 0.0, -0.32, 0.1, -0.6, 0.18, -0.3], "#cfeefa");
  });
  // Casting hand.
  const hand: [number, number] = [-0.6 - 0.3 * f.k + lean, -1.6 - fl - 0.15 * f.k];
  limb(c, [[-0.2 + lean, -1.85 - fl], [-0.42 + lean, -1.65 - fl], hand], 0.1, 0.07, "#3a4a7a");
  glow(c, hand[0] - 0.05, hand[1], 0.4 + 0.3 * f.k, f.col, 0.5 + 0.4 * f.k);
  blob(c, hand[0], hand[1], 0.06, 0.06, "#eef2f8");
  for (let i = 0; i < 6; i++) shard(i, true);
}

function mimic(c: C, f: F): void {
  const lean = -0.2 * f.k + 0.1 * f.h;
  const b = Math.abs(Math.sin(f.t * 2.5)) * 0.05;
  const lid = 0.2 + 0.55 * f.k + Math.sin(f.t * 1.7) * 0.05 + 0.1 * f.h;
  contact(c, 0.95);
  // Spider legs poking out under the chest.
  for (let i = 0; i < 3; i++) {
    const x = -0.55 + i * 0.5;
    const s = Math.sin(f.t * 5 + i * 2) * 0.05;
    limb(c, [[x, -0.3], [x - 0.2, -0.45 + s], [x - 0.3, 0.0]], 0.07, 0.04, "#5a2a3a");
  }
  // The chest box.
  at(c, lean, -0.25 - b, 0, () => {
    shape(c, [-0.8, 0, 0.8, 0, 0.8, -0.72, -0.8, -0.72], "#6a4428");
    for (let i = 1; i < 4; i++) line(c, [-0.78, -i * 0.18, 0.78, -i * 0.18], "rgba(30,15,5,0.6)", 0.6);
    for (const x of [-0.72, 0.72]) shape(c, [x - 0.07, 0, x + 0.07, 0, x + 0.07, -0.72, x - 0.07, -0.72], GOLD);
    shape(c, [-0.8, -0.08, 0.8, -0.08, 0.8, 0, -0.8, 0], GOLD);
    dots(c, [-0.72, -0.15, -0.72, -0.55, 0.72, -0.15, 0.72, -0.55], 0.025, "#7a5a1a");
    // Inside: a dark maw with teeth and a lolling tongue.
    shape(c, [-0.78, -0.72, 0.78, -0.72, 0.78, -0.62, -0.78, -0.62], "#3a0f1a");
    fangs(c, -0.76, -0.7, 0.76, -0.7, 9, 0.1, 1);
  });
  // The lid hinged at the back, swinging open.
  at(c, 0.8 + lean, -0.97 - b, lid, () => {
    shape(c, [-1.6, 0, 0.0, 0, 0.0, -0.18, -0.15, -0.42, -1.45, -0.42, -1.6, -0.18], "#7a5030");
    for (const x of [-1.52, -0.08]) shape(c, [x - 0.07, 0, x + 0.07, 0, x + 0.07, -0.4, x - 0.07, -0.4], GOLD);
    shape(c, [-0.88, -0.08, -0.72, -0.08, -0.72, 0.1, -0.88, 0.1], GOLD);
    blob(c, -0.8, 0.02, 0.03, 0.04, INK, false);
    fangs(c, -1.55, 0.0, -0.05, 0.0, 9, 0.12, 1);
    eye(c, -1.1, -0.22, 0.07, "#ffd23a", f, 0.2);
    eye(c, -0.75, -0.24, 0.06, "#ffd23a", f, -0.1);
  });
  // Coins spill out; the tongue lashes on an attack.
  const ty = -0.95 - b;
  rope(c, [-0.2 + lean, ty, -0.7 + lean - 0.6 * f.k, ty - 0.2 + 0.1 * f.k, -0.9 + lean - 0.9 * f.k, ty + 0.25 + 0.2 * f.k], 0.13, "#d04a6a");
  for (let i = 0; i < 4; i++) {
    const p = (f.t * 0.6 + i / 4) % 1;
    blob(c, -0.5 + lean - p * 0.4 + i * 0.1, ty + p * 0.9, 0.06, 0.04, GOLD);
  }
}

function minotaur(c: C, f: F): void {
  const lean = -0.2 * f.k + 0.12 * f.h;
  const b = f.bob * 0.5;
  const fur = f.col;
  const axeA = -0.6 - 1.8 * f.k + 0.25 * f.h;
  contact(c, 1.05);
  // Hoofed legs, knees bent back.
  for (const s of [1, -1]) {
    limb(c, [[s * 0.22, -1.05], [s * 0.36 + 0.08, -0.6], [s * 0.22, -0.35], [s * 0.24, -0.06]], 0.18, 0.1, fur);
    shape(c, [s * 0.24 - 0.13, 0, s * 0.24 + 0.13, 0, s * 0.24 + 0.1, -0.12, s * 0.24 - 0.1, -0.12], "#1a1410");
  }
  hatch(c, -0.4, -1.0, 0.8, 0.6, 12, 0.08, 1.8, "rgba(20,10,5,0.4)", 3);
  // A great axe held behind, swung overhead on an attack.
  const sh: [number, number] = [0.4 + lean, -1.95 + b];
  const hand: [number, number] = [sh[0] + Math.sin(axeA) * 0.6, sh[1] - Math.cos(axeA) * 0.6 + 0.3];
  limb(c, [sh, [(sh[0] + hand[0]) / 2 + 0.1, (sh[1] + hand[1]) / 2], hand], 0.16, 0.12, fur);
  at(c, hand[0], hand[1], axeA, () => {
    shape(c, [-0.04, 0.4, 0.04, 0.4, 0.04, -1.1, -0.04, -1.1], "#3a2a20");
    c.beginPath();
    c.moveTo(0, -0.75);
    c.quadraticCurveTo(-0.55, -0.6, -0.6, -1.05);
    c.quadraticCurveTo(-0.5, -1.4, 0, -1.25);
    c.closePath();
    c.fillStyle = STEEL;
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(0, -0.8);
    c.quadraticCurveTo(0.4, -0.75, 0.42, -1.0);
    c.quadraticCurveTo(0.35, -1.2, 0, -1.2);
    c.closePath();
    c.fill();
    c.stroke();
    line(c, [-0.55, -0.9, -0.52, -1.2], "rgba(255,255,255,0.8)", 0.6);
    shape(c, [-0.06, -1.2, 0.06, -1.2, 0.0, -1.35], STEEL);
  });
  // Massive torso, iron harness.
  const torso = () => {
    c.beginPath();
    c.moveTo(-0.42 + lean, -1.0);
    c.bezierCurveTo(-0.85 + lean, -1.5, -0.75 + lean, -2.15 + b, 0.0 + lean, -2.15 + b);
    c.bezierCurveTo(0.75 + lean, -2.15 + b, 0.85, -1.5, 0.42, -1.0);
    c.closePath();
  };
  torso();
  c.fillStyle = grad(c, fur, -2.2, -1.0);
  c.fill();
  c.stroke();
  c.save();
  torso();
  c.clip();
  hatch(c, -0.7 + lean, -2.1, 1.4, 1.1, 26, 0.1, 1.8, "rgba(20,10,5,0.35)", 6);
  blob(c, -0.18 + lean, -1.65, 0.25, 0.2, f.lite, false);
  blob(c, 0.18 + lean, -1.65, 0.25, 0.2, f.lite, false);
  c.restore();
  shape(c, [-0.6 + lean, -2.05 + b, -0.48 + lean, -2.12 + b, 0.5, -1.05, 0.38, -1.0], "#3a3a44");
  dots(c, [-0.28 + lean, -1.75, 0.0, -1.48, 0.25, -1.2], 0.04, STEEL);
  shape(c, [-0.5, -1.08, 0.5, -1.08, 0.46, -0.92, -0.46, -0.92], "#3a2418");
  shape(c, [-0.12, -1.1, 0.12, -1.1, 0.12, -0.9, -0.12, -0.9], IRON);
  // Bull head: long snout, nose ring, horns, steam from the nostrils.
  at(c, -0.35 + lean * 1.3, -2.25 + b + f.h * 0.08, -0.25 + f.h * 0.3 - 0.2 * f.k, () => {
    rope(c, [0.05, -0.22, 0.4, -0.35, 0.42, -0.65], 0.1, "#e8dcc0");
    blob(c, 0.05, -0.05, 0.28, 0.26, fur);
    shape(c, [-0.05, -0.15, -0.5, -0.05, -0.56, 0.15, -0.35, 0.24, -0.02, 0.18], fur);
    blob(c, -0.45, 0.1, 0.13, 0.11, f.lite);
    blob(c, -0.5, 0.07, 0.025, 0.02, INK, false);
    c.beginPath();
    c.arc(-0.48, 0.18, 0.06, 0.3, Math.PI * 1.7, true);
    c.strokeStyle = GOLD;
    c.lineWidth = PEN.w * 1.2;
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = PEN.w;
    eye(c, -0.12, -0.12, 0.06, "#ff3a2a", f, 0.35);
    brow(c, -0.12, -0.18, 0.08, f.dark, f);
    shape(c, [0.15, -0.2, 0.35, -0.25, 0.28, -0.1], fur);
    rope(c, [-0.05, -0.25, -0.3, -0.4, -0.35, -0.65], 0.1, "#e8dcc0");
    const st = (f.t * 0.8) % 1;
    c.fillStyle = `rgba(240,240,250,${0.4 * (1 - st)})`;
    c.beginPath();
    c.arc(-0.62 - st * 0.25, 0.1 + st * 0.05, 0.05 + st * 0.08, 0, Math.PI * 2);
    c.fill();
  });
  // Front arm: a clenched fist wrapped in chain.
  const fist: [number, number] = [-0.75 + lean - 0.2 * f.k, -1.25 + 0.1 * f.k];
  limb(c, [[-0.5 + lean, -1.95 + b], [-0.82 + lean, -1.6], fist], 0.17, 0.13, fur);
  blob(c, fist[0], fist[1], 0.15, 0.14, fur);
  rope(c, [fist[0] + 0.1, fist[1] - 0.25, fist[0] + 0.15, fist[1] - 0.1, fist[0] + 0.05, fist[1] + 0.05], 0.04, IRON);
}

export const FORGE = { golem, gargoyle, blades, knight, warden, mirror, mimic, minotaur };
