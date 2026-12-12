import { Rand, hashString } from "../core/rng";
import {
  LOCK_R,
  MAX_LV,
  diffMods,
  shipDef,
  type EnemyKind,
  type ModId,
  type ModuleId,
  type ShipId,
  type WeaponId,
} from "./content";
import { perkLv, type Perk, type TalentId } from "./academy";
import { riftDef, type RiftId } from "./rifts";
import { contractFor, newTally, type Contract, type DealState, type Tally } from "./contracts";

/**
 * The state of one sector of flight. The ship sits at z = 0 and looks down +z;
 * enemies hover ahead at positive z and the world rushes back toward the ship.
 * x and y are the flight plane, inside the field of XL by YL.
 */

export interface Stats {
  maxHp: number;
  armor: number;
  shieldMax: number;
  crit: number;
  critDmg: number;
  dmg: number;
  /** Cooldown factor; lower fires faster. */
  cd: number;
  area: number;
  speed: number;
  magnet: number;
  graze: number;
  scrapMul: number;
  /** Score factor from the rift route. */
  scoreMul: number;
  /** Enemy bullet speed factor. */
  shotMul: number;
  /** Factor on DMG the ship takes. */
  dmgIn: number;
  /** Overdrive charge factor. */
  odMul: number;
  /** Lock-on reach across the flight plane; homing weapons only pick targets inside it. */
  lock: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  hp: number;
  max: number;
  r: number;
  elite: boolean;
  /** Seconds alive. */
  t: number;
  phase: "in" | "hold" | "out";
  /** Hover anchor and the z it holds at. */
  hx: number;
  hy: number;
  hz: number;
  /** Sideways swing of its hover path. */
  ax: number;
  ay: number;
  /** Seconds it hovers before it leaves. */
  stay: number;
  seed: number;
  fire: number;
  fire2: number;
  /** Laser charge left, while a lancer aims. */
  charge: number;
  flash: number;
  stun: number;
  /** Next time the aegis orbs may cut it. */
  orbT: number;
  /** Darts: x and y velocity across the field. */
  vx: number;
  vy: number;
  /** Already fired its one shot (darts). */
  shot: boolean;
  /** Spawned by a boss; gives no scrap. */
  minion: boolean;
  /** Left alive on its own: counted as escaped once it is off the field. */
  fled?: boolean;
  /** Has already rammed the ship once. */
  rammed?: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  dmg: number;
}

export type ShotKind = "pulse" | "drone" | "missile" | "flak" | "reflect";

export interface Shot {
  k: ShotKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  dmg: number;
  r: number;
  pierce: number;
  life: number;
  /** Target enemy id for missiles and flak; -1 for none, -2 for the boss. */
  tgt: number;
  /** With tgt -2: the boss part index to home on, -1 for the core. */
  part: number;
  /** Flak bursts at this z. */
  bz: number;
  bounce: number;
  hit: number[];
}

export type ObstacleKind = "pillar" | "beam" | "gate" | "ring";

export interface Obstacle {
  k: ObstacleKind;
  x: number;
  y: number;
  z: number;
  r: number;
  done: boolean;
}

export type PickupKind = "scrap" | "repair" | "cell";

export interface Pickup {
  k: PickupKind;
  x: number;
  y: number;
  z: number;
  v: number;
}

export interface Laser {
  x: number;
  y: number;
  /** Seconds of warning left, then seconds of beam left. */
  warn: number;
  life: number;
  dmg: number;
  r: number;
  hit: boolean;
  /** Enemy that fires it, so it follows the lancer; -1 for the boss. */
  src: number;
}

export interface BossPart {
  id: string;
  /** Offset from the core, and the world position this step. */
  ox: number;
  oy: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  max: number;
  flash: number;
}

export interface Boss {
  def: number;
  x: number;
  y: number;
  z: number;
  hp: number;
  max: number;
  r: number;
  parts: BossPart[];
  t: number;
  phase: number;
  timers: number[];
  spin: number;
  flash: number;
}

/** Events for the renderer and the sound: the simulation never draws or plays anything itself. */
export type Fx =
  | { k: "hit"; x: number; y: number; z: number; n: number; crit: boolean }
  | { k: "boom"; x: number; y: number; z: number; r: number; c: number }
  | { k: "kill"; x: number; y: number; z: number; elite: boolean; kind: EnemyKind }
  | { k: "graze"; x: number; y: number }
  | { k: "hurt"; n: number; shield: boolean }
  | { k: "pick"; p: PickupKind; v: number }
  | { k: "beam"; x: number; y: number; w: number; evo: boolean }
  | { k: "arc"; pts: number[] }
  | { k: "ring" }
  | { k: "od" }
  | { k: "revive" }
  | { k: "repair" }
  | { k: "boss"; name: string }
  | { k: "bossDown" }
  | { k: "part"; x: number; y: number; z: number }
  | { k: "fire"; w: string }
  | { k: "deal"; ok: boolean; paid?: string };

export type Phase = "fly" | "clear" | "gate" | "done" | "dead";

