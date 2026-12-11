/**
 * Deepwell's content tables: heroes, monsters, bosses, items, perks, relics,
 * acts, pressure levels and feats. Pure data, so the rules in logic.ts and the
 * menus in main.ts read from one place.
 */

export type HeroId = "knight" | "rogue" | "mystic";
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
}

export const HEROES: Hero[] = [
  {
    id: "knight",
    name: "Knight",
    text: "Sturdy and steady. The best first dive.",
    hp: 14,
    atk: 2,
    slots: 4,
    items: ["potion", "ward"],
    ability: "Guard",
    abilityText: "Block every hit until your next turn.",
    cd: 6,
    color: "#7fb2e5",
  },
  {
    id: "rogue",
    name: "Rogue",
    text: "Fragile and fast. Strikes from two tiles away.",
    hp: 10,
    atk: 2,
    slots: 4,
    items: ["blink"],
    ability: "Dash",
    abilityText: "Leap two tiles, striking whatever is in the way for +1.",
    cd: 5,
    color: "#8fd18b",
  },
  {
    id: "mystic",
    name: "Mystic",
    text: "Weak in a brawl, but every item is stronger and one more fits in the bag.",
    hp: 10,
    atk: 1,
    slots: 5,
    items: ["potion", "bomb"],
    ability: "Spark",
    abilityText: "Lightning strikes the two nearest monsters within three tiles for 2.",
    cd: 5,
    color: "#c9a2f0",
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
}

export const MONS: Record<MonKind, MonInfo> = {
  rat: { name: "Rat", hp: 2, dmg: 1, act: 1, weight: 3, text: "Bites when it is next to you." },
  bat: { name: "Bat", hp: 1, dmg: 1, act: 1, weight: 2, text: "Flutters at random and bites diagonally too." },
  slime: { name: "Slime", hp: 3, dmg: 1, act: 1, weight: 2, text: "Splits into two slimelets when it pops." },
  slimelet: { name: "Slimelet", hp: 1, dmg: 1, act: 0, weight: 0, text: "Small, quick and cross." },
  archer: { name: "Archer", hp: 2, dmg: 2, act: 2, weight: 2, text: "Shoots down a row or column. Step out of the line." },
  skeleton: { name: "Skeleton", hp: 3, dmg: 2, act: 2, weight: 2, text: "Rises again four turns after falling, unless you stand on its bones." },
  bomber: { name: "Bomber", hp: 2, dmg: 3, act: 2, weight: 1.5, text: "Lights a fuse beside you, then bursts. Run." },
  brute: { name: "Brute", hp: 6, dmg: 3, act: 3, weight: 1.2, text: "Slow. Smashes three tiles at once." },
  ghost: { name: "Ghost", hp: 3, dmg: 2, act: 3, weight: 1.5, text: "Drifts straight through walls." },
  spore: { name: "Sporecap", hp: 3, dmg: 2, act: 3, weight: 1.2, text: "Never moves. Bursts spores in a cross every few turns." },
  mage: { name: "Mage", hp: 3, dmg: 2, act: 4, weight: 1.2, text: "Calls lightning onto the tiles around you." },
  wraith: { name: "Wraith", hp: 4, dmg: 3, act: 4, weight: 1.2, text: "Vanishes, then appears right beside you." },
  ratking: { name: "The Rat King", hp: 20, dmg: 2, act: 0, weight: 0, boss: true, text: "Calls his court and crushes all around him." },
  boneknight: { name: "The Bone Knight", hp: 28, dmg: 3, act: 0, weight: 0, boss: true, text: "Charges down a line and spins when you are close, then has to catch his breath." },
  sporemother: { name: "The Spore Mother", hp: 34, dmg: 2, act: 0, weight: 0, boss: true, text: "Rooted in place. Fills the room with rings and crosses of spores." },
  serpent: { name: "The Tide Serpent", hp: 40, dmg: 3, act: 0, weight: 0, boss: true, text: "Sends waves down whole rows and columns." },
  heart: { name: "The Well Heart", hp: 60, dmg: 3, act: 0, weight: 0, boss: true, text: "The bottom of the well. Every pattern you have seen, all at once." },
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
  potion: { name: "Potion", text: "Heal 5.", cost: 14 },
  bomb: { name: "Firebomb", text: "4 damage to every monster around you.", cost: 18 },
  blink: { name: "Blink", text: "Jump to the safest tile on the floor.", cost: 15 },
  freeze: { name: "Frost", text: "Monsters lose their next two turns.", cost: 22 },
  ward: { name: "Ward", text: "Blocks the next two hits.", cost: 16 },
  elixir: { name: "Elixir", text: "+1 max health and heal 2.", cost: 26 },
  storm: { name: "Storm", text: "3 damage to every monster in your row and column.", cost: 22 },
};

export interface Perk {
  id: string;
  name: string;
  text: string;
  max: number;
}

export const PERKS: Perk[] = [
  { id: "vigor", name: "Vigor", text: "+3 max health, and heal 3.", max: 6 },
  { id: "might", name: "Might", text: "+1 attack.", max: 4 },
  { id: "tough", name: "Tough skin", text: "Hits of 2 or more deal 1 less.", max: 2 },
  { id: "thorns", name: "Thorns", text: "Monsters that hit you take 1 damage.", max: 3 },
  { id: "leech", name: "Leech", text: "Heal 1 for every kill.", max: 2 },
  { id: "greed", name: "Greed", text: "Half again as many coins.", max: 2 },
  { id: "dodge", name: "Nimble", text: "15% chance to dodge a hit.", max: 2 },
  { id: "lunge", name: "Lunge", text: "Stepping toward a monster two tiles away strikes it for +1.", max: 1 },
  { id: "cleave", name: "Cleave", text: "Your hits also strike the monsters on either side.", max: 1 },
  { id: "regen", name: "Regrowth", text: "Heal 1 every 8 turns, every 5 at level 2.", max: 2 },
  { id: "pockets", name: "Deep pockets", text: "Start every floor with a random item.", max: 1 },
  { id: "berserk", name: "Berserk", text: "+2 attack while at half health or less.", max: 1 },
  { id: "focus", name: "Focus", text: "Your ability recharges 1 turn faster.", max: 2 },
  { id: "scout", name: "Scavenger", text: "Chests hold two finds.", max: 1 },
];

export interface Relic {
  id: string;
  name: string;
  text: string;
}

export const RELICS: Relic[] = [
  { id: "glass", name: "Glass Sword", text: "+2 attack, but 3 less max health." },
  { id: "fang", name: "Vampire Fang", text: "Every third kill heals 2." },
  { id: "boots", name: "Spiked Boots", text: "Spikes never hurt you (Abyss spikes hurt half), and deal 2 to monsters." },
  { id: "phoenix", name: "Phoenix Feather", text: "Once, rise again with half health instead of falling." },
  { id: "hourglass", name: "Hourglass", text: "Your ability recharges 2 turns faster." },
  { id: "seal", name: "Merchant's Seal", text: "Shop prices are a quarter lower." },
  { id: "heartstone", name: "Heart Stone", text: "+5 max health." },
  { id: "echo", name: "Echo Charm", text: "A third of the time, an item is not used up." },
  { id: "mirror", name: "Mirror Shield", text: "The first hit on every floor is blocked." },
  { id: "compass", name: "Stair Compass", text: "Taking the stairs heals 3." },
  { id: "chain", name: "Chain Flail", text: "Your hits also strike the monster behind." },
  { id: "crown", name: "Thorn Crown", text: "Monsters that hit you take 2 more damage." },
  { id: "lantern", name: "Hunter's Lantern", text: "+2 damage against elites and bosses." },
  { id: "satchel", name: "Satchel", text: "One more item fits in your bag." },
  { id: "idol", name: "Golden Idol", text: "Every coin you pick up counts double, but heals are a third weaker." },
];

/** Each level of pressure keeps the ones before it. */
export const PRESSURE: string[] = [
  "Monsters have 1 more health.",
  "Shops cost a quarter more.",
  "One more monster on every floor.",
  "Elite monsters show up twice as often.",
  "Bosses have half again as much health.",
  "Healing from potions and rests is a third weaker.",
  "You start with 3 less max health.",
  "Spikes deal 2, and the well grows restless sooner.",
  "Monster hits deal 1 more.",
  "The Well Heart grows a second heart.",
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
  { id: "p5", name: "Under pressure", text: "Win at pressure 5." },
  { id: "p10", name: "Diamond", text: "Win at pressure 10." },
  { id: "abyss", name: "Bottomless", text: "Reach floor 40 in the Abyss." },
  { id: "clean", name: "Untouched", text: "Clear a floor from floor 6 on without being hit." },
  { id: "triple", name: "Three at once", text: "Defeat three monsters in one turn." },
  { id: "rich", name: "Dragon's hoard", text: "Hold 300 coins at once." },
  { id: "dex", name: "Naturalist", text: "Meet every kind of monster." },
];
