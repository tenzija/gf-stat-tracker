"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Camera, Heart } from "lucide-react";
import { Dialog } from "./dialog";
import { api } from "@/lib/client-api";
import type { Sticker } from "@/lib/types";
type Page = { items: Sticker[]; next: number | null };
export default function PhotoMemories({
  onClose,
  onOpen,
}: {
  onClose: () => void;
  onOpen: (sticker: Sticker) => void;
}) {
  const [items, setItems] = useState<Sticker[]>([]),
    [next, setNext] = useState<number | null>(null),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const active = useRef(true),
    operation = useRef(false);
  async function load(before?: number) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      const page = await api<Page>(`/api/memories${before ? `?before=${before}` : ""}`);
      if (active.current) {
        setItems((previous) =>
          before
            ? [...new Map([...previous, ...page.items].map((item) => [item.id, item])).values()]
            : page.items,
        );
        setNext(page.next);
        setLoaded(true);
      }
    } catch (e) {
      if (active.current) setError(e instanceof Error ? e.message : "Couldn't open your memories.");
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    const timer = setTimeout(() => void load(), 0);
    return () => {
      active.current = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <Dialog title="Your photo memories" className="photo-gallery-dialog" onClose={onClose}>
      <span className="eyebrow">
        <Camera size={14} /> YOUR STORY, ONE FRAME AT A TIME
      </span>
      <h2>Little days. Forever memories.</h2>
      <p className="activity-explanation">
        Every published photo, from your newest adventure to your earliest little moment.
      </p>
      <div className="memory-gallery">
        {items.map((sticker) => (
          <button
            key={sticker.id}
            onClick={() => onOpen(sticker)}
            aria-label={`Revisit memory: ${sticker.note}`}
          >
            <Image
              src={`/api/photos/${sticker.photo!.id}`}
              alt=""
              width={sticker.photo!.width}
              height={sticker.photo!.height}
              unoptimized
            />
            <strong>{sticker.note}</strong>
            <time dateTime={sticker.createdAt}>
              {new Date(sticker.createdAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </time>
          </button>
        ))}
      </div>
      {loaded && !items.length && (
        <div className="today-empty">
          <Heart size={35} />
          <strong>Your first photo has a little home here.</strong>
          <p>Your person can attach a photo to a sticker, and it will join your story.</p>
        </div>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {(next !== null || !loaded || error) && (
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => void load(next || undefined)}
        >
          {busy ? "Opening your memories…" : error ? "Try again" : "Older photo memories"}
        </button>
      )}
    </Dialog>
  );
}
