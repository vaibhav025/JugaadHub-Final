import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export const metadata: Metadata = { title: "Page not found · JugaadHub" };

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main id="main-content" className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-bold text-foreground">Page not found</h1>
        <p className="mt-3 text-muted-foreground">This page doesn&apos;t exist, or the link is old.</p>
        <Link href="/" className="btn-primary mt-6 px-6 py-3">Browse gear</Link>
      </main>
      <Footer />
    </div>
  );
}
