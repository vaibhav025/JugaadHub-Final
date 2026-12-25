"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export type OtpStatus = "idle" | "error" | "success";

interface Props {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  /** Fires once every box is filled */
  onComplete?: (value: string) => void;
  status?: OtpStatus;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}

const STATUS_STYLES: Record<OtpStatus, string> = {
  idle: "border-input focus:border-ring focus:ring-4 focus:ring-ring/20",
  error: "border-destructive text-destructive-text ring-4 ring-destructive/15",
  success: "border-primary bg-secondary text-secondary-foreground ring-4 ring-primary/20",
};

export default function OtpInput({
  length = 4,
  value,
  onChange,
  onComplete,
  status = "idle",
  disabled = false,
  autoFocus = true,
  label = "One-time passcode",
}: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const handleInput = (i: number, raw: string) => {
    const typed = raw.replace(/\D/g, "");
    if (!typed) return;
    // Mobile keyboards sometimes insert the whole code into one box
    if (typed.length > 1) {
      commit(value.slice(0, i) + typed);
      focusAt(i + typed.length);
      return;
    }
    const arr = digits.slice();
    arr[i] = typed;
    commit(arr.join(""));
    focusAt(i + 1);
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const arr = digits.slice();
      if (arr[i]) {
        arr[i] = "";
      } else if (i > 0) {
        arr[i - 1] = "";
        focusAt(i - 1);
      }
      onChange(arr.join("").slice(0, length));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAt(i + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    commit(pasted);
    focusAt(pasted.length);
  };

  return (
    <div role="group" aria-label={label} className={`flex justify-center gap-2.5 sm:gap-3 ${status === "error" ? "animate-shake" : ""}`}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          pattern="[0-9]*"
          maxLength={length}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          aria-label={`Digit ${i + 1} of ${length}`}
          aria-invalid={status === "error"}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`h-14 w-12 rounded-xl border bg-background text-center font-mono text-2xl font-semibold text-foreground caret-primary shadow-xs outline-none transition-all duration-200 sm:h-16 sm:w-14 sm:text-3xl
            ${d && status === "idle" ? "border-primary/50 bg-secondary/60" : ""} ${STATUS_STYLES[status]} disabled:opacity-60`}
        />
      ))}
    </div>
  );
}
