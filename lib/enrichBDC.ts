// Overlay our parsed SOI data onto the hand-entered bdcs.ts entries.
//
// For each BDC ticker we cover (see COVERED_TICKERS), the latest reliable
// row from bdcsHistory replaces:
//   portfolioFairValue  ← total_fv_b
//   nonAccrualRate      ← na_pct_at_cost
//   pikRate             ← pik_pct_at_cost
// We also surface the as-of date and Δ vs prior quarter, so the table can
// show "as of YYYY-MM-DD" + green/red Δ chips.
//
// BDCs without usable parsed history show the figures the BDC itself reported,
// with their source and date (data/bdc_filed_figures.ts, kept by hand). Those
// sources give no PIK rate or software share on this site's basis, so both are
// unknown. A BDC with neither falls back to its hand-compiled catalog figures,
// labelled "catalog estimate (as of …)".
//
// Since 2026-10-01 the company count and the software share are parsed too
// (they were hand-typed: MAIN 189 companies, OTF 56.5% software): the count is
// the latest quarter's distinct portfolio companies in the funded book
// (bdcs_history n_companies, scripts/50) and the software share is the
// "Software & IT" share of the latest book at cost (bdc_sector_exposure).

import { bdcs, BDC } from "@/data/bdcs";
import { bdcFiledFigures, type BDCFiledFigure } from "@/data/bdc_filed_figures";
import { bdcsHistory, BDCQuarter } from "@/data/bdcs_history";
import { bdcSectorExposure } from "@/data/bdc_sector_exposure";
import { isReliable } from "@/lib/reliability";
import { hasReportedSize } from "@/lib/quarterCoverage";
import {
  CATALOG_ESTIMATE_LABEL,
  CATALOG_ESTIMATE_REASON,
  CATALOG_ESTIMATE_STATUS,
  exactPikDelta,
  historyPikPublication,
} from "@/lib/pikPublication";

// Optional while older generated snapshots are still in use.
export interface NonAccrualPublicationMetadata {
  na_basis?: string;
  na_publication_status?: string;
  na_publication_reason?: string;
}

export const COMPANY_REPORTED_STATUS = "company_reported";

export function naPublicationDisplay(metadata: NonAccrualPublicationMetadata = {}) {
  const status = metadata.na_publication_status;
  if (status === CATALOG_ESTIMATE_STATUS) return {
    label: CATALOG_ESTIMATE_LABEL,
    description: metadata.na_publication_reason ?? CATALOG_ESTIMATE_REASON,
  };
  if (status === COMPANY_REPORTED_STATUS) return {
    label: "Company-reported",
    description: metadata.na_publication_reason ?? "Non-accrual share as the BDC reported it.",
  };
  if (status === "withheld_reconciliation") return {
    label: "Reconciliation pending",
    description: metadata.na_publication_reason ?? "The non-accrual ratio is withheld while its numerator and denominator are reconciled.",
  };
  if (status === "disclosed_aggregate" || metadata.na_basis === "issuer_reported_total_investments") return {
    label: status === "unavailable_coverage" ? "Disclosure unavailable" : metadata.na_basis === "issuer_reported_investments_excluding_cash" ? "Issuer disclosure · excludes cash" : "Issuer disclosure",
    description: metadata.na_publication_reason ?? "Issuer-disclosed non-accrual share of total investments; no position-level status is inferred.",
  };
  if (status === "derived_panel") return {
    label: "Parsed positions",
    description: metadata.na_publication_reason ?? "Decoded non-accrual cost divided by positive-cost parsed investments across investment classes; issuer disclosures may use a different scope.",
  };
  if (status === "unavailable_coverage") return {
    label: "Coverage incomplete",
    description: metadata.na_publication_reason ?? "Missing position status or denominator prevents a supported ratio.",
  };
  return { label: "Basis not specified", description: "This snapshot does not supply non-accrual basis metadata." };
}

