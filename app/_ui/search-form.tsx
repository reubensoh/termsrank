"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { search } from "@/app/actions";
import { searchQuery } from "@/lib/search-query";
import { CheckButton } from "./check-button";

// The search box. Words go straight to the tables, with no trip to the server first. A link is read by the server.
export function SearchForm({ q }: { q: string }) {
  const router = useRouter();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const asked = searchQuery(String(new FormData(e.currentTarget).get("q") ?? ""));
    if ("link" in asked) return;
    e.preventDefault();
    router.push(asked.words ? `/?q=${encodeURIComponent(asked.words)}` : "/");
  };
  return (
    <form className="search" action={search} onSubmit={onSubmit}>
      <input name="q" defaultValue={q} placeholder="Company name, or paste a link" aria-label="Search or paste a link" autoComplete="off" />
      <CheckButton />
    </form>
  );
}
