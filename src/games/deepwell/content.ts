/**
 * Deepwell's content tables: heroes, monsters, bosses, items, perks, relics,
 * acts, pressure levels and feats. Pure data, so the rules in logic.ts and the
 * menus in main.ts read from one place.
 */

export type HeroId = "knight" | "rogue" | "mystic" | "berserker";
export type MonKind =
  | "rat"
  | "bat"
  | "slime"
  | "slimelet"
  | "archer"
  | "skeleton"
  | "bomber"
  | "brute"
  | "ghost"
  | "spore"
  | "mage"
  | "wraith"
  | "mimic"
  | "barrel"
  | "ratking"
  | "boneknight"
  | "sporemother"
  | "serpent"
  | "heart";
export type ItemId = "potion" | "bomb" | "blink" | "freeze" | "ward" | "elixir" | "storm";

export interface Hero {
  id: HeroId;
  name: string;
  text: string;
  hp: number;
  atk: number;
  slots: number;
  items: ItemId[];
  ability: string;
  abilityText: string;
  cd: number;
  color: string;
  /** A feat that unlocks this hero; heroes without one are open from the start. */
  unlock?: string;
}

export const HEROES: Hero[] = [
  {
    id: "knight",
    name: "Knight",
    text: "Tank. High HP. Best for new players.",
    hp: 14,
    atk: 2,
    slots: 4,
    items: ["potion", "ward"],
    ability: "Guard",
    abilityText: "Block all damage until your next turn.",
    cd: 6,
    color: "#7fb2e5",
  },
  {
    id: "rogue",
    name: "Rogue",
    text: "Glass cannon. Low HP, attacks from two tiles away.",
    hp: 10,
    atk: 2,
    slots: 4,
    items: ["blink"],
    ability: "Dash",
    abilityText: "Dash two tiles and hit anything in the path for +1 DMG.",
    cd: 5,
    color: "#8fd18b",
  },
  {
    id: "mystic",
    name: "Mystic",
    text: "Caster. Low ATK, stronger items and +1 item slot.",
    hp: 10,
    atk: 1,
    slots: 5,
    items: ["potion", "bomb"],
    ability: "Spark",
    abilityText: "Chain lightning: 2 DMG to the two nearest enemies within three tiles.",
    cd: 5,
    color: "#c9a2f0",
  },
  {
    id: "berserker",
    name: "Berserker",
    text: "Brawler. Hits hard, carries little.",
    hp: 12,
    atk: 3,
    slots: 3,
    items: ["potion"],
    ability: "Whirl",
    abilityText: "Spin the axe: ATK damage to all eight tiles around you.",
    cd: 5,
    color: "#e58f6b",
    unlock: "b1",
  },
];

export interface MonInfo {
  name: string;
  hp: number;
  dmg: number;
  /** First act the monster appears in; 0 means it is never placed on its own. */
  act: number;
  weight: number;
  text: string;
  boss?: boolean;
  /** Not a creature: barrels. Kept out of the bestiary, kills and feats. */
  prop?: boolean;
}

export const MONS: Record<MonKind, MonInfo> = {
  rat: { name: "Rat", hp: 2, dmg: 1, act: 1, weight: 3, text: "Melee. Attacks adjacent tiles." },
  bat: { name: "Bat", hp: 1, dmg: 1, act: 1, weight: 2, text: "Moves randomly. Attacks diagonally too." },
  slime: { name: "Slime", hp: 3, dmg: 1, act: 1, weight: 2, text: "Splits into two Slimelets on death." },
  slimelet: { name: "Slimelet", hp: 1, dmg: 1, act: 0, weight: 0, text: "Small and fast." },
  archer: { name: "Archer", hp: 2, dmg: 2, act: 2, weight: 2, text: "Ranged. Shoots along a row or column." },
  skeleton: { name: "Skeleton", hp: 3, dmg: 2, act: 2, weight: 2, text: "Revives after four turns unless you stand on its bones." },
  bomber: { name: "Bomber", hp: 2, dmg: 3, act: 2, weight: 1.5, text: "Suicide bomber. Explodes next to you after a fuse." },
  brute: { name: "Brute", hp: 6, dmg: 3, act: 3, weight: 1.2, text: "Slow tank. Hits three tiles at once." },
  ghost: { name: "Ghost", hp: 3, dmg: 2, act: 3, weight: 1.5, text: "Moves through walls." },
  spore: { name: "Sporecap", hp: 3, dmg: 2, act: 3, weight: 1.2, text: "Stationary. Fires a cross-shaped AoE every few turns." },
  mage: { name: "Mage", hp: 3, dmg: 2, act: 4, weight: 1.2, text: "Caster. Casts AoE lightning around you." },
  wraith: { name: "Wraith", hp: 4, dmg: 3, act: 4, weight: 1.2, text: "Teleports right next to you." },
  mimic: { name: "Mimic", hp: 6, dmg: 3, act: 0, weight: 0, text: "Looks like a chest until you come close, then bites. Drops a real chest." },
  barrel: { name: "Powder keg", hp: 1, dmg: 3, act: 0, weight: 0, prop: true, text: "Hit it to light the fuse. Next turn it blows up the 3x3 tiles around it, enemies and you alike." },
  ratking: { name: "The Rat King", hp: 20, dmg: 2, act: 0, weight: 0, boss: true, text: "Summons adds and slams all tiles around him." },
  boneknight: { name: "The Bone Knight", hp: 28, dmg: 3, act: 0, weight: 0, boss: true, text: "Charges in a line and spins when you are close, then is stunned for a turn." },
  sporemother: { name: "The Spore Mother", hp: 34, dmg: 2, act: 0, weight: 0, boss: true, text: "Stationary. Fills the room with ring and cross AoE." },
  serpent: { name: "The Tide Serpent", hp: 40, dmg: 3, act: 0, weight: 0, boss: true, text: "Fires waves along whole rows and columns." },
  heart: { name: "The Well Heart", hp: 60, dmg: 3, act: 0, weight: 0, boss: true, text: "Final boss. Uses every attack pattern at once." },
};

