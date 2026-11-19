import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import StatCard from "@/components/StatCard";
import SponsorHistoryChart from "@/components/SponsorHistoryChart";
import { sponsors } from "@/data/sponsors_index";
import { sponsorsHistory } from "@/data/sponsors_history";
import { borrowers } from "@/data/borrowers_index";
import { formatPikPublication, pikRangeText, sponsorPikPublication } from "@/lib/pikPublication";
import { sponsorTitle } from "@/lib/routes";

// Sponsors with fewer than this many attributed borrowers display a thin-
// coverage banner — their headline metrics may reflect a single concentrated
// holding rather than a franchise-wide pattern.
const THIN_COVERAGE = 5;

// PIK counts for the observation line; optional so an older export still renders.
type SponsorPikCounts = {
  n_positions_pik_applicable?: number;
  n_positions_pik_observed?: number;
  n_positions_pik_unknown?: number;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return sponsors.map((s) => ({ slug: s.sponsor_slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const s = sponsors.find((x) => x.sponsor_slug === slug);
  if (!s) notFound();
  return { title: sponsorTitle(s.sponsor) };
}

type SponsorCompany = { name: string; slug: string | null; fv: number; n_holders: number; tickers: string[] };

/** The sponsor's attributed companies (absent on an export older than 2026-10-01). */
function sponsorCompanies(s: object): SponsorCompany[] {
  const list = (s as { companies?: SponsorCompany[] }).companies;
  return Array.isArray(list) ? [...list].sort((a, b) => b.fv - a.fv) : [];
}

const fmtUSD = (v: number) => {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
};

export default async function SponsorDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const s = sponsors.find((x) => x.sponsor_slug === slug);
  if (!s) notFound();

  // The companies the sponsors list counted for this sponsor (sponsors_index:
  // funded debt in each BDC's latest book, attributed through the entity
  // matcher), so this page and the list show the same companies and dollars.
  // (Before 2026-10-01 this page summed /borrowers by a different sponsor
  // field: 54 sponsors showed 0 companies and $0.)
  const attributed = sponsorCompanies(s);
  const totalFV = s.total_fv;
  const crossHeld = attributed.filter((b) => b.n_holders >= 2).length;
  const bySlug = new Map(borrowers.map((b) => [b.slug, b]));
  const categories = Array.from(new Set(attributed
    .map((b) => (b.slug ? bySlug.get(b.slug)?.category : undefined))
    .filter((c): c is string => !!c)));
  const pik = sponsorPikPublication(s);
  const pikCounts = s as typeof s & SponsorPikCounts;
  const pikUnavailable = pik.lower == null;
  const pikRange = pikRangeText(pik, 1);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link
        href="/sponsors"
        className="inline-flex items-center gap-1.5 text-sm mb-6 hover:text-white transition-colors"
        style={{ color: "#8b8ba8" }}
      >
        <ArrowLeft size={14} />{" "}Back to sponsors
      </Link>

      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2 flex-wrap">
          <span className="px-2.5 py-1 rounded text-sm font-bold" style={{
            background: "rgba(168,85,247,0.12)",
            color: "#d8b4fe",
            border: "1px solid rgba(168,85,247,0.3)",
          }}>
            Sponsor
          </span>
          {s.n_companies < THIN_COVERAGE && (
            <span className="px-2 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1" style={{
              background: "rgba(251,191,36,0.10)",
              color: "#fbbf24",
              border: "1px solid rgba(251,191,36,0.3)",
            }}>
              <AlertTriangle size={11} />{" "}Thin coverage
            </span>
          )}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-1">{s.sponsor}</h1>
        <p className="text-sm" style={{ color: "#9ca3af" }}>
          {s.n_companies}{" "}portfolio companies with loans from the BDCs we cover (each BDC&apos;s latest filing).
        </p>
      </div>

      {s.n_companies < THIN_COVERAGE && (
        <div className="rounded-lg border p-3 mb-6 text-sm" style={{
          background: "rgba(251,191,36,0.06)",
          borderColor: "rgba(251,191,36,0.25)",
          color: "#fbbf24",
        }}>
          <div className="font-medium mb-1 flex items-center gap-1.5">
            <AlertTriangle size={14} />{" "}Small attributable footprint
          </div>
          <div className="text-xs leading-relaxed" style={{ color: "#d4b86a" }}>
            Only {s.n_companies} borrower{s.n_companies === 1 ? "" : "s"}{" "}in our parsed-BDC
            scope map to {s.sponsor}. Headline credit metrics for this sponsor (mark below
            95¢, non-accrual %, PIK %) likely reflect one or two concentrated holdings rather
            than the sponsor&apos;s full franchise. Use as directional context, not as
            franchise-wide credit signal.
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <StatCard label="Companies" value={s.n_companies.toString()} />
        <StatCard label="Cross-held (≥2 BDCs)" value={crossHeld.toString()} color="#a5b4fc" />
        <StatCard label="Loans at fair value" value={fmtUSD(totalFV)} />
        <StatCard label="Avg # holders" value={s.avg_holders.toFixed(1)} />
      </div>

      <div className="rounded-lg border p-3 mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
           style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <div>
          <div className="text-xs mb-0.5" style={{ color: "#8b8ba8" }}>Debt positions currently paying PIK</div>
          <div className="text-lg font-semibold" style={{ color: pikUnavailable ? "#8b8ba8" : "#a5b4fc" }}
               title={pikRange ? `Range ${pikRange} if every position with unknown PIK status pays PIK` : undefined}>
            {formatPikPublication(pik, 1)}
          </div>
        </div>
        <div className="text-xs sm:text-right" style={{ color: "#8b8ba8" }} title={pik.reason || undefined}>
          {pik.observationCoveragePct == null
            ? "PIK status not available for these positions"
            : `${pik.observationCoveragePct.toFixed(1)}% observed (${pikCounts.n_positions_pik_observed ?? 0} observed, ${pikCounts.n_positions_pik_unknown ?? 0} unknown; ${pikCounts.n_positions_pik_applicable ?? "—"} positions)`}
          <div className="mt-0.5" style={{ color: "var(--ink-4)" }}>
            Share of debt positions, not dollars.{pikRange ? ` If every unknown position pays PIK: ${pikRange}.` : ""}
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="rounded-lg border p-3 mb-6 flex items-center gap-2 flex-wrap text-xs"
             style={{ background: "#111118", borderColor: "#1e1e2e" }}>
          <span style={{ color: "#8b8ba8" }}>Software categories represented:</span>
          {categories.map((c) => (
            <span key={c} className="px-2 py-0.5 rounded border" style={{
              color: "#d1d5db",
              background: "rgba(99,102,241,0.08)",
              borderColor: "#2d2d50",
            }}>
              {c}
            </span>
          ))}
        </div>
      )}

      {(() => {
        const history = sponsorsHistory
          .filter((h) => h.sponsor_slug === slug)
          .sort((a, b) => a.period_end.localeCompare(b.period_end));
        if (history.length < 2) return null;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
            <div className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
              <h3 className="text-sm font-semibold text-white mb-1">Portfolio scale over time</h3>
              <p className="text-xs mb-2" style={{ color: "#8b8ba8" }}>
                Aggregate fair value of attributed debt positions across all covered BDCs, by quarter.
              </p>
              <SponsorHistoryChart rows={history} mode="fv" height={220} />
            </div>
            <div className="rounded-xl border p-4" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
              <h3 className="text-sm font-semibold text-white mb-1">Credit lens over time</h3>
              <p className="text-xs mb-2" style={{ color: "#8b8ba8" }}>
                Position-count weighted, loans only: % of loans with a usable par marked below 95¢ per dollar of par
                (fair value ÷ par; at the twelve BDCs whose schedules net the undrawn discount into a facility&apos;s fair
                value, a loan with an undrawn commitment is priced on its whole commitment) / on non-accrual / paying
                PIK; where some positions&apos;
                PIK status is unknown, a second PIK line counts them all as PIK, and the dotted line shows how many
                positions have a known PIK status.
                Sponsor-quarters with fewer than 3 positions are filtered out.
              </p>
              <SponsorHistoryChart rows={history} mode="credit" height={220} />
            </div>
          </div>
        );
      })()}

      <div className="rounded-xl border overflow-hidden" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: "#1e1e2e" }}>
          <h2 className="font-semibold text-white">Portfolio companies</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ background: "#0f0f16", borderBottom: "1px solid #1e1e2e" }}>
              <tr>
                {["Company", "Category", "Segment", "Holders", "Loans at fair value", "BDCs"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-left whitespace-nowrap"
                    style={{ color: "#8b8ba8" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {attributed.map((b, i) => {
                const meta = b.slug ? bySlug.get(b.slug) : undefined;
                return (
                <tr
                  key={`${b.slug ?? b.name}-${i}`}
                  className="border-t"
                  style={{
                    borderColor: "#1a1a28",
                    background: i % 2 === 0 ? "#111118" : "#0f0f16",
                  }}
                >
                  <td className="px-4 py-3">
                    {b.slug ? (
                      <Link
                        href={`/borrowers/${b.slug}`}
                        prefetch={false /* a long table: load a borrower page on click, not on scroll */}
                        className="text-sm font-medium text-white hover:text-indigo-400"
                      >
                        {b.name}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium text-white">{b.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: "#9ca3af" }}>{meta?.category || "—"}</td>
                  <td className="px-4 py-3 text-xs" style={{ color: "#9ca3af" }}>{meta?.segment || "—"}</td>
                  <td className="px-4 py-3 text-sm" style={{
                    color: b.n_holders >= 3 ? "#ef4444" : b.n_holders === 2 ? "#a5b4fc" : "var(--ink-4)",
                  }}>
                    {b.n_holders}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-white">{fmtUSD(b.fv)}</td>
                  <td className="px-4 py-3 text-xs font-mono" style={{ color: "#9ca3af" }}>{b.tickers.join(", ")}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
