import type { MetadataRoute } from "next";
import { giftDescription, giftTitle } from "@/lib/gift";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: giftTitle,
    short_name: "Love Arcade",
    description: giftDescription,
    start_url: "/",
    display: "standalone",
    background_color: "#fff4f8",
    theme_color: "#ef5b92",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
