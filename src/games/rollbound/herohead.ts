/**
 * The hero's head in profile, facing right: skull and jaw, one narrow eye
 * under a heavy brow, and the headgear of each class. Drawn around the head
 * centre in r units; R is the skull radius.
 */
import { INK, shade } from "./paint";
import { type C, type Look, blob, glow, grad, line, pen, shape, PEN } from "./herokit";

export type Mood = "calm" | "fierce" | "hurt" | "dead";

export const R = 0.23;

function skull(c: C, skin: string): void {
  c.beginPath();
  c.arc(0, 0, R, Math.PI * 0.72, Math.PI * 2.04);
  c.lineTo(R * 1.12, R * 0.32);
  c.lineTo(R * 0.97, R * 0.44);
  c.quadraticCurveTo(R * 1.0, R * 0.84, R * 0.56, R * 0.99);
  c.quadraticCurveTo(R * 0.1, R * 1.02, -R * 0.24, R * 0.86);
  c.closePath();
  c.fillStyle = grad(c, skin, -R, R);
  c.fill();
  c.stroke();
}

function ear(c: C, skin: string): void {
  pen(c, 0.7);
  blob(c, -R * 0.12, R * 0.2, R * 0.15, R * 0.21, shade(skin, -0.08));
  pen(c);
}

