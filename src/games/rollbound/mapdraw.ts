/**
 * Rollbound's act map on the canvas: a parchment trail of rooms from the
 * bottom floor up to the boss, with the hero's route inked in, glowing
 * rooms to pick next, and a card that explains the selected room.
 */
import { glowSprite } from "../core/fx";
import { demo, demoBounds } from "../core/demo";
import { roundRect } from "../core/canvas";
import { bountyLine, bountyTag } from "./bounty";
import { BOSS_RAGE, BOSS_RULES, BOSSES, ACTS, ROOM_INFO, type Room } from "./content";
import { actName, gen, nextNodes, restHeal, type Run } from "./logic";
import { LANES, floorsOf, type MapNode } from "./map";
import { INK, drawFoe } from "./foes";
import { drawHero } from "./hero";
import { calm } from "./vfx";
import { A, L, fx } from "./draw";

type C = CanvasRenderingContext2D;
const FONT = "Nunito, system-ui, sans-serif";

export const ROOM_COLOR: Record<Room, string> = {
  fight: "#d9534f",
  elite: "#8e2f4c",
  shop: "#e9b730",
  rest: "#e8792f",
  shrine: "#7d5cc4",
  boss: "#3a2a4a",
};

/** Map screen state: the selected node and the walk to a picked room. */
export const M = {
  sel: -1,
  /** Pop of the selection ring, counts down. */
  pop: 0,
  /** Walk to a picked node: target and progress 0 to 1, or null. */
  walk: null as { to: number; k: number } | null,
  /** How far the map is scrolled up from the bottom floor, in CSS pixels, and where it eases to. */
  scroll: 0,
  target: 0,
  /** The view follows the hero, the selection or the open rooms until the player scrolls by hand. */
  follow: true,
  drag: null as { y: number; s: number; moved: boolean } | null,
  max: 0,
  /** Jump straight to the followed spot on the next frame (new map, resume, back from a room). */
  snap: true,
};

export function resetMap(): void {
  M.sel = -1;
  M.pop = 0;
  M.walk = null;
  M.scroll = M.target = 0;
  M.follow = true;
  M.drag = null;
  M.snap = true;
}

/** A canceled press (system gesture, lost pointer) ends a drag without a tap. */
export function mapCancel(): void {
  if (M.drag?.moved) M.follow = false;
  M.drag = null;
}

/** Advances the map's own animation. Returns true when a walk just finished. */
export function stepMap(dt: number): boolean {
  M.pop = Math.max(0, M.pop - dt);
  M.scroll += (M.target - M.scroll) * Math.min(1, dt * (calm() ? 40 : 9));
  if (Math.abs(M.target - M.scroll) < 0.3) M.scroll = M.target;
  if (!M.walk) return false;
  M.follow = true;
  M.walk.k = Math.min(1, M.walk.k + dt / (calm() ? 0.12 : 0.5));
  return M.walk.k >= 1;
}

interface Geo {
  portrait: boolean;
  px: number;
  py: number;
  pw: number;
  ph: number;
  /** Room card: a strip under the map in portrait, a column beside it in landscape. */
  cx: number;
  cy: number;
  cw: number;
  ch: number;
  R: number;
  floors: number;
  /** Distance between floors, floor 0's height above the bottom, and the whole trail's height. */
  gap: number;
  base: number;
  span: number;
  /** Space added below a trail shorter than the view, so it sits centred. */
  lift: number;
  max: number;
}

