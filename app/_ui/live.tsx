"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Refreshes a reading's page every few seconds until the reading is done. No live database feed: a feed sends every
// column of the row that changed, which the public must not see (the security audit, 27 Dec 2026).
export const REFRESH_MS = 5000;
export function Live() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
