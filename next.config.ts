import type { NextConfig } from "next";

// The share cards read these two typefaces from disk, so the server bundle must carry them.
const CARD_FONTS = ["./node_modules/@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff", "./node_modules/@fontsource/public-sans/files/public-sans-latin-{400,600}-normal.woff"];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/card": CARD_FONTS, "/d/[[]slug[]]/card": CARD_FONTS },
};

export default nextConfig;
