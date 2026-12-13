/**
 * Act bounties (rules 3): each act deals one goal, such as a big hit or a
 * battle won without rerolling. Meeting it pays gold and max HP at once.
 * Split from logic.ts, which calls in here at a strike and at a win.
 */
import { ACTS, BOUNTIES, HANDS, type HandId, type Room } from "./content";
import { gen, has, loopOf, withRng, type Ev, type Fight, type Run } from "./logic";

export interface BountyState {
  id: string;
  /** Target: the DMG for Heavy Blow, the battles for Untouchable, else 1. */
  n: number;
  /** Progress toward n. */
  got: number;
  done: boolean;
}

/** One-attack DMG a Heavy Blow asks for, per act of a loop. */
const BIG = [40, 120, 260];
const FULL_RANK = HANDS.findIndex((h) => h.id === "full");

/** Deals this act's bounty; never the same goal twice in a row. Older rules get none. */
export function dealBounty(r: Run): void {
  if (gen(r) < 3) {
    delete r.bounty;
    return;
  }
  const last = r.bounty?.id;
  const id = withRng(r, (g) => g.pick(BOUNTIES.filter((b) => b.id !== last)).id);
  const n = id === "big" ? Math.round(BIG[r.act % ACTS]! * Math.pow(1.75, loopOf(r))) : id === "clean" ? 2 : 1;
  r.bounty = { id, n, got: 0, done: false };
}

/** Gold a met bounty pays now. */
export const bountyGold = (r: Run): number => Math.round((30 + 15 * (r.act % ACTS)) * (1 + loopOf(r)) * (has(r, "ledger") ? 2 : 1));
/** Max HP a met bounty adds (and heals). */
export const bountyHp = (r: Run): number => (has(r, "ledger") ? 7 : 4);

function pay(r: Run, ev: Ev[]): void {
  const b = r.bounty!;
  b.done = true;
  b.got = b.n;
  const gold = bountyGold(r);
  const hp = bountyHp(r);
  r.gold += gold;
  r.max += hp;
  r.hp += hp;
  r.score += 150 * ((r.act % ACTS) + 1);
  r.bounties = (r.bounties ?? 0) + 1;
  ev.push({ t: "bounty", gold, hp });
}

/** After an attack lands: Heavy Blow and High Roller. */
export function bountyStrike(r: Run, hand: HandId, dealt: number, ev: Ev[]): void {
  const b = r.bounty;
  if (!b || b.done) return;
  if (b.id === "big") {
    b.got = Math.max(b.got, dealt);
    if (dealt >= b.n) pay(r, ev);
  } else if (b.id === "full" && HANDS.findIndex((h) => h.id === hand) >= FULL_RANK) pay(r, ev);
}

/** After a won battle: Steady Hand, Swift End, Untouchable and Big Game. */
export function bountyWin(r: Run, f: Fight, room: Room, ev: Ev[]): void {
  const b = r.bounty;
  if (!b || b.done) return;
  if (b.id === "still" && !f.rolled) pay(r, ev);
  else if (b.id === "quick" && f.strikes <= 2) pay(r, ev);
  else if (b.id === "elite" && room === "elite") pay(r, ev);
  else if (b.id === "clean" && f.hurt === 0 && ++b.got >= b.n) pay(r, ev);
}

/** "Heavy Blow: Deal 120 DMG in one attack. (best 80)" for the map and the panels. */
/** The bounty's name alone, for places too small for the whole line. */
export function bountyTag(r: Run): string | null {
  const b = r.bounty;
  const def = b && BOUNTIES.find((x) => x.id === b.id);
  return b && def ? `${b.done ? "Bounty met" : "Bounty"}: ${def.name}.` : null;
}

export function bountyLine(r: Run): string | null {
  const b = r.bounty;
  const def = b && BOUNTIES.find((x) => x.id === b.id);
  if (!b || !def) return null;
  const goal = def.text.replace("{n}", String(b.n));
  if (b.done) return `Bounty met: ${def.name}. ${goal}`;
  const prog = b.id === "big" && b.got > 0 ? ` Best so far ${b.got}.` : b.id === "clean" && b.got > 0 ? ` ${b.got}/${b.n} so far.` : "";
  return `Bounty: ${def.name}. ${goal} Pays ${bountyGold(r)} gold and +${bountyHp(r)} max HP.${prog}`;
}
