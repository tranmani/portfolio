// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// The games report their build to Beacon (src/games/core/telemetry.ts): the
// build date as the version and the commit Vercel built as the build.
const builtOn = new Date().toISOString().slice(0, 10).replaceAll("-", ".");
const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);

// https://astro.build/config
export default defineConfig({
  site: "https://tranmani.com",
  integrations: [sitemap()],
  // "always" inlined ~60KB into every page and made it uncacheable, which buys a
  // cold Lighthouse run and taxes every repeat visit and every navigation. "auto"
  // inlines only what is small enough to be worth it and leaves the rest to the
  // browser cache. /_astro gets Vercel's default revalidating cache, not a year:
  // Cloudflare sits in front, and a year-long header also covered 404s, so one
  // request in the seconds a deploy goes live stored a 404 for a game script.
  build: { inlineStylesheets: "auto" },
  vite: {
    define: {
      __GAMES_VERSION__: JSON.stringify(builtOn),
      __GAMES_BUILD__: JSON.stringify(commit),
    },
  },
});
