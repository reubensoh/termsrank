// Grace's TermsRank mark (11 Dec 2026): a pink rounded square with three bars.
// Drawn from her logo file. Decorative: the word beside it carries the name.
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      <rect width="30" height="30" rx="4.7" ry="4.7" fill="#efc6da" />
      <rect x="6.22" y="7.14" width="4.16" height="4.48" />
      <rect x="19.62" y="7.14" width="4.16" height="6.56" />
      <rect x="12.89" y="7.14" width="4.16" height="15.73" />
    </svg>
  );
}
