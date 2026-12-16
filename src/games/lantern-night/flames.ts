/**
 * Flame colours: looks for a keeper's light and lantern, never power. The
 * mastery track opens three per keeper (levels 5, 15 and 25), for that keeper
 * only. Later tracks may open more.
 */
export type FlameId = "lamp" | "rose" | "moon" | "jade";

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
];

export const flameById = (id: string): Flame | undefined => FLAMES.find((f) => f.id === id);
