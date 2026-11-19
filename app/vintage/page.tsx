"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CreditNav from "@/components/CreditNav";
import VintageChart, { VintageSeries } from "@/components/VintageChart";
import { vintageRows, VintageRow } from "@/data/vintage_analysis";
import { vintageLGD } from "@/data/vintage_lgd";
import { vintageGolden } from "@/data/vintage_golden";
import VintageExposureTable, { VintageDatingCoverageTable } from "@/components/VintageExposureTable";
import dynamic from "next/dynamic";
import { fullySeasonedRow, estimatedShare, MOSTLY_ESTIMATED_PCT, MIN_HC_COST_PCT, thinVintageRange } from "@/lib/vintage";

// The disclosed-dates-only tab carries its own ~4MB dataset (about 450 KB
// gzipped), so it is not part of the page's first load. Once the page is idle,
// or when a reader points at or focuses the tab, it starts downloading, so the
// tab usually opens without a wait; a skeleton holds its place until it does.
const loadDisclosedView = () => import("@/components/VintageDisclosedView");
const VintageDisclosedView = dynamic(loadDisclosedView, {
  ssr: false,
  loading: () => <DisclosedViewSkeleton />,
});
// A failed prefetch is harmless: opening the tab requests the code again.
const prefetchDisclosedView = () => { loadDisclosedView().catch(() => {}); };

// Placeholder in the disclosed view's shape: intro, four filters, three
// figures, the chart.
function DisclosedViewSkeleton() {
  const block = { background: "#16161f", borderColor: "#1e1e2e" };
  return (
    <div role="status" aria-busy="true">
      <p className="text-sm text-gray-400">Loading the disclosed-dates-only view…</p>
      <div className="animate-pulse motion-reduce:animate-none" aria-hidden>
        <div className="rounded-xl border h-16 mt-4" style={block} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
          {[0, 1, 2, 3].map((i) => <div key={i} className="rounded h-12" style={{ background: "#16161f" }} />)}
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">
          {[0, 1, 2].map((i) => <div key={i} className="rounded-xl border h-20" style={block} />)}
        </div>
        <div className="rounded-xl border" style={{ ...block, height: 420 }} />
      </div>
    </div>
  );
}

// On a data-saver or 2G connection the idle download is skipped; pointing at
// or focusing the tab still starts it.
function shouldPrefetchOnIdle(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !conn?.saveData && !/2g$/.test(conn?.effectiveType ?? "");
}

type Metric = "pct_ever_default" | "pct_ever_modified" | "pct_ever_na" | "pct_ever_b80" | "pct_b90_alive";

const METRIC_META: Record<Metric, { label: string; sub: string; color: string }> = {
  pct_ever_default: {
    label: "% Cost Ever Defaulted (cumulative default exposure)",
    sub: "Cumulative — share of vintage cost ever flagged non-accrual OR that left in distress (when its borrower left the BDC: ever on non-accrual, or marked more than 10% below its cost or purchase price with a last mark below 85¢, or below 90¢ after a mark under 80¢) or was restructured while the borrower kept debt there (distressed debt re-papered into new equity, much smaller or junior debt, or a new loan), OR whose borrower entered Chapter 11 while the loan was held (the BDC's first debtor-in-possession loan to it, whether or not the BDC stopped accruing: Sixth Street kept Bed Bath & Beyond's 2022 loan accruing for three years after the 2023 petition). DIP loans themselves are not new loans of their year: they count with the loan they re-paper, or not at all when the BDC had no earlier loan to the borrower. Filings do not say whether an exit ended in a write-off, a distressed sale or a debt-for-equity swap. Directionally comparable to Raymond James's 'cumulative 1L default exposure' (ours spans all loans unless First-lien only is ticked; equity is left out of every curve, because it cannot default, and so are CLO and other structured notes, joint ventures, funds and securitizations, which are not borrowers). Loans whose non-accrual status is unknown at an age are left out of that point, never counted as performing.",
    color: "#dc2626",
  },
  pct_ever_modified: {
    label: "% Cost Ever Modified (multi-signal)",
    sub: "Cumulative — share of vintage cost with ANY modification event by age T: a material cash→PIK flip, a maturity extension (>6 months), a par haircut at a stressed mark, a spread cut (>50bps of spread), or a lien downgrade. Broader than non-accrual. A loan whose modification history could not be judged (a quarter where one of those inputs, such as the spread, was missing) is left out from then on, never counted as unmodified; a hollow dot marks points where such loans are 5% or more of the cost.",
    color: "#a855f7",
  },
  pct_ever_na: {
    label: "% Cost Ever Non-Accrual (on-book only)",
    sub: "Counts loans flagged non-accrual on a BDC's schedule, and keeps counting them after they leave the book; loans that left in distress or were restructured without ever being flagged are not included, nor is a Chapter 11 filing the BDC never flagged. Never runs above % Cost Ever Defaulted.",
    color: "#ef4444",
  },
  pct_ever_b80: {
    label: "% Cost Ever Marked < 80¢",
    sub: "Cumulative — share of vintage cost ever marked below 80¢ on the dollar by age T, among loans with a price mark by then (the mark is defined under % Surviving Cost Marked < 90¢; a loan with no mark is left out).",
    color: "#f97316",
  },
  pct_b90_alive: {
    label: "% Surviving Cost Marked < 90¢",
    sub: "Point-in-time — share of the cost still on the book at age T, among loans with a price mark, that is marked below 90¢ of par (leading indicator). The mark is fair value ÷ par; at the twelve BDCs whose schedules net the undrawn discount into a facility's fair value, a loan with an undrawn commitment is priced on its whole commitment. A loan has no mark, and is left out, when it has no usable par, when its undrawn commitment could not be tied to it, or when it is a revolver or delayed draw that would price 5¢ or more below the borrower's other loans, so its par is not its drawn par.",
    color: "#eab308",
  },
};

const pctOf = (a: number, b: number) => (b > 0 ? (100 * a) / b : 0);

// When hcOnly and the metric has a *_hc counterpart, use that; rows where the
// HC value is null (under 15 HIGH+MED loans, under MIN_HC_COST_PCT% of the
// counted cost, or no all-dated figure at that age) are dropped.
// l1Only switches the default metric to the first-lien-only series.
function resolveMetricKey(metric: Metric, hcOnly: boolean, l1Only: boolean): keyof VintageRow {
  const hcVariant: Partial<Record<Metric, keyof VintageRow>> = {
    pct_ever_default: "pct_ever_default_hc",
    pct_ever_modified: "pct_ever_modified_hc",
  };
  if (l1Only && metric === "pct_ever_default") return "pct_ever_default_1l";
  if (hcOnly && hcVariant[metric]) return hcVariant[metric]!;
  return metric;
}

// NA-based metrics carry the "status partly unknown" flag; the modification
// metrics carry their own.
const NA_KEYS = new Set<keyof VintageRow>(["pct_ever_default", "pct_ever_default_hc", "pct_ever_default_1l", "pct_ever_na"]);
const MOD_KEYS = new Set<keyof VintageRow>(["pct_ever_modified", "pct_ever_modified_hc"]);
const partialFor = (key: keyof VintageRow, r: VintageRow) =>
  NA_KEYS.has(key) ? r.na_partial : MOD_KEYS.has(key) ? r.mod_partial : false;

function buildSeries(rows: VintageRow[], key: keyof VintageRow): VintageSeries[] {
  const byVintage = new Map<number, VintageRow[]>();
  for (const r of rows) {
    if (!byVintage.has(r.vintage_year)) byVintage.set(r.vintage_year, []);
    byVintage.get(r.vintage_year)!.push(r);
  }
  return Array.from(byVintage.entries()).map(([vy, list]) => {
    const sorted = [...list].sort((a, b) => a.age_quarters - b.age_quarters);
    return {
      vintage_year: vy,
      is_partial: sorted[0]?.is_partial ?? false,
      points: sorted
        .filter((r) => typeof r[key] === "number")
        .map((r) => ({
          age_years: r.age_years,
          value: r[key] as number,
          alive_cost_b: r.alive_cost_b,
          pct_eligible: r.pct_eligible,
          n_eligible: r.n_loans_eligible,
          partial: partialFor(key, r),
        })),
    };
  });
}