export interface BDCEnriched extends Omit<BDC, "nonAccrualRate" | "pikRate" | "portfolioCompanies">, NonAccrualPublicationMetadata {
  nonAccrualRate: number | null;
  pikRate: number | null;
  portfolioCompanies: number | null;
  pikRateLower?: number | null;
  pikRateUpper?: number | null;
  pikObservationCoveragePct?: number | null;
  pikPublicationStatus?: string;
  pikPublicationReason?: string;
  pikMetricVersion?: string | null;
  asOf?: string;                  // 'YYYY-MM-DD' of the parsed or company-reported figures
  parsed?: boolean;               // true if overlay values came from our parser
  catalogEstimate?: boolean;      // true if NA / PIK / FV are hand-compiled catalog figures
  filed?: BDCFiledFigure;         // set when the figures are the company-reported ones
  delta_fv_b?: number | null;     // QoQ change in total_fv_b
  delta_na_pct?: number | null;   // QoQ change in na_pct_at_cost
  delta_pik_pct?: number | null;  // QoQ change in pik_pct_at_cost
  companiesParsed?: boolean;      // portfolioCompanies counted from the parsed book
  softwareParsed?: boolean;       // softwareExposure measured from the parsed book
  softwareAsOf?: string;          // quarter of the parsed software share
}

export const CATALOG_NOT_PARSED = "catalog, not parsed";

/** Parsed software share (% of the latest book at cost in "Software & IT"),
 *  or null when the BDC has no parsed sector mix. */
export function parsedSoftwareShare(ticker: string): { pct: number; asOf: string } | null {
  const rows = bdcSectorExposure.filter((r) => r.ticker === ticker);
  if (!rows.length) return null;
  const sw = rows.find((r) => r.sector === "Software & IT");
  return { pct: sw ? Math.round(sw.share_of_bdc * 1000) / 10 : 0, asOf: rows[0].period_end };
}

/** Software exposure + where it came from, for any catalog BDC. */
export function softwareExposureFor(bdc: BDC): { pct: number; parsed: boolean; asOf?: string } {
  const parsed = parsedSoftwareShare(bdc.ticker);
  return parsed ? { pct: parsed.pct, parsed: true, asOf: parsed.asOf } : { pct: bdc.softwareExposure, parsed: false };
}

// Index bdcsHistory by ticker once, sorted ascending by period_end.
function indexHistory(): Map<string, BDCQuarter[]> {
  const m = new Map<string, BDCQuarter[]>();
  for (const r of bdcsHistory) {
    if (!isReliable(r.ticker, r.period_end)) continue;
    if (!m.has(r.ticker)) m.set(r.ticker, []);
    m.get(r.ticker)!.push(r);
  }
  for (const arr of m.values()) {
    arr.sort((a, b) => a.period_end.localeCompare(b.period_end));
  }
  return m;
}

function catalogEstimate(bdc: BDC): BDCEnriched {
  const nonAccrualRate = Number.isFinite(bdc.nonAccrualRate) ? bdc.nonAccrualRate : null;
  const pikRate = Number.isFinite(bdc.pikRate) ? bdc.pikRate : null;
  return {
    ...bdc,
    nonAccrualRate,
    na_basis: "static_catalog",
    na_publication_status: CATALOG_ESTIMATE_STATUS,
    na_publication_reason: CATALOG_ESTIMATE_REASON,
    pikRate,
    pikRateLower: pikRate,
    pikRateUpper: pikRate,
    pikObservationCoveragePct: null,
    pikPublicationStatus: CATALOG_ESTIMATE_STATUS,
    pikPublicationReason: CATALOG_ESTIMATE_REASON,
    pikMetricVersion: null,
    parsed: false,
    catalogEstimate: true,
    companiesParsed: false,
    ...softwareFields(bdc),
  };
}

/** The BDC's own reported figures, for a BDC we do not parse. */
function companyReported(bdc: BDC, filed: BDCFiledFigure): BDCEnriched {
  const via = filed.via?.find((v) => v.covers.includes("non-accrual"));
  const atFv = filed.naPctAtFairValue == null ? "" : `; ${filed.naPctAtFairValue}% at fair value`;
  return {
    ...bdc,
    portfolioFairValue: filed.fairValueM / 1000,
    nonAccrualRate: filed.naPctAtCost,
    na_basis: "company_reported",
    na_publication_status: COMPANY_REPORTED_STATUS,
    na_publication_reason: `${filed.naPctAtCost}% at cost${atFv}. Share of ${filed.naBasis}. Read from ${via?.title ?? filed.source.title}; we don't parse this BDC's filings.`,
    pikRate: null,
    pikRateLower: null,
    pikRateUpper: null,
    pikObservationCoveragePct: null,
    pikPublicationStatus: "unavailable",
    pikPublicationReason: "We don't parse this BDC's filings, so we have no PIK rate for it.",
    pikMetricVersion: null,
    asOf: filed.asOf,
    parsed: false,
    catalogEstimate: false,
    filed,
    portfolioCompanies: filed.companies,
    companiesParsed: false,
    ...softwareFields(bdc),
  };
}

