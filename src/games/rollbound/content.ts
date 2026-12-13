/**
 * Rollbound data: hands, die faces, charms, potions, foes, bosses and shrines.
 * Pure tables, no drawing and no state, so the rules and the tests share them.
 */

export type HandId = "high" | "pair" | "two" | "three" | "small" | "full" | "large" | "four" | "five";

export interface Hand {
  id: HandId;
  name: string;
  base: number;
  mult: number;
  /** What one Tome level adds. */
  stepBase: number;
  stepMult: number;
  text: string;
}

export const HANDS: Hand[] = [
  { id: "high", name: "High Die", base: 0, mult: 1, stepBase: 4, stepMult: 0.5, text: "No combo: your highest die" },
  { id: "pair", name: "Pair", base: 2, mult: 1.5, stepBase: 3, stepMult: 0.5, text: "Two of a kind" },
  { id: "two", name: "Two Pair", base: 5, mult: 1.5, stepBase: 4, stepMult: 0.5, text: "Two different pairs" },
  { id: "three", name: "Three of a Kind", base: 8, mult: 2, stepBase: 5, stepMult: 0.5, text: "Three of a kind" },
  { id: "small", name: "Small Straight", base: 12, mult: 2, stepBase: 5, stepMult: 0.5, text: "Four in a row" },
  { id: "full", name: "Full House", base: 15, mult: 2.5, stepBase: 6, stepMult: 0.5, text: "Three of a kind and a pair" },
  { id: "large", name: "Large Straight", base: 20, mult: 3, stepBase: 7, stepMult: 0.5, text: "Five in a row" },
  { id: "four", name: "Four of a Kind", base: 25, mult: 3.5, stepBase: 8, stepMult: 1, text: "Four of a kind" },
  { id: "five", name: "Five of a Kind", base: 40, mult: 5, stepBase: 10, stepMult: 1, text: "Five of a kind" },
];

export const handById = (id: HandId): Hand => HANDS.find((h) => h.id === id)!;

export type Mod = "gold" | "fire" | "shield" | "wild" | "crit" | "heal" | "ice" | "rune";

export interface ModInfo {
  id: Mod;
  name: string;
  text: string;
  color: string;
  /** Darker shade for pips and outlines on that face. */
  ink: string;
}

/** Face enchantments. Gold, Fire, Shield, Heal and Ice work when the face shows; Wild, Crit and Rune when it scores. */
export const MODS: ModInfo[] = [
  { id: "gold", name: "Gold face", text: "+3 gold when it shows at a strike", color: "#f4c542", ink: "#7a5600" },
  { id: "fire", name: "Fire face", text: "+3 Burn on the enemy when it shows", color: "#f07a3c", ink: "#6e2400" },
  { id: "shield", name: "Shield face", text: "+5 Armor when it shows", color: "#5aa8e6", ink: "#123d66" },
  { id: "heal", name: "Heal face", text: "+3 HP when it shows", color: "#6cc070", ink: "#1d5222" },
  { id: "ice", name: "Ice face", text: "Freeze: the enemy's next attack deals 30% less DMG", color: "#9fe3f0", ink: "#1f5c69" },
  { id: "wild", name: "Wild face", text: "Counts as any number for combos", color: "#c58cf0", ink: "#4a1d70" },
  { id: "crit", name: "Crit face", text: "Guaranteed crit when it scores", color: "#ef5b6b", ink: "#62101c" },
  { id: "rune", name: "Rune face", text: "+1 Multiplier when it scores", color: "#7d7bf0", ink: "#20206a" },
];

export const modInfo = (m: Mod): ModInfo => MODS.find((x) => x.id === m)!;

export interface Charm {
  id: string;
  name: string;
  text: string;
  /** Common charms show in shops; rare ones come from elites and bosses. */
  rare?: boolean;
  /** Short mark drawn on the charm token. */
  mark: string;
  color: string;
  /** Ruleset that added it; runs dealt under older rules never find it. */
  gen?: number;
}

