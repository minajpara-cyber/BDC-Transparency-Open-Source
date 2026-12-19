// Coverage caveats — (ticker, period_end<=until) combinations whose parsed
// values are partial or unreliable. Pages can filter these out of industry
// aggregations, or render them in a muted style. Lifted from /credit so other
// pages can share the same gate.

export interface CoverageCaveat {
  ticker: string;
  until: string;   // period_end <= this date is unreliable
  reason: string;
}

export const COVERAGE_CAVEATS: CoverageCaveat[] = [
  { ticker: "FSK",  until: "2022-05-31", reason: "Pre-XBRL FSK parser captures partial sections" },
  { ticker: "OBDC", until: "2022-05-31", reason: "Pre-XBRL OBDC parser captures partial sections" },
  { ticker: "MFIC", until: "2025-11-30", reason: "MFIC SOI lacks per-position non-accrual footnotes" },
  // Non-traded BDCs — coverage starts when the issuer adopted XBRL tagging.
  { ticker: "BCRED", until: "2024-08-31", reason: "BCRED adopted XBRL tagging in Nov 2024; older filings not parsed" },
  { ticker: "OCIC",  until: "2022-05-31", reason: "OCIC pre-XBRL filings not parsed" },
  { ticker: "ADS",   until: "2022-08-31", reason: "ADS modern XBRL parser only covers 2022-11 onward" },
  // RWAY (parsed since 2026-12-18): only the one schedule layout used from the
  // 2022-12-31 book (10-K filed 2023-03-02) on is parsed. Its older books
  // (2017-06..2022-09: whole dollars, split headers, terms inside the
  // description) are not, so any such quarter that reaches the data — e.g. the
  // 2021-12-31 comparative printed in that first 10-K — stays out of the
  // industry aggregates.
  { ticker: "RWAY",  until: "2022-11-30", reason: "RWAY schedules parsed from 2022-12-31 on; older layouts not parsed yet" },
];

export function isReliable(ticker: string, period_end: string): boolean {
  for (const c of COVERAGE_CAVEATS) {
    if (c.ticker === ticker && period_end <= c.until) return false;
  }
  return true;
}

// The BDCs whose SOIs we parse from EDGAR (bdc_inventory scripts/config.py).
// Nothing imports this set (checked 2026-12-18 across the site and the
// pipeline's tests): the pages count parsed BDCs from the data
// (data/site_meta.ts n_bdcs). It is kept in step with config.py so a future
// reader does not trust a stale list; RWAY joined on 2026-12-18 (20 BDCs).
export const COVERED_TICKERS = new Set<string>([
  "ADS", "ARCC", "ASIF", "BBDC", "BCRED", "BXSL", "CCAP", "CGBD", "FSK", "GBDC",
  "HTGC", "MAIN", "MFIC", "NMFC", "OBDC", "OCIC", "OCSL", "OTF", "RWAY", "TSLX",
]);
