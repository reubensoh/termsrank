import { roomForOneMore } from "./allowance";
import type { Found } from "./find-legal";
import { findByAddress } from "./repeats";
import { slugFor } from "./slug";
import type { serverClient } from "./supabase/server";

type Db = ReturnType<typeof serverClient>;

// A link to a home page leads to the site's terms and privacy policy, read in its place for the one reading the person
// already used (the PO, 22 Dec 2026). A page we hold already is not read again. The home page's own link then opens
// the terms, or the privacy policy when there are no terms, like any repeat.
// The second page is read only if one more reading fits for the person and the site today (the security audit). It is
// asked after the first page is claimed, so the first counts.
type Owner = { created_by: string | null; member_key: string | null };
export async function followLinks(
  db: Db,
  documentId: string,
  found: Found,
  read: (id: string, url: string) => Promise<void>,
  room: (owner: Owner) => Promise<boolean> = (owner) => roomForOneMore(db, owner),
) {
  // The pages found carry the same person and the same key, so they count as theirs after their account is gone too.
  const { data: from } = await db.from("documents").select("created_by, member_key").eq("id", documentId).maybeSingle();
  const targets: { id: string; url: string; fresh: boolean }[] = [];
  for (const url of [found.terms, found.privacy]) {
    if (!url) continue;
    const held = await findByAddress(db, url, documentId);
    if (held) {
      targets.push({ id: held.id, url, fresh: false });
      continue;
    }
    if (targets.some((t) => t.fresh) && !(await room({ created_by: from?.created_by ?? null, member_key: from?.member_key ?? null }))) continue;
    const { data: row } = await db
      .from("documents")
      .insert({ slug: slugFor(new URL(url)), url, company: new URL(url).hostname.replace(/^www\./, ""), created_by: from?.created_by ?? null, member_key: from?.member_key ?? null, status: "queued" })
      .select("id")
      .single();
    if (row) targets.push({ id: row.id, url, fresh: true });
  }
  if (targets.length === 0) return false;
  await db.from("documents").update({ status: "failed", error: null, same_as: targets[0].id }).eq("id", documentId);
  await Promise.all(targets.filter((t) => t.fresh).map((t) => read(t.id, t.url)));
  return true;
}
