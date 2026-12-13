"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Heart, Link as LinkIcon } from "lucide-react";
import { api } from "@/lib/client-api";

export function useRecipientAccess() {
  const [recipient, setRecipient] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<Promise<{ recipient: boolean }> | null>(null);
  const invited = useRef(false);
  useEffect(() => {
    let active = true;
    if (!pending.current) {
      const token = new URLSearchParams(location.hash.slice(1)).get("angel");
      invited.current = Boolean(token);
      if (token) history.replaceState(null, "", location.pathname + location.search);
      pending.current = token ? api("/api/recipient", "POST", { token }) : api("/api/recipient");
    }
    pending.current
      .then((result) => {
        if (!active) return;
        setRecipient(result.recipient);
        if (invited.current)
          setMessage(
            "Welcome to your little world. Your bedroom, wish jar, reactions, and little replies are unlocked on this device. 💗",
          );
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(
            error instanceof Error
              ? error.message
              : "Couldn't check your invitation. Please open your invitation link again.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  async function lock() {
    try {
      await api("/api/recipient", "DELETE");
      setRecipient(false);
      setMessage(
        "Your personal access is locked on this device. Your invitation link will unlock it again.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn't lock replies. Try again.");
    }
  }
  return { recipient, message, setMessage, lock };
}

export function InvitationControls() {
  const [link, setLink] = useState("");
  const [confirm, setConfirm] = useState<"create" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  async function change() {
    if (!confirm || busy) return;
    setBusy(true);
    setMessage("");
    setCopied(false);
    try {
      if (confirm === "create") {
        const { token } = await api<{ token: string }>("/api/recipient/invite", "POST");
        setLink(`${location.origin}/#angel=${token}`);
        setMessage("Your new invitation is ready. Copy it and send it to her privately.");
      } else {
        await api("/api/recipient/invite", "DELETE");
        setLink("");
        setMessage("Previous invitations and personal access have been revoked.");
      }
      setConfirm(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn't update her invitation.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="invitation-controls" aria-label="Her private invitation">
      <h3>
        <Heart size={17} /> Her own little key
      </h3>
      <p>
        Send her an invitation to unlock her bedroom, wish jar, reactions, and replies, without
        sharing your owner password. It works on her devices for up to a year.
      </p>
      <div className="keepsake-actions">
        <button
          type="button"
          className="button secondary small"
          disabled={busy}
          onClick={() => setConfirm("create")}
        >
          <LinkIcon size={14} /> Create a fresh invitation
        </button>
        <button
          type="button"
          className="button text-button small"
          disabled={busy}
          onClick={() => setConfirm("revoke")}
        >
          Revoke personal access
        </button>
      </div>
      {confirm && (
        <div className="confirm-card">
          <p>
            {confirm === "create"
              ? "A fresh invitation will replace the old link and lock previously invited devices until she opens the new one."
              : "This locks decorating, wishes, and replies on all invited devices. Her saved room, wishes, messages, and reactions stay safe."}
          </p>
          <div className="keepsake-actions">
            <button
              type="button"
              className="button primary small"
              disabled={busy}
              onClick={() => void change()}
            >
              {busy ? "Saving…" : "Confirm"}
            </button>
            <button
              type="button"
              className="button secondary small"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {link && (
        <div className="invite-copy">
          <label htmlFor="angel-invitation">Her private link</label>
          <input
            id="angel-invitation"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <button
            type="button"
            className="button secondary small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                setMessage("Select and copy the link above to share it.");
              }
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy invitation"}
          </button>
        </div>
      )}
      {message && (
        <p className="field-hint" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
