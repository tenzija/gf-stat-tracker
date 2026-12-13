"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  House,
  Inbox,
  Mail,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/client-api";
import { activityNames, type ActivityFeed, type ActivityItem } from "@/lib/living";
import { getTreasure } from "@/lib/treasures";
import { Dialog } from "./dialog";

export function useActivity(owner: boolean, recipient: boolean) {
  const role = owner ? "owner" : recipient ? "angel" : null;
  const [state, setState] = useState<{ role: string; feed: ActivityFeed } | null>(null);
  const [page, setPage] = useState(0),
    [error, setError] = useState("");
  const version = useRef(0);
  const refresh = useCallback(async () => {
    if (!role) return;
    const request = ++version.current;
    try {
      const feed = await api<ActivityFeed>(`/api/activity?page=${page}`);
      if (request === version.current) {
        if (page > 0 && page * 12 >= feed.total) {
          setPage(Math.max(0, Math.ceil(feed.total / 12) - 1));
          return;
        }
        setState({ role, feed });
        setError("");
      }
    } catch (e) {
      if (request === version.current) {
        setState(null);
        setError(e instanceof Error ? e.message : "Your updates will be back in a moment.");
      }
    }
  }, [role, page]);
  useEffect(() => {
    const requests = version;
    const first = setTimeout(() => void refresh(), 0);
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    const interval = setInterval(poll, 30_000);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      requests.current++;
      clearTimeout(first);
      clearInterval(interval);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);
  const mark = useCallback(
    async (item: Pick<ActivityItem, "kind" | "id" | "version">) => {
      if (!role) return;
      await api("/api/activity", "POST", { kind: item.kind, id: item.id, version: item.version });
      await refresh();
    },
    [role, refresh],
  );
  return {
    feed: role && state?.role === role ? state.feed : null,
    error: role ? error : "",
    refresh,
    mark,
    page,
    setPage,
  };
}
export type LivingFeed = ReturnType<typeof useActivity>;
function title(item: ActivityItem) {
  return item.kind === "milestone" ? getTreasure(Number(item.targetId)).name : item.title;
}
function label(item: ActivityItem, owner: boolean) {
  return owner && item.kind === "wish"
    ? "A wish to consider"
    : owner && item.kind === "repair"
      ? "A reflection to acknowledge"
      : activityNames[item.kind];
}
export function Today({
  name,
  dedication,
  owner,
  personal,
  activity,
  onRoom,
  onInbox,
  onOpen,
  onMemory,
}: {
  name: string;
  dedication: string;
  owner: boolean;
  personal: boolean;
  activity: LivingFeed;
  onRoom: () => void;
  onInbox: () => void;
  onOpen: (item: ActivityItem) => Promise<void>;
  onMemory: (id: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function open(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const feed = activity.feed;
  return (
    <section id="today" className="today-panel" aria-labelledby="today-heading">
      <div className="today-welcome">
        <span className="eyebrow">
          <Sparkles size={13} /> A SOFT LANDING, JUST FOR YOU
        </span>
        <h2 id="today-heading">
          Welcome home, <em>{name}.</em>
        </h2>
        <p>{dedication}</p>
        <button className="button primary" onClick={onRoom}>
          <House size={17} /> Step into your room <ArrowUpRight size={17} />
        </button>
        <span className="today-footer">
          <Heart size={12} /> Your room, your memories, your little world.
        </span>
      </div>
      <div className="today-updates">
        <div className="today-updates-heading">
          <h3>{owner ? "A little care from you" : "Today, just for you"}</h3>
          <Mail size={20} />
        </div>
        {personal ? (
          <>
            {activity.error ? (
              <div className="today-empty">
                <p role="status">{activity.error}</p>
                <button
                  className="button text-button small"
                  onClick={() => void activity.refresh()}
                >
                  Refresh my updates
                </button>
              </div>
            ) : !feed ? (
              <p className="today-empty" role="status">
                Gathering your little updates…
              </p>
            ) : feed.items.length ? (
              <div className="today-list">
                {feed.items.slice(0, 3).map((item) => (
                  <button
                    key={`${item.kind}:${item.id}`}
                    disabled={busy}
                    onClick={() => void open(() => onOpen(item))}
                  >
                    <span className={`activity-symbol activity-${item.kind}`} aria-hidden="true">
                      {item.kind === "letter" ? "✉" : item.kind === "milestone" ? "✧" : "♡"}
                    </span>
                    <span>
                      <small>{label(item, owner)}</small>
                      <strong>{title(item)}</strong>
                    </span>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="today-empty">
                <span aria-hidden="true">✿</span>
                <strong>{owner ? "A little breathing room." : "All caught up, lovely."}</strong>
                <p>
                  {owner
                    ? "New wishes, replies, and reflections will wait here for you."
                    : "Your little world is here whenever you want a cozy moment."}
                </p>
              </div>
            )}
            {feed?.memory && !owner && (
              <button
                className="today-memory"
                disabled={busy}
                onClick={() => void open(() => onMemory(feed.memory!.id))}
              >
                <span>♡ A LITTLE THROWBACK</span>
                <strong>{feed.memory.note}</strong>
                <small>A real memory from your story · revisit it</small>
              </button>
            )}
            <button className="button text-button small" onClick={onInbox}>
              <Inbox size={15} /> {owner ? "Open Owner inbox" : "See all my updates"}
              {feed && feed.total > 0 && <span className="inbox-count">{feed.total}</span>}
            </button>
          </>
        ) : (
          <div className="today-empty">
            <span aria-hidden="true">♡</span>
            <strong>A little world with your name on it.</strong>
            <p>Open your personal invitation for your private welcome and updates.</p>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
export function ActivityInbox({
  owner,
  activity,
  onOpen,
  onClose,
}: {
  owner: boolean;
  activity: LivingFeed;
  onOpen: (item: ActivityItem) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const feed = activity.feed;
  const refresh = activity.refresh;
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);
  async function action(item: ActivityItem, open: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (open) await onOpen(item);
      else await activity.mark(item);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={owner ? "Owner inbox" : "Your little updates"}
      className="activity-dialog"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <span className="eyebrow">
        {owner ? "SMALL THINGS THAT MEAN A LOT" : "YOUR WORLD HAS SOMETHING TO SAY"}
      </span>
      <h2>{owner ? "A little care, all in one place." : "Little things, waiting for you."}</h2>
      <p className="activity-explanation">
        {owner
          ? "Waiting wishes and reflections stay here until you act on them. Replies can be marked read."
          : "Open an update or mark it read. Your place is remembered across your devices."}
      </p>
      {(error || activity.error) && (
        <p className="form-error" role="alert">
          {error || activity.error}
          <button className="button text-button small" onClick={() => void activity.refresh()}>
            Refresh updates
          </button>
        </p>
      )}
      {!feed && !activity.error && <p role="status">Opening your inbox…</p>}
      {feed && (
        <>
          <p className="activity-total">
            {feed.total}{" "}
            {owner
              ? feed.total === 1
                ? "little thing to look at"
                : "little things to look at"
              : feed.total === 1
                ? "unread update"
                : "unread updates"}
          </p>
          <div className="activity-list">
            {feed.items.map((item) => (
              <article key={`${item.kind}:${item.id}`}>
                <div>
                  <span className="eyebrow">{label(item, owner)}</span>
                  <h3>{title(item)}</h3>
                  <time dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </time>
                </div>
                <div className="world-buttons">
                  <button
                    className="button primary small"
                    disabled={busy}
                    onClick={() => void action(item, true)}
                  >
                    Open <ArrowUpRight size={14} />
                  </button>
                  {!item.pending && (
                    <button
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => void action(item, false)}
                    >
                      <Check size={14} /> Mark read
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!feed.items.length && (
            <p className="today-empty">
              Nothing waiting on this page. Your saved stories are always in the scrapbook.
            </p>
          )}
          <div className="activity-pagination">
            <button
              className="icon-button"
              aria-label="Previous updates"
              disabled={busy || activity.page === 0}
              onClick={() => activity.setPage((p) => p - 1)}
            >
              <ChevronLeft />
            </button>
            <span>Page {activity.page + 1}</span>
            <button
              className="icon-button"
              aria-label="Next updates"
              disabled={busy || (activity.page + 1) * 12 >= feed.total}
              onClick={() => activity.setPage((p) => p + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
