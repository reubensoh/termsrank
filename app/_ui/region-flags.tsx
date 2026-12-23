import type { Flag } from "@/lib/region-address";

// Who a document is meant for, at a glance: each place's flag and short code, such as "🇸🇬 SG" (the PO, 23 Dec 2026,
// as the earlier site showed "🇺🇸 US"). The only colour on the page besides the highlighter, by the PO's choice. The
// words beside it already say the place, so screen readers skip it. A device without flag pictures shows the letters.
// Where no words say the place, as on a leaderboard row (the PO, 24 Dec 2026), spoken gives each place's name to
// screen readers instead of the flag.
export function RegionFlags({ flags, spoken = false }: { flags: Flag[]; spoken?: boolean }) {
  if (!flags.length) return null;
  return (
    <span className="flags" aria-hidden={spoken ? undefined : true}>
      {flags.map((f) => (
        <span key={f.code} title={f.name}>
          <span aria-hidden="true">
            <span className="flag">{f.flag}</span> {f.code}
          </span>
          {spoken && <span className="sr">{f.name}</span>}
        </span>
      ))}
    </span>
  );
}
