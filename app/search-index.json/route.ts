// The header search index, prerendered at build to a static /search-index.json.
// SiteSearch fetches it on first focus, so no page ships it in its JavaScript.
// Entries carry only what search shows and matches on, and every href is a
// page that renders: borrowers whose page would 404 are left out.
import { bdcs } from "@/data/bdcs";
import { sponsors } from "@/data/sponsors_index";
import { borrowers } from "@/data/borrowers_index";
import { borrowerDisplayName, hasBorrowerPage } from "@/lib/borrowerPages";
import type { SearchEntry } from "@/lib/searchIndex";

export const dynamic = "force-static";

export function GET() {
  const entries: SearchEntry[] = [];
  for (const b of bdcs) {
    entries.push({ label: `${b.ticker} — ${b.name}`, sub: "BDC", href: `/bdcs/${b.slug}` });
  }
  for (const s of sponsors) {
    entries.push({ label: s.sponsor, sub: "Sponsor", href: `/sponsors/${s.sponsor_slug}` });
  }
  for (const b of borrowers) {
    if (!hasBorrowerPage(b.slug)) continue;
    const label = borrowerDisplayName(b);
    entries.push({
      label,
      sub: `Borrower · ${b.n_holders} holder${b.n_holders === 1 ? "" : "s"}`,
      href: `/borrowers/${b.slug}`,
      // the index name ("credit opportunities jv") still finds the page
      ...(b.name !== label ? { alt: b.name } : {}),
    });
  }
  return Response.json(entries);
}