export const CHARMS: Charm[] = [
  { id: "whet", name: "Whetstone", text: "+10% Crit chance.", mark: "%", color: "#ef5b6b" },
  { id: "spare", name: "Spare Hand", text: "+1 reroll every turn.", mark: "R", color: "#5aa8e6", rare: true },
  { id: "sixth", name: "Sixth Die", text: "Roll a sixth die.", mark: "6", color: "#f4c542", rare: true },
  { id: "fang", name: "Vampire Fang", text: "Lifesteal: heal 10% of attack DMG, up to 6.", mark: "V", color: "#b0304a" },
  { id: "thorns", name: "Thorn Mail", text: "Reflect 4 DMG whenever an enemy hits you.", mark: "T", color: "#6b8f3a" },
  { id: "bulwark", name: "Bulwark", text: "Keep half your Armor between turns.", mark: "B", color: "#3d6fa8" },
  { id: "piggy", name: "Piggy Bank", text: "After each battle, +1 gold per 5 you hold (max 6).", mark: "$", color: "#f08fb8" },
  { id: "ember", name: "Ember Heart", text: "Burn deals double damage.", mark: "E", color: "#f07a3c" },
  { id: "glass", name: "Glass Cannon", text: "+40% DMG, -10 max HP.", mark: "G", color: "#9fe3f0", rare: true },
  { id: "loaded", name: "Loaded Six", text: "+3 Base DMG for each scoring 6.", mark: "6+", color: "#e9b53c" },
  { id: "odd", name: "Odd Fellow", text: "Every scoring die odd: +2 Multiplier.", mark: "1-3", color: "#c58cf0" },
  { id: "even", name: "Even Keel", text: "Every scoring die even: +2 Multiplier.", mark: "2-4", color: "#7d7bf0" },
  { id: "twins", name: "Twin Talisman", text: "Pair and Two Pair: +1.5 Multiplier.", mark: "II", color: "#f2c35c" },
  { id: "edge", name: "Straight Edge", text: "Straights deal +50% DMG.", mark: "/", color: "#8fd18b" },
  { id: "eye", name: "Third Eye", text: "Three, Full House, Four and Five of a Kind: +10 Base DMG.", mark: "III", color: "#6fc3dc" },
  { id: "under", name: "Underdog", text: "High Die deals 3x DMG.", mark: "U", color: "#a07a5a" },
  { id: "tower", name: "Tower Shield", text: "Shield faces give +3 more Armor.", mark: "S", color: "#5aa8e6" },
  { id: "coin", name: "Lucky Coin", text: "Gold faces give +2 more gold.", mark: "C", color: "#f4c542" },
  { id: "stand", name: "Last Stand", text: "Below 30% HP: +50% DMG.", mark: "!", color: "#e0505a" },
  { id: "gambit", name: "Opening Gambit", text: "Your first attack each battle deals 2x DMG.", mark: "1st", color: "#f0a24b", rare: true },
  { id: "patience", name: "Patience", text: "Each reroll you leave unused: +20% DMG.", mark: "P", color: "#5fb58a" },
  { id: "berserk", name: "Berserker", text: "+1 Multiplier per 10 HP missing.", mark: "Z", color: "#b0304a" },
  { id: "frost", name: "Frostbite", text: "Frozen enemies take +25% DMG.", mark: "F", color: "#9fe3f0" },
  { id: "midas", name: "Golden Touch", text: "+1 Base DMG per 10 gold you hold (max +10).", mark: "M", color: "#e9b53c" },
  { id: "echo", name: "Echo Bell", text: "15% chance to Double Hit.", mark: "))", color: "#c58cf0", rare: true },
  { id: "hunter", name: "Hunter's Mark", text: "Elites and bosses take +25% DMG.", mark: "X", color: "#d0603a", gen: 3 },
  { id: "snake", name: "Snake Eyes", text: "+1 Multiplier for each scoring 1.", mark: "1", color: "#6fae5a", gen: 3 },
  { id: "ledger", name: "Bounty Ledger", text: "Bounties pay double gold and +3 more max HP.", mark: "$$", color: "#c9a24a", gen: 3 },
];

export const charmById = (id: string): Charm | undefined => CHARMS.find((c) => c.id === id);
export const MAX_CHARMS = 6;

export interface Potion {
  id: string;
  name: string;
  text: string;
  color: string;
}

export const POTIONS: Potion[] = [
  { id: "heal", name: "Healing Draught", text: "+15 HP.", color: "#6cc070" },
  { id: "sharp", name: "Keen Oil", text: "Your next attack is a guaranteed crit.", color: "#ef5b6b" },
  { id: "sand", name: "Hourglass Sand", text: "+2 rerolls this turn.", color: "#f2c35c" },
  { id: "flask", name: "Fire Flask", text: "+8 Burn on the enemy.", color: "#f07a3c" },
  { id: "iron", name: "Iron Skin", text: "+12 Armor.", color: "#5aa8e6" },
];

