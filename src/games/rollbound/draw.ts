/**
 * Rollbound's fight screen on a canvas: the act backdrop with the hero and
 * the enemy, the hand preview, the dice tray and the two big buttons.
 * Animation state lives here; the rules stay in logic.ts, the backdrop in
 * scene.ts and the bigger effects in vfx.ts.
 */
import { Fx, glowSprite } from "../core/fx";
import { roundRect, type View } from "../core/canvas";
import { affixById, handById, isHit, modInfo, type Intent } from "./content";
import { itemCanvas } from "./itemart";
import { card, cardOpen, drawCard, drawFlight, resetCard, stepCard } from "./itemcard";
import { bestScore, intentOf, potionSlots, actName, type Run } from "./logic";
import { INK, drawFoe, foeReach, foeShadow, foeTop, shade, softFill } from "./foes";
import { drawHero } from "./hero";
import { ambient, backdrop, type Area } from "./scene";
import { calm, clearVfx, drawBanners, drawWorldVfx, stepVfx, vfxBusy } from "./vfx";
import { drawMap } from "./mapdraw";
import { floorsOf } from "./map";
import { drawBoosts } from "./boosts";
import { drawTumble, driftX, landFlash, touchdowns, turnsFor } from "./dice";

/** The HP a bar shows: the rules' value plus whatever has not landed yet. */
/** HP a bar shows: the held value while a hit is still on its way, else the rules value. */
const shown = (hp: number, held: number | null, max: number): number => Math.max(0, Math.min(max, held ?? hp));

const FONT = "Nunito, system-ui, sans-serif";
const CREAM = "#fbf3e0";

export const fx = new Fx(200, 16, 24);

/** Layout in CSS pixels. */
export const L = {
  w: 360,
  h: 640,
  dpr: 1,
  hud: 64,
  sceneTop: 64,
  sceneH: 300,
  foeX: 180,
  foeY: 320,
  foeR: 60,
  /** The hero stands on the same ground line as the enemy, to its left. */
  heroX: 70,
  heroR: 40,
  previewY: 380,
  /** True when the specials row fits between the damage line and the dice. */
  specials: true,
  diceY: 430,
  die: 56,
  gap: 10,
  btnY: 520,
  btnH: 56,
  pad: 14,
  /** Wide, short screens put the foe on the left and the dice on the right. */
  side: false,
  /** Left edge of the control area in side layout (0 otherwise). */
  split: 0,
  /** Centre and width of the area that holds the preview, dice and buttons. */
  cx: 180,
  cw: 360,
};

export function layout(v: View, nDice: number): void {
  L.w = v.w;
  L.h = v.h;
  L.dpr = v.dpr;
  L.pad = Math.max(12, Math.min(24, v.w * 0.04));
  L.hud = 66;
  L.sceneTop = L.hud;
  L.side = v.h < 560 && v.w >= v.h * 1.25;
  L.split = L.side ? Math.round(v.w * 0.44) : 0;
  L.cw = L.side ? v.w - L.split : Math.min(v.w, 560);
  L.cx = L.side ? L.split + L.cw / 2 : v.w / 2;
  const btnH = Math.min(64, Math.max(46, v.h * 0.075));
  L.btnH = btnH;
  L.btnY = v.h - btnH - Math.max(12, v.h * 0.025);
  const inner = L.cw - L.pad * 2;
  L.gap = Math.max(6, inner * 0.025);
  // Short screens shrink the dice. Side layout needs the preview (84 px) above them;
  // stacked layout also needs the foe's HP bar and chips (67 px) and a small foe (118 px).
  const room = L.btnY - 34 - 84 - L.hud - (L.side ? 0 : 67 + 118 - 26);
  L.die = Math.max(34, Math.min(74, (inner - L.gap * (nDice - 1)) / nDice, room));
  L.diceY = L.btnY - L.die - 34;
  // 76 px holds the hand title, the damage line and the specials row, clear of a held
  // die and its padlock. Short stages drop the specials row first (58 px), also when it would shrink the foe.
  const fits = (py: number): boolean => py - 13 >= (L.side ? L.hud + 2 : Math.max(L.sceneTop + 60, py - 67) + 50);
  L.specials = fits(L.diceY - 76) && (L.side || (L.diceY - 177 - L.sceneTop) / 2.8 >= Math.min(v.w * 0.19, 96) * 0.85);
  L.previewY = L.diceY - (L.specials ? 76 : 58);
  if (L.side) {
    L.sceneH = v.h - L.sceneTop;
    L.foeX = L.split * 0.62;
    // Room below the foe for its HP bar and status chips (50 px).
    L.foeY = v.h - 54;
    L.foeR = Math.min(L.split * 0.2, (L.foeY - L.sceneTop - 34) / 2.8, 96);
    L.heroX = L.split * 0.2;
  } else {
    // The foe stands where its HP bar and status chips (50 px) clear the hand title.
    // Tiny windows cannot fit everything; keep the scene at least 60 px tall so nothing inverts.
    L.foeY = Math.max(L.sceneTop + 60, L.previewY - 67);
    L.sceneH = L.foeY + 20 - L.sceneTop;
    L.foeR = Math.max(20, Math.min(v.w * 0.19, (L.foeY - L.sceneTop - 34) / 2.8, 96));
    L.foeX = Math.min(v.w * 0.64, v.w - L.foeR * 1.25);
    L.heroX = Math.max(L.foeR * 0.55, v.w * 0.19);
  }
  L.heroR = L.foeR * 0.74;
}

