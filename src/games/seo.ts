import type { GameInfo } from "./catalog";

/**
 * What the games pages tell search engines and AI answer engines: the page
 * title, the share picture, the facts block, the questions people ask and the
 * JSON-LD that says the same things in a machine-readable form. Everything is
 * derived from the catalog, so the page text and the structured data agree.
 */

/** The date the games went public, for datePublished. */
export const GAMES_PUBLISHED = "2026-12-12";

export const gamePath = (slug: string): string => `/games/${slug}/`;
export const ogImagePath = (slug: string): string => `/games/og/${slug}.jpg`;
export const OG_LIBRARY = "/games/og/games.jpg";
export const OG_SIZE = { width: 1200, height: 630 } as const;

/** Search results cut titles at about 60 characters, so the longer phrase is used only when it fits. */
export function gameTitle(game: GameInfo): string {
  const genre = game.genre.toLowerCase();
  const long = `${game.title} - free ${genre} game, play online`;
  if (long.length <= 60) return long;
  const mid = `${game.title} - free ${genre} game`;
  return mid.length <= 60 ? mid : `${game.title} - free ${genre}`;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const numberWord = (n: number): string => WORDS[n] ?? String(n);

/** "A", "A and B", "A, B and C". */
export const listWords = (items: readonly string[]): string =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Modes with a score table; a mode that counts stars instead has none. */
export const rankedModes = (game: GameInfo) => game.modes.filter((m) => !m.unranked);

export const modeList = (game: GameInfo): string => game.modes.map((m) => `${m.label} (${m.blurb.toLowerCase()})`).join(", ");

export interface Fact {
  term: string;
  detail: string;
}

export function gameFacts(game: GameInfo): Fact[] {
  return [
    { term: "Genre", detail: game.genre },
    { term: "Run length", detail: game.session },
    { term: "Price", detail: "Free. No ads, no account, no in-app purchases." },
    { term: "Plays on", detail: `Phone, tablet and desktop, in Safari, Chrome, Firefox or Edge. Nothing to install.${game.needs ? ` ${game.needs}` : ""}` },
    { term: "Modes", detail: game.modes.map((m) => m.label).join(", ") },
    { term: "Saves", detail: `Automatic, in this browser on this device, unless the browser blocks site storage. ${game.saves}` },
  ];
}

export interface Faq {
  q: string;
  a: string;
}

export function gameFaq(game: GameInfo, online: boolean): Faq[] {
  const t = game.title;
  const howTo = game.how.slice(0, 2).join(" ");
  const faq: Faq[] = [
    {
      q: `Is ${t} free?`,
      a: `Yes. ${t} is free to play in your browser, with no ads, no account and no in-app purchases. ${game.free.join(". ")}.`,
    },
    {
      q: `Can I play ${t} on my phone?`,
      a: `Yes. ${t} is made for phones first and runs in Safari and Chrome on iPhone and Android. It plays just as well on a desktop with a keyboard or a mouse. Tap the full screen button, or add the page to your home screen to play it like an app.${game.needs ? ` ${game.needs}` : ""}`,
    },
    { q: `How do I play ${t}?`, a: howTo },
    {
      q: `How long is a game of ${t}?`,
      a: `A typical run lasts ${game.session}. Modes: ${modeList(game)}.`,
    },
    {
      q: `Does ${t} save my progress?`,
      a: `Yes, automatically. ${game.saves}${game.modes.some((m) => m.id === "daily") ? " A Daily run can be picked up again until the end of the next day (UTC); after that it closes." : ""}${game.modes.some((m) => m.id === "weekly") ? " A Weekly run can be picked up again until the end of the Monday after its week (UTC)." : ""} Unlocks and records are kept too. Saves stay in this browser on this device and do not sync to another one. If the browser blocks site storage, as some private windows do, or its storage is full, the game still plays but cannot save.`,
    },
    { q: `Is there a ${t} leaderboard?`, a: leaderboardAnswer(game, online) },
  ];
  return faq;
}

function leaderboardAnswer(game: GameInfo, online: boolean): string {
  const ranked = rankedModes(game);
  const labels = listWords(ranked.map((m) => m.label));
  const each = ranked.length > 1 ? "each have" : "has";
  const parts = [online ? `Yes. ${labels} ${each} a world top 20 and your own top ten on this device.` : `Yes. ${labels} ${each === "has" ? "keeps" : "each keep"} your own top ten on this device.`];
  const unranked = game.modes.filter((m) => m.unranked);
  if (unranked.length > 0) parts.push(`${listWords(unranked.map((m) => m.label))} counts stars instead of scores, so it has no leaderboard.`);
  if (online) parts.push("Posting to the world board is optional: pick a nickname after a run, no account needed.");
  if (ranked.some((m) => m.id === "daily")) parts.push("Daily is its own mode, the same for everyone that day, and its board resets at midnight UTC.");
  if (ranked.some((m) => m.id === "weekly")) parts.push("Weekly is the same for everyone that week, and its board resets on Monday at midnight UTC.");
  return parts.join(" ");
}

/** The library page's questions; the leaderboard answer depends on whether world boards are on. */
export const libraryFaq = (online: boolean): Faq[] => [
  {
    q: "Are these games really free?",
    a: "Yes. Every game is free to play in the browser, with no ads, no account and no in-app purchases. The things mobile games usually sell, such as revives, rerolls, undo, characters and skins, are earned by playing.",
  },
  {
    q: "Do they work on iPhone and Android?",
    a: "Yes. Each game is built for a phone screen first and runs in Safari and Chrome, with a full screen button. They also play on a desktop with a keyboard or a mouse.",
  },
  {
    q: "Do I need to install anything or make an account?",
    a: "No. Open a game and play. Your progress is saved in your browser on that device.",
  },
  {
    q: "Is there a leaderboard?",
    a: online
      ? "Yes. Every scored mode has a world top 20 you can post to with a nickname, and your own top ten on your device. Each game also has a Daily mode that is the same for everyone that day."
      : "Yes. Every scored mode keeps your own top ten on your device. Each game also has a Daily mode that is the same for everyone that day.",
  },
];

const faqNode = (faq: Faq[], id: string) => ({
  "@type": "FAQPage",
  "@id": id,
  mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

const crumbs = (home: string, items: { name: string; url: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", url: home }, ...items].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })),
});

/** The JSON-LD for one game page: the page, the game, its breadcrumb and its questions. */
export function gameGraph(game: GameInfo, home: string, online: boolean) {
  const url = new URL(gamePath(game.slug), home).toString();
  const image = new URL(ogImagePath(game.slug), home).toString();
  const library = new URL("/games/", home).toString();
  return {
    page: {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: gameTitle(game),
      description: game.meta,
      inLanguage: "en",
      isPartOf: { "@id": `${home}#website` },
      about: { "@id": `${url}#game` },
      primaryImageOfPage: { "@type": "ImageObject", url: image, ...OG_SIZE },
      breadcrumb: crumbs(home, [
        { name: "Games", url: library },
        { name: game.title, url },
      ]),
    },
    extra: [
      {
        "@context": "https://schema.org",
        "@type": "VideoGame",
        "@id": `${url}#game`,
        name: game.title,
        description: game.description,
        abstract: game.tagline,
        url,
        image,
        genre: game.genre,
        gamePlatform: ["Web browser", "iOS (Safari)", "Android (Chrome)", "Windows", "macOS", "Linux"],
        applicationCategory: "GameApplication",
        operatingSystem: "Any (runs in a web browser)",
        playMode: "https://schema.org/SinglePlayer",
        numberOfPlayers: { "@type": "QuantitativeValue", value: 1 },
        inLanguage: "en",
        isAccessibleForFree: true,
        datePublished: GAMES_PUBLISHED,
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR", availability: "https://schema.org/InStock", url },
        author: { "@id": `${home}#person` },
        publisher: { "@id": `${home}#person` },
        keywords: [game.genre, "free game", "browser game", "mobile game", "no ads", ...game.modes.map((m) => m.label)].join(", "),
      },
      { "@context": "https://schema.org", ...faqNode(gameFaq(game, online), `${url}#faq`) },
    ],
  };
}

/** The JSON-LD for the library page. */
export function libraryGraph(games: readonly GameInfo[], home: string, title: string, description: string, online: boolean) {
  const url = new URL("/games/", home).toString();
  return {
    page: {
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      url,
      name: title,
      description,
      inLanguage: "en",
      isPartOf: { "@id": `${home}#website` },
      primaryImageOfPage: { "@type": "ImageObject", url: new URL(OG_LIBRARY, home).toString(), ...OG_SIZE },
      breadcrumb: crumbs(home, [{ name: "Games", url }]),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: games.length,
        itemListElement: games.map((g, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: new URL(gamePath(g.slug), home).toString(),
          name: g.title,
        })),
      },
    },
    extra: [{ "@context": "https://schema.org", ...faqNode(libraryFaq(online), `${url}#faq`) }],
  };
}
