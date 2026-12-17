"use client";

import { useState } from "react";
import { SHARE } from "@/lib/copy";

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link"
      aria-live="polite"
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
      {copied ? SHARE.copied : SHARE.copy}
    </button>
  );
}
