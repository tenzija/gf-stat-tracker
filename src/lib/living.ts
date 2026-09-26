export type ActivityKind = "letter" | "sticker" | "milestone" | "wish" | "reply" | "repair";
export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  version: string;
  title: string;
  targetId: string;
  createdAt: string;
  pending: boolean;
};
export type ActivityFeed = {
  items: ActivityItem[];
  total: number;
  page: number;
  day: string;
  readLetters: string[];
  unreadLetters: number;
  memory: { id: string; note: string; createdAt: string } | null;
};
export const activityNames: Record<ActivityKind, string> = {
  letter: "A letter is waiting",
  sticker: "A little win to keep",
  milestone: "A new treasure is yours",
  wish: "A wish to look forward to",
  reply: "A little reply",
  repair: "A step, taken together",
};
export const ambiences = ["auto", "morning", "sunset", "night"] as const;
export type Ambience = (typeof ambiences)[number];
export type RoomLight = Exclude<Ambience, "auto">;
export type RoomAction = "letters" | "memories" | "treasures" | "wishes" | "companion" | "gaming";
export function roomLight(ambience: Ambience, now = new Date()): RoomLight {
  if (ambience !== "auto") return ambience;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Belgrade",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  return hour >= 7 && hour < 17 ? "morning" : hour >= 17 && hour < 21 ? "sunset" : "night";
}
