"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { sponsors, SponsorIndex } from "@/data/sponsors_index";
import { formatPikPublication, pikRangeText, sponsorPikPublication } from "@/lib/pikPublication";

const fmtUSD = (v: number) => {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
};

type SortDir = "asc" | "desc";
type SortKey = keyof SponsorIndex;

// Higher values are WORSE for credit metrics; flip the color scale on these.
const NEGATIVE_KEYS = new Set<SortKey>([
  "pct_below_95",
  "pct_below_90",
  "pct_non_accrual",
  "pct_pik_now",
  "pct_modified",
  "pct_exits_distress",
]);

// Sponsors with fewer than this many attributed borrowers get a muted /
// asterisked presentation. Their headline metrics often reflect a single
// concentrated holding rather than a franchise-wide pattern, so users should
// not over-interpret them.
const THIN_COVERAGE = 5;

function pctColor(value: number, key: SortKey, thin: boolean): string {
  if (thin) return "var(--ink-4)";
  if (!NEGATIVE_KEYS.has(key)) return "#d1d5db";
  if (value >= 25) return "#f87171";
  if (value >= 10) return "#fbbf24";
  if (value >= 3)  return "#fde68a";
  return "#9ca3af";
}

export default function SponsorsIndexPage() {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("total_fv");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const handleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      // Non-numeric column defaults to ascending; numeric defaults to descending
      setSortDir(k === "sponsor" ? "asc" : "desc");
    }
  };

  const rows = useMemo(() => {
    const filtered = search
      ? sponsors.filter((s) => s.sponsor.toLowerCase().includes(search.toLowerCase()))
      : sponsors;
    const out = [...filtered].sort((a, b) => {
      const av = a[sortKey] as unknown;
      const bv = b[sortKey] as unknown;
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "desc" ? bv - av : av - bv;
      }
      return sortDir === "desc"
        ? String(bv ?? "").localeCompare(String(av ?? ""))
        : String(av ?? "").localeCompare(String(bv ?? ""));
    });
    return out;
  }, [search, sortKey, sortDir]);

  const totalFV = rows.reduce((s, r) => s + r.total_fv, 0);
  const totalCompanies = rows.reduce((s, r) => s + r.n_companies, 0);
  // the distinct companies the sponsor rows below attribute (a co-sponsored company once)
  const indexedWithSponsor = new Set(sponsors.flatMap((s) => (s.companies ?? []).map((c) => c.slug ?? c.name))).size;

  const renderSortButton = ({
    k,
    label,
    align = "left",
  }: {
    k: SortKey;
    label: string;
    align?: "left" | "right";
  }) => (
    <button
      className={`flex items-center gap-1 text-xs font-semibold uppercase tracking-wider hover:text-white transition-colors whitespace-nowrap ${
        align === "right" ? "ml-auto" : ""
      }`}
      style={{ color: sortKey === k ? "#a5b4fc" : "#8b8ba8" }}
      onClick={() => handleSort(k)}
    >
      {label} {sortKey === k ? (sortDir === "desc" ? "↓" : "↑") : "↕"}
    </button>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm mb-6 hover:text-white transition-colors"
        style={{ color: "#8b8ba8" }}
      >
        <ArrowLeft size={14} />{" "}Back to home
      </Link>

      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2 flex-wrap">
          <span
            className="px-2.5 py-1 rounded text-sm font-bold"
            style={{
              background: "rgba(168,85,247,0.12)",
              color: "#d8b4fe",
              border: "1px solid rgba(168,85,247,0.3)",
            }}
          >
            Sponsors
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-1">PE sponsor exposure</h1>
        <p className="text-sm" style={{ color: "#9ca3af" }}>
          Borrowers in our index attributed to each private-equity sponsor, with a
          credit lens layered on top. Sponsor mapping comes from the curated company list of
          bdctransparency.io (an external site, separate from this one); we match it to the
          loans in the filings of every BDC we cover to pull per-sponsor exposure and credit metrics.
        </p>
      </div>

      {/* Headline stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="rounded-xl p-4 border" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Sponsors with exposure</div>
          <div className="text-2xl font-bold text-white">{sponsors.length}</div>
        </div>
        <div className="rounded-xl p-4 border" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Sponsor-attributed companies</div>
          <div className="text-2xl font-bold text-white">{indexedWithSponsor}</div>
        </div>
        <div className="rounded-xl p-4 border" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Aggregate FV</div>
          <div className="text-2xl font-bold text-white">{fmtUSD(totalFV)}</div>
        </div>
        <div className="rounded-xl p-4 border" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>Sponsor-positions sum</div>
          <div className="text-2xl font-bold text-white">{totalCompanies}</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>incl. co-sponsorships</div>
        </div>
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
          <input
            type="text"
            placeholder="Filter sponsor name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg text-sm border"
            style={{ background: "#111118", borderColor: "var(--control-border)", color: "#d1d5db" }}
          />
        </div>
        <div className="text-xs self-center" style={{ color: "var(--ink-4)" }}>
          {rows.length} of {sponsors.length}{" "}sponsors · position-count weighted
        </div>
      </div>

      {/* Table */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ background: "#111118", borderColor: "#1e1e2e" }}
      >
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Sponsors by exposure &amp; credit lens</h2>
          <p className="text-xs mt-0.5" style={{ color: "#8b8ba8" }}>
            Click any column header to sort. Credit metrics are debt-only and weighted
            by position count across every loan in each BDC&apos;s latest book.
            Higher = more stress on the credit columns. The two exit columns are proxies built from the
            filings — see the note under the table.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                <th className="px-4 py-3 text-left">
                  {renderSortButton({ k: "sponsor", label: "Sponsor" })}
                </th>
                <th className="px-3 py-3 text-right">
                  {renderSortButton({ k: "n_companies", label: "Cos", align: "right" })}
                </th>
                <th className="px-3 py-3 text-right">
                  {renderSortButton({ k: "n_positions", label: "Positions", align: "right" })}
                </th>
                <th className="px-3 py-3 text-right">
                  {renderSortButton({ k: "avg_holders", label: "Avg holders", align: "right" })}
                </th>
                <th className="px-3 py-3 text-right">
                  {renderSortButton({ k: "total_fv", label: "Agg FV", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right border-l"
                  style={{ borderColor: "#1e1e2e", background: "rgba(239,68,68,0.04)" }}
                  title="% of the sponsor's loans with a usable par marked below 95¢ per dollar of par (fair value ÷ par; at the twelve BDCs whose schedules net the undrawn discount into a facility's fair value, a loan with an undrawn commitment is priced on its whole commitment; equity and preferred stakes are left out)"
                >
                  {renderSortButton({ k: "pct_below_95", label: "< 95¢", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right"
                  style={{ background: "rgba(239,68,68,0.04)" }}
                  title="% of the sponsor's loans with a usable par marked below 90¢ per dollar of par (fair value ÷ par; at the twelve BDCs whose schedules net the undrawn discount into a facility's fair value, a loan with an undrawn commitment is priced on its whole commitment; equity and preferred stakes are left out)"
                >
                  {renderSortButton({ k: "pct_below_90", label: "< 90¢", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right"
                  style={{ background: "rgba(239,68,68,0.04)" }}
                  title="% of debt positions tagged non-accrual at the position level (positions whose status is unknown that quarter are left out)"
                >
                  {renderSortButton({ k: "pct_non_accrual", label: "Non-accrual", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right"
                  style={{ background: "rgba(239,68,68,0.04)" }}
                  title="% of debt positions known to be paying PIK; when some positions' PIK status is unknown and counting them all as PIK would add more than 1pp, the range is shown"
                >
                  {renderSortButton({ k: "pct_pik_now", label: "PIK now", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right"
                  style={{ background: "rgba(239,68,68,0.04)" }}
                  title="% of debt positions whose loan flipped from cash-pay to PIK during our observation window"
                >
                  {renderSortButton({ k: "pct_modified", label: "Modified", align: "right" })}
                </th>
                <th
                  className="px-3 py-3 text-right border-l"
                  style={{ borderColor: "#1a1a28", background: "rgba(239,68,68,0.06)" }}
                  title="Of this sponsor's loans that have left a BDC's book across our panel, the share that left in distress or restructured: when the borrower left the BDC, ever on non-accrual, or a last mark below 85¢ (or below 90¢ after a mark under 80¢) with a markdown on cost or purchase price; when it kept other debt there, a restructuring into new equity, a smaller loan or more junior debt. A vehicle that leaves (CLO and other structured notes, joint ventures, funds, securitizations) is not a distress exit. A proxy — the filings do not say why a loan left. The number in brackets is the count of exits."
                >
                  {renderSortButton({ k: "pct_exits_distress", label: "Distress exits", align: "right" })}
                  <div className="text-[10px] font-normal normal-case whitespace-nowrap text-right" style={{ color: "var(--ink-4)" }}>
                    (proxy: non-accrual, low exit mark, restructuring)
                  </div>
                </th>
                <th
                  className="px-3 py-3 text-right"
                  style={{ background: "rgba(239,68,68,0.06)" }}
                  title="Summed over the sponsor's distress exits: last reported fair value minus cost at exit, USD. A proxy for the realized loss — the last mark is not the sale price."
                >
                  {renderSortButton({ k: "realized_loss_usd", label: "Realized-loss proxy", align: "right" })}
                  <div className="text-[10px] font-normal normal-case whitespace-nowrap text-right" style={{ color: "var(--ink-4)" }}>
                    (last FV − cost at exit)
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s, i) => {
                const thin = s.n_companies < THIN_COVERAGE;
                const nameColor = thin ? "#8b8ba8" : "#ffffff";
                const numColor  = thin ? "var(--ink-4)" : "#d1d5db";
                const fvColor   = thin ? "#8b8ba8" : "#ffffff";
                const pik = sponsorPikPublication(s);
                const pikRange = pikRangeText(pik, 1);
                return (
                <tr
                  key={s.sponsor_slug}
                  className={`border-t ${thin ? "italic" : ""}`}
                  style={{
                    borderColor: "#1a1a28",
                    background: i % 2 === 0 ? "#111118" : "#0f0f16",
                  }}
                  title={thin
                    ? `Thin coverage: only ${s.n_companies} attributed borrower${s.n_companies === 1 ? "" : "s"} in our scope — sponsor-level metrics may reflect a single concentrated holding rather than a franchise pattern.`
                    : undefined}
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/sponsors/${s.sponsor_slug}`}
                      prefetch={false /* a long table: load a sponsor page on click, not on scroll */}
                      className="text-sm font-medium hover:text-indigo-400"
                      style={{ color: nameColor }}
                    >
                      {s.sponsor}
                      {thin && <span style={{ color: "var(--ink-4)" }}>{" *"}</span>}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-right text-sm" style={{ color: nameColor }}>{s.n_companies}</td>
                  <td className="px-3 py-3 text-right text-sm" style={{ color: numColor }}>
                    {s.n_positions}
                  </td>
                  <td className="px-3 py-3 text-right text-xs" style={{ color: numColor }}>
                    {s.avg_holders.toFixed(1)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-medium" style={{ color: fvColor }}>
                    {fmtUSD(s.total_fv)}
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-mono border-l"
                    style={{ borderColor: "#1a1a28", color: s.pct_below_95 == null ? "var(--ink-4)" : pctColor(s.pct_below_95, "pct_below_95", thin) }}
                    title={`${s.n_positions_marked} of ${s.n_positions} loans have a usable par`}
                  >
                    {s.pct_below_95 == null ? "—" : `${s.pct_below_95.toFixed(1)}%`}
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-mono"
                    style={{ color: s.pct_below_90 == null ? "var(--ink-4)" : pctColor(s.pct_below_90, "pct_below_90", thin) }}
                  >
                    {s.pct_below_90 == null ? "—" : `${s.pct_below_90.toFixed(1)}%`}
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-mono"
                    style={{ color: pctColor(s.pct_non_accrual, "pct_non_accrual", thin) }}
                    title={`${s.n_positions_na} position${s.n_positions_na === 1 ? "" : "s"} in NA-coverage denominator`}
                  >
                    {s.pct_non_accrual.toFixed(1)}%
                  </td>
                  <td
                    className="px-3 py-3 text-right font-mono"
                    style={{ color: pctColor(s.pct_pik_now, "pct_pik_now", thin) }}
                    title={`${pik.reason}${pikRange ? ` Range ${pikRange}.` : ""}${pik.observationCoveragePct == null ? "" : ` (${pik.observationCoveragePct.toFixed(1)}% observation coverage${s.n_positions_pik_applicable == null ? "" : ` across ${s.n_positions_pik_applicable} applicable positions`})`}`}
                  >
                    <div className="text-sm whitespace-nowrap">{formatPikPublication(pik, 1)}</div>
                    <div className="text-[10px] whitespace-nowrap" style={{ color: thin ? "var(--ink-4)" : "var(--ink-4)" }}>
                      {pik.observationCoveragePct == null
                        ? "no applicable positions"
                        : `${pik.observationCoveragePct.toFixed(0)}% observed`}
                    </div>
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-mono"
                    style={{ color: pctColor(s.pct_modified, "pct_modified", thin) }}
                    title={`${s.n_positions_mod} position${s.n_positions_mod === 1 ? "" : "s"} in modification-coverage denominator`}
                  >
                    {s.pct_modified.toFixed(1)}%
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-mono border-l"
                    style={{ borderColor: "#1a1a28",
                             color: s.n_exits < 3 ? "var(--ink-4)" : pctColor(s.pct_exits_distress, "pct_exits_distress", thin) }}
                    title={`${s.n_distress ?? 0} distress of ${s.n_exits} exits${s.n_exits < 3 ? " — too few exits to read" : ""}`}
                  >
                    {s.n_exits > 0 && Number.isFinite(s.pct_exits_distress) ? `${s.pct_exits_distress.toFixed(0)}%` : "—"}
                    <span className="ml-1 text-xs" style={{ color: "var(--ink-4)" }}>({s.n_exits})</span>
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-mono" style={{ color: numColor }}
                    title={s.n_distress ? `last fair value minus cost, summed over ${s.n_distress} distress exit${s.n_distress === 1 ? "" : "s"}` : "no distress exits"}>
                    {s.realized_loss_usd > 0 ? fmtUSD(s.realized_loss_usd) : "—"}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs mt-3" style={{ color: "var(--ink-4)" }}>
        Credit lens: position-count weighted across every position in each BDC&apos;s latest
        book. Equity / preferred / warrants / partnership interests
        excluded from all credit metrics. The non-accrual denominator leaves out positions whose
        non-accrual status is unknown that quarter. Modified = loan flipped cash-pay → PIK
        within our observation window (from <code>loan_history.pik_modified_from_cash</code>).
        PIK now is the share of debt positions known to be paying PIK. Where some positions&apos; PIK
        status is unknown, counting them all as PIK gives an upper bound; the range is shown when it is
        more than 1pp wide, otherwise it is in the hover text.
      </p>
      <p className="text-xs mt-2" style={{ color: "var(--ink-4)" }}>
        Exit columns are proxies. A loan &quot;exits&quot; when it leaves a BDC&apos;s schedule of investments;
        the filings do not say whether it was repaid, refinanced, sold or written off. A{" "}
        <span style={{ color: "#8b8ba8" }}>distress exit</span>{" "}is a loan that left in distress or restructured.
        When the borrower left the BDC, that means the loan was ever on non-accrual, or it left marked below 85¢ (or
        below 90¢, or written off, after a mark under 80¢) and marked down: fair value under 90% of its cost, or a price
        under 90% of what the BDC paid. When the borrower kept other debt at the BDC, it means a restructuring: a
        distressed loan swapped for new equity, a smaller loan or more junior debt, or re-papered while on non-accrual
        or marked below 80¢. Not distress exits: a vehicle that leaves (CLO and other structured notes, joint
        ventures, funds, securitizations), a loan carried on under another name, a stub left after a repayment, a
        rounding residual or a revolver with nothing drawn. A preferred stake growing by its PIK dividend is not new
        equity, and a loan whose cost sits above its par is priced on par. The{" "}
        <span style={{ color: "#8b8ba8" }}>realized-loss proxy</span>{" "}adds up last reported fair value minus cost
        over those distress exits — the last mark is not the sale price, so treat it as an estimate. Sponsors with
        fewer than 3 exits are greyed out.
      </p>
      <p className="text-xs mt-2" style={{ color: "var(--ink-4)" }}>
        <span style={{ color: "#8b8ba8" }}>*</span> Italicized / muted rows have fewer than {THIN_COVERAGE}{" "}attributed
        borrowers in our scope — headline metrics may reflect a single concentrated holding
        rather than a sponsor-franchise pattern. Treat as directional only.
      </p>
    </div>
  );
}