// Per vintage: the oldest age EVERY loan has reached (what the summary table
// and the BDC matrix read), and the oldest published age (where the curve
// ends, counting only the loans old enough).
// `tail` = the last age where the default chart's own measure (`key`) has a
// value, so "Curve reaches" matches where that line ends. The high-confidence
// line can stop before the all-dated one (its subset falls under the gate).
function seasonedPerVintage(rows: VintageRow[], key: keyof VintageRow) {
  const byV = new Map<number, VintageRow[]>();
  for (const r of rows) byV.set(r.vintage_year, [...(byV.get(r.vintage_year) ?? []), r]);
  return Array.from(byV.entries()).sort((a, b) => a[0] - b[0]).flatMap(([, list]) => {
    const seasoned = fullySeasonedRow(list);
    const withValue = list.filter((r) => r[key] != null);
    const pool = withValue.length ? withValue : list;
    const tail = pool.reduce((a, r) => (r.age_quarters > a.age_quarters ? r : a), pool[0]);
    return seasoned ? [{ row: seasoned, tail }] : [];
  });
}

function rowAtAge(rows: VintageRow[], vintage: number, ageYears: number): VintageRow | undefined {
  const targetQ = Math.round(ageYears * 4);
  return rows.find((x) => x.vintage_year === vintage && x.age_quarters === targetQ);
}


interface MatrixCell {
  bdcVal: number;
  indVal: number;
  delta: number;
  age_years: number;
  cohort_b: number;
  n_loans: number;
  estimated_pct: number;
  hc_share: number | null;
  partial: boolean;
}

interface MatrixData {
  tickers: string[];
  vintages: number[];
  cells: Map<string, MatrixCell>;
  bdcTotal: Map<string, number>;
  // The industry on the SAME vintages as each BDC, at that BDC's cohort ages,
  // weighted by the BDC's cohort cost: the fair yardstick for its Total.
  bdcBench: Map<string, number>;
  bdcCells: Map<string, number>;
  industryByVintage: Map<number, { v: number; age: number }>;
  industryTotal: number;
  dropped: { ticker: string; reason: string }[];
}

// A Total resting on one or two vintages is mostly a statement about which
// vintages the BDC has, so it is greyed and ranked after the others.
const MIN_TOTAL_VINTAGES = 3;

function buildMatrix(bdcRows: VintageRow[], industryRows: VintageRow[], metric: Metric, hcOnly: boolean, l1Only: boolean): MatrixData {
  const mKey = resolveMetricKey(metric, hcOnly, l1Only);
  const cells = new Map<string, MatrixCell>();
  const byPair = new Map<string, VintageRow[]>();
  for (const r of bdcRows) {
    if (r.is_partial) continue;
    const key = `${r.ticker}|${r.vintage_year}`;
    if (!byPair.has(key)) byPair.set(key, []);
    byPair.get(key)!.push(r);
  }
  const tickerSet = new Set<string>();
  const vintageSet = new Set<number>();
  for (const [, rows] of byPair) {
    const bdcR = fullySeasonedRow(rows);
    if (!bdcR) continue;
    const indR = industryRows.find((i) => i.vintage_year === bdcR.vintage_year && i.age_quarters === bdcR.age_quarters && !i.is_partial);
    if (!indR) continue;
    const bdcVal = bdcR[mKey] as number | null;
    const indVal = indR[mKey] as number | null;
    // A null HC value means the HIGH+MED loans carry too little of the cohort
    // (under 15 loans or under MIN_HC_COST_PCT% of its cost), or the all-dated
    // figure is not published there: no cell, no rank.
    if (bdcVal == null || indVal == null) continue;
    cells.set(`${bdcR.ticker}|${bdcR.vintage_year}`, {
      bdcVal, indVal, delta: bdcVal - indVal, age_years: bdcR.age_years,
      cohort_b: bdcR.cohort_entry_cost_b, n_loans: bdcR.n_loans_cohort,
      estimated_pct: estimatedShare(bdcR),
      hc_share: mKey.endsWith("_hc") ? bdcR.hc_cost_share : null,
      partial: partialFor(mKey, bdcR),
    });
    tickerSet.add(bdcR.ticker);
    vintageSet.add(bdcR.vintage_year);
  }
  const bdcTotal = new Map<string, number>();
  const bdcBench = new Map<string, number>();
  const bdcCells = new Map<string, number>();
  for (const ticker of tickerSet) {
    let num = 0, ind = 0, den = 0, n = 0;
    for (const vy of vintageSet) {
      const c = cells.get(`${ticker}|${vy}`);
      if (!c) continue;
      num += (c.bdcVal / 100) * c.cohort_b;
      ind += (c.indVal / 100) * c.cohort_b;
      den += c.cohort_b;
      n += 1;
    }
    if (den > 0) {
      bdcTotal.set(ticker, (num / den) * 100);
      bdcBench.set(ticker, (ind / den) * 100);
      bdcCells.set(ticker, n);
    }
  }
  const industryByVintage = new Map<number, { v: number; age: number }>();
  let indNum = 0, indDen = 0;
  for (const vy of vintageSet) {
    const r = fullySeasonedRow(industryRows.filter((x) => x.vintage_year === vy && !x.is_partial));
    const v = r ? (r[mKey] as number | null) : null;
    if (r && v != null) {
      industryByVintage.set(vy, { v, age: r.age_years });
      indNum += (v / 100) * r.cohort_entry_cost_b;
      indDen += r.cohort_entry_cost_b;
    }
  }
  // BDCs with vintage rows but no cell, and why (never silently absent).
  const dropped: { ticker: string; reason: string }[] = [];
  for (const t of Array.from(new Set(bdcRows.map((r) => r.ticker))).sort()) {
    if (tickerSet.has(t)) continue;
    const own = bdcRows.filter((r) => r.ticker === t);
    const full = own.filter((r) => !r.is_partial);
    let reason = "no cohort with an industry comparison at a fully seasoned age";
    if (full.length === 0) reason = "every cohort predates our coverage of this BDC";
    else if (mKey.endsWith("_hc") && full.some((r) => r[metric] != null && r[mKey] == null))
      reason = `high-confidence dates cover under ${MIN_HC_COST_PCT}% of its cohorts' cost (or under 15 loans)`;
    else if (mKey.endsWith("_1l") && full.some((r) => r[metric] != null && r[mKey] == null))
      reason = "too few first-lien loans in its cohorts";
    else if (full.every((r) => r[mKey] == null)) reason = "this measure is not published for its cohorts";
    dropped.push({ ticker: t, reason });
  }
  return {
    tickers: Array.from(tickerSet).sort(),
    vintages: Array.from(vintageSet).sort(),
    cells, bdcTotal, bdcBench, bdcCells, industryByVintage,
    industryTotal: indDen > 0 ? (indNum / indDen) * 100 : 0,
    dropped,
  };
}

// Measured dating error by source bucket, from the facility reference set
// (scripts/77) — a small set, so these are rough error bars.
const bucketMae = (b: string) => vintageGolden.facilities?.by_bucket?.[b]?.mae_years ?? vintageGolden.by_bucket[b]?.mae_years ?? null;
function cohortDatingError(r: VintageRow): number | null {
  const parts: Array<[number, number | null]> = [
    [r.n_src_disclosed ?? 0, bucketMae("disclosed")],
    [r.n_src_corrected ?? 0, bucketMae("corrected")],
    [r.n_src_borrowed ?? 0, bucketMae("borrowed")],
    [r.n_src_first_seen ?? 0, bucketMae("first_seen")],
    [r.n_src_name_matched ?? 0, bucketMae("name_matched")],
    [r.n_src_inferred ?? 0, bucketMae("inferred")],
  ];
  const usable = parts.filter(([, m]) => m != null) as Array<[number, number]>;
  const n = usable.reduce((s, [c]) => s + c, 0);
  if (!n) return null;
  return usable.reduce((s, [c, mae]) => s + c * mae, 0) / n;
}

