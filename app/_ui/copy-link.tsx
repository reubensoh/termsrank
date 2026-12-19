"use client";

import { useState } from "react";
import { SHARE } from "@/lib/copy";
import { LinkIcon } from "./share-icons";

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={SHARE.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // The browser said no. The address bar still has the link.
        }
      }}
    >
      <LinkIcon />
      <span className="sr">{SHARE.copy}</span>
      <span aria-live="polite">{copied && SHARE.copied}</span>
    </button>
  );
}
