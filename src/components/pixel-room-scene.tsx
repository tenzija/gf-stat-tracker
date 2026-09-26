"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paletteColor, footprints, type Piece, type RoomConfig } from "@/lib/world";
import { getTreasure } from "@/lib/treasures";
import { paintRoomTreasure, paintCompanionTreasure, paintMendedHeart } from "@/lib/treasure-models";
import type { RoomAction, RoomLight } from "@/lib/living";

type Props = {
  config: RoomConfig;
  selected: Piece | null;
  editable: boolean;
  exploring: boolean;
  light: RoomLight;
  unreadLetter: boolean;
  onInteract: (action: RoomAction) => void;
  motion: boolean;
  play: number;
  onSelect: (piece: Piece) => void;
  onPlace: (x: number, z: number) => void;
};
type Painter = ReturnType<typeof painter>;

// Merge the little cubes by material, rather than issuing a draw call per voxel.
function painter() {
  const colors = new Map<string, THREE.BufferGeometry[]>();
  const group = new THREE.Group();
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    geometry.translate(x, y, z);
    if (!colors.has(color)) colors.set(color, []);
    colors.get(color)!.push(geometry);
  }
  function pixels(
    rows: string[],
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    depth = 0.06,
  ) {
    rows.forEach((row, r) =>
      [...row].forEach((pixel, c) => {
        if (pixel !== " ")
          box(
            x + (c - (row.length - 1) / 2) * size,
            y + (rows.length - 1 - r) * size,
            z,
            size,
            size,
            depth,
            color,
          );
      }),
    );
  }
  function finish() {
    colors.forEach((geometries, color) => {
      const merged = mergeGeometries(geometries);
      geometries.forEach((geometry) => geometry.dispose());
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
  return { group, box, pixels, finish };
}
const heart = [" xx xx ", "xxxxxxx", "xxxxxxx", " xxxxx ", "  xxx  ", "   x   "];
const star = ["   x   ", "   x   ", "xxxxxxx", " xxxxx ", "  xxx  ", " xx xx "];
const cloud = ["  xxxx  ", " xxxxxx ", "xxxxxxxx", "xxxxxxxx"];

function screen(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  type: "game" | "chat" | "live",
  accent: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 80;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.fillStyle = "#2e2847";
  c.fillRect(0, 0, 128, 80);
  c.fillStyle = accent;
  c.fillRect(0, 0, 128, 7);
  if (type === "game") {
    c.fillStyle = "#bbb3ec";
    c.fillRect(3, 10, 122, 51);
    c.fillStyle = "#fce4f2";
    for (let i = 0; i < 6; i++) {
      c.fillRect(i * 23, 16 + (i % 3) * 6, 14, 4);
    }
    c.fillStyle = "#749db5";
    c.fillRect(3, 49, 122, 12);
    c.fillStyle = "#c6dbb2";
    c.fillRect(3, 48, 122, 4);
    c.fillStyle = "#fff6ea";
    c.fillRect(59, 33, 10, 11);
    c.fillRect(61, 30, 3, 4);
    c.fillRect(66, 30, 3, 4);
    c.fillStyle = "#e476a7";
    c.fillRect(60, 44, 8, 7);
    c.fillStyle = "#fff0d1";
    c.fillRect(26, 35, 4, 4);
    c.fillRect(94, 29, 4, 4);
    c.fillStyle = "#efd5ed";
    c.font = "8px monospace";
    c.fillText("PLAYER 1: ANGEL", 9, 73);
  } else {
    c.fillStyle = "#f8d5ed";
    c.font = "bold 10px monospace";
    c.fillText(type === "live" ? "ANGEL IS LIVE" : "COZY CHAT", 9, 24);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ["#b9a1e6", "#f5a4c5", "#9bd6e7"][i % 3];
      c.fillRect(10, 32 + i * 10, 6, 6);
      c.fillStyle = "#eadce9";
      c.fillRect(22, 34 + i * 10, 48 + (i % 2) * 25, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
}

function liveSign(parent: THREE.Group) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#925786";
  context.fillRect(0, 0, 128, 32);
  context.fillStyle = "#ffcbe7";
  context.fillRect(7, 12, 8, 8);
  context.font = "bold 17px monospace";
  context.fillText("ON AIR", 24, 22);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.165),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  mesh.position.set(-0.03, 2.05, -0.532);
  parent.add(mesh);
}

function makeRoom(config: RoomConfig, light: RoomLight, unreadLetter: boolean) {
  const accent = paletteColor(config.palette),
    cream = "#fff1e7",
    pale = "#fff9f5",
    dark = "#74516f",
    pink = "#ed81af";
  const root = new THREE.Group(),
    shell = painter(),
    b = shell.box;
  b(0, -0.19, 0, 6.3, 0.36, 6.3, "#bf8db4");
  b(0, -0.035, 0, 6.1, 0.09, 6.1, "#f5c8d8");
  for (let x = 0; x < 12; x++)
    for (let z = 0; z < 12; z++)
      b(
        -2.75 + x * 0.5,
        0.022,
        -2.75 + z * 0.5,
        0.493,
        0.028,
        0.493,
        (x + z) % 2 ? "#f9e6d7" : "#f2d7ca",
      );
  b(0, 1.7, -3.06, 6.3, 3.5, 0.17, "#f9d8e8");
  b(-3.06, 1.7, 0, 0.17, 3.5, 6.3, "#efc8e1");
  b(0, 0.16, -2.95, 6.1, 0.24, 0.1, pale);
  b(-2.95, 0.16, 0, 0.1, 0.24, 6.1, pale);
  b(0, 3.42, -3.06, 6.4, 0.16, 0.24, accent);
  b(-3.06, 3.42, 0, 0.24, 0.16, 6.4, accent);
  // Big pastel window and chunky curtains.
  b(-1.66, 2.16, -2.94, 1.63, 1.49, 0.13, pale);
  b(
    -1.66,
    2.16,
    -2.86,
    1.42,
    1.29,
    0.03,
    light === "night" ? "#4f527e" : light === "sunset" ? "#eeafae" : "#a5cde6",
  );
  b(-1.66, 2.16, -2.8, 0.07, 1.35, 0.06, pale);
  b(-1.66, 2.16, -2.8, 1.47, 0.07, 0.06, pale);
  shell.pixels(cloud, -1.98, 2.36, -2.79, 0.055, "#fff6ff", 0.01);
  shell.pixels(cloud, -1.33, 1.76, -2.79, 0.042, "#fff6ff", 0.01);
  if (light === "night") {
    shell.pixels([" xxx", "xx  ", "xx  ", " xxx"], -1.37, 2.38, -2.78, 0.07, "#ffefb9", 0.01);
    for (const [x, y] of [
      [-2.14, 1.85],
      [-1.58, 1.67],
      [-2.12, 2.58],
    ])
      shell.pixels(star, x, y, -2.78, 0.013, "#ffefdf", 0.01);
  }
  b(-1.66, 1.4, -2.78, 1.93, 0.12, 0.38, cream);
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      b(
        -1.66 + side * (0.81 + i * 0.065),
        2.1,
        -2.67 + (i % 2) * 0.04,
        0.09,
        1.69,
        0.12,
        i % 2 ? "#f3b0d1" : accent,
      );
  b(-1.66, 3.01, -2.75, 2.2, 0.07, 0.1, dark);
  // Floating shelf, books, a framed pixel picture, and fairy lights.
  b(1.04, 2.62, -2.71, 2.45, 0.12, 0.45, cream);
  for (let i = 0; i < 5; i++)
    b(
      0.16 + i * 0.14,
      2.92,
      -2.69,
      0.105,
      0.48 - (i % 2) * 0.11,
      0.24,
      [accent, "#b8ade8", "#96cdd1"][i % 3],
    );
  b(1.44, 2.98, -2.76, 0.62, 0.61, 0.1, dark);
  b(1.44, 2.98, -2.69, 0.49, 0.49, 0.03, pale);
  shell.pixels(
    config.decor === "hearts" ? heart : config.decor === "clouds" ? cloud : star,
    1.44,
    2.8,
    -2.66,
    0.055,
    accent,
    0.02,
  );
  for (let i = 0; i < 11; i++) {
    const x = -2.75 + i * 0.53,
      y = 3.28 - Math.sin((i / 10) * Math.PI) * 0.2;
    b(x, y, -2.94, 0.55, 0.015, 0.02, "#b88bab");
    b(x, y - 0.085, -2.9, 0.065, 0.09, 0.065, i % 2 ? "#fff4c7" : "#fff9f5");
  }
  // Pixel wall art on the left wall, facing into the room.
  const wallArt = painter();
  wallArt.box(0, 0, 0, 1.05, 0.95, 0.1, cream);
  wallArt.box(0, 0, 0.06, 0.86, 0.76, 0.03, accent);
  wallArt.pixels(
    config.decor === "hearts" ? heart : config.decor === "clouds" ? cloud : star,
    0,
    -0.22,
    0.09,
    0.085,
    pale,
    0.03,
  );
  const art = wallArt.finish();
  art.userData.action = "memories";
  art.rotation.y = Math.PI / 2;
  art.position.set(-2.94, 2.16, 0.68);
  root.add(art);
  function interactive(
    action: RoomAction,
    x: number,
    y: number,
    z: number,
    paint: (p: Painter) => void,
  ) {
    const p = painter();
    paint(p);
    const object = p.finish();
    object.position.set(x, y, z);
    object.userData.action = action;
    root.add(object);
    return object;
  }
  interactive("letters", 2.55, 1.9, -2.76, (p) => {
    p.box(0, 0, 0, 0.55, 0.48, 0.24, accent);
    p.box(0, 0.24, 0, 0.62, 0.08, 0.3, pale);
    p.box(0, 0.08, 0.137, 0.37, 0.042, 0.02, dark);
    p.pixels(heart, 0, -0.16, 0.145, 0.035, pale, 0.025);
    if (unreadLetter) {
      p.box(0.31, 0.25, 0.03, 0.035, 0.38, 0.035, "#dba356");
      p.box(0.38, 0.41, 0.03, 0.16, 0.12, 0.045, pink);
      p.box(0, 0.15, 0.18, 0.25, 0.18, 0.025, "#fff7df");
      p.pixels(heart, 0, 0.12, 0.204, 0.017, pink, 0.01);
    }
  });
  interactive("wishes", 1.0, 2.77, -2.62, (p) => {
    p.box(0, 0.1, 0, 0.29, 0.34, 0.26, "#d4bce8");
    p.box(0, 0.29, 0, 0.31, 0.06, 0.27, "#ffe1a1");
    p.pixels(star, 0, 0.04, 0.14, 0.028, pale, 0.018);
  });
  const cabinet = interactive("treasures", -2.86, 1.05, 1.2, (p) => {
    p.box(0, 0, 0, 0.9, 0.66, 0.25, pale);
    p.box(0, 0, 0.15, 0.76, 0.52, 0.025, "#d7b5dd");
    p.box(0, 0, 0.18, 0.025, 0.5, 0.035, "#fff1d1");
    for (const side of [-1, 1]) p.box(side * 0.08, 0, 0.21, 0.05, 0.05, 0.035, "#dfb36b");
    p.pixels(star, 0, 0.37, 0.05, 0.05, "#ffe2a2", 0.07);
  });
  cabinet.rotation.y = Math.PI / 2;
  if (config.decor === "galaxy") {
    shell.pixels(
      ["  xxxx ", " xx    ", "xxx    ", "xxx    ", "xxx    ", " xx    ", "  xxxx "],
      2.4,
      2.67,
      -2.94,
      0.09,
      "#fff0bd",
    );
    for (let i = 0; i < 6; i++)
      shell.pixels(star, -0.7 + i * 0.6, 1.9 + (i % 2) * 0.2, -2.94, 0.04, "#ffdf86");
  }
  if (config.treasures.repairRoom) paintMendedHeart(shell, "room");
  root.add(shell.finish());
  const pieces = new Map<Piece, THREE.Group>();
  function piece(key: Piece, paint: (p: Painter) => void) {
    const p = painter();
    paint(p);
    const group = p.finish();
    const pos = config.layout[key];
    group.position.set(pos.x, 0.045, pos.z);
    group.rotation.y = (pos.turn * Math.PI) / 2;
    group.userData.piece = key;
    pieces.set(key, group);
    root.add(group);
    return group;
  }
  piece("bed", ({ box, pixels }) => {
    box(0, 0.2, 0, 1.4, 0.32, 2.05, cream);
    box(0, 0.43, 0, 1.37, 0.2, 2.02, pale);
    box(0, 0.57, 0.31, 1.39, 0.13, 1.39, accent);
    box(0, 0.51, 1.04, 1.41, 0.39, 0.08, accent);
    box(0, 0.7, -1.04, 1.51, 1.18, 0.13, "#edb4cf");
    box(0, 0.75, -1.11, 1.23, 1.23, 0.1, cream);
    for (const x of [-0.35, 0.35]) box(x, 0.59, -0.67, 0.57, 0.21, 0.47, pale);
    for (let i = 0; i < 4; i++) box(0, 0.644, -0.19 + i * 0.3, 1.4, 0.01, 0.028, "#ffeaf4");
    pixels(heart, 0, 0.92, -0.96, 0.044, pink, 0.02);
    for (const x of [-0.52, 0.52])
      for (const z of [-0.79, 0.79]) box(x, 0.1, z, 0.14, 0.24, 0.14, "#b78985");
  });
  const desk = piece("desk", ({ box, group }) => {
    box(0, 0.97, -0.13, 2.5, 0.14, 1.01, cream);
    for (const x of [-1.08, 1.08])
      for (const z of [-0.48, 0.25]) box(x, 0.48, z, 0.11, 0.96, 0.11, "#cea5b7");
    box(-0.98, 0.61, -0.13, 0.42, 0.63, 0.75, accent);
    for (let i = 0; i < 3; i++) box(-0.98, 0.41 + i * 0.19, 0.253, 0.12, 0.026, 0.022, pale);
    const count = config.setup === "cozy" ? 1 : config.setup === "celestial" ? 3 : 2;
    const width = count === 3 ? 0.65 : 0.85;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * (width + 0.055) - 0.11;
      box(x, 1.29, -0.32, 0.055, 0.45, 0.06, dark);
      box(x, 1.062, -0.28, 0.35, 0.04, 0.23, accent);
      box(x, 1.53, -0.36, width, 0.57, 0.075, dark);
      screen(
        group,
        x,
        1.53,
        -0.315,
        width - 0.055,
        0.51,
        i === 0 ? "game" : i === 1 ? "chat" : "live",
        accent,
      );
    }
    box(-0.09, 1.059, 0.1, 0.79, 0.035, 0.25, "#725670");
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 12; col++)
        box(
          -0.435 + col * 0.062,
          1.083,
          0.035 + row * 0.07,
          0.044,
          0.017,
          0.05,
          ["#f9bce3", "#cdc1ff", "#a7e2e9"][(row + col) % 3],
        );
    box(0.62, 1.057, 0.08, 0.33, 0.015, 0.34, accent);
    box(0.62, 1.09, 0.08, 0.1, 0.06, 0.14, pale);
    // PC tower and RGB fans.
    box(1.04, 1.37, -0.25, 0.32, 0.66, 0.48, pale);
    box(1.043, 1.4, 0.001, 0.245, 0.52, 0.015, "#67597c");
    for (const y of [1.26, 1.49]) {
      box(1.04, y, 0.02, 0.15, 0.15, 0.026, config.setup === "cozy" ? accent : "#b3f0e8");
      box(1.04, y, 0.041, 0.075, 0.075, 0.02, "#e5c1ff");
    }
    // Matching gaming chair.
    box(0, 0.57, 0.69, 0.59, 0.15, 0.5, accent);
    box(0, 0.96, 0.87, 0.61, 0.78, 0.13, accent);
    box(0, 1.02, 0.786, 0.35, 0.52, 0.035, pale);
    box(0, 0.29, 0.69, 0.1, 0.46, 0.1, dark);
    box(0, 0.08, 0.69, 0.65, 0.065, 0.11, dark);
    box(0, 0.08, 0.69, 0.11, 0.065, 0.57, dark);
    for (const x of [-0.36, 0.36]) {
      box(x, 0.78, 0.64, 0.085, 0.08, 0.37, pale);
      box(x, 0.63, 0.68, 0.04, 0.25, 0.04, dark);
    }
    if (config.setup === "streamer" || config.setup === "celestial") {
      box(-1.02, 1.41, -0.37, 0.035, 0.67, 0.035, dark);
      box(-0.9, 1.66, -0.36, 0.26, 0.034, 0.034, dark);
      box(-0.76, 1.55, -0.34, 0.13, 0.23, 0.12, accent);
      // Square pixel ring light.
      box(0.7, 1.59, -0.53, 0.025, 1.07, 0.025, dark);
      for (const s of [-1, 1]) {
        box(0.7 + s * 0.18, 2.04, -0.53, 0.048, 0.4, 0.05, "#fff6ce");
        box(0.7, 2.04 + s * 0.18, -0.53, 0.4, 0.048, 0.05, "#fff6ce");
      }
      box(0.7, 2.03, -0.52, 0.1, 0.065, 0.06, dark);
      box(-0.03, 2.05, -0.57, 0.69, 0.2, 0.065, "#a366a1");
      liveSign(group);
    }
  });
  // Keep the desk handle for future scene interactions.
  desk.name = "Angel gaming setup";
  desk.userData.action = "gaming";
  piece("rug", ({ box }) => {
    box(0, 0.025, 0, 2.22, 0.04, 1.52, "#fff4f4");
    box(0, 0.048, 0, 2.03, 0.018, 1.32, "#d3bfe7");
    box(0, 0.06, 0, 1.85, 0.012, 1.16, accent);
    for (let i = 0; i < 10; i++)
      for (const side of [-1, 1])
        box(-0.98 + i * 0.215, 0.031, side * 0.79, 0.08, 0.021, 0.16, "#fff4f4");
  });
  piece("plant", ({ box }) => {
    box(0, 0.2, 0, 0.43, 0.4, 0.43, "#e7b0cb");
    box(0, 0.41, 0, 0.48, 0.07, 0.48, pale);
    box(0, 0.43, 0, 0.36, 0.02, 0.36, "#936b6c");
    box(0, 0.75, 0, 0.075, 0.65, 0.075, "#79a388");
    for (let i = 0; i < 5; i++) {
      const angle = i * 2.4;
      box(
        Math.sin(angle) * 0.14,
        0.65 + i * 0.12,
        Math.cos(angle) * 0.14,
        0.27,
        0.15,
        0.22,
        i % 2 ? "#a4c89d" : "#85b79a",
      );
    }
  });
  piece("seat", ({ box }) => {
    box(0, 0.22, 0, 0.78, 0.39, 0.78, "#d3b9e7");
    box(0, 0.44, 0, 0.69, 0.1, 0.69, "#e9d3f1");
    box(0, 0.497, 0, 0.11, 0.015, 0.11, pale);
  });
  piece("avatar", (p) => avatar(p, config));
  const friend = piece("companion", (p) => {
    companion(p, config);
    if (config.treasures.companion !== null)
      paintCompanionTreasure(p, getTreasure(config.treasures.companion));
    if (config.treasures.repairCompanion) paintMendedHeart(p, "companion");
    if (unreadLetter) {
      p.box(0, 0.22, 0.27, 0.29, 0.18, 0.045, "#fff3db");
      p.pixels(heart, 0, 0.19, 0.303, 0.018, pink, 0.01);
    }
  });
  friend.userData.action = "companion";
  if (config.treasures.room !== null)
    piece("treasure", (p) =>
      paintRoomTreasure(p, getTreasure(config.treasures.room!)),
    ).userData.action = "treasures";
  const cushion = painter();
  cushion.box(0, 0.025, 0, 0.7, 0.1, 0.6, "#d6b9e6");
  cushion.box(0, 0.085, 0, 0.58, 0.06, 0.48, "#f8dbeb");
  const nap = cushion.finish();
  nap.position.set(config.layout.companion.x, 0.06, config.layout.companion.z);
  nap.visible = false;
  root.add(nap);
  // Pick a short out-and-back path whose whole swept area clears solid furniture.
  const base = config.layout.companion;
  const wander = [
    [0.65, 0],
    [-0.65, 0],
    [0, 0.65],
    [0, -0.65],
  ].find(([dx, dz]) => {
    for (let step = 0; step <= 8; step++) {
      const x = base.x + (dx * step) / 8,
        z = base.z + (dz * step) / 8;
      if (Math.abs(x) > 2.5 || Math.abs(z) > 2.5) return false;
      for (const key of [
        "bed",
        "desk",
        "plant",
        "seat",
        ...(config.treasures.room !== null ? ["treasure"] : []),
      ] as Piece[]) {
        const pos = config.layout[key],
          size = footprints[key];
        const w = size[pos.turn % 2 ? 1 : 0],
          d = size[pos.turn % 2 ? 0 : 1];
        if (Math.abs(x - pos.x) < w / 2 + 0.42 && Math.abs(z - pos.z) < d / 2 + 0.38) return false;
      }
    }
    return true;
  }) || [0, 0];
  const floaters: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (typeof object.userData.hover === "number") floaters.push(object);
  });
  return { root, pieces, floaters, nap, wander };
}
function bow(p: Painter, x: number, y: number, z: number, color: string, size = 0.1) {
  p.box(x - size, y, z, size * 1.5, size * 1.5, size, color);
  p.box(x + size, y, z, size * 1.5, size * 1.5, size, color);
  p.box(x, y, z + 0.02, size, size, size, "#fff2f6");
}
function avatar(p: Painter, config: RoomConfig) {
  const { skin, hair, style, accessory, outfit } = config.avatar,
    dress = paletteColor(outfit),
    b = p.box;
  b(0, 1.11, 0, 0.49, 0.48, 0.4, skin);
  b(0, 1.35, -0.015, 0.54, 0.13, 0.46, hair);
  b(0, 1.14, -0.2, 0.54, 0.4, 0.13, hair);
  b(-0.14, 1.27, 0.216, 0.24, 0.14, 0.046, hair);
  b(0.18, 1.29, 0.215, 0.15, 0.1, 0.046, hair);
  if (style === "long") for (const x of [-0.245, 0.245]) b(x, 0.98, -0.07, 0.115, 0.67, 0.34, hair);
  if (style === "bob") for (const x of [-0.26, 0.26]) b(x, 1.11, -0.025, 0.1, 0.36, 0.38, hair);
  if (style === "buns")
    for (const x of [-0.3, 0.3]) {
      b(x, 1.32, -0.01, 0.23, 0.23, 0.25, hair);
      bow(p, x, 1.36, 0.12, dress, 0.04);
    }
  for (const x of [-0.115, 0.115]) {
    b(x, 1.1, 0.207, 0.045, 0.06, 0.025, "#423345");
    b(x * 1.4, 1.03, 0.211, 0.075, 0.028, 0.015, "#ed9dab");
  }
  b(0, 0.985, 0.211, 0.055, 0.024, 0.018, "#c47187");
  b(0, 0.68, 0, 0.44, 0.43, 0.33, dress);
  b(0, 0.43, 0.015, 0.53, 0.16, 0.39, dress);
  b(0, 0.76, 0.174, 0.18, 0.15, 0.02, "#fff3f5");
  for (const x of [-0.32, 0.32]) {
    b(x, 0.73, 0, 0.18, 0.23, 0.29, dress);
    b(x, 0.53, 0.02, 0.13, 0.21, 0.21, skin);
  }
  for (const x of [-0.14, 0.14]) {
    b(x, 0.23, 0, 0.16, 0.28, 0.17, skin);
    b(x, 0.08, 0.065, 0.22, 0.13, 0.31, "#fff7f4");
    b(x, 0.014, 0.065, 0.22, 0.03, 0.31, dress);
  }
  if (accessory === "headphones") {
    b(0, 1.44, -0.005, 0.66, 0.07, 0.12, dress);
    for (const x of [-0.32, 0.32]) b(x, 1.23, -0.005, 0.115, 0.27, 0.19, dress);
  } else bow(p, 0.19, 1.4, 0.16, dress, 0.09);
}
function companion(p: Painter, config: RoomConfig) {
  const { character, color, accessory } = config.companion,
    accent = paletteColor(color),
    b = p.box;
  const white = "#fff8ef",
    dark = "#46364f",
    hood = character === "kuromi" ? "#695777" : character === "melody" ? "#eda7c8" : white;
  b(0, 0.6, 0, 0.59, 0.47, 0.39, hood);
  b(0, 0.59, 0.22, 0.46, 0.34, 0.065, white);
  b(0, 0.28, 0.005, 0.34, 0.31, 0.29, character === "kitty" ? accent : white);
  for (const x of [-0.17, 0.17]) {
    b(x, 0.085, 0.1, 0.21, 0.15, 0.26, white);
    b(x * 1.4, 0.29, 0.03, 0.13, 0.2, 0.17, white);
  }
  if (character === "cinna")
    for (const side of [-1, 1]) {
      b(side * 0.43, 0.57, -0.01, 0.33, 0.19, 0.2, white);
      b(side * 0.58, 0.47, 0.01, 0.15, 0.24, 0.2, white);
    }
  else
    for (const side of [-1, 1]) {
      b(side * 0.205, 0.88, -0.02, 0.16, character === "kitty" ? 0.2 : 0.42, 0.22, hood);
      if (character !== "kitty") b(side * 0.23, 1.07, -0.02, 0.1, 0.16, 0.16, hood);
    }
  for (const x of [-0.135, 0.135]) {
    b(x, 0.62, 0.263, 0.043, 0.066, 0.02, character === "cinna" ? "#709cb9" : dark);
    b(x * 1.45, 0.54, 0.263, 0.075, 0.027, 0.014, "#f4b4ce");
  }
  b(0, 0.554, 0.268, 0.058, 0.04, 0.02, character === "kitty" ? "#e7ba64" : "#e3a1af");
  if (character === "kitty")
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) b(side * 0.29, 0.52 + i * 0.066, 0.225, 0.09, 0.014, 0.016, dark);
  if (character === "kuromi") {
    b(0, 0.79, 0.203, 0.13, 0.1, 0.025, "#f4a5c8");
    b(-0.025, 0.8, 0.224, 0.025, 0.025, 0.012, dark);
    b(0.025, 0.8, 0.224, 0.025, 0.025, 0.012, dark);
  }
  if (accessory === "bow") bow(p, 0.2, 0.83, 0.15, accent, 0.085);
  if (accessory === "headphones") {
    b(0, 0.91, 0, 0.75, 0.075, 0.1, accent);
    for (const x of [-0.355, 0.355]) b(x, 0.68, 0, 0.13, 0.25, 0.22, accent);
  }
  if (accessory === "crown") {
    b(0, 0.9, 0, 0.37, 0.09, 0.24, "#f9d880");
    for (const x of [-0.15, 0, 0.15]) b(x, 0.98, 0, 0.065, 0.15, 0.2, "#f9d880");
  }
  if (accessory === "star") p.pixels(star, 0, 0.24, 0.165, 0.025, "#f4c766", 0.022);
  if (accessory === "flower") {
    for (const [x, y] of [
      [0.17, 0.8],
      [0.27, 0.8],
      [0.22, 0.85],
      [0.22, 0.75],
    ])
      b(x, y, 0.235, 0.085, 0.085, 0.04, accent);
    b(0.22, 0.8, 0.268, 0.055, 0.055, 0.025, "#ffe69c");
  }
}
function dispose(object: THREE.Object3D) {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if ("map" in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    });
  });
}