export const potionById = (id: string): Potion | undefined => POTIONS.find((p) => p.id === id);

/**
 * Foe moves. pierce, drain and steal are attacks too: pierce ignores your
 * Armor, drain heals the foe by the HP it takes, steal also takes gold
 * (paid back when the foe dies).
 */
export type IntentKind = "attack" | "pierce" | "drain" | "steal" | "guard" | "buff" | "jinx" | "heal" | "burn";

/** Moves that hit you, so they scale, repeat and freeze the same way. */
export const isHit = (k: IntentKind): boolean => k === "attack" || k === "pierce" || k === "drain" || k === "steal";

/** A foe move. n is damage, guard, strength, heal or burn; hits repeats an attack. */
export interface Intent {
  kind: IntentKind;
  n: number;
  hits?: number;
}

export type Shape = "blob" | "rat" | "bat" | "shroom" | "ogre" | "bones" | "golem" | "wisp" | "cultist" | "blades" | "wraith" | "drake" | "acolyte" | "gargoyle" | "knight" | "warden" | "mirror" | "king" | "toad" | "sprout" | "goblin" | "witch" | "spider" | "hound" | "mantis" | "wyrm" | "mimic" | "eye" | "reaper" | "minotaur";

export interface FoeDef {
  id: string;
  name: string;
  shape: Shape;
  color: string;
  hp: number;
  armor?: number;
  /** Moves in order; the foe repeats the list. */
  moves: Intent[];
  elite?: boolean;
  boss?: string;
}

/** Act 1 to 3 foes. Numbers are act 1 strength; later acts and Endless scale them. */
export const FOES: FoeDef[][] = [
  [
    { id: "slime", name: "Moss Slime", shape: "blob", color: "#7cc46a", hp: 85, moves: [{ kind: "attack", n: 6 }, { kind: "attack", n: 8 }, { kind: "guard", n: 6 }] },
    { id: "rat", name: "Rat Squire", shape: "rat", color: "#a58a6a", hp: 76, moves: [{ kind: "attack", n: 4, hits: 2 }, { kind: "attack", n: 9 }] },
    { id: "bat", name: "Dusk Bats", shape: "bat", color: "#7a5aa8", hp: 70, moves: [{ kind: "attack", n: 3, hits: 3 }, { kind: "jinx", n: 1 }] },
    { id: "shroom", name: "Spore Cap", shape: "shroom", color: "#e0705a", hp: 95, moves: [{ kind: "burn", n: 3 }, { kind: "attack", n: 7 }, { kind: "heal", n: 8 }] },
    { id: "toad", name: "Bog Toad", shape: "toad", color: "#6a9a4a", hp: 90, moves: [{ kind: "drain", n: 6 }, { kind: "attack", n: 4, hits: 2 }, { kind: "guard", n: 6 }] },
    { id: "sprout", name: "Thornling", shape: "sprout", color: "#7aa04a", hp: 80, moves: [{ kind: "pierce", n: 6 }, { kind: "attack", n: 8 }, { kind: "heal", n: 6 }] },
    { id: "goblin", name: "Cutpurse", shape: "goblin", color: "#8ab04a", hp: 72, moves: [{ kind: "steal", n: 5 }, { kind: "attack", n: 4, hits: 2 }, { kind: "attack", n: 9 }] },
  ],
  [
    { id: "bones", name: "Rattlebones", shape: "bones", color: "#e8e0c8", hp: 240, moves: [{ kind: "attack", n: 11 }, { kind: "guard", n: 10 }, { kind: "attack", n: 6, hits: 2 }] },
    { id: "golem", name: "Clay Golem", shape: "golem", color: "#b08060", hp: 290, armor: 3, moves: [{ kind: "guard", n: 14 }, { kind: "attack", n: 16 }] },
    { id: "wisp", name: "Hex Wisp", shape: "wisp", color: "#8fd0f0", hp: 205, moves: [{ kind: "jinx", n: 1 }, { kind: "attack", n: 9 }, { kind: "burn", n: 4 }] },
    { id: "cultist", name: "Dice Cultist", shape: "cultist", color: "#a04a6a", hp: 220, moves: [{ kind: "buff", n: 3 }, { kind: "attack", n: 8 }, { kind: "attack", n: 10 }] },
    { id: "spider", name: "Crypt Spider", shape: "spider", color: "#5a4a6a", hp: 225, moves: [{ kind: "pierce", n: 5, hits: 2 }, { kind: "burn", n: 4 }, { kind: "attack", n: 10 }] },
    { id: "hound", name: "Grave Hound", shape: "hound", color: "#5a6a7a", hp: 230, moves: [{ kind: "drain", n: 10 }, { kind: "attack", n: 4, hits: 3 }, { kind: "buff", n: 2 }] },
    { id: "mimic", name: "Gilded Mimic", shape: "mimic", color: "#c09040", hp: 260, armor: 2, moves: [{ kind: "steal", n: 9 }, { kind: "guard", n: 12 }, { kind: "attack", n: 14 }] },
  ],
  [
    { id: "wraith", name: "Pale Wraith", shape: "wraith", color: "#b8c8e8", hp: 520, moves: [{ kind: "attack", n: 9, hits: 2 }, { kind: "jinx", n: 1 }, { kind: "attack", n: 16 }] },
    { id: "drake", name: "Ember Drake", shape: "drake", color: "#e06040", hp: 580, moves: [{ kind: "burn", n: 6 }, { kind: "attack", n: 18 }, { kind: "guard", n: 14 }] },
    { id: "acolyte", name: "Grave Acolyte", shape: "acolyte", color: "#6a8a5a", hp: 480, moves: [{ kind: "heal", n: 18 }, { kind: "attack", n: 14 }, { kind: "buff", n: 4 }] },
    { id: "gargoyle", name: "Gargoyle", shape: "gargoyle", color: "#8a8a9a", hp: 610, armor: 6, moves: [{ kind: "guard", n: 20 }, { kind: "attack", n: 22 }] },
    { id: "eye", name: "The Watcher", shape: "eye", color: "#b05a7a", hp: 500, moves: [{ kind: "jinx", n: 1 }, { kind: "pierce", n: 15 }, { kind: "attack", n: 8, hits: 2 }] },
    { id: "wyrm", name: "Ash Wyrm", shape: "wyrm", color: "#a05a3a", hp: 600, moves: [{ kind: "burn", n: 5 }, { kind: "drain", n: 16 }, { kind: "guard", n: 16 }] },
    { id: "mantis", name: "Ash Mantis", shape: "mantis", color: "#8a9a6a", hp: 470, moves: [{ kind: "attack", n: 7, hits: 3 }, { kind: "pierce", n: 18 }, { kind: "buff", n: 3 }] },
  ],
];

