/**
 * The player's hero, drawn in code in the same cut-paper style as the
 * enemies: flat shapes, soft top-down shading and one dark outline. The
 * proportions are a storybook chibi: a big round head with two clear eyes,
 * a short body and the weapon held out in front, so the face is never
 * covered. drawHero draws at the origin, feet at y = 0, facing right, about
 * 1.2r wide and 2.3r tall.
 */
import { INK, shade, softFill } from "./foes";

type C = CanvasRenderingContext2D;

export interface Pose {
  /** Attack swing, 1 at the start down to 0. */
  atk: number;
  /** Hit recoil, 1 at the start down to 0. */
  hurt: number;
  /** Death fall, 0 alive up to 1 fallen. */
  die: number;
  blink: boolean;
}

interface Look {
  cloak: string;
  body: string;
  trim: string;
  skin: string;
  hair: string;
  boots: string;
  hat: "hood" | "cap" | "wizard" | "helm" | "tricorn" | "horns";
  weapon: "sword" | "hammer" | "staff" | "longsword" | "rapier" | "axe" | "flask" | "mace";
  shield?: boolean;
}

const LOOKS: Record<string, Look> = {
  wanderer: { cloak: "#3f7a58", body: "#9a7650", trim: "#5a3a2a", skin: "#f3cfa6", hair: "#6a4428", boots: "#5a3a2a", hat: "hood", weapon: "sword" },
  smith: { cloak: "#7a4a2e", body: "#c27d42", trim: "#4a3020", skin: "#e2a77c", hair: "#3a2a20", boots: "#4a3020", hat: "cap", weapon: "hammer" },
  mystic: { cloak: "#5a3f9a", body: "#7d5fc4", trim: "#e8c45a", skin: "#f5d8bc", hair: "#e9e2f5", boots: "#3a2d5a", hat: "wizard", weapon: "staff" },
  knight: { cloak: "#3d5a8a", body: "#b4bed0", trim: "#5a6478", skin: "#f1c9a0", hair: "#c88a3a", boots: "#5a6478", hat: "helm", weapon: "longsword", shield: true },
  gambler: { cloak: "#a03a4a", body: "#34304a", trim: "#e8c45a", skin: "#eec19a", hair: "#2a2030", boots: "#4a2a30", hat: "tricorn", weapon: "rapier" },
  alchemist: { cloak: "#2f6a5a", body: "#6aa86a", trim: "#d4a63a", skin: "#f0c8a0", hair: "#b0502a", boots: "#3a3a2a", hat: "cap", weapon: "flask" },
  cleric: { cloak: "#e8e2d0", body: "#f4efe2", trim: "#d4a63a", skin: "#e8b890", hair: "#5a3a28", boots: "#7a6a50", hat: "hood", weapon: "mace" },
  reaver: { cloak: "#5a1e24", body: "#6a5a50", trim: "#2a2226", skin: "#e6b48e", hair: "#b03028", boots: "#2e2224", hat: "horns", weapon: "axe" },
};

function blob(c: C, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.beginPath();
  c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  c.fillStyle = softFill(c, fill, y - ry, y + ry);
  c.fill();
  c.stroke();
}

function shape(c: C, pts: number[], fill: string): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  let lo = pts[1]!;
  let hi = pts[1]!;
  for (let i = 2; i < pts.length; i += 2) {
    c.lineTo(pts[i]!, pts[i + 1]!);
    lo = Math.min(lo, pts[i + 1]!);
    hi = Math.max(hi, pts[i + 1]!);
  }
  c.closePath();
  c.fillStyle = softFill(c, fill, lo, hi);
  c.fill();
  c.stroke();
}

/** A limb as a rounded bar from (x0, y0) to (x1, y1): an outline pass, then the fill. */
function limb(c: C, x0: number, y0: number, x1: number, y1: number, w: number, fill: string): void {
  c.save();
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.lineWidth = w + c.lineWidth * 2;
  c.stroke();
  c.lineWidth = w;
  c.strokeStyle = fill;
  c.stroke();
  c.restore();
}

