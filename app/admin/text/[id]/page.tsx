import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isPasteHow, PASTE_HOW } from "@/lib/copy";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };

// Admins only: the text we hold for one document, as it was read. For pasted text, compare it with the page before
// publishing. Never shown to anyone else.
export default async function Page({ params }: PageProps<"/admin/text/[id]">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { id } = await params;
  const db = serverClient();
  const { data: doc } = await db.from("documents").select("id, slug, company, url, paste_count, paste_how").eq("id", id).maybeSingle();
  if (!doc) notFound();
  const { data: text } = await db.from("document_texts").select("body").eq("document_id", doc.id).maybeSingle();
  return (
    <div className="wide">
      <p className="back">
        <Link href="/admin">← Admin</Link>
      </p>
      <header className="doc-head">
        <div className="co">
          {doc.paste_count > 0 || doc.paste_how ? "Pasted text" : "Text we read"}
          {isPasteHow(doc.paste_how) && ` · ${PASTE_HOW.ways[doc.paste_how]}`}
        </div>
        <h1>{doc.company}</h1>
      </header>
      <p>
        From <a href={doc.url} target="_blank" rel="noopener noreferrer">{doc.url}</a>. Open the page and check this is the same text.
      </p>
      <p>
        <Link href={`/d/${doc.slug}`}>Open the reading</Link>
      </p>
      {text?.body ? <pre className="held-text">{text.body as string}</pre> : <p className="problem">We hold no text for this one.</p>}
    </div>
  );
}