function geo(r: Run): Geo {
  const portrait = L.h >= L.w * 0.9;
  const box = demoBounds();
  const py = box?.y ?? L.hud + 8;
  let px: number, pw: number, ph: number, cx: number, cy: number, cw: number, ch: number;
  if (box) {
    pw = Math.min(box.w, 460);
    px = box.x + (box.w - pw) / 2;
    ph = box.h;
    cx = cy = cw = ch = 0;
  } else if (portrait) {
    ch = 118;
    cx = L.pad;
    cw = L.w - L.pad * 2;
    cy = L.h - ch - 10;
    pw = Math.min(cw, 520);
    px = (L.w - pw) / 2;
    ph = cy - py - 8;
  } else {
    cw = Math.min(250, L.w * 0.32);
    cx = L.w - L.pad - cw;
    cy = py;
    ch = L.h - py - 10;
    px = L.pad;
    pw = cx - px - 10;
    ph = ch;
  }
  const floors = floorsOf(r.map);
  const R = Math.max(12, Math.min((pw / LANES) * 0.27, 22));
  // Floors sit far apart, so rings and trails never crowd; the view scrolls instead.
  // Short landscape panels tighten the gap a little so three floors still fit.
  const gap = Math.min(Math.max(R * 4.4, 70), Math.max(ph / 3.1, R * 3.4));
  const base = gap * 1.35;
  const span = base + (floors - 1) * gap + R * 3.6;
  const lift = Math.max(0, (ph - span) / 2);
  return { portrait, px, py, pw, ph, cx, cy, cw, ch, R, floors, gap, base, span, lift, max: Math.max(0, span - ph) };
}

/** Screen y of a height on the trail, measured up from its bottom. */
const sy = (g: Geo, h: number): number => g.py + g.ph - g.lift - (h - M.scroll);

/** Small fixed wobble per node so the trail does not look like a grid. */
function wobble(i: number): [number, number] {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const t = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  return [(s - Math.floor(s) - 0.5) * 0.2, (t - Math.floor(t) - 0.5) * 0.24];
}

/** Height of a node on the trail: floor 0 above the hero's start spot, the boss at the top. */
function heightOf(g: Geo, n: MapNode, i: number): number {
  const wb = n.room === "boss" ? 0 : wobble(i)[1];
  return g.base + (n.r + wb * 0.5) * g.gap;
}

function pos(g: Geo, n: MapNode, i: number): [number, number] {
  const wa = n.room === "boss" ? 0 : wobble(i)[0];
  const lane = (n.c + 0.5 + wa) / LANES;
  return [g.px + lane * g.pw, sy(g, heightOf(g, n, i))];
}

/** Where the hero stands before the first floor. */
function startPos(g: Geo): [number, number] {
  return [g.px + g.pw / 2, sy(g, g.base - g.gap * 0.95)];
}

const clampScroll = (v: number): number => Math.max(0, Math.min(M.max, v));

// ---- Scrolling ----

/** Pill buttons on the edges that say more of the trail is above or below. */
let moreUp: [number, number, number, number] | null = null;
let moreDown: [number, number, number, number] | null = null;

const inView = (g: Geo, x: number, y: number): boolean => x >= g.px && x <= g.px + g.pw && y >= g.py && y <= g.py + g.ph;

export function mapDown(r: Run, x: number, y: number): void {
  if (inView(geo(r), x, y)) M.drag = { y, s: M.scroll, moved: false };
}

export function mapMove(y: number): void {
  const d = M.drag;
  if (!d) return;
  if (!d.moved && Math.abs(y - d.y) < 8) return;
  d.moved = true;
  M.follow = false;
  // The trail follows the finger: dragging down shows the floors above.
  M.scroll = M.target = clampScroll(d.s + (y - d.y));
}

/** Ends a press on the map. True when it was a drag, so the tap is not used. */
export function mapUp(): boolean {
  const moved = !!M.drag?.moved;
  M.drag = null;
  return moved;
}

/** Scrolls the trail by a wheel step; false when it is already at that end, so the page may scroll instead. */
export function mapWheel(dy: number): boolean {
  const to = clampScroll(M.target - dy);
  if (to === M.target) return false;
  M.follow = false;
  M.target = to;
  return true;
}

/** Scrolls a page toward the boss (1) or back down (-1). */
export function mapPage(r: Run, dir: 1 | -1): void {
  M.follow = false;
  M.target = clampScroll(M.target + dir * geo(r).ph * 0.6);
}

