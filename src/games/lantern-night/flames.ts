/**
 * Flame colours: looks for a keeper's light and lantern, never power. The
 * mastery track opens three per keeper (levels 5, 15 and 25), for that keeper
 * only. The lantern calendar opens four more, for every keeper (calendar.ts).
 */
export type FlameId = "lamp" | "rose" | "moon" | "jade" | "dawn" | "violet" | "frost" | "gold";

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
];

export const flameById = (id: string): Flame | undefined => FLAMES.find((f) => f.id === id);
