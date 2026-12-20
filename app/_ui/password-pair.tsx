"use client";

import { useState } from "react";

// A new password typed twice. Says at once when the two differ, and the form will not send until they match.
// The server checks again: this only saves a wasted press.
export function PasswordPair({ min, labels }: { min: number; labels: { password: string; again: string; match: string } }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const differ = again.length > 0 && again !== password;
  return (
    <>
      <label htmlFor="password">{labels.password}</label>
      <input id="password" name="password" type="password" required minLength={min} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <label htmlFor="again">{labels.again}</label>
      <input
        id="again"
        name="again"
        type="password"
        required
        minLength={min}
        autoComplete="new-password"
        value={again}
        aria-invalid={differ}
        aria-describedby={differ ? "again-problem" : undefined}
        ref={(el) => el?.setCustomValidity(differ ? labels.match : "")}
        onChange={(e) => setAgain(e.target.value)}
      />
      {differ && (
        <p id="again-problem" className="problem" role="alert">
          {labels.match}
        </p>
      )}
    </>
  );
}
