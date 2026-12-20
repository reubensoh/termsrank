"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Opens a page again after a wait, so a button held back while work runs comes back by itself.
export function ReloadAfter({ seconds, to }: { seconds: number; to: string }) {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => router.replace(to), seconds * 1000);
    return () => clearTimeout(t);
  }, [router, seconds, to]);
  return null;
}
