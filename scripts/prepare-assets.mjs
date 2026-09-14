import sharp from "sharp";
import { mkdir } from "node:fs/promises";

await mkdir("public/characters", { recursive: true });
await sharp("public/characters/kitty-original.png")
  .trim()
  .resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile("public/characters/kitty.png");
for (const character of ["melody", "cinna", "kuromi"]) {
  await sharp(`public/characters/${character}.svg`, { density: 600 })
    .resize(256, 256, { fit: "inside" })
    .png()
    .toFile(`public/characters/${character}.png`);
}
await sharp("public/art/picnic.png")
  .webp({ quality: 88, effort: 6 })
  .toFile("public/art/picnic.webp");

// A small code-native pixel-heart app mark; no external font or image requests.
const dimension = 64;
const pixels = Buffer.alloc(dimension * dimension * 4);
for (let index = 0; index < dimension * dimension; index++) {
  pixels.set([255, 237, 246, 255], index * 4);
}
const heart = ["01100110", "11111111", "11111111", "11111111", "01111110", "00111100", "00011000"];
for (let row = 0; row < heart.length; row++) {
  for (let column = 0; column < heart[row].length; column++) {
    if (heart[row][column] !== "1") continue;
    for (let dy = 0; dy < 5; dy++)
      for (let dx = 0; dx < 5; dx++) {
        const offset = ((14 + row * 5 + dy) * dimension + 12 + column * 5 + dx) * 4;
        pixels.set(row > 4 ? [212, 68, 125, 255] : [237, 102, 153, 255], offset);
      }
  }
}
for (const [file, size] of [
  ["icon.png", 192],
  ["icon-512.png", 512],
  ["apple-icon.png", 180],
]) {
  await sharp(pixels, { raw: { width: dimension, height: dimension, channels: 4 } })
    .resize(size, size, { kernel: "nearest" })
    .png()
    .toFile(`public/${file}`);
}
console.log("Optimized character portraits, picnic artwork, and pixel-heart app icons are ready.");
