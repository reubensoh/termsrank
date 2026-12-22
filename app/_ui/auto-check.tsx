"use client";

// A tick that saves the moment it changes. Without scripts, the Save button beside it does the same.
export function AutoCheck({ name, label, checked, save }: { name: string; label: string; checked: boolean; save: string }) {
  return (
    <>
      <label className="check">
        <input type="checkbox" name={name} defaultChecked={checked} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
        <span>{label}</span>
      </label>
      <noscript>
        <button className="btn">{save}</button>
      </noscript>
    </>
  );
}
