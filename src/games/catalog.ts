import type { Mode } from "./core/ui";

/**
 * Every game on /games. The library page, each game's page and the game script
 * itself all read from here, so a mode or a control described on the page is
 * the one the game actually has.
 */
export interface GameInfo {
  slug: string;
  title: string;
  tagline: string;
  genre: string;
  /** How long a typical run lasts. */
  session: string;
  /** The full pitch: the about paragraph on the page and the JSON-LD description. */
  description: string;
  /** The meta description for search results and link previews, 160 characters at most. */
  meta: string;
  canvasLabel: string;
  how: string[];
  touch: string;
  keys: string;
  free: string[];
  /** When the game saves, so players know when it is safe to close the tab. One sentence. */
  saves: string;
  /** Anything the browser must support beyond the basics, as a sentence for the facts and the FAQ. */
  needs?: string;
  modes: readonly Mode[];
  /** Card colour on the library page. */
  hue: string;
}

const daily = (what: string): Mode => ({
  id: "daily",
  label: "Daily",
  blurb: `Same ${what} for everyone today`,
});

export const games: readonly GameInfo[] = [
  {
    slug: "lantern-night",
    title: "Lantern Night",
    tagline: "Survive 15 minutes against endless enemy hordes.",
    genre: "Arena survival",
    session: "5 to 15 minutes",
    description:
      "Lantern Night is a free arena survival game for phone and desktop. Move, and your weapons auto-attack; pick an upgrade every level and survive fifteen minutes against the horde.",
    meta: "Free arena survival game in your browser. Auto-attack weapons, evolve upgrades, beat the bosses and survive 15 minutes. Made for phones, no ads.",
    canvasLabel: "Lantern Night play field. Move with a finger or the arrow keys; your weapons fire on their own. Space or the round button fires your hero's skill.",
    how: [
      "Move. Your weapons aim and fire on their own.",
      "Enemies drop XP. Collect it to level up, then pick one of three upgrades.",
      "Up to five weapons and five passives. Max a weapon and own its passive to evolve it.",
      "Each hero has a skill on a cooldown: tap the round button or press Space. Wins with a hero level up its skill.",
      "Bosses at 5:00 and 10:00. The final boss comes at 15:00: kill it to win, then keep going in overtime.",
      "Win to unlock the next difficulty: ten levels, each with a bigger score bonus.",
    ],
    touch: "Put a finger down anywhere and drag: the stick appears under your thumb. Tap the round button for your hero's skill.",
    keys: "WASD or the arrow keys to move. Space for your hero's skill. P or Escape to pause.",
    free: ["All five heroes unlocked from the start", "A free Revive every run, except on Difficulty 10", "Three free rerolls per run", "No energy, no timers, no ads"],
    saves: "Your night is saved from time to time as you play and whenever you switch away from the tab.",
    modes: [{ id: "dusk", label: "Survival", blurb: "Survive 15 minutes" }, daily("run"), { id: "weekly", label: "Weekly", blurb: "Three rules, the same for everyone this week" }, { id: "endless", label: "Endless", blurb: "Head start, harder night, no end" }, { id: "shadow", label: "Long Shadow", blurb: "3 minutes, one boss that cannot fall, score the damage" }],
    hue: "#3b3561",
  },
  {
    slug: "deepwell",
    title: "Deepwell",
    tagline: "A tactical dungeon dive where every step is a decision.",
    genre: "Roguelike",
    session: "20 minutes to a whole evening",
    description:
      "Deepwell is a free turn-based roguelike for phone and desktop. Each floor fits on one screen; read what every monster is about to do, build your hero with perks and relics, beat five bosses, then see how deep the endless Abyss goes.",
    meta: "Free turn-based roguelike in your browser. Read every monster's next move, build your hero with perks and relics, beat five bosses. No ads, no account.",
    canvasLabel: "Deepwell dungeon floor. Swipe or use the arrow keys to move one tile; bump a monster to attack it.",
    how: [
      "Everything moves when you move. Bump into a monster to hit it.",
      "Red tiles will be hit after your next step, and the number says how hard. Fuses, charges and summons show too.",
      "Take the stairs to go deeper and pick a perk. Every fifth floor is a boss that drops a relic.",
      "Shops wait after each boss and on the second floor of each act. Death is permanent; the run saves after every step.",
      "Three heroes, each with an ability. Win to unlock Difficulty 1 to 10, each with a modifier and a score bonus. Beat the final boss to enter the endless Abyss.",
    ],
    touch: "Swipe in a direction, or tap a tile next to you. Tap yourself or Wait to pass a turn. Tap a far monster to read it. Hold the ability or an item to see what it does. Tap the top bar to see your inventory.",
    keys: "Arrow keys or WASD to move, Space to wait, Q for your ability, 1 to 6 to use an item, I for your inventory. Point at a button to read it.",
    free: ["All three heroes from the start", "Every perk, relic and difficulty level is unlocked by playing", "Your run is saved after every step", "No paid revives, no energy"],
    saves: "Your run is saved after every step.",
    modes: [{ id: "dive", label: "Dungeon", blurb: "Pick a hero and a difficulty" }, daily("dungeon")],
    hue: "#5a3a2c",
  },
  {
    slug: "bloom-drop",
    title: "Bloom Drop",
    tagline: "Drop seeds, merge them into flowers, chase the giant bloom.",
    genre: "Merge puzzle",
    session: "10 minutes to forever",
    description:
      "Bloom Drop is a free merge puzzle for phone and desktop. Drop numbered seeds into five columns, merge matching neighbours into bigger blooms and set off long chains.",
    meta: "Free merge puzzle in your browser. Drop numbered seeds into five columns, merge matches and set off chains. Classic, Zen and Hard modes. No ads.",
    canvasLabel: "Bloom Drop board with five columns. Tap a column or press 1 to 5 to drop the next seed.",
    how: [
      "Tap a column to drop the next seed into it.",
      "Matching seeds that touch merge into one twice as big. A seed touching two or three matches merges with all of them at once.",
      "Merges that land next to more matches chain. Chains score much more.",
      "The game ends when the seed has nowhere to go.",
      "Column Swap is rare: a new 256 or bigger, or a chain of six, earns one. Tap it, then two columns, and they trade places.",
      "Make a 512 to unlock Hard mode: blockers push up from below, and only a merge next to a blocker breaks it.",
    ],
    touch: "Tap a column. Tap a tool, then a tile, to use it.",
    keys: "Left and right to aim, Space or Enter to drop, 1 to 5 for a column, U to undo, X to swap, S for the hammer, C for Column Swap.",
    free: ["Undo, Swap, Hammer and the rare Column Swap, earned by playing", "Zen mode with unlimited undo", "Hard mode and twelve achievements, unlocked by playing", "Your board is saved, carry on any time"],
    saves: "Your board is saved after every drop.",
    modes: [
      { id: "classic", label: "Classic", blurb: "The full game" },
      daily("seeds"),
      { id: "zen", label: "Zen", blurb: "Unlimited undo, relaxed" },
      { id: "wild", label: "Hard mode", blurb: "Blockers rise from below" },
    ],
    hue: "#6b8f4e",
  },
  {
    slug: "petal-grid",
    title: "Petal Grid",
    tagline: "Fit the shapes, fill the lines, keep the garden growing.",
    genre: "Block puzzle",
    session: "5 to 20 minutes",
    description:
      "Petal Grid is a free block puzzle for phone and desktop. Drag blocks onto an eight by eight board, fill rows and columns to clear them, and build combo streaks.",
    meta: "Free block puzzle in your browser. Fit shapes on an 8x8 board, clear rows and columns, build combos, and solve 60 puzzle levels. No ads, no account.",
    canvasLabel: "Petal Grid board, eight by eight. Drag a block from the tray onto the board.",
    how: [
      "Drag a block from the tray onto the board.",
      "Fill a whole row or column to clear it. Clear several at once for a big bonus.",
      "Clear lines on back-to-back turns to build a combo multiplier.",
      "Game over when no block in the tray fits.",
      "Levels mode has 60 puzzle levels. Clear every gold tile with full lines, in as few moves as you can, for up to three stars.",
    ],
    touch: "Drag a block. It floats above your finger so you can see where it lands.",
    keys: "1 to 3 to pick a block, arrow keys to move it, Enter to place. R Rotate, U Undo, N Refresh: each power-up uses a charge.",
    free: ["Rotate, Refresh and Undo power-ups, earned by clearing", "Zen mode where you can always rotate", "All 60 levels, unlocked one by one as you play", "Your game is saved between visits"],
    saves: "Your board is saved after every move, and level stars as soon as you earn them.",
    modes: [
      { id: "classic", label: "Classic", blurb: "The full game" },
      daily("shapes"),
      { id: "zen", label: "Zen", blurb: "Free rotation, calm pace" },
      { id: "trail", label: "Levels", blurb: "60 puzzle levels", unranked: true },
    ],
    hue: "#b5536a",
  },
  {
    slug: "rollbound",
    title: "Rollbound",
    tagline: "Roll poker hands, stack relics and crits, slay three bosses.",
    genre: "Dice roguelite",
    session: "15 to 40 minutes",
    description:
      "Rollbound is a free dice roguelite for phone and desktop. Roll five dice, lock and reroll for poker hands, and attack enemies that telegraph their next move. Enchant faces, stack relics and level up your hands across three acts, three bosses, the Endless, ten Ascension levels, eight classes and a daily run.",
    meta: "Free dice roguelite in your browser. Roll poker hands, lock and reroll, stack relics and crits across three acts and eight classes. No ads, no account.",
    canvasLabel: "Rollbound battle. Your hero faces the enemy at the top, with the enemy's next move above it; your five dice are in the tray below, with Reroll and Attack buttons.",
    how: [
      "Each turn you roll five dice. Tap a die to lock it, then Reroll the rest. Attack when you like the hand.",
      "DMG is the hand's Base plus the pips you used, times its Multiplier. Crits double it. Pairs are weak, Full House and Straights are strong, Five of a Kind is huge.",
      "The bubble over the enemy telegraphs its next move: attack, shield, burn, debuff and more. Armor absorbs hits until your next turn, but Pierce goes straight through, Drain heals the enemy and Steal takes your gold until you win it back.",
      "Elites, and later every enemy, can carry a trait such as Armored, Vampiric, Frenzied, Warded or Spiked. A trait makes the fight harder and pays more score and gold.",
      "After a battle choose your loot: a relic, an enchanted face, a Skill Book that levels a hand, or gold.",
      "Choose your path between battles: elites drop better loot, shops sell relics and potions, Rest Sites heal or forge a face, events offer a deal.",
      "Slay the boss of Act 3 to win, then push into the Endless. Every win unlocks an Ascension level, and bosses unlock new classes.",
    ],
    touch: "Tap dice to lock them. Tap Reroll or Attack. Tap the enemy for its attack pattern, your HP bar for the inventory, a relic or potion to read it. Tap a potion twice to drink it.",
    keys: "1 to 5 (or 6) lock a die, R rerolls, Space or Enter attacks, Q W E drink potions, B opens the inventory, I shows the enemy's attack pattern.",
    free: ["All eight classes, unlocked by playing", "25 relics, 8 face enchantments, 9 hands to level", "Ten Ascension levels and the Endless", "A daily run with a set class", "Your run is saved after every action"],
    saves: "Your run is saved after every action.",
    modes: [
      { id: "run", label: "Run", blurb: "Three acts, then the Endless" },
      daily("run"),
    ],
    hue: "#3c2f57",
  },
  {
    slug: "brickwild",
    title: "Brickwild",
    tagline: "Bounce, break, upgrade. A brick breaker that grows with you.",
    genre: "Brick breaker roguelite",
    session: "10 to 25 minutes",
    description:
      "Brickwild is a free brick breaker roguelite for phone and desktop. Clear a stage, pick an upgrade, and build a run of split balls, lasers and explosions against tougher walls and bosses.",
    meta: "Free brick breaker roguelite in your browser. Pick upgrades between stages, split balls, fire lasers and beat bosses as the walls grow. No ads.",
    canvasLabel: "Brickwild play field. Drag or use the arrow keys to move the paddle; tap or press Space to launch.",
    how: [
      "Move the paddle to keep the ball in play. Where the ball hits the paddle sets its angle.",
      "Clear every brick to finish a stage, then pick one of three upgrades.",
      "Steel bricks need several hits. Bomb bricks take their neighbours with them.",
      "Boss every fifth stage. Lose every ball and you lose a life.",
      "Clear stage 10 to unlock Difficulty 1. Ten difficulty levels each add a modifier and a score bonus. Achievements track your records.",
    ],
    touch: "Drag anywhere below the bricks to move the paddle. Tap to launch.",
    keys: "Arrow keys or A and D to move, Space to launch, or use the mouse.",
    free: ["Every upgrade can drop in any run", "Ten difficulty levels, all unlocked by playing", "1UP after every boss", "No paid continues, no ads"],
    saves: "Your run is saved at the start of each stage, so leaving partway through a stage starts that stage again.",
    modes: [{ id: "run", label: "Run", blurb: "Stages, upgrades, bosses" }, daily("stages")],
    hue: "#a35b2a",
  },
  {
    slug: "merge-isle",
    title: "Merge Isle",
    tagline: "Merge little buildings into palaces on a cosy 3D island.",
    genre: "3D merge and idle island builder",
    session: "2 minutes or 2 hours",
    description:
      "Merge Isle is a free, cosy 3D merge-and-idle island builder for phone and desktop. Drag two matching buildings together and they become the next one up: two Tents make a Hut, two Huts a Cabin, then Cottages, Windmills, Inns, Clock Towers, Manors, Lighthouses, Castles and Palaces, and past the Palace come endless Wonders. Every building earns coins every second, even while you are away. Spend coins on new buildings and on island upgrades: Better Tools, a Builder, a Harbor for faster crates, More Land and a Merge Crew that merges for you. Reach each island's goal building and sail on for Pearls, which buy perks that last forever, so the next island goes faster and the far islands come within reach. Every island has its own twist. For the long game, ships dock with orders for your buildings, every building earns mastery stars that raise all income for good, and each week brings a festival with a reward track that ends in a Tide Relic. Every day there is a tide shell to collect and three small tasks that pay Pearls, and a boat you send out for half an hour, four hours or overnight brings home curios: thirty collectibles in six sets, each set unlocking a bonus that lasts for good. Nothing is ever for sale. Island Rush is a five-minute daily on the same island for everyone.",
    meta: "Free cosy 3D merge and idle game in your browser. Merge Tents into Palaces and endless Wonders, sail between islands, earn while away. No ads.",
    canvasLabel: "Merge Isle island. A small 3D island with a grid of plots and little buildings sits in the sea. Coins, income and the island goal are at the top, the Build and Shop buttons at the bottom.",
    how: [
      "Drag a building onto the same building to merge them into the next one up. Two Tents make a Hut, two Huts make a Cabin, and so on up to the Palace and on into Wonders. You can also tap one building and then the other.",
      "Every building earns coins every second, and each level up earns about three times more. Tap a building for a few bonus coins.",
      "Press Build to buy a new building on an empty plot. Free crates also wash ashore every few seconds. When the island is full, merge to make room.",
      "The Shop has island upgrades: Better Tools raise all income, the Builder makes Build give bigger buildings, the Harbor brings crates faster, More Land opens new plots and a Merge Crew merges for you.",
      "A golden gull flies over now and then. Catch it for 30 seconds of double income.",
      "Each island has a goal building shown at the top. Build it, then sail on whenever you like. The longer you stay and the more you earn, the more Pearls the sail pays.",
      "Pearls buy perks that last forever: more income, faster crates, luckier crates, a head start and longer earnings while you are away. Every island after the first has its own twist.",
      "Once you build a Cottage, ships dock with orders. Open Orders to ship a building they want: it leaves your island for a big pile of coins, and Pearls for the bigger ones.",
      "Merging into the same building 10, 50 and 250 times earns it mastery stars, shown in the Building book. Every star raises all income 2% for good.",
      "Every week has a festival with a featured building. Your merges and orders fill its reward track with Pearls, crates and golden gulls, and the last reward is a Tide Relic: +10% income for good.",
      "Island Rush is the daily: five minutes on one island, the same island for everyone today, no perks. Earn as many coins as you can.",
    ],
    touch: "Drag a building onto a matching one to merge. Tap a building to pick it up and tap another plot to put it down. Tap the golden gull to catch it.",
    keys: "Arrow keys move the cursor, Enter or Space picks up and puts down, B builds, U opens the shop, G catches the gull, T taps for coins, S sails on, K opens the perks, O opens the orders and the festival, Escape or P pauses.",
    free: ["Twelve buildings from Tent to Palace, then endless Wonders", "Five island upgrades and six permanent Pearl perks", "Islands with their own twists, and no last island", "Ship orders, mastery stars and a weekly festival with no paid track", "Earns while you are away, for up to a day with perks", "A five-minute Island Rush every day", "Your islands are saved every few seconds"],
    needs: "Merge Isle needs WebGL graphics, which every current browser has; if the game says it cannot start, turn on hardware acceleration or try another browser.",
    saves: "Your island is saved every few seconds and after every merge, so you can close the tab and come back to the coins it earned while you were away.",
    modes: [
      { id: "run", label: "Island", blurb: "Merge, earn and sail on, forever" },
      { id: "daily", label: "Island Rush", blurb: "Five minutes, same island for everyone today" },
    ],
    hue: "#1f5a73",
  },
];

export function gameBySlug(slug: string): GameInfo {
  const g = games.find((x) => x.slug === slug);
  if (!g) throw new Error(`unknown game ${slug}`);
  return g;
}