const bossOf = (r: Run) => (r.act < ACTS ? BOSSES[r.act % ACTS]! : null);

// ---- Hit testing ----

export type MapHit = { k: "node"; i: number } | { k: "go" } | { k: "stats" } | { k: "page"; d: 1 | -1 };

function goRect(g: Geo): [number, number, number, number] {
  if (!g.portrait) return [g.cx + 12, g.cy + g.ch - 58, g.cw - 24, 46];
  const w = Math.min(130, L.w * 0.32);
  const h = Math.min(50, g.ch - 28);
  return [g.cx + g.cw - w - 8, g.cy + g.ch - h - 12, w, h];
}

export function mapHit(r: Run, x: number, y: number): MapHit | null {
  if (y < 34) return { k: "stats" };
  const g = geo(r);
  const inR = (q: [number, number, number, number] | null, p: number) => !!q && x >= q[0] - p && x <= q[0] + q[2] + p && y >= q[1] - p && y <= q[1] + q[3] + p;
  if (inR(goRect(g), 4)) return { k: "go" };
  if (inR(moreUp, 6)) return { k: "page", d: 1 };
  if (inR(moreDown, 6)) return { k: "page", d: -1 };
  // Rooms scrolled out of the view cannot be tapped through the card or the HUD.
  if (!inView(g, x, y)) return null;
  let best = -1;
  let bd = Infinity;
  r.map.forEach((n, i) => {
    const [nx, ny] = pos(g, n, i);
    // A room whose marker is clipped away entirely cannot catch a tap on blank parchment.
    if (ny < g.py - g.R || ny > g.py + g.ph + g.R) return;
    const reach = Math.max(14, (n.room === "boss" ? 2.2 : 1.5) * g.R);
    const d = Math.hypot(x - nx, y - ny);
    if (d < reach && d < bd) {
      bd = d;
      best = i;
    }
  });
  return best >= 0 ? { k: "node", i: best } : null;
}

// ---- Drawing ----

let paperCache: { key: string; img: HTMLCanvasElement } | null = null;

/** The parchment is drawn once per size and act, then blitted each frame. */
function paper(c: C, g: Geo, act: number): void {
  const pad = 24;
  const key = `${g.pw}x${g.ph}@${L.dpr}#${act}`;
  if (paperCache?.key !== key) {
    const img = document.createElement("canvas");
    img.width = Math.ceil((g.pw + pad * 2) * L.dpr);
    img.height = Math.ceil((g.ph + pad * 2) * L.dpr);
    const p = img.getContext("2d")!;
    p.scale(L.dpr, L.dpr);
    p.translate(pad, pad);
    p.save();
    p.shadowColor = "rgba(0,0,0,0.45)";
    p.shadowBlur = 18;
    p.shadowOffsetY = 6;
    const grad = p.createLinearGradient(0, 0, 0, g.ph);
    grad.addColorStop(0, ["#efe0bb", "#e6dcc4", "#e4d6c6"][act] ?? "#efe0bb");
    grad.addColorStop(1, "#d9c08c");
    p.fillStyle = grad;
    roundRect(p, 0, 0, g.pw, g.ph, 14);
    p.fill();
    p.restore();
    // Burnt edges and an inked frame.
    const edge = p.createRadialGradient(g.pw / 2, g.ph / 2, Math.min(g.pw, g.ph) * 0.35, g.pw / 2, g.ph / 2, Math.max(g.pw, g.ph) * 0.7);
    edge.addColorStop(0, "rgba(120,80,30,0)");
    edge.addColorStop(1, "rgba(120,80,30,0.35)");
    p.fillStyle = edge;
    roundRect(p, 0, 0, g.pw, g.ph, 14);
    p.fill();
    p.strokeStyle = "rgba(90,60,30,0.55)";
    p.lineWidth = 2;
    roundRect(p, 6, 6, g.pw - 12, g.ph - 12, 10);
    p.stroke();
    paperCache = { key, img };
  }
  c.drawImage(paperCache.img, g.px - pad, g.py - pad, g.pw + pad * 2, g.ph + pad * 2);
}

