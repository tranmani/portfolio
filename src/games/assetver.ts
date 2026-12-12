import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { publicDir } from "astro:config/server";

/**
 * Adds a short hash of a public file's contents to its URL, read at build
 * time. Covers and share pictures keep their file names, and browsers keep
 * them for hours, so without this a redrawn cover would stay old for anyone
 * who has seen the page before. A new picture gets a new URL and shows at
 * once; an unchanged one keeps its URL and stays cached.
 */
const seen = new Map<string, string>();

export function versioned(path: string): string {
  const hit = seen.get(path);
  if (hit !== undefined) return hit;
  let out = path;
  try {
    const bytes = readFileSync(new URL(path.replace(/^\//, ""), publicDir));
    out = `${path}?v=${createHash("sha1").update(bytes).digest("hex").slice(0, 10)}`;
  } catch {
    // A missing file keeps its plain URL; the page still builds.
  }
  seen.set(path, out);
  return out;
}
