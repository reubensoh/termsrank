// A document being read again, or having its facts found, carries the time that work started. Its row says so, no
// second start is allowed, and batches skip it. A mark older than BUSY_MINUTES is a run that died, and counts for nothing.
export const BUSY_MINUTES = 15;

export const busyNow = (d: { reading_started_at?: string | null }, now = Date.now()) =>
  !!d.reading_started_at && now - Date.parse(d.reading_started_at) < BUSY_MINUTES * 60_000;
