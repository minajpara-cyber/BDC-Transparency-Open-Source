// Maturity buckets as data/maturity.ts carries them (scripts/54_export_maturity.py):
// "<=YYYY" holds everything due in or before YYYY (already past due at the
// as-of date), "YYYY" a single calendar year, and "YYYY+" that year and later.
// The years are read from each label rather than written in here, so the
// buckets can move with the data's as-of date without a site change.

export type MaturityBucket =
  | { kind: "through"; year: number } // "<=2025"
  | { kind: "year"; year: number }    // "2027"
  | { kind: "from"; year: number };   // "2033+"

export function parseMaturityBucket(b: string): MaturityBucket | null {
  let m = /^<=(\d{4})$/.exec(b);
  if (m) return { kind: "through", year: Number(m[1]) };
  m = /^(\d{4})\+$/.exec(b);
  if (m) return { kind: "from", year: Number(m[1]) };
  m = /^(\d{4})$/.exec(b);
  if (m) return { kind: "year", year: Number(m[1]) };
  return null;
}

const yy = (y: number) => `’${String(y).slice(2)}`;

/** Axis and column label: "≤25", "’27", "’33+". */
export function bucketShortLabel(b: string): string {
  const p = parseMaturityBucket(b);
  if (!p) return b;
  if (p.kind === "through") return `≤${String(p.year).slice(2)}`;
  return p.kind === "from" ? `${yy(p.year)}+` : yy(p.year);
}

/** Tooltip label: "Due in 2025 or earlier", "Matures 2027", "2033 and later". */
export function bucketLongLabel(b: string): string {
  const p = parseMaturityBucket(b);
  if (!p) return b;
  if (p.kind === "through") return `Due in ${p.year} or earlier`;
  return p.kind === "from" ? `${p.year} and later` : `Matures ${p.year}`;
}

/** The bucket's column in maturityComparison, as the export names it: "<=2025" -> "pct_le2025", "2033+" -> "pct_2033plus". */
export function bucketPctKey(b: string): string {
  return `pct_${b.replace("<=", "le").replace("+", "plus")}`;
}
