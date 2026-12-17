import { drawGlyph, type Glyph } from "./glyphs";

/**
 * Canvas pieces for an in-game HUD that reads like a phone game: chunky tool buttons with an
 * icon and a count badge, and rounded stat pills (an icon in a coloured disc, then the number).
 */

const FONT = "Nunito, system-ui, sans-serif";

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** Text that shrinks to fit its width instead of running past the edge. */
function fitText(c: CanvasRenderingContext2D, t: string, x: number, y: number, max: number, weight: number, size: number, min = 9): void {
  c.font = `${weight} ${size}px ${FONT}`;
  const w = c.measureText(t).width;
  if (w > max) c.font = `${weight} ${Math.max(min, Math.floor((size * max) / w))}px ${FONT}`;
  c.fillText(t, x, y);
}

export interface ToolLook {
  glyph: Glyph;
  label: string;
  /** Shown in a small round badge at the top corner; null hides it. */
  badge: string | null;
  /** Armed right now (the hammer is waiting for a tap, say). */
  on?: boolean;
  /** None left: the button greys out. */
  empty?: boolean;
  face: string;
  ink: string;
  /** The armed colour, and the badge colour. */
  accent: string;
  /** Lower edge of the button, a shade darker than its face. */
  edge: string;
  /** Optional outline, for a rare tool. */
  ring?: string;
}

/** A tool button: face over a darker lower edge, the icon, its name, and a count badge. */
export function toolButton(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: ToolLook): void {
  const r = Math.min(16, h * 0.3);
  const lip = Math.max(3, Math.round(h * 0.07));
  const face = o.on ? o.accent : o.empty ? "#dcd8cf" : o.face;
  const ink = o.on ? "#ffffff" : o.empty ? "#958b80" : o.ink;
  c.save();
  // The pressed-in look: the darker edge shows below the face, and less of it when armed.
  const down = o.on ? lip - 1 : 0;
  c.fillStyle = o.empty ? "#bdb7ab" : o.edge;
  rounded(c, x, y + down, w, h - down, r);
  c.fill();
  c.fillStyle = face;
  rounded(c, x, y + down, w, h - lip, r);
  c.fill();
  if (o.ring && !o.empty) {
    c.strokeStyle = o.ring;
    c.lineWidth = 2.5;
    rounded(c, x + 1.25, y + down + 1.25, w - 2.5, h - lip - 2.5, r - 1);
    c.stroke();
  }
  const inner = h - lip;
  const gs = Math.min(26, inner * 0.44);
  drawGlyph(c, o.glyph, x + w / 2, y + down + inner * 0.36, gs, ink);
  c.fillStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  fitText(c, o.label, x + w / 2, y + down + inner * 0.78, w - 8, 800, Math.min(13, inner * 0.24));
  if (o.badge !== null) {
    const br = Math.max(9, Math.min(12, h * 0.2));
    const bx = x + w - br * 0.7;
    const by = y + down + br * 0.55;
    c.fillStyle = o.empty ? "#a49b8f" : o.on ? "#ffffff" : o.accent;
    c.beginPath();
    c.arc(bx, by, br, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = o.on ? o.accent : "#ffffff";
    fitText(c, o.badge, bx, by + 0.5, br * 1.7, 900, Math.round(br * 1.1), 8);
  }
  c.restore();
}

export interface PillLook {
  glyph: Glyph;
  /** Small caps word above the number; empty for none. */
  label: string;
  value: string;
  bg: string;
  ink: string;
  /** The disc behind the icon. */
  disc: string;
  discInk: string;
  /** Number size; the pill grows to fit it. */
  size?: number;
}

/**
 * A stat pill: icon disc on the left, a small label over a bold number. Drawn from its left edge
 * (its right edge or its middle, by align) and returns its width, so pills can sit in a row.
 */
/** How wide statPill draws this pill, without drawing it, so a layout can make room first. */
export function pillWidth(c: CanvasRenderingContext2D, h: number, o: PillLook): number {
  c.save();
  c.font = `900 ${o.size ?? Math.round(h * 0.46)}px ${FONT}`;
  const vw = c.measureText(o.value).width;
  c.font = `800 ${Math.round(h * 0.24)}px ${FONT}`;
  const lw = o.label ? c.measureText(o.label).width : 0;
  c.restore();
  return Math.ceil(3 + (h - 6) + 8 + Math.max(vw, lw) + h * 0.38);
}

export function statPill(c: CanvasRenderingContext2D, x: number, y: number, h: number, o: PillLook, align: "left" | "right" | "center" = "left"): number {
  const size = o.size ?? Math.round(h * 0.46);
  const disc = h - 6;
  const w = pillWidth(c, h, o);
  c.save();
  const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  c.fillStyle = o.bg;
  rounded(c, left, y, w, h, h / 2);
  c.fill();
  c.fillStyle = o.disc;
  c.beginPath();
  c.arc(left + 3 + disc / 2, y + h / 2, disc / 2, 0, Math.PI * 2);
  c.fill();
  drawGlyph(c, o.glyph, left + 3 + disc / 2, y + h / 2, disc * 0.6, o.discInk);
  const tx = left + 3 + disc + 8;
  c.fillStyle = o.ink;
  c.textAlign = "left";
  if (o.label) {
    c.textBaseline = "alphabetic";
    c.globalAlpha = 0.7;
    c.font = `800 ${Math.round(h * 0.24)}px ${FONT}`;
    c.fillText(o.label, tx, y + h * 0.36);
    c.globalAlpha = 1;
    c.font = `900 ${size}px ${FONT}`;
    c.fillText(o.value, tx, y + h * 0.36 + size * 0.95);
  } else {
    c.textBaseline = "middle";
    c.font = `900 ${size}px ${FONT}`;
    c.fillText(o.value, tx, y + h / 2 + 1);
  }
  c.restore();
  return w;
}
