"use client";
import { useMemo, useState } from "react";
import CreditNav from "@/components/CreditNav";
import Link from "next/link";
import AlertBadge from "@/components/AlertBadge";
import { recentAlerts } from "@/data/market";
import { enrichedBDCs, naPublicationDisplay } from "@/lib/enrichBDC";
import { enrichedPikPublication, formatPikPublication, pikPublicationLabel } from "@/lib/pikPublication";
import { creditQuality } from "@/data/credit_quality";
import { industryNaPool, naPoolExclusionText } from "@/lib/naCoverage";
import { fmtLongDay } from "@/lib/dates";
import {
  currentNonAccruals,
  nonAccrualFlow,
  crossIssuerDisagreement,
} from "@/data/non_accrual_events";

const fmtPct = (v: number | null | undefined) => v == null ? "—" : `${v.toFixed(2)}%`;

// Software sectors as the filings name them (the schedule of investments' industry text)
const SOFTWARE_INDUSTRY = /software|information technology|it services|internet|saas/i;

// A hand-entered news item may not state a credit status: that comes from filings.
// Nor a dealer's quote for a loan: loan prices on this site are the BDCs' own
// fair-value marks, and the pipeline reads no dealer quotes.
const marketNews = recentAlerts
  .filter((a) => !/non-?\s?accrual/i.test(`${a.title} ${a.description}`))
  .filter((a) => !/bid\/offer|secondary (private credit )?(bid|list)/i.test(`${a.title} ${a.description}`))
  .sort((a, b) => b.date.localeCompare(a.date));
const newsFirst = marketNews[marketNews.length - 1]?.date;
const newsLast = marketNews[0]?.date;

/** The borrower page slug the export resolved for a row, or null (no page). */
function rowSlug(r: object): string | null {
  const slug = (r as { borrower_slug?: string | null }).borrower_slug;
  return typeof slug === "string" && slug ? slug : null;
}
const fmtFV = (v: number | null) => v == null ? "—" : `$${v.toFixed(1)}M`;

type SortKey = "ticker" | "company" | "fv_m" | "cost_m" | "par_m" | "mark_at_par";

const SortBtn = ({ k, label, align = "left", sortKey, sortDir, onSort }: {
  k: SortKey;
  label: string;
  align?: "left" | "right";
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (key: SortKey) => void;
}) => (
  <button
    className={`flex items-center gap-1 text-xs font-semibold uppercase tracking-wider hover:text-white transition-colors ${
      align === "right" ? "justify-end ml-auto" : ""
    }`}
    style={{ color: sortKey === k ? "#a5b4fc" : "#8b8ba8" }}
    onClick={() => onSort(k)}
  >
    {label} {sortKey === k ? (sortDir === "desc" ? "↓" : "↑") : "↕"}
  </button>
);