export interface Spawn {
  at: number;
  kind: EnemyKind | ObstacleKind;
  x: number;
  y: number;
  /** Dart path: sideways speed, or a ring/gate size. */
  a: number;
  b: number;
  elite: boolean;
}

export interface Input {
  /** Keyboard direction, each -1..1. */
  dx: number;
  dy: number;
  /** Drag target in field units, or NaN when no finger is down. */
  tx: number;
  ty: number;
  /** Overdrive asked for this step. */
  od: boolean;
}

export interface RunStats {
  kills: number;
  grazes: number;
  elites: number;
  bosses: number;
  bestCombo: number;
  /** Seconds flown in the whole run. */
  time: number;
  /** Sectors cleared without a hit, for a feat. */
  clean: number;
  evolved: number;
}

export interface World {
  mode: string;
  seed: number;
  sector: number;
  diff: number;
  ship: ShipId;
  /** Seconds into this sector. */
  t: number;
  phase: Phase;
  gateT: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  shield: number;
  /** Seconds since the last hit, for the shield. */
  calm: number;
  inv: number;
  weapons: Partial<Record<WeaponId, number>>;
  evo: WeaponId[];
  modules: Partial<Record<ModuleId, number>>;
  mods: ModId[];
  cds: { [k: string]: number };
  enemies: Enemy[];
  bullets: Bullet[];
  shots: Shot[];
  obstacles: Obstacle[];
  pickups: Pickup[];
  lasers: Laser[];
  boss: Boss | null;
  bossDue: boolean;
  fx: Fx[];
  score: number;
  scrap: number;
  combo: number;
  comboT: number;
  /** Extra upgrade picks earned this sector (elite cores). */
  cores: number;
  /** Took a hit this sector. */
  hurt: boolean;
  od: number;
  odT: number;
  rng: Rand;
  wave: Rand;
  /** Enemy hover paths and fire timers, apart from the wave rolls. */
  foeRng: Rand;
  nextWave: number;
  queue: Spawn[];
  nid: number;
  st: Stats;
  input: Input;
  run: RunStats;
  /** Second Wind used. */
  revived: boolean;
  /** Academy ranks this run started with. */
  perk: Perk;
  /** The route this sector is flown on, or null. */
  rift: RiftId | null;
  /** Emergency Repair used this run. */
  emsUsed: boolean;
  /** Hunters sent so far this sector. */
  hunted: number;
  /** This sector's contract, what counts toward it, and the last state the HUD was told. */
  deal: Contract;
  tally: Tally;
  dealSaid: DealState;
  uid?: number;
}

/** A gunship still warping in: shielded, and not yet in its firing spot. */
/** The sector tally and elite cores stop counting once the gate opens and the contract has settled. */
export const tallying = (w: World): boolean => w.phase === "fly" || w.phase === "clear";

export function warping(e: Enemy): boolean {
  return e.phase === "in" && e.kind !== "dart" && e.kind !== "mine" && e.kind !== "rock";
}

export function lvW(w: World, id: WeaponId): number {
  return w.weapons[id] ?? 0;
}

export function lvM(w: World, id: ModuleId): number {
  return w.modules[id] ?? 0;
}

export function hasMod(w: World, id: ModId): boolean {
  return w.mods.includes(id);
}

export function evolved(w: World, id: WeaponId): boolean {
  return w.evo.includes(id);
}

/** Stats from the build, the Academy ranks and the route, so the hangar can use it on a Carry too. */
export function calcStats(w: Pick<World, "ship" | "diff" | "modules" | "mods"> & { perk?: Perk; rift?: RiftId | null }): Stats {
  const sh = shipDef(w.ship);
  const p = (id: TalentId) => perkLv(w.perk, id);
  const rf = riftDef(w.rift);
  const dm = diffMods(w.diff);
  const lvM = (id: ModuleId) => w.modules[id] ?? 0;
  const hasMod = (id: ModId) => w.mods.includes(id);
  const glass = hasMod("glass");
  return {
    maxHp: Math.round((sh.hp + 10 * lvM("plating") + 8 * p("hull")) * dm.maxHp * (glass ? 0.7 : 1)),
    armor: sh.armor + lvM("plating") + p("armor"),
    shieldMax: sh.shield + 10 * lvM("barrier"),
    crit: sh.crit + 0.05 * lvM("lens") + (hasMod("lucky") ? 0.08 : 0) + 0.02 * p("crit"),
    critDmg: sh.critDmg + 0.15 * lvM("lens"),
    dmg: (1 + 0.12 * lvM("reactor") + 0.04 * p("dmg")) * (glass ? 1.4 : 1) * rf.dmgOut,
    cd: Math.pow(0.92, lvM("capacitor")),
    area: 1 + 0.12 * lvM("payload"),
    speed: 9.5 * sh.speed * (1 + 0.1 * lvM("thrusters")),
    magnet: 1.4 * (1 + 0.35 * lvM("magnet")),
    graze: 0.85 * (1 + 0.15 * lvM("thrusters")),
    scrapMul: (1 + 0.08 * lvM("magnet") + 0.1 * p("salvage")) * (hasMod("salvager") ? 1.4 : 1) * rf.scrap,
    scoreMul: rf.score,
    shotMul: rf.shot,
    dmgIn: rf.dmgIn,
    odMul: rf.od,
    lock: LOCK_R * (1 + 0.1 * lvM("lens")),
  };
}