export default function PixelRoomScene(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props);
  const engine = useRef<{
    rebuild: (config: RoomConfig, light: RoomLight, unread: boolean) => void;
    select: (piece: Piece | null) => void;
    reset: () => void;
    zoom: (amount: number) => void;
  } | null>(null);
  const [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0),
    [ready, setReady] = useState(false);
  useEffect(() => {
    latest.current = props;
  }, [props]);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      const timer = setTimeout(() => setFailed(true), 0);
      return () => clearTimeout(timer);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor("#faedf8", 1);
    renderer.domElement.setAttribute(
      "aria-label",
      "3D pixel bedroom. Drag to orbit, pinch to zoom. Use the controls below to decorate.",
    );
    renderer.domElement.setAttribute("role", "img");
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene(),
      camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 70);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = 0.65;
    controls.maxPolarAngle = 1.27;
    controls.minAzimuthAngle = -0.15;
    controls.maxAzimuthAngle = Math.PI / 2 + 0.1;
    controls.minZoom = 0.72;
    controls.maxZoom = 1.65;
    controls.target.set(0, 1.25, 0);
    function reset() {
      camera.position.set(8, 7.1, 10);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.set(0, 1.25, 0);
      controls.update();
      dirty = true;
    }
    const ambient = new THREE.HemisphereLight("#fff6fc", "#b5a0c8", 2.3);
    scene.add(ambient);
    const key = new THREE.DirectionalLight("#fff3df", 1.8);
    key.position.set(2.5, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -5;
    key.shadow.normalBias = 0.045;
    key.shadow.bias = -0.001;
    scene.add(key);
    const visualKey = (config: RoomConfig) =>
      JSON.stringify({ ...config, companion: { ...config.companion, name: "" } });
    let currentConfig = latest.current.config;
    const appearance = (config: RoomConfig, light: RoomLight, unread: boolean) =>
      visualKey(config) + light + unread;
    let currentVisualKey = appearance(
      currentConfig,
      latest.current.light,
      latest.current.unreadLetter,
    );
    function lighting(light: RoomLight) {
      renderer.setClearColor(
        light === "night" ? "#e7ddec" : light === "sunset" ? "#ffebdf" : "#faedf8",
        1,
      );
      ambient.intensity = light === "night" ? 1.65 : 2.3;
      ambient.color.set(light === "night" ? "#d1ccff" : "#fff6fc");
      key.color.set(light === "sunset" ? "#ffb985" : light === "night" ? "#dbc9ff" : "#fff3df");
      key.intensity = light === "night" ? 1.2 : 1.8;
    }
    lighting(latest.current.light);
    let world = makeRoom(currentConfig, latest.current.light, latest.current.unreadLetter);
    scene.add(world.root);
    const heartPainter = painter();
    heartPainter.pixels(heart, 0, 0, 0, 0.06, "#ed81af", 0.07);
    const floatingHeart = heartPainter.finish();
    floatingHeart.visible = false;
    scene.add(floatingHeart);
    const marker = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: "#a868cc",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.125;
    marker.visible = false;
    scene.add(marker);
    let dirty = true,
      visible = true,
      frame = 0,
      lastFrame = 0,
      stopped = false,
      lastPlay = latest.current.play,
      playStart = -10000,
      rendered = false;
    function select(piece: Piece | null) {
      marker.visible = Boolean(piece && latest.current.editable);
      if (piece) {
        const pos = latest.current.config.layout[piece],
          [w, d] = footprints[piece];
        marker.position.set(pos.x, piece === "rug" ? 0.115 : 0.13, pos.z);
        marker.scale.set(w + 0.12, d + 0.12, 1);
        marker.rotation.z = (-pos.turn * Math.PI) / 2;
      }
      dirty = true;
    }
    engine.current = {
      rebuild(config, light, unread) {
        currentConfig = config;
        const nextVisualKey = appearance(config, light, unread);
        if (nextVisualKey === currentVisualKey) return;
        currentVisualKey = nextVisualKey;
        scene.remove(world.root);
        dispose(world.root);
        world = makeRoom(config, light, unread);
        lighting(light);
        scene.add(world.root);
        select(latest.current.selected);
        dirty = true;
      },
      select,
      reset,
      zoom(amount) {
        camera.zoom = THREE.MathUtils.clamp(camera.zoom + amount, 0.72, 1.65);
        camera.updateProjectionMatrix();
        dirty = true;
      },
    };
    const resize = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      const aspect = width / Math.max(height, 1),
        halfHeight = Math.max(4.25, 4.85 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      dirty = true;
    });
    resize.observe(container);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      dirty = true;
    });
    observer.observe(container);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const raycaster = new THREE.Raycaster(),
      pointer = new THREE.Vector2();
    let down = { x: 0, y: 0 };
    const downHandler = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const upHandler = (e: PointerEvent) => {
      if (
        (!latest.current.editable && !latest.current.exploring) ||
        Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5
      )
        return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        (-(e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      if (latest.current.exploring) {
        const hit = raycaster.intersectObject(world.root, true)[0];
        let object: THREE.Object3D | null = hit?.object || null;
        while (object && !object.userData.action) object = object.parent;
        if (object?.userData.action)
          latest.current.onInteract(object.userData.action as RoomAction);
        return;
      }
      const hit = raycaster.intersectObjects([...world.pieces.values()], true)[0];
      if (hit) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && !obj.userData.piece) obj = obj.parent;
        if (obj?.userData.piece) {
          latest.current.onSelect(obj.userData.piece as Piece);
          return;
        }
      }
      if (latest.current.selected) {
        const point = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.06), point))
          latest.current.onPlace(Math.round(point.x * 4) / 4, Math.round(point.z * 4) / 4);
      }
    };
    const change = () => {
      dirty = true;
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stopped = true;
      setFailed(true);
    };
    renderer.domElement.addEventListener("pointerdown", downHandler);
    renderer.domElement.addEventListener("pointerup", upHandler);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    controls.addEventListener("change", change);
    reset();
    select(latest.current.selected);
    function animate(time: number) {
      if (stopped) return;
      frame = requestAnimationFrame(animate);
      if (!visible || document.hidden || time - lastFrame < 33) return;
      lastFrame = time;
      const moving = latest.current.motion && !reduced.matches;
      if (latest.current.play !== lastPlay) {
        lastPlay = latest.current.play;
        playStart = time;
        dirty = true;
      }
      const companion = world.pieces.get("companion")!,
        avatar = world.pieces.get("avatar")!;
      const playful = moving && time - playStart < 1600;
      const sleep = latest.current.exploring && latest.current.light === "night" && !playful;
      const walking = latest.current.exploring && !sleep && moving && !playful;
      const distance = walking ? (1 - Math.cos(((time % 16000) / 16000) * Math.PI * 2)) / 2 : 0;
      companion.position.x = latest.current.config.layout.companion.x + world.wander[0] * distance;
      companion.position.z = latest.current.config.layout.companion.z + world.wander[1] * distance;
      companion.rotation.z = sleep ? -0.12 : 0;
      world.nap.visible = sleep;
      floatingHeart.visible = playful;
      if (playful) {
        floatingHeart.position.set(
          companion.position.x,
          1.2 + (time - playStart) / 1700,
          companion.position.z,
        );
        floatingHeart.quaternion.copy(camera.quaternion);
        floatingHeart.scale.setScalar(
          Math.min(1, (time - playStart) / 150) * Math.min(1, (1600 - time + playStart) / 250),
        );
      }
      companion.position.y =
        (sleep ? 0.14 : 0.045) +
        (moving ? Math.sin(time / 450) * 0.018 : 0) +
        (playful ? Math.abs(Math.sin((time - playStart) / 130)) * 0.25 : 0);
      companion.rotation.y =
        (latest.current.config.layout.companion.turn * Math.PI) / 2 +
        (playful ? Math.sin((time - playStart) / 150) * 0.4 : 0);
      avatar.position.y = 0.045 + (moving ? Math.sin(time / 800) * 0.006 : 0);
      world.floaters.forEach((object, index) => {
        object.position.y =
          object.userData.hover + (moving ? Math.sin(time / 700 + index) * 0.035 : 0);
      });
      if (moving || dirty) {
        renderer.render(scene, camera);
        dirty = false;
        if (!rendered) {
          rendered = true;
          setReady(true);
        }
      }
    }
    frame = requestAnimationFrame(animate);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", downHandler);
      renderer.domElement.removeEventListener("pointerup", upHandler);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      dispose(scene);
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      engine.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    engine.current?.rebuild(props.config, props.light, props.unreadLetter);
  }, [props.config, props.light, props.unreadLetter]);
  useEffect(() => {
    engine.current?.select(props.selected);
  }, [props.selected, props.editable, props.motion, props.exploring]);
  return (
    <div className="room-stage-wrap">
      <div className="room-stage" ref={host} data-testid="pixel-room-stage" />
      {!ready && !failed && (
        <div className="room-stage-message" role="status">
          Building your tiny world…
        </div>
      )}
      {failed && (
        <div className="room-stage-message">
          <span aria-hidden="true">♡</span>
          <strong>A little room, in simple mode</strong>
          <p>
            This device couldn’t display the 3D view. All your customization controls still work and
            save.
          </p>
          <button
            className="button secondary small"
            onClick={() => {
              setReady(false);
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Retry 3D view
          </button>
        </div>
      )}
      {!failed && (
        <div className="room-camera">
          <button onClick={() => engine.current?.zoom(0.15)} aria-label="Zoom in">
            +
          </button>
          <button onClick={() => engine.current?.zoom(-0.15)} aria-label="Zoom out">
            −
          </button>
          <button onClick={() => engine.current?.reset()} aria-label="Reset room camera">
            ↺
          </button>
        </div>
      )}
      <span className="room-stage-caption">
        {failed
          ? "Your saved room is safe"
          : props.exploring
            ? "Tap a little object · drag to look around"
            : "Drag to look around · pinch to zoom"}
      </span>
    </div>
  );
}
