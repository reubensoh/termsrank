// The one switch for new readings. Anything but the exact word "true" keeps them off.
// Checked before any row is written, and again inside runReading as a second guard.
export function readingsOn(env: Record<string, string | undefined> = process.env) {
  return env.READINGS_ENABLED === "true";
}

// The line a visitor sees while readings are off. Existing words, unchanged.
export const READINGS_OFF = "New readings are switched off right now.";
