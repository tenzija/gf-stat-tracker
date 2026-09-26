"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

// Replacing one dialog with another reuses its history entry. Nested dialogs
// get their own entry, so phone/browser Back closes the topmost layer first.
const dialogs: string[] = [];
const retiring = new Set<string>();

export function Dialog({
  title,
  onClose,
  children,
  className = "",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    const id = crypto.randomUUID();
    let popped = false;
    const state = { ...history.state, loveArcadeDialog: id };
    if (retiring.has(history.state?.loveArcadeDialog)) history.replaceState(state, "");
    else history.pushState(state, "");
    dialogs.push(id);
    const back = () => {
      if (dialogs.at(-1) !== id || history.state?.loveArcadeDialog === id) return;
      popped = true;
      close.current();
      requestAnimationFrame(() => {
        // A dirty editor may refuse to close. Restore its Back entry after
        // React has had a chance to show the existing discard confirmation.
        if (dialog?.open && dialogs.includes(id)) {
          popped = false;
          history.pushState({ ...history.state, loveArcadeDialog: id }, "");
        }
      });
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      const index = dialogs.indexOf(id);
      if (index !== -1) dialogs.splice(index, 1);
      retiring.add(id);
      queueMicrotask(() => {
        if (!popped && history.state?.loveArcadeDialog === id) history.back();
        retiring.delete(id);
      });
      dialog?.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <button className="icon-button close-modal" aria-label="Close dialog" onClick={onClose}>
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}
