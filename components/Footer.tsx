import Link from "next/link";
import { LEGAL, LEGAL_PAGES } from "@/lib/legal";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-card/60 pb-28 md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-bold text-foreground">
            Jugaad<span className="text-primary">Hub</span>
          </p>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">
            Student-to-student rentals for the {LEGAL.eligibility.institution} community.
          </p>
        </div>

        <nav aria-label="Marketplace">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Marketplace</h2>
          <ul className="space-y-2 text-sm">
            <li><Link href="/" className="text-foreground hover:text-primary">Browse gear</Link></li>
            <li><Link href="/wallet" className="text-foreground hover:text-primary">Wallet & rentals</Link></li>
            <li><Link href="/chat" className="text-foreground hover:text-primary">Messages</Link></li>
            <li><Link href="/credits" className="text-foreground hover:text-primary">Image credits</Link></li>
          </ul>
        </nav>

        <nav aria-label="Legal">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Legal & privacy</h2>
          <ul className="space-y-2 text-sm">
            {LEGAL_PAGES.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="text-foreground hover:text-primary">{p.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted-foreground">
          © {new Date().getFullYear()} {LEGAL.productName}. Online payments are processed by Razorpay.
        </p>
      </div>
    </footer>
  );
}
