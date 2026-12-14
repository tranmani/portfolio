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
  // immutable browser cache on /_astro (vercel.json). Vercel sends that header on
  // 404s too, so Cloudflare, which sits in front, gets its own 5-minute limit:
  // a 404 caught while a deploy goes live must not stay stored for a year.
  build: { inlineStylesheets: "auto" },
  vite: {
    define: {
      __GAMES_VERSION__: JSON.stringify(builtOn),
      __GAMES_BUILD__: JSON.stringify(commit),
    },
  },
});