/** Recomputes stats after the build changes, keeping HP and shield inside the new caps. */
export function refresh(w: World): void {
  w.st = calcStats(w);
  w.hp = Math.min(w.hp, w.st.maxHp);
  w.shield = Math.min(w.shield, w.st.shieldMax);
}

/** The carried part of a run: what the hangar keeps between sectors and what a save holds. */
export interface Carry {
  mode: string;
  seed: number;
  sector: number;
  diff: number;
  ship: ShipId;
  hp: number;
  weapons: Partial<Record<WeaponId, number>>;
  evo: WeaponId[];
  modules: Partial<Record<ModuleId, number>>;
  mods: ModId[];
  score: number;
  scrap: number;
  od: number;
  revived: boolean;
  run: RunStats;
  rng: number;
  /** Academy ranks; old saves have none. */
  perk?: Perk;
  /** Route of the sector being flown (or just flown, in the hangar); old saves have none. */
  rift?: RiftId | null;
  emsUsed?: boolean;
  /** Random id of this attempt, so its Flux is paid once. Old saves have none. */
  uid?: number;
}

export function newCarry(mode: string, seed: number, ship: ShipId, diff: number): Carry {
  const sh = shipDef(ship);
  const weapons: Partial<Record<WeaponId, number>> = {};
  for (const id of sh.weapons) weapons[id] = 1;
  return {
    mode,
    seed,
    sector: 1,
    diff,
    ship,
    hp: -1,
    weapons,
    evo: [],
    modules: {},
    mods: [],
    score: 0,
    scrap: 0,
    od: 0,
    revived: false,
    run: { kills: 0, grazes: 0, elites: 0, bosses: 0, bestCombo: 0, time: 0, clean: 0, evolved: 0 },
    rng: hashString(`${seed}:combat`),
  };
}

/** Starts the sector held in the carry. Spawns come from the seed and sector, so a daily sector is the same for everyone. */
export function newWorld(c: Carry): World {
  const w: World = {
    mode: c.mode,
    seed: c.seed,
    sector: c.sector,
    diff: c.diff,
    ship: c.ship,
    t: 0,
    phase: "fly",
    gateT: 0,
    x: 0,
    y: -1,
    vx: 0,
    vy: 0,
    hp: 1,
    shield: 0,
    calm: 99,
    inv: 1.2,
    weapons: { ...c.weapons },
    evo: [...c.evo],
    modules: { ...c.modules },
    mods: [...c.mods],
    cds: {},
    enemies: [],
    bullets: [],
    shots: [],
    obstacles: [],
    pickups: [],
    lasers: [],
    boss: null,
    bossDue: false,
    fx: [],
    score: c.score,
    scrap: c.scrap,
    combo: 0,
    comboT: 0,
    cores: 0,
    hurt: false,
    od: c.od,
    odT: 0,
    rng: new Rand(c.rng),
    wave: new Rand(hashString(`${c.seed}:${c.sector}:waves`)),
    foeRng: new Rand(hashString(`${c.seed}:${c.sector}:foes`)),
    nextWave: 1.2,
    queue: [],
    nid: 1,
    st: undefined as unknown as Stats,
    input: { dx: 0, dy: 0, tx: NaN, ty: NaN, od: false },
    run: { ...c.run },
    revived: c.revived,
    perk: { ...c.perk },
    rift: c.rift ?? null,
    emsUsed: c.emsUsed ?? false,
    hunted: 0,
    deal: contractFor(c.seed, c.sector),
    tally: newTally(),
    dealSaid: "on",
    uid: c.uid,
  };
  w.st = calcStats(w);
  w.hp = c.hp < 0 ? w.st.maxHp : Math.min(c.hp, w.st.maxHp);
  w.shield = w.st.shieldMax;
  return w;
}

/** The carry after a sector, for the hangar and the save. */
export function carryOf(w: World): Carry {
  return {
    mode: w.mode,
    seed: w.seed,
    sector: w.sector,
    diff: w.diff,
    ship: w.ship,
    hp: Math.max(1, Math.round(w.hp)),
    weapons: { ...w.weapons },
    evo: [...w.evo],
    modules: { ...w.modules },
    mods: [...w.mods],
    score: Math.round(w.score),
    scrap: w.scrap,
    od: Math.min(100, w.od),
    revived: w.revived,
    run: { ...w.run },
    rng: w.rng.s,
    perk: { ...w.perk },
    rift: w.rift,
    emsUsed: w.emsUsed,
    uid: w.uid,
  };
}

export function maxLevel(n: number): boolean {
  return n >= MAX_LV;
}
