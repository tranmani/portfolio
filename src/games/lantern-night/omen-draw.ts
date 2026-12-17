import { roundRect } from "../core/canvas";
import { glow, rgb } from "./art";
import { AFFIXES, BOONS, BOON_TIME, SHRINE_R, boonText, fresh } from "./omens";
import { bossAlive, type Enemy, type World } from "./world";
import { BOSS_EVERY } from "./content";
import type { Screen } from "./draw";
import { countersWidth } from "./hud-counters";

/**
 * Drawing for the omens: shrines, ember rain warnings, the marks on elites and
 * the blessing in the HUD. Shrines and warnings sit above the darkness, so the
 * player can see them before walking into the light.
 */

const glows = new Map<string, string>();
function glowCol(hex: string): string {
  let g = glows.get(hex);
  if (!g) glows.set(hex, (g = rgb(hex)));
  return g;
}

function glowAt(c: CanvasRenderingContext2D, hex: string, x: number, y: number, r: number): void {
  c.drawImage(glow(glowCol(hex)), x - r, y - r, r * 2, r * 2);
}

/** A soft ring in the mark's colour under a marked elite, and gold light round a treasure moth. */
export function markAura(c: CanvasRenderingContext2D, w: World, e: Enemy): void {
  if (e.rich !== undefined) {
    c.globalAlpha = 0.8 + 0.2 * Math.sin(w.t * 10);
    glowAt(c, "#ffd36b", e.x, e.y, e.r * 3);
    c.globalAlpha = 1;
    return;
  }
  if (!e.ax) return;
  const col = AFFIXES[e.ax].color;
  c.strokeStyle = col;
  c.globalAlpha = 0.65 + 0.25 * Math.sin(w.t * 6 + e.id);
  c.lineWidth = 2;
  c.beginPath();
  c.arc(e.x, e.y, e.r * 1.35, 0, Math.PI * 2);
  c.stroke();
  if (e.ax === "warded") {
    c.lineWidth = 1;
    c.beginPath();
    c.arc(e.x, e.y, e.r * 1.6, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** The mark's name above a marked elite, drawn after the sprites so none of them covers it. */
export function markLabel(c: CanvasRenderingContext2D, e: Enemy, y: number): void {
  if (!e.ax) return;
  const a = AFFIXES[e.ax];
  c.font = "900 8px Nunito, system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "rgba(10,8,26,0.8)";
  c.fillText(a.name, e.x + 0.7, y + 0.7);
  c.fillStyle = a.color;
  c.fillText(a.name, e.x, y);
}

/** Shrines and ember warnings, drawn above the dark. */
export function drawOmens(c: CanvasRenderingContext2D, w: World): void {
  if (!fresh(w)) return;
  const o = w.om;
  for (const f of o.falls) {
    // The warning fills in as the ember comes down.
    const p = Math.max(0, Math.min(1, 1 - f.t / 1.1));
    c.fillStyle = `rgba(255,90,40,${0.12 + p * 0.22})`;
    c.beginPath();
    c.arc(f.x, f.y, f.r * p, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(255,140,70,0.9)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    c.stroke();
    // The ember itself, falling into its circle.
    const fy = f.y - (1 - p) * 120;
    c.globalCompositeOperation = "lighter";
    glowAt(c, "#ff7a45", f.x, fy, 9);
    c.globalCompositeOperation = "source-over";
  }
  // The treasure moth's gold shows in the dark too, so it can be picked out from the other wisps.
  c.globalCompositeOperation = "lighter";
  for (const e of w.enemies) {
    if (e.rich === undefined || e.hp <= 0) continue;
    c.globalAlpha = 0.5 + 0.2 * Math.sin(w.t * 10);
    glowAt(c, "#ffd36b", e.x, e.y, e.r * 2.6);
  }
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  for (const s of o.shrines) {
    const fade = Math.min(1, s.life / 4);
    c.globalAlpha = 0.45 + 0.55 * fade;
    c.strokeStyle = "rgba(255,215,122,0.5)";
    c.lineWidth = 1.5;
    c.setLineDash([5, 5]);
    c.beginPath();
    c.arc(s.x, s.y, SHRINE_R, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    if (s.charge > 0) {
      c.strokeStyle = "#ffd77a";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(s.x, s.y, SHRINE_R, -Math.PI / 2, -Math.PI / 2 + s.charge * Math.PI * 2);
      c.stroke();
    }
    // A stone post with a lantern on top.
    c.fillStyle = "#4a4258";
    c.fillRect(s.x - 4, s.y - 22, 8, 24);
    c.fillStyle = "#2c2638";
    c.fillRect(s.x - 8, s.y, 16, 4);
    c.fillStyle = "#6a5a40";
    c.fillRect(s.x - 7, s.y - 34, 14, 3);
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = (0.55 + 0.45 * s.charge) * fade * (0.85 + 0.15 * Math.sin(w.t * 8));
    glowAt(c, "#ffcf7a", s.x, s.y - 27, 14 + s.charge * 16);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.fillStyle = "#ffe6a8";
    c.fillRect(s.x - 3, s.y - 30, 6, 7);
  }
}

/** The blessing and its time left, and an arrow to a shrine off the screen. */
// The lower edge of the blessing pill drawn last frame (0 when none), so the boss banner keeps clear of it.
let boonBottom = 0;

export function omenHud(c: CanvasRenderingContext2D, w: World, S: Screen): void {
  boonBottom = 0;
  if (!fresh(w)) return;
  const o = w.om;
  c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  if (o.boon) {
    // Name and time left, with the effect on a second line, so the pill says what the
    // blessing does even when another toast has covered its announcement.
    const b = BOONS[o.boon];
    const effect = boonText(w, o.boon);
    const txt = `${b.name} ${Math.ceil(o.boonT)}s`;
    c.font = "800 11px Nunito, system-ui, sans-serif";
    const w1 = c.measureText(txt).width;
    c.font = "700 9px Nunito, system-ui, sans-serif";
    const w2 = c.measureText(effect).width;
    const tw = Math.max(w1, w2) + 16;
    // Kept right of the slot rows: five slots run to x=127, and a constellation can add a sixth weapon.
    const slots = Math.max(5, Object.values(w.weapons).filter((l) => (l ?? 0) > 0).length);
    const right = Math.max(S.w / 2 - tw / 2, 16 + 24 * slots);
    // On a narrow screen with no room between the slots and the kill and gold counters, the
    // pill drops below the slots (they end at y=80).
    const fits = right + tw <= S.w - 14 - countersWidth(c, w);
    const x = fits ? right : Math.max(8, S.w / 2 - tw / 2);
    const y = fits ? 50 : 86;
    boonBottom = y + 28;
    c.fillStyle = "rgba(10,8,26,0.75)";
    roundRect(c, x, y, tw, 28, 9);
    c.fill();
    c.fillStyle = b.color;
    c.fillRect(x + 6, y + 25, (tw - 12) * Math.max(0, o.boonT / BOON_TIME), 2);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "800 11px Nunito, system-ui, sans-serif";
    c.fillText(txt, x + tw / 2, y + 8);
    c.font = "700 9px Nunito, system-ui, sans-serif";
    c.fillStyle = "rgba(255,240,215,0.85)";
    c.fillText(effect, x + tw / 2, y + 18);
  }
  for (const s of o.shrines) pointTo(c, w, S, s.x, s.y, "#ffd77a", 1);
  for (const e of w.enemies) if (e.rich !== undefined && e.hp > 0) pointTo(c, w, S, e.x, e.y, "#ffb84d", 0.8);
}

/**
 * Where the boss countdown and name card sit: about a quarter down, but never over
 * the blessing pill (y 50 to 78, or 86 to 114 below the slots on a narrow screen):
 * the countdown reaches 34 above this line.
 */
export function bannerY(S: Screen): number {
  const y = Math.max(Math.round(S.h * 0.27), 122);
  // Below a dropped blessing only while the countdown (38 below the line) still ends above the
  // keeper; a short screen keeps the usual place rather than cover the keeper.
  const low = boonBottom + 40;
  return low > y && low + 38 <= S.h / 2 - 24 ? low : y;
}

/**
 * The boss banner on the screen now (the countdown or the name card, boss-draw.ts):
 * its half width and its top and bottom, or null when neither is up.
 */
function banner(w: World, S: Screen): { half: number; top: number; bottom: number } | null {
  const y = bannerY(S);
  const left = w.nextBoss - w.t;
  if (!bossAlive(w)) return left > 0 && left <= 5 ? { half: 110, top: y - 34, bottom: y + 38 } : null;
  const age = w.t - (w.nextBoss - BOSS_EVERY);
  return age >= 0 && age < 2.6 ? { half: Math.min(S.w - 24, 340) / 2, top: y - 28, bottom: y + 28 } : null;
}

/** An arrow at the screen's edge toward something off the screen. */
export function pointTo(c: CanvasRenderingContext2D, w: World, S: Screen, x: number, y: number, col: string, size: number): void {
  const dx = (x - w.x) * S.s;
  const dy = (y - w.y) * S.s;
  const hw = S.w / 2 - 22;
  const hh = S.h / 2 - 22;
  // Anything on the screen needs no arrow, even when it is behind the HUD.
  if (Math.abs(dx) < hw && Math.abs(dy) < hh) return;
  // Arrows along the top sit below the HUD: the charm slots and the blessing pill
  // both end near y 79, under the kill and score pills.
  // A blessing pill that dropped below the slots (boonBottom) pushes them lower still.
  // Only when there is still room above the keeper; else the usual line.
  const top = boonBottom + 14 > 92 && boonBottom + 14 < S.h / 2 - 20 ? boonBottom + 14 : 92;
  const hy = dy < 0 ? S.h / 2 - top : hh;
  const k = Math.min(hw / Math.abs(dx || 1e-6), hy / Math.abs(dy || 1e-6));
  let ax = S.w / 2 + dx * k;
  let ay = S.h / 2 + dy * k;
  // An arrow that would sit on the boss banner moves off it: down its own line to just
  // below the banner when there is room above the keeper, else out past the banner's side.
  const b = dy < 0 ? banner(w, S) : null;
  if (b && Math.abs(ax - S.w / 2) < b.half + 12 && ay > b.top - 12 && ay < b.bottom + 12) {
    const room = S.h / 2 - (b.bottom + 12);
    if (room > 20) {
      const k2 = room / -dy;
      ax = S.w / 2 + dx * k2;
      ay = b.bottom + 12;
    } else ax = S.w / 2 + Math.sign(dx || 1) * Math.min(hw, b.half + 14);
  }
  // An arrow behind the skill button slides along its edge to just past it: up the
  // right edge to above the button, or along the bottom edge to its left.
  const sb = S.avoid;
  if (sb && ax > sb.left - 12 && ay > sb.top - 12) {
    if (ax >= S.w / 2 + hw - 1) ay = Math.max(S.h / 2 - hh, sb.top - 14);
    else ax = sb.left - 14;
  }
  c.save();
  c.translate(ax, ay);
  c.rotate(Math.atan2(dy, dx));
  c.scale(size, size);
  c.globalAlpha = 0.75 + 0.25 * Math.sin(w.t * 6);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(10, 0);
  c.lineTo(-6, -7);
  c.lineTo(-6, 7);
  c.closePath();
  c.fill();
  c.restore();
  c.globalAlpha = 1;
}
