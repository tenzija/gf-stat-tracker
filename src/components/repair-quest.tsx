"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, HeartHandshake, LockKeyhole, Sparkles } from "lucide-react";
import { api } from "@/lib/client-api";
import { repairApproaches, repairApproachNames, type RepairQuest as Quest } from "@/lib/treasures";

export function RepairQuest({
  stickerId,
  owner,
  recipient,
  onState,
  onKeepsakes,
}: {
  stickerId: string;
  owner: boolean;
  recipient: boolean;
  onState: (state: { busy: boolean; dirty: boolean }) => void;
  onKeepsakes: () => void;
}) {
  const allowed = owner || recipient;
  const [quest, setQuest] = useState<Quest | null>(null),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const [approach, setApproach] = useState<Quest["approach"]>("talk"),
    [reflection, setReflection] = useState(""),
    [plan, setPlan] = useState(""),
    [note, setNote] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const mutation = useRef(false),
    active = useRef(true),
    dirtyRef = useRef(false),
    version = useRef(0);
  const dirty =
    loaded &&
    quest?.status !== "mended" &&
    (owner
      ? Boolean(note.trim())
      : reflection !== (quest?.reflection || "") ||
        plan !== (quest?.plan || "") ||
        approach !== (quest?.approach || "talk"));
  useEffect(() => {
    dirtyRef.current = dirty;
    onState({ busy, dirty });
  }, [busy, dirty, onState]);
  useEffect(() => {
    active.current = true;
    if (!allowed)
      return () => {
        active.current = false;
      };
    async function load() {
      if (mutation.current || dirtyRef.current) return;
      const requestVersion = ++version.current;
      try {
        const result = await api<{ quest: Quest | null }>(`/api/repairs/${stickerId}`);
        if (!active.current || requestVersion !== version.current || dirtyRef.current) return;
        setQuest(result.quest);
        setApproach(result.quest?.approach || "talk");
        setReflection(result.quest?.reflection || "");
        setPlan(result.quest?.plan || "");
        setLoaded(true);
        setError("");
      } catch (e) {
        if (active.current && requestVersion === version.current)
          setError(e instanceof Error ? e.message : "Couldn't open this little reflection.");
      }
    }
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      active.current = false;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [allowed, attempt, stickerId]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mutation.current || !loaded) return;
    mutation.current = true;
    version.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const input = owner
        ? { action: "acknowledge", revision: quest?.revision || 0, note }
        : { action: "submit", revision: quest?.revision || 0, approach, reflection, plan };
      const result = await api<{ quest: Quest }>(`/api/repairs/${stickerId}`, "PATCH", input);
      if (!active.current) return;
      setQuest(result.quest);
      setApproach(result.quest.approach);
      setReflection(result.quest.reflection);
      setPlan(result.quest.plan);
      setNote("");
      dirtyRef.current = false;
      setNotice(
        owner
          ? "A little heart, mended together. Your keepsakes are ready. ♡"
          : "Your thought is safely shared, just between the two of you. ♡",
      );
    } catch (e) {
      if (active.current)
        setError(e instanceof Error ? e.message : "Couldn't save this little step.");
    } finally {
      mutation.current = false;
      if (active.current) setBusy(false);
    }
  }
  function reload() {
    if (busy) return;
    dirtyRef.current = false;
    setLoaded(false);
    setNote("");
    setAttempt((n) => n + 1);
  }
  return (
    <section
      className={`repair-quest ${quest?.status === "mended" ? "is-mended" : ""}`}
      aria-label="A little repair quest"
    >
      <div className="repair-heading">
        <span className="repair-emblem" aria-hidden="true">
          ♡
        </span>
        <div>
          <span className="eyebrow">A KINDER NEXT CHAPTER</span>
          <h3>{quest?.status === "mended" ? "Mended, together." : "A little repair quest"}</h3>
        </div>
        <LockKeyhole size={14} aria-label="Private" />
      </div>
      <p className="repair-intro">
        A do-over can become a conversation, a thoughtful gesture, or a fresh start. Take this step
        if it feels helpful—there’s no deadline.
      </p>
      {!allowed ? (
        <p className="world-lock">
          <LockKeyhole size={15} /> This space is private. Open your personal invitation or Owner
          mode to see it.
        </p>
      ) : (
        <>
          {!loaded && !error && (
            <p className="field-hint" role="status">
              Opening a little space for the two of you…
            </p>
          )}
          {loaded && quest && (
            <div className="repair-shared">
              <span className="repair-status">
                {quest.status === "mended" ? <Check size={13} /> : <HeartHandshake size={13} />}
                {quest.status === "mended"
                  ? "A little story, kept with love"
                  : "Shared with your person"}
              </span>
              <strong>{repairApproachNames[quest.approach]}</strong>
              {quest.reflection && <p>{quest.reflection}</p>}
              {quest.plan && (
                <div>
                  <small>A LITTLE NEXT STEP</small>
                  <p>{quest.plan}</p>
                </div>
              )}
              {quest.ownerNote && (
                <div className="repair-owner-note">
                  <small>FROM YOUR PERSON</small>
                  <p>{quest.ownerNote}</p>
                </div>
              )}
            </div>
          )}
          {loaded && quest?.status === "mended" ? (
            <div className="repair-complete">
              <p>
                <Sparkles size={15} /> Your mended-heart ornament and companion charm are yours to
                keep.
              </p>
              <button className="button primary small" onClick={onKeepsakes}>
                See my mended-heart keepsakes
              </button>
            </div>
          ) : loaded && owner && !quest ? (
            <p className="repair-waiting">
              This reflection is hers to write through her private invitation. When she shares it,
              you can acknowledge her next step with a kind note.
            </p>
          ) : (
            loaded && (
              <form className="repair-form" onSubmit={(event) => void submit(event)}>
                {owner ? (
                  <>
                    <label htmlFor="repair-note">
                      Acknowledge her little step <span>{note.length}/280</span>
                    </label>
                    <textarea
                      id="repair-note"
                      value={note}
                      maxLength={280}
                      rows={3}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setNote(e.target.value);
                      }}
                      disabled={busy}
                      required
                      placeholder="Thank you for talking this through with me. Let’s keep growing together."
                    />
                    <button className="button primary small" disabled={busy || !note.trim()}>
                      <HeartHandshake size={15} />
                      {busy ? "Keeping it safe…" : "Acknowledge & mend"}
                    </button>
                  </>
                ) : (
                  <>
                    <fieldset disabled={busy}>
                      <legend>A little way forward</legend>
                      <div className="repair-approaches">
                        {repairApproaches.map((item) => (
                          <button
                            key={item}
                            type="button"
                            aria-pressed={approach === item}
                            onClick={() => {
                              dirtyRef.current = true;
                              setApproach(item);
                            }}
                          >
                            {repairApproachNames[item]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <label htmlFor="repair-reflection">
                      A thought to share <span>{reflection.length}/600</span>
                    </label>
                    <textarea
                      id="repair-reflection"
                      maxLength={600}
                      rows={3}
                      value={reflection}
                      disabled={busy}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setReflection(e.target.value);
                      }}
                      placeholder="What I want you to understand, or what I’d like to try differently…"
                    />
                    <label htmlFor="repair-plan">
                      One small next step <span>optional · {plan.length}/280</span>
                    </label>
                    <textarea
                      id="repair-plan"
                      maxLength={280}
                      rows={2}
                      value={plan}
                      disabled={busy}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setPlan(e.target.value);
                      }}
                      placeholder="Maybe we could talk over tea, or try…"
                    />
                    <button
                      className="button primary small"
                      disabled={
                        busy || (!reflection.trim() && !plan.trim()) || (Boolean(quest) && !dirty)
                      }
                    >
                      <HeartHandshake size={15} />
                      {busy
                        ? "Sharing gently…"
                        : quest
                          ? "Update my reflection"
                          : "Share my reflection"}
                    </button>
                  </>
                )}
              </form>
            )
          )}
          {error && (
            <div className="form-error" role="alert">
              <p>{error}</p>
              <button className="button secondary small" disabled={busy} onClick={reload}>
                {dirty ? "Discard draft & reload saved reflection" : "Refresh reflection"}
              </button>
            </div>
          )}
          {notice && (
            <p className="repair-notice" role="status">
              {notice}
            </p>
          )}
        </>
      )}
      <p className="repair-footnote">
        Reflections stay private. Original stickers and scores stay as they are. Positive tiers
        unlock rare treasures; the first mended story unlocks one keepsake set.
      </p>
    </section>
  );
}
