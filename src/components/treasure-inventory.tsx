"use client";
import { useState, type CSSProperties } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  LockKeyhole,
  Sparkles,
} from "lucide-react";
import { getTreasure, rarityBands, type EquippedTreasures, type Treasure } from "@/lib/treasures";
import type { RoomState } from "@/lib/world";

export function RarityBadge({ treasure }: { treasure: Treasure }) {
  return (
    <span
      className={`rarity-badge rarity-${treasure.rarity.id}`}
      style={{ "--rarity": treasure.rarity.color } as CSSProperties}
    >
      <Sparkles size={10} />
      {treasure.rarity.name}
    </span>
  );
}
export function TreasureReward({ tier, compact = false }: { tier: number; compact?: boolean }) {
  const item = getTreasure(tier);
  return (
    <span
      className={`treasure-reward ${compact ? "compact" : ""}`}
      style={{ "--rarity": item.rarity.color } as CSSProperties}
    >
      <span className="treasure-glyph" aria-hidden="true">
        {item.icon}
      </span>
      <span>
        <RarityBadge treasure={item} />
        <strong>{item.name}</strong>
        <small>
          {item.slot === "room" ? "Room collectible" : "Companion collectible"} · Tier {item.tier}
        </small>
      </span>
    </span>
  );
}
export function TreasureInventory({
  room,
  equipped,
  disabled,
  onChange,
  initialTier,
}: {
  room: RoomState;
  equipped: EquippedTreasures;
  disabled: boolean;
  onChange: (next: EquippedTreasures) => void;
  initialTier?: number;
}) {
  const [page, setPage] = useState(
    Math.floor(((initialTier || Math.max(1, room.milestones)) - 1) / 6),
  );
  const maxPage = Math.floor(room.milestones / 6) + 1;
  const next = getTreasure(room.milestones + 1);
  const selectedRarity = getTreasure(Math.max(1, room.milestones)).rarity;
  return (
    <div className="treasure-inventory">
      <div className="treasure-intro">
        <span className="eyebrow">YOUR LITTLE TREASURE CHEST</span>
        <h3>{room.milestones} treasures earned</h3>
        <p>
          A new collectible at every tier. Rarer finds, finer details, and celestial editions as
          your story grows.
        </p>
        <div className="treasure-rarity-scale">
          {rarityBands.map((band) => (
            <span
              key={band.id}
              className={selectedRarity.rank >= band.rank && room.milestones ? "reached" : ""}
              style={{ "--rarity": band.color } as CSSProperties}
              title={`Tiers ${band.firstTier}+`}
            >
              {band.name}
              <small>{band.firstTier}+</small>
            </span>
          ))}
        </div>
      </div>
      <p className="treasure-next">
        <Sparkles size={13} /> Next: {next.name} at {next.positiveCount} positive stickers.
      </p>
      <div className="treasure-grid">
        {Array.from({ length: 6 }, (_, index) => {
          const item = getTreasure(page * 6 + index + 1),
            earned = item.tier <= room.milestones,
            selected = equipped[item.slot] === item.tier;
          return (
            <button
              type="button"
              key={item.tier}
              className={`treasure-card ${selected ? "equipped" : ""} ${earned ? "earned" : "locked"}`}
              disabled={disabled || !earned}
              aria-pressed={selected}
              aria-label={`${selected ? "Unequip" : earned ? "Equip" : "Locked"} ${item.name}, tier ${item.tier}`}
              style={{ "--rarity": item.rarity.color } as CSSProperties}
              onClick={() => onChange({ ...equipped, [item.slot]: selected ? null : item.tier })}
            >
              <span className="treasure-card-top">
                <RarityBadge treasure={item} />
                <small>#{item.tier}</small>
              </span>
              <span className="treasure-item-art" aria-hidden="true">
                {item.icon}
                <i>✧</i>
              </span>
              <strong>{item.name}</strong>
              <span className="treasure-card-description">{item.description}</span>
              <small className="treasure-card-slot">
                {item.slot === "room" ? "For your room" : "For your companion"}
              </small>
              <span className="treasure-card-status">
                {selected ? (
                  <>
                    <Check size={12} /> Equipped
                  </>
                ) : earned ? (
                  "Yours to keep"
                ) : (
                  <>
                    <LockKeyhole size={11} /> {item.positiveCount} plus stickers
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="treasure-pagination">
        <button
          className="icon-button"
          aria-label="Previous treasure tiers"
          disabled={page === 0}
          onClick={() => setPage((p) => p - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <span>
          Tiers {page * 6 + 1}–{page * 6 + 6}
        </span>
        <button
          className="icon-button"
          aria-label="Next treasure tiers"
          disabled={page >= maxPage}
          onClick={() => setPage((p) => p + 1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="treasure-equipped" aria-label="Equipped treasures">
        {(["room", "companion"] as const).map((slot) => (
          <div key={slot}>
            <span>{slot === "room" ? "Room stand" : "Companion magic"}</span>
            <strong>
              {equipped[slot] === null ? "Nothing equipped yet" : getTreasure(equipped[slot]!).name}
            </strong>
            {equipped[slot] !== null && (
              <button
                className="button text-button small"
                disabled={disabled}
                onClick={() => onChange({ ...equipped, [slot]: null })}
              >
                Remove {slot} treasure
              </button>
            )}
          </div>
        ))}
      </div>
      <section className="repair-keepsakes" aria-label="Mended-heart keepsakes">
        <h4>
          <HeartHandshake size={17} /> A little heart, mended together
        </h4>
        <p>
          The first acknowledged repair unlocks this keepsake set. It stays yours; more minus
          stickers don’t make it rarer.
        </p>
        <div className="world-buttons">
          <button
            className="button secondary small"
            disabled={disabled || !room.mendedCount}
            aria-pressed={equipped.repairRoom}
            onClick={() => onChange({ ...equipped, repairRoom: !equipped.repairRoom })}
          >
            {equipped.repairRoom ? <Check size={13} /> : <HeartHandshake size={13} />}Display mended
            heart
          </button>
          <button
            className="button secondary small"
            disabled={disabled || !room.mendedCount}
            aria-pressed={equipped.repairCompanion}
            onClick={() => onChange({ ...equipped, repairCompanion: !equipped.repairCompanion })}
          >
            {equipped.repairCompanion ? <Check size={13} /> : <HeartHandshake size={13} />}Wear
            mended-heart charm
          </button>
        </div>
        {room.mendedCount !== undefined && (
          <small>
            {room.mendedCount
              ? `${room.mendedCount} little ${room.mendedCount === 1 ? "story" : "stories"} mended together.`
              : "Open a minus sticker to begin an optional private repair."}
          </small>
        )}
      </section>
      <p className="room-gift-note">
        One tier treasure per slot. These layer with your regular accessories. Save your room to
        keep your choices.
      </p>
    </div>
  );
}
