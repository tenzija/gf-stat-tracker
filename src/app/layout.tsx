import type { Metadata, Viewport } from "next";
import { gift, giftDescription, giftTitle } from "@/lib/gift";
import "@fontsource/nunito/latin-400.css";
import "@fontsource/nunito/latin-600.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/nunito/latin-900.css";
import "@fontsource/press-start-2p/latin-400.css";
import "./globals.css";
import "./keepsakes.css";
import "./world.css";
import "./treasures.css";
import "./living.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: giftTitle,
  description: giftDescription,
  applicationName: "Love Arcade",
  openGraph: {
    title: `${gift.name}, this little world is yours ♡`,
    description: giftDescription,
    siteName: "Love Arcade",
    type: "website",
    locale: "en_US",
    url: "/",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: `Love Arcade — a pink pixel-art world made just for ${gift.name}, with Hello Kitty and friends`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: giftTitle,
    description: giftDescription,
    images: ["/og.png"],
  },
  icons: {
    icon: [{ url: "/icon.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Love Arcade", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fff4f8",
  colorScheme: "light",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to your board
        </a>
        {children}
      </body>
    </html>
  );
}