export const ELITES: FoeDef[] = [
  { id: "ogre", name: "Bridge Ogre", shape: "ogre", color: "#8aa060", hp: 170, armor: 2, elite: true, moves: [{ kind: "attack", n: 14 }, { kind: "buff", n: 2 }, { kind: "attack", n: 5, hits: 3 }] },
  { id: "blades", name: "Twin Blades", shape: "blades", color: "#c0c8d8", hp: 420, elite: true, moves: [{ kind: "attack", n: 7, hits: 3 }, { kind: "guard", n: 12 }, { kind: "buff", n: 3 }] },
  { id: "knight", name: "Thorn Knight", shape: "knight", color: "#5a7a4a", hp: 860, armor: 5, elite: true, moves: [{ kind: "attack", n: 20 }, { kind: "burn", n: 6 }, { kind: "attack", n: 11, hits: 2 }, { kind: "guard", n: 18 }] },
];

/** A second elite for each act; a fight picks one of the two. */
export const ELITE_ALTS: FoeDef[] = [
  { id: "witch", name: "Bog Witch", shape: "witch", color: "#6a5a8a", hp: 160, elite: true, moves: [{ kind: "burn", n: 4 }, { kind: "drain", n: 10 }, { kind: "jinx", n: 1 }, { kind: "attack", n: 4, hits: 3 }] },
  { id: "reaper", name: "Grim Reaper", shape: "reaper", color: "#4a4a5a", hp: 440, armor: 2, elite: true, moves: [{ kind: "pierce", n: 14 }, { kind: "guard", n: 12 }, { kind: "drain", n: 7, hits: 2 }] },
  { id: "minotaur", name: "Iron Minotaur", shape: "minotaur", color: "#6a4a3a", hp: 900, armor: 6, elite: true, moves: [{ kind: "attack", n: 22 }, { kind: "buff", n: 4 }, { kind: "pierce", n: 12, hits: 2 }, { kind: "guard", n: 20 }] },
];

