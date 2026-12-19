# Site improvement plan

Drawn up 2026-11-13 from six audits of the live site and its code (user journeys,
information architecture and copy, data visualization, accessibility,
performance, visual consistency). A skeptic re-checked every finding against
the code and the live site before it went into the plan.

Order of work: the **quick wins** first (branch `site/quick-wins`), then the
**next** list, in the order given. Everything else is parked.

## Who the site is for, and what gets in their way

**Readers:** BDC equity investors (is credit or the dividend slipping?), credit
analysts (who is most stressed, and who marks each loan where?), journalists
(a citable figure), LPs (manager comparison), newcomers (what the terms mean).

**What blocks them today:**
- Looking up a borrower fails, worst on phones: search lands on an anchor in a
  1,520-row list of mostly internal keys, and phones have no search.
- Colours and arrows contradict the data: a rising non-accrual rate gets a
  green arrow; healthy first-lien books show red; ARCC is "High" risk on /bdcs
  and "Medium" on its own page.
- Pages disagree with each other, and /about cites sources the pipeline does
  not use (JPMorgan dealer quotes, PitchBook, KBRA, Bloomberg).
- Layouts break: the header overflows at 768-1,170px, the credit sub-menu
  overflows on phones, and heatmaps open scrolled to 2014.
- Some pages ship far more code than they use (/credit about 1.4 MB of
  gzipped JavaScript).

## What works and must be kept

- Trust conventions: "—" for unknown vs 0.00% for a confirmed zero, hatched
  estimates, catalog labels, the watchlist's out-of-sample validation, the
  release check in /about#data-notes.
- Static pages served from the CDN, and the ~1,700 prebuilt entity pages.
- Colour = BDC and dash = metric in the compare panel; numbers inside heatmap
  cells; recharts' keyboard tooltips.

## Quick wins (1-2 days each) — done on branch `site/quick-wins`, not yet merged

Ship order: Q4's baseline measurement first, so later changes have
before/after numbers.

**Q1. Encodings and numbers that contradict the data.**
`StatCard` gets a polarity (is "up" good or bad?) and a working status tone;
the `CreditHeatmap` uses a neutral single-hue ramp for magnitudes that are not
risk (first-lien %, spread, equity %); /market uses `lib/naCoverage` and the
latest quarter, so it agrees with the home page; the /bdcs "Critical" badge
states its basis and does not fire on catalog estimates without saying "est.".

**Q2. Search and the borrower index reach borrower pages.**
`SiteSearch` links to `/borrowers/<slug>`, indexes display names, leaves out
borrowers without a page, shows an empty state, and is reachable from the
mobile menu. The /borrowers index shows display names, not matcher keys.

**Q3. Header, navigation and wide tables at every width.**
Desktop nav from the `xl` breakpoint; a scrollable credit sub-menu; /income in
the menu; a labelled hamburger with `aria-expanded`; dropdowns that open by tap
and keyboard (chevron button, Escape closes, `aria-current`). The /bdcs table
and the holder table get a sticky first column with the key metric second.

**Q4. Measure, then stop shipping unused code and data.**
Record per-route JavaScript sizes from the production build as the baseline.
Load the loan-details popup only when it is opened; server-render the home
page where possible; filter holdings on the server; turn off prefetch on long
link tables; keep /watchlist filtering responsive while typing; prefetch the
/vintage disclosed tab when idle. Third-party real-user monitoring is left out
pending a decision.

**Q5. A title for every page.**
A small `lib/routes.ts` (label, title) that the next list builds on; a title
template; metadata for the client-rendered pages; `generateMetadata` on the
entity pages; a sitemap.

**Q6. Heatmaps open on the latest quarter.**
Scroll to the latest column on load; cells become buttons (keyboard
drill-down); the popup uses the installed Radix dialog; the legend explains
partial coverage.

**Q7. Copy that matches the pipeline; no dead ends.**
/about lists the inputs the pipeline really uses; hand-entered market news on
/market and /non-accruals is dated and labelled "Hand-entered, not from
filings"; /market's "BDC Debt Maturity Wall" renamed so it no longer
contradicts /maturity; catalog-only BDC pages explain that their filings are
not parsed yet; a not-found page; a one-line explanation of what a BDC is on
the home page; internal jargon removed from visible copy; maturity buckets
derived from the as-of date; dates parsed without timezone shifts.

