/**
 * Flame colours: looks for a keeper's light and lantern, never power. The
 * mastery track opens three per keeper (levels 5, 15 and 25), for that keeper
 * only. The lantern calendar opens four more, for every keeper (calendar.ts), and
 * each season's fifteenth tier opens its month's flame, also for every keeper (season.ts).
 */
export type FlameId = "lamp" | "rose" | "moon" | "jade" | "dawn" | "violet" | "frost" | "gold" | "ember" | "tide" | "bloom" | "storm" | "moss" | "crimson";

export interface Flame {
  id: FlameId;
  name: string;
  /** The light's colour, as a CSS hex value. */
  color: string;
}

export const FLAMES: Flame[] = [
  { id: "lamp", name: "Lamplight", color: "#ffc870" },
  { id: "rose", name: "Rose flame", color: "#ff8fb0" },
  { id: "moon", name: "Moonlight", color: "#b8d4ff" },
  { id: "jade", name: "Jade flame", color: "#6fe3b4" },
  { id: "dawn", name: "Dawn flame", color: "#ffa77a" },
  { id: "violet", name: "Violet flame", color: "#c9a6ff" },
  { id: "frost", name: "Frost flame", color: "#dff4ff" },
  { id: "gold", name: "Gold flame", color: "#ffe066" },
  { id: "ember", name: "Ember flame", color: "#ff7a3d" },
  { id: "tide", name: "Tide flame", color: "#5ad1e6" },
  { id: "bloom", name: "Bloom flame", color: "#f6a8e0" },
  { id: "storm", name: "Storm flame", color: "#a3adff" },
  { id: "moss", name: "Moss flame", color: "#a8c66c" },
  { id: "crimson", name: "Crimson flame", color: "#ff8a9c" },
];

export const flameById = (id: string): Flame | undefined => FLAMES.find((f) => f.id === id);