/** Eye, brow and mouth. eye = false skips the eye (goggles or a visor cover it). */
function features(c: C, m: Mood, eye = true, mouth = true): void {
  const ex = R * 0.58;
  const ey = R * 0.1;
  c.save();
  c.strokeStyle = INK;
  c.fillStyle = INK;
  c.lineWidth = PEN.w * 0.75;
  if (eye) {
    c.beginPath();
    if (m === "hurt" || m === "dead") {
      c.moveTo(ex - R * 0.16, ey - R * 0.06);
      c.lineTo(ex + R * 0.12, ey + R * 0.03);
      c.stroke();
    } else {
      c.ellipse(ex, ey, R * 0.15, R * 0.075, -0.08, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f4f0e8";
      c.beginPath();
      c.arc(ex + R * 0.05, ey - R * 0.015, R * 0.035, 0, Math.PI * 2);
      c.fill();
    }
    // The brow: a heavy stroke, lower at the front when fierce.
    const drop = m === "fierce" ? R * 0.1 : m === "hurt" ? -R * 0.08 : 0;
    c.lineWidth = PEN.w * 1.05;
    c.beginPath();
    c.moveTo(ex - R * 0.24, ey - R * 0.24);
    c.lineTo(ex + R * 0.2, ey - R * 0.16 + drop);
    c.stroke();
    // A shadow under the cheekbone.
    line(c, [ex - R * 0.1, ey + R * 0.22, ex + R * 0.22, ey + R * 0.3], "rgba(60,30,30,0.25)", 0.6);
  }
  if (mouth) {
    c.lineWidth = PEN.w * 0.7;
    c.beginPath();
    if (m === "hurt" || m === "fierce") {
      c.moveTo(R * 0.66, R * 0.62);
      c.lineTo(R * 0.94, R * 0.6);
      c.lineTo(R * 0.92, R * 0.72);
      c.lineTo(R * 0.7, R * 0.72);
      c.closePath();
      c.fillStyle = "#3a1a1e";
      c.fill();
      c.stroke();
    } else {
      c.moveTo(R * 0.66, R * 0.66);
      c.lineTo(R * 0.93, R * 0.63);
      c.stroke();
    }
  }
  c.restore();
}

function beard(c: C, col: string, long: number, t: number): void {
  const sway = Math.sin(t * 1.8) * R * 0.08;
  c.beginPath();
  c.moveTo(-R * 0.1, R * 0.3);
  c.quadraticCurveTo(R * 0.4, R * 0.5, R * 0.62, R * 0.52);
  c.lineTo(R * 1.02, R * 0.5);
  c.quadraticCurveTo(R * 1.1, R * (0.9 + long * 0.4), R * 0.5 + sway, R * (1.1 + long));
  c.quadraticCurveTo(R * 0.1, R * (0.9 + long * 0.5), -R * 0.24, R * 0.62);
  c.closePath();
  c.fillStyle = grad(c, col, R * 0.3, R * (1.1 + long));
  c.fill();
  c.stroke();
  line(c, [R * 0.6, R * 0.75, R * 0.55 + sway * 0.5, R * (0.9 + long * 0.8)], "rgba(0,0,0,0.25)");
  line(c, [R * 0.3, R * 0.7, R * 0.25 + sway * 0.5, R * (0.8 + long * 0.6)], "rgba(0,0,0,0.25)");
  // Moustache over the mouth.
  shape(c, [R * 0.6, R * 0.56, R * 1.06, R * 0.5, R * 1.0, R * 0.66, R * 0.78, R * 0.62], shade(col, 0.08));
}

function hood(c: C, col: string, rim: string, t: number): void {
  const sway = Math.sin(t * 2.2) * R * 0.06;
  c.beginPath();
  c.moveTo(-R * 0.95, R * 1.05);
  c.arc(0, -R * 0.04, R * 1.18, Math.PI * 0.82, Math.PI * 1.9);
  c.lineTo(R * 1.26, -R * 0.3);
  c.quadraticCurveTo(R * 0.5, -R * 0.48, R * 0.12, -R * 0.12);
  c.quadraticCurveTo(-R * 0.25, R * 0.4, -R * 0.42 + sway, R * 1.1);
  c.closePath();
  c.fillStyle = grad(c, col, -R * 1.2, R * 1.1);
  c.fill();
  c.stroke();
  // The rim's inner fold and its trim.
  c.beginPath();
  c.moveTo(R * 1.2, -R * 0.3);
  c.quadraticCurveTo(R * 0.5, -R * 0.48, R * 0.12, -R * 0.12);
  c.quadraticCurveTo(-R * 0.25, R * 0.4, -R * 0.42 + sway, R * 1.1);
  c.save();
  c.strokeStyle = rim;
  c.lineWidth = PEN.w * 0.9;
  c.stroke();
  c.restore();
}

/** Shade the upper face, as under a hood's rim. */
function brimShadow(c: C, depth: number): void {
  c.save();
  c.beginPath();
  c.arc(0, 0, R * 0.99, 0, Math.PI * 2);
  c.rect(-R, R * 0.6, R * 3, R);
  c.clip();
  const g = c.createLinearGradient(0, -R, 0, R * depth);
  g.addColorStop(0, "rgba(20,12,24,0.55)");
  g.addColorStop(1, "rgba(20,12,24,0)");
  c.fillStyle = g;
  c.fillRect(-R * 1.2, -R * 1.2, R * 2.6, R * (1.2 + depth));
  c.restore();
}

export function drawHead(c: C, k: Look, t: number, m: Mood): void {
  pen(c);
  const sway = Math.sin(t * 2.2) * R * 0.1;
  switch (k.head) {
    case "hood": {
      skull(c, k.skin);
      features(c, m, true, false);
      brimShadow(c, 0.35);
      // A scarf up over the nose and mouth.
      shape(c, [-R * 0.3, R * 0.35, R * 0.7, R * 0.3, R * 1.18, R * 0.36, R * 1.12, R * 1.0, R * 0.4, R * 1.12, -R * 0.3, R * 1.0], shade(k.cloak, -0.25));
      line(c, [R * 0.1, R * 0.6, R * 1.05, R * 0.62], "rgba(0,0,0,0.3)");
      line(c, [R * 0.05, R * 0.86, R * 1.0, R * 0.86], "rgba(0,0,0,0.3)");
      hood(c, k.cloak, shade(k.cloak, 0.25), t);
      return;
    }
    case "cowl": {
      // A faint halo stands behind the cleric's cowl.
      glow(c, -R * 0.2, -R * 0.2, R * 2.0, "rgba(255,226,138,0.6)", 0.35 + Math.sin(t * 2) * 0.08);
      c.save();
      c.strokeStyle = `rgba(255,226,138,${0.55 + Math.sin(t * 2) * 0.12})`;
      c.lineWidth = PEN.w * 0.8;
      c.beginPath();
      c.ellipse(-R * 0.35, -R * 0.35, R * 1.15, R * 1.3, -0.3, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      skull(c, k.skin);
      ear(c, k.skin);
      features(c, m);
      line(c, [R * 0.75, R * 0.82, R * 0.95, R * 0.8], "rgba(60,30,30,0.3)");
      hood(c, k.cloak, k.trim, t);
      return;
    }
    case "smith": {
      skull(c, k.skin);
      ear(c, k.skin);
      features(c, m, true, false);
      beard(c, k.hair, 0.3, t);
      // Soot on the cheek.
      blob(c, R * 0.3, R * 0.32, R * 0.16, R * 0.08, "rgba(40,30,30,0.25)", false);
      // Leather cap with goggles pushed up on the brow.
      c.beginPath();
      c.arc(0, R * 0.02, R * 1.04, Math.PI * 1.0, Math.PI * 1.98);
      c.lineTo(R * 1.25, -R * 0.12);
      c.lineTo(-R * 1.04, R * 0.1);
      c.closePath();
      c.fillStyle = grad(c, "#5a3a26", -R * 1.04, 0);
      c.fill();
      c.stroke();
      shape(c, [-R * 1.0, -R * 0.08, R * 1.02, -R * 0.24, R * 1.02, -R * 0.38, -R * 1.0, -R * 0.24], "#3a2a1e");
      blob(c, R * 0.55, -R * 0.42, R * 0.22, R * 0.18, "#b88a2e");
      blob(c, R * 0.55, -R * 0.42, R * 0.13, R * 0.1, "#7ac8d8");
      blob(c, R * 0.5, -R * 0.46, R * 0.04, R * 0.03, "#ffffff", false);
      return;
    }
    case "wizard": {
      // Long hair down the back, a long beard, a wide-brimmed bent hat.
      shape(c, [-R * 0.6, -R * 0.4, -R * 1.25 + sway, R * 1.6, -R * 0.5 + sway, R * 1.5, -R * 0.1, R * 0.5], k.hair);
      skull(c, k.skin);
      ear(c, k.skin);
      features(c, m, true, false);
      beard(c, k.hair, 1.1, t);
      shape(c, [-R * 0.9, -R * 0.45, R * 0.9, -R * 0.55, R * 0.3, -R * 1.5, -R * 0.6 + sway, -R * 2.3, -R * 1.4 + sway * 1.5, -R * 2.2, -R * 0.75, -R * 1.6], k.cloak);
      shape(c, [-R * 0.82, -R * 0.62, R * 0.86, -R * 0.72, R * 0.78, -R * 0.94, -R * 0.74, -R * 0.84], k.trim);
      shape(c, [-R * 1.9, -R * 0.36, R * 1.95, -R * 0.6, R * 1.6, -R * 0.78, -R * 1.6, -R * 0.62], shade(k.cloak, -0.12));
      blob(c, R * 0.05, -R * 0.82, R * 0.09, R * 0.09, "#ffe48a");
      return;
    }
    case "helm": {
      // A closed great helm with a slit visor, breaths and a long plume.
      const plume = Math.sin(t * 2.6) * R * 0.15;
      shape(c, [-R * 0.1, -R * 1.02, -R * 0.9, -R * 1.3 + plume, -R * 1.8, -R * 0.9 + plume * 1.4, -R * 1.5, -R * 0.5 + plume, -R * 0.8, -R * 0.7], "#b0303a");
      line(c, [-R * 0.3, -R * 1.0, -R * 1.4, -R * 0.75 + plume], "rgba(0,0,0,0.3)");
      c.beginPath();
      c.moveTo(-R * 0.95, R * 0.75);
      c.arc(0, 0, R * 1.08, Math.PI * 0.85, Math.PI * 1.95);
      c.quadraticCurveTo(R * 1.25, R * 0.1, R * 1.12, R * 0.62);
      c.lineTo(R * 0.85, R * 1.05);
      c.lineTo(-R * 0.6, R * 1.08);
      c.closePath();
      c.fillStyle = grad(c, k.body, -R * 1.1, R * 1.1);
      c.fill();
      c.stroke();
      line(c, [R * 0.15, -R * 1.05, R * 1.05, R * 0.6], "rgba(255,255,255,0.45)", 0.6);
      line(c, [R * 0.55, -R * 0.8, R * 0.62, R * 1.0], "rgba(40,40,60,0.45)", 0.6);
      shape(c, [R * 0.35, -R * 0.05, R * 1.2, -R * 0.02, R * 1.18, R * 0.12, R * 0.35, R * 0.1], "#1a1622");
      if (m !== "dead") blob(c, R * 0.85, R * 0.04, R * 0.08, R * 0.035, "#ffe8b0", false);
      for (const [x, y] of [[0.85, 0.42], [0.95, 0.52], [0.85, 0.62], [0.95, 0.72]] as const) blob(c, R * x, R * y, R * 0.035, R * 0.035, "#2a2632", false);
      for (const x of [-0.55, 0.05]) blob(c, R * x, R * 0.85, R * 0.045, R * 0.045, "#d9b45a", false);
      return;
    }
    case "tricorn": {
      // Ponytail, a scar, a thin moustache, a feathered tricorn.
      shape(c, [-R * 0.8, -R * 0.1, -R * 1.65 + sway, R * 0.85, -R * 1.25 + sway, R * 1.0, -R * 0.7, R * 0.45], k.hair);
      blob(c, -R * 0.85, R * 0.12, R * 0.1, R * 0.1, k.trim);
      skull(c, k.skin);
      ear(c, k.skin);
      features(c, m);
      line(c, [R * 0.42, -R * 0.2, R * 0.72, R * 0.42], "rgba(150,50,50,0.7)", 0.6);
      shape(c, [R * 0.62, R * 0.56, R * 1.04, R * 0.5, R * 1.0, R * 0.58, R * 0.7, R * 0.62], k.hair);
      shape(c, [R * 0.72, R * 0.86, R * 0.86, R * 0.86, R * 0.8, R * 1.08], k.hair);
      const f = Math.sin(t * 2.4) * R * 0.12;
      shape(c, [-R * 0.2, -R * 0.9, -R * 1.2, -R * 1.6 + f, -R * 2.0, -R * 1.2 + f * 1.4, -R * 1.2, -R * 1.05 + f, -R * 0.5, -R * 0.62], "#f0e6d0");
      line(c, [-R * 0.3, -R * 0.85, -R * 1.6, -R * 1.3 + f], "rgba(0,0,0,0.3)");
      shape(c, [-R * 1.45, -R * 0.35, -R * 0.8, -R * 1.25, R * 0.5, -R * 1.3, R * 1.5, -R * 0.45, R * 0.9, -R * 0.62, -R * 0.2, -R * 0.55], "#2a2234");
      line(c, [-R * 1.38, -R * 0.4, -R * 0.2, -R * 0.6, R * 0.9, -R * 0.67, R * 1.42, -R * 0.5], k.trim, 0.8);
      return;
    }
    case "mask": {
      // Messy hair, goggles over the eyes and a breathing mask.
      shape(c, [-R * 1.0, R * 0.2, -R * 0.95, -R * 0.7, -R * 0.2, -R * 1.18, R * 0.7, -R * 0.9, R * 1.05, -R * 0.35, R * 0.3, -R * 0.45, -R * 0.4, R * 0.3], k.hair);
      skull(c, k.skin);
      ear(c, k.skin);
      features(c, m, false, false);
      shape(c, [-R * 0.95, -R * 0.12, R * 0.4, -R * 0.12, R * 0.4, R * 0.12, -R * 0.95, R * 0.14], "#3a2e24");
      blob(c, R * 0.62, R * 0.05, R * 0.27, R * 0.25, "#b88a2e");
      blob(c, R * 0.64, R * 0.05, R * 0.18, R * 0.17, k.glow ?? "#8af06a");
      blob(c, R * 0.58, -R * 0.02, R * 0.06, R * 0.045, "#ffffff", false);
      shape(c, [R * 0.15, R * 0.42, R * 1.05, R * 0.34, R * 1.1, R * 0.86, R * 0.5, R * 1.04, R * 0.05, R * 0.82], "#4a3a2e");
      blob(c, R * 1.08, R * 0.74, R * 0.2, R * 0.18, "#6a7282");
      for (const y of [0.66, 0.74, 0.82]) line(c, [R * 1.0, R * y, R * 1.2, R * y], "rgba(0,0,0,0.5)", 0.5);
      return;
    }
    default: {
      // Reaver: braided red hair, war paint, a big beard, an iron cap with horns.
      shape(c, [-R * 0.7, -R * 0.3, -R * 1.3 + sway, R * 1.5, -R * 0.95 + sway, R * 1.55, -R * 0.4, R * 0.6], k.hair);
      for (let i = 0; i < 3; i++) blob(c, -R * (1.0 + i * 0.05) + sway * (i / 3), R * (0.6 + i * 0.32), R * 0.1, R * 0.06, shade(k.hair, -0.25), false);
      skull(c, k.skin);
      ear(c, k.skin);
      c.save();
      c.globalAlpha = 0.6;
      shape(c, [R * 0.28, -R * 0.1, R * 1.0, -R * 0.05, R * 1.0, R * 0.22, R * 0.28, R * 0.26], "#8a1a1e", false);
      c.restore();
      features(c, m, true, false);
      beard(c, k.hair, 0.8, t);
      c.beginPath();
      c.arc(0, R * 0.02, R * 1.06, Math.PI * 1.02, Math.PI * 1.98);
      c.closePath();
      c.fillStyle = grad(c, "#5a5a66", -R * 1.06, 0);
      c.fill();
      c.stroke();
      shape(c, [-R * 1.06, R * 0.02, R * 1.08, -R * 0.02, R * 1.08, -R * 0.2, -R * 1.06, -R * 0.16], "#3a3a44");
      shape(c, [R * 0.82, -R * 0.1, R * 1.0, -R * 0.1, R * 0.98, R * 0.4, R * 0.86, R * 0.42], "#5a5a66");
      for (const x of [-0.7, -0.1, 0.5]) blob(c, R * x, -R * 0.09, R * 0.04, R * 0.04, "#b0b0b8", false);
      for (const s of [-1, 1]) {
        const bx = s > 0 ? R * 0.5 : -R * 0.55;
        c.beginPath();
        c.moveTo(bx - R * 0.18, -R * 0.62);
        c.bezierCurveTo(bx + s * R * 0.4, -R * 1.0, bx + s * R * 1.0, -R * 1.0, bx + s * R * 1.15, -R * 1.7);
        c.bezierCurveTo(bx + s * R * 0.6, -R * 1.25, bx + s * R * 0.3, -R * 1.2, bx + R * 0.18, -R * 0.92);
        c.closePath();
        c.fillStyle = grad(c, "#e8dcc0", -R * 1.7, -R * 0.6);
        c.fill();
        c.stroke();
        line(c, [bx + s * R * 0.4, -R * 0.95, bx + s * R * 0.45, -R * 1.1], "rgba(0,0,0,0.3)");
      }
    }
  }
}
