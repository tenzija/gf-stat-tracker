import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { gift } from "@/lib/gift";

export const runtime = "nodejs";
export const dynamic = "force-static";

const characters = [
  { id: "kitty", color: "#ffe1ed", tilt: "-7deg" },
  { id: "melody", color: "#ece2ff", tilt: "6deg" },
  { id: "cinna", color: "#e0f2fa", tilt: "5deg" },
  { id: "kuromi", color: "#ffe5f0", tilt: "-6deg" },
];
const heart = ["01100110", "11111111", "11111111", "01111110", "00111100", "00011000"];

export async function GET() {
  const [roundFont, pixelFont, ...portraits] = await Promise.all([
    readFile(
      join(process.cwd(), "node_modules/@fontsource/nunito/files/nunito-latin-800-normal.woff"),
    ),
    readFile(
      join(
        process.cwd(),
        "node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff",
      ),
    ),
    ...characters.map(({ id }) => readFile(join(process.cwd(), `public/characters/${id}.png`))),
  ]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: 32,
        background: "#f9cadd",
        fontFamily: "Nunito",
        fontWeight: 800,
        color: "#63374e",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "relative",
          width: "100%",
          height: "100%",
          padding: "44px 46px",
          border: "4px solid #eaa5c0",
          borderRadius: 24,
          background: "#fff7fb",
          boxShadow: "8px 8px 0 #e7a3bd",
        }}
      >
        <div style={{ display: "flex", width: 620, flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 43 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {heart.map((row, y) => (
                <div key={y} style={{ display: "flex" }}>
                  {[...row].map((pixel, x) => (
                    <div
                      key={x}
                      style={{
                        width: 5,
                        height: 5,
                        background: pixel === "1" ? "#ef5b92" : "transparent",
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", fontFamily: "Pixel", fontSize: 19, color: "#bd416f" }}>
              LOVE ARCADE
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 47, lineHeight: 1.16 }}>A little world,</div>
          <div style={{ display: "flex", fontSize: 47, lineHeight: 1.16 }}>all for you.</div>
          <div
            style={{
              display: "flex",
              width: 600,
              marginTop: 20,
              fontSize: gift.name.length > 26 ? 53 : 65,
              lineHeight: 1.05,
              color: "#ce3e77",
              overflowWrap: "anywhere",
            }}
          >
            {gift.name}
          </div>
          <div style={{ display: "flex", marginTop: "auto", fontSize: 23, color: "#a76d89" }}>
            Little moments. Lots of love.
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 360,
            marginLeft: 16,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              width: 360,
              gap: 18,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {characters.map(({ id, color, tilt }, index) => (
              <div
                key={id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 164,
                  height: 164,
                  background: color,
                  border: "5px solid white",
                  borderRadius: 20,
                  boxShadow: "5px 7px 0 #e9c3d5",
                  transform: `rotate(${tilt})`,
                }}
              >
                {/* ImageResponse embeds local data; Next Image optimization is not used here. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${portraits[index].toString("base64")}`}
                  alt=""
                  width={140}
                  height={140}
                  style={{ objectFit: "contain" }}
                />
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 32,
              padding: "13px 18px",
              borderRadius: 12,
              background: "#fce5ef",
              color: "#b46487",
              fontFamily: "Pixel",
              fontSize: 12,
            }}
          >
            YOUR HAPPY PLACE
          </div>
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Nunito", data: roundFont, weight: 800, style: "normal" },
        { name: "Pixel", data: pixelFont, weight: 400, style: "normal" },
      ],
    },
  );
}
