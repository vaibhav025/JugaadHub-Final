import type { MetadataRoute } from "next";
import { LEGAL } from "@/lib/legal";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/wallet", "/chat", "/reset-password"] },
    sitemap: `${LEGAL.website}/sitemap.xml`,
  };
}
