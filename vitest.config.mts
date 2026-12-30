import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // Tests run outside React Server Components, where the real module would throw.
      "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
      // Outside a page request the real one throws; actions only use it to redraw the masthead (30 Dec 2026).
      "next/cache": fileURLToPath(new URL("./tests/stubs/next-cache.ts", import.meta.url)),
    },
  },
  // A made-up key for tests only. The real one is set in Vercel and never written here.
  test: { include: ["tests/**/*.test.ts"], environment: "node", env: { MEMBER_KEY_SECRET: "tests-only-not-a-real-key-0123456789abcdef" } },
});
