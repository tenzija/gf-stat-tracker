"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Gift,
  Heart,
  HeartHandshake,
  House,
  Camera,
  Inbox,
  LockKeyhole,
  LogOut,
  MessageCircleHeart,
  Minus,
  Pause,
  Play,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Dialog } from "./dialog";
import { LoveLetters } from "./love-letters";
import { LittleWorld, type WorldSelection } from "./little-world";
import { TreasureReward } from "./treasure-inventory";
import { getTreasure } from "@/lib/treasures";
import { MomentDialog } from "./moment-dialog";
import { PhotoPicker } from "./photo-picker";
import { InvitationControls, useRecipientAccess } from "./recipient-access";
import { Today, ActivityInbox, useActivity } from "./today";
import type { ActivityItem } from "@/lib/living";
import { api } from "@/lib/client-api";
import {
  characterInfo,
  characters,
  getMilestoneInfo,
  reactionInfo,
  type MemoryPhoto,
  type Board,
  type Character,
  type Milestone,
  type Sticker,
  type StickerKind,
  type LetterPreview,
  type LoveLetter,
} from "@/lib/types";

type Modal = "login" | "sticker" | "settings" | "magic" | "how" | null;
type Preferences = { sound: boolean; motion: boolean };
const PhotoMemories = dynamic(() => import("./photo-memories"));

function CharacterImage({
  character,
  size = 80,
  className = "",
  priority = false,
}: {
  character: Character;
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  const info = characterInfo[character];
  return (
    <Image
      src={info.image}
      width={size}
      height={size}
      className={`character-image ${className}`}
      alt={info.name}
      priority={priority}
    />
  );
}

function PixelHeart({ className = "" }: { className?: string }) {
  return <span className={`pixel-heart ${className}`} aria-hidden="true" />;
}

function chime() {
  try {
    const context = new AudioContext();
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * 0.11;
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.24);
    });
    setTimeout(() => void context.close(), 1000);
  } catch {
    /* Sound is an optional enhancement. */
  }
}

