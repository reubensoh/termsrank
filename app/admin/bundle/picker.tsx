"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ADMIN_BUNDLE } from "@/lib/copy";

export type PickRow = { id: string; name: string; withNames: string; result: string };

// The add-ons to choose from, one row each, with a count and the names chosen beside the button. The button says how
// many it will read and asks again, naming them, before any paid reading starts.
export function BundlePicker({ rows, max, action }: { rows: PickRow[]; max: number; action: (form: FormData) => Promise<void> }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const names = rows.filter((r) => chosen.includes(r.id)).map((r) => r.name);
  const flip = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return (
    <form action={action} className="bundle-pick">
      <table>
        <thead>
          <tr>
            {ADMIN_BUNDLE.head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} aria-selected={chosen.includes(r.id)} onClick={(e) => (e.target as HTMLElement).tagName !== "INPUT" && flip(r.id)}>
              <td>
                <input type="checkbox" name="id" value={r.id} id={`pick-${r.id}`} checked={chosen.includes(r.id)} onChange={() => flip(r.id)} />
              </td>
              <td>
                <label htmlFor={`pick-${r.id}`} onClick={(e) => e.stopPropagation()}>
                  {r.name}
                </label>
              </td>
              <td>{r.withNames}</td>
              <td>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bundle-go">
        <p role="status" aria-live="polite">
          {ADMIN_BUNDLE.chosen(names.length, names.join("; "))} {names.length > max ? ADMIN_BUNDLE.tooMany(max) : ""}
        </p>
        <Go n={names.length} max={max} names={names.join("; ")} />
      </div>
    </form>
  );
}

function Go({ n, max, names }: { n: number; max: number; names: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="btn"
      disabled={pending || n === 0 || n > max}
      aria-busy={pending}
      onClick={(e) => {
        if (!window.confirm(ADMIN_BUNDLE.confirm(n, names))) e.preventDefault();
      }}
    >
      {pending ? ADMIN_BUNDLE.busy : ADMIN_BUNDLE.button(n)}
    </button>
  );
}