type ViewMode = "absolute" | "relative";

function absLevelColor(value: number, metric: Metric): { bg: string; fg: string } {
  const t = metric === "pct_b90_alive"
    ? { greenMax: 3, yellowMax: 7, orangeMax: 12 }
    : metric === "pct_ever_b80"
      ? { greenMax: 1.5, yellowMax: 4, orangeMax: 8 }
      : metric === "pct_ever_default"
        ? { greenMax: 2, yellowMax: 5, orangeMax: 8 }
        : metric === "pct_ever_modified"
          ? { greenMax: 4, yellowMax: 10, orangeMax: 18 }
          : { greenMax: 0.75, yellowMax: 2, orangeMax: 4 };
  if (value < t.greenMax) return { bg: "rgba(34,197,94,0.10)", fg: "#22c55e" };
  if (value < t.yellowMax) return { bg: "rgba(234,179,8,0.08)", fg: "#eab308" };
  if (value < t.orangeMax) return { bg: "rgba(249,115,22,0.10)", fg: "#f97316" };
  return { bg: "rgba(239,68,68,0.14)", fg: "#ef4444" };
}

function relDeltaColor(delta: number): { bg: string; fg: string } {
  const directed = -delta;
  const saturate = Math.min(Math.abs(directed) / 2.0, 1.0);
  if (directed > 0.25) return { bg: `rgba(34,197,94,${0.08 + 0.18 * saturate})`, fg: "#22c55e" };
  if (directed < -0.25) return { bg: `rgba(239,68,68,${0.08 + 0.18 * saturate})`, fg: "#ef4444" };
  return { bg: "transparent", fg: "#9ca3af" };
}

const ESTIMATED_GREY_PCT = MOSTLY_ESTIMATED_PCT;
const panel = { background: "#111118", borderColor: "#1e1e2e" };