function edgeLine(x0: number, y0: number, x1: number, y1: number, R: number): [number, number, number, number] {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ux = (x1 - x0) / d;
  const uy = (y1 - y0) / d;
  return [x0 + ux * R * 1.15, y0 + uy * R * 1.15, x1 - ux * R * 1.15, y1 - uy * R * 1.15];
}

function glyph(c: C, room: Room, R: number): void {
  c.strokeStyle = "#fff6dc";
  c.fillStyle = "#fff6dc";
  c.lineWidth = Math.max(2, R * 0.14);
  c.lineCap = "round";
  const s = R * 0.5;
  if (room === "fight" || room === "elite") {
    // Crossed swords; an elite adds horns above them.
    for (const k of [-1, 1]) {
      c.beginPath();
      c.moveTo(-s * k, s);
      c.lineTo(s * k, -s);
      c.stroke();
      c.beginPath();
      c.moveTo(-s * k * 0.95 - s * 0.35, s * 0.55);
      c.lineTo(-s * k * 0.95 + s * 0.35 * k * k, s * 0.55 + s * 0.35);
      c.stroke();
    }
    if (room === "elite") {
      c.beginPath();
      c.moveTo(-s * 0.9, -s * 0.5);
      c.quadraticCurveTo(-s * 1.2, -s * 1.3, -s * 0.4, -s * 1.25);
      c.moveTo(s * 0.9, -s * 0.5);
      c.quadraticCurveTo(s * 1.2, -s * 1.3, s * 0.4, -s * 1.25);
      c.stroke();
    }
  } else if (room === "shop") {
    c.fillStyle = INK;
    c.font = `900 ${R * 1.15}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("$", 0, R * 0.06);
  } else if (room === "rest") {
    // Campfire: two crossed logs and a flame.
    c.strokeStyle = "#5a3418";
    c.beginPath();
    c.moveTo(-s, s * 0.8);
    c.lineTo(s, s * 0.3);
    c.moveTo(s, s * 0.8);
    c.lineTo(-s, s * 0.3);
    c.stroke();
    c.fillStyle = "#ffe18a";
    c.beginPath();
    c.moveTo(0, s * 0.45);
    c.quadraticCurveTo(-s * 0.8, -s * 0.1, 0, -s * 1.1);
    c.quadraticCurveTo(s * 0.8, -s * 0.1, 0, s * 0.45);
    c.fill();
  } else if (room === "shrine") {
    c.font = `900 ${R * 1.2}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("?", 0, R * 0.06);
  }
}

