"use client";
import dynamic from "next/dynamic";
import { ArrowUpRight, Gamepad2, Heart, Sparkles } from "lucide-react";
import { JarArt } from "./jar-art";
const Bedroom = dynamic(() => import("./pixel-bedroom"));
const WishJar = dynamic(() => import("./wish-jar"));
export type WorldSelection = {
  page: "room" | "wishes";
  initialTreasure?: number;
  inventory?: boolean;
  initialWish?: string;
} | null;

function RoomIllustration() {
  return (
    <svg viewBox="0 0 380 240" className="room-illustration" aria-hidden="true">
      <defs>
        <linearGradient id="room-preview-wall" x2="1" y2="1">
          <stop stopColor="#fce4f2" />
          <stop offset="1" stopColor="#e5c9ee" />
        </linearGradient>
      </defs>
      <ellipse cx="193" cy="219" rx="146" ry="15" fill="#e9c8dd" opacity=".5" />
      <path d="m35 136 145-72 166 80-146 81z" fill="#b98bb4" />
      <path d="m35 130 145-72 166 80-146 80z" fill="#f5dacd" />
      <path d="M35 130V42l145-31v47z" fill="#f1c5e1" />
      <path d="M180 11 346 49v89L180 58z" fill="url(#room-preview-wall)" />
      <path d="m36 40 144-31 167 38v6L180 15 36 46z" fill="#d69cce" />
      <path d="m53 53 48-12v48L53 109z" fill="#fff6f4" />
      <path d="m60 58 34-9v35l-34 15z" fill="#b0d7ed" />
      <path d="m75 54 5-2v39l-5 3z" fill="#fff5f3" />
      <path d="m57 76 40-13v5L57 82z" fill="#fff5f3" />
      <path d="m66 130 46-23 63 33-46 29z" fill="#ba8fac" />
      <path d="m66 122 46-23 63 33-46 29z" fill="#fff4ee" />
      <path d="m80 130 38-20 57 29-46 22z" fill="#eeaad0" />
      <path d="m72 120 22-11 16 8-22 12z" fill="#fffaf7" />
      <path d="m196 162 45-24 52 27-45 27z" fill="#d0b2e6" />
      <path d="m204 162 36-18 42 21-34 19z" fill="#f4c6de" />
      <path d="m220 106 92 33v23l-5 3v-23l-82-30v26l-5-2z" fill="#ba96af" />
      <path d="m208 97 25-14 93 35-24 14z" fill="#fff3ef" />
      <path d="m226 72 32 11v29l-32-11z" fill="#80637f" />
      <path d="m230 77 24 8v21l-24-8z" fill="#b5d5ec" />
      <path d="m265 87 32 11v29l-32-11z" fill="#80637f" />
      <path d="m269 92 24 8v21l-24-8z" fill="#c0afe7" />
      <path d="m237 110 33 12-9 4-33-12z" fill="#e8b2d7" />
      <path d="m284 140 17-9v28l-17 10z" fill="#ddb0dd" />
      <path d="m270 156 14-7 17 10-17 8z" fill="#edb6d6" />
      <path d="m199 42 35 8v21l-35-10z" fill="#fff8f1" />
      <path d="m209 49 6 2v-3l6 2v6l-6 6-6-9z" fill="#e797bd" />
      <g fill="#fff4cb">
        <rect x="192" y="26" width="5" height="5" />
        <rect x="221" y="34" width="5" height="5" />
        <rect x="251" y="42" width="5" height="5" />
        <rect x="281" y="49" width="5" height="5" />
        <rect x="311" y="56" width="5" height="5" />
      </g>
      <g transform="translate(180 157)">
        <rect x="-9" y="2" width="19" height="20" fill="#c3a4df" />
        <rect x="-12" y="-18" width="25" height="24" fill="#ffe3ca" />
        <path d="M-13-19h27v8H5v-3h-18z" fill="#75516b" />
        <rect x="-8" y="-5" width="3" height="4" fill="#75516b" />
        <rect x="5" y="-5" width="3" height="4" fill="#75516b" />
        <rect x="-15" y="-14" width="6" height="13" fill="#e59fcd" />
        <rect x="10" y="-14" width="6" height="13" fill="#e59fcd" />
        <rect x="-8" y="22" width="6" height="8" fill="#fff4f4" />
        <rect x="3" y="22" width="6" height="8" fill="#fff4f4" />
      </g>
      <g transform="translate(229 187)">
        <rect x="-7" y="-2" width="14" height="13" fill="#efacd0" />
        <rect x="-11" y="-16" width="23" height="19" fill="#fff9ee" />
        <rect x="-10" y="-22" width="6" height="7" fill="#fff9ee" />
        <rect x="5" y="-22" width="6" height="7" fill="#fff9ee" />
        <rect x="-7" y="-8" width="3" height="3" fill="#765474" />
        <rect x="6" y="-8" width="3" height="3" fill="#765474" />
        <rect x="3" y="-21" width="12" height="5" fill="#d78bb9" />
      </g>
    </svg>
  );
}
export function LittleWorld({
  owner,
  recipient,
  motion,
  milestones,
  selection,
  onSelect,
  onNavigate,
  unreadLetters,
}: {
  owner: boolean;
  recipient: boolean;
  motion: boolean;
  milestones: number;
  selection: WorldSelection;
  onSelect: (selection: WorldSelection) => void;
  onNavigate: (action: "letters" | "memories" | "wishes") => void;
  unreadLetters: number;
}) {
  return (
    <section
      className={`little-world ${motion ? "" : "world-still"}`}
      id="little-world"
      aria-labelledby="little-world-heading"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">A WORLD WITH YOUR NAME ON IT</span>
          <h2 id="little-world-heading">
            Your cozy little corner <span className="heading-sparkle">✧</span>
          </h2>
          <p>Make it yours. Make a wish. Stay a little while.</p>
        </div>
        <span className="world-level">
          <Sparkles size={14} /> {milestones} sparkle{" "}
          {milestones === 1 ? "milestone" : "milestones"}
        </span>
      </div>
      <div className="world-portals">
        <button className="world-portal bedroom-portal" onClick={() => onSelect({ page: "room" })}>
          <div className="portal-copy">
            <span className="portal-kicker">
              <Gamepad2 size={14} /> YOUR VERY OWN MINI WORLD
            </span>
            <h3>
              Home, sweet
              <br />
              <em>pixel home.</em>
            </h3>
            <p>
              A dream gaming setup, a little you, and a tiny friend. All waiting for your personal
              touch.
            </p>
            <span className="portal-link">
              Enter your bedroom <ArrowUpRight size={18} />
            </span>
          </div>
          <div className="portal-room-preview">
            <span className="portal-room-label">PLAYER 1’S HAPPY PLACE</span>
            <RoomIllustration />
            <span className="portal-companion-tag">
              <Heart size={12} fill="currentColor" /> A little friend lives here
            </span>
          </div>
        </button>
        <button className="world-portal jar-portal" onClick={() => onSelect({ page: "wishes" })}>
          <div>
            <span className="portal-kicker">
              <Sparkles size={14} /> LITTLE WISHES, BIG POSSIBILITIES
            </span>
            <h3>Your wish jar</h3>
            <p>
              A tiny place for everything
              <br />
              you’re dreaming of.
            </p>
            <span className="portal-link">
              Make a little wish <ArrowUpRight size={17} />
            </span>
          </div>
          <JarArt />
        </button>
      </div>
      {selection?.page === "room" && (
        <Bedroom
          editable={owner || recipient}
          motion={motion}
          onClose={() => onSelect(null)}
          initialTreasure={selection.initialTreasure}
          inventory={selection.inventory}
          onNavigate={onNavigate}
          unreadLetters={unreadLetters}
        />
      )}
      {selection?.page === "wishes" && (
        <WishJar
          owner={owner}
          recipient={recipient}
          motion={motion}
          onClose={() => onSelect(null)}
          initialWish={selection.initialWish}
        />
      )}
    </section>
  );
}
