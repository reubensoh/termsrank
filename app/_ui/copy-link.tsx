"use client";

import { useState } from "react";
import { SHARE } from "@/lib/copy";
import { LinkIcon } from "./share-icons";

// onCopied runs once the link is really on the clipboard: a refused copy is no share.
export function CopyLink({ url, onCopied }: { url: string; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={SHARE.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          onCopied?.();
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