function node(c: C, r: Run, g: Geo, n: MapNode, i: number, state: "reach" | "walked" | "past" | "ahead", t: number): void {
  const [x, y] = pos(g, n, i);
  let R = g.R;
  if (state === "reach" && !calm()) R *= 1 + Math.sin(t * 5 + i) * 0.07;
  if (i === M.sel) R *= 1.12 + (M.pop / 0.25) * 0.15;
  c.save();
  c.translate(x, y);
  c.globalAlpha = state === "past" ? 0.32 : state === "ahead" ? 0.82 : 1;
  if (state === "reach") {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.55 + Math.sin(t * 5 + i) * 0.15;
    const s = R * 3.4;
    c.drawImage(glowSprite("#ffcf5a"), -s / 2, -s / 2, s, s);
    c.restore();
    // A gold ring that keeps breathing outward marks every room you can reach.
    const k = calm() ? 0.5 : (t * 0.9 + i * 0.13) % 1;
    c.strokeStyle = `rgba(214,150,20,${0.9 * (1 - k)})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, (n.room === "boss" ? R * 1.9 : R) * (1.1 + k * 0.55), 0, Math.PI * 2);
    c.stroke();
  }
  if (n.room === "boss") {
    const b = bossOf(r);
    const BR = R * 1.6;
    c.fillStyle = "rgba(40,20,40,0.25)";
    c.beginPath();
    c.ellipse(0, BR * 0.7, BR * 1.1, BR * 0.25, 0, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(0, BR * 0.75);
    if (b) drawFoe(c, b.shape, b.color, BR * 0.62, t, 0);
    else {
      // Endless: an unknown boss, drawn as a dark silhouette.
      c.filter = "brightness(0.15)";
      drawFoe(c, "king", "#555555", BR * 0.62, t, 0);
      c.filter = "none";
    }
    c.restore();
    c.fillStyle = "#3a2410";
    c.font = `900 ${Math.max(11, R * 0.6)}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "top";
    c.fillText(b ? b.name : "Unknown Boss", 0, BR * 0.82);
  } else {
    c.fillStyle = "rgba(60,35,15,0.3)";
    c.beginPath();
    c.ellipse(0, R * 0.9, R * 0.9, R * 0.25, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ROOM_COLOR[n.room];
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2, R * 0.12);
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.22)";
    c.beginPath();
    c.arc(-R * 0.3, -R * 0.35, R * 0.45, 0, Math.PI * 2);
    c.fill();
    glyph(c, n.room, R);
    if (state === "walked") {
      // Visited rooms get an inked circle, like a route marked on a map.
      c.strokeStyle = "#8a1f1f";
      c.lineWidth = 2.5;
      c.beginPath();
      c.ellipse(0, 0, R * 1.35, R * 1.25, 0.3, 0.2, Math.PI * 2.05);
      c.stroke();
    }
  }
  if (i === M.sel) {
    c.strokeStyle = "#fffaf0";
    c.lineWidth = 3;
    c.setLineDash([5, 4]);
    c.lineDashOffset = -t * 20;
    c.beginPath();
    c.arc(0, n.room === "boss" ? R * 0.2 : 0, (n.room === "boss" ? R * 2 : R * 1.45), 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
}

function wrap(c: C, s: string, w: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of s.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (c.measureText(next).width > w && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function roomText(r: Run, n: MapNode, near: boolean): [string, string] {
  if (n.room === "boss") {
    const b = bossOf(r);
    if (!b) return ["Unknown Boss", "A random boss with a random passive. Endless enemies hit harder every act."];
    const rule = BOSS_RULES.find((x) => x.id === b.boss);
    // Kept short so the rage line still fits the card on a narrow phone.
    const rage = gen(r) >= 3 && BOSS_RAGE[b.id] ? ` Enraged at half HP: ${rule?.hard ?? ""}` : "";
    return [b.name, `${rule?.text ?? ""}${rage}`];
  }
  if (n.room === "rest") return [ROOM_INFO.rest.name, `Heal ${Math.round(restHeal(r) * 100)}% HP, forge a face or train a hand.`];
  if (n.room === "fight" && r.hunted)
    return near
      ? [`${ROOM_INFO.fight.name}: Elite!`, "You are hunted: this Battle is an Elite fight. Harder, with better loot."]
      : [ROOM_INFO.fight.name, "You are hunted: if no Battle or Elite comes first, this one is an Elite."];
  return [ROOM_INFO[n.room].name, ROOM_INFO[n.room].text];
}

function card(c: C, r: Run, g: Geo, reach: number[]): void {
  const x = g.cx;
  const w = g.cw;
  const y = g.cy;
  const plate = c.createLinearGradient(0, y, 0, y + g.ch);
  plate.addColorStop(0, "#3a2f4c");
  plate.addColorStop(1, "#211a2c");
  c.fillStyle = plate;
  roundRect(c, x, y, w, g.ch, 14);
  c.fill();
  c.strokeStyle = "#c79a4a";
  c.lineWidth = 2;
  c.stroke();
  const [bx, by, bw, bh] = goRect(g);
  const tx = x + 14;
  const tw = g.portrait ? bx - tx - 10 : w - 28;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#c9a86a";
  c.font = `800 11px ${FONT}`;
  c.fillText(`${actName(r)} · Floor ${Math.min(r.room + 1, g.floors)} of ${g.floors}${r.peril ? ` · Ascension ${r.peril}` : ""}`.toUpperCase(), tx, y + 20, tw);
  const sel = r.map[M.sel];
  // The bounty stays on the card: its name beside a picked room, the whole line otherwise.
  const tag = bountyTag(r);
  const [title, text] = sel ? roomText(r, sel, reach.includes(M.sel)) : ["Choose your path", r.hunted ? "You are hunted: your next Battle is an Elite." : (bountyLine(r) ?? "Tap a glowing room to see it. Paths fork and merge; plan the route to the boss.")];
  // The boss card needs its room for the rage line; Pause still shows the bounty.
  const body = sel && tag && sel.room !== "boss" ? `${text} ${tag}` : !sel && r.hunted && tag ? `${text} ${tag}` : text;
  c.fillStyle = "#fbf3e0";
  c.font = `900 ${g.portrait ? 19 : 17}px ${FONT}`;
  c.fillText(title, tx, y + 44, tw);
  c.fillStyle = r.hunted && (!sel || (sel.room === "fight" && reach.includes(M.sel))) ? "#ff9a8a" : "#d8ccb4";
  // The whole text must fit: the font shrinks a step at a time until it does.
  const top = y + 62;
  const floor = g.portrait ? y + g.ch - 8 : by - 6;
  let lines: string[] = [];
  let lh = 17;
  for (const size of [13, 12, 11, 10]) {
    c.font = `700 ${size}px ${FONT}`;
    lh = size + 3;
    lines = wrap(c, body, tw);
    if (top + (lines.length - 1) * lh <= floor) break;
  }
  // On the tiniest stages the last line that fits ends in an ellipsis; the room
  // buttons for screen readers still carry the full text.
  const most = Math.max(1, Math.floor((floor - top) / lh) + 1);
  if (lines.length > most) {
    lines = lines.slice(0, most);
    let last = lines[most - 1]!;
    while (last.length > 1 && c.measureText(`${last}…`).width > tw) last = last.slice(0, -1);
    lines[most - 1] = `${last.trimEnd()}…`;
  }
  lines.forEach((ln, k) => c.fillText(ln, tx, top + k * lh));
  const ok = sel !== undefined && reach.includes(M.sel) && !M.walk;
  const glow = ok && !calm() ? 0.5 + Math.sin(A.t * 6) * 0.5 : 0;
  if (ok) {
    c.strokeStyle = `rgba(255,210,100,${0.25 + glow * 0.35})`;
    c.lineWidth = 6 + glow * 4;
    roundRect(c, bx, by, bw, bh, 12);
    c.stroke();
  }
  c.fillStyle = ok ? "#f2b73c" : "#4a3f58";
  roundRect(c, bx, by, bw, bh, 12);
  c.fill();
  c.strokeStyle = ok ? INK : "rgba(255,255,255,0.15)";
  c.lineWidth = 2;
  roundRect(c, bx, by, bw, bh, 12);
  c.stroke();
  c.fillStyle = ok ? INK : "#9a8fa8";
  c.font = `900 ${Math.min(18, bh * 0.4)}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(M.walk ? "On the way" : sel === undefined ? "Pick a room" : ok ? (sel.room === "boss" ? "Fight!" : "Go") : "Out of reach", bx + bw / 2, by + bh / 2 + 1);
}

/** Height the view should centre on: the walking hero, the picked room, or the rooms open now. */
function focus(g: Geo, r: Run, reach: number[]): number {
  const here = r.map[r.at];
  const start = here && here.r === r.room - 1 ? heightOf(g, here, r.at) : g.base - g.gap * 0.95;
  const to = M.walk ? r.map[M.walk.to] : undefined;
  if (M.walk && to) return start + (heightOf(g, to, M.walk.to) - start) * M.walk.k;
  const sel = r.map[M.sel];
  if (sel) return heightOf(g, sel, M.sel) - g.gap * 0.4;
  if (!reach.length) return start;
  // Show where the hero stands and the floor it can step onto.
  return (start + heightOf(g, r.map[reach[0]!]!, reach[0]!)) / 2;
}

export function drawMap(c: C, r: Run): void {
  const g = geo(r);
  // Reduced motion: every highlight stays visible but holds still.
  const t = calm() ? 0 : A.t;
  c.fillStyle = "rgba(14,10,24,0.45)";
  c.fillRect(0, L.hud, L.w, L.h - L.hud);
  paper(c, g, r.act % 3);
  const reach = M.walk ? [] : nextNodes(r);
  M.max = g.max;
  if (M.follow && !M.drag) M.target = clampScroll(focus(g, r, reach) - g.ph * 0.42);
  M.target = clampScroll(M.target);
  if (M.snap) {
    M.scroll = M.target;
    M.snap = false;
  }
  M.scroll = clampScroll(M.scroll);
  const walked = new Set(r.path ?? []);
  const here = r.map[r.at];
  c.save();
  roundRect(c, g.px + 3, g.py + 3, g.pw - 6, g.ph - 6, 12);
  c.clip();
  const seen = (y: number) => y > g.py - g.R * 4 && y < g.py + g.ph + g.R * 4;
  // Trails: plain ink, the walked route in red, the open choices in moving gold.
  c.lineCap = "round";
  r.map.forEach((n, i) => {
    const [x0, y0] = pos(g, n, i);
    for (const k of n.next) {
      const m = r.map[k]!;
      const [x1, y1] = pos(g, m, k);
      if (!seen(y0) && !seen(y1)) continue;
      const [a, b, cc, d] = edgeLine(x0, y0, x1, y1, g.R);
      const route = walked.has(i) && walked.has(k);
      const open = i === r.at && reach.includes(k) && here?.r === r.room - 1;
      c.strokeStyle = route ? "#8a1f1f" : open ? "#c98a1a" : "rgba(80,55,30,0.45)";
      c.lineWidth = route ? 3.5 : open ? 3.5 : 2;
      c.setLineDash(route ? [] : [6, 6]);
      c.lineDashOffset = open && !calm() ? -t * 24 : 0;
      c.beginPath();
      c.moveTo(a, b);
      c.lineTo(cc, d);
      c.stroke();
    }
  });
  c.setLineDash([]);
  const floor = here && here.r === r.room - 1 ? here.r : r.room - 1;
  r.map.forEach((n, i) => {
    if (!seen(pos(g, n, i)[1])) return;
    const state = reach.includes(i) ? "reach" : walked.has(i) ? "walked" : n.r <= floor ? "past" : "ahead";
    node(c, r, g, n, i, state, t);
  });
  // The hero token stands on the current room, or walks to the picked one.
  const from = here && here.r === r.room - 1 ? pos(g, here, r.at) : startPos(g);
  let [hx, hy] = from;
  if (M.walk) {
    const to = r.map[M.walk.to];
    if (to) {
      const [tx, ty] = pos(g, to, M.walk.to);
      const k = M.walk.k;
      const e = k * k * (3 - 2 * k);
      hx = from[0] + (tx - from[0]) * e;
      hy = from[1] + (ty - from[1]) * e - Math.sin(k * Math.PI) * g.R * 1.2;
      if (!calm() && Math.random() < 0.5) fx.burst(hx, hy + g.R * 0.2, 1, "#f6dca0", { speed: 30, size: 2, life: 0.4 });
    }
  }
  const hr = g.R * 0.95;
  const bob = calm() ? 0 : Math.abs(Math.sin(t * (M.walk ? 14 : 3))) * hr * (M.walk ? 0.25 : 0.06);
  c.save();
  c.translate(hx, hy - g.R * 0.35 - bob);
  c.fillStyle = "rgba(0,0,0,0.3)";
  c.beginPath();
  c.ellipse(0, bob + 2, hr * 0.5, hr * 0.12, 0, 0, Math.PI * 2);
  c.fill();
  drawHero(c, r.kit, hr, t, { atk: 0, hurt: 0, die: 0, blink: A.blink > 0 });
  c.restore();
  c.restore();
  if (demo() || r.phase !== "doors") return;
  edges(c, r, g, reach, t);
  card(c, r, g, reach);
}

/** Fades, arrows and a scroll bar that say more of the trail is above or below the view. */
function edges(c: C, r: Run, g: Geo, reach: number[], t: number): void {
  moreUp = moreDown = null;
  if (g.max <= 0) return;
  const top = M.scroll + g.ph;
  const bottom = M.scroll;
  const above = new Set<number>();
  const below = new Set<number>();
  let openAbove = false;
  let openBelow = false;
  r.map.forEach((n, i) => {
    const h = heightOf(g, n, i);
    if (h > top - g.R * 0.5) {
      above.add(n.r);
      if (reach.includes(i)) openAbove = true;
    } else if (h < bottom + g.R * 0.5) {
      below.add(n.r);
      if (reach.includes(i)) openBelow = true;
    }
  });
  const bossUp = r.map.some((n, i) => n.room === "boss" && heightOf(g, n, i) > top - g.R);
  const pill = (dir: 1 | -1, label: string, hot: boolean): [number, number, number, number] => {
    // A band of shade under the pill shows the trail runs on past the edge.
    const y0 = dir === 1 ? g.py + 3 : g.py + g.ph - 3;
    const band = c.createLinearGradient(0, y0, 0, y0 + dir * 44);
    band.addColorStop(0, "rgba(60,38,16,0.42)");
    band.addColorStop(1, "rgba(60,38,16,0)");
    c.fillStyle = band;
    c.fillRect(g.px + 3, dir === 1 ? y0 : y0 - 44, g.pw - 6, 44);
    c.font = `900 12px ${FONT}`;
    const w = c.measureText(label).width + 40;
    const h = 26;
    const bob = calm() ? 0 : Math.sin(t * 4) * 2.5 * dir;
    const x = g.px + (g.pw - w) / 2;
    const y = (dir === 1 ? g.py + 8 : g.py + g.ph - 8 - h) - bob;
    c.fillStyle = hot ? "#f2b73c" : "rgba(42,30,52,0.88)";
    roundRect(c, x, y, w, h, 13);
    c.fill();
    c.strokeStyle = hot ? INK : "rgba(255,230,180,0.35)";
    c.lineWidth = 1.5;
    c.stroke();
    // Chevron pointing the way the trail continues.
    const ax = x + 16;
    const ay = y + h / 2;
    c.strokeStyle = hot ? INK : "#f3dfb0";
    c.lineWidth = 2.5;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(ax - 5, ay + 3 * dir);
    c.lineTo(ax, ay - 3 * dir);
    c.lineTo(ax + 5, ay + 3 * dir);
    c.stroke();
    c.fillStyle = hot ? INK : "#f3dfb0";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(label, ax + 11, ay + 1);
    return [x, y, w, h];
  };
  const floors = (n: number) => `${n} floor${n === 1 ? "" : "s"}`;
  if (above.size) moreUp = pill(1, `${floors(above.size)} up${bossUp ? " · Boss" : ""}`, openAbove);
  if (below.size) moreDown = pill(-1, `${floors(below.size)} down`, openBelow);
  // A thin bar on the right edge: where this view sits on the whole trail.
  const tx = g.px + g.pw - 9;
  const ty = g.py + 40;
  const th = g.ph - 80;
  if (th < 40) return;
  const knob = Math.max(24, (th * g.ph) / g.span);
  const k = 1 - M.scroll / g.max;
  c.fillStyle = "rgba(60,38,16,0.18)";
  roundRect(c, tx, ty, 4, th, 2);
  c.fill();
  c.fillStyle = "rgba(110,60,20,0.65)";
  roundRect(c, tx, ty + (th - knob) * k, 4, knob, 2);
  c.fill();
}
