"use client";

import { useFormStatus } from "react-dom";

// A button that shows it was pressed, and cannot be pressed again while its form is sending.
// A name and value say which of two buttons in one form was pressed.
export function PendingButton({ label, busy, className = "btn", name, value }: { label: string; busy: string; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending} name={name} value={value}>
      {pending ? busy : label}
    </button>
  );
}