/** Animation state. */
export const A = {
  t: 0,
  roll: [] as number[],
  /** Full length of each die's current tumble, so its progress is known. */
  rollLen: [] as number[],
  /** Changes every roll, so dice take a new path each time. */
  rollSeed: 0,
  /** Sideways throw for the whole hand, in die sizes, before the tray clamp. */
  rollDrift: 0,
  /** Dice that sit raised (locked) while they tumble, so dust lands under them. */
  rollHeld: [] as boolean[],
  /** Ring of light where each die settles. */
  flash: [] as number[],
  /** The hand name pops in when the last die settles. */
  reveal: 0,
  shown: [] as number[],
  hit: 0,
  lunge: 0,
  /** The foe's attack pose; set only for hits, so a Guard or Heal lunge does not swing. */
  swing: 0,
  hurt: 0,
  die: 0,
  blink: 0,
  nextBlink: 2,
  strikeGlow: 0,
  heldPop: [] as number[],
  /** Landing squash per die, after its tumble ends. */
  land: [] as number[],
  /** Hero swing (counts down from HERO_SWING) and death fall (0 to 1). */
  heroAtk: 0,
  heroDie: 0,
  /** A lethal strike is playing out: keep both fighters on screen. */
  stage: false,
  /** HP the bars hold while hits are still landing; null shows the rules value. */
  foeShow: null as number | null,
  heroShow: null as number | null,
  /** Faces and holds to show while the foe's answer plays out, before the new roll. */
  frozen: null as { faces: number[]; held: boolean[] } | null,
};

/**
 * Starts a roll: each die tumbles for its own time (0 keeps a locked die still).
 * The throw waits `delay` seconds first, while earlier hits finish landing.
 */
export function startRoll(times: number[], delay = 0, held: readonly boolean[] = []): void {
  // Reduced motion: no tumble, the new faces just fade in.
  A.rollLen = times.map((t) => (t > 0 && calm() ? 0.22 : t));
  A.roll = A.rollLen.map((t) => (t > 0 ? t + delay : 0));
  A.rollSeed = (A.rollSeed + 1) % 997;
  A.rollHeld = times.map((_, i) => !!held[i]);
  // Locked dice stay on the felt, so a reroll drops straight down beside them.
  A.rollDrift = times.some((t) => t === 0) ? 0 : (((A.rollSeed * 7) % 5) - 2) * 0.22;
}

/** The hand's sideways throw, clamped so the outer dice stay inside the tray. */
function handDrift(n: number): number {
  const [x0, , size] = dieRect(0, n);
  const [xn] = dieRect(n - 1, n);
  const lo = (L.side ? L.split : 0) + 4;
  const minD = Math.min(0, (lo - x0) / size + 0.25);
  const maxD = Math.max(0, (L.w - 4 - xn - size) / size - 0.25);
  return Math.max(minD, Math.min(maxD, A.rollDrift));
}

/** Any die still in the air: the result stays hidden until all have landed. */
const rolling = (): boolean => !A.frozen && A.roll.some((x) => x > 0);
let wasRolling = false;

export function resetAnim(): void {
  A.hit = A.lunge = A.swing = A.hurt = A.die = A.strikeGlow = A.heroAtk = A.heroDie = 0;
  A.stage = false;
  A.foeShow = A.heroShow = null;
  A.roll = [];
  resetCard();
  A.rollLen = [];
  A.flash = [];
  A.land = [];
  A.frozen = null;
  fx.clear();
  clearVfx();
}

/** True while anything is still moving. */
export function tick(dt: number, r: Run | null): boolean {
  // Hit-stop: everything holds still for a few frames on a big hit.
  if (fx.freeze > 0) {
    fx.freeze = Math.max(0, fx.freeze - dt);
    return true;
  }
  A.t += dt;
  fx.step(dt);
  stepVfx(dt);
  // Once every queued hit has played, the bars match the rules exactly.
  if (!vfxBusy()) A.foeShow = A.heroShow = null;
  A.heroAtk = Math.max(0, A.heroAtk - dt);
  if (A.heroDie > 0) A.heroDie = Math.min(1, A.heroDie + dt * 1.4);
  A.hit = Math.max(0, A.hit - dt);
  A.lunge = Math.max(0, A.lunge - dt);
  A.swing = Math.max(0, A.swing - dt);
  A.hurt = Math.max(0, A.hurt - dt);
  A.strikeGlow = Math.max(0, A.strikeGlow - dt);
  if (A.die > 0) A.die = Math.min(1, A.die + dt * 1.6);
  const still = A.roll.some((x) => x > 0) && calm();
  for (let i = 0; i < A.roll.length; i++) {
    const was = A.roll[i] ?? 0;
    // Settled dice cost nothing per frame.
    if (!(was > 0)) continue;
    A.roll[i] = Math.max(0, was - dt);
    const len = A.rollLen[i] ?? 0;
    const [x, y0, s] = dieRect(i, A.roll.length);
    const y = A.rollHeld[i] ? y0 - 10 : y0;
    // Dust rises where the die touches the felt, which drifts in from the side.
    const at = (k: number) => x + s / 2 + driftX(handDrift(A.roll.length), s, len > 0 ? 1 - Math.min(len, k) / len : 1);
    if (!still && was <= len && len > 0 && touchdowns(1 - was / len, 1 - A.roll[i]! / len) > 0 && A.roll[i]! > 0)
      // Each bounce kicks up a little felt.
      fx.burst(at(A.roll[i]!), y + s, 3, "#cfe6c8", { speed: 45, dir: -Math.PI / 2, spread: 2.8, size: 1.6, life: 0.25 });
    if (!still && A.roll[i] === 0) {
      // The die lands: a squash, a puff of felt dust and a ring of light.
      A.land[i] = 0.16;
      A.flash[i] = 0.4;
      fx.burst(at(0), y + s, 7, "#cfe6c8", { speed: 80, dir: -Math.PI / 2, spread: 2.6, size: 2, life: 0.4 });
    }
  }
  for (let i = 0; i < A.flash.length; i++) A.flash[i] = Math.max(0, (A.flash[i] ?? 0) - dt);
  const tumbling = rolling();
  if (wasRolling && !tumbling) A.reveal = 0.35;
  wasRolling = tumbling;
  A.reveal = Math.max(0, A.reveal - dt);
  for (let i = 0; i < A.land.length; i++) A.land[i] = Math.max(0, (A.land[i] ?? 0) - dt);
  for (let i = 0; i < A.heldPop.length; i++) A.heldPop[i] = Math.max(0, (A.heldPop[i] ?? 0) - dt);
  A.nextBlink -= dt;
  if (A.nextBlink < 0) {
    A.blink = 0.18;
    A.nextBlink = 2 + Math.random() * 3;
  }
  A.blink = Math.max(0, A.blink - dt);
  const carding = stepCard(dt);
  // A fight on screen keeps idling (breathing foe, blinking eyes) at full rate.
  return !!r && (r.phase === "fight" || r.phase === "doors" || (A.die > 0 && A.die < 1) || (A.heroDie > 0 && A.heroDie < 1) || fx.busy || vfxBusy() || carding);
}

