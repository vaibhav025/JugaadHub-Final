"use client";

import { useEffect } from "react";
import "./globals.css";

// Replaces the whole page when the root layout itself fails, so it can't use the app's components.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
        <title>Something went wrong · JugaadHub</title>
        <h1 className="text-3xl font-bold">Something went wrong</h1>
        <button type="button" onClick={() => retry()} className="btn-primary mt-6 px-6 py-3">Try again</button>
      </body>
    </html>
  );
}
