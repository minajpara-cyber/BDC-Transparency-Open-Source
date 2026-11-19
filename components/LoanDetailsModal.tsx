"use client";

// Loan list behind a heatmap cell, in a Radix dialog: focus moves into it and
// stays there, Escape or a click outside closes it, the page behind does not
// scroll, and focus returns to the cell that opened it.
import type { RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as stressed from "@/data/stressed_positions";
import type { StressedPosition } from "@/data/stressed_positions";

const { stressedPositions } = stressed;

// Full count and cost of every flag per cell (absent on an export older than
// 2026-10-01, when the extract was a top-30 across all flags).
type CountRow = { ticker: string; period_end: string } & Record<string, number | string>;
const stressedCounts: CountRow[] =
  ((stressed as unknown as { stressedCounts?: CountRow[] }).stressedCounts) ?? [];

/** "M" for the cell: how many rows the cell counts for this flag, and their cost. */
function cellTotal(ticker: string, period: string, flagKey: string): { n: number; cost: number } | null {
  const c = stressedCounts.find((r) => r.ticker === ticker && r.period_end === period);
  if (!c) return null;
  const key = flagKey.replace(/^f_/, "");
  const n = c[`n_${key}`], cost = c[`cost_${key}_m`];
  return typeof n === "number" && typeof cost === "number" ? { n, cost } : null;
}

type FlagKey = "f_na" | "f_below_95" | "f_below_90" | "f_below_80" | "f_pik";

// scripts/50 fetch_stressed_positions top_k: the largest rows kept per flag.
const LISTED_PER_FLAG = 12;

interface Props {
  open: boolean;
  onClose: () => void;
  ticker: string | null;
  period_end: string | null;
  flagKey: FlagKey;
  metricLabel: string;
  // Element to focus when the dialog closes (the cell that opened it).
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const COLS: { key: keyof StressedPosition | "_calc_mark"; label: string; align?: "left" | "right" }[] = [
  { key: "company", label: "Borrower", align: "left" },
  { key: "investment_type", label: "Type", align: "left" },
  { key: "industry", label: "Industry", align: "left" },
  { key: "cost_m", label: "Cost ($M)", align: "right" },
  { key: "fv_m", label: "FV ($M)", align: "right" },
  { key: "mark_at_par", label: "Mark (¢ of par)", align: "right" },
  { key: "coupon", label: "Coupon", align: "left" },
  { key: "maturity_date", label: "Maturity", align: "left" },
];

export default function LoanDetailsModal({
  open, onClose, ticker, period_end, flagKey, metricLabel, returnFocusRef,
}: Props) {
  return (
    <Dialog.Root open={open && !!ticker && !!period_end} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.7)" }}
        >
          <Dialog.Content
            className="rounded-xl border w-full flex flex-col outline-none"
            style={{ background: "#111118", borderColor: "#1e1e2e", maxWidth: 1100, maxHeight: "85vh" }}
            onCloseAutoFocus={(e) => {
              const el = returnFocusRef?.current;
              if (el?.isConnected) {
                e.preventDefault();
                el.focus();
              }
            }}
          >
            {ticker && period_end && (
              <LoanDetailsBody ticker={ticker} period_end={period_end} flagKey={flagKey} metricLabel={metricLabel} />
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function LoanDetailsBody({
  ticker, period_end, flagKey, metricLabel,
}: { ticker: string; period_end: string; flagKey: FlagKey; metricLabel: string }) {
  const flagged = stressedPositions
    .filter((p) => p.ticker === ticker && p.period_end === period_end && p[flagKey] === 1)
    .sort((a, b) => b.cost_m - a.cost_m);

  const total = cellTotal(ticker, period_end, flagKey);
  const complete = total != null && flagged.length >= total.n;
  // The extract keeps the largest LISTED_PER_FLAG rows of each flag (every
  // non-accrual row), plus rows kept for another flag. Those extra rows are
  // not this flag's next-largest, so a partial list shows exactly the
  // largest LISTED_PER_FLAG: "Largest 12 of 72" then means what it says.
  const rows = complete || total == null ? flagged : flagged.slice(0, LISTED_PER_FLAG);
  const listedCost = rows.reduce((sum, r) => sum + r.cost_m, 0);
  const summary = rows.length === 0
    ? (total && total.n > 0
      ? `${total.n} flagged position${total.n === 1 ? "" : "s"} ($${total.cost.toFixed(1)}M at cost) — not in the extract.`
      : flagKey === "f_na"
        ? "No position-level non-accrual flags for this quarter (the rate shown may be the BDC's own disclosed figure)."
        : "No flagged positions for this cell.")
    : complete
      ? `All ${rows.length} flagged position${rows.length === 1 ? "" : "s"}, $${listedCost.toFixed(1)}M at cost.`
      : total
        ? `Largest ${rows.length} of ${total.n} flagged positions by cost: $${listedCost.toFixed(1)}M of $${total.cost.toFixed(1)}M.`
        : `Largest ${rows.length} flagged position${rows.length === 1 ? "" : "s"} by cost.`;

  const fmtNum = (n: number | null | undefined, d = 1) =>
    n === null || n === undefined ? "—" : n.toFixed(d);
  const fmtMark = (m: number | null) =>
    m === null ? "—" : `${(m * 100).toFixed(1)}¢`;

  return (
    <>
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{ borderColor: "#1e1e2e" }}
        >
          <div>
            <Dialog.Title className="font-semibold text-white text-sm">
              {ticker} · {period_end} — {metricLabel}
            </Dialog.Title>
            <Dialog.Description className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
              {summary}{" "}Click outside or press Esc to close.
            </Dialog.Description>
          </div>
          <Dialog.Close
            className="p-1 rounded hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-300"
            style={{ color: "#8b8ba8" }}
            aria-label="Close"
          >
            <X size={18} aria-hidden />
          </Dialog.Close>
        </div>
        <div className="overflow-auto" style={{ flex: 1 }}>
          <table className="w-full text-xs">
            <thead
              style={{
                background: "#0f0f16",
                position: "sticky",
                top: 0,
                zIndex: 1,
              }}
            >
              <tr>
                {COLS.map((c) => (
                  <th
                    key={c.key as string}
                    className="px-3 py-2 font-semibold whitespace-nowrap"
                    style={{
                      color: "#8b8ba8",
                      textAlign: c.align ?? "left",
                      borderBottom: "1px solid #1e1e2e",
                    }}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={`${r.company}-${r.investment_type}-${i}`}
                  style={{
                    background: i % 2 === 0 ? "#111118" : "#0f0f16",
                    borderBottom: "1px solid #1a1a28",
                  }}
                >
                  <td className="px-3 py-2" style={{ color: "#d1d5db", maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {r.company}
                  </td>
                  <td className="px-3 py-2" style={{ color: "#9ca3af" }}>
                    {r.investment_type ?? "—"}
                    {(r as StressedPosition & { instrument?: string }).instrument === "equity" && (
                      <span className="ml-1 text-[10px]" style={{ color: "var(--ink-4)" }}>(equity)</span>
                    )}
                  </td>
                  <td className="px-3 py-2" style={{ color: "#9ca3af" }}>
                    {r.industry ?? "—"}
                  </td>
                  <td className="px-3 py-2 font-mono text-right" style={{ color: "#fafafa" }}>
                    {fmtNum(r.cost_m)}
                  </td>
                  <td className="px-3 py-2 font-mono text-right" style={{ color: "#fafafa" }}>
                    {fmtNum(r.fv_m)}
                  </td>
                  <td
                    className="px-3 py-2 font-mono text-right"
                    style={{
                      color:
                        r.mark_at_par === null
                          ? "var(--ink-4)"
                          : r.mark_at_par < 0.8
                          ? "#fca5a5"
                          : r.mark_at_par < 0.9
                          ? "#fdba74"
                          : r.mark_at_par < 0.95
                          ? "#fde68a"
                          : "#86efac",
                    }}
                  >
                    {fmtMark(r.mark_at_par)}
                  </td>
                  <td className="px-3 py-2" style={{ color: "#9ca3af", whiteSpace: "nowrap" }}>
                    {r.coupon ?? "—"}
                  </td>
                  <td className="px-3 py-2 font-mono" style={{ color: "#9ca3af", whiteSpace: "nowrap" }}>
                    {r.maturity_date ?? "—"}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={COLS.length} className="px-3 py-8 text-center" style={{ color: "var(--ink-4)" }}>
                    No flagged positions listed for this cell.
                    <br />
                    <span className="text-[10px]">
                      Either nothing was flagged at this quarter, the loan-by-loan status
                      was not readable (the BDC&apos;s own disclosed rate is shown instead),
                      or the cell is older than the position-level extract.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
    </>
  );
}
