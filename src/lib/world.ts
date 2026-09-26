import type { Character } from "./types";
import { emptyTreasures, type EquippedTreasures } from "./treasures";
import type { Ambience } from "./living";

export type Swatch = {
  id: string;
  name: string;
  color: string;
  milestones: number;
  visits?: number;
};
export const palettes: Swatch[] = [
  { id: "rose", name: "Strawberry milk", color: "#f5a4c5", milestones: 0 },
  { id: "lilac", name: "Lavender dream", color: "#b9a1e6", milestones: 0 },
  { id: "sky", name: "Cloud nine", color: "#9bd6e7", milestones: 1 },
  { id: "mint", name: "Matcha fairy", color: "#aed8be", milestones: 2 },
  { id: "peach", name: "Peach sunrise", color: "#f5bd94", milestones: 3 },
];
export const setups = [
  {
    id: "cozy",
    name: "Cozy gamer",
    milestones: 0,
    description: "Your first pastel gaming corner.",
  },
  {
    id: "duo",
    name: "Double the dream",
    milestones: 1,
    description: "Dual screens + a glowing PC tower.",
  },
  {
    id: "streamer",
    name: "Angel is live",
    milestones: 3,
    description: "Dual screens, mic, ring light + ON AIR sign.",
  },
  {
    id: "celestial",
    name: "Celestial studio",
    milestones: 6,
    description: "Triple screens + a starry streaming studio.",
  },
] as const;
export const decorations = [
  { id: "hearts", name: "Heart to heart", milestones: 0 },
  { id: "clouds", name: "Cloud club", milestones: 2 },
  { id: "stars", name: "Starlight suite", milestones: 4 },
  { id: "galaxy", name: "Moonlight magic", milestones: 8 },
] as const;
export const accessories = [
  { id: "bow", name: "Little bow", milestones: 0, visits: 0 },
  { id: "headphones", name: "Player two", milestones: 1, visits: 0 },
  { id: "flower", name: "Bloom buddy", milestones: 0, visits: 3 },
  { id: "crown", name: "Tiny royalty", milestones: 5, visits: 0 },
  { id: "star", name: "Seven little hellos", milestones: 0, visits: 7 },
] as const;
export const skinTones = ["#f9dcc4", "#eec09f", "#ce916b", "#a66c49", "#70452f"] as const;
export const hairColors = [
  "#503333",
  "#231f30",
  "#a1663f",
  "#e6ba72",
  "#e8a8cf",
  "#aaa0e5",
] as const;
export const pieceNames = {
  bed: "Bed",
  desk: "Gaming desk",
  rug: "Rug",
  plant: "Plant",
  seat: "Pouf",
  avatar: "Your avatar",
  companion: "Companion",
  treasure: "Treasure stand",
} as const;
export type Piece = keyof typeof pieceNames;
export type Placement = { x: number; z: number; turn: number };
export type RoomConfig = {
  ambience: Ambience;
  treasures: EquippedTreasures;
  palette: string;
  setup: (typeof setups)[number]["id"];
  decor: (typeof decorations)[number]["id"];
  avatar: {
    skin: string;
    hair: string;
    style: "long" | "bob" | "buns";
    outfit: string;
    accessory: "bow" | "headphones";
  };
  companion: {
    character: Character;
    color: string;
    accessory: (typeof accessories)[number]["id"];
    name: string;
  };
  layout: Record<Piece, Placement>;
};
export const defaultRoom: RoomConfig = {
  ambience: "auto",
  treasures: { ...emptyTreasures },
  palette: "rose",
  setup: "cozy",
  decor: "hearts",
  avatar: {
    skin: skinTones[0],
    hair: hairColors[0],
    style: "long",
    outfit: "lilac",
    accessory: "headphones",
  },
  companion: { character: "kitty", color: "rose", accessory: "bow", name: "Mochi" },
  layout: {
    bed: { x: -1.8, z: -0.65, turn: 0 },
    desk: { x: 1.05, z: -1.95, turn: 0 },
    rug: { x: 0.15, z: 1.15, turn: 0 },
    plant: { x: -2.25, z: 2.1, turn: 0 },
    seat: { x: 2.15, z: 1.9, turn: 0 },
    avatar: { x: 0.05, z: 0.9, turn: 0 },
    companion: { x: 1.05, z: 1.35, turn: 0 },
    treasure: { x: -1.3, z: 1.65, turn: 0 },
  },
};
export type RoomState = {
  config: RoomConfig;
  revision: number;
  visits: number;
  claimedToday: boolean;
  day: string;
  milestones: number;
  mendedCount?: number;
};
export const wishCategories = ["together", "treat", "dream"] as const;
export type Wish = {
  id: string;
  text: string;
  category: (typeof wishCategories)[number];
  status: "waiting" | "planned" | "fulfilled";
  from: "angel" | "owner";
  note: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
};
export const dailyMessages = [
  "A soft landing, a cozy room, and a whole lot of love. Welcome home.",
  "Player one has arrived. Your little world is brighter with you in it.",
  "You don't have to do anything extraordinary to be someone extraordinary.",
  "Today's side quest: do one little thing that makes you smile.",
  "A tiny reminder from a tiny friend: you are so very loved.",
  "Saving a little sunshine for you. Take as much as you need.",
  "Your pace. Your space. Your perfectly lovely little universe.",
];
export function dailyMessage(day: string) {
  const index = [...day].reduce((sum, char) => sum + char.charCodeAt(0), 0) % dailyMessages.length;
  return dailyMessages[index];
}
export function unlocked(
  item: { milestones: number; visits?: number },
  milestones: number,
  visits: number,
) {
  return milestones >= item.milestones && visits >= (item.visits || 0);
}
export function unlockLabel(item: { milestones: number; visits?: number }) {
  return item.visits
    ? `${item.visits} daily hellos`
    : `${item.milestones} sparkle milestone${item.milestones === 1 ? "" : "s"}`;
}
export function paletteColor(id: string) {
  return palettes.find((item) => item.id === id)?.color || palettes[0].color;
}

