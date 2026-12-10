"use client";

import { useFormStatus } from "react-dom";

// Shows that the form is working after a press.
export function CheckButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? "Checking…" : "Check"}</button>;
}
