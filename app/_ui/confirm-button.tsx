"use client";

import { useFormStatus } from "react-dom";

// A button that says what pressing it will do, and sends its form only if the person agrees.
export function ConfirmButton({ label, busy, question, className = "link" }: { label: string; busy: string; question: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
    >
      {pending ? busy : label}
    </button>
  );
}
