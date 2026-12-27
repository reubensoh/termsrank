import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

// Search engines may read the public pages (the PO, 26 Dec 2026). Accounts, admin, sign-in and the machinery behind
// them stay out. The vercel.app addresses say noindex in a header (next.config.ts), so only termsrank.com is listed.
export const PRIVATE_PATHS = ["/admin", "/account", "/api/", "/auth/", "/sign-in", "/sign-up", "/email/"];

// We practise what we score (the PO, 26 Dec 2026): search and answer engines may read us, so people can find a
// reading, but crawlers that gather pages to train AI models may not. Each name is the one its owner publishes for
// training only; the same companies' search crawlers (OAI-SearchBot, Claude-SearchBot, PerplexityBot, Googlebot,
// Applebot) are not named, so the first rule lets them in. A crawler may ignore this file; it is a request, not a lock.
export const TRAINING_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "meta-externalagent",
  "Bytespider",
  "cohere-training-data-crawler",
  "AI2Bot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: TRAINING_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
