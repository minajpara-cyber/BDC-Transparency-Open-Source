"use client";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Legend,
} from "recharts";
import Link from "next/link";
import DeliveryModelSection from "@/components/DeliveryModelSection";
import {
  bdcAumHistory,
  softwareExposureHistory,
  bdcSalesHistory,
} from "@/data/market";
import { portfolioCompanies } from "@/data/companies";
import {
  industryNonAccrualHistory,
  industryPikHistory,
  industryFVHistory,
  filterBroad,
} from "@/lib/marketHistoryActual";
import { computeDerivedMarketStats } from "@/lib/marketStatsDerived";
import { industryNaHeadline, naChangeText } from "@/lib/naCoverage";
import { creditQuality } from "@/data/credit_quality";
import { fmtDay } from "@/lib/pnavFormat";
import {
  bdcSoftwareExposureActual,
  industrySectorAllocationActual,
  sectorAsOf,
} from "@/lib/sectorActual";

// The hand-entered parts of this page (data/market.ts, the AI-risk notes and
// the market context cards) were typed in on 2026-03-28, the site's first
// build, and not updated since. They are labelled as such wherever shown.
const HAND_ENTERED = "Hand-entered, not from filings";
const HAND_ENTERED_ON = "Mar 2026";

const tooltipStyle = {
  background: "#111118",
  border: "1px solid #2d2d45",
  borderRadius: "8px",
  color: "#d1d5db",
  fontSize: "12px",
};

