import type { APIRoute } from "astro";
import base from "../lib/llms-base.md?raw";
import { games } from "../games/catalog";
import { gamePath, listWords, modeList, rankedModes } from "../games/seo";
import { SCORES_API } from "../games/core/online";

/**
 * /llms.txt, the plain-text summary that AI answer engines read. The profile
 * part is hand-written in src/lib/llms-base.md; the games part is built from
 * the catalog, so a new game or mode shows up here without a second edit.
 */
export const GET: APIRoute = ({ site }) => {
  const home = site!.toString();
  const list = games
    .map((g) => `- [${g.title}](${new URL(gamePath(g.slug), home)}): ${g.genre.toLowerCase()}. ${g.meta} Run length: ${g.session}. Modes: ${modeList(g)}.${g.modes.length > rankedModes(g).length ? ` Leaderboards for ${listWords(rankedModes(g).map((m) => m.label))} only.` : ""}`)
    .join("\n");
  const section = `## Free browser games he made

All free, no ads, no account and no in-app purchases. Built for phones first, also playable on desktop. Progress saves in the browser. Each game has a Daily mode that is the same for everyone that day, and every scored mode has ${SCORES_API !== "" ? "a world top 20 and " : ""}a top ten on the player's device.

- [Game library](${new URL("/games/", home)}): all the games on one page.
${list}
`;
  // The games go before the Links list, so the links stay last.
  const at = base.indexOf("\n## Links");
  const body = at < 0 ? `${base.trimEnd()}\n\n${section}` : `${base.slice(0, at).trimEnd()}\n\n${section}${base.slice(at)}`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
};