function weapon(c: C, kind: Look["weapon"], r: number, t: number): void {
  // Drawn pointing up from the grip at the origin.
  if (kind === "axe") {
    shape(c, [-r * 0.05, r * 0.2, r * 0.05, r * 0.2, r * 0.05, -r * 0.95, -r * 0.05, -r * 0.95], "#6a4630");
    // A broad bearded blade on the front, a small spike behind.
    shape(c, [r * 0.04, -r * 0.62, r * 0.42, -r * 0.5, r * 0.5, -r * 0.82, r * 0.44, -r * 1.12, r * 0.04, -r * 0.96], "#c8ced8");
    shape(c, [-r * 0.04, -r * 0.74, -r * 0.24, -r * 0.82, -r * 0.04, -r * 0.9], "#9aa2b4");
    return;
  }
  if (kind === "mace") {
    shape(c, [-r * 0.045, r * 0.2, r * 0.045, r * 0.2, r * 0.045, -r * 0.7, -r * 0.045, -r * 0.7], "#7a5236");
    for (const a of [0, 1.05, 2.1, 3.14, 4.19, 5.24]) {
      const x = Math.sin(a) * r * 0.2;
      const y = -r * 0.86 - Math.cos(a) * r * 0.2;
      shape(c, [x - r * 0.05, y, x + r * 0.05, y, x * 1.6, -r * 0.86 + (y + r * 0.86) * 1.6], "#d4a63a");
    }
    blob(c, 0, -r * 0.86, r * 0.17, r * 0.17, "#e8c45a");
    return;
  }
  if (kind === "flask") {
    // A round potion flask with a bubbling glow, held by the neck.
    shape(c, [-r * 0.06, r * 0.1, r * 0.06, r * 0.1, r * 0.06, -r * 0.22, -r * 0.06, -r * 0.22], "#d8e6ea");
    c.save();
    c.shadowColor = "#9af07a";
    c.shadowBlur = r * (0.25 + Math.sin(t * 4) * 0.08);
    blob(c, 0, -r * 0.4, r * 0.22, r * 0.21, "#7ad05a");
    c.restore();
    blob(c, -r * 0.07, -r * 0.47, r * 0.05, r * 0.05, "#eaffd8");
    const b = (t * 0.9) % 1;
    blob(c, r * 0.05, -r * (0.55 + b * 0.35), r * 0.04 * (1 - b), r * 0.04 * (1 - b), "#c8f5b0");
    shape(c, [-r * 0.08, r * 0.1, r * 0.08, r * 0.1, r * 0.08, r * 0.2, -r * 0.08, r * 0.2], "#8a5a36");
    return;
  }
  if (kind === "hammer") {
    shape(c, [-r * 0.05, r * 0.18, r * 0.05, r * 0.18, r * 0.05, -r * 0.82, -r * 0.05, -r * 0.82], "#7a5236");
    shape(c, [-r * 0.3, -r * 0.76, r * 0.26, -r * 0.76, r * 0.3, -r * 0.94, r * 0.26, -r * 1.12, -r * 0.3, -r * 1.12], "#9aa2b4");
    shape(c, [-r * 0.32, -r * 0.84, -r * 0.24, -r * 0.84, -r * 0.24, -r * 1.04, -r * 0.32, -r * 1.04], "#d4a63a");
    return;
  }
  if (kind === "staff") {
    shape(c, [-r * 0.045, r * 0.35, r * 0.045, r * 0.35, r * 0.05, -r * 1.0, -r * 0.05, -r * 1.0], "#6a4a30");
    // A crook of wood holding a glowing gem.
    c.beginPath();
    c.arc(0, -r * 1.14, r * 0.17, Math.PI * 0.6, Math.PI * 2.4);
    c.stroke();
    c.save();
    c.shadowColor = "#7af0e0";
    c.shadowBlur = r * (0.3 + Math.sin(t * 3) * 0.08);
    blob(c, 0, -r * 1.14, r * 0.12, r * 0.12, "#7af0e0");
    c.restore();
    return;
  }
  const len = kind === "longsword" ? 1.2 : kind === "rapier" ? 1.1 : 0.95;
  const wide = kind === "rapier" ? 0.035 : kind === "longsword" ? 0.085 : 0.07;
  shape(c, [-r * wide, -r * 0.12, r * wide, -r * 0.12, r * wide * 0.8, -r * len, 0, -r * (len + 0.13), -r * wide * 0.8, -r * len], "#e8edf5");
  if (kind === "rapier") {
    c.beginPath();
    c.arc(0, -r * 0.06, r * 0.13, Math.PI * 0.95, Math.PI * 2.05);
    c.stroke();
  } else {
    shape(c, [-r * 0.21, -r * 0.06, r * 0.21, -r * 0.06, r * 0.21, -r * 0.15, -r * 0.21, -r * 0.15], "#d4a63a");
  }
  shape(c, [-r * 0.04, r * 0.15, r * 0.04, r * 0.15, r * 0.04, -r * 0.06, -r * 0.04, -r * 0.06], "#5a3a2a");
  blob(c, 0, r * 0.17, r * 0.05, r * 0.05, "#d4a63a");
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const ease = (k: number): number => k * k * (3 - 2 * k);

/**
 * The weapon arm through a swing: [arm angle, weapon angle]. The arm angle is
 * measured from pointing straight down, forward is negative; the weapon angle
 * from pointing straight up, forward is positive.
 */
function swing(sw: number, t: number): [number, number] {
  const idle: [number, number] = [-0.5 + Math.sin(t * 2.4) * 0.04, 0.55];
  const up: [number, number] = [-2.75, -0.55];
  const hit: [number, number] = [-0.35, 2.1];
  if (sw < 0) return idle;
  const mix = (a: [number, number], b: [number, number], k: number): [number, number] => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  if (sw < 0.3) return mix(idle, up, ease(sw / 0.3));
  if (sw < 0.5) return mix(up, hit, (sw - 0.3) / 0.2);
  return mix(hit, idle, ease((sw - 0.5) / 0.5));
}

function face(c: C, r: number, hx: number, hy: number, p: Pose): void {
  const R = r * 0.42;
  const ex = [hx + R * 0.22, hx + R * 0.66];
  const ey = hy + R * 0.12;
  const shut = p.hurt > 0.5 || p.die > 0;
  c.fillStyle = INK;
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1.4, r * 0.045);
  if (p.blink || shut) {
    // Closed or squeezed shut: short strokes, never a stare.
    for (const x of ex) {
      c.beginPath();
      if (shut) {
        c.moveTo(x - R * 0.1, ey - R * 0.08);
        c.lineTo(x + R * 0.08, ey);
        c.lineTo(x - R * 0.1, ey + R * 0.08);
      } else {
        c.moveTo(x - R * 0.1, ey);
        c.lineTo(x + R * 0.1, ey);
      }
      c.stroke();
    }
  } else {
    for (const x of ex) {
      c.beginPath();
      c.ellipse(x, ey, R * 0.105, R * 0.155, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (r > 12) {
      c.fillStyle = "#ffffff";
      for (const x of ex) {
        c.beginPath();
        c.arc(x + R * 0.035, ey - R * 0.06, R * 0.045, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  // Cheek and a small mouth, both soft so the face reads friendly.
  c.fillStyle = "rgba(232,110,110,0.35)";
  c.beginPath();
  c.ellipse(hx + R * 0.72, hy + R * 0.42, R * 0.16, R * 0.09, 0, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = Math.max(1.2, r * 0.035);
  c.beginPath();
  if (shut) c.ellipse(hx + R * 0.48, hy + R * 0.5, R * 0.06, R * 0.08, 0, 0, Math.PI * 2);
  else c.arc(hx + R * 0.46, hy + R * 0.4, R * 0.12, Math.PI * 0.2, Math.PI * 0.8);
  c.stroke();
}

/** The top half of the head: hair, hood or hat, drawn over the face's upper edge. */
function headgear(c: C, r: number, hx: number, hy: number, k: Look, t: number): void {
  const R = r * 0.42;
  const dome = (fill: string, front: number) => {
    // Covers the crown and the back of the head; the fringe ends above the eyes.
    c.beginPath();
    c.arc(hx, hy, R * 1.05, Math.PI * 0.62, Math.PI * 1.98);
    c.quadraticCurveTo(hx + R * 0.6, hy - R * front, hx - R * 0.1, hy - R * 0.2);
    c.quadraticCurveTo(hx - R * 0.45, hy + R * 0.2, hx - R * 0.52, hy + R * 0.85);
    c.closePath();
    c.fillStyle = softFill(c, fill, hy - R, hy + R);
    c.fill();
    c.stroke();
  };
  if (k.hat === "hood") {
    dome(k.cloak, 0.1);
    // The hood's rim frames the face.
    c.beginPath();
    c.arc(hx + R * 0.1, hy + R * 0.05, R * 0.98, Math.PI * 1.55, Math.PI * 1.95);
    c.stroke();
    return;
  }
  if (k.hat === "cap") {
    dome(k.hair, 0.25);
    shape(c, [hx - R * 0.95, hy - R * 0.35, hx - R * 0.7, hy - R * 1.02, hx + R * 0.45, hy - R * 1.02, hx + R * 0.72, hy - R * 0.5, hx + R * 1.35, hy - R * 0.42, hx + R * 1.3, hy - R * 0.28, hx - R * 0.9, hy - R * 0.22], "#5a3a2a");
    // Goggles pushed up on the cap.
    blob(c, hx + R * 0.2, hy - R * 0.62, R * 0.2, R * 0.16, "#8ad0e0");
    return;
  }
  if (k.hat === "wizard") {
    dome(k.hair, 0.15);
    const tip = Math.sin(t * 2) * R * 0.12;
    shape(c, [hx - R * 0.75, hy - R * 0.55, hx + R * 0.7, hy - R * 0.55, hx + R * 0.05, hy - R * 1.9, hx - R * 0.9 + tip, hy - R * 2.35, hx - R * 0.35, hy - R * 1.7], k.cloak);
    shape(c, [hx - R * 1.25, hy - R * 0.45, hx + R * 1.3, hy - R * 0.45, hx + R * 1.1, hy - R * 0.68, hx - R * 1.05, hy - R * 0.68], shade(k.cloak, -0.15));
    c.fillStyle = "#ffe48a";
    c.beginPath();
    c.arc(hx - R * 0.05, hy - R * 1.05, R * 0.12, 0, Math.PI * 2);
    c.fill();
    return;
  }
  if (k.hat === "helm") {
    // An open-faced helm: steel dome, a brow band and a plume.
    c.beginPath();
    c.arc(hx, hy, R * 1.08, Math.PI * 0.55, Math.PI * 2.0);
    c.lineTo(hx + R * 1.08, hy - R * 0.15);
    c.lineTo(hx - R * 0.15, hy - R * 0.15);
    c.quadraticCurveTo(hx - R * 0.35, hy + R * 0.4, hx - R * 0.5, hy + R * 0.95);
    c.closePath();
    c.fillStyle = softFill(c, k.body, hy - R, hy + R);
    c.fill();
    c.stroke();
    shape(c, [hx - R * 0.2, hy - R * 0.08, hx + R * 1.1, hy - R * 0.08, hx + R * 1.1, hy - R * 0.3, hx - R * 0.2, hy - R * 0.3], k.trim);
    const sway = Math.sin(t * 3) * R * 0.1;
    shape(c, [hx - R * 0.1, hy - R * 1.0, hx + R * 0.25, hy - R * 1.45, hx - R * 0.6, hy - R * 1.55 + sway, hx - R * 1.25, hy - R * 1.0 + sway], "#e0505a");
    return;
  }
  if (k.hat === "horns") {
    // A dark steel cap with two curved horns.
    dome(k.hair, 0.2);
    c.beginPath();
    c.arc(hx, hy, R * 1.04, Math.PI * 1.02, Math.PI * 1.98);
    c.closePath();
    c.fillStyle = softFill(c, "#5a5a66", hy - R, hy);
    c.fill();
    c.stroke();
    shape(c, [hx - R * 1.04, hy - R * 0.02, hx + R * 1.04, hy - R * 0.02, hx + R * 1.04, hy - R * 0.2, hx - R * 1.04, hy - R * 0.2], k.trim);
    for (const sx of [-1, 1]) {
      const bx = hx + sx * R * 0.72;
      shape(c, [bx - R * 0.16, hy - R * 0.62, bx + R * 0.16, hy - R * 0.78, bx + sx * R * 0.55, hy - R * 1.55, bx + sx * R * 0.3, hy - R * 1.05], "#efe4c8");
    }
    return;
  }
  dome(k.hair, 0.2);
  shape(c, [hx - R * 1.35, hy - R * 0.45, hx - R * 0.6, hy - R * 1.25, hx + R * 0.55, hy - R * 1.25, hx + R * 1.4, hy - R * 0.45, hx + R * 0.1, hy - R * 0.7], "#2a2234");
  c.fillStyle = k.trim;
  c.fillRect(hx - R * 0.55, hy - R * 0.82, R * 1.1, R * 0.1);
  // A feather tucked in the band.
  shape(c, [hx - R * 0.5, hy - R * 0.8, hx - R * 1.2, hy - R * 1.6, hx - R * 0.3, hy - R * 1.1], "#f0e6d0");
}

export function drawHero(c: C, kit: string, r: number, t: number, p: Pose): void {
  const k = LOOKS[kit] ?? LOOKS.wanderer!;
  c.save();
  const lw = Math.max(1.6, r * 0.055);
  const pen = () => {
    c.lineWidth = lw;
    c.strokeStyle = INK;
  };
  pen();
  c.lineJoin = "round";
  c.lineCap = "round";
  // Death: tip over backwards onto the ground.
  if (p.die > 0) {
    c.translate(-r * 0.4 * p.die, 0);
    c.rotate(-p.die * 1.35);
  }
  const breathe = Math.sin(t * 2.4) * r * 0.025;
  const sw = p.atk > 0 ? 1 - p.atk : -1;
  const [armA, wpnA] = swing(sw, t);
  const lean = p.hurt > 0 ? -p.hurt * 0.2 : sw >= 0.3 && sw < 0.75 ? Math.sin(((sw - 0.3) / 0.45) * Math.PI) * 0.16 : 0;
  c.rotate(lean);
  const top = -r * 1.28 + breathe;

  // Back arm, legs and cloak sit behind the body.
  const sx = -r * 0.2;
  const sy = top + r * 0.14;
  limb(c, sx, sy, sx - r * 0.12, sy + r * 0.42, r * 0.15, shade(k.body, -0.25));
  blob(c, sx - r * 0.12, sy + r * 0.46, r * 0.085, r * 0.085, k.skin);
  const leg = (x: number, fill: string) => {
    shape(c, [x - r * 0.1, -r * 0.5, x + r * 0.1, -r * 0.5, x + r * 0.1, -r * 0.16, x + r * 0.2, -r * 0.12, x + r * 0.2, 0, x - r * 0.11, 0], fill);
  };
  leg(-r * 0.12, shade(k.boots, -0.15));
  leg(r * 0.1, k.boots);
  const flap = Math.sin(t * 3.1) * r * 0.05;
  shape(c, [-r * 0.12, top + r * 0.05, -r * 0.62 - flap, -r * 0.22, -r * 0.3, -r * 0.3, -r * 0.05, -r * 0.42], k.cloak);

  // Tunic: a rounded bell, then the belt.
  c.beginPath();
  c.moveTo(-r * 0.36, -r * 0.42);
  c.quadraticCurveTo(-r * 0.36, top + r * 0.1, -r * 0.05, top);
  c.quadraticCurveTo(r * 0.36, top + r * 0.1, r * 0.38, -r * 0.42);
  c.quadraticCurveTo(0, -r * 0.34, -r * 0.36, -r * 0.42);
  c.closePath();
  c.fillStyle = softFill(c, k.body, top, -r * 0.42);
  c.fill();
  c.stroke();
  shape(c, [-r * 0.37, -r * 0.6, r * 0.37, -r * 0.6, r * 0.37, -r * 0.7, -r * 0.37, -r * 0.7], k.trim);
  blob(c, r * 0.08, -r * 0.65, r * 0.07, r * 0.055, "#d4a63a");

  if (k.shield) {
    c.save();
    c.translate(-r * 0.26, -r * 0.85 + breathe);
    shape(c, [-r * 0.26, -r * 0.34, r * 0.22, -r * 0.34, r * 0.22, r * 0.04, -r * 0.02, r * 0.36, -r * 0.26, r * 0.04], "#4a6fb0");
    shape(c, [-r * 0.08, -r * 0.24, r * 0.04, -r * 0.24, r * 0.04, r * 0.2, -r * 0.08, r * 0.2], "#e8c45a");
    shape(c, [-r * 0.18, -r * 0.08, r * 0.14, -r * 0.08, r * 0.14, r * 0.02, -r * 0.18, r * 0.02], "#e8c45a");
    c.restore();
  }

  // Head: big and round, set just above the shoulders.
  const hx = r * 0.04;
  const hy = top - r * 0.36;
  const R = r * 0.42;
  if (k.hat === "hood") blob(c, hx - R * 0.15, hy + R * 0.1, R * 1.12, R * 1.08, shade(k.cloak, -0.12));
  blob(c, hx, hy, R, R * 0.96, k.skin);
  face(c, r, hx, hy, p);
  pen();
  headgear(c, r, hx, hy, k, t);

  // Weapon arm from the front shoulder; the hand holds the weapon out in front.
  const ax = r * 0.2;
  const ay = top + r * 0.16;
  const L = r * 0.42;
  const hxw = ax - Math.sin(armA) * L;
  const hyw = ay + Math.cos(armA) * L;
  limb(c, ax, ay, hxw, hyw, r * 0.16, k.body);
  c.save();
  c.translate(hxw, hyw);
  c.rotate(wpnA);
  weapon(c, k.weapon, r, t);
  c.restore();
  blob(c, hxw, hyw, r * 0.095, r * 0.095, k.skin);
  c.restore();
}