// Footprints include the gaming chair. Rugs and little characters may overlap furniture.
export const footprints: Record<Piece, [number, number]> = {
  bed: [1.52, 2.32],
  desk: [2.6, 1.9],
  rug: [2.25, 1.75],
  plant: [0.65, 0.65],
  seat: [0.85, 0.85],
  avatar: [0.75, 0.65],
  companion: [1.35, 0.65],
  treasure: [0.95, 0.95],
};
export function layoutProblem(layout: RoomConfig["layout"], hasTreasure = false): string | null {
  const pieces = Object.keys(pieceNames) as Piece[];
  const rectangles = pieces.map((piece) => {
    const p = layout[piece];
    const [w, d] = footprints[piece];
    const [width, depth] = p.turn % 2 ? [d, w] : [w, d];
    return {
      piece,
      minX: p.x - width / 2,
      maxX: p.x + width / 2,
      minZ: p.z - depth / 2,
      maxZ: p.z + depth / 2,
    };
  });
  for (const rect of rectangles) {
    if (rect.minX < -2.95 || rect.maxX > 2.95 || rect.minZ < -2.95 || rect.maxZ > 2.95)
      return `Keep the ${pieceNames[rect.piece].toLowerCase()} inside the room.`;
  }
  const solids = rectangles.filter((r) =>
    ["bed", "desk", "plant", "seat", ...(hasTreasure ? ["treasure"] : [])].includes(r.piece),
  );
  for (let i = 0; i < solids.length; i++)
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i],
        b = solids[j];
      if (
        a.minX < b.maxX - 0.02 &&
        a.maxX > b.minX + 0.02 &&
        a.minZ < b.maxZ - 0.02 &&
        a.maxZ > b.minZ + 0.02
      )
        return `Give the ${pieceNames[a.piece].toLowerCase()} and ${pieceNames[b.piece].toLowerCase()} a little space.`;
    }
  return null;
}
