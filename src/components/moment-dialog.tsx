"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Heart, LockKeyhole, MessageCircleHeart, Send, Trash2 } from "lucide-react";
import { Dialog } from "./dialog";
import { PhotoPicker } from "./photo-picker";
import { RepairQuest } from "./repair-quest";
import { api } from "@/lib/client-api";
import {
  characterInfo,
  reactions,
  reactionInfo,
  type MemoryPhoto,
  type Reaction,
  type Reply,
  type Sticker,
} from "@/lib/types";

export function MomentDialog({
  sticker,
  owner,
  recipient,
  onClose,
  onChange,
  onKeepsakes,
}: {
  sticker: Sticker;
  owner: boolean;
  recipient: boolean;
  onClose: () => void;
  onChange: () => Promise<void>;
  onKeepsakes: () => void;
}) {
  const [editPhoto, setEditPhoto] = useState(false);
  const [photo, setPhoto] = useState<MemoryPhoto | null>(sticker.photo || null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [repairState, setRepairState] = useState({ busy: false, dirty: false });
  const [confirmClose, setConfirmClose] = useState(false);
  function close() {
    if (saving || uploading || repairState.busy) return;
    if (repairState.dirty) setConfirmClose(true);
    else onClose();
  }
  async function savePhoto() {
    setSaving(true);
    setError("");
    try {
      await api(`/api/stickers/${sticker.id}/photo`, "PATCH", { photoId: photo?.id || null });
      await onChange();
      setEditPhoto(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't update your photo.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog title="Your little moment" onClose={close} className="sticker-detail memory-dialog">
      <div className="eyebrow">
        {sticker.kind === "plus" ? "A SWEET LITTLE WIN" : "A LITTLE DO-OVER"}
      </div>
      {sticker.photo ? (
        <figure className="memory-polaroid">
          <Image
            src={`/api/photos/${sticker.photo.id}`}
            alt={sticker.note}
            width={sticker.photo.width}
            height={sticker.photo.height}
            unoptimized
          />
          <figcaption>A little moment, kept forever.</figcaption>
          <Image
            className="photo-companion"
            src={characterInfo[sticker.character].image}
            alt=""
            width={65}
            height={65}
          />
        </figure>
      ) : (
        <div className={`detail-art ${characterInfo[sticker.character].color}`}>
          <Image
            src={characterInfo[sticker.character].image}
            alt={characterInfo[sticker.character].name}
            width={110}
            height={110}
          />
        </div>
      )}
      <h2>{sticker.note}</h2>
      <p>From your person, with love.</p>
      <time dateTime={sticker.createdAt}>
        {new Date(sticker.createdAt).toLocaleString("en-GB", {
          dateStyle: "long",
          timeStyle: "short",
        })}
      </time>
      {owner && (
        <div className="memory-photo-tools">
          {editPhoto ? (
            <>
              <PhotoPicker
                value={photo}
                onChange={setPhoto}
                onBusy={setUploading}
                disabled={saving}
              />
              <p className="field-hint">
                Saving replaces the previous photo. Removing it leaves the sticker and its score
                untouched.
              </p>
              <div className="keepsake-actions">
                <button
                  className="button primary small"
                  disabled={saving || uploading}
                  onClick={() => void savePhoto()}
                >
                  {saving ? "Saving…" : "Save photo changes"}
                </button>
                <button
                  className="button secondary small"
                  disabled={saving || uploading}
                  onClick={() => setEditPhoto(false)}
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <div className="keepsake-actions">
              <button
                className="button text-button small"
                onClick={() => {
                  setPhoto(sticker.photo || null);
                  setEditPhoto(true);
                }}
              >
                <Camera size={15} />
                {sticker.photo ? "Change photo" : "Add a photo"}
              </button>
              {sticker.photo && (
                <a
                  className="button text-button small"
                  href={`/api/photos/${sticker.photo.id}`}
                  download={`memory-${sticker.id}.webp`}
                >
                  Download photo
                </a>
              )}
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      {sticker.kind === "minus" && (
        <RepairQuest
          stickerId={sticker.id}
          owner={owner}
          recipient={recipient}
          onState={setRepairState}
          onKeepsakes={onKeepsakes}
        />
      )}
      <Conversation sticker={sticker} owner={owner} recipient={recipient} onChange={onChange} />
      <button
        className="button secondary full-width"
        disabled={saving || uploading || repairState.busy}
        onClick={close}
      >
        Back to my sticker book <Heart size={16} />
      </button>
      {confirmClose && (
        <div className="room-discard" role="alert">
          <strong>Your reflection has unsaved thoughts</strong>
          <p>Keep writing, or leave without saving the draft.</p>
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

type ConversationData = { reaction: Reaction | null; replies: Reply[] };
function Conversation({
  sticker,
  owner,
  recipient,
  onChange,
}: {
  sticker: Sticker;
  owner: boolean;
  recipient: boolean;
  onChange: () => Promise<void>;
}) {
  const [conversation, setConversation] = useState<ConversationData | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestId = useRef<string | null>(null);
  const mutation = useRef(false);
  const allowed = owner || recipient;
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (document.hidden || pending || mutation.current) return;
      pending = true;
      try {
        const data = await api<ConversationData>(`/api/replies/${sticker.id}`);
        if (active && !mutation.current) setConversation(data);
      } catch (error) {
        if (active)
          setError(error instanceof Error ? error.message : "Couldn't load your conversation.");
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [sticker.id, allowed, attempt]);
  async function send(body: unknown, method = "POST") {
    if (mutation.current) return false;
    mutation.current = true;
    setBusy(true);
    setError("");
    try {
      const data = await api<ConversationData>(`/api/replies/${sticker.id}`, method, body);
      setConversation(data);
      await onChange();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't save your little reply.");
      return false;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    requestId.current ??= crypto.randomUUID();
    if (await send({ action: "reply", id: requestId.current, text: text.trim() })) {
      setText("");
      requestId.current = null;
    }
  }
  const selected = conversation ? conversation.reaction : sticker.reaction;
  return (
    <section className="moment-conversation" aria-label="Reactions and little replies">
      <h3>
        <MessageCircleHeart size={19} /> A little conversation
      </h3>
      {recipient && !owner ? (
        <div className="reaction-choices" aria-label="Choose your reaction">
          {reactions.map((reaction) => (
            <button
              key={reaction}
              className={selected === reaction ? "chosen" : ""}
              aria-label={reactionInfo[reaction].label}
              aria-pressed={selected === reaction}
              disabled={busy}
              onClick={() =>
                void send({ action: "react", reaction: selected === reaction ? null : reaction })
              }
            >
              <span aria-hidden="true">{reactionInfo[reaction].emoji}</span>
              <span>{reactionInfo[reaction].label}</span>
            </button>
          ))}
        </div>
      ) : selected ? (
        <p className="reaction-received">
          {reactionInfo[selected].emoji} {owner ? "Her reaction: " : ""}
          {reactionInfo[selected].label}
        </p>
      ) : null}
      {!allowed ? (
        <p className="conversation-locked">
          <LockKeyhole size={16} /> Open your personal invitation link to leave reactions and
          replies. Your person can make one in Personalize.
        </p>
      ) : (
        <>
          <div className="reply-list" aria-live="polite">
            {conversation ? (
              conversation.replies.length ? (
                conversation.replies.map((reply) => (
                  <div key={reply.id} className={`reply-bubble ${reply.from}`}>
                    <div>
                      <strong>
                        {reply.from === "owner" ? "Your person" : owner ? "Her reply" : "You"}
                      </strong>
                      <time dateTime={reply.createdAt}>
                        {new Date(reply.createdAt).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                        })}
                      </time>
                    </div>
                    <p>{reply.text}</p>
                    {(owner || reply.from === "angel") && (
                      <div className="reply-delete">
                        {confirmDelete === reply.id ? (
                          <>
                            <span>Remove this reply?</span>
                            <button
                              disabled={busy}
                              onClick={async () => {
                                if (await send({ replyId: reply.id }, "DELETE"))
                                  setConfirmDelete(null);
                              }}
                            >
                              Remove
                            </button>
                            <button disabled={busy} onClick={() => setConfirmDelete(null)}>
                              Keep
                            </button>
                          </>
                        ) : (
                          <button
                            disabled={busy}
                            aria-label="Remove this reply"
                            onClick={() => setConfirmDelete(reply.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="field-hint">
                  A tiny space for the two of you. Leave the first little reply.
                </p>
              )
            ) : (
              <p role="status">Gathering your little messages…</p>
            )}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}{" "}
              <button
                type="button"
                className="inline-retry"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setAttempt((value) => value + 1);
                }}
              >
                Try again
              </button>
            </p>
          )}
          <form onSubmit={submit}>
            <label htmlFor="moment-reply">
              {owner ? "A little reply from you" : "Leave a little reply"}{" "}
              <span>{text.length}/500</span>
            </label>
            <textarea
              id="moment-reply"
              rows={2}
              maxLength={500}
              value={text}
              disabled={busy}
              onChange={(event) => {
                setText(event.target.value);
                requestId.current = null;
              }}
              placeholder="This made me smile because…"
              required
            />
            <button className="button primary small" disabled={busy || !text.trim()}>
              {busy ? "Sending…" : "Send a little love"}
              <Send size={14} />
            </button>
          </form>
        </>
      )}
    </section>
  );
}