/** The non-accrual rate as text: two decimals when we measured it, and only
 *  the precision the BDC printed when it is the BDC's own figure. */
export function formatNaRate(b: Pick<BDCEnriched, "nonAccrualRate" | "filed">): string {
  if (b.nonAccrualRate == null) return "Unknown";
  return b.filed ? `${b.nonAccrualRate}%` : `${b.nonAccrualRate.toFixed(2)}%`;
}

function parsedCompanies(row: BDCQuarter): number | null {
  const n = (row as BDCQuarter & { n_companies?: number | null }).n_companies;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

function softwareFields(bdc: BDC) {
  const sw = softwareExposureFor(bdc);
  return { softwareExposure: sw.pct, softwareParsed: sw.parsed, softwareAsOf: sw.asOf };
}

export function enrichBDC(bdc: BDC, hist: Map<string, BDCQuarter[]>, filed?: BDCFiledFigure): BDCEnriched {
  const unparsed = () => (filed ? companyReported(bdc, filed) : catalogEstimate(bdc));
  const all = hist.get(bdc.ticker);
  if (!all || all.length === 0) return unparsed();
  // Only quarters whose size parsed can stand in for the portfolio. An
  // unparsed quarter exports as 0, so taking it as "latest" would show the BDC
  // at $0.0B, and taking it as "prior" would make the QoQ change the whole
  // portfolio. ADS, MAIN, OCIC, OCSL, CCAP and BCRED each have such rows.
  const rows = all.filter(hasReportedSize);
  if (rows.length === 0) return unparsed();
  const latest = rows[rows.length - 1] as BDCQuarter & NonAccrualPublicationMetadata;
  const prior = rows.length >= 2 ? rows[rows.length - 2] as BDCQuarter & NonAccrualPublicationMetadata : null;
  const comparableNaBasis = latest.na_basis === prior?.na_basis;
  const latestPik = historyPikPublication(latest);
  const priorPik = prior ? historyPikPublication(prior) : null;
  return {
    ...bdc,
    portfolioFairValue: latest.total_fv_b,
    nonAccrualRate: latest.na_pct_at_cost,
    na_basis: latest.na_basis,
    na_publication_status: latest.na_publication_status,
    na_publication_reason: latest.na_publication_reason,
    // The sortable legacy field follows the published lower bound. An
    // unavailable observation stays null instead of reverting to its numeric
    // compatibility alias.
    pikRate: latestPik.lower,
    pikRateLower: latestPik.lower,
    pikRateUpper: latestPik.upper,
    pikObservationCoveragePct: latestPik.observationCoveragePct,
    pikPublicationStatus: latestPik.status,
    pikPublicationReason: latestPik.reason,
    pikMetricVersion: latestPik.metricVersion,
    asOf: latest.period_end,
    parsed: true,
    // distinct companies in the latest parsed book (absent on an older export)
    portfolioCompanies: parsedCompanies(latest) ?? bdc.portfolioCompanies,
    companiesParsed: parsedCompanies(latest) != null,
    ...softwareFields(bdc),
    delta_fv_b:   prior ? latest.total_fv_b      - prior.total_fv_b      : null,
    delta_na_pct: prior && comparableNaBasis && latest.na_pct_at_cost != null && prior.na_pct_at_cost != null
      ? latest.na_pct_at_cost - prior.na_pct_at_cost : null,
    delta_pik_pct: priorPik ? exactPikDelta(latestPik, priorPik) : null,
  };
}

export function enrichedBDCs(): BDCEnriched[] {
  const hist = indexHistory();
  return bdcs.map((b) => enrichBDC(b, hist, bdcFiledFigures.find((f) => f.ticker === b.ticker)));
}
