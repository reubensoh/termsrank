"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

// A masthead link that marks the page you are on, for sight (a 2px ink underline) and for screen readers.
export function NavLink({ href, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const here = usePathname() === href;
  return <Link href={href} aria-current={here ? "page" : undefined} {...rest} />;
}