export function dieRect(i: number, n: number): [number, number, number] {
  const total = n * L.die + (n - 1) * L.gap;
  const x0 = L.cx - total / 2;
  return [x0 + i * (L.die + L.gap), L.diceY, L.die];
}

const btnRects = (): { reroll: [number, number, number, number]; strike: [number, number, number, number] } => {
  const inner = L.cw - L.pad * 2;
  const x0 = L.cx - inner / 2;
  const half = (inner - 12) / 2;
  return { reroll: [x0, L.btnY, half * 0.85, L.btnH], strike: [x0 + half * 0.85 + 12, L.btnY, inner - half * 0.85 - 12, L.btnH] };
};

export type Hit = { k: "die"; i: number } | { k: "reroll" } | { k: "strike" } | { k: "potion"; i: number } | { k: "charm"; i: number } | { k: "foe" } | { k: "stats" };

const inR = (x: number, y: number, r: [number, number, number, number], pad = 0) => x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad;

export function potionRect(i: number): [number, number, number, number] {
  const s = 30;
  return [L.w - L.pad - (3 - i) * (s + 6) + 6, 33, s, s - 2];
}

/** Charm belt slot; a full belt on a narrow screen packs tighter to leave room for the counter. */
export function charmRect(i: number, n: number): [number, number, number, number] {
  const belt = potionRect(0)[0] - L.pad - 84;
  const step = Math.max(18, Math.min(30, belt / Math.max(1, n)));
  const s = step - 4;
  return [L.pad + i * step, 36 + (26 - s) / 2, s, s];
}

export function hitTest(r: Run, x: number, y: number): Hit | null {
  if (!r.fight) return null;
  const n = r.dice.length;
  for (let i = 0; i < n; i++) {
    const [dx, dy, s] = dieRect(i, n);
    if (inR(x, y, [dx, dy - 10, s, s + 30], L.gap / 2)) return { k: "die", i };
  }
  const b = btnRects();
  if (inR(x, y, b.reroll, 4)) return { k: "reroll" };
  if (inR(x, y, b.strike, 4)) return { k: "strike" };
  for (let i = 0; i < potionSlots(r); i++) if (inR(x, y, potionRect(i), 3)) return { k: "potion", i };
  for (let i = 0; i < r.charms.length; i++) if (inR(x, y, charmRect(i, r.charms.length), 2)) return { k: "charm", i };
  if (Math.abs(x - L.foeX) < L.foeR * 1.4 && y < L.foeY + 10 && y > L.foeY - L.foeR * 2.8) return { k: "foe" };
  if (y < 34) return { k: "stats" };
  return null;
}

/** Seconds of the hero's swing; the blade lands at IMPACT. */
export const HERO_SWING = 0.42;
export const IMPACT = 0.2;

/** Dice that scored on the last frame drawn, so the attack can fly out of them. */
export let scoringNow: number[] = [];

const sceneCx = (): number => (L.side ? L.split : L.w) / 2;

// ---- Drawing ----

