import type { APIRoute, GetStaticPaths } from "astro";
import { games, gameBySlug } from "../../games/catalog";

/**
 * One web app manifest per game. "Add to Home Screen" on a game page then opens
 * that game on its own, full screen, with no browser bar: the only way to hide
 * the address bar on an iPhone, where Safari has no Fullscreen API.
 */
export const getStaticPaths: GetStaticPaths = () => games.map((g) => ({ params: { slug: g.slug } }));

export const GET: APIRoute = ({ params }) => {
  const g = gameBySlug(String(params.slug));
  const body = {
    name: g.title,
    short_name: g.title,
    description: g.tagline,
    id: `/games/${g.slug}`,
    start_url: `/games/${g.slug}`,
    scope: `/games/${g.slug}`,
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: g.hue,
    theme_color: g.hue,
    // Made per game by scripts/game-icons.py. The maskable files shrink the art into the
    // safe circle that Android's round launchers keep, over a blurred copy that fills the edge.
    icons: [192, 512].flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/games/icons/${g.slug}-${size}${purpose === "maskable" ? "-maskable" : ""}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/manifest+json" } });
};