function useCelebration(preferences: Preferences) {
  return useCallback(async () => {
    if (preferences.sound) chime();
    if (!preferences.motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const { default: confetti } = await import("canvas-confetti");
    const options = {
      particleCount: 65,
      spread: 85,
      startVelocity: 32,
      gravity: 0.9,
      ticks: 160,
      colors: ["#f36a9e", "#fbbcd3", "#d2b3ef", "#ffe397", "#9cd9c8"],
      disableForReducedMotion: true,
      zIndex: 1000,
    };
    void confetti({ ...options, origin: { x: 0.2, y: 0.65 }, angle: 65 });
    void confetti({ ...options, origin: { x: 0.8, y: 0.65 }, angle: 115 });
  }, [preferences]);
}

export function LoveArcade({
  initialBoard,
  initialOwner,
}: {
  initialBoard: Board;
  initialOwner: boolean;
}) {
  const [board, setBoard] = useState(initialBoard);
  const [owner, setOwner] = useState(initialOwner);
  const {
    recipient,
    message: invitationMessage,
    setMessage: setInvitationMessage,
    lock: lockReplies,
  } = useRecipientAccess();
  const [lettersOpen, setLettersOpen] = useState(false);
  const [selectedLetter, setSelectedLetter] = useState<LetterPreview | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [returnToRoom, setReturnToRoom] = useState(false);
  const activity = useActivity(owner, recipient);
  const [worldOpen, setWorldOpen] = useState<WorldSelection>(null);
  const [preferences, setPreferences] = useState<Preferences>({ sound: false, motion: true });
  const [modal, setModal] = useState<Modal>(null);
  const [filter, setFilter] = useState<"all" | "photos" | StickerKind>("all");
  const [selectedSticker, setSelectedSticker] = useState<Sticker | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState<Character>("kitty");
  const [milestone, setMilestone] = useState<Milestone | null>(null);
  const [toast, setToast] = useState("");
  const [syncError, setSyncError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [journeyPage, setJourneyPage] = useState(Math.floor(initialBoard.milestones.length / 4));
  const requestLimit = useRef(60);
  const seenMilestone = useRef(0);
  const modalOpen = useRef(false);
  const celebrate = useCelebration(preferences);
  const celebrationRef = useRef(celebrate);
  useEffect(() => {
    celebrationRef.current = celebrate;
  }, [celebrate]);
  useEffect(() => {
    modalOpen.current = Boolean(
      modal ||
      milestone ||
      selectedSticker ||
      lettersOpen ||
      worldOpen ||
      inboxOpen ||
      memoriesOpen,
    );
  }, [modal, milestone, selectedSticker, lettersOpen, worldOpen, inboxOpen, memoriesOpen]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem("love-arcade-preferences") || "null");
        if (saved && typeof saved.sound === "boolean" && typeof saved.motion === "boolean")
          setPreferences(saved);
        seenMilestone.current = Number(localStorage.getItem("love-arcade-seen-milestone")) || 0;
      } catch {
        /* The board works with browser storage disabled. */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const receiveBoard = useCallback((next: Board) => {
    setBoard((previous) => (next.totalStickers >= previous.totalStickers ? next : previous));
    setSyncError(false);
    const latest = next.milestones.at(-1);
    if (latest && latest.id > seenMilestone.current && !modalOpen.current) {
      seenMilestone.current = latest.id;
      try {
        localStorage.setItem("love-arcade-seen-milestone", String(latest.id));
      } catch {
        /* Optional preference. */
      }
      setMilestone(latest);
      void celebrationRef.current();
    }
  }, []);
  const refreshKeepsakes = useCallback(async () => {
    receiveBoard(await api<Board>(`/api/board?limit=${requestLimit.current}`));
  }, [receiveBoard]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    async function refresh() {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const next = await api<Board>(`/api/board?limit=${requestLimit.current}`);
        if (!cancelled) receiveBoard(next);
      } catch {
        if (!cancelled) setSyncError(true);
      } finally {
        inFlight = false;
      }
    }
    const first = setTimeout(refresh, 1200);
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [receiveBoard]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function changePreference(key: keyof Preferences) {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    try {
      localStorage.setItem("love-arcade-preferences", JSON.stringify(next));
    } catch {
      /* Optional preference. */
    }
    if (key === "sound" && next.sound) chime();
  }

  function stickerSaved(next: Board, unlocked: Milestone | null) {
    setBoard(next);
    setModal(null);
    setToast("A new little moment, saved with love.");
    if (unlocked) {
      seenMilestone.current = unlocked.id;
      try {
        localStorage.setItem("love-arcade-seen-milestone", String(unlocked.id));
      } catch {
        /* Optional preference. */
      }
      setMilestone(unlocked);
      setJourneyPage(Math.floor((unlocked.id - 1) / 4));
      void celebrate();
    } else if (next.stickers[0]?.kind === "plus") void celebrate();
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      requestLimit.current = Math.min(requestLimit.current + 60, 1000);
      receiveBoard(await api<Board>(`/api/board?limit=${requestLimit.current}`));
    } catch {
      setToast("Couldn't load more moments. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  const visibleStickers = board.stickers.filter(
    (sticker) =>
      filter === "all" || (filter === "photos" ? Boolean(sticker.photo) : sticker.kind === filter),
  );
  const progress = board.positiveCount % 3;
  const nextOrdinal = Math.floor(board.positiveCount / 3) + 1;
  const nextMilestone = getMilestoneInfo(nextOrdinal);
  function section(id: string) {
    requestAnimationFrame(() => {
      const element = document.getElementById(id);
      element?.scrollIntoView({
        behavior:
          preferences.motion && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "smooth"
            : "instant",
        block: "start",
      });
      const heading = element?.querySelector("h2");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
  }
  function closeInbox() {
    setInboxOpen(false);
    activity.setPage(0);
    void activity.refresh();
  }
  async function openMoment(id: string) {
    const sticker = await api<Sticker>(`/api/moments/${id}`);
    setInboxOpen(false);
    setSelectedSticker(sticker);
  }
  async function openActivity(item: ActivityItem) {
    if (item.kind === "letter") {
      const letter = await api<LoveLetter>(`/api/letters/${item.targetId}`);
      setInboxOpen(false);
      setSelectedLetter(letter);
    } else if (item.kind === "milestone") {
      setInboxOpen(false);
      setWorldOpen({ page: "room", initialTreasure: Number(item.targetId) });
    } else if (item.kind === "wish") {
      setInboxOpen(false);
      setWorldOpen({ page: "wishes", initialWish: item.targetId });
    } else await openMoment(item.targetId);
    if (!item.pending) {
      try {
        await activity.mark(item);
      } catch {
        setToast(
          "Your update opened. Its read marker couldn't sync; you can mark it read from your inbox.",
        );
      }
    }
  }
  function roomNavigate(action: "letters" | "memories" | "wishes") {
    setWorldOpen(null);
    if (action === "wishes") {
      setReturnToRoom(true);
      setWorldOpen({ page: "wishes" });
    } else if (action === "memories") {
      setReturnToRoom(true);
      setMemoriesOpen(true);
    } else if (action === "letters" && board.letters.length) {
      const next =
        board.letters.find((letter) => !activity.feed?.readLetters.includes(letter.id)) ||
        board.letters[0];
      setReturnToRoom(true);
      setSelectedLetter(next);
    } else {
      setFilter("photos");
      section(action === "letters" ? "love-letters" : "collection");
    }
  }
  function selectWorld(selection: WorldSelection) {
    if (!selection && returnToRoom) {
      setReturnToRoom(false);
      setWorldOpen({ page: "room" });
    } else {
      setWorldOpen(selection);
      if (!selection) void activity.refresh();
    }
  }

  return (
    <div className="arcade" data-motion={preferences.motion ? "on" : "off"}>
      <div className="top-ribbon">
        <span>♡</span> a little love, a little magic, a whole lot of you <span>♡</span>
      </div>
      <header className="site-header shell">
        <a className="brand" href="#" aria-label="Love Arcade home">
          <span className="brand-mark">
            <PixelHeart />
          </span>
          <span>
            love<span className="brand-accent">arcade</span>
            <small>MADE JUST FOR YOU</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#collection">
            <Heart size={15} /> Your board
          </a>
          <a href="#milestones">
            <Star size={15} /> Milestones
          </a>
          <a href="#love-letters">
            <MessageCircleHeart size={15} /> Love letters
          </a>
          <a href="#little-world">
            <Sparkles size={15} /> Her world
          </a>
        </nav>
        <div className="header-tools">
          <button
            className="icon-button"
            title={preferences.sound ? "Turn sound off" : "Turn sound on"}
            aria-label={preferences.sound ? "Turn sound off" : "Turn sound on"}
            aria-pressed={preferences.sound}
            onClick={() => changePreference("sound")}
          >
            {preferences.sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <button
            className="icon-button motion-toggle"
            title={preferences.motion ? "Pause animations" : "Play animations"}
            aria-label={preferences.motion ? "Pause animations" : "Play animations"}
            aria-pressed={!preferences.motion}
            onClick={() => changePreference("motion")}
          >
            {preferences.motion ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <span className="player-pill">
            <span className="status-dot" /> just for {board.name}
          </span>
        </div>
      </header>

      <main id="main" className="shell">
        <Today
          name={board.name}
          dedication={board.dedication}
          owner={owner}
          personal={owner || recipient}
          activity={activity}
          onRoom={() => setWorldOpen({ page: "room" })}
          onInbox={() => {
            activity.setPage(0);
            setInboxOpen(true);
          }}
          onOpen={openActivity}
          onMemory={openMoment}
        />
        {syncError && (
          <div className="sync-notice" role="status">
            Your connection is taking a little break. Showing your last saved moments; we’ll
            reconnect automatically.
          </div>
        )}
        <section className="hero-window" aria-labelledby="hero-heading">
          <div className="window-bar">
            <span className="window-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>our_little_happy_place.exe</span>
            <span aria-hidden="true">♡</span>
          </div>
          <div className="hero-body">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="tiny-star">✦</span> PLAYER ONE: {board.name.toUpperCase()}
              </div>
              <h1 id="hero-heading">
                A little world.
                <br />
                All for <span>you.</span>
                <span className="heading-sparkle" aria-hidden="true">
                  ✧
                </span>
              </h1>
              <p>
                A place for your little wins, your sweetest moments,
                <br className="desktop-break" /> and all the things that make you so special.
              </p>
              <div className="hero-actions">
                <a className="button primary" href="#collection">
                  My sticker book <ArrowRight size={17} />
                </a>
                <button
                  className="button text-button"
                  onClick={() => {
                    setModal("magic");
                    void celebrate();
                  }}
                >
                  <Sparkles size={17} /> A little surprise
                </button>
              </div>
              <div className="hero-footnote">
                <span className="mini-hearts" aria-hidden="true">
                  ♥ ♥ ♥
                </span>{" "}
                Every little moment deserves a little love.
              </div>
            </div>
            <div className="hero-art">
              <Image
                src="/art/picnic.webp"
                alt="Hello Kitty, My Melody, Cinnamoroll and Kuromi having a magical pink picnic on the clouds"
                fill
                priority
                sizes="(max-width: 700px) 100vw, (max-width: 1200px) 50vw, 560px"
                className="picnic-image"
              />
              <div className="art-sticker">
                <PixelHeart /> certified sweetheart energy
              </div>
              <span className="floating-sparkle sparkle-one" aria-hidden="true">
                ✦
              </span>
              <span className="floating-sparkle sparkle-two" aria-hidden="true">
                ✧
              </span>
            </div>
          </div>
          <div className="hero-caption">
            <span>
              <Heart size={13} fill="currentColor" /> A tiny universe with you at the center.
            </span>
            <span className="pixel-caption">100% YOU · 100% LOVED</span>
          </div>
        </section>

        <div className="section-intro">
          <div>
            <p className="eyebrow">YOUR HAPPINESS, IN LITTLE PIXELS</p>
            <h2>
              Look at you, collecting good things <span aria-hidden="true">♡</span>
            </h2>
          </div>
          <button className="subtle-link" onClick={() => setModal("how")}>
            How it works <span aria-hidden="true">↗</span>
          </button>
        </div>
        <section className="score-grid" aria-label="Your sticker scores">
          <div className="stat-card pink">
            <div className="stat-symbol">
              <Plus size={23} />
            </div>
            <div>
              <span className="stat-label">Sweet little wins</span>
              <strong key={`p${board.positiveCount}`} className="stat-number">
                {board.positiveCount}
                <span>positive stickers</span>
              </strong>
            </div>
            <Heart className="stat-watermark" size={58} />
          </div>
          <div className="stat-card lilac">
            <div className="stat-symbol">
              <Minus size={23} />
            </div>
            <div>
              <span className="stat-label">Little do-overs</span>
              <strong key={`n${board.negativeCount}`} className="stat-number">
                {board.negativeCount}
                <span>minus stickers</span>
              </strong>
            </div>
            <span className="stat-decoration" aria-hidden="true">
              ✧
            </span>
          </div>
          <div className="stat-card butter">
            <div className="stat-symbol">
              <Trophy size={22} />
            </div>
            <div>
              <span className="stat-label">Your sparkle score</span>
              <strong key={`s${board.score}`} className="stat-number">
                {board.score > 0 ? `+${board.score}` : board.score}
                <span>plus minus do-overs</span>
              </strong>
            </div>
            <span className="stat-decoration" aria-hidden="true">
              ✦
            </span>
          </div>
        </section>

        {invitationMessage && (
          <div className="invitation-banner" role="status">
            <Heart size={20} />
            <p>{invitationMessage}</p>
            <button
              className="icon-button"
              aria-label="Dismiss invitation message"
              onClick={() => setInvitationMessage("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {owner && (
          <div className="owner-toolbar">
            <span>
              <ShieldCheck size={17} /> Owner mode <small>Make her day.</small>
            </span>
            <div>
              <button
                className="button small secondary"
                onClick={() => {
                  activity.setPage(0);
                  setInboxOpen(true);
                }}
              >
                <Inbox size={15} /> Owner inbox
                {activity.feed && activity.feed.total > 0 && (
                  <span className="inbox-count">{activity.feed.total}</span>
                )}
              </button>
              <button className="button small secondary" onClick={() => setModal("settings")}>
                <Settings2 size={15} /> Personalize
              </button>
              <button className="button small primary" onClick={() => setModal("sticker")}>
                <Plus size={17} /> Add a sticker
              </button>
            </div>
          </div>
        )}

        <div className="board-layout">
          <section
            id="collection"
            className="panel sticker-panel"
            aria-labelledby="collection-heading"
          >
            <div className="panel-heading">
              <div>
                <div className="eyebrow">THE LITTLE THINGS ADD UP</div>
                <h2 id="collection-heading">
                  Your sticker book <span className="count-badge">{board.totalStickers}</span>
                </h2>
              </div>
              <span className="book-corner" aria-hidden="true">
                ✿
              </span>
            </div>
            <div className="collection-toolbar">
              <div className="filter-group" aria-label="Filter stickers">
                {(
                  [
                    ["all", "All moments"],
                    ["plus", "The sweet stuff"],
                    ["minus", "Do-overs"],
                    ["photos", "Photo memories"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    className={filter === value ? "active" : ""}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {value === "plus" && <Plus size={13} />}
                    {value === "minus" && <Minus size={13} />}
                    {label}
                  </button>
                ))}
              </div>
              <span className="collection-sort">newest first</span>
            </div>
            {filter === "minus" && (owner || recipient) && (
              <p className="repair-collection-hint">
                <HeartHandshake size={14} /> Each little do-over has a private space to reflect,
                make a plan, and mend it together. Open a sticker when you’re ready.
              </p>
            )}
            {visibleStickers.length ? (
              <div className="sticker-grid">
                {visibleStickers.map((sticker, index) => (
                  <button
                    key={sticker.id}
                    className={`sticker-card ${characterInfo[sticker.character].color} ${sticker.kind === "minus" ? "minus-sticker" : ""}`}
                    style={
                      {
                        "--sticker-turn": `${[-3, 2, -1, 3, -2, 1][index % 6]}deg`,
                        "--delay": `${Math.min(index, 8) * 50}ms`,
                      } as CSSProperties
                    }
                    onClick={() => setSelectedSticker(sticker)}
                    aria-label={`${sticker.kind === "plus" ? "Plus" : "Minus"} sticker: ${sticker.note}`}
                  >
                    <span className={`sticker-kind ${sticker.kind}`}>
                      {sticker.kind === "plus" ? <Plus size={17} /> : <Minus size={17} />}
                    </span>
                    {sticker.photo ? (
                      <span className="sticker-photo">
                        <Image
                          src={`/api/photos/${sticker.photo.id}`}
                          alt=""
                          width={sticker.photo.width}
                          height={sticker.photo.height}
                          unoptimized
                        />
                        <span className="sticker-photo-friend">
                          <CharacterImage character={sticker.character} size={33} />
                        </span>
                      </span>
                    ) : (
                      <CharacterImage character={sticker.character} size={80} />
                    )}
                    <span className="sticker-note">{sticker.note}</span>
                    {(sticker.reaction || Boolean(sticker.replyCount)) && (
                      <span className="sticker-response">
                        {sticker.reaction && (
                          <span aria-label={reactionInfo[sticker.reaction].label}>
                            {reactionInfo[sticker.reaction].emoji}
                          </span>
                        )}
                        {Boolean(sticker.replyCount) && (
                          <span>
                            <MessageCircleHeart size={12} /> {sticker.replyCount}{" "}
                            {sticker.replyCount === 1 ? "reply" : "replies"}
                          </span>
                        )}
                      </span>
                    )}
                    <time dateTime={sticker.createdAt}>
                      {new Date(sticker.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        timeZone: "Europe/Belgrade",
                      })}
                    </time>
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty-collection">
                <div className="empty-stickers" aria-hidden="true">
                  <div className="empty-sticker lilac">
                    <Star size={27} />
                  </div>
                  <div className="empty-sticker main-empty">
                    <CharacterImage character="kitty" size={72} />
                    <span>your first little win</span>
                  </div>
                  <div className="empty-sticker butter">
                    <Heart size={27} />
                  </div>
                </div>
                <h3>
                  {filter === "minus"
                    ? "A clean little slate."
                    : filter === "photos"
                      ? "A little space for your favorite photos."
                      : filter === "plus"
                        ? "The sweetest things are on their way."
                        : "Every love story starts somewhere."}
                </h3>
                <p>
                  {filter === "minus"
                    ? "No do-overs here. Just a fresh page and a little love."
                    : filter === "photos"
                      ? "Your person can add a photo to any sticker. Each one becomes a little Polaroid to keep."
                      : "Your first sticker is waiting to become a happy memory."}
                  <br />
                  {filter !== "minus" &&
                    filter !== "photos" &&
                    "This is where we’ll keep them all."}
                </p>
                {owner ? (
                  <button
                    className="button secondary small"
                    onClick={() =>
                      filter === "photos" && board.totalStickers > 0
                        ? setFilter("all")
                        : setModal("sticker")
                    }
                  >
                    <Plus size={15} />{" "}
                    {filter === "photos"
                      ? board.totalStickers > 0
                        ? "Choose a moment to add a photo"
                        : "Add your first photo memory"
                      : "Add the first sticker"}
                  </button>
                ) : (
                  <span className="empty-signoff">made with love, especially for you ♡</span>
                )}
              </div>
            )}
            {board.hasMore && board.stickers.length < 1000 && (
              <button
                className="button secondary load-more"
                disabled={loadingMore}
                onClick={loadMore}
              >
                {loadingMore ? "Opening more pages..." : "More little moments"}
                <ArrowDown size={15} />
              </button>
            )}
            <div className="collection-footer">
              <LockKeyhole size={12} /> Every sticker is a little note from your person.
              <Heart size={12} />
            </div>
          </section>

          <aside className="sidebar">
            <section className="panel next-milestone">
              <div className="next-label">
                <Gift size={17} />
                <span className="eyebrow">A LITTLE MAGIC AHEAD</span>
              </div>
              <div className="milestone-preview">
                <span className="orbit-star one" aria-hidden="true">
                  ✦
                </span>
                <CharacterImage character={nextMilestone.character} size={90} />
                <span className="orbit-star two" aria-hidden="true">
                  ✧
                </span>
                <span className="milestone-seal">
                  <LockKeyhole size={12} />
                </span>
              </div>
              <h3>{nextMilestone.title}</h3>
              <p>
                {3 - progress} more {3 - progress === 1 ? "plus sticker" : "plus stickers"} until
                your next celebration!
              </p>
              <div
                className="heart-progress"
                role="progressbar"
                aria-label="Positive stickers toward the next milestone"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={3}
              >
                {[0, 1, 2].map((index) => (
                  <span className={`heart-slot ${index < progress ? "filled" : ""}`} key={index}>
                    <PixelHeart />
                  </span>
                ))}
                <span className="progress-gift">
                  <Gift size={21} />
                </span>
              </div>
              <div className="progress-caption">
                <span>{progress} / 3 little wins</span>
                <span>milestone {nextOrdinal.toString().padStart(2, "0")}</span>
              </div>
              <div className="milestone-reassurance">
                <Sparkles size={13} /> Every 3 plus stickers unlock a celebration.
              </div>
            </section>
            <section
              className={`friend-card ${characterInfo[selectedCharacter].color}`}
              aria-label="A little cheer from your friends"
            >
              <div className="friend-title">
                <span className="eyebrow">YOUR POCKET CHEER SQUAD</span>
                <Heart size={13} />
              </div>
              <div className="friend-message" key={selectedCharacter}>
                <CharacterImage character={selectedCharacter} size={65} />
                <p>
                  “{characterInfo[selectedCharacter].cheer}”
                  <strong>— {characterInfo[selectedCharacter].name}</strong>
                </p>
              </div>
              <div className="friend-selectors">
                {characters.map((character) => (
                  <button
                    key={character}
                    className={selectedCharacter === character ? "active" : ""}
                    onClick={() => {
                      setSelectedCharacter(character);
                      if (preferences.sound) chime();
                    }}
                    aria-label={`Get a cheer from ${characterInfo[character].name}`}
                    aria-pressed={selectedCharacter === character}
                  >
                    <CharacterImage character={character} size={30} />
                  </button>
                ))}
                <span>tap a friend ♡</span>
              </div>
            </section>
          </aside>
        </div>

        <LittleWorld
          owner={owner}
          recipient={recipient}
          motion={preferences.motion}
          milestones={Math.floor(board.positiveCount / 3)}
          selection={worldOpen}
          onSelect={selectWorld}
          onNavigate={roomNavigate}
          unreadLetters={owner ? 0 : activity.feed?.unreadLetters || 0}
        />

        <LoveLetters
          letters={board.letters}
          owner={owner}
          onChange={refreshKeepsakes}
          onModalChange={setLettersOpen}
          selected={selectedLetter}
          onSelect={(letter) => {
            setSelectedLetter(letter);
            if (!letter && returnToRoom) {
              setReturnToRoom(false);
              setWorldOpen({ page: "room" });
            }
          }}
          readLetterIds={recipient && !owner ? activity.feed?.readLetters : undefined}
          onRead={(id, version) => {
            if (recipient && !owner)
              void activity
                .mark({ kind: "letter", id, version })
                .catch(() =>
                  setToast("Your letter is open. Its read bookmark will sync when you reconnect."),
                );
          }}
        />

        <section
          id="milestones"
          className="panel journey-panel"
          aria-labelledby="milestones-heading"
        >
          <div className="panel-heading">
            <div>
              <div className="eyebrow">LITTLE WINS. BIG FEELINGS.</div>
              <h2 id="milestones-heading">
                Your sparkle journey <span aria-hidden="true">✧</span>
              </h2>
            </div>
            <span className="journey-count">
              <Trophy size={14} /> {board.milestones.length} unlocked
            </span>
          </div>
          <p className="section-description">
            Every three plus stickers unlock a new treasure for your room or companion. Higher
            tiers, rarer little wonders. All yours to keep.
          </p>
          <div className="journey-track">
            {[0, 1, 2, 3].map((index) => {
              const ordinal = journeyPage * 4 + index + 1;
              const info = getMilestoneInfo(ordinal);
              const reward = getTreasure(ordinal);
              const earned = board.milestones.find((item) => item.id === ordinal);
              const current = ordinal === nextOrdinal;
              return (
                <button
                  key={ordinal}
                  className={`journey-stop ${earned ? "earned" : current ? "current" : "locked"}`}
                  onClick={() => {
                    if (earned) {
                      setMilestone(earned);
                      void celebrate();
                    } else
                      setToast(
                        `${reward.name} (${reward.rarity.name}) unlocks at ${ordinal * 3} positive stickers. Every little win gets you closer!`,
                      );
                  }}
                  aria-label={`${info.title}, ${ordinal * 3} positive stickers, ${earned ? "unlocked. Replay celebration" : "locked"}`}
                >
                  <span className={`journey-medallion ${characterInfo[info.character].color}`}>
                    <CharacterImage character={info.character} size={68} />
                    <span className="medallion-lock">
                      {earned ? <Check size={11} /> : <LockKeyhole size={11} />}
                    </span>
                  </span>
                  <span className="journey-target">
                    {ordinal * 3} <Plus size={11} />
                  </span>
                  <strong>{info.title}</strong>
                  <TreasureReward tier={ordinal} compact />
                  <span className="journey-status">
                    {earned
                      ? "YOU DID THAT!"
                      : current
                        ? "YOU'RE ON YOUR WAY"
                        : "A LITTLE MAGIC AWAITS"}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="journey-bottom">
            <span>
              <HeartHandshake size={15} /> Earned milestones are yours to keep. Do-overs don’t take
              them away.
            </span>
            <div>
              <button
                className="icon-button"
                disabled={journeyPage === 0}
                aria-label="Previous milestones"
                onClick={() => setJourneyPage((page) => page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                className="icon-button"
                disabled={journeyPage >= Math.floor(board.milestones.length / 4) + 1}
                aria-label="Next milestones"
                onClick={() => setJourneyPage((page) => page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <div className="journey-collection-link">
            <button
              className="button secondary small"
              onClick={() => setWorldOpen({ page: "room", inventory: true })}
            >
              <Gift size={15} /> Open my treasure collection
            </button>
            <span>Sweet → Rare → Epic → Legendary → Mythic → Celestial</span>
          </div>
        </section>

        <section id="love-note" className="love-note" aria-labelledby="love-note-heading">
          <span className="note-tape" aria-hidden="true" />
          <span className="note-doodle" aria-hidden="true">
            ♡
          </span>
          <div className="eyebrow">A NOTE FROM YOUR BIGGEST FAN</div>
          <h2 id="love-note-heading">For you, {board.name}.</h2>
          <p>{board.dedication}</p>
          <p className="note-postscript">
            You don’t need a perfect score to be my favorite person.
          </p>
          <span className="note-signature">
            Always in your corner. <Heart size={16} fill="currentColor" />
          </span>
          <span className="note-flower" aria-hidden="true">
            ✿
          </span>
        </section>
      </main>
      <nav className="mobile-world-nav" aria-label="Mobile navigation">
        <a href="#today">
          <House size={20} />
          <span>Home</span>
        </a>
        <button onClick={() => setWorldOpen({ page: "room" })}>
          <Sparkles size={20} />
          <span>Room</span>
        </button>
        <button onClick={() => setMemoriesOpen(true)}>
          <Camera size={20} />
          <span>Memories</span>
        </button>
        <button onClick={() => setWorldOpen({ page: "wishes" })}>
          <Heart size={20} />
          <span>Wishes</span>
        </button>
      </nav>
      {inboxOpen && (owner || recipient) && (
        <ActivityInbox
          owner={owner}
          activity={activity}
          onClose={closeInbox}
          onOpen={openActivity}
        />
      )}
      {memoriesOpen && (
        <PhotoMemories
          onClose={() => {
            setMemoriesOpen(false);
            if (returnToRoom) {
              setReturnToRoom(false);
              setWorldOpen({ page: "room" });
            }
          }}
          onOpen={setSelectedSticker}
        />
      )}

      <footer className="site-footer shell">
        <a className="footer-brand" href="#">
          <PixelHeart /> love, in every pixel.
        </a>
        <p>
          A little world made for {board.name}.<br />
          <span>Personal fan project · Sanrio characters © Sanrio</span>
        </p>
        <button
          className="subtle-link owner-access"
          onClick={async () => {
            if (!owner) setModal("login");
            else {
              try {
                await api("/api/session", "DELETE");
                setOwner(false);
                setToast("Owner access locked. Back to the magic.");
              } catch {
                setToast("Couldn't sign out. Please try again.");
              }
            }
          }}
        >
          {owner ? <LogOut size={13} /> : <LockKeyhole size={13} />}
          {owner ? "Lock owner mode" : "Owner access"}
        </button>
        {recipient && (
          <button className="subtle-link" onClick={() => void lockReplies()}>
            <LockKeyhole size={13} /> Lock my personal access
          </button>
        )}
      </footer>
      <div className="bottom-pixels" aria-hidden="true">
        ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥ ✦ ♥
      </div>

      {toast && (
        <div className="toast" role="status">
          <Heart size={16} />
          <span>{toast}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {modal === "login" && (
        <LoginDialog
          onClose={() => setModal(null)}
          onSuccess={() => {
            setOwner(true);
            setModal(null);
            setToast("You're in. Let's make her smile.");
          }}
        />
      )}
      {modal === "sticker" && (
        <StickerDialog onClose={() => setModal(null)} onSave={stickerSaved} />
      )}
      {modal === "settings" && (
        <SettingsDialog
          board={board}
          onClose={() => setModal(null)}
          onSave={(next) => {
            setBoard(next);
            setModal(null);
            setToast("Your personal touch, saved.");
          }}
        />
      )}
      {modal === "magic" && (
        <Dialog
          title="A little surprise, just for you"
          onClose={() => setModal(null)}
          className="celebration-modal"
        >
          <div className="eyebrow">A LITTLE SURPRISE, JUST BECAUSE</div>
          <div className="celebration-art">
            <CharacterImage character="melody" size={132} />
            <span aria-hidden="true">♡</span>
          </div>
          <h2>
            Hey, {board.name}.<br />
            You are so loved.
          </h2>
          <p>
            On the sparkly days. On the messy days.
            <br />
            On all the ordinary days in between.
          </p>
          <div className="surprise-note">You’re my favorite part of every day.</div>
          <button
            className="button primary"
            onClick={() => {
              void celebrate();
            }}
          >
            One more little sparkle <Sparkles size={17} />
          </button>
          <button className="subtle-link modal-back" onClick={() => setModal(null)}>
            Back to my little world
          </button>
        </Dialog>
      )}
      {modal === "how" && (
        <Dialog title="How your little world works" onClose={() => setModal(null)}>
          <div className="eyebrow">A LITTLE GUIDE</div>
          <h2>Love, one sticker at a time.</h2>
          <div className="how-step">
            <span className="stat-symbol pink">
              <Plus size={20} />
            </span>
            <div>
              <h3>Keep the sweet moments</h3>
              <p>Your person adds a plus sticker and a note for a little win worth remembering.</p>
            </div>
          </div>
          <div className="how-step">
            <span className="stat-symbol lilac">
              <Minus size={20} />
            </span>
            <div>
              <h3>Room for little do-overs</h3>
              <p>
                A minus sticker is a gentle little reset. Your sparkle score is plus stickers minus
                do-overs.
              </p>
            </div>
          </div>
          <div className="how-step">
            <span className="stat-symbol butter">
              <Gift size={20} />
            </span>
            <div>
              <h3>Three cheers for you</h3>
              <p>
                Every three positive stickers unlock a celebration and a new milestone. Minus
                stickers never erase your progress.
              </p>
            </div>
          </div>
          <p className="dialog-footnote">
            Only your person can add stickers. You get to enjoy your collection, tap your friends,
            and replay every earned celebration.
          </p>
          <button className="button primary full-width" onClick={() => setModal(null)}>
            Let the little joys begin <Heart size={16} />
          </button>
        </Dialog>
      )}
      {selectedSticker && (
        <MomentDialog
          key={selectedSticker.id}
          sticker={
            board.stickers.find((entry) => entry.id === selectedSticker.id) || selectedSticker
          }
          owner={owner}
          recipient={recipient}
          onClose={() => {
            setSelectedSticker(null);
            void activity.refresh();
          }}
          onChange={refreshKeepsakes}
          onKeepsakes={() => {
            setSelectedSticker(null);
            setWorldOpen({ page: "room", inventory: true });
          }}
        />
      )}
      {milestone && (
        <CelebrationDialog
          milestone={milestone}
          name={board.name}
          onClose={() => setMilestone(null)}
          onReplay={() => void celebrate()}
          onTreasure={() => {
            setWorldOpen({ page: "room", initialTreasure: milestone.id, inventory: true });
            setMilestone(null);
          }}
        />
      )}
    </div>
  );
}

function LoginDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/session", "POST", { password });
      onSuccess();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't unlock owner access.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Owner access" onClose={onClose}>
      <span className="dialog-icon">
        <LockKeyhole size={25} />
      </span>
      <div className="eyebrow">FOR THE ONE BEHIND THE MAGIC</div>
      <h2>Owner access</h2>
      <p>A little key to her little world.</p>
      <form onSubmit={submit}>
        <label htmlFor="owner-password">Your password</label>
        <input
          id="owner-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={256}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoFocus
          placeholder="Enter your owner password"
          aria-describedby={error ? "login-error" : undefined}
        />
        {error && (
          <p className="form-error" id="login-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full-width" disabled={busy}>
          {busy ? "Unlocking..." : "Unlock owner mode"}
          <ArrowRight size={17} />
        </button>
      </form>
      <p className="dialog-footnote">
        <ShieldCheck size={13} /> Only you can add stickers and personalize this page.
      </p>
    </Dialog>
  );
}

function StickerDialog({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (board: Board, milestone: Milestone | null) => void;
}) {
  const [kind, setKind] = useState<StickerKind>("plus");
  const [character, setCharacter] = useState<Character>("kitty");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<MemoryPhoto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || uploading) return;
    setBusy(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const result = await api<{ board: Board; milestone: Milestone | null }>(
        "/api/stickers",
        "POST",
        {
          id: requestId.current,
          kind,
          character,
          note: note.trim(),
          ...(photo ? { photoId: photo.id } : {}),
        },
      );
      onSave(result.board, result.milestone);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't save your sticker.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title="Add a little moment"
      onClose={() => {
        if (!busy && !uploading) onClose();
      }}
    >
      <div className="eyebrow">A NOTE FROM YOUR HEART</div>
      <h2>Add a little moment</h2>
      <p>The small things are the big things.</p>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>What kind of moment?</legend>
          <div className="kind-choices">
            <button
              type="button"
              className={`kind-choice pink ${kind === "plus" ? "selected" : ""}`}
              aria-pressed={kind === "plus"}
              onClick={() => {
                setKind("plus");
                requestId.current = null;
              }}
            >
              <Plus size={22} />
              <strong>A sweet little win</strong>
              <span>+1 sparkle</span>
            </button>
            <button
              type="button"
              className={`kind-choice lilac ${kind === "minus" ? "selected" : ""}`}
              aria-pressed={kind === "minus"}
              onClick={() => {
                setKind("minus");
                requestId.current = null;
              }}
            >
              <Minus size={22} />
              <strong>A little do-over</strong>
              <span>−1 sparkle</span>
            </button>
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Choose her sticker</legend>
          <div className="character-choices">
            {characters.map((item) => (
              <button
                type="button"
                className={`character-choice ${character === item ? "selected" : ""}`}
                key={item}
                aria-pressed={character === item}
                onClick={() => {
                  setCharacter(item);
                  requestId.current = null;
                }}
              >
                <CharacterImage character={item} size={55} />
                <span>{characterInfo[item].name}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label htmlFor="sticker-note">
          A little note <span>{note.length}/180</span>
        </label>
        <textarea
          id="sticker-note"
          value={note}
          required
          maxLength={180}
          rows={3}
          disabled={busy}
          onChange={(event) => {
            setNote(event.target.value);
            requestId.current = null;
          }}
          placeholder={
            kind === "plus"
              ? "You made my day when you..."
              : "A little thing we can work on together..."
          }
        />
        <PhotoPicker
          value={photo}
          onChange={(next) => {
            setPhoto(next);
            requestId.current = null;
          }}
          onBusy={setUploading}
          disabled={busy}
        />
        {kind === "minus" && (
          <p className="gentle-note">
            <HeartHandshake size={15} /> This adds a minus sticker. Her earned milestones and
            positive progress stay safe.
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full-width" disabled={busy || uploading || !note.trim()}>
          {busy ? "Saving your little moment..." : `Add ${kind === "plus" ? "+1" : "−1"} sticker`}
          <Heart size={17} />
        </button>
      </form>
    </Dialog>
  );
}

function SettingsDialog({
  board,
  onClose,
  onSave,
}: {
  board: Board;
  onClose: () => void;
  onSave: (board: Board) => void;
}) {
  const [name, setName] = useState(board.name);
  const [dedication, setDedication] = useState(board.dedication);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSave(await api<Board>("/api/board", "PATCH", { name, dedication }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't save your changes.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Make it hers" onClose={onClose}>
      <div className="eyebrow">THE PERSONAL LITTLE DETAILS</div>
      <h2>Make it hers.</h2>
      <p>A name only you call her. Words only you would write.</p>
      <form onSubmit={submit}>
        <label htmlFor="angel-name">Her name or nickname</label>
        <input
          id="angel-name"
          value={name}
          required
          maxLength={40}
          onChange={(event) => setName(event.target.value)}
        />
        <label htmlFor="dedication">
          Your love note <span>{dedication.length}/220</span>
        </label>
        <textarea
          id="dedication"
          value={dedication}
          required
          maxLength={220}
          rows={4}
          onChange={(event) => setDedication(event.target.value)}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full-width" disabled={busy}>
          {busy ? "Saving..." : "Save the little details"}
          <Heart size={16} />
        </button>
      </form>
      <a className="button text-button export-button" href="/api/export" download>
        <Download size={15} /> Download a keepsake of all your moments
      </a>
      <p className="field-hint">
        Includes your letters, replies, room, and wishes. Download photo files from their individual
        moments.
      </p>
      <InvitationControls />
    </Dialog>
  );
}

function CelebrationDialog({
  milestone,
  name,
  onClose,
  onReplay,
  onTreasure,
}: {
  milestone: Milestone;
  name: string;
  onClose: () => void;
  onReplay: () => void;
  onTreasure: () => void;
}) {
  const info = getMilestoneInfo(milestone.id);
  return (
    <Dialog
      title={`Milestone unlocked: ${info.title}`}
      onClose={onClose}
      className="celebration-modal"
    >
      <div className="achievement-pill">
        <Trophy size={14} /> MILESTONE UNLOCKED
      </div>
      <div className="celebration-art">
        <CharacterImage character={info.character} size={135} />
        <span aria-hidden="true">✦</span>
        <PixelHeart />
      </div>
      <div className="eyebrow">{milestone.positiveCount} SWEET LITTLE WINS</div>
      <h2>{info.title}!</h2>
      <p>
        You did that, {name}.<br />
        {info.subtitle}
      </p>
      <div className="achievement-message">
        Take a tiny proud-of-yourself moment.
        <br />
        You deserve every bit of this sparkle. ♡
      </div>
      <div className="celebration-treasure">
        <span className="eyebrow">A LITTLE TREASURE, JUST EARNED</span>
        <TreasureReward tier={milestone.id} />
        <button className="button secondary full-width" onClick={onTreasure}>
          See my treasure <Gift size={16} />
        </button>
      </div>
      <button className="button primary full-width" onClick={onClose}>
        Look at me go! <Heart size={17} />
      </button>
      <button className="subtle-link modal-back" onClick={onReplay}>
        <Sparkles size={15} /> One more celebration
      </button>
    </Dialog>
  );
}
