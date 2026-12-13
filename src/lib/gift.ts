import { z } from "zod";

export const gift = z
  .object({
    name: z.string().trim().min(1).max(40),
    dedication: z.string().trim().min(1).max(220),
  })
  .parse({
    name: process.env.GIFT_NAME?.trim() || "My Sarica Bubamarica",
    dedication:
      process.env.GIFT_DEDICATION?.trim() ||
      "For all the little things that make you, you. This little corner of the universe is yours.",
  });

export const giftTitle = `Love Arcade · For ${gift.name}`;
export const giftDescription = `A little world of love, happy moments, and pixel-perfect magic. A sticker scrapbook made just for ${gift.name}.`;
