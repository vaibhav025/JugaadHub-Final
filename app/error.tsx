"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" className="mx-auto flex min-h-screen w-full max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-bold text-foreground">Something went wrong</h1>
      <p className="mt-3 text-muted-foreground">If you were paying, check your Wallet page before you try again.</p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={() => retry()} className="btn-primary px-6 py-3">Try again</button>
        <Link href="/wallet" className="btn-outline px-6 py-3">Open wallet</Link>
      </div>
    </main>
  );
}
