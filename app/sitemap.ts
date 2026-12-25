import type { MetadataRoute } from "next";
import { LEGAL, LEGAL_PAGES } from "@/lib/legal";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...LEGAL_PAGES.map((p) => p.href)].map((path) => ({ url: `${LEGAL.website}${path}` }));
}
