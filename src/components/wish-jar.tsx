"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Heart, LockKeyhole, Plus, Shuffle, Sparkles, X } from "lucide-react";
import { Dialog } from "./dialog";
import { JarArt } from "./jar-art";
import { api } from "@/lib/client-api";
import { wishCategories, type Wish } from "@/lib/world";

const categoryNames = { together: "Time together", treat: "A little treat", dream: "A big dream" };
const statusNames = { waiting: "In the jar", planned: "A little plan", fulfilled: "Came true" };
export default function WishJar({
  owner,
  recipient,
  motion,
  onClose,
  initialWish,
}: {
  owner: boolean;
  recipient: boolean;
  motion: boolean;
  onClose: () => void;
  initialWish?: string;
}) {
  const allowed = owner || recipient;
  const [wishes, setWishes] = useState<Wish[]>([]),
    [loading, setLoading] = useState(allowed),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [text, setText] = useState(""),
    [category, setCategory] = useState<Wish["category"]>("together");
  const [filter, setFilter] = useState<Wish["status"]>("waiting"),
    [selected, setSelected] = useState<string | null>(null),
    [editing, setEditing] = useState<Wish | null>(null),
    [remove, setRemove] = useState<string | null>(null),
    [celebrate, setCelebrate] = useState(0);
  const [note, setNote] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const active = useRef(true),
    openedInitial = useRef(false),
    operation = useRef(false),
    requestId = useRef<string | null>(null),
    loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const result = await api<{ wishes: Wish[] }>("/api/wishes");
      if (active.current && version === loadVersion.current) {
        setWishes(result.wishes);
        if (initialWish && !openedInitial.current) {
          openedInitial.current = true;
          const wish = result.wishes.find((item) => item.id === initialWish);
          if (wish) {
            setFilter(wish.status);
            setSelected(wish.id);
            setNote(wish.note);
          }
        }
        setError("");
      }
    } catch (e) {
      if (active.current && version === loadVersion.current)
        setError(e instanceof Error ? e.message : "Couldn't open your jar.");
    } finally {
      if (active.current && version === loadVersion.current) setLoading(false);
    }
  }, [initialWish]);
  useEffect(() => {
    active.current = true;
    const timer = setTimeout(() => {
      if (allowed) void load();
    }, 0);
    const refresh = () => {
      if (allowed && !operation.current && !document.hidden) void load();
    };
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      active.current = false;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [allowed, load]);
  async function mutate(path: string, method: string, data: unknown, message: string) {
    if (operation.current) return false;
    operation.current = true;
    loadVersion.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ wishes: Wish[] }>(path, method, data);
      if (active.current) {
        setWishes(result.wishes);
        setNotice(message);
        setRemove(null);
      }
      return true;
    } catch (e) {
      if (active.current)
        setError(e instanceof Error ? e.message : "Couldn't save this little wish.");
      return false;
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    requestId.current ||= crypto.randomUUID();
    const ok = await mutate(
      editing ? `/api/wishes/${editing.id}` : "/api/wishes",
      editing ? "PATCH" : "POST",
      editing
        ? { text, category, revision: editing.revision }
        : { id: requestId.current, text, category },
      editing ? "Your wish has a fresh little note." : "One little wish, safely tucked away. ♡",
    );
    if (ok) {
      setText("");
      setEditing(null);
      requestId.current = null;
      setFilter(editing?.status || "waiting");
      setCelebrate((n) => n + 1);
    }
  }
  async function status(wish: Wish, status: Wish["status"]) {
    const ok = await mutate(
      `/api/wishes/${wish.id}`,
      "PATCH",
      { revision: wish.revision, status, note: selected === wish.id ? note : wish.note },
      status === "fulfilled"
        ? "A little wish came true. A memory to keep forever. ♡"
        : status === "planned"
          ? "A little plan is taking shape. ♡"
          : "Your wish is back in the jar.",
    );
    if (ok) {
      setFilter(status);
      setSelected(null);
      if (status === "fulfilled") setCelebrate((n) => n + 1);
    }
  }
  function choose(wish: Wish) {
    setSelected(wish.id);
    setNote(wish.note);
    setRemove(null);
  }
  const visible = wishes.filter((wish) => wish.status === filter);
  const unsaved =
    Boolean(text.trim()) ||
    Boolean(selected && note !== wishes.find((wish) => wish.id === selected)?.note);
  useEffect(() => {
    if (!unsaved) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [unsaved]);
  return (
    <Dialog
      title="Your wish jar"
      onClose={() => {
        if (busy) return;
        if (unsaved) setConfirmClose(true);
        else onClose();
      }}
      className={`wish-dialog ${motion ? "" : "world-still"}`}
    >
      <header className="world-dialog-heading">
        <span className="eyebrow">
          <Sparkles size={14} /> A LITTLE ROOM FOR WISHING
        </span>
        <h2>
          Your wish jar<span>♡</span>
        </h2>
        <p>Some wishes are tiny. Some change everything.</p>
      </header>
      <div className="wish-workspace">
        <aside className="wish-side">
          <JarArt
            count={allowed ? wishes.filter((w) => w.status !== "fulfilled").length : 5}
            celebrate={celebrate}
          />
          <p className="wish-jar-caption">
            Fold a thought.
            <br />
            Tuck it away.
            <br />
            <strong>Let a little magic happen.</strong>
          </p>
          {allowed && (
            <div className="wish-counts">
              <span>
                <strong>{wishes.filter((w) => w.status === "waiting").length}</strong> wishing
              </span>
              <span>
                <strong>{wishes.filter((w) => w.status === "planned").length}</strong> planning
              </span>
              <span>
                <strong>{wishes.filter((w) => w.status === "fulfilled").length}</strong> came true
              </span>
            </div>
          )}
          <p className="wish-privacy">
            <LockKeyhole size={13} /> Just between the two of you.
          </p>
        </aside>
        <div className="wish-content">
          {!allowed ? (
            <div className="world-empty">
              <LockKeyhole size={25} />
              <h3>A little secret garden of wishes</h3>
              <p>
                Open your private invitation link to add and see your wishes. Owner mode can plan
                the surprises.
              </p>
            </div>
          ) : (
            <>
              <form onSubmit={(e) => void submit(e)} className="wish-form">
                <label htmlFor="wish-text">
                  {editing ? "Give your wish a little edit" : "What are you wishing for?"}
                </label>
                <textarea
                  id="wish-text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={280}
                  rows={3}
                  disabled={busy || loading}
                  placeholder="A cozy movie night, matching mugs, a place to explore together…"
                  required
                />
                <div className="wish-form-bottom">
                  <label>
                    <span className="sr-only">Wish category</span>
                    <select
                      value={category}
                      disabled={busy || loading}
                      onChange={(e) => setCategory(e.target.value as Wish["category"])}
                    >
                      {wishCategories.map((c) => (
                        <option key={c} value={c}>
                          {categoryNames[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>{text.length}/280</small>
                  <button
                    className="button primary small"
                    disabled={busy || loading || !text.trim()}
                    type="submit"
                  >
                    <Plus size={15} />
                    {busy ? "Tucking away…" : editing ? "Save wish" : "Make a wish"}
                  </button>
                </div>
                {editing && (
                  <button
                    type="button"
                    className="button text-button small"
                    disabled={busy}
                    onClick={() => {
                      setEditing(null);
                      setText("");
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </form>
              <div className="wish-list-toolbar">
                <div className="wish-filters" aria-label="Filter wishes">
                  {(["waiting", "planned", "fulfilled"] as const).map((s) => (
                    <button
                      key={s}
                      aria-pressed={filter === s}
                      onClick={() => {
                        setFilter(s);
                        setSelected(null);
                      }}
                    >
                      {statusNames[s]}
                    </button>
                  ))}
                </div>
                {owner && (
                  <button
                    className="button secondary small"
                    disabled={busy || !wishes.some((w) => w.status === "waiting")}
                    onClick={() => {
                      const pending = wishes.filter((w) => w.status === "waiting");
                      const random = crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
                      choose(pending[Math.floor(random * pending.length)]);
                      setFilter("waiting");
                      setNotice(
                        "The jar picked a little possibility. Open it below to make a plan.",
                      );
                    }}
                  >
                    <Shuffle size={14} />
                    Pick a wish
                  </button>
                )}
              </div>
              {loading ? (
                <p role="status" className="world-loading">
                  Unfolding your little wishes…
                </p>
              ) : (
                <div className="wish-list">
                  {!visible.length && (
                    <div className="wish-empty">
                      <Heart size={23} />
                      <p>
                        {filter === "waiting"
                          ? "An empty jar is full of possibilities. Add your first little wish above."
                          : filter === "planned"
                            ? "A little anticipation lives here. The owner can turn a wish into a plan."
                            : "When a wish comes true, its little story will live here."}
                      </p>
                    </div>
                  )}
                  {visible.map((wish) => {
                    const canEdit = owner || (wish.from === "angel" && wish.status === "waiting");
                    return (
                      <article
                        className={`wish-card ${selected === wish.id ? "wish-selected" : ""} wish-${wish.status}`}
                        key={wish.id}
                      >
                        <div className="wish-card-top">
                          <span>{categoryNames[wish.category]}</span>
                          <small>
                            {wish.from === "angel" ? "From her heart" : "From the owner"}
                          </small>
                        </div>
                        <p className="wish-text">{wish.text}</p>
                        {wish.note && (
                          <p className="wish-owner-note">
                            <Heart size={12} />
                            {wish.note}
                          </p>
                        )}
                        <div className="wish-card-bottom">
                          <time dateTime={wish.createdAt}>
                            {new Date(wish.createdAt).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })}
                          </time>
                          <div>
                            {wish.status === "fulfilled" && (
                              <span className="wish-fulfilled-label">
                                <Check size={13} /> Came true
                              </span>
                            )}
                            {owner && (
                              <button
                                className="button text-button small"
                                disabled={busy}
                                onClick={() =>
                                  selected === wish.id ? setSelected(null) : choose(wish)
                                }
                              >
                                {selected === wish.id ? "Close plan" : "Open wish"}
                              </button>
                            )}
                            {canEdit && (
                              <button
                                className="button text-button small"
                                disabled={busy}
                                onClick={() => {
                                  setEditing(wish);
                                  setText(wish.text);
                                  setCategory(wish.category);
                                  document.getElementById("wish-text")?.focus();
                                }}
                              >
                                Edit
                              </button>
                            )}
                            {canEdit && (
                              <button
                                className="icon-button"
                                disabled={busy}
                                aria-label={`Remove wish: ${wish.text}`}
                                onClick={() => setRemove(wish.id)}
                              >
                                <X size={15} />
                              </button>
                            )}
                          </div>
                        </div>
                        {owner && selected === wish.id && (
                          <div className="wish-plan">
                            <label className="world-input-label">
                              A little note for her
                              <textarea
                                maxLength={280}
                                rows={2}
                                value={note}
                                disabled={busy}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Something lovely to look forward to…"
                              />
                            </label>
                            <div className="world-buttons">
                              {wish.status !== "planned" && (
                                <button
                                  className="button primary small"
                                  disabled={busy}
                                  onClick={() => void status(wish, "planned")}
                                >
                                  Make a plan
                                </button>
                              )}
                              {wish.status !== "fulfilled" && (
                                <button
                                  className="button secondary small"
                                  disabled={busy}
                                  onClick={() => void status(wish, "fulfilled")}
                                >
                                  <Check size={14} />
                                  It came true
                                </button>
                              )}
                              <button
                                className="button secondary small"
                                disabled={busy}
                                onClick={() => void status(wish, wish.status)}
                              >
                                Save note
                              </button>
                              {wish.status !== "waiting" && (
                                <button
                                  className="button text-button small"
                                  disabled={busy}
                                  onClick={() => void status(wish, "waiting")}
                                >
                                  Back to the jar
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                        {remove === wish.id && (
                          <div className="wish-remove" role="alert">
                            <p>Remove this wish from the jar?</p>
                            <div className="world-buttons">
                              <button
                                className="button secondary small"
                                disabled={busy}
                                onClick={() => setRemove(null)}
                              >
                                Keep it
                              </button>
                              <button
                                className="button primary small"
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    `/api/wishes/${wish.id}`,
                                    "DELETE",
                                    { revision: wish.revision },
                                    "A little space for a new wish.",
                                  )
                                }
                              >
                                Remove wish
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
          <div className="wish-feedback" aria-live="polite">
            {error ? (
              <>
                <p className="world-error" role="alert">
                  {error}
                </p>
                <button
                  className="button secondary small"
                  disabled={busy}
                  onClick={() => void load()}
                >
                  Refresh jar
                </button>
              </>
            ) : (
              notice && (
                <p key={celebrate} className="wish-success">
                  <Sparkles size={16} />
                  {notice}
                </p>
              )
            )}
          </div>
        </div>
      </div>
      {confirmClose && (
        <div className="room-discard" role="alert">
          <strong>A little thought is still unsaved</strong>
          <p>Keep writing, or close without saving this draft.</p>
          <div className="world-buttons">
            <button className="button primary small" onClick={() => setConfirmClose(false)}>
              Keep writing
            </button>
            <button className="button secondary small" onClick={onClose}>
              Discard & close
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
