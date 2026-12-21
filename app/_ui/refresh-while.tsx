"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Refreshes the page's data every few seconds while something on it is still working. Text being typed is kept.
export function RefreshWhile({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
