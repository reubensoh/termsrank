import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

// Search engines may read the public pages (the PO, 26 Dec 2026). Accounts, admin, sign-in and the machinery behind
// them stay out. The vercel.app addresses say noindex in a header (next.config.ts), so only termsrank.com is listed.
export const PRIVATE_PATHS = ["/admin", "/account", "/api/", "/auth/", "/sign-in", "/sign-up", "/email/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