export default function MarketPage() {
  // Real sector / software exposure from the parsed schedules of investments (industry-enrichment
  // pipeline), replacing the former hand-entered constants. Same shapes as the
  // old static arrays, so the charts below are unchanged.
  const bdcSectorExposure = industrySectorAllocationActual();
  const topBDCSoftwareExposure = bdcSoftwareExposureActual().slice(0, 12);
  const sectorPeriod = sectorAsOf();

  const aiRiskBreakdown = [
    { name: "Critical", count: portfolioCompanies.filter(c => c.aiRisk === "Critical").length, color: "#ef4444" },
    { name: "High", count: portfolioCompanies.filter(c => c.aiRisk === "High").length, color: "#f97316" },
    { name: "Medium", count: portfolioCompanies.filter(c => c.aiRisk === "Medium").length, color: "#eab308" },
    { name: "Low", count: portfolioCompanies.filter(c => c.aiRisk === "Low").length, color: "#22c55e" },
  ];

  // Industry-aggregate quarterly series derived from the parsed schedules of investments.
  const naSeries  = filterBroad(industryNonAccrualHistory(), 6);
  const pikSeries = filterBroad(industryPikHistory(), 6);
  const pikObservedQuarters = pikSeries.filter((point) => point.value != null).length;
  const fvSeries  = filterBroad(industryFVHistory(), 6);
  const derived = computeDerivedMarketStats();
  const asOfLabel = derived.latest_period ? fmtDay(derived.latest_period) : "—";
  // Non-accrual: the latest quarter and its like-for-like change, from the
  // same helper as the home page, so the two pages show the same figure.
  const naHead = industryNaHeadline(creditQuality);
  const naRate = naHead.latest?.pct_non_accrual ?? null;
  const naAsOfLabel = naHead.latest ? fmtDay(naHead.latest.period_end) : "—";
  // Hand-entered series (data/market.ts) are dated by their own last point.
  const aumLast = bdcAumHistory[bdcAumHistory.length - 1];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-7">
        <h1 className="text-2xl font-bold text-white mb-2">Market Trends & Analytics</h1>
        <p className="text-sm" style={{ color: "#8b8ba8" }}>
          Industry trends for BDCs. The non-accrual, PIK, fair value and sector charts come from the filings we
          parse. Non-accrual tile: {naAsOfLabel}, the latest quarter, as on the home page. Fair value and PIK
          tiles: {asOfLabel}, the recent quarter with the most BDCs filed. Parts marked &ldquo;{HAND_ENTERED}&rdquo;
          (industry AUM, non-traded fundraising, the software exposure trend, the AI-risk notes and the market
          context at the bottom) were typed in by hand in March 2026 and have not been updated since.
        </p>
      </div>

      {/* Key Market Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {[
          { label: "Total BDC AUM", value: `$${aumLast.value}B`, sub: `${aumLast.date} · ${HAND_ENTERED}` },
          {
            label: "Parsed Portfolio FV",
            value: `$${derived.totalPortfolioFairValue_b.toFixed(0)}B`,
            sub: `${derived.n_bdcs_latest} BDCs · ${asOfLabel}`,
          },
          {
            label: "Avg PIK at Cost",
            value: derived.averagePikRate == null
              ? "Unknown"
              : derived.pikPublicationStatus === "bounded" && derived.averagePikRateUpper != null
                ? `${derived.averagePikRate.toFixed(2)}–${derived.averagePikRateUpper.toFixed(2)}%`
                : `${derived.averagePikRate.toFixed(2)}%`,
            sub: `${derived.delta_pik != null
              ? `${derived.delta_pik >= 0 ? "+" : ""}${derived.delta_pik.toFixed(2)}pp QoQ`
              : derived.pikPublicationStatus === "bounded"
                ? `${derived.pikObservationCoveragePct?.toFixed(1) ?? "?"}% observed · bounded`
                : derived.pikPublicationStatus === "unavailable"
                  ? "PIK coverage unavailable"
                  : "cost-weighted"} · ${asOfLabel}`,
          },
          {
            label: "Non-Accrual Rate",
            value: naRate == null ? "Unknown" : `${naRate.toFixed(2)}%`,
            sub: `${naChangeText(naHead.change)} · at cost, ${naHead.latest?.na_covered_bdcs ?? 0} BDCs · ${naAsOfLabel}`,
          },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
            <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>{m.label}</div>
            <div className="text-2xl font-bold text-white">{m.value}</div>
            <div className="text-xs mt-1" style={{ color: "var(--ink-4)" }}>{m.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* BDC AUM Growth */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">BDC Market AUM Growth</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Total BDC AUM ($B), about 4x since 2020 · year-ends to 2024, then 2025-Q3 · {HAND_ENTERED}
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={bdcAumHistory}>
              <defs>
                <linearGradient id="aumGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `$${v}B`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`$${v}B`, "AUM"]} />
              <Area type="monotone" dataKey="value" stroke="#6366f1" fill="url(#aumGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Software Exposure Trend */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">Software Exposure Trend</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            BDC-weighted average software share of portfolios (%), 2022-Q4 to 2025-Q3 at uneven intervals ·{" "}
            {HAND_ENTERED}. The parsed figures are under Software Exposure by BDC below.
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={softwareExposureHistory}>
              <defs>
                <linearGradient id="swGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `${v}%`} domain={[0, "auto"]} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, "Software Exposure"]} />
              <Area type="monotone" dataKey="value" stroke="#f97316" fill="url(#swGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Non-Accrual Rate */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">Non-Accrual Rate History</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Industry-weighted % of cost on non-accrual · {naSeries.length}{" "}quarters · from the filings we parse
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={naSeries}>
              <defs>
                <linearGradient id="naGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={((v: unknown, _n: unknown, item: unknown) => [
                  `${Number(v).toFixed(2)}%  (n=${(item as { payload?: { coverage?: number } }).payload?.coverage ?? "?"})`,
                  "Non-Accrual %",
                ]) as unknown as (v: unknown) => [string, string]}
              />
              <Area type="monotone" dataKey="value" stroke="#ef4444" fill="url(#naGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* PIK lower-bound history; tooltips carry the published range. */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">PIK at Cost History</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Industry-weighted known PIK lower bound; tooltips show lower–upper ranges where source fields are unknown · {pikObservedQuarters}{" "}observed quarters
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={pikSeries}>
              <defs>
                <linearGradient id="pikGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#eab308" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#eab308" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={((v: unknown, _n: unknown, item: unknown) => [
                  `${(item as { payload?: { displayValue?: string } }).payload?.displayValue ?? `${Number(v).toFixed(2)}%`}  (n=${(item as { payload?: { coverage?: number } }).payload?.coverage ?? "?"})`,
                  "PIK at cost",
                ]) as unknown as (v: unknown) => [string, string]}
              />
              <Area type="monotone" dataKey="value" stroke="#eab308" fill="url(#pikGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Parsed-FV history */}
      <div className="grid grid-cols-1 gap-6 mb-6">
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">Parsed Portfolio FV — All Covered BDCs</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Sum of fair value (in $B) across the {derived.n_bdcs_latest}{" "}BDCs we parse · {fvSeries.length}{" "}quarters
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={fvSeries}>
              <defs>
                <linearGradient id="fvGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `$${v}B`} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={((v: unknown, _n: unknown, item: unknown) => [
                  `$${Number(v).toFixed(1)}B  (n=${(item as { payload?: { coverage?: number } }).payload?.coverage ?? "?"})`,
                  "Sum FV",
                ]) as unknown as (v: unknown) => [string, string]}
              />
              <Area type="monotone" dataKey="value" stroke="#6366f1" fill="url(#fvGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts row 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Non-Traded BDC Sales */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">Non-Traded BDC Sales Decline</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Non-traded BDC sales in a single month ($B): one month per quarter to 2025-Q4, then January 2026, so
            the bars are not evenly spaced in time. Down 49% from the March 2025 peak · {HAND_ENTERED}
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={bdcSalesHistory}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
              <XAxis dataKey="date" tick={{ fill: "#8b8ba8", fontSize: 11 }} />
              <YAxis tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `$${v}B`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`$${v}B`, "Sales in the month"]} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {bdcSalesHistory.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.value >= 5 ? "#22c55e" : entry.value >= 4 ? "#eab308" : "#ef4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Sector Exposure Pie */}
        <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white mb-1">BDC Sector Allocation</h2>
          <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
            Cost-weighted across covered BDCs, from the parsed filings{sectorPeriod ? ` · as of ${sectorPeriod}` : ""}
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={bdcSectorExposure}
                dataKey="percent"
                nameKey="sector"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={2}
              >
                {bdcSectorExposure.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, ""]} />
              <Legend
                formatter={(value) => <span style={{ color: "#d1d5db", fontSize: "11px" }}>{value}</span>}
                iconSize={8}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Software Exposure by BDC */}
      <div className="rounded-xl border p-5 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-1">Software Exposure by BDC</h2>
        <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
          BDCs ranked by Software &amp; IT share of attributed book, from the parsed filings{sectorPeriod ? ` · as of ${sectorPeriod}` : ""}
        </p>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={topBDCSoftwareExposure} layout="vertical" margin={{ left: 180 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
            <XAxis type="number" tick={{ fill: "#8b8ba8", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
            <YAxis
              type="category"
              dataKey="ticker"
              tick={{ fill: "#a5b4fc", fontSize: 12, fontWeight: 600 }}
              width={170}
              tickFormatter={(ticker) => {
                const bdc = topBDCSoftwareExposure.find(b => b.ticker === ticker);
                return bdc ? `${ticker} – ${bdc.bdc.split(" ").slice(0, 2).join(" ")}` : ticker;
              }}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v, name, props) => [`${v}%`, props.payload.bdc]}
            />
            <Bar dataKey="softwareExposure" radius={[0, 4, 4, 0]}>
              {topBDCSoftwareExposure.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.softwareExposure >= 50 ? "#ef4444" : entry.softwareExposure >= 25 ? "#f97316" : "#6366f1"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Delivery model × end-market */}
      <DeliveryModelSection />

      {/* AI Risk */}
      <div className="rounded-xl border p-5 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-1">AI Disruption Risk Overview</h2>
        <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
          {HAND_ENTERED} · {HAND_ENTERED_ON}. Third-party estimates as reported in the press at the time.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <p className="text-sm leading-relaxed mb-4" style={{ color: "#9ca3af" }}>
              Enterprise SaaS has been the single largest sector in private credit for years. These were supposed to be safe loans—sticky recurring revenue,
              high margins, predictable cash flows. Now, every one of those assumptions is being stress-tested by AI simultaneously.
            </p>
            <p className="text-sm leading-relaxed mb-4" style={{ color: "#9ca3af" }}>
              Software companies comprise ~29% of BDC portfolios, and UBS estimates 25–35% of private credit portfolios face heightened threats from AI.
              Apollo cut its software exposure from ~20% to ~10% during 2025, signaling de-risking by sophisticated players.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "AI-at-risk", value: "25–35%", sub: "of private credit portfolios", color: "#ef4444" },
                { label: "Software loans at risk", value: "$25B+", sub: "trading below 80¢ (leveraged loan mkt)", color: "#f97316" },
              ].map((s) => (
                <div key={s.label} className="rounded-lg border p-3" style={{ background: "#0f0f16", borderColor: "#2d2d45" }}>
                  <div className="text-xs mb-1" style={{ color: "#8b8ba8" }}>{s.label}</div>
                  <div className="text-xl font-bold" style={{ color: s.color }}>{s.value}</div>
                  <div className="text-xs" style={{ color: "var(--ink-4)" }}>{s.sub}</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#8b8ba8" }}>
              AI risk of {portfolioCompanies.length}{" "}hand-picked software names
            </div>
            <div className="text-[11px] mb-3" style={{ color: "var(--ink-4)" }}
              title="A judgement typed in by hand in March 2026 for a short list of software borrowers. It is not read from any filing and is not a credit status.">
              Hand-entered judgement, not from filings
            </div>
            <div className="space-y-3">
              {aiRiskBreakdown.map((r) => (
                <div key={r.name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span style={{ color: r.color }}>{r.name} Risk</span>
                    <span style={{ color: "#d1d5db" }}>{r.count} companies</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: "#1a1a28" }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(r.count / portfolioCompanies.length) * 100}%`, background: r.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-lg" style={{ background: "#0f0f16", border: "1px solid #1e1e2e" }}>
              <div className="text-xs font-semibold mb-2 text-white">Key AI Risk Factors</div>
              <ul className="space-y-1">
                {[
                  "Customer service / CRM — Direct AI substitution (Zendesk, Medallia)",
                  "Document management — AI extracts and automates workflows",
                  "FP&A / Planning — AI-native tools emerging (Anaplan)",
                  "IT monitoring — AI-driven AIOps commoditizing ITOM",
                  "Tax compliance — Highly rules-based, low near-term AI risk",
                  "GovTech — Regulated, sticky contracts, low AI risk",
                ].map((item) => (
                  <li key={item} className="text-xs flex items-start gap-1.5" style={{ color: "#9ca3af" }}>
                    <span className="mt-0.5" style={{ color: "#6366f1" }}>›</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Credit Market Context: hand-entered news, dated and labelled, with no
          severity badges (those mean filing-based tiers elsewhere on the site).
          A dealer-quote item (a bank's secondary bid/offer list) was dropped:
          loan prices on this site are the BDCs' own fair-value marks. */}
      <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-1">Credit Market Context</h2>
        <p className="text-xs mb-4" style={{ color: "#8b8ba8" }}>
          {HAND_ENTERED}. News items typed in by hand in March 2026 and not updated since; the figures are as
          reported at the time.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: "BDCs' own unsecured notes due in 2026",
              content: "23 out of 32 rated BDCs have unsecured debt maturing in 2026, totaling $12.7B — a 73% increase over 2025. Refinancing at higher spreads could pressure distributions.",
              note: <>This is the BDCs&apos; own borrowing. The <Link href="/maturity" className="underline hover:text-white">maturity wall</Link>{" "}page covers the loans they hold.</>,
            },
            {
              title: "Redemption Pressure",
              content: "OTIC: 17% redemptions Q4 2025. BCRED: 4.5% Q3 2025. ASIF: 5.6%. Non-traded BDC monthly sales fell to $3.2B in Jan 2026, down 49% from March 2025 peak.",
            },
            {
              title: "Loan Valuation Stability",
              content: "Despite software sector concerns, average price across BDC software holdings was 97.8¢ as of Q3 2025, with fewer than 10% of loans maturing before 2028. Near-term defaults remain limited.",
            },
            {
              title: "Apollo's De-Risking Signal",
              content: "Apollo Global Management reduced software exposure in its credit portfolios from ~20% to ~10% during 2025—a notable signal from one of private credit's most sophisticated players.",
            },
            {
              title: "Golub Dividend Cut",
              content: "Golub Capital BDC (GBDC), with ~26% software exposure, cut its dividend 15% in early 2026, with analysts forecasting another 10–20% reduction. Canary in the coal mine?",
            },
          ].map((item: { title: string; content: string; note?: React.ReactNode }) => (
            <div key={item.title} className="rounded-lg border p-4" style={{ background: "#0f0f16", borderColor: "#2d2d45" }}>
              <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px]" style={{ color: "#8b8ba8" }}>
                <span className="px-1.5 py-0.5 rounded border" style={{ borderColor: "#2d2d45" }}>{HAND_ENTERED}</span>
                <span>{HAND_ENTERED_ON}</span>
              </div>
              <div className="text-sm font-medium text-white mb-2">{item.title}</div>
              <div className="text-xs leading-relaxed" style={{ color: "#9ca3af" }}>{item.content}</div>
              {item.note && <div className="text-xs leading-relaxed mt-2" style={{ color: "#8b8ba8" }}>{item.note}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