export default function NonAccrualsPage() {
  const [sortKey, setSortKey] = useState<SortKey>("fv_m");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [tickerFilter, setTickerFilter] = useState<string>("All");

  const handleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(k); setSortDir("desc"); }
  };

  const tickers = useMemo(
    () => Array.from(new Set([...currentNonAccruals, ...nonAccrualFlow].map((r) => r.ticker))).sort(),
    [],
  );

  const filteredCurrent = useMemo(() => {
    let rows = currentNonAccruals;
    if (tickerFilter !== "All") rows = rows.filter((r) => r.ticker === tickerFilter);
    return [...rows].sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[sortKey];
      const bv = (b as unknown as Record<string, unknown>)[sortKey];
      if (typeof av === "number" && typeof bv === "number") return sortDir === "desc" ? bv - av : av - bv;
      return sortDir === "desc"
        ? String(bv ?? "").localeCompare(String(av ?? ""))
        : String(av ?? "").localeCompare(String(bv ?? ""));
    });
  }, [tickerFilter, sortKey, sortDir]);

  const totalFV   = filteredCurrent.reduce((s, r) => s + r.fv_m, 0);
  const totalCost = filteredCurrent.reduce((s, r) => s + r.cost_m, 0);
  const haircut   = totalCost - totalFV;
  const latestPeriod = currentNonAccruals.map((r) => r.period_end).sort().at(-1) ?? "—";

  // Every flow table follows the selected issuer; each row is an aggregate.
  const filteredFlow = nonAccrualFlow.filter((e) => tickerFilter === "All" || e.ticker === tickerFilter);
  const newNAEvents = filteredFlow
    .filter((e) => e.event === "new_na")
    .sort((a, b) => (b.cur_fv_m ?? 0) - (a.cur_fv_m ?? 0));
  const curedEvents = filteredFlow
    .filter((e) => e.event === "cured")
    .sort((a, b) => (b.prv_fv_m ?? 0) - (a.prv_fv_m ?? 0));

  const uncertainGroups = [
    { event: "first_observed_na", title: "First seen already on non-accrual", detail: "On non-accrual now, but the prior filing doesn't tell us when that started." },
    { event: "removed_unknown", title: "Gone from the filing; outcome unknown", detail: "On non-accrual last quarter and missing from this filing. It may have been sold, repaid, written off or renamed; we can't tell which." },
    { event: "unknown_status", title: "Status unclear", detail: "Flags are missing or mixed, or the borrower's loans changed between filings, so we can't say whether it returned to accruing." },
  ].map((group) => ({ ...group, rows: filteredFlow.filter((e) => e.event === group.event) }));
  const industryNA = creditQuality.filter((r) => r.ticker === "industry").sort((a, b) => b.period_end.localeCompare(a.period_end))[0];

  // Software borrowers on non-accrual, from the parsed list (one row per
  // borrower across BDCs; same rows and dollars as the table above).
  const softwareNonAccruals = Array.from(currentNonAccruals
    .filter((r) => SOFTWARE_INDUSTRY.test(r.industry ?? ""))
    .reduce((m, r) => {
      const slug = rowSlug(r);
      const key = slug ?? r.company_norm;
      const g = m.get(key) ?? { key, slug, name: r.company, industry: r.industry ?? "", tickers: [] as string[], fv_m: 0, cost_m: 0 };
      if (!g.tickers.includes(r.ticker)) g.tickers.push(r.ticker);
      g.fv_m += r.fv_m;
      g.cost_m += r.cost_m;
      m.set(key, g);
      return m;
    }, new Map<string, { key: string; slug: string | null; name: string; industry: string; tickers: string[]; fv_m: number; cost_m: number }>())
    .values())
    .sort((a, b) => b.fv_m - a.fv_m);

  // Issuer summary preserves disclosed vs panel-derived basis and unavailable reasons.
  const bdcSummary = enrichedBDCs()
    .filter((b) => b.parsed)
    .sort((a, b) => (b.nonAccrualRate ?? -Infinity) - (a.nonAccrualRate ?? -Infinity));


  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <CreditNav />
      <div className="mb-7">
        <div className="flex items-center gap-2 mb-2">
          <AlertBadge severity="Critical" label />
          <span className="text-xs" style={{ color: "#8b8ba8" }}>Parsed as of {latestPeriod}</span>
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Non-Accruals — Cross-BDC View</h1>
        <p className="text-sm" style={{ color: "#8b8ba8" }}>
          Every loan flagged non-accrual in each BDC&apos;s latest Schedule of Investments, what changed since
          the prior quarter, and where lenders disagree. Changes are grouped by BDC, borrower and loan type, so
          one row can cover several loans. A BDC whose loan-by-loan status can&apos;t be decoded for a quarter
          appears in the BDC table with its own disclosed rate but not in that quarter&apos;s loan lists.
        </p>
      </div>

      {/* Summary stats — built from parsed data */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <div className="rounded-xl border p-4" style={{ background: "#180505", borderColor: "#7f1d1d" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>NA Positions</div>
          <div className="text-2xl font-bold" style={{ color: "#ef4444" }}>{filteredCurrent.length}</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>
            {tickerFilter === "All" ? `across ${new Set(filteredCurrent.map((r) => r.ticker)).size} BDCs` : tickerFilter}
          </div>
        </div>
        <div className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Total NA Fair Value</div>
          <div className="text-2xl font-bold text-white">${(totalFV / 1000).toFixed(2)}B</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>${(totalCost / 1000).toFixed(2)}B at cost</div>
        </div>
        <div className="rounded-xl border p-4" style={{ background: "#1a0e05", borderColor: "#7c2d12" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Implied Haircut</div>
          <div className="text-2xl font-bold" style={{ color: "#f97316" }}>
            -${(haircut / 1000).toFixed(2)}B
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>
            -{totalCost > 0 ? (100 * haircut / totalCost).toFixed(1) : "0"}% of cost
          </div>
        </div>
        <div className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>QoQ Flow</div>
          <div className="text-2xl font-bold text-white">
            +{newNAEvents.length} / -{curedEvents.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>new non-accruals / back to accruing</div>
        </div>
      </div>

      <p className="text-xs mb-5" style={{ color: "#8b8ba8" }}>
        Changes compare this quarter&apos;s filing with the last one; a loan that simply disappears is not counted
        as cured. &ldquo;—&rdquo; means unknown; 0.00% means a confirmed zero.
        {industryNA && <> The industry non-accrual rate covers {industryNA.na_covered_bdcs} BDCs (${industryNA.na_eligible_cost_b.toFixed(1)}B of cost, as of {industryNA.period_end}); {naPoolExclusionText(industryNaPool(creditQuality))}.</>}
      </p>

      {/* Ticker filter */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(["All", ...tickers] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTickerFilter(t)}
            className="px-3 py-1.5 rounded-md text-xs font-mono font-bold border transition-all"
            style={{
              background: tickerFilter === t ? "rgba(99,102,241,0.15)" : "#111118",
              borderColor: tickerFilter === t ? "#6366f1" : "#2d2d45",
              color: tickerFilter === t ? "#a5b4fc" : "#9ca3af",
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Current non-accrual positions */}
      <div className="rounded-xl border overflow-hidden mb-6" style={{ background: "#111118", borderColor: "#7f1d1d" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#7f1d1d", background: "#1a0505" }}>
          <h2 className="font-semibold" style={{ color: "#ef4444" }}>
            Currently Non-Accrual ({filteredCurrent.length}{" "}positions)
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            One row per position. Click ticker to drill into the BDC; click borrower to open its
            cross-BDC mark-history page.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                <th className="px-4 py-3 text-left"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="ticker" label="BDC" /></th>
                <th className="px-4 py-3 text-left"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="company" label="Borrower" /></th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: "#8b8ba8" }}>Industry</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: "#8b8ba8" }}>Type</th>
                <th className="px-4 py-3 text-right"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="fv_m" label="FV ($M)" align="right" /></th>
                <th className="px-4 py-3 text-right"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="cost_m" label="Cost ($M)" align="right" /></th>
                <th className="px-4 py-3 text-right"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="par_m" label="Par ($M)" align="right" /></th>
                <th className="px-4 py-3 text-right"><SortBtn sortKey={sortKey} sortDir={sortDir} onSort={handleSort} k="mark_at_par" label="Mark" align="right" /></th>
              </tr>
            </thead>
            <tbody>
              {filteredCurrent.map((r, i) => {
                const markPct = r.mark_at_par != null ? r.mark_at_par * 100 : null;
                const markColor =
                  markPct == null ? "#9ca3af"
                  : markPct >= 90 ? "#eab308"
                  : markPct >= 70 ? "#f97316"
                  : "#ef4444";
                const borrowerSlug = rowSlug(r);
                return (
                  <tr key={`${r.ticker}-${i}`} className="border-t" style={{ borderColor: "#1a1a28", background: i % 2 === 0 ? "#111118" : "#0f0f16" }}>
                    <td className="px-4 py-3">
                      <Link href={`/bdcs/${r.ticker.toLowerCase()}`} prefetch={false}>
                        <span className="px-2 py-0.5 rounded text-xs font-mono font-bold" style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.2)" }}>
                          {r.ticker}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {borrowerSlug ? (
                        <Link href={`/borrowers/${borrowerSlug}`} prefetch={false} className="text-sm font-medium text-white hover:text-red-400 transition-colors">
                          {r.company}
                        </Link>
                      ) : (
                        <span className="text-sm font-medium text-white">{r.company}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: "#9ca3af" }}>{r.industry ?? "—"}</td>
                    <td className="px-4 py-3 text-xs" style={{ color: "#9ca3af" }}>{r.investment_type ?? "—"}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium" style={{ color: "#ef4444" }}>${r.fv_m.toFixed(1)}</td>
                    <td className="px-4 py-3 text-right text-sm" style={{ color: "#9ca3af" }}>${r.cost_m.toFixed(1)}</td>
                    <td className="px-4 py-3 text-right text-sm" style={{ color: "#9ca3af" }}>{r.par_m > 0 ? `$${r.par_m.toFixed(1)}` : "—"}</td>
                    <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: markColor }}>
                      {markPct != null ? `${markPct.toFixed(1)}¢` : "—"}
                    </td>
                  </tr>
                );
              })}
              {filteredCurrent.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-6 text-sm text-center" style={{ color: "#8b8ba8" }}>No non-accruals matching the current filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QoQ flow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* New NA */}
        <div className="rounded-xl border overflow-hidden" style={{ background: "#111118", borderColor: "#7f1d1d" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "#7f1d1d", background: "#1a0505" }}>
            <h2 className="font-semibold" style={{ color: "#ef4444" }}>
              New Non-Accruals This Quarter ({newNAEvents.length})
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
              Accruing last quarter and on non-accrual now — every loan in the group changed. Sorted by current fair value.
            </p>
          </div>
          <div className="divide-y" style={{ borderColor: "#1a1a28" }}>
            {newNAEvents.slice(0, 25).map((e) => (
              <div key={e.event_id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Link href={`/bdcs/${e.ticker.toLowerCase()}`}>
                    <span className="px-2 py-0.5 rounded text-xs font-mono font-bold" style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.2)" }}>
                      {e.ticker}
                    </span>
                  </Link>
                  <div className="min-w-0">
                    <div className="text-sm text-white truncate">{e.company}</div>
                    <div className="text-xs" style={{ color: "#8b8ba8" }}>
                      {e.investment_type ?? "—"} {e.maturity_date ? `· Due ${e.maturity_date}` : ""}
                    </div>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-semibold" style={{ color: "#ef4444" }}>
                    {fmtFV(e.cur_fv_m)}
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-4)" }}>FV</div>
                </div>
              </div>
            ))}
            {newNAEvents.length === 0 && (
              <div className="px-5 py-6 text-sm text-center" style={{ color: "#8b8ba8" }}>No new non-accruals this quarter.</div>
            )}
          </div>
        </div>

        {/* Cured */}
        <div className="rounded-xl border overflow-hidden" style={{ background: "#111118", borderColor: "#14532d" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "#14532d", background: "#05140a" }}>
            <h2 className="font-semibold" style={{ color: "#22c55e" }}>
              Back to Accruing ({curedEvents.length})
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
              On non-accrual last quarter and accruing now, with the same loans in both filings. Sorted by prior-quarter fair value.
            </p>
          </div>
          <div className="divide-y" style={{ borderColor: "#1a1a28" }}>
            {curedEvents.slice(0, 25).map((e) => (
              <div key={e.event_id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Link href={`/bdcs/${e.ticker.toLowerCase()}`}>
                    <span className="px-2 py-0.5 rounded text-xs font-mono font-bold" style={{ background: "rgba(34,197,94,0.12)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.2)" }}>
                      {e.ticker}
                    </span>
                  </Link>
                  <div className="min-w-0">
                    <div className="text-sm text-white truncate">{e.company}</div>
                    <div className="text-xs" style={{ color: "#8b8ba8" }}>
                      {e.investment_type ?? "—"} {e.maturity_date ? `· Due ${e.maturity_date}` : ""}
                    </div>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-semibold" style={{ color: "#22c55e" }}>
                    {fmtFV(e.prv_fv_m)}
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-4)" }}>was FV</div>
                </div>
              </div>
            ))}
            {curedEvents.length === 0 && (
              <div className="px-5 py-6 text-sm text-center" style={{ color: "#8b8ba8" }}>No loans clearly returned to accruing this quarter.</div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {uncertainGroups.map((group) => (
          <details key={group.event} className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#2d2d45" }}>
            <summary className="text-sm font-semibold text-white cursor-pointer">{group.title} ({group.rows.length})</summary>
            <p className="text-xs mt-2 mb-3" style={{ color: "#8b8ba8" }}>{group.detail}</p>
            {group.rows.map((e) => (
              <div key={e.event_id} className="border-t py-2 text-xs" style={{ borderColor: "#2d2d45" }}>
                <Link href={`/bdcs/${e.ticker.toLowerCase()}`} className="font-mono text-indigo-300">{e.ticker}</Link>
                <span className="text-gray-200"> · {e.company}</span>
                <div className="text-ink-4">{e.investment_type ?? "Type unavailable"} · {e.prior_period_end} → {e.period_end}</div>
                <div className="text-gray-400">Prior FV {fmtFV(e.prv_fv_m)} · current FV {fmtFV(e.cur_fv_m)}</div>
              </div>
            ))}
            {group.rows.length === 0 && <p className="text-xs text-ink-4">No observations in this category.</p>}
          </details>
        ))}
      </div>

      {/* Cross-issuer disagreement */}
      <div className="rounded-xl border overflow-hidden mb-6" style={{ background: "#111118", borderColor: "#7c2d12" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#7c2d12", background: "#1a0e05" }}>
          <h2 className="font-semibold" style={{ color: "#f97316" }}>
            Cross-Issuer Disagreement ({crossIssuerDisagreement.length})
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Borrowers held by 2+ covered BDCs where at least one BDC has a loan to the borrower on non-accrual
            while another clearly still accrues its loans (lenders whose status we can&apos;t read are left out). Only loans count: a
            preferred share that stopped accruing is noted but does not create a disagreement. Each chip shows the BDC&apos;s loans at
            fair value and their mark — fair value ÷ par in cents per dollar of par, never including equity; at the twelve BDCs whose
            schedules net the undrawn discount into a facility&apos;s fair value, a loan with an undrawn commitment is priced on its whole
            commitment. &quot;—&quot; means the loans have no usable par (among the reasons: the par is the whole commitment of a partly
            drawn facility, a revolver or delayed draw would price 5¢ or more below the borrower&apos;s other loans, or a loan&apos;s
            undrawn commitment could not be tied to it), or only part of them has one. Names are normalized via the alias dictionary of bdctransparency.io (an external site, separate from this one) so divergent legal-entity
            strings roll up to a single operating company.
          </p>
        </div>
        <div className="divide-y" style={{ borderColor: "#1a1a28" }}>
          {crossIssuerDisagreement.map((d) => (
            <div key={d.company_norm} className="px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                <div>
                  {rowSlug(d) ? (
                    <Link href={`/borrowers/${rowSlug(d)}`} prefetch={false} className="text-sm font-semibold text-white hover:text-orange-400 transition-colors">
                      {d.display_name}
                    </Link>
                  ) : (
                    <span className="text-sm font-semibold text-white">{d.display_name}</span>
                  )}
                  <div className="text-xs" style={{ color: "#8b8ba8" }}>
                    {d.n_holders_na} of {d.n_holders} BDCs flag this name non-accrual · {d.period_end}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold" style={{ color: "#f97316" }}>
                    ${d.total_fv_na_m.toFixed(1)}M of loans flagged
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-4)" }}>of ${d.total_fv_m.toFixed(1)}M of loans held</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-1">
                {d.holders.map((h) => (
                  <Link key={h.ticker} href={`/bdcs/${h.ticker.toLowerCase()}`} prefetch={false}>
                    <span
                      className="inline-flex items-center gap-2 px-2 py-1 rounded text-xs font-mono border"
                      style={{
                        background: h.is_non_accrual ? "rgba(239,68,68,0.10)" : "rgba(34,197,94,0.08)",
                        borderColor: h.is_non_accrual ? "rgba(239,68,68,0.30)" : "rgba(34,197,94,0.30)",
                        color: h.is_non_accrual ? "#ef4444" : "#22c55e",
                      }}
                    >
                      <span className="font-bold">{h.ticker}</span>
                      <span style={{ color: "#d1d5db" }}>${h.debt_fv_m.toFixed(1)}M</span>
                      <span style={{ color: "#8b8ba8" }}
                            title={h.mark_at_par != null ? "Loan mark: fair value ÷ par of this BDC's loans (a loan with an undrawn commitment priced on its whole commitment where the schedule nets the undrawn discount into fair value)" : "No loan mark: no usable par, or only part of the loans has one"}>
                        · {h.mark_at_par != null ? `${(h.mark_at_par * 100).toFixed(0)}¢` : "—"}
                      </span>
                      <span>{h.is_non_accrual ? "NA" : "perf"}</span>
                      {h.equity_na && (
                        <span style={{ color: "#f97316" }} title="This BDC's preferred or other equity in the borrower is on non-accrual">· equity NA</span>
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          {crossIssuerDisagreement.length === 0 && (
            <div className="px-5 py-6 text-sm text-center" style={{ color: "#8b8ba8" }}>
              No cross-issuer disagreements were detected among holders with supported status at the latest broadly covered quarter.
            </div>
          )}
        </div>
      </div>

      {/* BDC summary (parsed) */}
      <div className="rounded-xl border overflow-hidden mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">BDCs by Non-Accrual % at Cost</h2>
          <p className="text-xs mt-1" style={{ color: "#8b8ba8" }}>
            The small label under each rate says where it comes from — the BDC&apos;s own disclosure, or our count of
            its flagged loans. Hover it for details. Where a rate isn&apos;t shown, the flagged loans are still listed above.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                {["BDC", "Ticker", "Type", "Non-Accrual %", "PIK % / range", "As of", "Δ NA QoQ"].map((h) => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-left whitespace-nowrap" style={{ color: "#8b8ba8" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bdcSummary.map((bdc, i) => {
                const pik = enrichedPikPublication(bdc);
                const pikRisk = pik.upper ?? pik.lower ?? 0;
                return (
                <tr key={bdc.ticker} className="border-t" style={{ borderColor: "#1a1a28", background: i % 2 === 0 ? "#111118" : "#0f0f16" }}>
                  <td className="px-4 py-3">
                    <Link href={`/bdcs/${bdc.slug}`} className="font-medium text-white hover:text-indigo-400">
                      {bdc.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded text-xs font-mono font-bold" style={{ background: "rgba(99,102,241,0.12)", color: "#a5b4fc", border: "1px solid rgba(99,102,241,0.2)" }}>
                      {bdc.ticker}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: "#9ca3af" }}>{bdc.type}</td>
                  <td className="px-4 py-3">
                    <span className="text-sm font-bold" style={{ color: bdc.nonAccrualRate == null ? "#8b8ba8" : bdc.nonAccrualRate >= 4 ? "#ef4444" : bdc.nonAccrualRate >= 2 ? "#f97316" : "#eab308" }}>
                      {fmtPct(bdc.nonAccrualRate)}
                    </span>
                    <span className="block text-[10px] mt-1" style={{ color: "#8b8ba8" }}
                      title={naPublicationDisplay(bdc).description}
                      data-na-publication-status={bdc.na_publication_status ?? "unspecified"}>
                      {naPublicationDisplay(bdc).label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm font-semibold" style={{ color: pikRisk >= 12 ? "#f97316" : "#eab308" }}>
                      {formatPikPublication(pik)}
                    </span>
                    <span className="block text-[10px] mt-1" style={{ color: "#8b8ba8" }}
                      title={pik.reason} data-pik-publication-status={pik.status}>
                      {pikPublicationLabel(pik)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: "#a5b4fc" }}>{bdc.asOf ?? "—"}</td>
                  <td className="px-4 py-3 text-xs" style={{
                    color: bdc.delta_na_pct == null ? "var(--ink-4)" : bdc.delta_na_pct > 0.005 ? "#ef4444" : bdc.delta_na_pct < -0.005 ? "#22c55e" : "#9ca3af",
                  }}>
                    {bdc.delta_na_pct == null ? "—" : `${bdc.delta_na_pct >= 0 ? "+" : ""}${bdc.delta_na_pct.toFixed(2)}pp`}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Software borrowers on non-accrual — parsed (replaces the hand-entered
          2026-03 "curated" list, which showed Ivanti on non-accrual at ARCC and
          FSK although their filings never did) */}
      {softwareNonAccruals.length > 0 && (
        <div className="rounded-xl border overflow-hidden mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
            <h2 className="font-semibold text-white">Software borrowers on non-accrual</h2>
            <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
              The software names in the parsed list above, one row per borrower: loans each BDC&apos;s latest filing
              marks non-accrual, at fair value.
            </p>
          </div>
          <div className="divide-y" style={{ borderColor: "#1a1a28" }}>
            {softwareNonAccruals.map((g) => (
              <div key={g.key} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  {g.slug ? (
                    <Link href={`/borrowers/${g.slug}`} className="text-sm font-medium text-white hover:text-red-400">
                      {g.name}
                    </Link>
                  ) : (
                    <span className="text-sm font-medium text-white">{g.name}</span>
                  )}
                  <div className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
                    {g.tickers.join(", ")}{" "}· {g.industry}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold" style={{ color: "#ef4444" }}>
                    ${g.fv_m.toFixed(1)}M FV
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-4)" }}>${g.cost_m.toFixed(1)}M cost</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Market news — hand-entered (data/market.ts), dated and labelled, with
          no severity badges. Items that state a non-accrual status are left
          out: status comes from the filings only (the Ivanti item named ARCC
          and FSK, whose filings say otherwise). So are dealer quotes. */}
      <div className="rounded-xl border overflow-hidden" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Market news</h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Hand-entered, not from filings. News items dated {fmtLongDay(newsFirst)} to {fmtLongDay(newsLast)},
            typed in by hand in March 2026 and not updated since. Non-accrual status on this page comes only
            from the filings.
          </p>
        </div>
        <div className="divide-y" style={{ borderColor: "#1a1a28" }}>
          {marketNews.map((alert, i) => (
            <div key={i} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2 mb-1 text-[11px]" style={{ color: "#8b8ba8" }}>
                <time dateTime={alert.date} className="text-xs" style={{ color: "#d1d5db" }}>{fmtLongDay(alert.date)}</time>
                <span className="px-1.5 py-0.5 rounded border" style={{ borderColor: "#2d2d45" }}>Hand-entered, not from filings</span>
                {alert.bdc !== "Sector" && (
                  <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: "rgba(99,102,241,0.12)", color: "#a5b4fc" }}>
                    {alert.bdc}
                  </span>
                )}
              </div>
              <div className="text-sm font-medium text-white mb-1">{alert.title}</div>
              <div className="text-sm leading-relaxed" style={{ color: "#9ca3af" }}>{alert.description}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
