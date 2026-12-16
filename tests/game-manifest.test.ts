import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { games } from "../src/games/catalog";
import { GET } from "../src/pages/games/[slug].webmanifest";

type Icon = { src: string; sizes: string; type: string; purpose: string };

async function manifest(slug: string): Promise<{ id: string; start_url: string; icons: Icon[] }> {
  const res = await (GET as unknown as (ctx: { params: { slug: string } }) => Response | Promise<Response>)({ params: { slug } });
  return res.json();
}

describe("game web app manifests", () => {
  it("give every game its own home screen icons, at both sizes and for round launchers", async () => {
    for (const g of games) {
      const m = await manifest(g.slug);
      expect(m.id).toBe(m.start_url);
      for (const size of ["192x192", "512x512"]) {
        for (const purpose of ["any", "maskable"]) {
          const icon = m.icons.find((i) => i.sizes === size && i.purpose === purpose);
          expect(icon, `${g.slug} ${size} ${purpose}`).toBeDefined();
          expect(icon!.src).toContain(g.slug);
          expect(existsSync(`public${icon!.src}`), icon!.src).toBe(true);
        }
      }
    }
  });
});