export const BOSS_BY_ACT: MonKind[] = ["ratking", "boneknight", "sporemother", "serpent", "heart"];

export interface Act {
  name: string;
  floor: string;
  wall: string;
  wallTop: string;
  accent: string;
}

export const ACTS: Act[] = [
  { name: "Mossy Cellar", floor: "#2c2a24", wall: "#4b4436", wallTop: "#6b6150", accent: "#8fd18b" },
  { name: "Bone Galleries", floor: "#2a2729", wall: "#4d4448", wallTop: "#756a6e", accent: "#e9dcc8" },
  { name: "Fungal Deep", floor: "#24272a", wall: "#3c3f4f", wallTop: "#5c5f78", accent: "#c9a2f0" },
  { name: "Drowned Halls", floor: "#1f2a2f", wall: "#2f4652", wallTop: "#4b6c7a", accent: "#7fd3e5" },
  { name: "The Heart", floor: "#2e1f22", wall: "#55303a", wallTop: "#7c4652", accent: "#ff8a7a" },
  { name: "The Abyss", floor: "#17161d", wall: "#2c2a3a", wallTop: "#46425c", accent: "#f2c35c" },
];

export const FLOORS_PER_ACT = 5;
export const FINAL_FLOOR = 25;

export interface ItemInfo {
  name: string;
  text: string;
  cost: number;
}

export const ITEMS: Record<ItemId, ItemInfo> = {
  potion: { name: "Potion", text: "Restore 5 HP.", cost: 14 },
  bomb: { name: "Firebomb", text: "4 DMG to every adjacent enemy.", cost: 18 },
  blink: { name: "Blink", text: "Teleport to the safest tile on the floor.", cost: 15 },
  freeze: { name: "Frost", text: "Stun all enemies for two turns.", cost: 22 },
  ward: { name: "Ward", text: "Shield: blocks the next two hits.", cost: 16 },
  elixir: { name: "Elixir", text: "+1 Max HP, restore 2 HP.", cost: 26 },
  storm: { name: "Storm", text: "3 DMG to every enemy in your row and column.", cost: 22 },
};

export interface Perk {
  id: string;
  name: string;
  text: string;
  max: number;
}

export const PERKS: Perk[] = [
  { id: "vigor", name: "Vigor", text: "+3 Max HP, restore 3 HP.", max: 6 },
  { id: "might", name: "Might", text: "+1 ATK.", max: 4 },
  { id: "tough", name: "Tough skin", text: "+1 Armor against hits of 2 DMG or more.", max: 2 },
  { id: "thorns", name: "Thorns", text: "Reflect 1 DMG to attackers.", max: 3 },
  { id: "leech", name: "Leech", text: "Lifesteal: +1 HP per kill.", max: 2 },
  { id: "greed", name: "Greed", text: "+50% Gold.", max: 2 },
  { id: "dodge", name: "Nimble", text: "+15% Dodge.", max: 2 },
  { id: "lunge", name: "Lunge", text: "Moving toward an enemy two tiles away hits it for +1 DMG.", max: 1 },
  { id: "cleave", name: "Cleave", text: "Your attacks also hit enemies on both sides.", max: 1 },
  { id: "regen", name: "Regrowth", text: "Regen: +1 HP every 8 turns (every 5 at rank 2).", max: 2 },
  { id: "pockets", name: "Deep pockets", text: "Get a random item on every floor.", max: 1 },
  { id: "berserk", name: "Berserk", text: "+2 ATK at 50% HP or less.", max: 1 },
  { id: "focus", name: "Focus", text: "-1 turn ability cooldown.", max: 2 },
  { id: "scout", name: "Scavenger", text: "Chests drop two items.", max: 1 },
];

