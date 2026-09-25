// Procedural, local 3D collectibles. This module is imported only by the lazy room renderer.
import * as THREE from "three";
import type { Treasure } from "./treasures";
export type VoxelPainter = {
  group: THREE.Group;
  box: (x: number, y: number, z: number, w: number, h: number, d: number, color: string) => void;
  pixels: (
    rows: string[],
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    depth?: number,
  ) => void;
};
const heart = [" xx xx ", "xxxxxxx", "xxxxxxx", " xxxxx ", "  xxx  ", "   x   "];
const star = ["   x   ", "   x   ", "xxxxxxx", " xxxxx ", "  xxx  ", " xx xx "];
const moon = ["  xxxx ", " xx    ", "xxx    ", "xxx    ", "xxx    ", " xx    ", "  xxxx "];
const gold = "#edc781",
  cream = "#fff4e9",
  dark = "#9c73ab";
function crystal(p: VoxelPainter, x: number, y: number, z: number, size: number, color: string) {
  p.box(x, y, z, size * 0.6, size * 1.4, size * 0.6, color);
  p.box(x, y + size * 0.8, z, size * 0.35, size * 0.3, size * 0.35, color);
  p.box(x, y - size * 0.8, z, size * 0.35, size * 0.3, size * 0.35, color);
}
function floatingGem(
  p: VoxelPainter,
  x: number,
  y: number,
  z: number,
  size: number,
  color: string,
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    }),
  );
  mesh.position.set(x, y, z);
  mesh.rotation.set(0.35, 0.3, Math.PI / 4);
  mesh.userData.hover = y;
  p.group.add(mesh);
}
function ring(
  p: VoxelPainter,
  x: number,
  y: number,
  z: number,
  radius: number,
  color: string,
  vertical = false,
) {
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    p.box(
      x + Math.cos(angle) * radius,
      y + (vertical ? Math.sin(angle) * radius : 0),
      z + (vertical ? 0 : Math.sin(angle) * radius),
      0.07,
      0.065,
      0.07,
      color,
    );
  }
}
function plaque(p: VoxelPainter, treasure: Treasure) {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#fff1df";
  ctx.fillRect(0, 0, 160, 32);
  ctx.fillStyle = "#845777";
  ctx.font = "bold 17px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`TIER ${treasure.tier}`, 80, 22, 148);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.47, 0.1),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  plate.position.set(0, 0.18, 0.426);
  p.group.add(plate);
}
export function paintRoomTreasure(p: VoxelPainter, item: Treasure) {
  const b = p.box,
    c = item.color,
    s = item.secondary,
    rank = item.rarity.rank;
  b(0, 0.065, 0, 0.87, 0.13, 0.87, rank > 2 ? gold : dark);
  b(0, 0.2, 0, 0.79, 0.15, 0.79, cream);
  b(0, 0.3, 0, 0.86, 0.06, 0.86, c);
  plaque(p, item);
  switch (item.model) {
    case "lamp":
      b(0, 0.6, 0, 0.44, 0.47, 0.4, c);
      b(0, 0.36, 0, 0.23, 0.08, 0.24, c);
      b(0, 0.84, 0, 0.28, 0.08, 0.25, "#a8cbaa");
      for (const x of [-0.13, 0, 0.13])
        b(x, 0.91 - Math.abs(x) * 0.2, 0, 0.09, 0.12, 0.1, "#a8cbaa");
      for (let i = 0; i < 6; i++)
        b(
          ((i % 3) - 1) * 0.13,
          0.46 + Math.floor(i / 3) * 0.19,
          0.205,
          0.035,
          0.055,
          0.025,
          "#fff4bd",
        );
      break;
    case "planter":
      b(0, 0.49, 0, 0.57, 0.32, 0.48, c);
      b(0, 0.66, 0, 0.65, 0.08, 0.55, cream);
      p.pixels(heart, 0, 0.4, 0.255, 0.04, cream);
      for (const x of [-0.19, 0, 0.19]) {
        b(x, 0.84, 0, 0.035, 0.37, 0.035, "#90bda1");
        p.pixels(heart, x, 0.89 + (x === 0 ? 0.13 : 0), 0.03, 0.041, x ? s : c);
      }
      break;
    case "musicbox":
      b(0, 0.44, 0, 0.6, 0.21, 0.5, s);
      b(0, 0.565, 0, 0.66, 0.06, 0.56, gold);
      b(0, 0.69, -0.23, 0.61, 0.25, 0.06, c);
      p.pixels(moon, 0, 0.83, 0.01, 0.085, "#fff0b0", 0.12);
      b(0, 0.69, 0, 0.065, 0.27, 0.06, gold);
      for (const x of [-0.21, 0.21]) b(x, 0.445, 0.26, 0.065, 0.065, 0.035, gold);
      break;
    case "fountain":
      b(0, 0.39, 0, 0.7, 0.14, 0.7, s);
      b(0, 0.473, 0, 0.55, 0.025, 0.55, "#b7e1e8");
      b(0, 0.7, 0, 0.12, 0.48, 0.12, cream);
      b(0, 0.86, 0, 0.43, 0.12, 0.43, c);
      crystal(p, 0, 1.11, 0, 0.17, "#bdebf1");
      for (const x of [-0.23, 0.23]) {
        crystal(p, x, 0.65, 0.15, 0.065, "#b7e1e8");
        floatingGem(p, x, 0.8, -0.1, 0.07, s);
      }
      break;
    case "hologram":
      b(0, 0.42, 0, 0.55, 0.19, 0.5, dark);
      b(0, 0.53, 0, 0.37, 0.04, 0.33, s);
      p.pixels(heart, 0, 0.8, 0, 0.092, c, 0.14);
      for (const x of [-0.29, 0.29]) floatingGem(p, x, 0.68, 0.1, 0.08, s);
      break;
    case "castle":
    case "palace": {
      b(0, 0.4, 0, 0.75, 0.13, 0.64, cream);
      b(0, 0.72, 0, 0.4, 0.54, 0.32, c);
      const palace = item.model === "palace";
      for (const x of [-0.3, 0.3]) {
        b(x, 0.8, 0, 0.17, 0.72, 0.22, s);
        crystal(p, x, 1.22, 0, 0.16, c);
      }
      if (palace)
        for (const x of [-0.14, 0.14]) {
          b(x, 1.15, -0.18, 0.13, 0.5, 0.13, cream);
          crystal(p, x, 1.5, -0.18, 0.13, gold);
        }
      b(0, 0.61, 0.171, 0.13, 0.22, 0.026, dark);
      p.pixels(star, 0, 0.91, 0.181, 0.026, gold);
      break;
    }
    case "tree":
      b(0, 0.67, 0, 0.1, 0.65, 0.1, gold);
      for (const x of [-0.22, 0, 0.22]) {
        b(x / 2, 0.82, 0, 0.3, 0.07, 0.08, gold);
        crystal(p, x, 0.99 + (x === 0 ? 0.28 : 0), 0, 0.24, x ? c : s);
      }
      floatingGem(p, -0.31, 1.35, 0.12, 0.08, s);
      floatingGem(p, 0.31, 1.1, 0.12, 0.09, c);
      break;
    case "portal":
      b(0, 0.56, 0, 0.13, 0.48, 0.18, gold);
      ring(p, 0, 1.06, 0, 0.35, s, true);
      p.pixels(star, 0, 0.91, 0.01, 0.047, c, 0.09);
      for (const x of [-0.32, 0.32]) crystal(p, x, 0.53, 0, 0.1, c);
      break;
    case "globe":
      b(0, 0.49, 0, 0.24, 0.32, 0.24, gold);
      b(0, 0.97, 0, 0.39, 0.38, 0.36, c);
      b(0, 0.97, 0, 0.47, 0.19, 0.4, c);
      ring(p, 0, 0.97, 0, 0.35, s);
      floatingGem(p, 0.3, 1.39, 0, 0.1, gold);
      break;
  }
  if (rank >= 2) for (const x of [-0.35, 0.35]) crystal(p, x, 0.41, 0.3, 0.065, gold);
  if (rank >= 3) ring(p, 0, 0.35, 0, 0.4, gold);
  if (rank >= 4) {
    floatingGem(p, -0.32, 1.48, 0.04, 0.1, s);
    floatingGem(p, 0.32, 1.63, -0.05, 0.08, c);
  }
  if (rank >= 5) {
    p.pixels(star, 0, 1.67, -0.1, 0.048, gold);
    ring(p, 0, 1.68, 0, 0.33, s);
  }
}
export function paintCompanionTreasure(p: VoxelPainter, item: Treasure) {
  const b = p.box,
    c = item.color,
    s = item.secondary;
  const wings = (layers: number, butterfly = false) => {
    for (const side of [-1, 1])
      for (let i = 0; i < layers; i++) {
        b(
          side * (0.37 + i * 0.055),
          0.53 + i * 0.15,
          -0.22,
          0.23 + i * 0.035,
          0.17 + i * 0.03,
          0.11,
          i % 2 ? s : c,
        );
        b(side * (0.47 + i * 0.055), 0.63 + i * 0.15, -0.22, 0.075, 0.16, 0.09, cream);
        if (butterfly) b(side * (0.39 + i * 0.1), 0.29, -0.2, 0.24, 0.2, 0.1, s);
      }
  };
  switch (item.model) {
    case "cape":
    case "royalcape":
      b(0, 0.34, -0.21, 0.55, 0.4, 0.1, c);
      b(0, 0.15, -0.21, 0.63, 0.08, 0.12, item.model === "royalcape" ? gold : s);
      for (const x of [-0.3, 0.3])
        b(x, 0.5, -0.06, 0.15, 0.17, 0.25, item.model === "royalcape" ? gold : c);
      if (item.model === "royalcape") p.pixels(moon, 0, 0.19, -0.274, 0.025, cream);
      break;
    case "glasses":
      for (const x of [-0.135, 0.135]) {
        b(x, 0.62, 0.29, 0.17, 0.15, 0.025, gold);
        b(x, 0.62, 0.31, 0.115, 0.085, 0.019, s);
      }
      b(0, 0.64, 0.31, 0.13, 0.025, 0.02, gold);
      p.pixels(star, 0.25, 0.66, 0.25, 0.019, gold);
      break;
    case "wings":
      wings(2);
      break;
    case "butterfly":
      wings(2, true);
      break;
    case "seraph":
      wings(3);
      break;
    case "tiara":
      b(0, 0.94, 0.06, 0.46, 0.09, 0.23, gold);
      for (let i = -2; i <= 2; i++) {
        const h = 0.24 - Math.abs(i) * 0.05;
        b(i * 0.095, 1.01 + h / 2, 0.06, 0.055, h, 0.1, gold);
        crystal(p, i * 0.095, 1.06 + h, 0.06, 0.043, i % 2 ? c : s);
      }
      break;
    case "orbit":
      ring(p, 0, 0.74, -0.015, 0.53, gold);
      for (const x of [-0.51, 0.51]) p.pixels(star, x, 0.78, 0, 0.023, c);
      break;
    case "halo":
      ring(p, 0, 1.24, 0, 0.35, gold);
      b(0, 1.25, 0, 0.25, 0.07, 0.19, c);
      for (const x of [-0.1, 0, 0.1]) crystal(p, x, 1.36, 0, 0.06, s);
      break;
    case "aura":
      wings(3);
      ring(p, 0, 1.26, 0, 0.34, gold);
      p.pixels(heart, 0, 1.32, 0.04, 0.039, c);
      for (const x of [-0.5, 0.5]) floatingGem(p, x, 1.05, 0, 0.075, s);
      break;
  }
  if (item.rarity.rank >= 2) b(0, 0.41, 0.17, 0.08, 0.09, 0.035, gold);
  if (item.rarity.rank >= 3 && item.model !== "halo" && item.model !== "aura")
    ring(p, 0, 1.32, 0, 0.23, s);
  if (item.rarity.rank >= 4) for (const x of [-0.51, 0.51]) floatingGem(p, x, 0.95, 0.04, 0.06, c);
  if (item.rarity.rank >= 5) p.pixels(star, 0, 1.46, 0, 0.029, gold);
}
export function paintMendedHeart(p: VoxelPainter, location: "room" | "companion") {
  const room = location === "room",
    x = room ? 2.08 : 0.13,
    y = room ? 2.72 : 0.15,
    z = room ? -2.57 : 0.2,
    size = room ? 0.05 : 0.018;
  p.pixels(heart, x, y, z, size, "#eaa1ba", room ? 0.08 : 0.025);
  for (let i = 0; i < 4; i++)
    p.box(
      x + (i % 2 ? 0.45 : -0.15) * size,
      y + size * (i + 1),
      z + (room ? 0.045 : 0.019),
      size * 0.4,
      size * 1.05,
      0.012,
      gold,
    );
  if (room) p.box(x, 2.695, z, 0.38, 0.05, 0.16, gold);
}
