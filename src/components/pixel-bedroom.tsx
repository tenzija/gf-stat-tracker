"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Check,
  Gamepad2,
  Gift,
  Heart,
  LockKeyhole,
  Move,
  RotateCw,
  Save,
  Sparkles,
} from "lucide-react";
import { Dialog } from "./dialog";
import { api } from "@/lib/client-api";
import { characters, characterInfo } from "@/lib/types";
import { TreasureInventory } from "./treasure-inventory";
import {
  accessories,
  dailyMessage,
  decorations,
  defaultRoom,
  hairColors,
  layoutProblem,
  palettes,
  pieceNames,
  setups,
  skinTones,
  unlocked,
  unlockLabel,
  type Piece,
  type RoomConfig,
  type RoomState,
} from "@/lib/world";

const Scene = dynamic(() => import("./pixel-room-scene"), {
  ssr: false,
  loading: () => (
    <div className="room-stage loading-room" role="status">
      Unpacking your little world…
    </div>
  ),
});
type Props = {
  editable: boolean;
  motion: boolean;
  onClose: () => void;
  initialTreasure?: number;
  inventory?: boolean;
};
type Tab = "room" | "gaming" | "avatar" | "companion" | "treasures";
const tabs: { id: Tab; label: string }[] = [
  { id: "room", label: "Bedroom" },
  { id: "gaming", label: "Gaming setup" },
  { id: "avatar", label: "Your avatar" },
  { id: "companion", label: "Companion" },
  { id: "treasures", label: "Treasure collection" },
];

