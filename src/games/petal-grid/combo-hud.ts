/**
 * Petal Grid's combo streak: "Combo xN" and three grace pips (placements left before the
 * streak fades). It sits in the gap between the score and best pills, in smaller type on a
 * narrow stage, or on one line under the pills when even that does not fit.
 */
export interface ComboLook {
  streak: number;
  miss: number;
  /** The gap between the two pills, left and right edges. */
  left: number;
  right: number;
  w: number;
  hud: number;
  /** Pill height and the HUD's big type size. */
  ph: number;
  big: number;
}

const FONT = "Nunito, system-ui, sans-serif";

export function comboHud(c: CanvasRenderingContext2D, o: ComboLook): void {
  const gw = o.right - o.left;
  const mid = o.left + gw / 2;
  const label = `Combo x${o.streak}`;
  const base = Math.round(o.big * 0.62);
  c.font = `900 ${base}px ${FONT}`;
  const tw = c.measureText(label).width;
  let fs = tw > gw ? Math.max(9, Math.floor((base * gw) / tw)) : base;
  const below = (tw * fs) / base > gw || gw < 36;
  if (below) fs = 11;
  c.font = `900 ${fs}px ${FONT}`;
  const lw = c.measureText(label).width;
  const ty = below ? 8 + o.ph + Math.max(9, (o.hud - 8 - o.ph) / 2) : 8 + o.ph * 0.4;
  const tx = below ? o.w / 2 - 18 : mid;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#a3434b";
  c.fillText(label, tx, ty);
  const step = below ? 10 : Math.min(12, Math.max(8, gw / 3));
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i < 3 - o.miss ? "#a3434b" : "#e5c3ca";
    c.beginPath();
    if (below) c.arc(tx + lw / 2 + 10 + i * step, ty, 3.5, 0, Math.PI * 2);
    else c.arc(mid + (i - 1) * step, ty + 14, Math.min(4, step / 3), 0, Math.PI * 2);
    c.fill();
  }
}
