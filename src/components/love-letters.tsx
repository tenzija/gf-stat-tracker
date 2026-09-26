"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Heart, Mail, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog } from "./dialog";
import { api } from "@/lib/client-api";
import {
  characters,
  characterInfo,
  type Character,
  type LetterPreview,
  type LoveLetter,
} from "@/lib/types";

export function LoveLetters({
  letters,
  owner,
  onChange,
  onModalChange,
  selected,
  onSelect,
  readLetterIds,
  onRead,
}: {
  letters: LetterPreview[];
  owner: boolean;
  onChange: () => Promise<void>;
  onModalChange: (open: boolean) => void;
  selected: LetterPreview | null;
  onSelect: (letter: LetterPreview | null) => void;
  readLetterIds?: string[];
  onRead?: (id: string, version: string) => void;
}) {
  const setSelected = onSelect;
  const [editor, setEditor] = useState<LoveLetter | "new" | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  const hasModal = Boolean(selected || editor);
  useEffect(() => {
    onModalChange(hasModal);
    return () => onModalChange(false);
  }, [hasModal, onModalChange]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved: unknown = JSON.parse(
          localStorage.getItem("love-arcade-opened-letters") || "[]",
        );
        if (Array.isArray(saved))
          setOpened(saved.filter((id): id is string => typeof id === "string").slice(-100));
      } catch {
        /* Reading letters does not require local storage. */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function remember(id: string, version: string) {
    onRead?.(id, version);
    setOpened((previous) => {
      const next = [...new Set([...previous, id])].slice(-100);
      try {
        localStorage.setItem("love-arcade-opened-letters", JSON.stringify(next));
      } catch {
        /* Optional bookmark. */
      }
      return next;
    });
  }
  return (
    <section id="love-letters" className="panel letterbox">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">WORDS TO KEEP CLOSE</div>
          <h2>
            Your little letterbox <Mail size={22} />
          </h2>
        </div>
        {owner && (
          <button className="button secondary small" onClick={() => setEditor("new")}>
            <Plus size={15} /> Write a letter
          </button>
        )}
      </div>
      <p className="letterbox-intro">A little envelope for whatever your heart needs today.</p>
      {letters.length ? (
        <div className="letter-grid">
          {letters.map((letter) => (
            <button
              key={letter.id}
              className={`envelope-card ${characterInfo[letter.character].color}`}
              onClick={() => setSelected(letter)}
              aria-label={`Open letter: ${letter.title}`}
            >
              <span className="envelope-art" aria-hidden="true">
                <span className="envelope-flap" />
                <span className="envelope-seal">
                  <Heart size={19} fill="currentColor" />
                </span>
                <Image src={characterInfo[letter.character].image} alt="" width={52} height={52} />
              </span>
              <span className="envelope-caption">OPEN WHEN…</span>
              <strong>{letter.title}</strong>
              <span className="letter-state">
                {(readLetterIds || opened).includes(letter.id)
                  ? "A favorite to read again"
                  : "A little love, waiting for you"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="letterbox-empty">
          <span className="empty-envelope" aria-hidden="true">
            <Mail size={42} />
            <Heart size={17} fill="currentColor" />
          </span>
          <h3>A little space for words from the heart.</h3>
          <p>
            {owner
              ? "Write her first letter. Try “you need a little encouragement” or “you miss me”."
              : "Your person can leave little letters here for you to open whenever you need them."}
          </p>
        </div>
      )}
      {selected && (
        <LetterReader
          preview={selected}
          owner={owner}
          onRead={remember}
          onClose={() => setSelected(null)}
          onEdit={(letter) => {
            setSelected(null);
            setEditor(letter);
          }}
        />
      )}
      {editor && owner && (
        <LetterEditor
          letter={editor === "new" ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={async () => {
            await onChange();
            setEditor(null);
          }}
        />
      )}
    </section>
  );
}

function LetterReader({
  preview,
  owner,
  onClose,
  onRead,
  onEdit,
}: {
  preview: LetterPreview;
  owner: boolean;
  onClose: () => void;
  onRead: (id: string, version: string) => void;
  onEdit: (letter: LoveLetter) => void;
}) {
  const [letter, setLetter] = useState<LoveLetter | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const read = useRef(onRead);
  useEffect(() => {
    let active = true;
    api<LoveLetter>(`/api/letters/${preview.id}`)
      .then((next) => {
        if (active) {
          setLetter(next);
          read.current(next.id, next.updatedAt);
        }
      })
      .catch((error: unknown) => {
        if (active) setError(error instanceof Error ? error.message : "Couldn't open this letter.");
      });
    return () => {
      active = false;
    };
  }, [preview.id, attempt]);
  return (
    <Dialog title={`Open when ${preview.title}`} onClose={onClose} className="letter-modal">
      <div className="letter-paper">
        <Image
          src={characterInfo[preview.character].image}
          alt={characterInfo[preview.character].name}
          width={76}
          height={76}
          className="letter-friend"
        />
        <div className="eyebrow">A LITTLE LOVE, JUST FOR YOU</div>
        <h2>Open when {preview.title}</h2>
        {letter ? (
          <>
            <p className="letter-body">{letter.body}</p>
            <p className="letter-signature">
              Always in your corner.
              <br />
              <Heart size={16} fill="currentColor" /> Your person
            </p>
          </>
        ) : error ? (
          <div role="alert">
            <p className="form-error">{error}</p>
            <button
              className="button secondary small"
              onClick={() => {
                setError("");
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <p role="status">Unfolding your little letter…</p>
        )}
      </div>
      <div className="keepsake-actions">
        <button className="button primary" onClick={onClose}>
          Keep it close <Heart size={15} />
        </button>
        {owner && letter && (
          <button className="button secondary" onClick={() => onEdit(letter)}>
            <Pencil size={15} /> Edit letter
          </button>
        )}
      </div>
    </Dialog>
  );
}

function LetterEditor({
  letter,
  onClose,
  onSaved,
}: {
  letter: LoveLetter | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(letter?.title || "");
  const [body, setBody] = useState(letter?.body || "");
  const [character, setCharacter] = useState<Character>(letter?.character || "melody");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const id = useRef(letter?.id || "");
  const persisted = useRef(Boolean(letter));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    id.current ||= crypto.randomUUID();
    try {
      await api(
        persisted.current ? `/api/letters/${id.current}` : "/api/letters",
        persisted.current ? "PATCH" : "POST",
        {
          id: id.current,
          title,
          body,
          character,
        },
      );
      persisted.current = true;
      await onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't save your letter.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={letter ? "Edit your letter" : "Write a little letter"}
      onClose={() => {
        if (!busy) onClose();
      }}
      className="letter-editor"
    >
      <div className="eyebrow">SOMETHING ONLY YOU WOULD SAY</div>
      <h2>{letter ? "A little more love." : "Write from the heart."}</h2>
      <form onSubmit={submit}>
        <label htmlFor="letter-title">Open when…</label>
        <input
          id="letter-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="you need a little encouragement"
          maxLength={80}
          required
          disabled={busy}
        />
        <fieldset disabled={busy}>
          <legend>Her envelope companion</legend>
          <div className="character-choices">
            {characters.map((item) => (
              <button
                type="button"
                key={item}
                className={`character-choice ${character === item ? "selected" : ""}`}
                aria-pressed={character === item}
                onClick={() => setCharacter(item)}
              >
                <Image src={characterInfo[item].image} alt="" width={48} height={48} />
                <span>{characterInfo[item].name}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label htmlFor="letter-body">
          Your letter <span>{body.length}/4000</span>
        </label>
        <textarea
          id="letter-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={9}
          maxLength={4000}
          required
          disabled={busy}
          placeholder="My angel, there is something I want you to remember…"
        />
        <p className="field-hint">
          Saving puts this letter in her letterbox immediately. Like the board, letters can be read
          by anyone with the link.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button primary full-width"
          disabled={busy || !title.trim() || !body.trim()}
        >
          {busy ? "Tucking it into the envelope…" : letter ? "Save letter" : "Seal with love"}
          <Mail size={16} />
        </button>
      </form>
      {letter && (
        <div className="letter-delete">
          {confirmDelete ? (
            <div className="confirm-card">
              <p>Remove this letter from her letterbox? This cannot be undone.</p>
              <div className="keepsake-actions">
                <button
                  className="button secondary small"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await api(`/api/letters/${letter.id}`, "DELETE");
                      await onSaved();
                    } catch (error) {
                      setError(
                        error instanceof Error ? error.message : "Couldn't remove this letter.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Remove letter
                </button>
                <button
                  className="button text-button small"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button
              className="button text-button small"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={14} /> Remove letter
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
