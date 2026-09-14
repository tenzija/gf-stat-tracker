import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Love Arcade · For My Angel",
    short_name: "Love Arcade",
    description: "Your own little world of love and happy moments.",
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
