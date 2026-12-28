"use client";

import { SHARE } from "@/lib/copy";
import { shareCounted } from "@/app/share-action";
import { CopyLink } from "./copy-link";
import { LinkedInIcon, XIcon } from "./share-icons";

// The share buttons under a reading. The links are the plain page address, with no tag of ours and no script from
// either network. A press is counted for Trending (the PO, 28 Dec 2026): the page and the day, nothing else.
export function ShareRow({ slug, url, linkedin, x }: { slug: string; url: string; linkedin: string; x: string }) {
  const counted = () => void shareCounted(slug).catch(() => {});
  return (
    <p className="share">
      <CopyLink url={url} onCopied={counted} />
      <a href={linkedin} target="_blank" rel="noopener" aria-label={SHARE.linkedin} title={SHARE.linkedin} onClick={counted}>
        <LinkedInIcon />
      </a>
      <a href={x} target="_blank" rel="noopener" aria-label={SHARE.x} title={SHARE.x} onClick={counted}>
        <XIcon />
      </a>
    </p>
  );
}
