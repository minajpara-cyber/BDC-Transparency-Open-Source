// SEC EDGAR company IDs (CIKs) of the catalog BDCs whose filings we don't parse
// yet, so their pages can point to the filings themselves. Each was checked
// against EDGAR's company search on 2026-11-13 (several of these tickers are
// not in EDGAR's ticker lookup, so a ticker link would fail). The catalog in
// data/bdcs.ts has no CIK field; once the pipeline exports one, this map can go.
const CATALOG_CIK: Record<string, string> = {
  GSBD: "0001572694",
  KBDC: "0001747172",
  MSDL: "0001782524",
  CSWC: "0000017313",
  PFLT: "0001504619",
  PSEC: "0001287032",
  BCSF: "0001655050",
  TCPC: "0001370755",
  NCDL: "0001737924",
  FDUS: "0001513363",
  SLRC: "0001418076",
  OTIC: "0001869453",
  HLEND: "0001838126",
  GCRED: "0001930087",
};

/** The BDC's 10-K and 10-Q filings on EDGAR, or null when we have no CIK for it. */
export function edgarFilingsUrl(ticker: string): string | null {
  const cik = CATALOG_CIK[ticker];
  return cik
    ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&owner=include&count=40`
    : null;
}