function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = 800): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** HP numbers: white with a dark outline, readable over any bar fill. */
function hpText(c: CanvasRenderingContext2D, s: string, x: number, y: number): void {
  c.font = `900 12px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.strokeText(s, x, y);
  c.fillStyle = "#fff";
  c.fillText(s, x, y);
}

/** Light text with a dark outline, readable over any backdrop. */
function otext(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, weight = 900): void {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = Math.max(3, size * 0.28);
  c.strokeStyle = INK;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, fill: string, back = "rgba(0,0,0,0.35)"): void {
  c.fillStyle = back;
  roundRect(c, x, y, w, h, h / 2);
  c.fill();
  if (k > 0) {
    c.fillStyle = softFill(c, fill, y, y + h);
    roundRect(c, x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.28)";
    roundRect(c, x + h / 3, y + 2, Math.max(1, w * Math.min(1, k) - h * 0.66), h * 0.22, h * 0.11);
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 2;
  roundRect(c, x, y, w, h, h / 2);
  c.stroke();
}

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.6, y - s * 0.1, x - s * 0.3, y - s * 0.55, x, y - s * 0.2);
  c.bezierCurveTo(x + s * 0.3, y - s * 0.55, x + s * 0.6, y - s * 0.1, x, y + s * 0.35);
  c.fill();
}

function shieldIcon(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - s * 0.4, y - s * 0.4);
  c.lineTo(x + s * 0.4, y - s * 0.4);
  c.lineTo(x + s * 0.4, y);
  c.quadraticCurveTo(x + s * 0.3, y + s * 0.35, x, y + s * 0.48);
  c.quadraticCurveTo(x - s * 0.3, y + s * 0.35, x - s * 0.4, y);
  c.closePath();
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.stroke();
}

function coin(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = "#f4c542";
  c.beginPath();
  c.arc(x, y, s / 2, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#7a5600";
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = "#ffe48a";
  c.fillRect(x - 1, y - s * 0.25, 2, s * 0.5);
}

function hud(c: CanvasRenderingContext2D, r: Run): void {
  const plate = c.createLinearGradient(0, 0, 0, L.hud);
  plate.addColorStop(0, "#3a2f4c");
  plate.addColorStop(1, "#211a2c");
  c.fillStyle = plate;
  c.fillRect(0, 0, L.w, L.hud);
  c.fillStyle = "#c79a4a";
  c.fillRect(0, L.hud - 3, L.w, 2);
  c.fillStyle = "#5a4320";
  c.fillRect(0, L.hud - 1, L.w, 1);
  const x = L.pad;
  heart(c, x + 9, 17, 18, "#ef5b6b");
  const bw = Math.min(170, L.w * 0.4);
  const hp = shown(r.hp, A.heroShow, r.max);
  bar(c, x + 22, 9, bw, 16, hp / r.max, hp < r.max * 0.3 ? "#ff5a5a" : "#ef5b6b");
  hpText(c, `${hp}/${r.max}`, x + 22 + bw / 2, 17.5);
  let ax = x + 22 + bw + 16;
  if (r.armor > 0) {
    shieldIcon(c, ax, 17, 18, "#5aa8e6");
    text(c, String(r.armor), ax + 13, 17.5, 14, "#bfe2ff");
    ax += 40;
  }
  if (r.burn > 0) {
    c.fillStyle = "#f07a3c";
    c.beginPath();
    c.moveTo(ax, 26);
    c.quadraticCurveTo(ax - 8, 16, ax, 6);
    c.quadraticCurveTo(ax + 8, 16, ax, 26);
    c.fill();
    text(c, String(r.burn), ax + 8, 17.5, 14, "#ffc08a");
  }
  coin(c, L.w - L.pad - 54, 17, 16);
  text(c, String(r.gold), L.w - L.pad - 42, 17.5, 15, "#ffe48a");
  // Room progress sits on the second row, between the charms and the potions.
  const lastCharm = charmRect(Math.max(r.charms.length, 1) - 1, r.charms.length);
  const left = lastCharm[0] + lastCharm[2] + 4;
  const right = potionRect(0)[0] - 6;
  text(c, `${actName(r)} · ${Math.min(r.room + 1, floorsOf(r.map))}/${floorsOf(r.map)}`, (left + right) / 2, 49, right - left < 100 ? 10 : 11, "#b9ad94", "center", 700);
  // Charms on the left, potions on the right: the same pictures as the inventory.
  r.charms.forEach((id, i) => {
    const [cx, cy, s] = charmRect(i, r.charms.length);
    const on = cardOpen("charm", i);
    c.drawImage(itemCanvas("charm", id, s + 4, true), cx - 2, cy - 2 - (on ? 2 : 0), s + 4, s + 4);
  });
  for (let i = 0; i < potionSlots(r); i++) {
    const [px, py, s, h] = potionRect(i);
    const id = r.potions[i];
    if (!id) {
      c.strokeStyle = "rgba(255,255,255,0.18)";
      c.lineWidth = 1.5;
      c.setLineDash([3, 3]);
      roundRect(c, px + 1, py + 1, s - 2, h - 2, 7);
      c.stroke();
      c.setLineDash([]);
      continue;
    }
    const on = cardOpen("potion", i);
    const bob = on ? -3 : 0;
    if (on) {
      c.fillStyle = "rgba(255,230,140,0.22)";
      roundRect(c, px - 2, py - 3, s + 4, h + 6, 9);
      c.fill();
    }
    c.drawImage(itemCanvas("potion", id, s + 2), px - 1, py - 1 + bob, s + 2, s + 2);
  }
}

const INTENT_COLOR: Record<Intent["kind"], string> = {
  attack: "#ef5b6b",
  pierce: "#ff8a3c",
  drain: "#c8304a",
  steal: "#f4c542",
  guard: "#5aa8e6",
  buff: "#f0a24b",
  jinx: "#c58cf0",
  heal: "#6cc070",
  burn: "#f07a3c",
};

/** name: the foe name's right edge and centre line, which the bubble steps below when it would cover it. */
function intentBubble(c: CanvasRenderingContext2D, m: Intent, x: number, y: number, name: [number, number]): void {
  const hit = `${m.n}${m.hits && m.hits > 1 ? `x${m.hits}` : ""}`;
  const label = m.kind === "attack" ? hit : m.kind === "pierce" ? `${hit} Pierce` : m.kind === "drain" ? `${hit} Drain` : m.kind === "steal" ? `${hit} +Steal` : m.kind === "jinx" ? `-${m.n} Reroll` : m.kind === "buff" ? `+${m.n} ATK` : String(m.n);
  c.font = `900 15px ${FONT}`;
  const w = Math.max(44, c.measureText(label).width + 34);
  // Long labels ("12x2 Pierce") would run off the right edge.
  x = Math.max(w / 2 + 4, Math.min((L.side ? L.split : L.w) - w / 2 - 4, x));
  if (x - w / 2 < name[0] + 4 && Math.abs(y - name[1]) < 25) y = name[1] + 26;
  c.fillStyle = "#fffaf0";
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
    roundRect(c, x - w / 2, y - 15, w, 30, 15);
  c.fill();
  c.stroke();
  const ix = x - w / 2 + 15;
  c.fillStyle = INTENT_COLOR[m.kind];
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  if (isHit(m.kind)) {
    c.save();
    c.translate(ix, y);
    c.rotate(-0.8);
    c.fillRect(-2, -9, 4, 13);
    c.fillStyle = INK;
    c.fillRect(-5, 3, 10, 2.5);
    c.restore();
  } else if (m.kind === "guard") shieldIcon(c, ix, y, 16, INTENT_COLOR.guard);
  else if (m.kind === "heal") heart(c, ix, y, 16, INTENT_COLOR.heal);
  else {
    c.beginPath();
    c.arc(ix, y, 7, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  text(c, label, ix + 12, y + 0.5, 15, INK, "left", 900);
}

/** Status effects drawn on the enemy itself, in its local frame (feet at 0). */
function auras(c: CanvasRenderingContext2D, r: Run, R: number): void {
  const foe = r.fight!.foe;
  const top = foeTop(foe.shape);
  if (foe.guard > 0) {
    const wob = Math.sin(A.t * 3) * R * 0.03;
    c.save();
    c.beginPath();
    c.ellipse(0, -R * top * 0.5, R * 1.25 + wob, R * top * 0.62 - wob, 0, 0, Math.PI * 2);
    c.fillStyle = "rgba(110,180,255,0.14)";
    c.fill();
    c.strokeStyle = `rgba(160,210,255,${0.55 + Math.sin(A.t * 4) * 0.2})`;
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.ellipse(-R * 0.45, -R * top * 0.82, R * 0.28, R * 0.1, -0.5, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,0.35)";
    c.fill();
    c.restore();
  }
  if (foe.burn > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * R * 0.55;
      const hgt = R * (0.45 + 0.15 * Math.sin(A.t * 9 + i * 2));
      c.fillStyle = i === 1 ? "rgba(255,200,90,0.75)" : "rgba(255,120,50,0.6)";
      c.beginPath();
      c.moveTo(x - R * 0.16, 0);
      c.quadraticCurveTo(x - R * 0.2, -hgt * 0.6, x + Math.sin(A.t * 7 + i) * R * 0.08, -hgt);
      c.quadraticCurveTo(x + R * 0.2, -hgt * 0.6, x + R * 0.16, 0);
      c.fill();
    }
    c.restore();
  }
  if (foe.chill) {
    c.save();
    c.fillStyle = "rgba(170,230,255,0.75)";
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * R * 0.45;
      const h = R * (0.3 + (i % 2) * 0.18);
      c.beginPath();
      c.moveTo(x - R * 0.1, 0);
      c.lineTo(x, -h);
      c.lineTo(x + R * 0.1, 0);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.restore();
  }
}

function foeBlock(c: CanvasRenderingContext2D, r: Run): void {
  const f = r.fight!;
  const foe = f.foe;
  // A foe taller than the layout's allowance (crowns, raised blades) draws smaller,
  // so its name, and a boss's rule line above that, stay clear of it.
  const headroom = L.foeY - L.sceneTop - (foe.rule ? 50 : 32);
  const R = Math.min(L.foeR, headroom / (foeReach(foe.shape) + 0.15));
  const [sx, sy] = fx.offset();
  const reach = Math.max(0, L.foeX - L.heroX - R - L.heroR * 0.6);
  c.save();
  // The enemy's attack is a dash at the hero; a hit knocks it back.
  const lunge = A.lunge > 0 ? Math.sin((A.lunge / 0.3) * Math.PI) * reach * 0.55 : 0;
  const kick = A.hit > 0 ? (A.hit / 0.35) * R * 0.25 : 0;
  c.translate(L.foeX + sx - lunge + kick, L.foeY + sy);
  foeShadow(c, R);
  const fade = A.die > 0 ? 1 - A.die : 1;
  c.globalAlpha = Math.max(0, fade);
  if (foe.elite || foe.rule) {
    // Elites and bosses glow with a slow pulse.
    const g = glowSprite(foe.rule ? "#ff7a5a" : "#ffd75a");
    const gs = R * (3.4 + Math.sin(A.t * 2.2) * 0.2);
    c.save();
    c.globalAlpha *= 0.45;
    c.globalCompositeOperation = "lighter";
    c.drawImage(g, -gs / 2, -R * foeTop(foe.shape) * 0.55 - gs / 2, gs, gs);
    c.restore();
  }
  const hurt = A.hit > 0 ? Math.min(1, A.hit / 0.35) : 0;
  const squash = 1 + Math.sin(hurt * Math.PI) * 0.06;
  c.scale(squash, 1 / squash);
  if (A.die > 0) c.translate(0, A.die * R * 0.4);
  const atk = A.swing > 0 ? Math.max(0, Math.min(1, 1 - A.swing / 0.3)) : 0;
  const flash = A.hit > 0.22 ? Math.min(1, (A.hit - 0.22) / 0.1) : 0;
  const col = foe.chill ? shade(foe.color.length === 7 ? foe.color : "#888888", 0.25) : foe.color;
  drawFoe(c, foe.shape, col, R, A.t, A.blink > 0 ? 1 : 0, atk, hurt, flash);
  const fhp = shown(foe.hp, A.foeShow, foe.max);
  if (fhp > 0) auras(c, r, R);
  c.restore();
  c.globalAlpha = 1;
  const top = L.foeY - R * (foeReach(foe.shape) + 0.15);
  // Name, HP and the statuses.
  const nameY = Math.max(L.sceneTop + (foe.rule ? 31 : 14), top - 16);
  otext(c, foe.name, L.foeX, nameY, 15, foe.rule ? "#ffd2a8" : foe.elite ? "#ffe48a" : "#fff6dc");
  const bw = Math.min(L.side ? L.split * 0.5 : L.w * 0.48, 210);
  const bx = Math.max(6, Math.min((L.side ? L.split : L.w) - bw - 6, L.foeX - bw / 2));
  const by = L.foeY + 12;
  bar(c, bx, by, bw, 16, fhp / foe.max, "#ef5b6b");
  if (foe.guard > 0) {
    c.fillStyle = "rgba(90,168,230,0.75)";
    roundRect(c, bx, by, bw * Math.min(1, foe.guard / foe.max), 16, 8);
    c.fill();
  }
  hpText(c, `${fhp}/${foe.max}`, bx + bw / 2, by + 8.5);
  const chips: [string, string][] = [];
  if (foe.guard > 0) chips.push([`Shield ${foe.guard}`, "#5aa8e6"]);
  if (foe.armor > 0) chips.push([`Armor ${foe.armor}`, "#9aa4b8"]);
  if (foe.str > 0) chips.push([`ATK +${foe.str}`, "#f0a24b"]);
  if (foe.burn > 0) chips.push([`Burn ${foe.burn}`, "#f07a3c"]);
  if (foe.chill) chips.push(["Frozen", "#9fe3f0"]);
  const trait = affixById(foe.affix);
  if (trait) chips.unshift([trait.name, trait.color]);
  if (foe.loot) chips.push([`Loot ${foe.loot}`, "#f4c542"]);
  c.font = `800 11px ${FONT}`;
  const widths = chips.map(([s]) => c.measureText(s).width + 12);
  // A long row shrinks to fit the pane rather than run under the controls.
  const room = (L.side ? L.split : L.w) - 12;
  const total0 = widths.reduce((a, w) => a + w + 4, -4);
  const k = total0 > room ? room / total0 : 1;
  const total = total0 * k;
  let cx = Math.max(6, Math.min((L.side ? L.split : L.w) - total - 6, bx + bw / 2 - total / 2));
  chips.forEach(([s, col], i) => {
    const w = widths[i]! * k;
    c.fillStyle = col;
    roundRect(c, cx, by + 21, w, 17, 8);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.stroke();
    text(c, s, cx + w / 2, by + 30, 11 * k, INK, "center");
    cx += w + 4 * k;
  });
  if (r.phase === "fight" && foe.hp > 0) {
    const m = intentOf(r);
    if (m) {
      c.font = `900 15px ${FONT}`;
      const nameR = L.foeX + c.measureText(foe.name).width / 2;
      intentBubble(c, m, Math.min((L.side ? L.split : L.w) - 50, L.foeX + R * 1.2), Math.max(L.sceneTop + 22, top + 4), [nameR, nameY]);
    }
  }
  if (foe.rule) {
    const rule = { chain: "Chains", mirror: "Mirror", hollow: "Hollow", thorny: "Thorns", fog: "Fog", tithe: "Tithe" }[foe.rule] ?? foe.rule;
    otext(c, `Boss passive: ${rule}`, L.foeX, nameY - 17, 11, "#ffb8a0", 800);
  }
}

function heroBlock(c: CanvasRenderingContext2D, r: Run): void {
  const R = L.heroR;
  const [sx, sy] = fx.offset();
  const reach = Math.max(0, L.foeX - L.heroX - L.foeR - R * 0.6);
  const swing = A.heroAtk > 0 ? 1 - A.heroAtk / HERO_SWING : 0;
  // Dash in, strike, step back.
  const dash = swing > 0 ? Math.sin(Math.min(1, swing * 1.25) * Math.PI) * reach * 0.6 : 0;
  const recoil = A.hurt > 0 ? (A.hurt / 0.35) * R * 0.3 : 0;
  c.save();
  c.translate(L.heroX + sx * 0.5 + dash - recoil, L.foeY + sy * 0.5);
  c.fillStyle = "rgba(0,0,0,0.28)";
  c.beginPath();
  c.ellipse(0, 2, R * 0.6, R * 0.14, 0, 0, Math.PI * 2);
  c.fill();
  if (r.armor > 0) {
    // Armor shows as a faint blue ward around the hero.
    c.strokeStyle = `rgba(140,200,255,${0.35 + Math.sin(A.t * 3) * 0.12})`;
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(0, -R * 1.15, R * 0.95, R * 1.3, 0, 0, Math.PI * 2);
    c.stroke();
  }
  // The collapse slides the legs out about 1.2 radii behind the hero.
  if (A.heroDie > 0) c.translate(Math.max(0, R * 1.2 - L.heroX) * A.heroDie, 0);
  drawHero(c, r.kit, R, A.t, { atk: A.heroAtk / HERO_SWING, hurt: A.hurt / 0.35, die: A.heroDie, blink: A.blink > 0 });
  c.restore();
  if (r.burn > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = glowSprite("#ff8a3a");
    const s = R * (1.4 + Math.sin(A.t * 8) * 0.15);
    c.globalAlpha = 0.6;
    c.drawImage(g, L.heroX - s / 2, L.foeY - R * 0.4 - s / 2, s, s);
    c.restore();
  }
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function drawFace(c: CanvasRenderingContext2D, x: number, y: number, s: number, n: number, mod: string | undefined, glow = false, shadow = true): void {
  const info = mod ? modInfo(mod as never) : null;
  const base = info ? info.color : CREAM;
  const rad = s * 0.2;
  if (glow) {
    // Scoring dice sit in a soft gold glow that breathes.
    const g = glowSprite("#ffd75a");
    const gs = s * (1.9 + Math.sin(A.t * 5 + x * 0.05) * 0.12);
    c.save();
    c.globalAlpha = 0.75;
    c.globalCompositeOperation = "lighter";
    c.drawImage(g, x + s / 2 - gs / 2, y + s / 2 - gs / 2, gs, gs);
    c.restore();
  }
  if (shadow) {
    c.fillStyle = "rgba(0,0,0,0.35)";
    roundRect(c, x + 2, y + 5, s, s, rad);
    c.fill();
  }
  // A darker rim, then a raised face plate lit from the top left.
  c.fillStyle = base.length === 7 ? shade(base, -0.28) : base;
  c.strokeStyle = glow ? "#ffd75a" : INK;
  c.lineWidth = glow ? 3.5 : 2.5;
  roundRect(c, x, y, s, s, rad);
  c.fill();
  c.stroke();
  const i = s * 0.07;
  c.fillStyle = softFill(c, base, y + i, y + s - i * 1.6);
  roundRect(c, x + i, y + i * 0.7, s - i * 2, s - i * 2.2, rad * 0.75);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.4)";
  roundRect(c, x + s * 0.16, y + s * 0.1, s * 0.5, s * 0.08, s * 0.04);
  c.fill();
  const ink = info ? info.ink : INK;
  if (mod === "wild") {
    text(c, "?", x + s / 2, y + s / 2 + 1, s * 0.55, ink, "center", 900);
    text(c, String(n), x + s * 0.8, y + s * 0.78, s * 0.2, ink, "center", 900);
    return;
  }
  const d = s * 0.24;
  const pr = s * 0.085;
  const cy = y + s / 2 - s * 0.03;
  for (const [px, py] of PIPS[n] ?? []) {
    const ox = x + s / 2 + px * d;
    const oy = cy + py * d;
    c.fillStyle = ink;
    c.beginPath();
    c.arc(ox, oy, pr, 0, Math.PI * 2);
    c.fill();
    // Pips are drilled in: a lit lower edge.
    c.fillStyle = "rgba(255,255,255,0.3)";
    c.beginPath();
    c.arc(ox + pr * 0.25, oy + pr * 0.35, pr * 0.45, 0, Math.PI * 2);
    c.fill();
  }
}

/** Small padlock over a locked die. */
function lock(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  c.arc(x, y - s * 0.18, s * 0.26, Math.PI, 0);
  c.stroke();
  c.strokeStyle = "#ffd75a";
  c.lineWidth = 1.2;
  c.stroke();
  c.fillStyle = "#ffd75a";
  roundRect(c, x - s * 0.38, y - s * 0.2, s * 0.76, s * 0.6, s * 0.12);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = INK;
  c.fillRect(x - s * 0.05, y - s * 0.02, s * 0.1, s * 0.22);
}

/** A four-point twinkle. */
function twinkle(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = "#fffbe0";
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.fill();
}

// The hand search is costly with many Wild faces, so it is reused until the dice change.
let scoreKey = "";
let scoreVal: ReturnType<typeof bestScore> = null;
function score(r: Run): ReturnType<typeof bestScore> {
  const f = r.fight;
  if (!f) return null;
  const key = `${f.faces.join()}|${f.held.join()}|${f.rerolls}|${f.strikes}|${f.keen}|${f.foe.chill}|${f.foe.rule}|${r.hp}|${r.charms.join()}|${r.dice.length}|${f.foe.name}|${r.floors}`;
  if (key !== scoreKey) {
    scoreKey = key;
    scoreVal = bestScore(r);
  }
  return scoreVal;
}

function previewLine(c: CanvasRenderingContext2D, r: Run): void {
  // Tiny windows: the Attack button still shows the damage, so drop the line rather than overlap.
  if (L.side ? L.previewY - 13 < L.hud + 2 : L.previewY - 13 < L.foeY + 50) return;
  const s = score(r);
  if (!s || rolling()) return;
  const h = handById(s.hand);
  const lv = r.tomes[s.hand] ?? 0;
  const y = L.previewY;
  const pop = A.reveal > 0 && !calm() ? 1 + Math.sin((A.reveal / 0.35) * Math.PI) * 0.22 : 1;
  otext(c, `${h.name}${lv ? ` Lv${lv + 1}` : ""}`, L.cx, y, 22 * pop, "#fff6dc");
  const pct = Math.round((s.forced ? 1 : s.crit) * 100);
  const x = s.x !== 1 ? ` × ${s.x.toFixed(2)}` : "";
  const line = `${s.base} Base × ${+s.mult.toFixed(1)}${x} = ${s.dmg} DMG`;
  // Late-run numbers get long: shrink the line to fit the tray, down to 9 px.
  c.font = `800 13px ${FONT}`;
  const full = c.measureText(line + ` · Crit ${pct}%`).width;
  const avail = (L.side ? L.w - L.split : L.w) - 20;
  const fs = Math.max(9, Math.min(13, (13 * avail) / full));
  c.font = `800 ${fs}px ${FONT}`;
  const lw = c.measureText(line).width;
  const cw = c.measureText(` · Crit ${pct}%`).width;
  const x0 = L.cx - (lw + cw) / 2;
  text(c, line, x0, y + 24, fs, "#cfe6d8", "left", 800);
  text(c, ` · Crit ${pct}%`, x0 + lw, y + 24, fs, pct >= 50 ? "#ffd75a" : "#f0c890", "left", 900);
  drawBoosts(c, s.boosts, L.cx, y + 44, avail, FONT, L.specials ? null : { y: y + 24, w: lw + cw, h: fs + 10 });
}

function trayAndButtons(c: CanvasRenderingContext2D, r: Run): void {
  const f = r.fight!;
  const n = r.dice.length;
  const s = A.frozen ? null : score(r);
  const scoring = new Set(s?.dice ?? []);
  if (s) scoringNow = s.dice.slice();
  const rollingNow = rolling();
  for (let i = 0; i < n; i++) {
    let [x, y, size] = dieRect(i, n);
    const rolling = !A.frozen && (A.roll[i] ?? 0) > 0;
    const held = A.frozen ? A.frozen.held[i] : f.held[i];
    if (held) y -= 10;
    const faceIdx = (A.frozen ? A.frozen.faces[i] : f.faces[i]) ?? 0;
    let sx = 1;
    let sy = 1;
    // While earlier hits land, the dice are off the felt: their new faces stay unseen.
    if (rolling && A.roll[i]! > (A.rollLen[i] ?? 0)) continue;
    if (rolling && calm()) {
      const face = r.dice[i]![faceIdx]!;
      c.save();
      c.globalAlpha = 1 - A.roll[i]! / (A.rollLen[i] || 0.22);
      drawFace(c, x, y, size, face.n, face.mod);
      c.restore();
      continue;
    }
    if (rolling) {
      // A cube thrown onto the felt: arcs that shrink, rolling over its edges.
      const len = A.rollLen[i] || 0.5;
      const seed = A.rollSeed;
      // The whole hand is thrown from one side, so dice move together and never cross.
      const p = 1 - A.roll[i]! / len;
      c.save();
      // The die drops in from above the tray, so let it fade in over the first frames.
      c.globalAlpha = Math.min(1, p / 0.08);
      drawTumble(c, drawFace, x, y, size, r.dice[i]!, faceIdx, {
        p,
        turns: turnsFor(i, seed),
        axis: (i + seed) % 3 === 0 ? -1 : 1,
        drift: handDrift(n),
        // Stay under the enemy's HP bar and status chips (they end 50 px below foeY);
        // the extra fifth of a die covers the swell and tilt at the top of a bounce.
        maxLift: Math.max(0, y - (L.side ? L.hud + 4 : Math.max(L.previewY - 14, L.foeY + 52)) - size * 0.2),
        tight: (i > 0 && !(A.roll[i - 1]! > 0)) || (i < n - 1 && !(A.roll[i + 1]! > 0)),
      }, false);
      c.restore();
      continue;
    }
    if ((A.flash[i] ?? 0) > 0) landFlash(c, x, y, size, A.flash[i]! / 0.4, !rollingNow && scoring.has(i) && r.phase === "fight");
    if ((A.land[i] ?? 0) > 0) {
      const q = Math.sin((A.land[i]! / 0.16) * Math.PI) * 0.12;
      sx = 1 + q;
      sy = 1 - q;
    }
    const face = r.dice[i]![faceIdx]!;
    // Locked dice light up with the hand only once every die has landed.
    const glow = !rollingNow && scoring.has(i) && r.phase === "fight";
    c.save();
    if (sx !== 1) {
      c.translate(x + size / 2, y + size);
      c.scale(sx, sy);
      c.translate(-(x + size / 2), -(y + size));
    }
    drawFace(c, x, y, size, face.n, face.mod, glow);
    c.restore();
    if (glow) {
      const tw = (A.t * 0.9 + i * 0.37) % 1;
      if (tw < 0.3) twinkle(c, x + size * (0.15 + ((i * 0.53) % 0.7)), y + size * 0.15, size * 0.12 * Math.sin((tw / 0.3) * Math.PI));
    }
    if (held && i !== f.chained) lock(c, x + size - 4, y + 2, Math.max(12, size * 0.26));
    const label = i === f.chained ? "CHAINED" : held ? "LOCKED" : "";
    if (label) text(c, label, x + size / 2, L.diceY + size + 12, 10, i === f.chained ? "#ff9a9a" : "#ffd75a", "center", 900);
  }
  const b = btnRects();
  const canRe = f.rerolls > 0 && !f.held.every((x) => x);
  button(c, b.reroll, `Reroll ${f.rerolls}`, canRe ? "#5aa8e6" : "#3a4a5a", canRe ? INK : "#8a9aaa");
  button(c, b.strike, s && !rolling() ? `ATK ${s.dmg}` : "ATK", "#ef5b6b", INK, A.strikeGlow, true);
}

function button(c: CanvasRenderingContext2D, rc: [number, number, number, number], label: string, color: string, ink: string, glow = 0, sword = false): void {
  const [x, y, w, h] = rc;
  const lift = glow * 4;
  c.fillStyle = shade(color.length === 7 ? color : "#888888", -0.45);
  roundRect(c, x, y + 5, w, h, 14);
  c.fill();
  c.fillStyle = softFill(c, color, y - lift, y - lift + h);
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  roundRect(c, x, y - lift, w, h, 14);
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.25)";
  roundRect(c, x + 10, y - lift + 5, w - 20, h * 0.16, h * 0.08);
  c.fill();
  const size = Math.min(22, h * 0.38);
  c.font = `900 ${size}px ${FONT}`;
  const tw = c.measureText(label).width;
  const ix = sword ? size * 0.9 : 0;
  text(c, label, x + w / 2 + ix / 2, y + h / 2 - lift + 1, size, ink, "center", 900);
  if (sword) {
    // A small crossed blade before the label.
    c.save();
    c.translate(x + w / 2 - tw / 2 - ix / 2 + 2, y + h / 2 - lift + 1);
    c.rotate(-0.78);
    c.fillStyle = "#fff6dc";
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-2.5, 4);
    c.lineTo(2.5, 4);
    c.lineTo(2.5, -size * 0.45);
    c.lineTo(0, -size * 0.6);
    c.lineTo(-2.5, -size * 0.45);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = INK;
    c.fillRect(-size * 0.22, 4, size * 0.44, 3);
    c.fillRect(-1.5, 7, 3, size * 0.2);
    c.restore();
  }
}

function area(): Area {
  return { w: L.w, h: L.h, dpr: L.dpr, top: L.sceneTop, ground: L.foeY, bottom: L.side ? L.h : L.foeY + 20, split: L.split, hud: L.hud };
}

export function draw(c: CanvasRenderingContext2D, r: Run | null): void {
  c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
  if (!r) {
    c.fillStyle = "#2a2236";
    c.fillRect(0, 0, L.w, L.h);
    return;
  }
  const act = r.act % 3;
  const ar = area();
  c.drawImage(backdrop(ar, act), 0, 0, L.w, L.h);
  if (!calm()) ambient(c, ar, act, A.t);
  // The fighters stay on screen while a lethal hit plays out.
  const onStage = !!r.fight && (r.phase === "fight" || r.phase === "dead" || A.die > 0 || A.stage);
  if (onStage) {
    heroBlock(c, r);
    foeBlock(c, r);
  }
  if (r.phase === "doors" && !onStage) drawMap(c, r);
  drawWorldVfx(c, L.w, L.h);
  hud(c, r);
  // The tray stays up (frozen) through a finishing swing so the orbs fly from real dice.
  if (onStage && (r.phase === "fight" || A.frozen)) {
    if (!A.frozen) previewLine(c, r);
    trayAndButtons(c, r);
  }
  // Above the tray: the card takes taps first, so it must also be what shows.
  if (card.kind) drawCard(c, r, card.kind === "potion" ? potionRect(card.i) : charmRect(card.i, r.charms.length), L.w, L.pad);
  if (A.hurt > 0) {
    c.fillStyle = `rgba(220,40,60,${(A.hurt / 0.35) * 0.18})`;
    c.fillRect(0, 0, L.w, L.h);
  }
  drawFlight(c);
  fx.draw(c, FONT);
  drawBanners(c, sceneCx(), FONT);
}