export interface Relic {
  id: string;
  name: string;
  text: string;
}

export const RELICS: Relic[] = [
  { id: "glass", name: "Glass Sword", text: "+2 ATK, -3 Max HP." },
  { id: "fang", name: "Vampire Fang", text: "Lifesteal: every third kill restores 2 HP." },
  { id: "boots", name: "Spiked Boots", text: "Spike immunity (half in the Abyss). Spikes deal 2 DMG to enemies." },
  { id: "phoenix", name: "Phoenix Feather", text: "Revive once with 50% HP." },
  { id: "hourglass", name: "Hourglass", text: "-2 turns ability cooldown." },
  { id: "seal", name: "Merchant's Seal", text: "-25% shop prices." },
  { id: "heartstone", name: "Heart Stone", text: "+5 Max HP." },
  { id: "echo", name: "Echo Charm", text: "33% chance to not consume an item." },
  { id: "mirror", name: "Mirror Shield", text: "Blocks the first hit on every floor." },
  { id: "compass", name: "Stair Compass", text: "Restore 3 HP on every new floor." },
  { id: "chain", name: "Chain Flail", text: "Your attacks also hit the enemy behind." },
  { id: "crown", name: "Thorn Crown", text: "+2 reflect DMG to attackers." },
  { id: "lantern", name: "Hunter's Lantern", text: "+2 DMG against elites and bosses." },
  { id: "satchel", name: "Satchel", text: "+1 item slot." },
  { id: "idol", name: "Golden Idol", text: "2x Gold, but -33% healing." },
  { id: "keg", name: "Powder Horn", text: "Barrel blasts and Firebombs deal +2 DMG. Barrel blasts do not hurt you." },
  { id: "rod", name: "Dowsing Rod", text: "A healing fountain on every floor; fountains heal 2 more." },
];

/** Floor omens: some floors from floor 3 on carry a twist, named when you arrive. */
export type OmenId = "vault" | "swarm" | "den" | "cursed" | "powder";

export const OMENS: Record<OmenId, { name: string; text: string }> = {
  vault: { name: "Treasure vault", text: "Extra gold and a second chest." },
  swarm: { name: "Swarm", text: "Three more enemies. Every enemy that starts here drops gold." },
  den: { name: "Elite den", text: "Two extra elites guard a chest." },
  cursed: { name: "Cursed ground", text: "More spikes, but gold here is doubled." },
  powder: { name: "Powder store", text: "Kegs everywhere. Light them near enemies." },
};

/** Each level of pressure keeps the ones before it. */
export const PRESSURE: string[] = [
  "Enemies +1 HP.",
  "+25% shop prices.",
  "+1 enemy on every floor.",
  "2x Elite spawns.",
  "Bosses +50% HP.",
  "-33% healing from potions and rests.",
  "-3 starting Max HP.",
  "Spikes deal 2 DMG; hazards appear sooner.",
  "Enemies +1 DMG.",
  "Final boss gets a second phase.",
];
export const MAX_PRESSURE = PRESSURE.length;

export interface Feat {
  id: string;
  name: string;
  text: string;
}

export const FEATS: Feat[] = [
  { id: "f5", name: "Into the dark", text: "Reach floor 5." },
  { id: "b1", name: "Regicide", text: "Defeat the Rat King." },
  { id: "b2", name: "Unhorsed", text: "Defeat the Bone Knight." },
  { id: "b3", name: "Weeded out", text: "Defeat the Spore Mother." },
  { id: "b4", name: "Low tide", text: "Defeat the Tide Serpent." },
  { id: "win", name: "Heartbreaker", text: "Defeat the Well Heart." },
  { id: "wknight", name: "Knight of the well", text: "Win as the Knight." },
  { id: "wrogue", name: "Light feet", text: "Win as the Rogue." },
  { id: "wmystic", name: "Storm caller", text: "Win as the Mystic." },
  { id: "wberserker", name: "Axe to grind", text: "Win as the Berserker." },
  { id: "mimic", name: "Not today", text: "Defeat a Mimic." },
  { id: "demo", name: "Demolition", text: "Kill an enemy with a powder keg." },
  { id: "pilgrim", name: "Pilgrim", text: "Use three shrines in one run." },
  { id: "p5", name: "Under pressure", text: "Win on Difficulty 5." },
  { id: "p10", name: "Diamond", text: "Win on Difficulty 10." },
  { id: "abyss", name: "Bottomless", text: "Reach floor 40 in the Abyss." },
  { id: "clean", name: "No Hit", text: "Clear a floor (floor 6+) without taking damage." },
  { id: "triple", name: "Three at once", text: "Kill three enemies in one turn." },
  { id: "rich", name: "Dragon's hoard", text: "Hold 300 gold at once." },
  { id: "dex", name: "Naturalist", text: "Complete the Bestiary." },
];