function Choices({
  label,
  items,
  value,
  room,
  onChange,
  disabled = false,
}: {
  label: string;
  items: readonly {
    id: string;
    name: string;
    color?: string;
    description?: string;
    milestones: number;
    visits?: number;
  }[];
  value: string;
  room: RoomState;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="world-fieldset" disabled={disabled}>
      <legend>{label}</legend>
      <div className="room-options">
        {items.map((item) => {
          const available = unlocked(item, room.milestones, room.visits);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={value === item.id}
              disabled={!available}
              onClick={() => onChange(item.id)}
              className="room-option"
              title={item.description}
            >
              {item.color && <span className="room-swatch" style={{ background: item.color }} />}
              <span>
                <strong>{item.name}</strong>
                {!available ? (
                  <small>
                    <LockKeyhole size={11} /> {unlockLabel(item)}
                  </small>
                ) : item.description ? (
                  <small>{item.description}</small>
                ) : null}
              </span>
              {value === item.id && <Check size={15} />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
function ColorChoices({
  label,
  colors,
  value,
  onChange,
  disabled,
}: {
  label: string;
  colors: readonly string[];
  value: string;
  onChange: (color: string) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="world-fieldset" disabled={disabled}>
      <legend>{label}</legend>
      <div className="room-colors">
        {colors.map((color, i) => (
          <button
            type="button"
            key={color}
            aria-label={`${label} ${i + 1}`}
            aria-pressed={color === value}
            style={{ "--swatch": color } as CSSProperties}
            onClick={() => onChange(color)}
          >
            {color === value ? <Check size={17} /> : null}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
export default function PixelBedroom({
  editable,
  motion,
  onClose,
  initialTreasure,
  inventory,
}: Props) {
  const [room, setRoom] = useState<RoomState | null>(null),
    [draft, setDraft] = useState<RoomConfig | null>(null);
  const [tab, setTab] = useState<Tab>(inventory || initialTreasure ? "treasures" : "room"),
    [selected, setSelected] = useState<Piece | null>(null);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [notice, setNotice] = useState(""),
    [confirmClose, setConfirmClose] = useState(false),
    [play, setPlay] = useState(0),
    [companionNote, setCompanionNote] = useState("");
  const active = useRef(true),
    operation = useRef(false);
  const loadVersion = useRef(0);
  const dirty = Boolean(room && draft && JSON.stringify(room.config) !== JSON.stringify(draft));
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  const load = useCallback(async (refresh = false) => {
    const version = ++loadVersion.current;
    try {
      const result = await api<{ room: RoomState }>("/api/room");
      if (!active.current || version !== loadVersion.current || operation.current) return;
      if (refresh && dirtyRef.current) {
        setRoom((old) =>
          old
            ? {
                ...old,
                visits: result.room.visits,
                claimedToday: result.room.claimedToday,
                day: result.room.day,
                milestones: result.room.milestones,
                mendedCount: result.room.mendedCount,
              }
            : result.room,
        );
      } else {
        setRoom(result.room);
        setDraft(result.room.config);
      }
      setError("");
    } catch (e) {
      if (active.current && version === loadVersion.current)
        setError(e instanceof Error ? e.message : "Couldn't open the bedroom.");
    } finally {
      if (active.current && version === loadVersion.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    const timer = setTimeout(() => void load(), 0);
    const focus = () => {
      if (!operation.current) void load(true);
    };
    window.addEventListener("focus", focus);
    const interval = setInterval(() => {
      if (!document.hidden) focus();
    }, 60_000);
    return () => {
      active.current = false;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", focus);
    };
  }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);
  function update(change: Partial<RoomConfig>) {
    if (!editable || busy || !draft) return;
    setDraft({ ...draft, ...change });
    dirtyRef.current = true;
    setNotice("");
    setError("");
  }
  function place(x: number, z: number, turn?: number) {
    if (!selected || !draft || !editable || busy) return;
    const layout = {
      ...draft.layout,
      [selected]: {
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        turn: turn ?? draft.layout[selected].turn,
      },
    };
    const problem = layoutProblem(layout, draft.treasures.room !== null);
    if (problem) {
      setNotice(problem);
      return;
    }
    update({ layout });
  }
  async function save() {
    if (operation.current || !draft || !room) return;
    operation.current = true;
    loadVersion.current++;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ room: RoomState }>("/api/room", "PATCH", {
        config: draft,
        revision: room.revision,
      });
      if (active.current) {
        setRoom(result.room);
        setDraft(result.room.config);
        setNotice("Saved. Your little world is exactly how you left it. ♡");
      }
    } catch (e) {
      if (active.current) setError(e instanceof Error ? e.message : "Couldn't save your room.");
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function hello() {
    if (operation.current) return;
    operation.current = true;
    loadVersion.current++;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ room: RoomState; awarded: boolean }>("/api/room/daily", "POST");
      if (!active.current) return;
      // Keep unsaved decoration choices and their revision; a hello is independent of decorating.
      setRoom((old) =>
        old
          ? {
              ...old,
              visits: result.room.visits,
              claimedToday: result.room.claimedToday,
              day: result.room.day,
              milestones: result.room.milestones,
              mendedCount: result.room.mendedCount,
            }
          : result.room,
      );
      const unlock =
        result.room.visits === 3
          ? " Your Bloom buddy flower is unlocked!"
          : result.room.visits === 7
            ? " Your Seven little hellos star is unlocked!"
            : "";
      setCompanionNote(
        result.awarded
          ? `A little hello, saved with love.${unlock}`
          : "Today's hello is already tucked away. Stay and play as long as you like.",
      );
      setPlay((n) => n + 1);
      setNotice(
        result.awarded
          ? `Daily hello collected! ${result.room.visits} happy visits.${unlock}`
          : "You already collected today's hello.",
      );
    } catch (e) {
      if (active.current) setError(e instanceof Error ? e.message : "Couldn't save your hello.");
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  function close() {
    if (busy) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }
  const disabled = !editable || busy;
  return (
    <Dialog
      title="Your pixel bedroom"
      onClose={close}
      className={`bedroom-dialog ${motion ? "" : "world-still"}`}
    >
      <header className="world-dialog-heading">
        <span className="eyebrow">
          <Gamepad2 size={14} /> PLAYER ONE’S HAPPY PLACE
        </span>
        <h2>
          Your pixel bedroom<span>♡</span>
        </h2>
        <p>A little space that feels a lot like you.</p>
      </header>
      {loading && (
        <p className="world-loading" role="status">
          Finding the key to your room…
        </p>
      )}
      {!loading && !room && (
        <div className="world-empty">
          <p role="alert">{error}</p>
          <button
            className="button secondary"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Try again
          </button>
        </div>
      )}
      {room && draft && (
        <>
          <div className="room-progress">
            <span>
              <Sparkles size={14} /> {room.milestones} sparkle{" "}
              {room.milestones === 1 ? "milestone" : "milestones"}
            </span>
            <span>
              <Heart size={14} /> {room.visits} daily {room.visits === 1 ? "hello" : "hellos"}
            </span>
            <span className="room-save-state">
              {dirty ? "Unsaved little changes" : "All cozy & saved"}
            </span>
          </div>
          <div className="bedroom-workspace">
            <div className="room-view-column">
              <Scene
                config={draft}
                selected={selected}
                editable={editable && !busy}
                motion={motion}
                play={play}
                onSelect={setSelected}
                onPlace={place}
              />
              <div className="companion-bubble">
                <span className="companion-avatar" aria-hidden="true">
                  ♡
                </span>
                <div>
                  <strong>{draft.companion.name} says…</strong>
                  <p aria-live="polite">{companionNote || dailyMessage(room.day)}</p>
                </div>
              </div>
              <div className="companion-actions">
                <button
                  className="button secondary small"
                  onClick={() => {
                    setPlay((n) => n + 1);
                    setCompanionNote(
                      [
                        "A tiny happy dance, just for you! ♡",
                        "Co-op mode: you + me + a very cozy afternoon.",
                        "Sending you the world's tiniest hug.",
                      ][play % 3],
                    );
                  }}
                >
                  <Heart size={14} /> Play with {draft.companion.name}
                </button>
                {editable && (
                  <button
                    className="button primary small"
                    disabled={busy || room.claimedToday}
                    onClick={() => void hello()}
                  >
                    {room.claimedToday ? <Check size={15} /> : <Gift size={15} />}
                    {room.claimedToday ? "Today’s hello collected" : "Collect today’s hello"}
                  </button>
                )}
              </div>
              <p className="room-gift-note">
                A flower after 3 hellos · a star after 7. Any days count. A new hello opens at
                midnight in Belgrade.
              </p>
            </div>
            <div className="room-editor">
              {!editable && (
                <p className="world-lock">
                  <LockKeyhole size={15} /> Open your private invitation to decorate, or unlock
                  Owner mode.
                </p>
              )}
              <div className="room-tabs" role="tablist" aria-label="Decorating categories">
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    id={`room-tab-${item.id}`}
                    role="tab"
                    aria-label={item.label}
                    aria-selected={tab === item.id}
                    tabIndex={tab === item.id ? 0 : -1}
                    aria-controls={`room-panel-${item.id}`}
                    onClick={() => setTab(item.id)}
                    onKeyDown={(event) => {
                      const index = tabs.findIndex((entry) => entry.id === tab);
                      const next =
                        event.key === "ArrowRight"
                          ? (index + 1) % tabs.length
                          : event.key === "ArrowLeft"
                            ? (index + tabs.length - 1) % tabs.length
                            : event.key === "Home"
                              ? 0
                              : event.key === "End"
                                ? tabs.length - 1
                                : null;
                      if (next === null) return;
                      event.preventDefault();
                      setTab(tabs[next].id);
                      document.getElementById(`room-tab-${tabs[next].id}`)?.focus();
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div
                className="room-panel"
                role="tabpanel"
                id={`room-panel-${tab}`}
                aria-labelledby={`room-tab-${tab}`}
              >
                {tab === "treasures" && (
                  <TreasureInventory
                    room={room}
                    equipped={draft.treasures}
                    disabled={disabled}
                    initialTier={initialTreasure}
                    onChange={(treasures) => {
                      update({ treasures });
                      if (treasures.room !== draft.treasures.room)
                        setSelected(treasures.room === null ? null : "treasure");
                    }}
                  />
                )}
                {tab === "room" && (
                  <>
                    <Choices
                      label="Room palette"
                      items={palettes}
                      value={draft.palette}
                      room={room}
                      disabled={disabled}
                      onChange={(palette) => update({ palette })}
                    />
                    <Choices
                      label="On your walls"
                      items={decorations}
                      value={draft.decor}
                      room={room}
                      disabled={disabled}
                      onChange={(decor) => update({ decor: decor as RoomConfig["decor"] })}
                    />
                  </>
                )}
                {tab === "gaming" && (
                  <>
                    <div className="room-editor-intro">
                      <Gamepad2 size={24} />
                      <h3>Your dream setup</h3>
                      <p>
                        From cozy gaming nights to your own streaming studio. Each upgrade is yours
                        to keep.
                      </p>
                    </div>
                    <Choices
                      label="Gaming station"
                      items={setups}
                      value={draft.setup}
                      room={room}
                      disabled={disabled}
                      onChange={(setup) => update({ setup: setup as RoomConfig["setup"] })}
                    />
                  </>
                )}
                {tab === "avatar" && (
                  <>
                    <p className="room-editor-caption">
                      This is you, player one. Your little companion is a separate friend.
                    </p>
                    <ColorChoices
                      label="Skin tone"
                      colors={skinTones}
                      value={draft.avatar.skin}
                      disabled={disabled}
                      onChange={(skin) => update({ avatar: { ...draft.avatar, skin } })}
                    />
                    <ColorChoices
                      label="Hair color"
                      colors={hairColors}
                      value={draft.avatar.hair}
                      disabled={disabled}
                      onChange={(hair) => update({ avatar: { ...draft.avatar, hair } })}
                    />
                    <Choices
                      label="Hair style"
                      items={[
                        { id: "long", name: "Long & lovely", milestones: 0 },
                        { id: "bob", name: "Little bob", milestones: 0 },
                        { id: "buns", name: "Space buns", milestones: 0 },
                      ]}
                      value={draft.avatar.style}
                      room={room}
                      disabled={disabled}
                      onChange={(style) =>
                        update({
                          avatar: {
                            ...draft.avatar,
                            style: style as RoomConfig["avatar"]["style"],
                          },
                        })
                      }
                    />
                    <Choices
                      label="Outfit color"
                      items={palettes}
                      value={draft.avatar.outfit}
                      room={room}
                      disabled={disabled}
                      onChange={(outfit) => update({ avatar: { ...draft.avatar, outfit } })}
                    />
                    <Choices
                      label="Finishing touch"
                      items={[
                        { id: "bow", name: "Sweet bow", milestones: 0 },
                        { id: "headphones", name: "Gamer headphones", milestones: 0 },
                      ]}
                      value={draft.avatar.accessory}
                      room={room}
                      disabled={disabled}
                      onChange={(accessory) =>
                        update({
                          avatar: { ...draft.avatar, accessory: accessory as "bow" | "headphones" },
                        })
                      }
                    />
                  </>
                )}
                {tab === "companion" && (
                  <>
                    <label className="world-input-label">
                      Your companion’s name
                      <input
                        maxLength={24}
                        value={draft.companion.name}
                        disabled={disabled}
                        onChange={(e) =>
                          update({ companion: { ...draft.companion, name: e.target.value } })
                        }
                      />
                    </label>
                    <Choices
                      label="Pick your little friend"
                      items={characters.map((id) => ({
                        id,
                        name: characterInfo[id].name,
                        milestones: 0,
                      }))}
                      value={draft.companion.character}
                      room={room}
                      disabled={disabled}
                      onChange={(character) =>
                        update({
                          companion: {
                            ...draft.companion,
                            character: character as RoomConfig["companion"]["character"],
                          },
                        })
                      }
                    />
                    <Choices
                      label="Accessory color"
                      items={palettes}
                      value={draft.companion.color}
                      room={room}
                      disabled={disabled}
                      onChange={(color) => update({ companion: { ...draft.companion, color } })}
                    />
                    <Choices
                      label="Tiny treasures"
                      items={accessories}
                      value={draft.companion.accessory}
                      room={room}
                      disabled={disabled}
                      onChange={(accessory) =>
                        update({
                          companion: {
                            ...draft.companion,
                            accessory: accessory as RoomConfig["companion"]["accessory"],
                          },
                        })
                      }
                    />
                  </>
                )}
              </div>
              {editable && (
                <details className="room-arrange">
                  <summary>
                    <Move size={15} /> Arrange your room
                  </summary>
                  <p>
                    Select an item, then tap an empty spot on the floor or use the arrows. Drag the
                    room to look around.
                  </p>
                  <label className="world-input-label">
                    Move an item
                    <select
                      value={selected || ""}
                      disabled={busy}
                      onChange={(e) => setSelected((e.target.value as Piece) || null)}
                    >
                      <option value="">Choose a piece…</option>
                      {Object.entries(pieceNames).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selected && (
                    <>
                      <div className="room-nudge">
                        <button
                          disabled={busy}
                          aria-label="Move left"
                          onClick={() =>
                            place(draft.layout[selected].x - 0.25, draft.layout[selected].z)
                          }
                        >
                          ←
                        </button>
                        <button
                          disabled={busy}
                          aria-label="Move toward back wall"
                          onClick={() =>
                            place(draft.layout[selected].x, draft.layout[selected].z - 0.25)
                          }
                        >
                          ↑
                        </button>
                        <button
                          disabled={busy}
                          aria-label="Move toward front"
                          onClick={() =>
                            place(draft.layout[selected].x, draft.layout[selected].z + 0.25)
                          }
                        >
                          ↓
                        </button>
                        <button
                          disabled={busy}
                          aria-label="Move right"
                          onClick={() =>
                            place(draft.layout[selected].x + 0.25, draft.layout[selected].z)
                          }
                        >
                          →
                        </button>
                        <button
                          disabled={busy}
                          aria-label="Rotate selected item"
                          onClick={() =>
                            place(
                              draft.layout[selected].x,
                              draft.layout[selected].z,
                              (draft.layout[selected].turn + 1) % 4,
                            )
                          }
                        >
                          <RotateCw size={15} />
                        </button>
                      </div>
                      <small>
                        {pieceNames[selected]}: {draft.layout[selected].x},{" "}
                        {draft.layout[selected].z} · {draft.layout[selected].turn * 90}°
                      </small>
                    </>
                  )}
                  <button
                    className="button text-button small"
                    disabled={busy}
                    onClick={() => update({ layout: structuredClone(defaultRoom.layout) })}
                  >
                    Reset furniture layout
                  </button>
                </details>
              )}
            </div>
          </div>
          <footer className="room-footer">
            <div aria-live="polite">
              {error ? (
                <p className="world-error" role="alert">
                  {error}
                </p>
              ) : (
                <p>
                  {notice ||
                    "Every 3 positive stickers unlock another sparkle milestone. Explore the collection at your own pace."}
                </p>
              )}
            </div>
            {editable && (
              <div className="world-buttons">
                <button
                  className="button secondary small"
                  disabled={busy}
                  onClick={() => {
                    if (dirty) setConfirmClose(true);
                    else void load();
                  }}
                >
                  {dirty ? "Discard changes…" : "Refresh room"}
                </button>
                <button
                  className="button primary small"
                  disabled={busy || !dirty || !draft.companion.name.trim()}
                  onClick={() => void save()}
                >
                  <Save size={15} />
                  {busy ? "Saving…" : "Save my room"}
                </button>
              </div>
            )}
          </footer>
        </>
      )}
      {confirmClose && (
        <div className="room-discard" role="alert">
          <strong>Keep your little changes?</strong>
          <p>Save your room first, or discard these changes.</p>
          <div className="world-buttons">
            <button className="button primary small" onClick={() => setConfirmClose(false)}>
              Keep decorating
            </button>
            <button
              className="button secondary small"
              onClick={() => {
                setConfirmClose(false);
                void load();
              }}
            >
              Discard & reload
            </button>
            <button className="button text-button small" onClick={onClose}>
              Discard & close
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