/**
 * Elite traits. From act 2 every elite has one, and in Endless any foe may.
 * Each adds to the name, the chips and the reward.
 */
export type AffixId = "armored" | "vampiric" | "frenzied" | "warded" | "spiked";

export interface Affix {
  id: AffixId;
  name: string;
  text: string;
  color: string;
}

export const AFFIXES: Affix[] = [
  { id: "armored", name: "Armored", text: "Extra Armor, cut from each of your hits.", color: "#9aa4b8" },
  { id: "vampiric", name: "Vampiric", text: "Heals half the HP its attacks take from you.", color: "#d04a6a" },
  { id: "frenzied", name: "Frenzied", text: "Gains ATK at the end of each of its turns.", color: "#f0a24b" },
  { id: "warded", name: "Warded", text: "Raises a Shield at the end of each of its turns.", color: "#5aa8e6" },
  { id: "spiked", name: "Spiked", text: "Each of your attacks costs you HP.", color: "#a6d86a" },
];

export const affixById = (id: string | undefined): Affix | undefined => AFFIXES.find((a) => a.id === id);

export interface BossRule {
  id: string;
  name: string;
  text: string;
  /** How the rule hardens once the boss is enraged (from rules 3). */
  hard: string;
}

export const BOSS_RULES: BossRule[] = [
  { id: "chain", name: "Chains", text: "After each first roll, your highest die is chained: it cannot be rerolled.", hard: "Your two highest dice are chained." },
  { id: "mirror", name: "Mirror", text: "Pair and Two Pair deal 50% DMG.", hard: "Three of a Kind deals 50% DMG too." },
  { id: "hollow", name: "Hollow", text: "One fewer reroll each turn, and the boss heals 4% of its HP every turn.", hard: "It heals 6% of its HP every turn." },
  { id: "thorny", name: "Thorns", text: "Every attack costs you 2 HP.", hard: "Every attack costs you 4 HP." },
  { id: "fog", name: "Fog", text: "Face enchantments do nothing.", hard: "Skill Book levels do nothing either." },
  { id: "tithe", name: "Tithe", text: "Each turn the boss takes 2 of your gold and gains 1 Armor per gold.", hard: "It takes 4 gold a turn." },
];

export const ruleById = (id: string): BossRule | undefined => BOSS_RULES.find((r) => r.id === id);

export const BOSSES: FoeDef[] = [
  { id: "warden", name: "The Warden", shape: "warden", color: "#c08a3a", hp: 300, armor: 2, boss: "chain", moves: [{ kind: "attack", n: 10 }, { kind: "guard", n: 14 }, { kind: "attack", n: 5, hits: 3 }, { kind: "buff", n: 2 }] },
  { id: "mirror", name: "Mirror Mage", shape: "mirror", color: "#8fd0f0", hp: 600, armor: 3, boss: "mirror", moves: [{ kind: "jinx", n: 1 }, { kind: "attack", n: 15 }, { kind: "burn", n: 5 }, { kind: "attack", n: 7, hits: 3 }] },
  { id: "king", name: "The Hollow King", shape: "king", color: "#9a7ad0", hp: 1150, armor: 5, boss: "hollow", moves: [{ kind: "attack", n: 20 }, { kind: "buff", n: 3 }, { kind: "attack", n: 9, hits: 3 }, { kind: "guard", n: 30 }, { kind: "burn", n: 6 }] },
];

/**
 * A boss's second phase (from rules 3): at half HP it is enraged, swaps to
 * these moves and its passive hardens (see BossRule.hard).
 */
export const BOSS_RAGE: Record<string, Intent[]> = {
  warden: [{ kind: "guard", n: 16 }, { kind: "attack", n: 12 }, { kind: "attack", n: 5, hits: 3 }, { kind: "buff", n: 3 }],
  mirror: [{ kind: "jinx", n: 1 }, { kind: "attack", n: 6, hits: 3 }, { kind: "attack", n: 18 }, { kind: "burn", n: 6 }],
  king: [{ kind: "guard", n: 28 }, { kind: "attack", n: 23 }, { kind: "drain", n: 10, hits: 2 }, { kind: "burn", n: 7 }],
};

/** Act bounties (from rules 3): one goal per act that pays gold and max HP when met. */
export interface Bounty {
  id: string;
  name: string;
  /** {n} is the target number. */
  text: string;
}

