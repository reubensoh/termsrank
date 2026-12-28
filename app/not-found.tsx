import Link from "next/link";
import { NOT_FOUND } from "@/lib/copy";

// Our own 404, in our words, with a way back (the site walkthrough, 28 Dec 2026).
export default function NotFound() {
  return (
    <section className="hero">
      {NOT_FOUND.line.map((l, i) => (i === 0 ? <h1 key={l}>{l}</h1> : <p key={l}>{l}</p>))}
      <p>
        <Link href="/">{NOT_FOUND.back}</Link>
      </p>
    </section>
  );
}
