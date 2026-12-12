/**
 * The player's hero, drawn in code in the same cut-paper style as the
 * enemies: flat shapes, soft top-down shading and one dark outline. Each
 * class has its own outfit and weapon. drawHero draws at the origin, feet at
 * y = 0, facing right, about 1.2r wide and 2.3r tall.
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
  skin: string;
  hat: "hood" | "cap" | "wizard" | "helm" | "tricorn";
  weapon: "sword" | "hammer" | "staff" | "longsword" | "rapier";
  shield?: boolean;
}

const LOOKS: Record<string, Look> = {
  wanderer: { cloak: "#3f7a58", body: "#8a6a48", skin: "#f1c9a0", hat: "hood", weapon: "sword" },
  smith: { cloak: "#7a4a2e", body: "#b0743c", skin: "#e2a77c", hat: "cap", weapon: "hammer" },
  mystic: { cloak: "#5a3f9a", body: "#7d5fc4", skin: "#f3d2b4", hat: "wizard", weapon: "staff" },
  knight: { cloak: "#3d5a8a", body: "#aab4c8", skin: "#f1c9a0", hat: "helm", weapon: "longsword", shield: true },
  gambler: { cloak: "#a03a4a", body: "#2e2a3a", skin: "#eec19a", hat: "tricorn", weapon: "rapier" },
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

function weapon(c: C, kind: Look["weapon"], r: number): void {
  // Drawn pointing up from the grip at the origin.
  if (kind === "hammer") {
    shape(c, [-r * 0.05, r * 0.15, r * 0.05, r * 0.15, r * 0.05, -r * 0.9, -r * 0.05, -r * 0.9], "#7a5236");
    shape(c, [-r * 0.32, -r * 0.82, r * 0.32, -r * 0.82, r * 0.32, -r * 1.18, -r * 0.32, -r * 1.18], "#9aa2b4");
    return;
  }
  if (kind === "staff") {
    shape(c, [-r * 0.045, r * 0.3, r * 0.045, r * 0.3, r * 0.045, -r * 1.1, -r * 0.045, -r * 1.1], "#6a4a30");
    blob(c, 0, -r * 1.22, r * 0.16, r * 0.16, "#7af0e0");
    return;
  }
  const len = kind === "longsword" ? 1.3 : kind === "rapier" ? 1.15 : 1.0;
  const wide = kind === "rapier" ? 0.04 : kind === "longsword" ? 0.09 : 0.075;
  shape(c, [-r * wide, -r * 0.12, r * wide, -r * 0.12, r * wide * 0.7, -r * len, 0, -r * (len + 0.12), -r * wide * 0.7, -r * len], "#e4e9f2");
  shape(c, [-r * 0.22, -r * 0.06, r * 0.22, -r * 0.06, r * 0.22, -r * 0.15, -r * 0.22, -r * 0.15], "#d4a63a");
  shape(c, [-r * 0.045, r * 0.16, r * 0.045, r * 0.16, r * 0.045, -r * 0.06, -r * 0.045, -r * 0.06], "#5a3a2a");
}

export function drawHero(c: C, kit: string, r: number, t: number, p: Pose): void {
  const k = LOOKS[kit] ?? LOOKS.wanderer!;
  c.save();
  c.lineWidth = Math.max(1.8, r * 0.06);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = INK;
  // Death: tip over backwards onto the ground.
  if (p.die > 0) {
    c.translate(-r * 0.4 * p.die, 0);
    c.rotate(-p.die * 1.35);
  }
  const breathe = Math.sin(t * 2.4) * r * 0.025;
  // The swing: wind up behind the head, then cut down in front.
  const sw = p.atk > 0 ? 1 - p.atk : -1;
  const arm = sw < 0 ? 0.55 + Math.sin(t * 2.4) * 0.05 : sw < 0.35 ? 0.55 - (sw / 0.35) * 1.6 : -1.05 + ((sw - 0.35) / 0.65) * 3.3;
  const lean = p.hurt > 0 ? -p.hurt * 0.22 : sw >= 0 && sw < 1 ? Math.sin(sw * Math.PI) * 0.18 : 0;
  c.rotate(lean);
  // Back leg, cloak, then the body on top.
  shape(c, [-r * 0.28, 0, -r * 0.08, 0, -r * 0.05, -r * 0.6, -r * 0.3, -r * 0.6], shade(k.body, -0.3));
  shape(c, [r * 0.05, 0, r * 0.27, 0, r * 0.24, -r * 0.6, r * 0.02, -r * 0.6], shade(k.body, -0.15));
  const flap = Math.sin(t * 3.1) * r * 0.06;
  shape(c, [-r * 0.32, -r * 1.42 + breathe, -r * 0.7 - flap, -r * 0.2, -r * 0.1, -r * 0.42, r * 0.1, -r * 1.42 + breathe], k.cloak);
  if (k.shield) {
    c.save();
    c.translate(-r * 0.3, -r * 0.95 + breathe);
    shape(c, [-r * 0.32, -r * 0.4, r * 0.18, -r * 0.4, r * 0.18, r * 0.05, -r * 0.07, r * 0.42, -r * 0.32, r * 0.05], "#4a6fb0");
    shape(c, [-r * 0.12, -r * 0.3, -r * 0.02, -r * 0.3, -r * 0.02, r * 0.25, -r * 0.12, r * 0.25], "#e8c45a");
    c.restore();
  }
  // Torso.
  c.beginPath();
  c.moveTo(-r * 0.32, -r * 0.55);
  c.quadraticCurveTo(-r * 0.4, -r * 1.25 + breathe, -r * 0.05, -r * 1.42 + breathe);
  c.quadraticCurveTo(r * 0.38, -r * 1.3 + breathe, r * 0.32, -r * 0.55);
  c.closePath();
  c.fillStyle = softFill(c, k.body, -r * 1.42, -r * 0.55);
  c.fill();
  c.stroke();
  shape(c, [-r * 0.34, -r * 0.62, r * 0.34, -r * 0.62, r * 0.33, -r * 0.74, -r * 0.33, -r * 0.74], "#5a3a2a");
  // Head.
  const hy = -r * 1.7 + breathe;
  blob(c, r * 0.04, hy, r * 0.29, r * 0.3, k.skin);
  c.fillStyle = INK;
  if (p.blink || p.hurt > 0.5) c.fillRect(r * 0.12, hy - r * 0.02, r * 0.12, r * 0.035);
  else {
    c.beginPath();
    c.ellipse(r * 0.18, hy - r * 0.01, r * 0.045, r * 0.07, 0, 0, Math.PI * 2);
    c.fill();
  }
  // Headgear.
  if (k.hat === "hood") {
    shape(c, [-r * 0.32, hy + r * 0.2, -r * 0.34, hy - r * 0.2, -r * 0.05, hy - r * 0.42, r * 0.28, hy - r * 0.28, r * 0.3, hy - r * 0.12, -r * 0.05, hy - r * 0.18, -r * 0.12, hy + r * 0.22], k.cloak);
  } else if (k.hat === "cap") {
    shape(c, [-r * 0.3, hy - r * 0.08, -r * 0.24, hy - r * 0.32, r * 0.2, hy - r * 0.34, r * 0.42, hy - r * 0.14], "#5a3a2a");
  } else if (k.hat === "wizard") {
    shape(c, [-r * 0.42, hy - r * 0.14, r * 0.46, hy - r * 0.14, r * 0.1, hy - r * 0.32, -r * 0.3, hy - r * 1.0 + Math.sin(t * 2) * r * 0.05, -r * 0.08, hy - r * 0.3], k.cloak);
    c.fillStyle = "#ffe48a";
    c.beginPath();
    c.arc(-r * 0.02, hy - r * 0.45, r * 0.05, 0, Math.PI * 2);
    c.fill();
  } else if (k.hat === "helm") {
    shape(c, [-r * 0.32, hy + r * 0.12, -r * 0.3, hy - r * 0.22, -r * 0.02, hy - r * 0.38, r * 0.3, hy - r * 0.22, r * 0.32, hy - r * 0.05, r * 0.06, hy - r * 0.05, r * 0.02, hy + r * 0.14], k.body);
    shape(c, [-r * 0.04, hy - r * 0.36, r * 0.06, hy - r * 0.62, -r * 0.34, hy - r * 0.5 + Math.sin(t * 3) * r * 0.04], "#e0505a");
  } else {
    shape(c, [-r * 0.46, hy - r * 0.12, -r * 0.18, hy - r * 0.42, r * 0.22, hy - r * 0.42, r * 0.5, hy - r * 0.12, r * 0.04, hy - r * 0.2], "#2a2234");
    c.fillStyle = "#e8c45a";
    c.fillRect(-r * 0.2, hy - r * 0.24, r * 0.4, r * 0.04);
  }
  // Weapon arm: the shoulder, then the weapon turned by the swing.
  c.save();
  c.translate(r * 0.08, -r * 1.25 + breathe);
  c.rotate(arm);
  shape(c, [-r * 0.08, 0, r * 0.08, 0, r * 0.07, -r * 0.45, -r * 0.07, -r * 0.45], k.body);
  c.translate(0, -r * 0.5);
  blob(c, 0, 0, r * 0.09, r * 0.09, k.skin);
  weapon(c, k.weapon, r);
  c.restore();
  c.restore();
}
