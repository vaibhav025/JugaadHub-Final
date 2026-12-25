import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Image credits · JugaadHub",
  description: "Sources and licenses for the gear photos on the JugaadHub home page.",
};

// Keep in sync with public/hero/CREDITS.md
const CREDITS = [
  { file: "Camera", title: "Nikon D7000 Digital SLR Camera 03 rework", page: "https://commons.wikimedia.org/wiki/File:Nikon_D7000_Digital_SLR_Camera_03_rework.png", author: "Bernie; derivative work by Steffen Schmitz (Carschten)", license: "Public domain", licenseUrl: null },
  { file: "Calculator", title: "570ms2", page: "https://commons.wikimedia.org/wiki/File:570ms2.png", author: "Weareblahs", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { file: "Arduino board", title: "Arduino-uno-perspective-transparent", page: "https://commons.wikimedia.org/wiki/File:Arduino-uno-perspective-transparent.png", author: "Creative Tools; derivative work by JotaCartas", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/" },
  { file: "Guitar", title: "Ibanez AS73G PBM noBG", page: "https://commons.wikimedia.org/wiki/File:Ibanez_AS73G_PBM_noBG.png", author: "Auge=mit", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { file: "Speaker", title: "Sanyo M9998LU Boombox", page: "https://commons.wikimedia.org/wiki/File:Sanyo_M9998LU_Boombox.png", author: "Sorin Mares", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { file: "Hand drill", title: "Hand-powered drill", page: "https://commons.wikimedia.org/wiki/File:Hand-powered_drill.png", author: "JrawX", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" },
];

const link = "font-medium text-primary underline underline-offset-2 hover:no-underline";

export default function CreditsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <Link href="/" className="btn-ghost -ml-3 mb-6 rounded-lg px-3 py-2 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to JugaadHub
      </Link>
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Image credits</h1>
      <p className="mt-3 text-muted-foreground">
        The gear floating on the home page comes from Wikimedia Commons. We cropped and resized each photo and removed
        the background where needed. Every image keeps its original license.
      </p>
      <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
        {CREDITS.map((c) => (
          <li key={c.page} className="p-4 text-sm">
            <p className="font-semibold text-foreground">{c.file}</p>
            <p className="mt-1 text-muted-foreground">
              <a href={c.page} className={link} target="_blank" rel="noopener noreferrer">{c.title}</a> by {c.author} ·{" "}
              {c.licenseUrl ? (
                <a href={c.licenseUrl} className={link} target="_blank" rel="noopener noreferrer license">{c.license}</a>
              ) : (
                c.license
              )}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
