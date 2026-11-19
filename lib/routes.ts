import type { Metadata } from "next";

/**
 * Every page of the site, in menu order: its URL, the short label a menu
 * shows, and the title its browser tab shows (the root layout adds
 * " | BDC Transparency" to every title but the home page's).
 *
 * Page titles read this table today. The menus (Header, CreditNav, Footer)
 * are to read it next, so a page's label and title live in one place.
 * Entity pages (/bdcs/<slug>, /borrowers/<slug>, /sponsors/<slug>) take their
 * titles from their own data through the *Title helpers below.
 *
 * Safe to import from client components: no data files, types only from next.
 */

export const SITE_NAME = "BDC Transparency";
/** The public deployment; the sitemap's absolute URLs start here. */
export const SITE_URL = "https://bdc-transparency-open-source.vercel.app";
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`;

export type Route = { href: string; label: string; title: string };

export const ROUTES = [
  // The home page shows this title as it is (no suffix): it is the root layout's default.
  { href: "/", label: "Overview", title: `${SITE_NAME} | Private credit, from the filings` },
  { href: "/bdcs", label: "BDCs", title: "Business development companies" },
  { href: "/credit", label: "Credit quality", title: "Credit quality across BDCs" },
  { href: "/vintage", label: "Vintage", title: "Vintage analysis" },
  { href: "/maturity", label: "Maturity", title: "Portfolio maturity wall" },
  { href: "/non-accruals", label: "Non-accruals", title: "Non-accruals across BDCs" },
  { href: "/income", label: "PIK & dividends", title: "PIK income, defaults and dividend coverage" },
  { href: "/watchlist", label: "Watchlist", title: "Credit early-warning watchlist" },
  { href: "/valuation", label: "Price/NAV", title: "Price/NAV and issuance" },
  { href: "/borrowers", label: "Borrower universe", title: "Tracked borrowers" },
  { href: "/sponsors", label: "Sponsors", title: "PE sponsor exposure" },
  { href: "/market", label: "Market trends", title: "Market trends" },
  { href: "/methodology", label: "Methodology", title: "Methodology" },
  { href: "/about", label: "About the project", title: "About the project" },
] as const satisfies readonly Route[];

export type RouteHref = (typeof ROUTES)[number]["href"];

export function routeFor(href: RouteHref): Route {
  return ROUTES.find((r) => r.href === href)!;
}

/**
 * The metadata a route's page.tsx, or its layout.tsx when the page is a
 * client component (which cannot export metadata), exports.
 *
 * The title carries the site template on to child segments: a plain string
 * title on app/bdcs/layout.tsx would drop the " | BDC Transparency" suffix
 * from every /bdcs/<slug> page below it.
 */
export function routeMetadata(href: Exclude<RouteHref, "/">): Metadata {
  return { title: { default: routeFor(href).title, template: TITLE_TEMPLATE } };
}

/** "Ares Capital Corporation (ARCC)" */
export const bdcTitle = (b: { name: string; ticker: string }) => `${b.name} (${b.ticker})`;
/** "Cambrex Corporation · Borrower", from the name the borrower page's H1 shows. */
export const borrowerTitle = (displayName: string) => `${displayName} · Borrower`;
/** "Thoma Bravo · Sponsor" */
export const sponsorTitle = (sponsor: string) => `${sponsor} · Sponsor`;
