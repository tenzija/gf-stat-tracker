export const characters = ["kitty", "melody", "cinna", "kuromi"] as const;
export type Character = (typeof characters)[number];
export type StickerKind = "plus" | "minus";
export type Sticker = {
  id: string;
  kind: StickerKind;
  character: Character;
  note: string;
  createdAt: string;
};
export type Milestone = { id: number; positiveCount: number; createdAt: string };
export type Board = {
  name: string;
  dedication: string;
  stickers: Sticker[];
  milestones: Milestone[];
  positiveCount: number;
  negativeCount: number;
  score: number;
  totalStickers: number;
  hasMore: boolean;
};
export const characterInfo: Record<
  Character,
  { name: string; image: string; color: string; cheer: string }
> = {
  kitty: {
    name: "Hello Kitty",
    image: "/characters/kitty.png",
    color: "pink",
    cheer: "A little kindness makes the whole world sweeter. Just like you!",
  },
  melody: {
    name: "My Melody",
    image: "/characters/melody.png",
    color: "peach",
    cheer: "A reminder from me to you: you make ordinary days feel magical.",
  },
  cinna: {
    name: "Cinnamoroll",
    image: "/characters/cinna.png",
    color: "blue",
    cheer: "Dream a little bigger, sweet friend. I'm cheering for you from the clouds!",
  },
  kuromi: {
    name: "Kuromi",
    image: "/characters/kuromi.png",
    color: "lilac",
    cheer: "Sweet AND a little mischievous? That's main-character energy. Own it!",
  },
};
export const milestoneInfo = [
  {
    title: "Sweet beginnings",
    character: "kitty" as Character,
    subtitle: "A little kindness, a little magic.",
  },
  {
    title: "Made of sunshine",
    character: "melody" as Character,
    subtitle: "You make every day a little brighter.",
  },
  {
    title: "On cloud nine",
    character: "cinna" as Character,
    subtitle: "Look at you, collecting happy moments.",
  },
  {
    title: "Angel energy",
    character: "kuromi" as Character,
    subtitle: "Unapologetically, wonderfully you.",
  },
];
export function getMilestoneInfo(ordinal: number) {
  return milestoneInfo[
    (((ordinal - 1) % milestoneInfo.length) + milestoneInfo.length) % milestoneInfo.length
  ];
}
