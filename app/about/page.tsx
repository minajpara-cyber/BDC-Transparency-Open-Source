import Link from "next/link";
import { GitBranch, Database, FileText, BarChart3, Shield } from "lucide-react";
import { siteMeta } from "@/data/site_meta";
import { creditQuality } from "@/data/credit_quality";
import { industryNaPool, naPoolExclusionText } from "@/lib/naCoverage";
import { dataReleaseManifestPath, laggingIssuers, longTailReportingDate } from "@/lib/dataRelease";
import { checkDataRelease } from "@/lib/dataReleaseCheck";
import { creditPikPublication, formatPikPublication } from "@/lib/pikPublication";
import { enrichedBDCs } from "@/lib/enrichBDC";
import { routeMetadata } from "@/lib/routes";

export const metadata = routeMetadata("/about");

export default function AboutPage() {
  const lagging = laggingIssuers();
  const naPool = industryNaPool(creditQuality);
  // The PIK share of the parsed BDCs' combined book at cost, at the newest
  // quarter at least 10 of them have filed (the industry row of credit_quality).
  const filedBy = (period: string) => creditQuality.filter((r) => r.ticker !== "industry" && r.period_end === period).length;
  const pikRow = creditQuality
    .filter((r) => r.ticker === "industry" && filedBy(r.period_end) >= 10)
    .sort((a, b) => a.period_end.localeCompare(b.period_end))
    .pop();
  const pik = pikRow ? creditPikPublication(pikRow) : null;
  const pikText = pikRow && pik && pik.status !== "unavailable" && pik.lower != null
    ? ` At ${pikRow.period_end}, positions paying some interest in kind made up ${formatPikPublication(pik, 1)} of the`
      + ` combined book at cost of the ${filedBy(pikRow.period_end)} BDCs we parse that have filed that quarter`
      + " (preferred stock paying its dividend in kind included)."
    : "";
  // The release file's checksums must still match the data this build ships;
  // otherwise its checks describe an earlier version of the data.
  const release = checkDataRelease();
  // BDCs on the site whose filings we don't parse yet (their pages show company-reported or catalog figures).
  const unparsed = enrichedBDCs().filter((b) => !b.parsed);
  const nFiled = unparsed.filter((b) => b.filed).length;
  const nCatalogOnly = unparsed.length - nFiled;
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-3">About BDC Transparency</h1>
        <p className="text-base leading-relaxed" style={{ color: "#9ca3af" }}>
          BDC Transparency is an open-source project that publishes loan-level data on the private credit held
          by Business Development Companies (BDCs). It reads the BDCs&apos; own quarterly and annual SEC filings
          and turns them into comparable figures, charts and downloads.
        </p>
      </div>

      {/* Mission */}
      <div className="rounded-xl border p-6 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-3">Mission</h2>
        <p className="text-sm leading-relaxed mb-4" style={{ color: "#d1d5db" }}>
          BDCs are publicly regulated funds that lend to mid-sized private companies. Every quarter each one
          lists every loan it holds (the borrower, the terms, what it paid, what it says the loan is worth now,
          and whether the borrower is still paying interest) in a schedule of investments inside its 10-Q or 10-K.
        </p>
        <p className="text-sm leading-relaxed mb-4" style={{ color: "#d1d5db" }}>
          That information is public but hard to use: it is spread over thousands of pages, each BDC lays its
          table out differently, and the same borrower can carry different names and industry labels at
          different lenders.
        </p>
        <p className="text-sm leading-relaxed" style={{ color: "#d1d5db" }}>
          Our goal is to standardize it and publish it freely, so that investors, researchers, journalists and
          regulators can see where credit stress is building across BDC loan books.
        </p>
      </div>

      {/* What We Track */}
      <div className="rounded-xl border p-6 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-4">What We Track</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              icon: <BarChart3 size={18} />,
              title: "BDC Portfolios",
              description: `Non-accrual and PIK rates, fair-value marks, sector mix, maturities, NAV and dividends for the ${siteMeta.n_bdcs} BDCs whose filings we parse, plus headline figures as the company reported them for ${nFiled} more${nCatalogOnly ? `, and catalog figures (labelled as such) for another ${nCatalogOnly}` : ""}.`,
            },
            {
              icon: <Database size={18} />,
              title: "Borrowers",
              description: "Every company the parsed BDCs lend to, in every sector: loan type, spread, maturity, cost, fair value, and which BDCs hold it at what mark.",
            },
            {
              icon: <Shield size={18} />,
              title: "Credit Risk",
              description: "Non-accrual loans, PIK-paying loans, loan modifications, an early-warning watchlist and default rates by vintage year.",
            },
            {
              icon: <FileText size={18} />,
              title: "History",
              description: "Quarterly series back to each BDC's earliest parsed filing, so every figure can be read against its own past.",
            },
          ].map((item) => (
            <div key={item.title} className="flex gap-3 p-4 rounded-lg" style={{ background: "#0f0f16", border: "1px solid #1e1e2e" }}>
              <div className="mt-0.5 flex-shrink-0" style={{ color: "#6366f1" }}>{item.icon}</div>
              <div>
                <div className="text-sm font-medium text-white mb-1">{item.title}</div>
                <div className="text-xs leading-relaxed" style={{ color: "#9ca3af" }}>{item.description}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Sources — only what the data pipeline actually reads. */}
      <div id="data-sources" className="rounded-xl border p-6 mb-6 scroll-mt-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-1">Data Sources</h2>
        <p className="text-xs mb-4 leading-relaxed" style={{ color: "#8b8ba8" }}>
          Everything the data is built from. The SEC filings come first; the other sources fill specific gaps,
          and the page that uses each one says so.
        </p>
        <div className="space-y-3">
          {[
            {
              source: "SEC EDGAR: 10-Q and 10-K filings",
              description: `The primary source. For each of the ${siteMeta.n_bdcs} BDCs we parse, we download every quarterly (10-Q) and annual (10-K) report and read its schedule of investments (every loan, its terms, cost, fair value and non-accrual or PIK status), along with the income statement, cash-flow statement and distributions.`,
              url: "https://www.sec.gov/edgar/search/#/q=%22schedule%20of%20investments%22&forms=10-K%2C10-Q",
            },
            {
              source: "SEC XBRL financial data",
              description: "The tagged figures BDCs file with each report: NAV per share, investment income, distributions declared, PIK income and share counts.",
            },
            {
              source: "SEC BDC Data Sets",
              description: "The SEC's bulk schedule-of-investments data for BDCs we don't parse ourselves. Used for the industry mark comparisons and the borrower universe; it can run behind the filings (see Data notes).",
              url: "https://www.sec.gov/data-research/sec-markets-data/bdc-data-sets",
            },
            {
              source: "Share prices and dividend record dates",
              description: "Daily closing prices of the listed BDCs from Yahoo Finance's public chart data (Stooq when Yahoo has none), and dividend record dates from Nasdaq's dividend history (dates only, never amounts). Used on the Price/NAV page.",
            },
            {
              source: "FRED (Federal Reserve Bank of St. Louis)",
              description: "Quarter-end base rates (SOFR, prime and foreign interbank rates) to split a loan's coupon into cash and PIK, Federal Reserve exchange rates to convert loans made in other currencies to US dollars, and the high-yield spread and fed funds rate overlaid on some credit charts.",
              url: "https://fred.stlouisfed.org/",
            },
            {
              source: "Apollo Debt Solutions holdings report",
              description: "Apollo's quarterly supplement for its ADS fund names the operating company behind each loan. We use it only to name borrowers that the filings list under holding-company names.",
            },
            {
              source: "bdctransparency.io (external site)",
              description: "A separate website, not part of this project. Its borrower alias list and sponsor-to-company map supply operating names for some borrowers and the private-equity sponsor links on the Sponsors pages.",
            },
            {
              source: "Hand-entered figures",
              description: "Typed in by hand rather than parsed from a filing: headline figures for the BDCs whose filings we don't parse yet (copied from the source linked beside them), and the market context on the Market trends page (industry AUM, non-traded fundraising, news items). Each is labelled where it appears.",
            },
            {
              source: "AI-assigned labels",
              description: "Sector, sub-sector and a one-line description for the largest borrowers, and the software-versus-services split on the Market trends page. Labels only: no loan amount, mark or financial figure comes from them (see Sector classification below).",
            },
            {
              source: "Public financings, for checking only",
              description: "A small hand-compiled set of financings from press releases and the trade press, used only to test how we date loans on the Vintage page.",
            },
          ].map((item) => (
            <div key={item.source} className="p-4 rounded-lg" style={{ background: "#0f0f16", border: "1px solid #1e1e2e" }}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-medium text-white">{item.source}</div>
                {item.url && (
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-xs flex-shrink-0" style={{ color: "#818cf8" }}
                    aria-label={`Visit ${item.source} (opens in a new tab)`}>
                    Visit →
                  </a>
                )}
              </div>
              <div className="text-xs mt-1 leading-relaxed" style={{ color: "#9ca3af" }}>{item.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Data notes — what this release covers, in plain English */}
      <div id="data-notes" className="rounded-xl border p-6 mb-6 scroll-mt-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-4">Data notes</h2>
        <ul className="text-sm leading-relaxed space-y-2 pl-5 list-disc" style={{ color: "#d1d5db" }}>
          <li>
            Latest quarter: <span className="text-white">{siteMeta.latest_quarter}</span> (ending {siteMeta.latest_period}),
            from {siteMeta.n_filings} SEC filings across {siteMeta.n_bdcs} BDCs. Data updated {siteMeta.generated_at}.
          </li>
          <li>
            {lagging.length === 0
              ? `Every one of the ${siteMeta.n_bdcs} BDCs we parse has filed for that quarter.`
              : `Not yet filed for that quarter: ${lagging.map((l) => `${l.ticker} (latest ${l.period})`).join(", ")}. Their pages show their latest filing.`}
          </li>
          {longTailReportingDate && (
            <li>
              The smaller BDCs we add from the SEC&apos;s bulk data sets (used in industry mark comparisons and the
              borrower universe) run only through {longTailReportingDate}.
            </li>
          )}
          {naPool.latest && (
            <li>
              The pooled industry non-accrual rate for {naPool.latest}
              {naPool.industry?.na_covered_bdcs != null ? ` covers ${naPool.industry.na_covered_bdcs} BDCs` : ""};{" "}
              {naPoolExclusionText(naPool)}.
            </li>
          )}
          <li>
            &ldquo;—&rdquo; means a number is unknown; 0.00% means a confirmed zero. Figures labelled
            &ldquo;Company-reported&rdquo; are copied by hand, with a link to the source, for BDCs we don&apos;t parse.
            {nCatalogOnly > 0 && " Figures labelled “catalog estimate” are hand-compiled, not read from filings."}
          </li>
          {release.verified && release.checkedOn && (
            <li>
              Each release passes automated consistency checks before it is published (last run {release.checkedOn}).
              These checks are not an independent audit of every loan or event.
            </li>
          )}
          {!release.verified && release.checkedOn && (
            <li>
              Some data files were regenerated after the last automated release check ({release.checkedOn}) and
              have not been through it again yet, so this version is not covered by that check.
            </li>
          )}
        </ul>
        {release.verified && release.releaseId && (
          <p className="text-xs mt-4" style={{ color: "var(--ink-4)" }}>
            Release {release.releaseId}. For technical readers, the{" "}
            <a href={dataReleaseManifestPath} className="underline">release file</a>{" "}lists every data file&apos;s
            version and checksum.
          </p>
        )}
      </div>

      {/* BDC Basics (the home page's one-line explainer links here) */}
      <div id="bdc-basics" className="rounded-xl border p-6 mb-6 scroll-mt-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-4">BDC Basics</h2>
        <div className="space-y-4">
          {[
            {
              q: "What is a Business Development Company (BDC)?",
              a: "A Business Development Company (BDC) is a type of closed-end investment company in the United States that invests in the debt and equity of small and mid-sized private companies. Created by Congress in 1980, BDCs provide individual investors with access to private credit. BDCs are regulated under the Investment Company Act of 1940 and must invest at least 70% of assets in eligible portfolio companies.",
            },
            {
              q: "What is private credit?",
              a: "Private credit refers to loans and other debt instruments that are originated and held by non-bank lenders, rather than traded in public markets. Unlike syndicated loans (which are sold to many investors), private credit is directly negotiated between lender and borrower. Private credit has grown dramatically since 2020, particularly in software, healthcare, and business services.",
            },
            {
              q: "What is a non-accrual loan?",
              a: "A non-accrual loan is one on which the BDC has stopped recognizing interest income because the borrower is struggling to make payments. Non-accrual designation is a significant credit event that typically indicates financial distress. BDCs disclose non-accrual loans in their Schedule of Investments.",
            },
            {
              q: "What is PIK (Payment-in-Kind)?",
              a: "PIK stands for Payment-in-Kind. A PIK loan allows the borrower to 'pay' interest by adding it to the principal balance rather than making cash payments. While not necessarily a sign of distress, high PIK rates can indicate that borrowers are cash-constrained." + pikText,
            },
            {
              q: "What is ARR-based lending?",
              a: "ARR-based lending (also called recurring revenue lending or ARR loans) is a form of private credit where loan sizing is based on Annual Recurring Revenue rather than EBITDA. This enabled lending to high-growth, low-profit SaaS companies. Many ARR-based loans were made at peak 2020-2022 valuations and are now facing AI disruption risk.",
            },
          ].map((item) => (
            <div key={item.q}>
              <div className="text-sm font-medium text-white mb-1">{item.q}</div>
              <div className="text-sm leading-relaxed" style={{ color: "#9ca3af" }}>{item.a}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Methodology — vintage & modifications */}
      <div className="rounded-xl border p-6 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="font-semibold text-white mb-4">Methodology — Vintage & Modifications</h2>
        <p className="text-sm leading-relaxed mb-3" style={{ color: "#d1d5db" }}>
          The <Link href="/vintage" className="text-indigo-400 hover:underline">vintage analysis</Link>{" "}
          and quarterly credit-modification metrics use distinct methodologies and covered populations.
          Quarterly flow rates use matched debt observations; vintage curves track cumulative cohort
          outcomes by the year each loan came onto a BDC&apos;s book. A quarter whose loan-by-loan status can&apos;t be
          decoded, or disagrees with the BDC&apos;s own disclosed rate for that date, uses that disclosed rate instead.
        </p>

        <h3 className="text-sm font-semibold text-white mt-4 mb-2">Cumulative default exposure (vintage)</h3>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          Share of a vintage&apos;s entry cost ever flagged non-accrual, whose borrower entered Chapter 11 while the BDC
          held it (shown by the BDC&apos;s first debtor-in-possession loan to the borrower, accruing or not), OR that left
          in distress or was restructured
          (its borrower left the BDC with the loan below 85¢, or below 90¢ after a mark under 80¢, while marked under
          90% of its cost or purchase price; or, while the borrower kept debt there, it was swapped for new equity or
          much smaller or junior debt) — directionally comparable to Raymond James&apos;s &ldquo;cumulative 1L default
          exposure&rdquo; (ours spans all loans, with equity and vehicles such as CLO notes and joint ventures left out; a first-lien toggle gives the comparable view). A
          loan&apos;s vintage is the BDC&apos;s own disclosed acquisition date (a peer&apos;s earlier date replaces it only
          for the same tranche, due in the same year and within three months of it), else the same deal&apos;s date at a
          fund of the same adviser, else the quarter the BDC (or an earlier holder of the tranche) first showed it, else
          another BDC&apos;s date for the same tranche (which also gives a first sighting its day when it falls in the
          same year), else a labelled estimate; the default view uses high-confidence dates only, and a cohort gets a
          high-confidence
          figure only when those loans carry at least a quarter of its cost. Each age adds the new defaults among the
          loans old enough to have reached it, so the cumulative rate never falls at a cohort&apos;s oldest ages, and
          loans whose non-accrual status is
          unknown are left out rather than counted as performing.
        </p>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          A stricter &ldquo;disclosed dates only&rdquo; tab groups holdings by the holder&apos;s own acquisition date
          or first observation only, with no peer dates or estimates, and shows lower/upper bounds on observed
          quarter-end non-accrual in which every exit stays unresolved.
        </p>

        <h3 className="text-sm font-semibold text-white mt-4 mb-2">Quarterly loan modifications</h3>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          We infer modifications by comparing each loan&apos;s terms from one quarter to the next; they are
          not amendments the BDC has confirmed. The quarterly headline, the severity chart and the named-events
          table all use the same cash → PIK definition. The broader events table uses five signals, which can
          overlap:
        </p>
        <ul className="text-xs leading-relaxed mb-3 pl-5 list-disc" style={{ color: "#9ca3af" }}>
          <li><span className="text-white">Cash → PIK</span> — a loan that paid cash interest for two quarters in a row starts paying a meaningful part of its interest in kind (PIK). &ldquo;Meaningful&rdquo; is judged from the PIK share of the coupon or an all-PIK label; if the split isn&apos;t disclosed, a PIK rate of at least 1.5% counts, and if that is missing too the event is kept with severity &ldquo;unknown&rdquo;. It stays provisional until PIK shows up again the next quarter.</li>
          <li><span className="text-white">Maturity extension</span> — the maturity date moves out by at least six months. Some filings give maturity only to the month or year.</li>
          <li><span className="text-white">Stressed cut to the loan amount</span> — par falls by more than 15% while the loan was marked below 85¢ of par (or valued below 85% of cost where its par is not a price basis, such as a partly drawn commitment) or on non-accrual, or the BDC newly holds equity in the borrower. CLO and other structured notes are left out: their par amortises by design. This suggests a write-down but can&apos;t rule out a partial sale.</li>
          <li><span className="text-white">Spread cut</span> — the margin over the base rate falls by more than 0.5 percentage points. The cash coupon can move differently.</li>
          <li><span className="text-white">Lien downgrade</span> — the matched loan moves to a lower-ranking class (for example, first lien to second lien).</li>
        </ul>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          Rates are measured against the cost, in US dollars, of drawn loans whose PIK status we can see at
          both consecutive quarter-ends. Loans of unknown type, quarters with gaps and unfunded commitments are
          left out. A BDC with no events still counts (as zero), and events of unknown severity still count in
          the total. The industry line needs at least 10 BDCs and leaves out any BDC-quarter where 30% or more
          of the book flipped to PIK. Not every loan can be measured, so coverage is partial.
        </p>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          Each named event shows the before-and-after rows from the filings it compares; its reference
          identifies that comparison, not a legal loan agreement. A loan switching back from PIK to cash is
          not proof the borrower has recovered. The vintage page&apos;s cumulative figures use a different,
          historical set of loans and should not be read as quarterly modification rates.
        </p>

        <h3 className="text-sm font-semibold text-white mt-4 mb-2">Sector classification &amp; borrower profiles</h3>
        <p className="text-xs leading-relaxed mb-2" style={{ color: "#9ca3af" }}>
          Sectors come from the industry each schedule of investments discloses, where it gives one. BDCs that don&apos;t
          disclose one (Main Street, and Barings before its parser was fixed) are filled by a layered
          enrichment — the BDC&apos;s own prior-quarter label, then cross-BDC consensus on the same
          borrower, then curated metadata, then a conservative borrower-name keyword classifier, else
          &ldquo;Unclassified.&rdquo; A BDC whose disclosed industry is systematically unreliable can be
          distrusted and routed through the same fallback (Golub&apos;s column was mis-tagged and has
          since been fixed at the parser level).
        </p>
        <p className="text-xs leading-relaxed mb-3" style={{ color: "#9ca3af" }}>
          The largest ~180 borrowers also carry a model-curated profile (canonical sector, sub-sector,
          one-line business description), shown on the borrower pages and the{" "}
          <Link href="/borrowers" className="text-indigo-400 hover:underline">borrower universe</Link>.
          <span className="text-white"> No revenue, EBITDA or sponsor figures are model-generated</span>{" "}—
          only checkable classification fields, with cryptic shell-entity names left blank rather than
          guessed. Sponsor attribution links borrowers to PE firms via the entity matcher plus a curated
          sponsor map.
        </p>

        <h3 className="text-sm font-semibold text-white mt-4 mb-2">Coverage caveats</h3>
        <ul className="text-xs leading-relaxed pl-5 list-disc" style={{ color: "#9ca3af" }}>
          <li>The industry vintage rollup leaves out a loan when none of the BDCs holding its borrower was yet in our data by the end of its vintage year (such cohorts would count only the loans that survived until coverage began), and vintages where fewer than 60% of BDCs were yet in our data are marked thin.</li>
          <li>Matching a loan across quarters can mistake a refinancing or a relabelled loan for an amendment, and the rules can&apos;t confirm legal terms or promise to catch every modification.</li>
          <li>Acquisition disclosures can refer to purchases, amendments or new securities, so a disclosed date can reset after a refinancing. No loan is dated after the year we first saw it, and estimated dates are graded LOW (defaulted paper dated from its holder&apos;s first loan to the borrower, MED). The dating check on /vintage uses a small reference set of public financings; it is not a representative accuracy benchmark.</li>
          <li>Several BDCs never disclose acquisition dates; their vintages rest on sister funds&apos; or peers&apos; dates, first sightings or estimates (see &ldquo;How each book is dated&rdquo; on /vintage).</li>
        </ul>
      </div>

      {/* Open Source */}
      <div className="rounded-xl border p-6 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <div className="flex items-start gap-3">
          <GitBranch size={20} className="text-white mt-0.5" />
          <div>
            <h2 className="font-semibold text-white mb-2">Open Source</h2>
            <p className="text-sm leading-relaxed mb-3" style={{ color: "#d1d5db" }}>
              BDC Transparency is open source under the MIT License. All code and data collection
              methodology is publicly available. Contributions are welcome—especially data updates,
              new BDC additions, and improved industry classification logic.
            </p>
            <a
              href="https://github.com/minajpara-cyber/BDC-Transparency-Open-Source"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
              style={{ background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)", color: "#a5b4fc" }}
            >
              <GitBranch size={14} />
              View on GitHub
            </a>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="rounded-xl border p-5" style={{ background: "#0f0f16", borderColor: "#1e1e2e" }}>
        <h2 className="text-sm font-semibold text-white mb-2">Disclaimer</h2>
        <p className="text-xs leading-relaxed" style={{ color: "#8b8ba8" }}>
          BDC Transparency is an informational resource only and does not constitute investment advice, a recommendation to buy or sell any security,
          or an offer to provide investment management or advisory services. All data is sourced from public filings and publicly available information.
          We make no representations as to the accuracy, completeness, or timeliness of any information on this site. Past credit performance does not
          predict future results. Investments in BDCs and private credit involve significant risks including illiquidity, leverage, and credit risk.
          Always consult a qualified financial professional before making investment decisions.
        </p>
      </div>
    </div>
  );
}
