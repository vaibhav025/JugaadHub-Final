import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { LEGAL, LEGAL_PAGES, formatLegalDate } from "@/lib/legal";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface Props {
  title: string;
  summary: ReactNode;
  sections: LegalSection[];
  currentHref: string;
}

// Shared layout for policy pages: readable column, table of contents, last-updated date,
// a draft notice while LEGAL.isDraft is true, and links to the other policies.
export default function LegalPage({ title, summary, sections, currentHref }: Props) {
  return (
    <div className="flex min-h-screen flex-col">
    <Navbar />
    <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-12 pt-6 sm:pt-10">
      <Link href="/" className="btn-ghost -ml-3 mb-6 px-3 text-sm text-muted-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to JugaadHub
      </Link>

      <header className="mb-8 border-b border-border pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Last updated: <time dateTime={LEGAL.lastUpdated}>{formatLegalDate(LEGAL.lastUpdated)}</time>
        </p>
        {LEGAL.isDraft && (
          <p role="note" className="mt-4 rounded-lg border border-warning/40 bg-warning/15 px-4 py-3 text-sm text-warning-foreground">
            <strong>Draft for review.</strong> This policy describes how JugaadHub currently works but has not yet been
            reviewed by a lawyer. Details in [square brackets] are still being confirmed.
          </p>
        )}
        <div className="mt-5 text-base leading-relaxed text-foreground/90">{summary}</div>
      </header>

      <nav aria-label="On this page" className="surface mb-10 p-5">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">On this page</h2>
        <ol className="grid list-decimal gap-1.5 pl-5 text-sm sm:grid-cols-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-primary underline-offset-2 hover:underline">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="legal-prose space-y-10">
        {sections.map((s, i) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-28">
            <h2 id={`${s.id}-title`} className="mb-3 font-display text-xl font-bold text-foreground">
              {i + 1}. {s.title}
            </h2>
            <div className="space-y-3 text-[15px] leading-relaxed text-foreground/85">{s.body}</div>
          </section>
        ))}
      </div>

      <nav aria-label="Other policies" className="mt-14 border-t border-border pt-6">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Related policies</h2>
        <ul className="flex flex-wrap gap-2">
          {LEGAL_PAGES.filter((p) => p.href !== currentHref).map((p) => (
            <li key={p.href}>
              <Link href={p.href} className="chip border-border bg-card px-3 py-1.5 text-xs text-foreground hover:border-primary/40 hover:bg-muted">
                {p.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
    <Footer />
    </div>
  );
}
