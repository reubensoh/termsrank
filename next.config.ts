import type { NextConfig } from "next";

// The share cards read these two typefaces from disk, so the server bundle must carry them.
const CARD_FONTS = ["./node_modules/@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff", "./node_modules/@fontsource/public-sans/files/public-sans-latin-{400,600}-normal.woff"];

// No other site may frame these pages, and a browser never guesses a file's kind.
const HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    { source: "/:path*", headers: HEADERS },
    // Only termsrank.com is for search engines (the PO, 26 Dec 2026). The same pages at a vercel.app address, the
    // production one and every preview, say noindex, so the two addresses never compete.
    { source: "/:path*", has: [{ type: "host", value: ".*\\.vercel\\.app" }], headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
  ],
  outputFileTracingIncludes: { "/card": CARD_FONTS, "/d/[[]slug[]]/card": CARD_FONTS },
};

export default nextConfig;
