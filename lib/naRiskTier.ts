// The one rule behind a BDC's "risk tier" badge: a band of its non-accrual
// rate at cost. /bdcs (the list) and /bdcs/[slug] (the BDC's own page) both
// call it with the same input, enrichBDC's nonAccrualRate, so a BDC cannot
// read "High" on one page and "Medium" on the other. Plain functions (no
// "use client"), so server and client components can share them.

export type NaRiskTier = "Critical" | "High" | "Medium" | "Low" | "Unknown";

/** Lower bound of each tier, in % of cost on non-accrual. */
export const NA_RISK_THRESHOLDS = { Critical: 4, High: 2, Medium: 1 } as const;

/** The basis in one line, for captions and tooltips. */
export const NA_RISK_BASIS =
  "Risk tier is the non-accrual rate at cost: Low under 1%, Medium 1–2%, High 2–4%, Critical 4% or more";

/** Tier of a non-accrual rate (% of cost); null or undefined stays "Unknown", never "Low". */
export function naRiskTier(rate: number | null | undefined): NaRiskTier {
  if (rate == null || !Number.isFinite(rate)) return "Unknown";
  if (rate >= NA_RISK_THRESHOLDS.Critical) return "Critical";
  if (rate >= NA_RISK_THRESHOLDS.High) return "High";
  if (rate >= NA_RISK_THRESHOLDS.Medium) return "Medium";
  return "Low";
}

/** Text colour for a rate shown beside its tier (the same hues as AlertBadge). */
export const NA_RISK_COLOR: Record<NaRiskTier, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#eab308",
  Low: "#22c55e",
  Unknown: "#8b8ba8",
};

/** StatCard tone for each tier. */
export const NA_RISK_TONE = {
  Critical: "critical",
  High: "elevated",
  Medium: "watch",
  Low: "ok",
  Unknown: undefined,
} as const satisfies Record<NaRiskTier, "critical" | "elevated" | "watch" | "ok" | undefined>;
