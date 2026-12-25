"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface Props {
  title: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  /** Block closing (backdrop, Esc, X) — e.g. while a payment is processing */
  locked?: boolean;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
  footer?: ReactNode;
}

const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-2xl" };

export default function Modal({ title, icon, onClose, locked = false, size = "md", children, footer }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Refs so inline callbacks from parents don't re-run the mount effect (which would steal focus)
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);
  useEffect(() => {
    onCloseRef.current = onClose;
    lockedRef.current = locked;
  });

  // Esc to close, lock page scroll, move focus into the dialog — once per open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lockedRef.current) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div
      className="overlay z-50 flex items-end justify-center animate-fade-in sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`surface-raised relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl outline-none animate-slide-up sm:rounded-2xl ${SIZES[size]}`}
      >
        <header className="flex items-center justify-between gap-3 border-b divider px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">{icon}</span>}
            <h2 id={titleId} className="truncate font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
              {title}
            </h2>
          </div>
          {!locked && (
            <button onClick={onClose} className="icon-btn -mr-2" aria-label="Close dialog">
              <X className="h-5 w-5" />
            </button>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

        {footer && <footer className="border-t divider px-5 py-4 sm:px-6">{footer}</footer>}
      </div>
    </div>
  );
}
