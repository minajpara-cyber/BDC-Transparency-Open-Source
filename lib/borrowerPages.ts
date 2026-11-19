/**
 * Which indexed borrowers have a page, and the name that page carries.
 *
 * Server-side only: it reads the borrower history (~15 MB) and the loan file
 * (~6 MB), so a client component must never import it. Search gets the same
 * names from the static /search-index.json route instead.
 */
import * as loanData from "@/data/borrower_loans";
import { borrowers } from "@/data/borrowers_index";
import { borrowerHistory } from "@/data/borrowers_history";

// The index names most borrowers by an entity-matcher key ("cambrex", "shelf", "22"); scripts/59
// gives each the filer's own name ("Cambrex Corporation"). A data file built before it has no titles.
const { borrowerTitles = {} } = loanData as unknown as {
  borrowerTitles?: Record<string, string>;
};

/**
 * The name a borrower is shown by: its page's H1, the /borrowers index and
 * search all use it. The filer's own name when the index has only a matcher
 * key, else the index name (an operating company name such as "Circana").
 */
export function borrowerDisplayName(b: { slug: string; name: string }): string {
  return borrowerTitles[b.slug] ?? b.name;
}

const INDEX_SLUGS = new Set(borrowers.map((b) => b.slug));
const HISTORY_SLUGS = new Set(borrowerHistory.map((h) => h.slug));

/**
 * True when /borrowers/<slug> renders, false when it would 404. The same two
 * conditions as notFound() in app/borrowers/[slug]/page.tsx: the borrower is
 * in the index and has at least one history row. Keep the two in step.
 */
export function hasBorrowerPage(slug: string): boolean {
  return INDEX_SLUGS.has(slug) && HISTORY_SLUGS.has(slug);
}
