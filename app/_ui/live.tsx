"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

// Listens on Supabase Realtime and refreshes when the reading changes.
export function Live({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    // The timer comes first, so the page still updates itself if the live channel cannot start (26 Dec 2026).
    const timer = setInterval(() => router.refresh(), 8000);
    let stop = () => {};
    try {
      const supabase = browserClient();
      const channel = supabase
        .channel(`doc-${id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "documents", filter: `id=eq.${id}` }, () => router.refresh())
        .subscribe();
      stop = () => void supabase.removeChannel(channel);
    } catch {
      // The timer alone refreshes the page.
    }
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [id, router]);
  return null;
}
