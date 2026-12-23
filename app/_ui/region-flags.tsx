import type { Flag } from "@/lib/region-address";

// Who a document is meant for, at a glance: each place's flag and short code, such as "🇸🇬 SG" (the PO, 23 Dec 2026,
// as the earlier site showed "🇺🇸 US"). The only colour on the page besides the highlighter, by the PO's choice. The
// words beside it already say the place, so screen readers skip it. A device without flag pictures shows the letters.
export function RegionFlags({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null;
  return (
    <span className="flags" aria-hidden="true">
      {flags.map((f) => (
        <span key={f.code} title={f.name}>
          <span className="flag">{f.flag}</span> {f.code}
        </span>
      ))}
    </span>
  );
}
