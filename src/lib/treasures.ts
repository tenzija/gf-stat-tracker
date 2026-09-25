export const rarityBands = [
  { id: "sweet", name: "Sweet", firstTier: 1, color: "#b17d92", rank: 0 },
  { id: "rare", name: "Rare", firstTier: 4, color: "#508ca9", rank: 1 },
  { id: "epic", name: "Epic", firstTier: 8, color: "#9a67b7", rank: 2 },
  { id: "legendary", name: "Legendary", firstTier: 12, color: "#ad7c35", rank: 3 },
  { id: "mythic", name: "Mythic", firstTier: 20, color: "#c1598e", rank: 4 },
  { id: "celestial", name: "Celestial", firstTier: 40, color: "#6688ac", rank: 5 },
] as const;
export type Rarity = (typeof rarityBands)[number];
const designs = [
  {
    slot: "room",
    model: "lamp",
    name: "Strawberry nightlight",
    description: "A little strawberry lantern for cozy evenings.",
    icon: "🍓",
  },
  {
    slot: "companion",
    model: "cape",
    name: "Ribbon daydream",
    description: "A soft bow cape for your tiny best friend.",
    icon: "🎀",
  },
  {
    slot: "room",
    model: "planter",
    name: "Pocket love garden",
    description: "A heart-shaped garden, always in bloom.",
    icon: "🌷",
  },
  {
    slot: "companion",
    model: "glasses",
    name: "Stardust spectacles",
    description: "A pair of golden, starry little spectacles.",
    icon: "✨",
  },
  {
    slot: "room",
    model: "musicbox",
    name: "Moonbeam music box",
    description: "A keepsake box with a floating crescent moon.",
    icon: "🌙",
  },
  {
    slot: "companion",
    model: "wings",
    name: "Fairy bloom wings",
    description: "Delicate petal wings with a sparkling center.",
    icon: "🧚",
  },
  {
    slot: "room",
    model: "fountain",
    name: "Crystal wishing fountain",
    description: "A tiered fountain of pastel crystal droplets.",
    icon: "💎",
  },
  {
    slot: "companion",
    model: "tiara",
    name: "Princess prism tiara",
    description: "A five-point tiara set with tiny crystal gems.",
    icon: "👑",
  },
  {
    slot: "room",
    model: "hologram",
    name: "Hologram heart projector",
    description: "A luminous pixel heart above a miniature projector.",
    icon: "💗",
  },
  {
    slot: "companion",
    model: "butterfly",
    name: "Butterfly dream wings",
    description: "Layered butterfly wings edged in starlight.",
    icon: "🦋",
  },
  {
    slot: "room",
    model: "castle",
    name: "Cloud castle keepsake",
    description: "A tiny castle resting on its own little cloud.",
    icon: "🏰",
  },
  {
    slot: "companion",
    model: "orbit",
    name: "Orbit of little stars",
    description: "A constellation circling your companion.",
    icon: "🌟",
  },
  {
    slot: "room",
    model: "tree",
    name: "Aurora crystal tree",
    description: "A branching crystal tree with a jeweled canopy.",
    icon: "🌸",
  },
  {
    slot: "companion",
    model: "royalcape",
    name: "Royal moon cape",
    description: "A layered royal cape with moonstone shoulders.",
    icon: "🪄",
  },
  {
    slot: "room",
    model: "portal",
    name: "Stargate of wishes",
    description: "An illuminated star portal for your dream room.",
    icon: "🌀",
  },
  {
    slot: "companion",
    model: "seraph",
    name: "Seraphic starlight wings",
    description: "Three tiers of luminous angel feathers.",
    icon: "🪽",
  },
  {
    slot: "room",
    model: "globe",
    name: "Floating galaxy globe",
    description: "A ringed, floating planet on a crystal stand.",
    icon: "🪐",
  },
  {
    slot: "companion",
    model: "halo",
    name: "Celestial crown halo",
    description: "A crown suspended in a halo of moonlight.",
    icon: "🔮",
  },
  {
    slot: "room",
    model: "palace",
    name: "Angel’s constellation palace",
    description: "A many-spired palace with its own constellation.",
    icon: "🏯",
  },
  {
    slot: "companion",
    model: "aura",
    name: "Eternal angel aura",
    description: "A radiant crown, wings, and a constellation of hearts.",
    icon: "💫",
  },
] as const;
export type TreasureModel = (typeof designs)[number]["model"];
export type Treasure = {
  tier: number;
  positiveCount: number;
  name: string;
  description: string;
  slot: "room" | "companion";
  model: TreasureModel;
  icon: string;
  rarity: Rarity;
  edition: number;
  color: string;
  secondary: string;
  theme: string;
};
const editions = [
  { name: "Rose quartz", color: "#e9a5c9", secondary: "#b8b0e8" },
  { name: "Moonrose", color: "#c7aff1", secondary: "#f4cd94" },
  { name: "Aurora", color: "#9dd8d8", secondary: "#e5a9d6" },
  { name: "Sunspell", color: "#f4c787", secondary: "#dd9bba" },
  { name: "Starlace", color: "#b7caf2", secondary: "#d4b6ec" },
  { name: "Dreamblossom", color: "#e9b4c4", secondary: "#b2d8b5" },
];
export function getTreasure(tier: number): Treasure {
  if (!Number.isSafeInteger(tier) || tier < 1 || !Number.isSafeInteger(tier * 3))
    throw new Error("Invalid treasure tier.");
  const design = designs[(tier - 1) % designs.length];
  const edition = Math.floor((tier - 1) / designs.length) + 1;
  const colors = editions[(edition - 1) % editions.length];
  const rarity = [...rarityBands].reverse().find((band) => tier >= band.firstTier)!;
  return {
    ...design,
    tier,
    positiveCount: tier * 3,
    rarity,
    edition,
    color: colors.color,
    secondary: colors.secondary,
    theme: colors.name,
    name: edition === 1 ? design.name : `${colors.name} ${design.name} · ${edition}`,
    description:
      edition === 1
        ? design.description
        : `${design.description} An engraved edition with ${colors.name.toLowerCase()} colors and ${rarity.name.toLowerCase()} detailing.`,
  };
}
export type EquippedTreasures = {
  room: number | null;
  companion: number | null;
  repairRoom: boolean;
  repairCompanion: boolean;
};
export const emptyTreasures: EquippedTreasures = {
  room: null,
  companion: null,
  repairRoom: false,
  repairCompanion: false,
};
export const MAX_TREASURE_TIER = Math.floor(Number.MAX_SAFE_INTEGER / 3);
export function canEquipTreasure(tier: number, slot: "room" | "companion", milestones: number) {
  return (
    Number.isSafeInteger(tier) &&
    tier > 0 &&
    tier <= milestones &&
    tier <= MAX_TREASURE_TIER &&
    getTreasure(tier).slot === slot
  );
}
export const repairApproaches = ["talk", "care", "try-again"] as const;
export const repairApproachNames = {
  talk: "Have a heart-to-heart",
  care: "Do something thoughtful",
  "try-again": "Try a fresh approach",
};
export type RepairQuest = {
  stickerId: string;
  approach: (typeof repairApproaches)[number];
  reflection: string;
  plan: string;
  status: "submitted" | "mended";
  ownerNote: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  mendedAt: string | null;
};
