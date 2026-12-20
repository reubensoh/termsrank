"use client";

import { useFormStatus } from "react-dom";

// A button that shows it was pressed, and cannot be pressed again while its form is sending.
export function PendingButton({ label, busy, className = "btn" }: { label: string; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {pending ? busy : label}
    </button>
  );
}
