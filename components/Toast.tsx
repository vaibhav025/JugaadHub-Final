"use client";

import { XCircle, CheckCircle2, Info, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

const STYLES = {
  error: {
    accent: "border-l-4 border-l-destructive",
    icon: <XCircle className="h-5 w-5 shrink-0 text-destructive-text" />,
  },
  success: {
    accent: "border-l-4 border-l-primary",
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />,
  },
  info: {
    accent: "border-l-4 border-l-accent-foreground",
    icon: <Info className="h-5 w-5 shrink-0 text-accent-foreground" />,
  },
};

export default function Toast() {
  const { toast, showToast } = useApp();

  if (!toast || !toast.message) return null;

  const style = STYLES[toast.type];

  return (
    <div className="fixed inset-x-3 top-3 z-[110] animate-slide-in-right sm:left-auto sm:right-4 sm:top-4 sm:w-full sm:max-w-sm">
      <div role={toast.type === "error" ? "alert" : "status"} className={`surface-raised flex items-start gap-3 rounded-xl px-4 py-3.5 ${style.accent}`}>
        {style.icon}
        <p className="flex-1 text-sm font-medium leading-snug text-foreground">{toast.message}</p>
        <button
          onClick={() => showToast({ message: "", type: "info" })}
          className="mt-0.5 rounded-md text-muted-foreground transition hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