export default function VintagePage() {
  const [view, setView] = useState<"main" | "disclosed">("main");
  useEffect(() => {
    if (!shouldPrefetchOnIdle()) return;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(prefetchDisclosedView, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(prefetchDisclosedView, 3000);
    return () => window.clearTimeout(t);
  }, []);
  const [includePartial, setIncludePartial] = useState(false);
  // Default ON: estimated (LOW-tier) dates should not drive the headline.
  const [hcOnly, setHcOnly] = useState(true);
  const [l1Only, setL1Only] = useState(false);
  const [matrixMetric, setMatrixMetric] = useState<Metric>("pct_ever_default");
  const [matrixView, setMatrixView] = useState<ViewMode>("absolute");
  const [matrixSortKey, setMatrixSortKey] = useState<number | "total" | null>("total");
  const [matrixSortDir, setMatrixSortDir] = useState<"asc" | "desc">("asc");

  const industryRows = useMemo(() => vintageRows.filter((r) => r.ticker === "industry"), []);
  const bdcRows = useMemo(() => vintageRows.filter((r) => r.ticker !== "industry"), []);
  const visibleRows = useMemo(
    () => (includePartial ? industryRows : industryRows.filter((r) => !r.is_partial)),
    [industryRows, includePartial],
  );

  const defaultMetricKey = useMemo(() => resolveMetricKey("pct_ever_default", hcOnly, l1Only), [hcOnly, l1Only]);
  const defaultSeries = useMemo(() => buildSeries(visibleRows, defaultMetricKey), [visibleRows, defaultMetricKey]);
  const modSeries = useMemo(() => buildSeries(visibleRows, resolveMetricKey("pct_ever_modified", hcOnly, false)), [visibleRows, hcOnly]);
  const naSeries = useMemo(() => buildSeries(visibleRows, "pct_ever_na"), [visibleRows]);
  const b80Series = useMemo(() => buildSeries(visibleRows, "pct_ever_b80"), [visibleRows]);
  const b90Series = useMemo(() => buildSeries(visibleRows, "pct_b90_alive"), [visibleRows]);
  const survivalSeries = useMemo(() => buildSeries(visibleRows, "pct_surviving"), [visibleRows]);
  const tableRows = useMemo(() => seasonedPerVintage(visibleRows, defaultMetricKey), [visibleRows, defaultMetricKey]);
  const thinRange = useMemo(() => thinVintageRange(vintageRows), []);
  // First-lien share of each BDC's dated cohort cost (all vintages, entry cost).
  const l1Share = useMemo(() => {
    const acc = new Map<string, { l1: number; all: number }>();
    for (const r of vintageRows) {
      if (r.age_quarters !== 0 || r.is_partial) continue;
      const a = acc.get(r.ticker) ?? { l1: 0, all: 0 };
      a.l1 += r.cohort_1l_b; a.all += r.cohort_entry_cost_b;
      acc.set(r.ticker, a);
    }
    return Array.from(acc.entries()).filter(([, a]) => a.all > 0)
      .map(([t, a]) => ({ ticker: t, pct: (100 * a.l1) / a.all }))
      .sort((a, b) => (a.ticker === "industry" ? -1 : b.ticker === "industry" ? 1 : a.ticker.localeCompare(b.ticker)));
  }, []);
  const matrix = useMemo(() => buildMatrix(bdcRows, industryRows, matrixMetric, hcOnly, l1Only), [bdcRows, industryRows, matrixMetric, hcOnly, l1Only]);
  const matrixKey = resolveMetricKey(matrixMetric, hcOnly, l1Only);

  const sortedTickers = useMemo(() => {
    const ts = [...matrix.tickers];
    if (matrixSortKey === null) return ts;
    // "Total" ranks each BDC against the industry on its own vintages (the
    // gap), not on its raw average, which mostly reflects how old its
    // vintages are. Totals on fewer than MIN_TOTAL_VINTAGES vintages go last.
    const gap = (t: string) => {
      const tot = matrix.bdcTotal.get(t), bench = matrix.bdcBench.get(t);
      return tot == null || bench == null ? null : tot - bench;
    };
    const thin = (t: string) => (matrix.bdcCells.get(t) ?? 0) < MIN_TOTAL_VINTAGES;
    return ts.sort((a, b) => {
      if (matrixSortKey === "total" && thin(a) !== thin(b)) return thin(a) ? 1 : -1;
      const va = matrixSortKey === "total" ? (gap(a) ?? Number.POSITIVE_INFINITY) : (matrix.cells.get(`${a}|${matrixSortKey}`)?.bdcVal ?? Number.POSITIVE_INFINITY);
      const vb = matrixSortKey === "total" ? (gap(b) ?? Number.POSITIVE_INFINITY) : (matrix.cells.get(`${b}|${matrixSortKey}`)?.bdcVal ?? Number.POSITIVE_INFINITY);
      return matrixSortDir === "asc" ? va - vb : vb - va;
    });
  }, [matrix, matrixSortKey, matrixSortDir]);

  const onSortClick = (key: number | "total") => {
    if (matrixSortKey === key) setMatrixSortDir(matrixSortDir === "asc" ? "desc" : "asc");
    else { setMatrixSortKey(key); setMatrixSortDir("asc"); }
  };

  const renderCell = (cell: MatrixCell | undefined): React.ReactElement => {
    if (!cell) return <td className="px-3 py-2.5 text-center text-xs" style={{ color: "var(--ink-4)" }}>—</td>;
    const isAbs = matrixView === "absolute";
    const value = isAbs ? cell.bdcVal : cell.delta;
    const mostlyEstimated = cell.estimated_pct > ESTIMATED_GREY_PCT;
    const { bg, fg } = mostlyEstimated ? { bg: "transparent", fg: "var(--ink-4)" } : isAbs ? absLevelColor(cell.bdcVal, matrixMetric) : relDeltaColor(cell.delta);
    const displayed = isAbs ? `${value.toFixed(2)}%` : `${value > 0 ? "+" : ""}${value.toFixed(2)}pp`;
    return (
      <td className="px-3 py-2.5 text-center font-semibold tabular-nums"
          style={{ background: bg, color: fg, fontSize: "0.95rem", fontStyle: mostlyEstimated ? "italic" : undefined }}
          data-estimated={mostlyEstimated ? "true" : undefined}
          title={`At age ${cell.age_years.toFixed(2)}y (the oldest age every loan in this cohort has reached) · cohort ${cell.n_loans} loans / $${cell.cohort_b.toFixed(2)}B · industry ${cell.indVal.toFixed(2)}%${cell.hc_share != null ? ` · high-confidence dates cover ${cell.hc_share.toFixed(0)}% of the counted cost` : ""} · ${cell.estimated_pct.toFixed(0)}% of cohort cost dated by an estimate rather than a disclosed date or a first sighting${mostlyEstimated ? " (greyed: mostly estimated dates)" : ""}${cell.partial ? " · status partly unknown" : ""}`}>
        {displayed}{cell.partial ? "*" : ""}
      </td>
    );
  };

  const g = vintageGolden.overall;
  const fac = vintageGolden.facilities?.overall;
  // Facilities matched to our loans by a maturity inferred from a typical tenor,
  // and the tranches whose maturity the public source states.
  const facTenor = vintageGolden.facilities?.n_facilities_tenor_linked;
  const facStated = vintageGolden.facilities?.by_maturity_evidence?.stated;
  const holdout = vintageGolden.holdout;
  // Loss table: restructured loans still on their holder's book, of all distress loans.
  const lgdHeld = vintageLGD.reduce((s, r) => s + (r.n_restructured_held ?? 0), 0);
  const lgdDistress = vintageLGD.reduce((s, r) => s + r.n_distress, 0);
  const basisLabel = l1Only ? "first-lien only" : hcOnly ? "high-confidence dates only (HIGH+MED)" : "all dated loans";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <CreditNav />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-2">Vintage Analysis</h1>
        <p className="text-sm" style={{ color: "#8b8ba8" }}>
          Cumulative credit performance of loans by vintage year. A loan&apos;s vintage is the date it came onto a BDC&apos;s
          book as best we can document it: <span className="text-white">the BDC&apos;s own disclosed acquisition date</span>{" "}when
          the filing shows one (a peer&apos;s earlier date replaces it only for the same tranche, due within three months of it),
          otherwise <span className="text-white">the same deal&apos;s date at a fund of the same adviser</span>, otherwise{" "}
          <span className="text-white">the quarter the BDC, or an earlier holder of the tranche, first showed it</span>, otherwise{" "}
          <span className="text-white">another BDC&apos;s date for the same tranche</span>, otherwise a
          <span className="text-white"> labelled estimate</span>{" "}(graded LOW). These are acquisition / first-seen dates, not proven
          origination dates. All curves and rates are <span className="text-white">cost-weighted</span>{" "}(the loss table&apos;s
          % exited and % distress, and the summary&apos;s Hi-Conf share, count loans). Every BDC counts from its first
          accepted filing (the Disclosed dates only tab uses each BDC&apos;s own disclosed dates, so its universe differs).
        </p>
      </div>

      <div className="flex items-center gap-1 mb-6 border-b" style={{ borderColor: "#1e1e2e" }} role="tablist">
        {([
          { id: "main" as const, label: "All dated loans (main view)" },
          { id: "disclosed" as const, label: "Disclosed dates only" },
        ]).map((t) => (
          <button key={t.id} role="tab" aria-selected={view === t.id} onClick={() => setView(t.id)}
                  onPointerEnter={t.id === "disclosed" ? prefetchDisclosedView : undefined}
                  onFocus={t.id === "disclosed" ? prefetchDisclosedView : undefined}
                  className="px-3 py-1.5 text-sm font-medium -mb-px border-b-2 transition-colors"
                  style={{ color: view === t.id ? "#a5b4fc" : "#9ca3af", borderColor: view === t.id ? "#6366f1" : "transparent" }}>
            {t.label}
          </button>
        ))}
      </div>

      {view === "disclosed" ? <VintageDisclosedView /> : (
      <>
      <div className="rounded-lg border p-3 text-xs mb-4" style={{ background: "rgba(99,102,241,0.05)", borderColor: "rgba(99,102,241,0.2)", color: "#9ca3af" }}>
        <span className="text-white font-semibold">How to read this page.</span>{" "}
        The primary metric is <span className="text-white">% Cost Ever Defaulted</span>{" "}(a non-accrual flag, a Chapter 11 filing shown by a
        debtor-in-possession loan, or a loan that left in distress or was restructured).
        A point at age T only counts loans whose vintage date is at least T old at their BDC&apos;s latest filing, so every loan
        counted has had the full T years to go wrong; younger loans are left out and a curve stops when too few loans are old
        enough. Hover a point for how much of the cohort it counts. Each age adds only the new events among the loans old
        enough to reach it, so a cumulative curve never falls just because fewer loans are old enough at its tail. A{" "}
        <span className="text-white">hollow dot</span>{" "}means the BDC&apos;s non-accrual marks (or, on the modification
        chart, a loan&apos;s modification inputs) were not captured for at least 5% of that cost; loans whose status is unknown
        are left out rather than counted as performing.{" "}
        {fac && fac.n > 0 ? (
          <span data-golden-caveat>
            Dating check: on a <span className="text-white">reference set of {vintageGolden.facilities?.n_facilities_matched}{" "}facilities
            whose closing year was looked up from public sources ({fac.n.toLocaleString()} matched loan-tranches)</span>,{" "}
            {fac.exact != null ? `${Math.round((100 * fac.exact) / fac.n)}%` : "—"} of assigned vintage years are exact and {fac.pct_within_1y?.toFixed(0)}% land
            within a year (mean absolute error {fac.mae_years?.toFixed(1)}y).{" "}
            {facTenor != null && facStated?.n && facStated.exact != null ? (
              <>
                {facTenor}{" "}of those facilities are matched to our loans by a maturity inferred from a typical tenor rather than a
                stated one; the {facStated.n.toLocaleString()}{" "}tranches with a stated maturity are{" "}
                {Math.round((100 * facStated.exact) / facStated.n)}% exact.{" "}
              </>
            ) : null}
            It is a small set, not a measure of the whole book.{" "}
          </span>
        ) : g.n > 0 ? (
          <span data-golden-caveat>
            Dating check: on a <span className="text-white">small reference set of {vintageGolden.n_reference_financings_matched}{" "}publicly
            documented financings ({g.n.toLocaleString()} matched loan-tranches)</span>, {g.pct_within_1y?.toFixed(0)}% of assigned vintage
            years land within ±1 year (mean absolute error {g.mae_years?.toFixed(1)}y). {vintageGolden.caveat}{" "}
          </span>
        ) : null}
        {holdout?.overall?.n ? (
          <span data-holdout>
            Hiding {holdout.overall.n.toLocaleString()}{" "}dates that BDCs did print, together with the dates their advisers&apos; other
            funds printed, and predicting them recovers the year exactly for{" "}
            {holdout.overall.exact_pct?.toFixed(0)}% ({holdout.overall.within_1y_pct?.toFixed(0)}% within a year).{" "}
          </span>
        ) : null}
        <Link href="/methodology#vintage" className="text-indigo-400 hover:text-indigo-300">Full vintage methodology →</Link>
      </div>
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: "#9ca3af" }}>
          <input type="checkbox" checked={hcOnly} onChange={(e) => setHcOnly(e.target.checked)} className="cursor-pointer" />
          <span>High-confidence dates only <span style={{ color: "var(--ink-4)" }}>(HIGH+MED tier: dates that stay stable across quarters and holders, corrected own dates, re-dated defaulted paper, and first sightings with five or more years left to maturity; default on. A high-confidence figure needs at least 15 such loans carrying at least {MIN_HC_COST_PCT}% of the counted cost, and appears only where the all-dated figure does; an age that fails this is blank and the curve goes on after it, unless a new event falls on that age. A re-dated defaulted piece whose credit&apos;s default only a LOW-dated loan counts stays in these curves, though it is out of the all-dated ones: see Mergers below)</span></span>
        </label>
        <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: "#9ca3af" }}>
          <input type="checkbox" checked={l1Only} onChange={(e) => setL1Only(e.target.checked)} className="cursor-pointer" />
          <span>First-lien only <span style={{ color: "var(--ink-4)" }}>(loans labelled first lien, one stop, unitranche, senior secured, senior loan or first out — the Raymond James-comparable universe; applies to the default metric and overrides the high-confidence filter for it. A first-lien figure needs at least 10 first-lien loans and appears only where the all-dated figure does. MAIN&apos;s &ldquo;secured debt&rdquo; does not state its lien and is left out)</span></span>
        </label>
        {l1Only && l1Share.length > 0 && (
          <div className="w-full text-[11px] leading-relaxed" style={{ color: "var(--ink-4)" }} data-l1-share>
            First-lien share of dated cohort cost:{" "}
            {l1Share.map((x, i) => (
              <span key={x.ticker}>{i > 0 ? " · " : ""}<span style={{ color: x.pct < 50 ? "#eab308" : "#9ca3af" }}>{x.ticker === "industry" ? "Industry" : x.ticker} {x.pct.toFixed(0)}%</span></span>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: "#9ca3af" }}>
          <input type="checkbox" checked={includePartial} onChange={(e) => setIncludePartial(e.target.checked)} className="cursor-pointer" />
          <span>Include thin-coverage early vintages <span style={{ color: "var(--ink-4)" }}>(vintages when fewer than 60% of BDCs were yet in our data, so their cohorts over-weight survivors: {thinRange ?? "none at present"})</span></span>
        </label>
      </div>

      {(Object.keys(METRIC_META) as Metric[]).map((m) => {
        const meta = METRIC_META[m];
        const series = m === "pct_ever_default" ? defaultSeries : m === "pct_ever_modified" ? modSeries
          : m === "pct_ever_na" ? naSeries : m === "pct_ever_b80" ? b80Series : b90Series;
        return (
          <div key={m} className="rounded-xl border p-5 mb-6" style={panel}>
            <h2 className="font-semibold text-white mb-1">{meta.label}</h2>
            <p className="text-xs mb-1" style={{ color: "#8b8ba8" }}>{meta.sub}</p>
            {(m === "pct_ever_default" || m === "pct_ever_modified") && (
              <p className="text-xs mb-3" style={{ color: "var(--ink-4)" }}>Basis: {m === "pct_ever_default" ? basisLabel : hcOnly ? "high-confidence dates only" : "all dated loans"}.</p>
            )}
            {/* The panel title names the measure; the axis only says the unit (a
                long title rotated on the axis was clipped). */}
            <VintageChart series={series} yLabel="% of cohort cost" height={300} />
          </div>
        );
      })}

      <div className="rounded-xl border p-5 mb-6" style={panel}>
        <h2 className="font-semibold text-white mb-1">% of Cohort Still On Book</h2>
        <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
          Share of each vintage&apos;s entry cost (counting only loans old enough to reach age T) whose loan still appears on a BDC&apos;s
          schedule at age T or later. Declines reflect refinancings, paydowns, sales and write-offs. It cannot exceed 100% — loans
          that grew through add-ons or PIK still count once, at their entry cost.
        </p>
        <VintageChart series={survivalSeries} yLabel="% still on book" height={300} yMax={100} />
      </div>

      <div className="rounded-xl border overflow-hidden mb-6" style={panel}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Mark-based loss proxy by vintage (not realized loss-given-default)</h2>
          <p className="text-xs mt-1" style={{ color: "#8b8ba8" }}>
            For loans that left in distress or were restructured (distress loans, the default curve&apos;s events), how far below
            cost were they marked at the last filing before the exit or restructuring, or the filing before that when the holder
            had just written cost down to the mark? <b>Loss proxy % = −(fair value − cost) / cost</b>, summed over a vintage&apos;s
            distress loans at those filings. Filings don&apos;t disclose sale prices or recoveries, so this is that markdown, not an
            audited loss. A restructured loan can still be on its holder&apos;s book ({lgdHeld.toLocaleString()} of the{" "}
            {lgdDistress.toLocaleString()}{" "}here), and a loan whose money rolled into the loan that defaulted counts at no cost of
            its own. The table also holds loans first shown late, already on non-accrual, which the curves leave out, and leaves
            out a loan that left on non-accrual with no matched distress event, which the curves count. A vintage whose distress
            loans were marked above cost in total shows 0% (no markdown), never a negative loss. % exited and % distress count
            loans (hover for the share of entry cost). Industry rollup, all figures in US$.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                {["Vintage", "# loans", "# exited", "% exited (of loans)", "# distress loans", "% distress (of loans)", "Distress cost ($B)", "Markdown ($B)", "Loss proxy"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: "#8b8ba8" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vintageLGD.map((r, i) => {
                const small = r.n_distress < 10;
                return (
                  <tr key={r.vintage_year} style={{ background: i % 2 === 0 ? "#111118" : "#0f0f16", borderBottom: "1px solid #1a1a28" }}>
                    <td className="px-4 py-2.5 font-semibold text-white">{r.vintage_year}</td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#9ca3af" }}>{r.n_loans_total.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#9ca3af" }}>{r.n_exited.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-sm tabular-nums" style={{ color: "#9ca3af" }}
                        title={r.pct_exited_cost != null ? `${r.pct_exited_cost.toFixed(0)}% of the vintage's entry cost` : undefined}>{r.pct_exited.toFixed(0)}%</td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: small ? "var(--ink-4)" : "#fdba74" }}>{r.n_distress}{small ? " (small sample)" : ""}</td>
                    <td className="px-4 py-2.5 text-sm tabular-nums" style={{ color: r.pct_distress >= 10 ? "#ef4444" : r.pct_distress >= 5 ? "#f97316" : "#22c55e" }}
                        title={r.pct_distress_cost != null ? `${r.pct_distress_cost.toFixed(1)}% of the vintage's entry cost` : undefined}>{r.pct_distress.toFixed(1)}%</td>
                    <td className="px-4 py-2.5 text-sm font-mono tabular-nums" style={{ color: "#d1d5db" }}>{r.distress_cost_b.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-sm font-mono tabular-nums" style={{ color: r.mark_loss_b < 0 ? "#fca5a5" : "#86efac" }}>{r.mark_loss_b.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-sm font-semibold tabular-nums" style={{ color: small ? "var(--ink-4)" : (r.mark_loss_pct ?? 0) >= 30 ? "#ef4444" : (r.mark_loss_pct ?? 0) >= 15 ? "#f97316" : "#9ca3af" }}>
                      {r.mark_loss_pct == null ? "—" : `${r.mark_loss_pct.toFixed(1)}%`}
                      {r.mark_loss_pct === 0 && r.mark_loss_b >= 0 && <span className="ml-1 text-[10px] font-normal" style={{ color: "var(--ink-4)" }}>(marked at or above cost)</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 text-xs border-t" style={{ borderColor: "#1e1e2e", color: "var(--ink-4)" }}>
          Vintages with fewer than 10 distress loans are greyed and get no loss proxy (&mdash;): one or two loans would drive it.
        </div>
      </div>

      <VintageDatingCoverageTable />
      <VintageExposureTable />

      <div className="rounded-xl border overflow-hidden mb-6" style={panel}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Vintage Summary — Industry</h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Each vintage at the <span className="text-white">oldest age every loan in it has reached</span>{" "}({basisLabel}{" "}for the
            default column; {hcOnly ? "high-confidence dates only" : "all dated loans"}{" "}for Ever Modified) — the same age the BDC ×
            Vintage matrix reads, so every figure counts the whole cohort. &ldquo;Curve
            reaches&rdquo; is where the default chart&apos;s line ends on the same basis, counting only the loans old enough. NA% and
            Below-80% are cumulative through age; Below-90% is point-in-time among loans still on the book. * on Ever Modified = the
            modification history of 5% or more of the cost could not be judged and is left out; when under half the cost could be
            judged the figure is greyed with the share judged beside it (hover for details).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                {["Vintage", "Loans", "Hi-Conf", "Dating", "Cohort Size", "Age", "Curve reaches", l1Only ? "Cum. Default % (1L)" : "Cum. Default %", "Ever Modified %", "On-book NA %", "Ever <80¢ %", "Current <90¢ %", "NA status", "Coverage"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: "#8b8ba8" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map(({ row: r, tail }, i) => {
                const defValue = r[defaultMetricKey] as number | null;
                const modValue = hcOnly ? r.pct_ever_modified_hc : r.pct_ever_modified;
                const defColor = defValue == null ? "var(--ink-4)" : defValue >= 8 ? "var(--danger)" : defValue >= 4 ? "#f97316" : "#22c55e";
                const modColor = modValue == null ? "var(--ink-4)" : modValue >= 12 ? "#a855f7" : modValue >= 6 ? "#c084fc" : "#9ca3af";
                const naColor = r.pct_ever_na == null ? "var(--ink-4)" : r.pct_ever_na >= 3 ? "#ef4444" : r.pct_ever_na >= 1 ? "#f97316" : "#22c55e";
                const b80Color = r.pct_ever_b80 == null ? "var(--ink-4)" : r.pct_ever_b80 >= 5 ? "#ef4444" : r.pct_ever_b80 >= 2 ? "#f97316" : "#22c55e";
                const b90Color = r.pct_b90_alive == null ? "var(--ink-4)" : r.pct_b90_alive >= 10 ? "#ef4444" : r.pct_b90_alive >= 5 ? "#f97316" : "#22c55e";
                const discPct = pctOf(r.cohort_high_conf_b ?? 0, r.cohort_entry_cost_b);
                const discColor = discPct >= 75 ? "#22c55e" : discPct >= 50 ? "#eab308" : "#ef4444";
                const altDef = (l1Only || hcOnly) ? r.pct_ever_default : r.pct_ever_default_hc;
                const altLabel = (l1Only || hcOnly) ? "all" : "hi-conf";
                const err = cohortDatingError(r);
                const doc = (r.n_src_disclosed ?? 0) + (r.n_src_corrected ?? 0) + (r.n_src_borrowed ?? 0);
                const seen = r.n_src_first_seen ?? 0;
                const nm = r.n_src_name_matched ?? 0;
                const inf = r.n_src_inferred ?? 0;
                const tot = doc + seen + nm + inf;
                const unk = r.pct_na_unknown + r.pct_na_history_gap;
                // Share of the cost whose modification history was judged: not loans
                // their holder had not shown yet, nor shown loans that could not be judged.
                const notYetSeen = r.pct_not_yet_seen ?? 0;
                const judgedPct = 100 - notYetSeen - r.pct_mod_unknown;
                return (
                  <tr key={r.vintage_year} className="border-t" style={{ borderColor: "#1a1a28", background: i % 2 === 0 ? "#111118" : "#0f0f16" }}>
                    <td className="px-4 py-3 font-semibold text-white">{r.vintage_year}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: "#9ca3af" }}>{r.n_loans_cohort.toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: "#9ca3af" }} title={`HIGH (stable disclosed or peer date, ≤90d drift and spread on the tranche): ${r.n_loans_hi_tier}\nMED (≤12mo drift, a corrected own date, defaulted paper dated from its holder's first loan to the borrower (an estimate kept MED), or a first sighting with 5+ years left): ${r.n_loans_med_tier}\nLOW (other estimates, a date that drifted more, or a first sighting with little life left): ${r.n_loans_low_tier}`}>
                      {r.n_loans_high_conf.toLocaleString()}
                      <span className="ml-1 text-xs" style={{ color: "var(--ink-4)" }}>({Math.round(pctOf(r.n_loans_high_conf, r.n_loans_cohort))}%)</span>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold" style={{ color: discColor }} title="Share of cohort $ with a HIGH or MED confidence date. Low = this vintage rests mostly on estimated dates, on disclosed dates that drifted between quarters or holders, or on first sightings with little life left.">
                      {discPct.toFixed(0)}%
                      {err != null && (
                        <span className="ml-1 text-xs font-normal" style={{ color: "var(--ink-4)" }} title={`Rough dating error for this cohort: its source mix weighted by each source's mean error on the reference set (${(vintageGolden.facilities?.overall?.n ?? vintageGolden.overall.n)} loan-tranches). A small set, not a measure of the whole book.`}>
                          ±{err.toFixed(1)}y
                        </span>
                      )}
                      {tot > 0 && (
                        <div className="mt-1 flex h-1.5 w-16 overflow-hidden rounded"
                             title={`How this cohort's loans were dated (count):\nown disclosed: ${r.n_src_disclosed}\ncorrected (an own date replaced): ${r.n_src_corrected}\npeer, same tranche (a sister fund or another BDC): ${r.n_src_borrowed}\nfirst sighting: ${seen}\nnearby tranche / name-matched / sibling facility (estimate): ${nm}\ntenor model / holder's earlier position, defaulted paper included / merger day (estimate): ${inf}`}>
                          <div style={{ width: `${(100 * doc) / tot}%`, background: "#6366f1" }} />
                          <div style={{ width: `${(100 * seen) / tot}%`, background: "#38bdf8" }} />
                          <div style={{ width: `${(100 * nm) / tot}%`, background: "#eab308" }} />
                          <div style={{ width: `${(100 * inf) / tot}%`, background: "#4b5563" }} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm" style={{ color: "#d1d5db" }}>${r.cohort_entry_cost_b.toFixed(1)}B</td>
                    <td className="px-4 py-3 text-sm" style={{ color: "#9ca3af" }}>{r.age_years.toFixed(2)}y</td>
                    <td className="px-4 py-3 text-sm" style={{ color: "#9ca3af" }} title={`The curve ends at ${tail.age_years.toFixed(2)}y, where ${tail.n_loans_eligible} of ${tail.n_loans_cohort} loans ($${tail.eligible_cost_b.toFixed(1)}B, ${tail.pct_eligible.toFixed(0)}% of the cohort's cost) are old enough to count.`}>
                      {tail.age_years.toFixed(2)}y <span className="text-xs" style={{ color: tail.pct_eligible < 50 ? "#eab308" : "var(--ink-4)" }}>({tail.pct_eligible.toFixed(0)}% counted)</span>
                    </td>
                    <td className="px-4 py-3 text-sm font-bold" style={{ color: defColor }}>
                      {defValue == null ? "—" : `${defValue.toFixed(2)}%`}
                      {altDef != null && defValue != null && Math.abs(altDef - defValue) >= 0.3 && (
                        <span className="ml-1 text-xs font-normal" style={{ color: "var(--ink-4)" }} title={l1Only ? "Rate on all dated loans, every lien" : hcOnly ? "Rate on all dated loans, LOW-tier dates included" : "Rate on high-confidence dates only"}>
                          ({altLabel} {altDef.toFixed(1)})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold" style={{ color: modValue != null && judgedPct < 50 ? "var(--ink-4)" : modColor }}
                        title={`Loans whose modification history could not be judged, left out: ${r.pct_mod_unknown.toFixed(1)}% of the cost · loans their holder had not shown yet, left out: ${notYetSeen.toFixed(1)}%`}>
                      {modValue == null ? "—" : `${modValue.toFixed(2)}%${r.mod_partial ? "*" : ""}`}
                      {modValue != null && judgedPct < 50 && (
                        <span className="ml-1 text-[10px] font-normal" style={{ color: "var(--ink-4)" }}>on {judgedPct.toFixed(0)}% of cost</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm" style={{ color: naColor }}>{r.pct_ever_na == null ? "—" : `${r.pct_ever_na.toFixed(2)}%`}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: b80Color }}>{r.pct_ever_b80 == null ? "—" : `${r.pct_ever_b80.toFixed(2)}%`}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: b90Color }}
                        title={r.b90_mark_coverage_pct != null ? `${r.b90_mark_coverage_pct.toFixed(0)}% of the surviving cost has a price mark` : undefined}>
                      {r.pct_b90_alive == null ? "—" : `${r.pct_b90_alive.toFixed(2)}%`}
                    </td>
                    <td className="px-4 py-3 text-xs" title={`Left out (status unknown now): ${r.pct_na_unknown.toFixed(1)}% · counted but with an earlier unknown quarter: ${r.pct_na_history_gap.toFixed(1)}%`}>
                      {r.na_partial
                        ? <span style={{ color: "#eab308" }}>partial ({unk.toFixed(0)}% unknown)</span>
                        : <span style={{ color: "#22c55e" }}>complete</span>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.is_partial
                        ? <span className="px-2 py-0.5 rounded text-xs" style={{ background: "rgba(234,179,8,0.12)", color: "#eab308", border: "1px solid rgba(234,179,8,0.2)" }}>thin</span>
                        : <span style={{ color: "#22c55e" }}>full</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border overflow-hidden mb-6" style={panel}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Cumulative Default % at Standard Ages</h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Share of vintage cost that has defaulted (a non-accrual flag, a Chapter 11 filing shown by a debtor-in-possession loan,
            or a loan that left in distress or was restructured) by
            year T, counting only loans old enough to reach year T (hover for how much of the cohort that is). &mdash; means too few
            loans have reached that age, or too few to publish on this basis.
            * = non-accrual status partly unknown. Basis: <b>{basisLabel}</b>.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                {["Vintage", "Y1", "Y2", "Y3", "Y4", "Y5", "Y6"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: "#8b8ba8" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map(({ row: r }, i) => (
                <tr key={r.vintage_year} className="border-t" style={{ borderColor: "#1a1a28", background: i % 2 === 0 ? "#111118" : "#0f0f16" }}>
                  <td className="px-4 py-3 font-semibold text-white">{r.vintage_year}</td>
                  {[1, 2, 3, 4, 5, 6].map((yr) => {
                    const row = rowAtAge(visibleRows, r.vintage_year, yr);
                    const v = row ? (row[defaultMetricKey] as number | null) : null;
                    if (!row || v == null) return <td key={yr} className="px-4 py-3 text-sm" style={{ color: "var(--ink-4)" }}>&mdash;</td>;
                    const color = v >= 8 ? "var(--danger)" : v >= 4 ? "#f97316" : "#22c55e";
                    return (
                      <td key={yr} className="px-4 py-3 text-sm font-semibold" style={{ color }}
                          title={`${row.n_loans_eligible} loans, ${row.pct_eligible.toFixed(0)}% of the cohort's cost, old enough to reach year ${yr}`}>
                        {v.toFixed(2)}%{row.na_partial ? "*" : ""}
                        {row.pct_eligible < 100 && <span className="ml-1 text-[10px] font-normal" style={{ color: "var(--ink-4)" }}>{row.pct_eligible.toFixed(0)}%</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 text-xs border-t" style={{ borderColor: "#1e1e2e", color: "var(--ink-4)" }}>
          Small grey figures = share of the cohort&apos;s cost counted at that age when it is below 100%.
        </div>
      </div>

      <div className="rounded-xl border overflow-hidden mb-6" style={panel}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">BDC × Vintage Performance</h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Rows = BDCs, columns = vintage years. Each cell is the BDC&apos;s metric at the <span className="text-white">oldest age every
            loan in its cohort has reached</span>, next to the industry at that same age — so a cell never rests on the early-dated
            part of a cohort only. <span className="text-white">Greyed italic</span> cells: more than {ESTIMATED_GREY_PCT}% of the
            cohort&apos;s cost is dated by an estimate rather than a disclosed date or a first sighting. * = status partly unknown.
            {matrixKey.endsWith("_hc") && <> With high-confidence dates only, a cell appears only when at least 15 HIGH+MED loans carry at least{" "}
            {MIN_HC_COST_PCT}% of the cohort&apos;s counted cost and the all-dated figure is shown, so no BDC is ranked on a sliver of its loans.</>}
            {matrixKey.endsWith("_1l") && <> First-lien loans only (the First-lien toggle above): a cell needs at least 10 of them and an all-dated figure.</>}
            {" "}Cohorts below 30 loans are not shown; BDCs without a cell are listed under the table. <span className="text-white">Total</span>{" "}
            averages a BDC&apos;s own vintages (weighted by cohort cost), so it depends on which vintages the BDC has: its relative view and
            its rank compare it with the industry on those same vintages, and a Total on fewer than {MIN_TOTAL_VINTAGES}{" "}vintages is
            greyed and ranked last.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 mt-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="uppercase tracking-wider mr-1" style={{ color: "var(--ink-4)" }}>Metric</span>
              {(Object.keys(METRIC_META) as Metric[]).map((m) => (
                <button key={m} onClick={() => setMatrixMetric(m)} className="px-2.5 py-1 rounded border transition-all"
                        style={{ background: matrixMetric === m ? "rgba(99,102,241,0.15)" : "#111118", borderColor: matrixMetric === m ? "#6366f1" : "#2d2d45", color: matrixMetric === m ? "#a5b4fc" : "#9ca3af", whiteSpace: "nowrap" }}
                        title={METRIC_META[m].sub}>
                  {m === "pct_ever_default" ? "Cum. Default" : m === "pct_ever_modified" ? "Ever Modified" : m === "pct_ever_na" ? "Ever NA" : m === "pct_ever_b80" ? "Ever <80¢" : "Curr. <90¢"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="uppercase tracking-wider mr-1" style={{ color: "var(--ink-4)" }}>View</span>
              {([
                { id: "absolute" as ViewMode, label: "Absolute %", hint: "Each cell is the BDC's metric value" },
                { id: "relative" as ViewMode, label: "Relative (vs ind.)", hint: "Each cell is the BDC's difference in percentage points vs the industry at the same age" },
              ]).map((opt) => (
                <button key={opt.id} onClick={() => setMatrixView(opt.id)} className="px-2.5 py-1 rounded border transition-all"
                        style={{ background: matrixView === opt.id ? "rgba(99,102,241,0.15)" : "#111118", borderColor: matrixView === opt.id ? "#6366f1" : "#2d2d45", color: matrixView === opt.id ? "#a5b4fc" : "#9ca3af", whiteSpace: "nowrap" }}
                        title={opt.hint}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: "#8b8ba8" }}>BDC</th>
                {matrix.vintages.map((vy) => {
                  const active = matrixSortKey === vy;
                  return (
                    <th key={vy} className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      <button onClick={() => onSortClick(vy)} className="hover:text-white transition-colors mx-auto" style={{ color: active ? "#a5b4fc" : "#8b8ba8" }}>
                        {vy} {active ? (matrixSortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </th>
                  );
                })}
                <th className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider whitespace-nowrap border-l" style={{ borderColor: "#1e1e2e" }}>
                  <button onClick={() => onSortClick("total")} className="hover:text-white transition-colors mx-auto" style={{ color: matrixSortKey === "total" ? "#a5b4fc" : "#8b8ba8" }} title="Cohort-weighted across this BDC's vintages; sorts by the gap to the industry on the same vintages">
                    Total {matrixSortKey === "total" ? (matrixSortDir === "asc" ? "↑" : "↓") : ""}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedTickers.map((ticker, i) => {
                const total = matrix.bdcTotal.get(ticker);
                const bench = matrix.bdcBench.get(ticker);
                const nCells = matrix.bdcCells.get(ticker) ?? 0;
                const thinTotal = nCells < MIN_TOTAL_VINTAGES;
                const totalDelta = total != null && bench != null ? total - bench : null;
                const isAbs = matrixView === "absolute";
                const totalStyle = total == null ? { bg: "transparent", fg: "var(--ink-4)" }
                  : thinTotal ? { bg: "transparent", fg: "var(--ink-4)" }
                  : isAbs ? absLevelColor(total, matrixMetric) : relDeltaColor(totalDelta ?? 0);
                const totalText = total == null ? "—" : isAbs ? `${total.toFixed(2)}%` : `${(totalDelta ?? 0) > 0 ? "+" : ""}${(totalDelta ?? 0).toFixed(2)}pp`;
                return (
                  <tr key={ticker} className="border-t" style={{ borderColor: "#1a1a28", background: i % 2 === 0 ? "#111118" : "#0f0f16" }}>
                    <td className="px-3 py-2.5">
                      <a href={`/bdcs/${ticker.toLowerCase()}`}>
                        <span className="px-2 py-0.5 rounded text-xs font-mono font-bold hover:opacity-80 cursor-pointer" style={{ background: "rgba(99,102,241,0.12)", color: "#a5b4fc", border: "1px solid rgba(99,102,241,0.2)" }}>{ticker}</span>
                      </a>
                    </td>
                    {matrix.vintages.map((vy) => <React.Fragment key={vy}>{renderCell(matrix.cells.get(`${ticker}|${vy}`))}</React.Fragment>)}
                    <td className="px-3 py-2.5 text-center font-semibold tabular-nums border-l" style={{ background: totalStyle.bg, color: totalStyle.fg, borderColor: "#1e1e2e", fontSize: "0.95rem", fontStyle: thinTotal ? "italic" : undefined }}
                        data-thin-total={thinTotal ? "true" : undefined}
                        title={total != null && bench != null ? `Cohort-weighted across ${ticker}'s ${nCells} vintage${nCells === 1 ? "" : "s"}: ${total.toFixed(2)}% · the industry on the same vintages, weighted the same way: ${bench.toFixed(2)}%${thinTotal ? ` · greyed and ranked last: fewer than ${MIN_TOTAL_VINTAGES} vintages` : ""}` : undefined}>
                      {totalText}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-2" style={{ borderColor: "#2d2d45", background: "#0f0f16" }}>
                <td className="px-3 py-2.5"><span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#a5b4fc" }}>Industry</span></td>
                {matrix.vintages.map((vy) => {
                  const v = matrix.industryByVintage.get(vy);
                  if (v == null) return <td key={vy} className="px-3 py-2.5 text-center text-xs" style={{ color: "var(--ink-4)" }}>—</td>;
                  return (
                    <td key={vy} className="px-3 py-2.5 text-center font-semibold tabular-nums" style={{ color: "#d1d5db", fontSize: "0.95rem" }} title={`Industry at age ${v.age.toFixed(2)}y, the oldest age every loan in its ${vy} cohort has reached`}>
                      {v.v.toFixed(2)}%
                    </td>
                  );
                })}
                <td className="px-3 py-2.5 text-center font-semibold tabular-nums border-l" style={{ color: "#d1d5db", fontSize: "0.95rem", borderColor: "#1e1e2e" }}
                    title="All vintages in the matrix, weighted by the industry's cohort cost. Each BDC's Relative Total is measured against the industry on that BDC's own vintages instead (hover a BDC's Total).">{matrix.industryTotal.toFixed(2)}%</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 text-xs border-t" style={{ borderColor: "#1e1e2e", color: "var(--ink-4)" }}>
          Hover any cell for its age, cohort size and dating mix. {sortedTickers.length} BDCs · {matrix.vintages.length}{" "}vintages. Each BDC cell
          is compared with the industry at the BDC cohort&apos;s own fully-seasoned age; the Industry row shows the industry cohort at its own.
          {matrix.dropped.length > 0 && (
            <div className="mt-1.5" data-matrix-dropped>
              Not shown for this measure:{" "}
              {matrix.dropped.map((d, i) => (
                <span key={d.ticker}>{i > 0 ? "; " : ""}<span className="text-white">{d.ticker}</span> — {d.reason}</span>
              ))}.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg p-5 border" style={{ background: "#0f0f16", borderColor: "#1e1e2e" }}>
        <h3 className="text-sm font-semibold text-white mb-2">Methodology</h3>
        <ul className="text-xs space-y-1.5 list-disc list-inside" style={{ color: "#9ca3af" }}>
          <li><span className="text-white">Vintage date</span> = the BDC&apos;s own disclosed acquisition date, replaced by a peer&apos;s date more than 90 days earlier only for the same tranche (same borrower, lien and maturity year, due within three months of it); else the same deal&apos;s date at a fund of the same adviser; else the quarter this BDC, or an earlier holder of the same tranche, first showed the loan (a later piece of a borrower the BDC already lent to can take the quarter of its first loan to that borrower instead, an estimate graded LOW); else another BDC&apos;s date for the same tranche (same borrower, lien and maturity year), which also gives a first sighting its day when it falls in the same year; else a labelled estimate (a nearby tranche, a long-tail name match, maturity minus typical tenor, a sibling facility or, last, the merger day the BDC printed), graded LOW. The order is measured: hide a date a BDC did print, and the dates its adviser&apos;s other funds printed, and see which rule recovers it. A date more than two quarters after we first saw the loan is rejected; when a peer&apos;s date or the BDC&apos;s own first sighting replaces its own date, the loan counts as corrected (MED).</li>
          <li><span className="text-white">Mergers.</span>{" "}What first appears the quarter a BDC merges with another came with that book, so its first sighting says nothing about when it was made, and a date printed as the merger day itself is not used as the loan&apos;s date. A loan first seen already on non-accrual, or cut from a borrower already on non-accrual at that BDC, is defaulted paper in new clothes: it goes back to the BDC&apos;s first position in the borrower where that position was a real start (not a merger or seed book, nor the first book on file of a BDC that lent before), an estimate graded MED, and otherwise stays undated, rather than counting against a young cohort. Beside another loan of the same BDC, borrower and cohort whose default the curves count, it is that credit a second time and counts once: it is out of the all-dated curves, and stays in the high-confidence ones only when it defaulted and no HIGH or MED loan of the credit counts that default, so the default is counted there once.</li>
          <li><span className="text-white">Entry weight</span> = the loan&apos;s cost in the first quarter we saw it funded, summing every piece (e.g. a USD term loan, a GBP tranche and an add-on of the same facility). It stays fixed, so a loan that went on non-accrual stays counted even if it later cures at a lower cost. Equity, fund interests and other holdings that are not loans keep their dates in the exposure table but are out of every curve.</li>
          <li><span className="text-white">Old enough to count</span>: at age T a cohort only counts loans whose vintage date is at least T before their BDC&apos;s latest filing. Points with fewer than 20 such loans (30 for one BDC), or with under a quarter of the cohort&apos;s cost old enough, are not shown.</li>
          <li><span className="text-white">Unknown non-accrual flags</span>: for some BDC-quarters the filing&apos;s non-accrual marks were not captured. A loan whose latest status is unknown is left out of that point (never counted as performing); points where unknown history touches at least 5% of the counted cost are marked partial (hollow dot, *).</li>
          <li>Vintages marked <span style={{ color: "#eab308" }}>thin</span> predate most of our filing coverage; their denominators only include loans that were still on the book when coverage began.</li>
          <li>The <span className="text-white">Disclosed dates only</span> tab shows a stricter cross-check that uses no peer dates and no estimates.</li>
        </ul>
      </div>
      </>
      )}
    </div>
  );
}