**Q8. Accessibility and print floor.**
A grey-text token that reaches 4.5:1 contrast, replacing the failing greys;
visible keyboard focus; `scroll-padding-top` so anchors land below the sticky
header; a skip link; one `<main>` per page; `color-scheme: dark`; a basic
print stylesheet.

There is no CI in this repo yet, so the checks these items call for are run
locally (lint, build, and the checks noted per item) rather than in CI.

**Left open by the quick wins (owner decisions):**
- /market's fair-value and PIK tiles stay on the broad-coverage quarter
  (2026-06-30) and now name it; moving them to the latest quarter would sum
  only the BDCs that have filed.
- The BDC page header's software-share "risk" badge was replaced by the
  shared non-accrual tier; software % is now a neutral chip.
- No robots.txt yet (the sitemap exists).

**Pipeline follow-ups (bdc_inventory):**
- Land the site-reading UI test updates (`tests/*_ui.cjs`: /credit split
  into `CreditPage.tsx`, new `@/lib` modules, Radix dialog, renamed home
  heading) in the same change as this merge.
- `scripts/54_export_maturity.py` still hard-codes its year buckets; the site
  now reads whatever buckets it exports.
- Export each BDC's CIK so `lib/edgar.ts` can drop its hand-checked map.
- Entity matching splits "Medallia Topco, LLC - Senior" from "Medallia".

## Next — after the quick wins, in this order

1. **One shared menu and page-title setup, with every ticker and borrower name
   linked to its page.** `lib/routes.ts` (from Q5) drives the header, the
   credit sub-menu, the footer, page H1s and metadata; a shared `PageHeader`;
   an `EntityLink` so every ticker, borrower and sponsor name in a table links
   to its page. Check: every nav label equals its page H1; no plain-text
   tickers in tables.
2. **Shared colours and number formats, with one fixed colour per BDC.** Design
   tokens in Tailwind 4 `@theme` (surfaces, ink levels, status colours, a
   validated categorical palette); `seriesColorFor(ticker)` so a BDC is the
   same colour on every chart; one benchmark name and style; `lib/format.ts` as
   the only number/date formatter (about 42 local formatters today). Check: no
   hex literals for themed colours in components; no local formatters left.
   The palette must cover 20 BDCs (RWAY joined the parsed set on 2026-12-18),
   so a 19-colour palette is one short; take the ticker list from the data
   (site meta `issuer_latest_periods`), not a hand-typed list, so the next
   BDC added gets a colour too.
3. **One standard table.** One `DataTable` used site-wide: `aria-sort`, button
   headers, working sticky headers, nulls sorted last, row headers, an
   announced row count. Check: no `<th onClick>` left.
4. **A borrower index you can filter and sort.** Filter by name, BDC, industry
   and sponsor; sort by any column; first 100 rows by default with "show all".
   Builds on the standard table. Check: /borrowers drops from ~15.6k to ~1.5k
   DOM nodes on load.
5. **/credit opens with a "most stressed now" ranking.** Server-rendered
   sections with the heatmap as a client island (no direct
   `stressed_positions` import); the ranking shows each BDC's quarter, puts
   catalog estimates below a divider and says how many BDCs have filed.
   Check: /credit JavaScript at or under 0.4 MB gzipped.
6. **Definitions shown where terms appear.** A `Term` popover linked to an
   expanded glossary; long caveats become a visible one-line summary that keeps
   the material point, with the rest in `<details>`. Check: /vintage has fewer
   than 120 words between its H1 and first H2 (646 today).
7. **Chart fixes: no dual axes, and recharts loaded once instead of 6 times.**
   Aligned panels instead of dual axes; sequential ramps for ordered data; a
   title on every chart; the compare chart's y-axis fitted to the data; one
   shared recharts chunk instead of six hashed copies (verified in the build
   output).

## Parked (not planned for now)

- An "as of" chip on every figure and a rule against mixing quarters across
  entities (the /credit ranking above still shows each BDC's quarter).
- CSV download on every table, and a data hub of bulk files.
- Shareable views (view state in the URL) and an accessibility linter in CI.
- A /compare page, "start with your question" cards, a light theme and chart
  export.
- Third-party real-user monitoring.

## Risks and what not to do

- Never drop the trust signals: "—" vs 0, hatching, catalog labels, the
  validation table, data notes. A collapsed caveat still states the caveat.
- Never rank or compare BDCs without showing each row's quarter.
- No big-bang redesign: the data job commits often; ship small changes and
  re-measure.
- Moving rendering to the server moves bytes into HTML; watch HTML size per
  route as well as JavaScript.
- Keep cited entity URLs stable.
