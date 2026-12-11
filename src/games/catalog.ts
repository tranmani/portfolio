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
  /** For search results and link previews. */
  description: string;
  canvasLabel: string;
  how: string[];
  touch: string;
  keys: string;
  free: string[];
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
    tagline: "Hold the light until dawn against a swarm of shadows.",
    genre: "Arena survival",
    session: "5 to 15 minutes",
    description:
      "Lantern Night is a free arena survival game for phone and desktop. Move, and your lantern fights on its own; pick an upgrade every level and survive fifteen minutes of shadows until dawn.",
    canvasLabel: "Lantern Night play field. Move with a finger or the arrow keys; your weapons fire on their own.",
    how: [
      "Move. Your weapons aim and fire on their own.",
      "Shadows drop sparks. Collect them to level up, then pick one of three upgrades.",
      "Up to five weapons and five charms. Max a weapon and its charm to awaken it.",
      "Bosses rise at five and ten minutes. At fifteen the Eclipse comes: beat it to bring the dawn, then keep going if you dare.",
      "See the dawn to open the next moon: ten harder nights, each worth more points.",
    ],
    touch: "Put a finger down anywhere and drag: the stick appears under your thumb.",
    keys: "WASD or the arrow keys to move. P or Escape to pause.",
    free: ["All five keepers playable from the first run", "A free second wind every run", "Three free rerolls per run", "No energy, no timers, no ads"],
    modes: [{ id: "dusk", label: "Dusk to dawn", blurb: "Survive 15 minutes" }, daily("night"), { id: "endless", label: "Endless night", blurb: "Starts harder, never ends" }],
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
    canvasLabel: "Deepwell dungeon floor. Swipe or use the arrow keys to move one tile; bump a monster to attack it.",
    how: [
      "Everything moves when you move. Bump into a monster to hit it.",
      "Red tiles will be hit after your next step, and the number says how hard. Fuses, charges and summons show too.",
      "Take the stairs to go deeper and pick a perk. Every fifth floor is a boss that drops a relic.",
      "Shops wait after each boss and on the second floor of each act. Death is permanent; the run saves after every step.",
      "Three heroes, each with an ability. Win to open Pressure, ten levels of harder dives worth more points. Beat the Well Heart to enter the endless Abyss.",
    ],
    touch: "Swipe in a direction, or tap a tile next to you. Tap yourself or Wait to pass a turn. Tap a far monster to read it. Tap the top bar to see your build.",
    keys: "Arrow keys or WASD to move, Space to wait, Q for your ability, 1 to 6 to use an item, I for your build.",
    free: ["All three heroes from the start", "Every perk, relic and pressure level is earned by playing", "Your run is saved after every step", "No paid revives, no energy"],
    modes: [{ id: "dive", label: "Dive", blurb: "Pick a hero and a pressure" }, daily("dungeon")],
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
    canvasLabel: "Bloom Drop board with five columns. Tap a column or press 1 to 5 to drop the next seed.",
    how: [
      "Tap a column to drop the next seed into it.",
      "Matching seeds that touch merge into one twice as big. A seed touching two or three matches merges with all of them at once.",
      "Merges that land next to more matches chain. Chains score much more.",
      "The game ends when the seed has nowhere to go.",
      "Grow a 512 to open Wild garden: weeds push up from below, and only a merge next to a weed clears it.",
    ],
    touch: "Tap a column. Tap a tool, then a tile, to use it.",
    keys: "Left and right to aim, Space or Enter to drop, 1 to 5 for a column, U to undo, X to swap, S for the shovel.",
    free: ["Undo, swap and shovel tools, earned by playing", "Zen mode with unlimited undo", "Wild garden and twelve feats, opened by playing", "Your board is saved, carry on any time"],
    modes: [
      { id: "classic", label: "Classic", blurb: "The full game" },
      daily("seeds"),
      { id: "zen", label: "Zen", blurb: "Unlimited undo, no pressure" },
      { id: "wild", label: "Wild garden", blurb: "Weeds grow from below" },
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
      "Petal Grid is a free block placement puzzle for phone and desktop. Drag shapes onto an eight by eight garden, fill rows and columns to clear them, and build combo streaks.",
    canvasLabel: "Petal Grid garden, eight by eight. Drag a shape from the tray onto the garden.",
    how: [
      "Drag a shape from the tray onto the garden.",
      "Fill a whole row or column to clear it. Clear several at once for a big bonus.",
      "Clear lines on turns in a row to build a streak multiplier.",
      "The game ends when none of the shapes in the tray fit.",
      "Garden trail has 60 puzzle gardens. Clear every golden petal with full lines, in as few shapes as you can, for up to three stars.",
    ],
    touch: "Drag a shape. It floats above your finger so you can see where it lands.",
    keys: "1 to 3 to pick a shape, arrow keys to move it, Enter to place, R to rotate, U to undo and N for new shapes, each with a charge.",
    free: ["Rotate, refresh and undo charges, earned by clearing", "Zen mode where you can always rotate", "All 60 trail gardens, opened one by one as you play", "Your garden is saved between visits"],
    modes: [
      { id: "classic", label: "Classic", blurb: "The full game" },
      daily("shapes"),
      { id: "zen", label: "Zen", blurb: "Free rotation, calm pace" },
      { id: "trail", label: "Garden trail", blurb: "Sixty puzzle gardens" },
    ],
    hue: "#b5536a",
  },
  {
    slug: "orbit-leap",
    title: "Orbit Leap",
    tagline: "One tap to let go. Catch the next orbit or drift into the dark.",
    genre: "One-tap arcade",
    session: "1 to 10 minutes",
    description:
      "Orbit Leap is a free one-tap arcade game for phone and desktop. Circle a planet, let go at the right moment, catch the next orbit and climb through a galaxy that keeps getting stranger.",
    canvasLabel: "Orbit Leap space field. Tap, click or press Space to let go of the planet you are circling.",
    how: [
      "You circle a planet on your own. Tap to let go and fly straight ahead.",
      "Pass close to the next planet to be caught by its orbit. Skim the edge of its ring for a perfect.",
      "Perfects in a row build a multiplier. Stars along the way are worth extra.",
      "Planets start to move, shrink and spin the other way the higher you climb.",
      "Reach planet 60 to open Deep start, which begins in the Ember reach. Past planet 130 lie two far zones where orbits hold you for barely one lap.",
    ],
    touch: "Tap anywhere.",
    keys: "Space, Enter or a click.",
    free: ["Every ship trail free to pick", "A free second chance every run", "Deep start and twelve feats, opened by playing", "No ads between runs, ever"],
    modes: [{ id: "climb", label: "Climb", blurb: "How high can you go" }, daily("galaxy"), { id: "deep", label: "Deep start", blurb: "Begin at planet 60" }],
    hue: "#1f4e6b",
  },
  {
    slug: "brickwild",
    title: "Brickwild",
    tagline: "Bounce, break, upgrade. A brick breaker that grows with you.",
    genre: "Brick breaker roguelite",
    session: "10 to 25 minutes",
    description:
      "Brickwild is a free brick breaker roguelite for phone and desktop. Clear a stage, pick an upgrade, and build a run of split balls, lasers and explosions against tougher walls and bosses.",
    canvasLabel: "Brickwild play field. Drag or use the arrow keys to move the paddle; tap or press Space to launch.",
    how: [
      "Move the paddle to keep the ball in play. Where the ball hits the paddle sets its angle.",
      "Clear every brick to finish a stage, then pick one of three upgrades.",
      "Steel bricks need several hits. Bomb bricks take their neighbours with them.",
      "A boss waits every fifth stage. Lose every ball and you lose a heart.",
      "Clear stage 10 to open Heat 1. Ten heats each add a rule and pay more per stage. The Journal keeps your feats and records.",
    ],
    touch: "Drag anywhere below the bricks to move the paddle. Tap to launch.",
    keys: "Arrow keys or A and D to move, Space to launch, or use the mouse.",
    free: ["Every upgrade can turn up in any run", "Ten heat levels, all opened by playing", "An extra heart every five stages", "No paid continues, no ads"],
    modes: [{ id: "run", label: "Run", blurb: "Stages, upgrades, bosses" }, daily("stages")],
    hue: "#a35b2a",
  },
];

export function gameBySlug(slug: string): GameInfo {
  const g = games.find((x) => x.slug === slug);
  if (!g) throw new Error(`unknown game ${slug}`);
  return g;
}