export const BOUNTIES: Bounty[] = [
  { id: "big", name: "Heavy Blow", text: "Deal {n} DMG in one attack." },
  { id: "full", name: "High Roller", text: "Attack with a Full House or better." },
  { id: "still", name: "Steady Hand", text: "Win a battle without rerolling." },
  { id: "quick", name: "Swift End", text: "Win a battle within 2 attacks." },
  { id: "clean", name: "Untouchable", text: "Win {n} battles without taking damage." },
  { id: "elite", name: "Big Game", text: "Defeat an elite." },
];

/** Rooms a door can lead to. */
export type Room = "fight" | "elite" | "shop" | "rest" | "shrine" | "boss";

export const ROOM_INFO: Record<Room, { name: string; text: string }> = {
  fight: { name: "Battle", text: "An enemy. Gold and loot." },
  elite: { name: "Elite", text: "A tough enemy. More gold and a relic." },
  shop: { name: "Shop", text: "Spend gold on relics, faces and Skill Books." },
  rest: { name: "Rest Site", text: "Heal 30% HP, or upgrade a die." },
  shrine: { name: "Event", text: "A deal with a price." },
  boss: { name: "Boss", text: "The guardian of this act." },
};

/** Floors per act on a new map: eleven picks, then the boss. Saved maps keep their own count. */
export const ROOMS_PER_ACT = 12;
export const ACTS = 3;

export const PERIL_RULES = [
  "Normal",
  "Enemies have +10% HP",
  "Shop prices +15%",
  "Enemies deal +10% DMG",
  "Start with 8 less max HP",
  "Elites appear more often",
  "Rest Sites heal 20%, not 30%",
  "Enemies have +15% HP again",
  "Two potion slots, not three",
  "Enemies start each battle with Shield",
  "Bosses have +25% HP",
];
export const MAX_PERIL = PERIL_RULES.length - 1;

export interface Shrine {
  id: string;
  name: string;
  text: string;
  /** Ruleset that added it; runs dealt under older rules never meet it. */
  gen?: number;
}

export const SHRINES: Shrine[] = [
  { id: "altar", name: "Gambler's Altar", text: "A stone hand holds out a charm. It asks for blood." },
  { id: "fountain", name: "Quiet Fountain", text: "Clear water in a ring of old dice." },
  { id: "forge", name: "Pip Forge", text: "An anvil, still warm, sized for dice." },
  { id: "purse", name: "Lost Purse", text: "A fat purse by the road. Its owner may come looking." },
  { id: "scribe", name: "Wandering Scribe", text: "A scribe offers to bind a Skill Book, for a price." },
  { id: "den", name: "Dice Den", text: "A smoky table and a grinning host. Bet on one throw of your first five dice, printed pips only (enchantments do not count): Two Pair or a Small Straight returns the stake, Three of a Kind doubles it, a Full House or better triples it.", gen: 3 },
  { id: "duel", name: "Masked Duelist", text: "A duelist bars the road and bows. Win and the duelist pays in gold and a relic.", gen: 3 },
];

/** Starting kits. The first is open from the start; each other one opens with an achievement. */
export interface Kit {
  id: string;
  name: string;
  text: string;
  /** Achievement id that opens it. */
  feat?: string;
  /** Soul Shards that buy it instead. */
  cost?: number;
}

export const KITS: Kit[] = [
  { id: "wanderer", name: "Wanderer", text: "60 HP, five plain dice and a Healing Draught." },
  { id: "smith", name: "Smith", text: "55 HP and 30 gold. Two loaded dice: their 1 is a second 6.", feat: "warden" },
  { id: "mystic", name: "Mystic", text: "50 HP. Two dice have a Wild face, one a Rune face.", feat: "mirror" },
  { id: "knight", name: "Knight", text: "70 HP, three Shield faces and Bulwark, but no base Crit.", feat: "king" },
  { id: "gambler", name: "Gambler", text: "45 HP, no gold, a Spare Hand and a Crit face.", feat: "five" },
  { id: "alchemist", name: "Alchemist", text: "50 HP, 20 gold. Fire Flask, Iron Skin and Healing Draught, and two Fire faces.", cost: 150 },
  { id: "cleric", name: "Cleric", text: "60 HP, no base Crit. Two Heal faces, an Ice face and Frostbite.", cost: 200 },
  { id: "reaver", name: "Reaver", text: "64 HP and Berserker (+1 Multiplier per 10 HP missing), but one fewer reroll every turn.", cost: 260 },
];
