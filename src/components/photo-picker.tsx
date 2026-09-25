"use client";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import type { MemoryPhoto } from "@/lib/types";

async function compress(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20_000_000)
    throw new Error(
      "Choose a JPG, PNG, or WebP photo under 20 MB. For HEIC, export it as JPG first.",
    );
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo preparation isn't available in this browser.");
    context.fillStyle = "#fff9fc";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error("Couldn't prepare this photo."))),
        "image/jpeg",
        0.85,
      ),
    );
    if (blob.size > 3_000_000) throw new Error("Please choose a smaller photo.");
    return blob;
  } finally {
    bitmap.close();
  }
}

export function PhotoPicker({
  value,
  onChange,
  onBusy,
  disabled = false,
}: {
  value: MemoryPhoto | null;
  onChange: (photo: MemoryPhoto | null) => void;
  onBusy?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function choose(file?: File) {
    if (!file || busy || disabled) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      const blob = await compress(file);
      const response = await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg", "X-Photo-Id": crypto.randomUUID() },
        body: blob,
        signal: AbortSignal.timeout(30_000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't upload this photo.");
      onChange(data as MemoryPhoto);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Couldn't prepare this photo. Try a JPG image.",
      );
    } finally {
      setBusy(false);
      onBusy?.(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="photo-picker">
      <label htmlFor={id}>
        A photo to remember <span>optional</span>
      </label>
      {value && (
        <div className="photo-preview">
          <Image
            src={`/api/photos/${value.id}`}
            alt="Selected memory photo"
            width={value.width}
            height={value.height}
            unoptimized
          />
          <button
            type="button"
            className="icon-button"
            disabled={disabled || busy}
            aria-label="Remove selected photo"
            onClick={() => onChange(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy || disabled}
        onChange={(event) => void choose(event.target.files?.[0])}
      />
      <p className="field-hint" role="status">
        <Camera size={13} />
        {busy
          ? "Preparing your little memory…"
          : "Photos are visible to anyone with your board link. We remove location metadata."}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
