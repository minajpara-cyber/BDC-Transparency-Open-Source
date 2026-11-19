// Dates in the data ("2026-06-30") are calendar days, not instants.
// new Date("2026-06-30") is midnight UTC, which a browser in a US time zone
// shows as Jun 29. These helpers read the day from the string itself, or
// count in UTC, so no time zone can move it.

const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** [year, month 1-12, day] of a date that starts "YYYY-MM-DD", or null. */
function dayParts(d: string | null | undefined): [number, number, number] | null {
  const m = d ? /^(\d{4})-(\d{2})-(\d{2})/.exec(d) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** "2026-03-15" -> "March 15, 2026"; "—" when the date is missing or unreadable. */
export function fmtLongDay(d: string | null | undefined): string {
  const p = dayParts(d);
  return p ? `${MONTHS_LONG[p[1] - 1]} ${p[2]}, ${p[0]}` : "—";
}

/** The "YYYY-MM-DD" day n days after d (before it when n < 0). */
export function addDays(d: string, n: number): string {
  const p = dayParts(d);
  if (!p) return d;
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}
