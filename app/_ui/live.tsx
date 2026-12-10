"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

// Listens on Supabase Realtime and refreshes when the reading changes.
export function Live({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = browserClient();
    const channel = supabase
      .channel(`doc-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "documents", filter: `id=eq.${id}` }, () => router.refresh())
      .subscribe();
    const timer = setInterval(() => router.refresh(), 8000);
    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [id, router]);
  return null;
}
