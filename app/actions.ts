"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { checkedUrl, countWords } from "@/lib/fetch-doc";
import { ADMIN_INDUSTRIES } from "@/lib/industries";
import { DAILY_LIMIT } from "@/lib/questions";
import { runReading } from "@/lib/run-reading";
import { readingsOn } from "@/lib/readings-switch";
import { getViewer, serverClient } from "@/lib/supabase/server";

function slugFor(url: URL) {
  const host = url.hostname.replace(/^www\./, "");
  const tail = url.pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(-40);
  return `${host}-${tail || "home"}`.toLowerCase().slice(0, 80) + "-" + Math.random().toString(36).slice(2, 6);
}

// The one search box: a name searches, an address starts a reading.
export async function search(form: FormData) {
  let q = String(form.get("q") ?? "").trim();
  if (!q) redirect("/");
  // "example.com/terms" without https:// is still a link.
  if (!/^https?:\/\//i.test(q) && /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(q)) q = `https://${q}`;
  if (!/^https?:\/\//i.test(q)) redirect(`/?q=${encodeURIComponent(q)}`);

  let url: URL;
  try {
    url = await checkedUrl(q);
  } catch {
    redirect("/?problem=address");
  }
  const db = serverClient();
  const { data: existing } = await db.from("documents").select("slug").eq("url", url.toString()).maybeSingle();
  if (existing) redirect(`/d/${existing.slug}`);
  // Nothing is written while readings are off, and nobody is sent to sign in.
  if (!readingsOn()) redirect("/?problem=off");

  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?problem=needed");
  if (!viewer.isAdmin) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await db.from("documents").select("id", { count: "exact", head: true }).eq("created_by", viewer.id).gte("created_at", since);
    if ((count ?? 0) >= DAILY_LIMIT) redirect("/?problem=limit");
  }
  const slug = slugFor(url);
  const { data: row, error } = await db
    .from("documents")
    .insert({ slug, url: url.toString(), company: url.hostname.replace(/^www\./, ""), created_by: viewer.id })
    .select("id")
    .single();
  if (error || !row) redirect("/?problem=save");
  after(() => runReading(row.id, url.toString()));
  redirect(`/d/${slug}`);
}

// Admin: read many links, three at a time.
export async function readMany(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  if (!readingsOn()) redirect("/admin?problem=off");
  const db = serverClient();
  const lines = String(form.get("links") ?? "").split(/\s+/).filter(Boolean).slice(0, 12);
  const jobs: { id: string; url: string }[] = [];
  for (const line of lines) {
    try {
      const url = await checkedUrl(line);
      const { data: row } = await db
        .from("documents")
        .upsert({ slug: slugFor(url), url: url.toString(), company: url.hostname.replace(/^www\./, ""), created_by: viewer.id, status: "queued" }, { onConflict: "url", ignoreDuplicates: true })
        .select("id")
        .maybeSingle();
      if (row) jobs.push({ id: row.id, url: url.toString() });
    } catch {}
  }
  after(async () => {
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map((j) => runReading(j.id, j.url)));
  });
  redirect("/admin?queued=" + jobs.length);
}

// Admin: for sites that block robots, paste the text by hand.
export async function readPasted(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  if (!readingsOn()) redirect("/admin?problem=off");
  const text = String(form.get("text") ?? "").trim();
  let url: URL;
  try {
    url = await checkedUrl(String(form.get("url") ?? ""));
  } catch {
    redirect("/admin?problem=address");
  }
  if (countWords(text) < 200) redirect("/admin?problem=short");
  const db = serverClient();
  // A failed or earlier reading at this address is read again from the pasted text.
  const { data: old } = await db.from("documents").select("id, slug").eq("url", url.toString()).maybeSingle();
  let row = old;
  if (!row) {
    const made = await db
      .from("documents")
      .insert({ slug: slugFor(url), url: url.toString(), company: url.hostname.replace(/^www\./, ""), created_by: viewer.id })
      .select("id, slug")
      .single();
    row = made.data;
  }
  if (!row) redirect("/admin?problem=save");
  const { id, slug } = row;
  after(() => runReading(id, url.toString(), text));
  redirect(`/d/${slug}`);
}

// Admin: remove a reading.
export async function removeDoc(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  await serverClient().from("documents").delete().eq("id", String(form.get("id")));
  redirect("/admin");
}

// Admin: set a document's industry by hand. Only a person sets Government, or moves a document out of Held.
export async function setIndustry(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const industry = String(form.get("industry") ?? "");
  if (!(ADMIN_INDUSTRIES as readonly string[]).includes(industry)) redirect("/admin?problem=industry");
  const { error } = await serverClient().from("documents").update({ industry }).eq("id", String(form.get("id")));
  if (error) redirect("/admin?problem=save");
  redirect("/admin");
}
